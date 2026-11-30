import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

// There is no test database (docs/ROADMAP.md §5): this reads the accounts' section of supabase/schema.sql as text, like the notices' test.

const schema = readFileSync(new URL("../../supabase/schema.sql", import.meta.url), "utf8");
const start = schema.indexOf("-- Visitors' accounts (");
const end = schema.indexOf("-- Fin de las cuentas de visitantes.");
assert.ok(start !== -1 && end > start, "falta la sección de cuentas de visitantes");
const section = schema.slice(start, end);
const tables = [...section.matchAll(/create table if not exists public\.(\w+) \(([\s\S]*?)\n\);/g)].map(([, name, body]) => ({ name, body }));
const body = (name: string) => tables.find(table => table.name === name)?.body ?? "";

test("están las tablas de las cuentas y solo entra el servidor", () => {
  assert.deepEqual(tables.map(table => table.name).sort(), ["account_handoffs", "account_sessions", "accounts"]);
  for (const { name } of tables) {
    assert.ok(section.includes(`alter table public.${name} enable row level security;`), `${name}: RLS`);
    assert.ok(section.includes(`revoke all on public.${name} from anon, authenticated;`), `${name}: revoke`);
  }
});

test("el rol es visitante salvo que se cambie a mano, también en bases ya creadas", () => {
  assert.match(body("accounts"), /role text not null default 'visitor' check \(role in \('visitor', 'admin'\)\)/);
  assert.match(section, /alter table public\.accounts add column if not exists role text not null default 'visitor'/);
  // Nobody becomes an administrator by running the file: the only update of the role is the example inside a comment.
  const statements = section.split(/\r?\n/).filter(line => !line.trimStart().startsWith("--")).join(" ");
  assert.doesNotMatch(statements, /set role\b/);
});

test("una cuenta por correo y por usuario de Google", () => {
  assert.match(body("accounts"), /email text not null unique check \(email = lower\(email\)/);
  assert.match(body("accounts"), /google_sub text unique/);
});

test("la sesión se guarda solo como hash, vence y se puede cerrar", () => {
  const sessions = body("account_sessions");
  assert.match(sessions, /token_hash text not null unique check \(token_hash ~ '\^\[0-9a-f\]\{64\}\$'\)/);
  assert.match(sessions, /expires_at timestamptz not null/);
  assert.match(sessions, /revoked_at timestamptz/);
  assert.match(sessions, /references public\.accounts \(id\) on delete cascade/);
  assert.doesNotMatch(sessions, /\btoken text\b/);
});

test("la función de ingreso sigue las normas y no reemplaza el usuario de Google de una cuenta", () => {
  assert.match(section, /function public\.account_sign_in_google[\s\S]*?security invoker\s+set search_path = ''/);
  assert.match(section, /revoke execute on function public\.account_sign_in_google\(text, text, text\) from public, anon, authenticated;/);
  assert.match(section, /grant execute on function public\.account_sign_in_google\(text, text, text\) to service_role;/);
  assert.match(section, /google_sub = coalesce\(a\.google_sub, excluded\.google_sub\)/);
  assert.match(section, /raise exception 'account_google_mismatch'/);
});

test("el código de traspaso se guarda solo como hash, atado al sitio y su host, y vence", () => {
  const handoffs = body("account_handoffs");
  assert.match(handoffs, /code_hash text not null unique check \(code_hash ~ '\^\[0-9a-f\]\{64\}\$'\)/);
  assert.match(handoffs, /site_id text not null references public\.sites \(id\)/);
  assert.match(handoffs, /host text not null/);
  assert.match(handoffs, /expires_at timestamptz not null/);
  assert.match(handoffs, /used_at timestamptz,/);
});

test("la contraseña se guarda solo como hash scrypt, y Google se queda con un correo no verificado", () => {
  assert.match(body("accounts"), /password_hash text check/);
  assert.match(section, /alter table public\.accounts add column if not exists password_hash text/);
  assert.match(section, /password_hash = case when a\.email_verified then a\.password_hash else null end/);
  assert.match(section, /add column if not exists adult_at timestamptz/);
  assert.match(section, /alter table public\.strategy_votes add column if not exists account_id uuid references public\.accounts \(id\) on delete set null/);
});
