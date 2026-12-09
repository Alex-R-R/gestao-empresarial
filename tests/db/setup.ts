import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { Client } from "pg";
import { randomUUID } from "node:crypto";

const URL = process.env.TEST_DATABASE_URL ?? "postgres://postgres:postgres@localhost:5432/erp_test";
const root = path.resolve(__dirname, "../..");

export async function connect(): Promise<Client> {
  const c = new Client({ connectionString: URL });
  await c.connect();
  return c;
}

/** Recria o banco de teste: stub do auth do Supabase + todas as migrações em ordem. */
export async function resetDb(c: Client): Promise<void> {
  await c.query("drop schema if exists public cascade; drop schema if exists auth cascade; create schema public;");
  await c.query(readFileSync(path.join(root, "supabase/tests/auth_stub.sql"), "utf8"));
  const dir = path.join(root, "supabase/migrations");
  for (const f of readdirSync(dir).filter((f) => f.endsWith(".sql")).sort()) {
    await c.query(readFileSync(path.join(dir, f), "utf8"));
  }
}

export async function createUser(c: Client, email: string): Promise<string> {
  const id = randomUUID();
  await c.query("insert into auth.users (id, email) values ($1, $2)", [id, email]);
  return id;
}

/** Executa `fn` como usuário autenticado (RLS ativo), numa transação desfeita ao final se `rollback`. */
export async function asUser<T>(c: Client, userId: string, fn: () => Promise<T>): Promise<T> {
  await c.query("begin");
  try {
    await c.query("set local role authenticated");
    await c.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: userId, role: "authenticated" })]);
    const r = await fn();
    await c.query("commit");
    return r;
  } catch (e) {
    await c.query("rollback");
    throw e;
  }
}
