// Banco de teste: Postgres embutido (PGlite) com um "esqueleto" do que o Supabase oferece
// (papéis anon/authenticated e auth.jwt()), para rodar as migrações reais sem Docker.
import { PGlite } from '@electric-sql/pglite';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const RAIZ = join(import.meta.dirname, '..', '..', 'supabase');

const ESQUELETO_SUPABASE = `
  create role anon nologin;
  create role authenticated nologin;
  create role service_role nologin bypassrls;
  create role supabase_auth_admin nologin;
  create schema auth;
  create function auth.jwt() returns jsonb language sql stable as
    $$ select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;
  grant usage on schema auth to anon, authenticated, service_role;
  grant execute on function auth.jwt() to anon, authenticated, service_role;
  grant usage on schema public to anon, authenticated, service_role;
  create publication supabase_realtime;
`;

export async function criarBanco(opcoes: { seed?: boolean } = {}): Promise<PGlite> {
  const db = new PGlite();
  await db.exec(ESQUELETO_SUPABASE);
  const pasta = join(RAIZ, 'migrations');
  for (const arq of readdirSync(pasta).filter((f) => f.endsWith('.sql')).sort()) {
    await db.exec(readFileSync(join(pasta, arq), 'utf8'));
  }
  if (opcoes.seed) await db.exec(readFileSync(join(RAIZ, 'seed.sql'), 'utf8'));
  return db;
}

/** Executa uma consulta como um papel do Supabase, com o e-mail no JWT quando houver. */
export async function como<T = Record<string, unknown>>(
  db: PGlite,
  papel: 'anon' | 'authenticated',
  email: string | null,
  sql: string,
  params: unknown[] = [],
): Promise<T[]> {
  const claims = JSON.stringify(email ? { role: papel, email } : { role: papel });
  await db.exec('begin');
  try {
    await db.query(`select set_config('request.jwt.claims', $1, true)`, [claims]);
    await db.exec(`set local role ${papel}`);
    const r = await db.query<T>(sql, params);
    await db.exec('commit');
    return r.rows;
  } catch (e) {
    await db.exec('rollback');
    throw e;
  }
}
