import { graph, graphAll, metaConfig, chunk, MetaApiError } from "./client";
import { last12Months } from "../period";
import type { AdMetrics, AdRow, AdsReport, CampaignNode, DayPoint, MonthPoint, Period } from "../types";

/**
 * Tipos de ação que contam como lead. Se a conta usar "lead" agregado, ele tem prioridade
 * (já soma formulário instantâneo + pixel); senão, somamos as fontes específicas.
 */
const LEAD_AGGREGATE = "lead";
const LEAD_PARTS = ["onsite_conversion.lead_grouped", "offsite_conversion.fb_pixel_lead", "onsite_web_lead"];
const CONVERSATION_ACTION = "onsite_conversion.messaging_conversation_started_7d";
/** Visitas ao perfil do Instagram vindas de anúncios (o nome da ação varia; casamos por trecho). */
const PROFILE_VISIT_MATCH = /profile_visit/;

type Action = { action_type: string; value: string };

const INSIGHT_FIELDS = [
  "spend",
  "impressions",
  "reach",
  "frequency",
  "clicks",
  "inline_link_clicks",
  "ctr",
  "cpc",
  "cpm",
  "actions",
].join(",");

function num(v: unknown): number {
  const n = typeof v === "string" ? parseFloat(v) : typeof v === "number" ? v : 0;
  return isFinite(n) ? n : 0;
}

function actionValue(actions: Action[] | undefined, type: string): number {
  return num(actions?.find((a) => a.action_type === type)?.value);
}

function leadsFrom(actions: Action[] | undefined): number {
  if (!actions) return 0;
  const agg = actions.find((a) => a.action_type === LEAD_AGGREGATE);
  if (agg) return num(agg.value);
  return LEAD_PARTS.reduce((s, t) => s + actionValue(actions, t), 0);
}

function profileVisitsFrom(actions: Action[] | undefined): number {
  if (!actions) return 0;
  return actions.filter((a) => PROFILE_VISIT_MATCH.test(a.action_type)).reduce((s, a) => s + num(a.value), 0);
}

export function emptyMetrics(): AdMetrics {
  return {
    spend: 0, impressions: 0, reach: 0, clicks: 0, linkClicks: 0, ctr: 0, cpc: 0, cpm: 0,
    leads: 0, cpl: 0, conversations: 0, profileVisits: 0, frequency: 0,
  };
}

export function metricsFromInsight(row: any): AdMetrics {
  const m: AdMetrics = {
    spend: num(row.spend),
    impressions: num(row.impressions),
    reach: num(row.reach),
    clicks: num(row.clicks),
    linkClicks: num(row.inline_link_clicks),
    ctr: num(row.ctr),
    cpc: num(row.cpc),
    cpm: num(row.cpm),
    leads: leadsFrom(row.actions),
    cpl: 0,
    conversations: actionValue(row.actions, CONVERSATION_ACTION),
    profileVisits: profileVisitsFrom(row.actions),
    frequency: num(row.frequency),
  };
  m.cpl = m.leads > 0 ? m.spend / m.leads : 0;
  return m;
}

/** Soma métricas de vários níveis e recalcula as taxas. O alcance somado é aproximado (pessoas podem se repetir). */
export function sumMetrics(list: AdMetrics[]): AdMetrics {
  const t = emptyMetrics();
  for (const m of list) {
    t.spend += m.spend;
    t.impressions += m.impressions;
    t.reach += m.reach;
    t.clicks += m.clicks;
    t.linkClicks += m.linkClicks;
    t.leads += m.leads;
    t.conversations += m.conversations;
    t.profileVisits += m.profileVisits;
  }
  return finishRates(t);
}

export function finishRates(t: AdMetrics): AdMetrics {
  t.ctr = t.impressions ? (t.clicks / t.impressions) * 100 : 0;
  t.cpc = t.clicks ? t.spend / t.clicks : 0;
  t.cpm = t.impressions ? (t.spend / t.impressions) * 1000 : 0;
  t.cpl = t.leads ? t.spend / t.leads : 0;
  t.frequency = t.reach ? t.impressions / t.reach : 0;
  return t;
}

function timeRange(since: string, until: string) {
  return JSON.stringify({ since, until });
}

export async function fetchAdsReport(period: Period): Promise<AdsReport> {
  const { adAccount } = metaConfig();
  const warnings: string[] = [];
  const range = timeRange(period.since, period.until);
  const year = last12Months();

  const [totalsRes, monthlyRes, dailyRes, adRows] = await Promise.all([
    graph(`${adAccount}/insights`, { fields: INSIGHT_FIELDS, time_range: range }),
    graph(`${adAccount}/insights`, {
      fields: INSIGHT_FIELDS,
      time_range: timeRange(year.since, year.until),
      time_increment: "monthly",
      limit: 50,
    }),
    graphAll(`${adAccount}/insights`, {
      fields: "spend,actions",
      time_range: range,
      time_increment: 1,
      limit: 400,
    }),
    graphAll(`${adAccount}/insights`, {
      level: "ad",
      fields: `ad_id,ad_name,adset_id,adset_name,campaign_id,campaign_name,${INSIGHT_FIELDS}`,
      time_range: range,
      limit: 500,
    }),
  ]);

  const totals = totalsRes.data?.[0] ? metricsFromInsight(totalsRes.data[0]) : emptyMetrics();

  const monthly: MonthPoint[] = (monthlyRes.data || []).map((r: any) => {
    const m = metricsFromInsight(r);
    return { month: String(r.date_start).slice(0, 7), spend: m.spend, leads: m.leads, cpl: m.cpl, ctr: m.ctr, clicks: m.clicks };
  });

  const daily: DayPoint[] = dailyRes.map((r: any) => ({
    date: r.date_start,
    spend: num(r.spend),
    leads: leadsFrom(r.actions),
  }));

  // Detalhes de anúncios, conjuntos e campanhas (status, miniatura, objetivo) — em lotes de 50 IDs.
  const adIds = [...new Set(adRows.map((r: any) => r.ad_id as string))];
  const adsetIds = [...new Set(adRows.map((r: any) => r.adset_id as string))];
  const campaignIds = [...new Set(adRows.map((r: any) => r.campaign_id as string))];

  const fetchByIds = async (ids: string[], fields: string) => {
    const out: Record<string, any> = {};
    for (const group of chunk(ids, 50)) {
      try {
        const res = await graph("", { ids: group.join(","), fields });
        Object.assign(out, res);
      } catch (e) {
        warnings.push(`Não foi possível carregar alguns detalhes: ${(e as MetaApiError).message}`);
      }
    }
    return out;
  };

  const [adInfo, adsetInfo, campaignInfo] = await Promise.all([
    fetchByIds(adIds, "effective_status,creative.thumbnail_width(400).thumbnail_height(400){thumbnail_url,image_url}"),
    fetchByIds(adsetIds, "effective_status"),
    fetchByIds(campaignIds, "effective_status,objective"),
  ]);

  const ads: AdRow[] = adRows.map((r: any) => {
    const info = adInfo[r.ad_id] || {};
    return {
      id: r.ad_id,
      name: r.ad_name,
      status: info.effective_status || "",
      campaignId: r.campaign_id,
      campaignName: r.campaign_name,
      adsetId: r.adset_id,
      adsetName: r.adset_name,
      thumbnail: info.creative?.image_url || info.creative?.thumbnail_url || null,
      metrics: metricsFromInsight(r),
    };
  });

  const campaigns = buildTree(ads, adsetInfo, campaignInfo);

  return { demo: false, period, totals, monthly, daily, campaigns, ads, warnings };
}

export function buildTree(
  ads: AdRow[],
  adsetInfo: Record<string, any> = {},
  campaignInfo: Record<string, any> = {},
): CampaignNode[] {
  const camps = new Map<string, CampaignNode>();
  for (const ad of ads) {
    let c = camps.get(ad.campaignId);
    if (!c) {
      c = {
        id: ad.campaignId,
        name: ad.campaignName,
        status: campaignInfo[ad.campaignId]?.effective_status || "",
        objective: campaignInfo[ad.campaignId]?.objective || "",
        metrics: emptyMetrics(),
        adsets: [],
      };
      camps.set(ad.campaignId, c);
    }
    let s = c.adsets.find((x) => x.id === ad.adsetId);
    if (!s) {
      s = { id: ad.adsetId, name: ad.adsetName, status: adsetInfo[ad.adsetId]?.effective_status || "", metrics: emptyMetrics(), ads: [] };
      c.adsets.push(s);
    }
    s.ads.push(ad);
  }
  for (const c of camps.values()) {
    for (const s of c.adsets) {
      s.ads.sort((a, b) => b.metrics.spend - a.metrics.spend);
      s.metrics = sumMetrics(s.ads.map((a) => a.metrics));
    }
    c.adsets.sort((a, b) => b.metrics.spend - a.metrics.spend);
    c.metrics = sumMetrics(c.adsets.map((s) => s.metrics));
  }
  return [...camps.values()].sort((a, b) => b.metrics.spend - a.metrics.spend);
}
