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
