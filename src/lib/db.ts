import { env } from 'cloudflare:workers';

export const db = () => env.DB;

export async function all<T = Record<string, any>>(sql: string, ...params: unknown[]): Promise<T[]> {
  const r = await db().prepare(sql).bind(...params).all<T>();
  return r.results ?? [];
}

export async function first<T = Record<string, any>>(sql: string, ...params: unknown[]): Promise<T | null> {
  return (await db().prepare(sql).bind(...params).first<T>()) ?? null;
}

export async function run(sql: string, ...params: unknown[]) {
  return db().prepare(sql).bind(...params).run();
}

export const nowIso = () => new Date().toISOString().replace('T', ' ').slice(0, 19);
