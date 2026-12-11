import { graph, graphAll, metaConfig, pool, errorMessage, MetaApiError } from "./client";
import { chunkRange, eachDay } from "../period";
import type { IgPost, IgPostType, IgReport, IgStory, IgTotals, Period } from "../types";

/**
 * Referência (Graph API v22+/v23): desde jan/2025 a Meta descontinuou `impressions`,
 * `plays`, `clips_replays_count`, `ig_reels_aggregated_all_plays_count` e `video_views`
 * — o substituto é `views`. Nada aqui usa essas métricas antigas.
 */

export function toUnix(day: string, endOfDay = false): number {
  // Início/fim do dia em horário de Brasília (UTC-3)
  const t = new Date(day + (endOfDay ? "T23:59:59-03:00" : "T00:00:00-03:00"));
  return Math.floor(t.getTime() / 1000);
}

/**
 * Métricas de conta com total do período (metric_type=total_value, period=day,
 * no máximo 30 dias por chamada).
 */
const TOTAL_METRICS: { key: keyof IgTotals; metric: string }[] = [
  { key: "reach", metric: "reach" },
  { key: "views", metric: "views" },
  // VERIFICAR: `profile_views` não aparece em todas as listas atuais de métricas de conta;
  // se a API recusar, a tela mostra "—" e um aviso.
  { key: "profileViews", metric: "profile_views" },
  { key: "accountsEngaged", metric: "accounts_engaged" },
  { key: "interactions", metric: "total_interactions" },
  { key: "likes", metric: "likes" },
  { key: "comments", metric: "comments" },
  { key: "shares", metric: "shares" },
  // Na conta o nome é `saves`; na mídia é `saved`.
  { key: "saves", metric: "saves" },
  // VERIFICAR: `website_clicks` entrou na lista de descontinuadas junto com os outros
  // cliques de contato; o substituto mais próximo é `profile_links_taps` (com breakdown
  // contact_button_type), que não é a mesma coisa. Mantido; se falhar, vira aviso.
  { key: "websiteClicks", metric: "website_clicks" },
];

/** Métricas únicas (pessoas): somar blocos de 30 dias conta a mesma pessoa mais de uma vez. */
const UNIQUE_METRICS = new Set(["reach", "accounts_engaged"]);

/** Lê `data[].total_value.value` por nome de métrica. */
export function parseTotalValues(res: any): Record<string, number> {
  const out: Record<string, number> = {};
  for (const d of res?.data || []) {
    if (d?.name) out[d.name] = Number(d.total_value?.value ?? 0) || 0;
  }
  return out;
}

/**
 * Busca várias métricas de conta numa chamada por bloco de 30 dias. Se a chamada conjunta
 * falhar (por ex., uma métrica não existe mais), testa uma a uma para não perder as outras.
 * Uma métrica que falhe em qualquer bloco fica `null` (total parcial seria enganoso).
 */
async function accountTotals(
  igUser: string,
  metrics: string[],
  period: Period,
  warnings: string[],
): Promise<Record<string, number | null>> {
  const sums: Record<string, number | null> = Object.fromEntries(metrics.map((m) => [m, 0]));
  const errors: Record<string, string> = {};
  const call = (metric: string, r: { since: string; until: string }) =>
    graph(`${igUser}/insights`, {
      metric,
      period: "day",
      metric_type: "total_value",
      since: toUnix(r.since),
      until: toUnix(r.until, true),
    });

  for (const r of chunkRange(period.since, period.until, 30)) {
    const active = metrics.filter((m) => !(m in errors));
    if (!active.length) break;
    let values: Record<string, number> = {};
    try {
      values = parseTotalValues(await call(active.join(","), r));
    } catch {
      for (const m of active) {
        try {
          Object.assign(values, parseTotalValues(await call(m, r)));
        } catch (e) {
          errors[m] = errorMessage(e);
        }
      }
    }
    for (const m of active) {
      if (!(m in errors)) sums[m] = (sums[m] ?? 0) + (values[m] ?? 0);
    }
  }

  for (const [m, msg] of Object.entries(errors)) {
    sums[m] = null;
    warnings.push(`Métrica "${m}" indisponível: ${msg}`);
  }
  return sums;
}

/**
 * Seguidores ganhos a partir do breakdown `follow_type` de `follows_and_unfollows`:
 * FOLLOWER = quem seguiu, NON_FOLLOWER = quem deixou de seguir.
 * VERIFICAR: a Meta não entrega essa métrica para contas com menos de 100 seguidores.
 */
export function followsFromBreakdown(res: any): number {
  const results = res?.data?.[0]?.total_value?.breakdowns?.[0]?.results || [];
  const follower = results.find((x: any) => x.dimension_values?.[0] === "FOLLOWER");
  return Number(follower?.value ?? 0) || 0;
}

/** Seguidores ganhos no período (follows_and_unfollows, separado por tipo). */
export async function newFollowers(igUser: string, period: Period, warnings: string[]): Promise<number | null> {
  try {
    let sum = 0;
    for (const r of chunkRange(period.since, period.until, 30)) {
      const res = await graph(`${igUser}/insights`, {
        metric: "follows_and_unfollows",
        period: "day",
        metric_type: "total_value",
        breakdown: "follow_type",
        since: toUnix(r.since),
        until: toUnix(r.until, true),
      });
      sum += followsFromBreakdown(res);
    }
    return sum;
  } catch (e) {
    warnings.push(`Novos seguidores indisponível: ${errorMessage(e)}`);
    return null;
  }
}

/**
 * Converte `values[]` da série diária em mapa data → valor. `end_time` marca o FIM do dia
 * (no fuso da Meta, ex.: "2026-05-02T07:00:00+0000" é o dia 01/05), por isso volta um dia.
 */
export function dailySeriesFrom(res: any): Map<string, number> {
  const map = new Map<string, number>();
  for (const v of res?.data?.[0]?.values || []) {
    const d = new Date(v.end_time);
    if (isNaN(d.getTime())) continue;
    d.setUTCDate(d.getUTCDate() - 1);
    map.set(d.toISOString().slice(0, 10), Number(v.value) || 0);
  }
  return map;
}

async function reachDaily(igUser: string, period: Period, warnings: string[]) {
  const map = new Map<string, number>();
  try {
    for (const r of chunkRange(period.since, period.until, 30)) {
      // VERIFICAR: na v23 `reach` ainda aceita metric_type=time_series (é a única métrica de
      // conta, além de follower_count, com série diária). Se a Meta remover, vira aviso.
      const res = await graph(`${igUser}/insights`, {
        metric: "reach",
        period: "day",
        metric_type: "time_series",
        since: toUnix(r.since),
        until: toUnix(r.until, true),
      });
      for (const [k, v] of dailySeriesFrom(res)) map.set(k, v);
    }
  } catch (e) {
    warnings.push(`Alcance diário indisponível: ${errorMessage(e)}`);
    return [];
  }
  return eachDay(period.since, period.until).map((date) => ({ date, reach: map.get(date) ?? 0 }));
}

export function postType(m: any): IgPostType {
  if (m.media_product_type === "REELS") return "Reels";
  if (m.media_type === "CAROUSEL_ALBUM") return "Carrossel";
  if (m.media_type === "VIDEO") return "Vídeo";
  return "Imagem";
}

/**
 * Métricas de mídia por media_product_type (v22+):
 * - FEED (imagem, vídeo, carrossel): reach, saved, shares, views, total_interactions, likes, comments
 * - REELS: as mesmas + ig_reels_avg_watch_time, ig_reels_video_view_total_time
 * - STORY: reach, views, replies, shares, total_interactions, navigation, follows, profile_visits
 * VERIFICAR: `views` em carrossel/imagem do feed foi liberado em 2025; se não vier, o
 * fallback uma a uma deixa só essa métrica em branco.
 */
export const POST_METRICS = ["reach", "saved", "shares", "views", "total_interactions"];
export const STORY_METRICS = ["reach", "views", "replies", "shares", "total_interactions"];

/** Lê `data[]` de insights de mídia (`values[0].value`, ou `total_value.value`). */
export function parseMediaInsights(res: any): Record<string, number> {
  return Object.fromEntries(
    (res?.data || [])
      .filter((d: any) => d?.name)
      .map((d: any) => [d.name, Number(d.values?.[0]?.value ?? d.total_value?.value ?? 0) || 0]),
  );
}

async function mediaInsights(id: string, metrics: string[]): Promise<Record<string, number>> {
  // Tenta tudo de uma vez; se alguma métrica não existir para esse formato, tenta uma a uma.
  try {
    return parseMediaInsights(await graph(`${id}/insights`, { metric: metrics.join(",") }));
  } catch {
    const out: Record<string, number> = {};
    for (const m of metrics) {
      try {
        Object.assign(out, parseMediaInsights(await graph(`${id}/insights`, { metric: m })));
      } catch {
        /* métrica não suportada para esse tipo de mídia (ou mídia anterior à conta profissional) */
      }
    }
    return out;
  }
}

type IgCandidate = { id: string; username: string; via: string };

/**
 * Descobre a conta do Instagram ligada ao token, quando META_IG_USER_ID não foi cadastrado.
 * Tenta, em ordem:
 *  1. Páginas do Facebook que o token acessa (instagram_business_account de cada uma);
 *  2. contas do Instagram conectadas à conta de anúncios (connected_instagram_accounts);
 *  3. contas do Instagram do Gerenciador de Negócios (owned_instagram_accounts).
 * VERIFICAR: os caminhos 2 e 3 dependem das permissões do token; a página /diagnostico
 * mostra qual deles funcionou.
 */
export async function findIgCandidates(): Promise<{ found: IgCandidate[]; tried: string[] }> {
  const tried: string[] = [];
  const found: IgCandidate[] = [];
  const add = (id: unknown, username: unknown, via: string) => {
    const sid = String(id || "");
    if (sid && !found.some((f) => f.id === sid)) found.push({ id: sid, username: String(username || ""), via });
  };

  try {
    const res = await graph("me/accounts", { fields: "name,instagram_business_account{id,username}", limit: 100 });
    for (const p of res.data || []) add(p.instagram_business_account?.id, p.instagram_business_account?.username, `Página "${p.name}"`);
    tried.push(`Páginas do Facebook: ${(res.data || []).length} página(s)`);
  } catch (e) {
    tried.push(`Páginas do Facebook: ${errorMessage(e)}`);
  }

  const { adAccount } = metaConfig();
  if (!found.length && adAccount) {
    try {
      const res = await graph(`${adAccount}/connected_instagram_accounts`, { fields: "id,username", limit: 100 });
      for (const a of res.data || []) add(a.id, a.username, "conta de anúncios");
      tried.push(`Conta de anúncios: ${(res.data || []).length} conta(s) do Instagram`);
    } catch (e) {
      tried.push(`Conta de anúncios: ${errorMessage(e)}`);
    }
  }

  if (!found.length) {
    try {
      const res = await graph("me/businesses", { fields: "name,owned_instagram_accounts{id,username}", limit: 50 });
      for (const b of res.data || [])
        for (const a of b.owned_instagram_accounts?.data || []) add(a.id, a.username, `negócio "${b.name}"`);
      tried.push(`Gerenciador de Negócios: ${(res.data || []).length} negócio(s)`);
    } catch (e) {
      tried.push(`Gerenciador de Negócios: ${errorMessage(e)}`);
    }
  }
  return { found, tried };
}

export async function discoverIgUser(): Promise<{ id: string; warning?: string }> {
  const { found, tried } = await findIgCandidates();
  if (found.length === 0) {
    throw new MetaApiError(
      `Nenhuma conta do Instagram encontrada para este token (${tried.join("; ")}). ` +
        "Confira se a Página do Facebook com o Instagram vinculado foi adicionada como ativo do usuário do sistema, " +
        "ou cadastre META_IG_USER_ID na Vercel. Detalhes em /diagnostico.",
    );
  }
  if (found.length === 1) return { id: found[0].id };
  const list = found.map((f) => `@${f.username} (ID ${f.id})`).join(", ");
  return {
    id: found[0].id,
    warning: `O token acessa ${found.length} contas do Instagram: ${list}. Mostrando @${found[0].username}. Para escolher outra, cadastre META_IG_USER_ID na Vercel com o ID desejado.`,
  };
}

export async function fetchIgReport(period: Period, igUserOverride?: string): Promise<IgReport> {
  const igUser = igUserOverride || metaConfig().igUser;
  const warnings: string[] = [];

  // Perfil é obrigatório: se falhar (token/ID inválidos), a página mostra o erro.
  const profileRes = await graph(igUser, {
    fields: "username,name,profile_picture_url,followers_count,follows_count,media_count",
  });

  const sinceTs = new Date(period.since + "T00:00:00-03:00").getTime();
  const untilTs = new Date(period.until + "T23:59:59-03:00").getTime();

  const [totalsMap, follows, daily, mediaRaw, storiesRaw] = await Promise.all([
    accountTotals(
      igUser,
      TOTAL_METRICS.map((t) => t.metric),
      period,
      warnings,
    ),
    newFollowers(igUser, period, warnings),
    reachDaily(igUser, period, warnings),
    graphAll(
      `${igUser}/media`,
      {
        fields: "id,caption,media_type,media_product_type,media_url,thumbnail_url,permalink,timestamp,like_count,comments_count",
        limit: 100,
      },
      { stopWhen: (page: any[]) => page.some((m) => new Date(m.timestamp).getTime() < sinceTs) },
    ).catch((e) => {
      warnings.push(`Posts indisponíveis: ${errorMessage(e)}`);
      return [] as any[];
    }),
    // A Meta só lista stories das últimas 24h (e só dá métricas nesse intervalo).
    graphAll(`${igUser}/stories`, { fields: "id,media_type,media_url,thumbnail_url,permalink,timestamp" }).catch((e) => {
      warnings.push(`Stories indisponíveis: ${errorMessage(e)}`);
      return [] as any[];
    }),
  ]);

  const totals = Object.fromEntries(TOTAL_METRICS.map((t) => [t.key, totalsMap[t.metric] ?? null])) as IgTotals;
  totals.newFollowers = follows;
  totals.engagementRate =
    totals.interactions != null && totals.reach ? (totals.interactions / totals.reach) * 100 : null;

  if (chunkRange(period.since, period.until, 30).length > 1 && [...UNIQUE_METRICS].some((m) => totalsMap[m] != null)) {
    warnings.push(
      "Períodos acima de 30 dias: alcance e contas com engajamento são a soma de blocos de 30 dias (a mesma pessoa pode ser contada mais de uma vez).",
    );
  }

  const inPeriod = mediaRaw.filter((m: any) => {
    const t = new Date(m.timestamp).getTime();
    return t >= sinceTs && t <= untilTs;
  });

  let postsWithoutInsights = 0;
  const posts: IgPost[] = await pool(inPeriod, 8, async (m: any) => {
    const ins = await mediaInsights(m.id, POST_METRICS);
    if (!Object.keys(ins).length) postsWithoutInsights++;
    const likes = Number(m.like_count ?? 0);
    const comments = Number(m.comments_count ?? 0);
    const interactions = ins.total_interactions ?? likes + comments + (ins.saved ?? 0) + (ins.shares ?? 0);
    const reach = ins.reach ?? null;
    return {
      id: m.id,
      caption: m.caption || "",
      type: postType(m),
      thumb: m.thumbnail_url || m.media_url || null,
      permalink: m.permalink,
      timestamp: m.timestamp,
      likes,
      comments,
      saves: ins.saved ?? null,
      shares: ins.shares ?? null,
      reach,
      views: ins.views ?? null,
      interactions,
      engagementRate: reach ? (interactions / reach) * 100 : null,
    };
  });
  if (postsWithoutInsights) {
    warnings.push(`Sem métricas para ${postsWithoutInsights} post(s) (a Meta não devolveu insights para eles).`);
  }

  const stories: IgStory[] = await pool(storiesRaw, 8, async (s: any) => {
    const ins = await mediaInsights(s.id, STORY_METRICS);
    return {
      id: s.id,
      thumb: s.thumbnail_url || s.media_url || null,
      permalink: s.permalink,
      timestamp: s.timestamp,
      reach: ins.reach ?? null,
      views: ins.views ?? null,
      replies: ins.replies ?? null,
      shares: ins.shares ?? null,
      interactions: ins.total_interactions ?? null,
    };
  });

  return {
    demo: false,
    period,
    profile: {
      username: profileRes.username,
      name: profileRes.name || "",
      picture: profileRes.profile_picture_url || null,
      followers: Number(profileRes.followers_count ?? 0),
      follows: Number(profileRes.follows_count ?? 0),
      mediaCount: Number(profileRes.media_count ?? 0),
    },
    totals,
    reachDaily: daily,
    posts,
    stories,
    warnings,
  };
}
