/**
 * Cliente mínimo da Graph API da Meta.
 * Toda chamada roda no servidor; o token nunca vai para o navegador.
 *
 * Se você já tem seu próprio código de acesso à API, é aqui (e em ads.ts / instagram.ts)
 * que ele se encaixa: as telas só dependem dos formatos em lib/types.ts.
 *
 * VERIFICAR: este cliente usa graph.facebook.com, que é o host certo para tokens de
 * usuário/usuário do sistema ("Instagram API com Login do Facebook"). Tokens do
 * "Instagram API com Login do Instagram" (começam com IGAA...) usam graph.instagram.com
 * e não funcionam com a conta de anúncios.
 */

const VERSION = process.env.META_API_VERSION || "v23.0";
const BASE = `https://graph.facebook.com/${VERSION}`;
const REVALIDATE_SECONDS = 60 * 15; // dados ficam em cache por 15 minutos

/**
 * Códigos de erro de limite de chamadas da Meta:
 * 4 (app), 17 (usuário), 32 (página), 613 (limite personalizado) e 80000–80014
 * (limites por caso de uso do negócio — 80000 insights de anúncios, 80002 Instagram,
 * 80004 gerenciamento de anúncios etc.).
 */
const RATE_LIMIT_CODES = new Set([4, 17, 32, 613]);

export function isRateLimitCode(code?: number): boolean {
  if (code == null) return false;
  return RATE_LIMIT_CODES.has(code) || (code >= 80000 && code <= 80014);
}

/** Tentativas e espera base (ms). Exportado só para os testes poderem zerar a espera. */
export const retryConfig = { attempts: 3, baseDelayMs: 1000, maxDelayMs: 8000 };

export class MetaApiError extends Error {
  constructor(message: string, public code?: number, public path?: string, public subcode?: number) {
    super(redact(message));
    this.name = "MetaApiError";
    if (path) this.path = redact(path);
  }
}

/**
 * Remove o token de qualquer texto que possa chegar à tela (mensagens de erro, avisos).
 * Cobre o valor exato do token e qualquer `access_token=...` em URLs.
 */
export function redact(text: string, token = process.env.META_ACCESS_TOKEN || ""): string {
  let out = String(text ?? "");
  if (token && token.length >= 8) out = out.split(token).join("[token oculto]");
  out = out.replace(/(access_token|appsecret_proof)=[^&\s"']+/gi, "$1=[oculto]");
  // Tokens da Meta costumam começar com EAA (usuário/sistema) ou IGAA (Instagram).
  out = out.replace(/\b(EAA|IGAA)[A-Za-z0-9]{20,}/g, "[token oculto]");
  return out;
}

/** Mensagem segura de qualquer erro, para mostrar nos avisos. */
export function errorMessage(e: unknown): string {
  if (e instanceof Error) return redact(e.message);
  return redact(String(e));
}

export function metaConfig() {
  const token = process.env.META_ACCESS_TOKEN || "";
  const rawAccount = process.env.META_AD_ACCOUNT_ID || "";
  const adAccount = rawAccount ? (rawAccount.startsWith("act_") ? rawAccount : `act_${rawAccount}`) : "";
  const igUser = process.env.META_IG_USER_ID || "";
  return { token, adAccount, igUser };
}

type Params = Record<string, string | number | boolean | undefined>;

export function buildUrl(path: string, params: Params, token: string): string {
  const url = new URL(path.startsWith("http") ? path : `${BASE}/${path.replace(/^\//, "")}`);
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined) url.searchParams.set(k, String(v));
  }
  if (!url.searchParams.has("access_token")) url.searchParams.set("access_token", token);
  return url.toString();
}

const sleep = (ms: number) => (ms > 0 ? new Promise((r) => setTimeout(r, ms)) : Promise.resolve());

function retryDelay(attempt: number): number {
  const base = retryConfig.baseDelayMs * 2 ** attempt;
  const jitter = base * 0.25 * Math.random();
  return Math.min(retryConfig.maxDelayMs, base + jitter);
}

/**
 * Faz o GET com novas tentativas para limite de chamadas (códigos acima), erros
 * marcados como temporários pela Meta (`is_transient`, códigos 1/2) e falhas 5xx/rede.
 * Erros definitivos (token inválido, métrica inexistente, permissão) falham na hora.
 */
async function fetchJson(url: string, path: string): Promise<any> {
  let lastErr: MetaApiError | undefined;
  for (let attempt = 0; attempt < retryConfig.attempts; attempt++) {
    if (attempt > 0) await sleep(retryDelay(attempt - 1));
    let res: Response;
    try {
      res = await fetch(url, { next: { revalidate: REVALIDATE_SECONDS } } as RequestInit);
    } catch (e) {
      // Falha de rede: a mensagem pode trazer a URL (com token), então nunca a repassamos crua.
      lastErr = new MetaApiError(`Falha de conexão com a API da Meta (${errorMessage(e)})`, undefined, path);
      continue;
    }
    const body = await res.json().catch(() => ({}));
    if (res.ok && !body?.error) return body;

    const err = body?.error || {};
    const code: number | undefined = typeof err.code === "number" ? err.code : undefined;
    lastErr = new MetaApiError(
      err.message || err.error_user_msg || `Erro ${res.status} na API da Meta`,
      code,
      path,
      err.error_subcode,
    );
    const retryable =
      isRateLimitCode(code) || err.is_transient === true || code === 1 || code === 2 || res.status >= 500;
    if (!retryable) throw lastErr;
  }
  if (lastErr && isRateLimitCode(lastErr.code)) {
    throw new MetaApiError(
      `Limite de chamadas da API da Meta atingido; tente de novo em alguns minutos. (${lastErr.message})`,
      lastErr.code,
      lastErr.path,
      lastErr.subcode,
    );
  }
  throw lastErr ?? new MetaApiError("Erro desconhecido na API da Meta", undefined, path);
}

export async function graph<T = any>(path: string, params: Params = {}): Promise<T> {
  const { token } = metaConfig();
  return (await fetchJson(buildUrl(path, params, token), path)) as T;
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
    if (!next || i === maxPages - 1) break;
    // `paging.next` já vem com o token; mesma lógica de novas tentativas e de esconder o token.
    page = await fetchJson(next, path);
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
