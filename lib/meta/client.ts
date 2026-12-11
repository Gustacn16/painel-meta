/**
 * Cliente mínimo da Graph API da Meta.
 * Toda chamada roda no servidor; o token nunca vai para o navegador.
 *
 * Se você já tem seu próprio código de acesso à API, é aqui (e em ads.ts / instagram.ts)
 * que ele se encaixa: as telas só dependem dos formatos em lib/types.ts.
 */

const VERSION = process.env.META_API_VERSION || "v23.0";
const BASE = `https://graph.facebook.com/${VERSION}`;
const REVALIDATE_SECONDS = 60 * 15; // dados ficam em cache por 15 minutos

export class MetaApiError extends Error {
  constructor(message: string, public code?: number, public path?: string) {
    super(message);
  }
}

export function metaConfig() {
  const token = process.env.META_ACCESS_TOKEN || "";
  const rawAccount = process.env.META_AD_ACCOUNT_ID || "";
  const adAccount = rawAccount ? (rawAccount.startsWith("act_") ? rawAccount : `act_${rawAccount}`) : "";
  const igUser = process.env.META_IG_USER_ID || "";
  return { token, adAccount, igUser };
}

type Params = Record<string, string | number | boolean | undefined>;

function buildUrl(path: string, params: Params, token: string): string {
  const url = new URL(path.startsWith("http") ? path : `${BASE}/${path.replace(/^\//, "")}`);
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined) url.searchParams.set(k, String(v));
  }
  if (!url.searchParams.has("access_token")) url.searchParams.set("access_token", token);
  return url.toString();
}

export async function graph<T = any>(path: string, params: Params = {}): Promise<T> {
  const { token } = metaConfig();
  const url = buildUrl(path, params, token);
  const res = await fetch(url, { next: { revalidate: REVALIDATE_SECONDS } });
  const body = await res.json().catch(() => ({}));
  if (!res.ok || body.error) {
    const err = body.error || {};
    throw new MetaApiError(err.message || `Erro ${res.status} na API da Meta`, err.code, path);
  }
  return body as T;
}

/** Segue a paginação (`paging.next`) até acabar ou até `maxPages`. */
export async function graphAll<T = any>(
  path: string,
  params: Params = {},
  opts: { maxPages?: number; stopWhen?: (page: T[]) => boolean } = {},
): Promise<T[]> {
  const maxPages = opts.maxPages ?? 20;
  const out: T[] = [];
  let page: any = await graph(path, params);
  for (let i = 0; i < maxPages; i++) {
    const data: T[] = page.data || [];
    out.push(...data);
    if (opts.stopWhen && opts.stopWhen(data)) break;
    const next = page.paging?.next;
    if (!next) break;
    const res = await fetch(next, { next: { revalidate: REVALIDATE_SECONDS } });
    page = await res.json();
    if (page.error) throw new MetaApiError(page.error.message, page.error.code, path);
  }
  return out;
}

/** Executa tarefas com concorrência limitada (evita estourar o limite de chamadas). */
export async function pool<I, O>(items: I[], limit: number, fn: (item: I) => Promise<O>): Promise<O[]> {
  const results: O[] = new Array(items.length);
  let idx = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (idx < items.length) {
      const i = idx++;
      results[i] = await fn(items[i]);
    }
  });
  await Promise.all(workers);
  return results;
}

export function chunk<T>(arr: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
}
