import { graph, graphAll, metaConfig, pool, MetaApiError } from "./client";
import { chunkRange, eachDay } from "../period";
import type { IgPost, IgPostType, IgReport, IgStory, IgTotals, Period } from "../types";

function toUnix(day: string, endOfDay = false): number {
  // Meio-dia/fim do dia em horário de Brasília (UTC-3)
  const t = new Date(day + (endOfDay ? "T23:59:59-03:00" : "T00:00:00-03:00"));
  return Math.floor(t.getTime() / 1000);
}

/** Métricas de conta com total do período (metric_type=total_value). */
const TOTAL_METRICS: { key: keyof IgTotals; metric: string }[] = [
  { key: "reach", metric: "reach" },
  { key: "views", metric: "views" },
  { key: "profileViews", metric: "profile_views" },
  { key: "accountsEngaged", metric: "accounts_engaged" },
  { key: "interactions", metric: "total_interactions" },
  { key: "likes", metric: "likes" },
  { key: "comments", metric: "comments" },
  { key: "shares", metric: "shares" },
  { key: "saves", metric: "saves" },
  { key: "websiteClicks", metric: "website_clicks" },
];

async function accountTotal(igUser: string, metric: string, period: Period, warnings: string[]): Promise<number | null> {
  try {
    let sum = 0;
    for (const r of chunkRange(period.since, period.until, 30)) {
      const res = await graph(`${igUser}/insights`, {
        metric,
        period: "day",
        metric_type: "total_value",
        since: toUnix(r.since),
        until: toUnix(r.until, true),
      });
      sum += Number(res.data?.[0]?.total_value?.value ?? 0);
    }
    return sum;
  } catch (e) {
    warnings.push(`Métrica "${metric}" indisponível: ${(e as MetaApiError).message}`);
    return null;
  }
}

/** Seguidores ganhos no período (follows_and_unfollows, separado por tipo). */
async function newFollowers(igUser: string, period: Period, warnings: string[]): Promise<number | null> {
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
      const results = res.data?.[0]?.total_value?.breakdowns?.[0]?.results || [];
      const follower = results.find((x: any) => x.dimension_values?.[0] === "FOLLOWER");
      sum += Number(follower?.value ?? 0);
    }
    return sum;
  } catch (e) {
    warnings.push(`Novos seguidores indisponível: ${(e as MetaApiError).message}`);
    return null;
  }
}

async function reachDaily(igUser: string, period: Period, warnings: string[]) {
  const map = new Map<string, number>();
  try {
    for (const r of chunkRange(period.since, period.until, 30)) {
      const res = await graph(`${igUser}/insights`, {
        metric: "reach",
        period: "day",
        since: toUnix(r.since),
        until: toUnix(r.until, true),
      });
      for (const v of res.data?.[0]?.values || []) {
        const d = new Date(v.end_time);
        d.setUTCDate(d.getUTCDate() - 1); // end_time marca o fim do dia
        map.set(d.toISOString().slice(0, 10), Number(v.value));
      }
    }
  } catch (e) {
    warnings.push(`Alcance diário indisponível: ${(e as MetaApiError).message}`);
    return [];
  }
  return eachDay(period.since, period.until).map((date) => ({ date, reach: map.get(date) ?? 0 }));
}

function postType(m: any): IgPostType {
  if (m.media_product_type === "REELS") return "Reels";
  if (m.media_type === "CAROUSEL_ALBUM") return "Carrossel";
  if (m.media_type === "VIDEO") return "Vídeo";
  return "Imagem";
}

async function mediaInsights(id: string, metrics: string[]): Promise<Record<string, number>> {
  // Tenta tudo de uma vez; se alguma métrica não existir para esse formato, tenta uma a uma.
  const parse = (res: any) =>
    Object.fromEntries((res.data || []).map((d: any) => [d.name, Number(d.values?.[0]?.value ?? d.total_value?.value ?? 0)]));
  try {
    return parse(await graph(`${id}/insights`, { metric: metrics.join(",") }));
  } catch {
    const out: Record<string, number> = {};
    for (const m of metrics) {
      try {
        Object.assign(out, parse(await graph(`${id}/insights`, { metric: m })));
      } catch {
        /* métrica não suportada para esse tipo de mídia */
      }
    }
    return out;
  }
}

export async function fetchIgReport(period: Period): Promise<IgReport> {
  const { igUser } = metaConfig();
  const warnings: string[] = [];

  const profileRes = await graph(igUser, {
    fields: "username,name,profile_picture_url,followers_count,follows_count,media_count",
  });

  const sinceTs = new Date(period.since + "T00:00:00-03:00").getTime();
  const untilTs = new Date(period.until + "T23:59:59-03:00").getTime();

  const [totalsList, follows, daily, mediaRaw, storiesRaw] = await Promise.all([
    Promise.all(TOTAL_METRICS.map((t) => accountTotal(igUser, t.metric, period, warnings))),
    newFollowers(igUser, period, warnings),
    reachDaily(igUser, period, warnings),
    graphAll(
      `${igUser}/media`,
      {
        fields: "id,caption,media_type,media_product_type,media_url,thumbnail_url,permalink,timestamp,like_count,comments_count",
        limit: 100,
      },
      { stopWhen: (page: any[]) => page.some((m) => new Date(m.timestamp).getTime() < sinceTs) },
    ),
    graph(`${igUser}/stories`, { fields: "id,media_type,media_url,thumbnail_url,permalink,timestamp" }).catch((e) => {
      warnings.push(`Stories indisponíveis: ${(e as MetaApiError).message}`);
      return { data: [] };
    }),
  ]);

  const totals = Object.fromEntries(TOTAL_METRICS.map((t, i) => [t.key, totalsList[i]])) as IgTotals;
  totals.newFollowers = follows;
  totals.engagementRate =
    totals.interactions != null && totals.reach ? (totals.interactions / totals.reach) * 100 : null;

  const inPeriod = mediaRaw.filter((m: any) => {
    const t = new Date(m.timestamp).getTime();
    return t >= sinceTs && t <= untilTs;
  });

  const posts: IgPost[] = await pool(inPeriod, 8, async (m: any) => {
    const ins = await mediaInsights(m.id, ["reach", "saved", "shares", "views", "total_interactions"]);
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

  const stories: IgStory[] = await pool(storiesRaw.data || [], 8, async (s: any) => {
    const ins = await mediaInsights(s.id, ["reach", "views", "replies", "shares", "total_interactions"]);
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
