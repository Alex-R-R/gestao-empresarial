import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Client } from "pg";
import { asUser, connect, createUser, resetDb } from "./setup";

let c: Client;
let alice: string, bob: string, carla: string, diego: string, fabio: string;
let empresaA: string, empresaB: string;

const q = async (sql: string, params: unknown[] = []) => (await c.query(sql, params)).rows;

beforeAll(async () => {
  c = await connect();
  await resetDb(c);
  alice = await createUser(c, "alice@a.com");
  bob = await createUser(c, "bob@b.com");
  carla = await createUser(c, "carla@contab.com");
  diego = await createUser(c, "diego@cliente.com");
  fabio = await createUser(c, "fabio@a.com");
  empresaA = await asUser(c, alice, async () => (await q("select create_company('Empresa A', '11222333000181') as id"))[0].id);
  empresaB = await asUser(c, bob, async () => (await q("select create_company('Empresa B', null) as id"))[0].id);
});

afterAll(async () => {
  await c.end();
});

describe("create_company", () => {
  it("cria o dono e categorias padrão", async () => {
    await asUser(c, alice, async () => {
      const m = await q("select role from memberships where company_id = $1 and user_id = $2", [empresaA, alice]);
      expect(m).toEqual([{ role: "owner" }]);
      const cats = await q("select count(*)::int n from categories where company_id = $1", [empresaA]);
      expect(cats[0].n).toBeGreaterThan(5);
      const accts = await q("select count(*)::int n from bank_accounts where company_id = $1", [empresaA]);
      expect(accts[0].n).toBe(1);
    });
  });
});

describe("isolamento entre empresas", () => {
  it("usuário só lista a própria empresa", async () => {
    const rows = await asUser(c, alice, () => q("select id from companies"));
    expect(rows.map((r) => r.id)).toEqual([empresaA]);
  });
  it("não lê dados de outra empresa", async () => {
    await asUser(c, bob, () => q("insert into contacts (company_id, kind, name) values ($1, 'customer', 'Cliente do Bob')", [empresaB]));
    const rows = await asUser(c, alice, () => q("select * from contacts where company_id = $1", [empresaB]));
    expect(rows).toEqual([]);
  });
  it("não escreve em outra empresa", async () => {
    await expect(
      asUser(c, alice, () => q("insert into contacts (company_id, kind, name) values ($1, 'customer', 'Intruso')", [empresaB])),
    ).rejects.toThrow(/row-level security/);
  });
  it("não altera a outra empresa", async () => {
    const rows = await asUser(c, alice, () => q("update companies set name = 'hack' where id = $1 returning id", [empresaB]));
    expect(rows).toEqual([]);
  });
});

describe("perfis", () => {
  it("convite de usuário existente cria vínculo", async () => {
    await asUser(c, alice, () => q("select invite_member($1, 'carla@contab.com', 'accountant', null)", [empresaA]));
    const rows = await asUser(c, carla, () => q("select role from memberships where company_id = $1 and user_id = $2", [empresaA, carla]));
    expect(rows).toEqual([{ role: "accountant" }]);
  });
  it("convite de e-mail novo é aceito no cadastro", async () => {
    await asUser(c, alice, () => q("select invite_member($1, 'nova@a.com', 'finance', null)", [empresaA]));
    const nova = await createUser(c, "nova@a.com");
    const rows = await asUser(c, nova, () => q("select role from memberships where company_id = $1 and user_id = $2", [empresaA, nova]));
    expect(rows).toEqual([{ role: "finance" }]);
  });
  it("só admin convida", async () => {
    await expect(asUser(c, carla, () => q("select invite_member($1, 'x@x.com', 'admin', null)", [empresaA]))).rejects.toThrow(/permiss/i);
  });
  it("contador lê mas não escreve", async () => {
    const rows = await asUser(c, carla, () => q("select id from categories where company_id = $1", [empresaA]));
    expect(rows.length).toBeGreaterThan(0);
    await expect(
      asUser(c, carla, () => q("insert into contacts (company_id, kind, name) values ($1, 'customer', 'X')", [empresaA])),
    ).rejects.toThrow(/row-level security/);
  });
  it("vendas não escreve no financeiro", async () => {
    await asUser(c, alice, () => q("select invite_member($1, 'fabio@a.com', 'sales', null)", [empresaA]));
    await expect(
      asUser(c, fabio, () =>
        q("insert into financial_entries (company_id, kind, description, amount_cents, due_date) values ($1, 'payable', 'x', 100, '2026-12-10')", [empresaA]),
      ),
    ).rejects.toThrow(/row-level security/);
    const rows = await asUser(c, fabio, () => q("insert into contacts (company_id, kind, name) values ($1, 'customer', 'Ok') returning id", [empresaA]));
    expect(rows.length).toBe(1);
  });
});

describe("cliente só vê o seu", () => {
  it("vê apenas as próprias vendas e contas a receber", async () => {
    const [x, y] = await asUser(c, alice, async () => {
      const x = (await q("insert into contacts (company_id, kind, name) values ($1, 'customer', 'Cliente X') returning id", [empresaA]))[0].id;
      const y = (await q("insert into contacts (company_id, kind, name) values ($1, 'customer', 'Cliente Y') returning id", [empresaA]))[0].id;
      for (const ct of [x, y]) {
        await q("insert into sales (company_id, contact_id, issue_date) values ($1, $2, '2026-12-01')", [empresaA, ct]);
        await q(
          "insert into financial_entries (company_id, kind, description, contact_id, amount_cents, due_date) values ($1, 'receivable', 'r', $2, 100, '2026-12-10')",
          [empresaA, ct],
        );
      }
      await q(
        "insert into financial_entries (company_id, kind, description, contact_id, amount_cents, due_date) values ($1, 'payable', 'p', $2, 100, '2026-12-10')",
        [empresaA, x],
      );
      await q("select invite_member($1, 'diego@cliente.com', 'client', $2)", [empresaA, x]);
      return [x, y];
    });
    await asUser(c, diego, async () => {
      expect((await q("select contact_id from sales")).map((r) => r.contact_id)).toEqual([x]);
      expect((await q("select kind, contact_id from financial_entries"))).toEqual([{ kind: "receivable", contact_id: x }]);
      expect(await q("select id from categories")).toEqual([]);
      expect(await q("select id from bank_accounts")).toEqual([]);
    });
    expect(y).toBeTruthy();
  });
});

describe("extrato bancário", () => {
  it("fitid é único por conta", async () => {
    await asUser(c, alice, async () => {
      const acct = (await q("select id from bank_accounts where company_id = $1", [empresaA]))[0].id;
      const ins = "insert into bank_transactions (company_id, bank_account_id, fitid, posted_at, amount_cents, memo) values ($1, $2, 'F1', '2026-12-01', 100, 'm') on conflict (bank_account_id, fitid) do nothing returning id";
      expect((await q(ins, [empresaA, acct])).length).toBe(1);
      expect((await q(ins, [empresaA, acct])).length).toBe(0);
    });
  });
  it("conta bancária de outra empresa é recusada", async () => {
    const acctB = await asUser(c, bob, async () => (await q("select id from bank_accounts where company_id = $1", [empresaB]))[0].id);
    await expect(
      asUser(c, alice, () =>
        q("insert into bank_transactions (company_id, bank_account_id, fitid, posted_at, amount_cents) values ($1, $2, 'F9', '2026-12-01', 1)", [empresaA, acctB]),
      ),
    ).rejects.toThrow();
  });
});

describe("approve_sale", () => {
  it("gera contas a receber e baixa estoque; cancelar estorna", async () => {
    await asUser(c, alice, async () => {
      const ct = (await q("insert into contacts (company_id, kind, name) values ($1, 'customer', 'Comprador') returning id", [empresaA]))[0].id;
      const prod = (await q("insert into products (company_id, kind, name, price_cents, ncm) values ($1, 'product', 'Quadro', 1000, '44140000') returning id", [empresaA]))[0].id;
      const serv = (await q("insert into products (company_id, kind, name, price_cents, track_stock, service_code) values ($1, 'service', 'Ensaio', 5000, false, '17.01') returning id", [empresaA]))[0].id;
      const sale = (await q("insert into sales (company_id, contact_id, total_cents) values ($1, $2, 8000) returning id, number", [empresaA, ct]))[0];
      expect(sale.number).toBeGreaterThan(0);
      await q(
        `insert into sale_items (company_id, sale_id, product_id, description, quantity, unit_price_cents, total_cents) values
         ($1, $2, $3, 'Quadro', 3, 1000, 3000), ($1, $2, $4, 'Ensaio', 1, 5000, 5000)`,
        [empresaA, sale.id, prod, serv],
      );
      await q("select approve_sale($1, 3, '2026-12-15')", [sale.id]);
      const entries = await q("select amount_cents, due_date::text, contact_id from financial_entries where sale_id = $1 order by installment", [sale.id]);
      expect(entries.map((e) => e.amount_cents)).toEqual(["2667", "2667", "2666"]);
      expect(entries[1].due_date).toBe("2027-01-15");
      expect(entries[0].contact_id).toBe(ct);
      const moves = await q("select product_id, quantity::float8 q from stock_movements where sale_id = $1", [sale.id]);
      expect(moves).toEqual([{ product_id: prod, q: -3 }]);
      expect((await q("select status from sales where id = $1", [sale.id]))[0].status).toBe("order");

      await q("savepoint s");
      await expect(q("select approve_sale($1, 1, '2026-12-15')", [sale.id])).rejects.toThrow(/orçamento/);
      await q("rollback to savepoint s");

      await q("select cancel_sale($1)", [sale.id]);
      expect(await q("select id from financial_entries where sale_id = $1", [sale.id])).toEqual([]);
      expect(await q("select id from stock_movements where sale_id = $1", [sale.id])).toEqual([]);
      expect((await q("select status from sales where id = $1", [sale.id]))[0].status).toBe("cancelled");
    });
  });
  it("não cancela venda com parcela já recebida", async () => {
    await asUser(c, alice, async () => {
      const ct = (await q("select id from contacts where company_id = $1 and name = 'Comprador'", [empresaA]))[0].id;
      const sale = (await q("insert into sales (company_id, contact_id, total_cents) values ($1, $2, 100) returning id", [empresaA, ct]))[0];
      await q("insert into sale_items (company_id, sale_id, description, quantity, unit_price_cents, total_cents) values ($1, $2, 'x', 1, 100, 100)", [empresaA, sale.id]);
      await q("select approve_sale($1, 1, '2026-12-15')", [sale.id]);
      await q("update financial_entries set paid_cents = 100, paid_at = '2026-12-15' where sale_id = $1", [sale.id]);
      await expect(q("select cancel_sale($1)", [sale.id])).rejects.toThrow(/recebid/);
    });
  });
  it("vendedor aprova, contador não", async () => {
    await asUser(c, alice, async () => {
      const ct = (await q("select id from contacts where company_id = $1 and name = 'Comprador'", [empresaA]))[0].id;
      await q("insert into sales (company_id, contact_id, total_cents) values ($1, $2, 0)", [empresaA, ct]);
    });
    const saleId = await asUser(c, alice, async () => (await q("select id from sales where company_id = $1 and status = 'quote' order by number desc limit 1", [empresaA]))[0].id);
    await expect(asUser(c, carla, () => q("select approve_sale($1, 1, '2026-12-15')", [saleId]))).rejects.toThrow(/permiss/i);
  });
});

describe("correções da revisão", () => {
  let gil: string;
  beforeAll(async () => {
    gil = await createUser(c, "gil@a.com");
    await asUser(c, alice, () => q("select invite_member($1, 'gil@a.com', 'admin', null)", [empresaA]));
  });

  it("admin não rebaixa o dono pelo convite", async () => {
    await expect(asUser(c, gil, () => q("select invite_member($1, 'alice@a.com', 'finance', null)", [empresaA]))).rejects.toThrow(/dono/i);
    const rows = await asUser(c, alice, () => q("select role from memberships where company_id = $1 and user_id = $2", [empresaA, alice]));
    expect(rows).toEqual([{ role: "owner" }]);
  });

  it("convite inválido não bloqueia o cadastro de ninguém", async () => {
    const outra = await asUser(c, bob, async () => (await q("select id from contacts where company_id = $1 limit 1", [empresaB]))[0].id);
    await expect(asUser(c, alice, () => q("select invite_member($1, 'vitima@y.com', 'client', null)", [empresaA]))).rejects.toThrow(/cliente/i);
    await expect(asUser(c, alice, () => q("select invite_member($1, 'vitima@y.com', 'client', $2)", [empresaA, outra]))).rejects.toThrow();
    await c.query("insert into invitations (company_id, email, role) values ($1, 'vitima2@y.com', 'finance')", [empresaA]);
    await expect(createUser(c, "vitima@y.com")).resolves.toBeTruthy();
    await expect(createUser(c, "vitima2@y.com")).resolves.toBeTruthy();
  });

  it("vendas não lê o financeiro", async () => {
    await asUser(c, fabio, async () => {
      expect(await q("select id from financial_entries where company_id = $1 and kind = 'payable'", [empresaA])).toEqual([]);
      expect(await q("select id from bank_accounts where company_id = $1", [empresaA])).toEqual([]);
      expect(await q("select id from bank_transactions where company_id = $1", [empresaA])).toEqual([]);
    });
  });

  it("vendas não movimenta estoque direto", async () => {
    const prod = await asUser(c, alice, async () => (await q("select id from products where company_id = $1 limit 1", [empresaA]))[0].id);
    await expect(
      asUser(c, fabio, () => q("insert into stock_movements (company_id, product_id, quantity, reason) values ($1, $2, 5, 'adjustment')", [empresaA, prod])),
    ).rejects.toThrow(/row-level security/);
  });

  it("conciliação não paga o mesmo título duas vezes", async () => {
    await asUser(c, alice, async () => {
      const acct = (await q("select id from bank_accounts where company_id = $1 limit 1", [empresaA]))[0].id;
      const entry = (await q("insert into financial_entries (company_id, kind, description, amount_cents, due_date) values ($1, 'receivable', 'conc', 1000, '2026-12-01') returning id", [empresaA]))[0].id;
      const tx = (await q("insert into bank_transactions (company_id, bank_account_id, fitid, posted_at, amount_cents) values ($1, $2, 'R1', '2026-12-02', 400) returning id", [empresaA, acct]))[0].id;
      const debit = (await q("insert into bank_transactions (company_id, bank_account_id, fitid, posted_at, amount_cents) values ($1, $2, 'R2', '2026-12-02', -400) returning id", [empresaA, acct]))[0].id;
      await q("select reconcile_transaction($1, $2)", [tx, entry]);
      await q("savepoint a");
      await expect(q("select reconcile_transaction($1, $2)", [tx, entry])).rejects.toThrow(/já foi conciliada/);
      await q("rollback to savepoint a");
      await expect(q("select reconcile_transaction($1, $2)", [debit, entry])).rejects.toThrow(/sentido/);
      await q("rollback to savepoint a");
      await expect(q("select create_entry_from_transaction($1, 'x', null)", [tx])).rejects.toThrow(/já foi conciliada/);
      await q("rollback to savepoint a");
      const e = (await q("select paid_cents, open_cents, paid_at::text from financial_entries where id = $1", [entry]))[0];
      expect(e).toEqual({ paid_cents: "400", open_cents: "600", paid_at: "2026-12-02" });
      const novo = (await q("select create_entry_from_transaction($1, 'Tarifa', null) as id", [debit]))[0].id;
      expect((await q("select kind, paid_cents from financial_entries where id = $1", [novo]))[0]).toEqual({ kind: "payable", paid_cents: "400" });
    });
  });

  it("pago nunca passa do valor", async () => {
    await expect(
      asUser(c, alice, () => q("insert into financial_entries (company_id, kind, description, amount_cents, paid_cents, due_date) values ($1, 'payable', 'x', 100, 200, '2026-12-01')", [empresaA])),
    ).rejects.toThrow(/check/);
  });

  it("DRE e fluxo agregados no banco respeitam a empresa", async () => {
    const dre = await asUser(c, bob, () => q("select * from dre_summary($1, '2000-01-01', '2100-01-01')", [empresaA]));
    expect(dre).toEqual([]);
    const flows = await asUser(c, alice, () => q("select * from cashflow_flows($1)", [empresaA]));
    expect(flows.length).toBeGreaterThan(0);
    expect(Object.keys(flows[0]).sort()).toEqual(["cents", "flow_date", "kind", "realized"]);
  });
});
