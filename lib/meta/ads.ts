import { graph, graphAll, metaConfig, chunk, errorMessage } from "./client";
import { last12Months } from "../period";
import type { AdMetrics, AdRow, AdsReport, CampaignNode, DayPoint, MetaResult, MonthPoint, Period } from "../types";

/**
 * O que conta como lead.
 *
 * `lead` é o tipo agregado ("Leads" no Gerenciador de Anúncios): já inclui formulário
 * instantâneo (onsite_conversion.lead_grouped) e pixel/API de conversões
 * (offsite_conversion.fb_pixel_lead). Se ele vier, usamos só ele — somar as partes junto
 * contaria o mesmo lead duas vezes.
 *
 * Sem o agregado, somamos: formulário instantâneo + pixel. `onsite_web_lead` é outro nome
 * para o lead do site já registrado pelo pixel, então só entra se o do pixel não vier.
 *
 * VERIFICAR: com dados reais, conferir se `lead` sempre bate com a coluna "Leads" do
 * Gerenciador e se `onsite_web_lead` de fato duplica `offsite_conversion.fb_pixel_lead`.
 */
const LEAD_AGGREGATE = "lead";
const LEAD_ONSITE = "onsite_conversion.lead_grouped";
const LEAD_PIXEL = "offsite_conversion.fb_pixel_lead";
const LEAD_PIXEL_ALT = "onsite_web_lead";

/** Conversas por mensagem iniciadas (janela de 7 dias, igual ao Gerenciador). */
const CONVERSATION_ACTION = "onsite_conversion.messaging_conversation_started_7d";

/**
 * Visitas ao perfil do Instagram vindas de anúncios. O nome do tipo de ação não é
 * padronizado entre contas/objetivos; casamos por trecho e usamos o MAIOR valor entre os
 * tipos encontrados (em vez de somar), porque a Meta às vezes devolve o mesmo evento com
 * dois nomes (ex.: com e sem prefixo `onsite_conversion.`).
 * VERIFICAR: confirmar com dados reais qual action_type aparece na conta (ex.:
 * `ig_profile_visit`, `onsite_conversion.ig_profile_visit`, `profile_visit`).
 */
const PROFILE_VISIT_MATCH = /profile_visit|profile_view|ig_profile/;

/**
 * Seguidores do Instagram ganhos pelos anúncios (ex.: campanhas de visita ao perfil).
 * Mesmo critério: casamos por trecho e usamos o maior valor. Exclui "unfollow".
 * VERIFICAR: confirmar o action_type real na página /diagnostico.
 */
const FOLLOW_MATCH = /follow/;
const FOLLOW_EXCLUDE = /unfollow/;

export type Action = { action_type: string; value: string | number };

export const INSIGHT_FIELDS = [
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

export function num(v: unknown): number {
  const n = typeof v === "string" ? parseFloat(v) : typeof v === "number" ? v : 0;
  return isFinite(n) ? n : 0;
}

function findAction(actions: Action[] | undefined, type: string): Action | undefined {
  return actions?.find((a) => a.action_type === type);
}

export function actionValue(actions: Action[] | undefined, type: string): number {
  return num(findAction(actions, type)?.value);
}

export function leadsFrom(actions: Action[] | undefined): number {
  if (!actions?.length) return 0;
  const agg = findAction(actions, LEAD_AGGREGATE);
  if (agg) return num(agg.value);
  const pixel = findAction(actions, LEAD_PIXEL) ?? findAction(actions, LEAD_PIXEL_ALT);
  return actionValue(actions, LEAD_ONSITE) + num(pixel?.value);
}

export function conversationsFrom(actions: Action[] | undefined): number {
  return actionValue(actions, CONVERSATION_ACTION);
}

export function followsFrom(actions: Action[] | undefined): number {
  if (!actions?.length) return 0;
  return actions
    .filter((a) => FOLLOW_MATCH.test(a.action_type) && !FOLLOW_EXCLUDE.test(a.action_type))
    .reduce((max, a) => Math.max(max, num(a.value)), 0);
}

export function profileVisitsFrom(actions: Action[] | undefined): number {
  if (!actions?.length) return 0;
  return actions
    .filter((a) => PROFILE_VISIT_MATCH.test(a.action_type))
    .reduce((max, a) => Math.max(max, num(a.value)), 0);
}

export function emptyMetrics(): AdMetrics {
  return {
    spend: 0, impressions: 0, reach: 0, clicks: 0, linkClicks: 0, ctr: 0, cpc: 0, cpm: 0,
    leads: 0, cpl: 0, conversations: 0, cpConv: 0, results: 0, cpr: 0, profileVisits: 0, follows: 0, cpf: 0, frequency: 0,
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
    conversations: conversationsFrom(row.actions),
    cpConv: 0,
    results: 0,
    cpr: 0,
    profileVisits: profileVisitsFrom(row.actions),
    follows: followsFrom(row.actions),
    cpf: 0,
    frequency: num(row.frequency),
  };
  return deriveCosts(m);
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
    t.follows += m.follows;
  }
  return finishRates(t);
}

export function finishRates(t: AdMetrics): AdMetrics {
  t.ctr = t.impressions ? (t.clicks / t.impressions) * 100 : 0;
  t.cpc = t.clicks ? t.spend / t.clicks : 0;
  t.cpm = t.impressions ? (t.spend / t.impressions) * 1000 : 0;
  t.frequency = t.reach ? t.impressions / t.reach : 0;
  return deriveCosts(t);
}

/** Calcula leads+conversas (resultados) e os custos por lead, por conversa e por resultado. */
export function deriveCosts(m: AdMetrics): AdMetrics {
  m.results = m.leads + m.conversations;
  m.cpl = m.leads ? m.spend / m.leads : 0;
  m.cpConv = m.conversations ? m.spend / m.conversations : 0;
  m.cpr = m.results ? m.spend / m.results : 0;
  m.cpf = m.follows ? m.spend / m.follows : 0;
  return m;
}

function timeRange(since: string, until: string) {
  return JSON.stringify({ since, until });
}

/**
 * Parâmetros comuns de insights. `use_unified_attribution_setting=true` faz a API usar a
 * janela de atribuição configurada em cada conjunto (a mesma do Gerenciador de Anúncios);
 * sem ele a API usa 7 dias clique / 1 dia visualização para tudo e os leads podem não bater.
 * VERIFICAR: confirmar que leads/CPL batem com o Gerenciador com esse parâmetro ligado.
 */
export const COMMON_INSIGHT_PARAMS = { use_unified_attribution_setting: true } as const;

/** Campos de detalhe por anúncio. Miniatura em 400x400 via parâmetros na expansão de campo. */
// VERIFICAR: a sintaxe `creative.thumbnail_width(400).thumbnail_height(400){...}` é aceita
// na prática, mas a documentação só mostra thumbnail_width/height como parâmetros de
// GET /{creative-id}. Se a miniatura vier 64x64, buscar o criativo direto com esses parâmetros.
export const AD_DETAIL_FIELDS = "effective_status,creative.thumbnail_width(400).thumbnail_height(400){thumbnail_url,image_url}";

export async function fetchAdsReport(period: Period): Promise<AdsReport> {
  const { adAccount } = metaConfig();
  const warnings: string[] = [];
  const range = timeRange(period.since, period.until);
  const year = last12Months();

  /** Consulta opcional: se falhar, vira aviso e a tela segue com o resto. */
  const soft = <T,>(label: string, p: Promise<T>, fallback: T): Promise<T> =>
    p.catch((e) => {
      warnings.push(`${label} indisponível: ${errorMessage(e)}`);
      return fallback;
    });

  // Os totais são obrigatórios: se falharem (token/conta inválidos), a página mostra o erro.
  const [totalsRes, monthlyRes, dailyRes, adRows] = await Promise.all([
    graph(`${adAccount}/insights`, { ...COMMON_INSIGHT_PARAMS, fields: INSIGHT_FIELDS, time_range: range }),
    soft(
      "Evolução mensal",
      graph(`${adAccount}/insights`, {
        ...COMMON_INSIGHT_PARAMS,
        fields: INSIGHT_FIELDS,
        time_range: timeRange(year.since, year.until),
        time_increment: "monthly",
        limit: 50,
      }),
      { data: [] } as any,
    ),
    soft(
      "Evolução diária",
      graphAll(`${adAccount}/insights`, {
        ...COMMON_INSIGHT_PARAMS,
        fields: "spend,actions",
        time_range: range,
        time_increment: 1,
        limit: 400,
      }),
      [] as any[],
    ),
    soft(
      "Lista de anúncios",
      graphAll(`${adAccount}/insights`, {
        ...COMMON_INSIGHT_PARAMS,
        level: "ad",
        fields: `ad_id,ad_name,adset_id,adset_name,campaign_id,campaign_name,${INSIGHT_FIELDS}`,
        time_range: range,
        // Páginas menores evitam o erro "reduza a quantidade de dados" em contas grandes.
        limit: 250,
      }),
      [] as any[],
    ),
  ]);

  // Coluna "Resultados" por campanha (como no Gerenciador). Opcional: se a conta/versão
  // não aceitar o campo, segue sem ele.
  const campaignResults = await graphAll(`${adAccount}/insights`, {
    ...COMMON_INSIGHT_PARAMS,
    level: "campaign",
    fields: "campaign_id,spend,results,cost_per_result",
    time_range: range,
    limit: 250,
  }).catch((e) => {
    warnings.push(`Resultados por campanha (coluna "Resultados" do Gerenciador) indisponíveis: ${errorMessage(e)}`);
    return [] as any[];
  });

  const totals = totalsRes.data?.[0] ? metricsFromInsight(totalsRes.data[0]) : emptyMetrics();

  const monthly: MonthPoint[] = (monthlyRes.data || []).map((r: any) => {
    const m = metricsFromInsight(r);
    return {
      month: String(r.date_start).slice(0, 7),
      spend: m.spend, leads: m.leads, cpl: m.cpl, ctr: m.ctr, clicks: m.clicks,
      conversations: m.conversations, results: m.results, cpr: m.cpr,
    };
  });

  const daily: DayPoint[] = dailyRes.map((r: any) => {
    const leads = leadsFrom(r.actions);
    const conversations = conversationsFrom(r.actions);
    return { date: r.date_start, spend: num(r.spend), leads, conversations, results: leads + conversations };
  });

  // Detalhes de anúncios, conjuntos e campanhas (status, miniatura, objetivo) — em lotes de 50 IDs
  // (máximo aceito pelo `?ids=`).
  const adIds = [...new Set(adRows.map((r: any) => r.ad_id as string))];
  const adsetIds = [...new Set(adRows.map((r: any) => r.adset_id as string))];
  const campaignIds = [...new Set(adRows.map((r: any) => r.campaign_id as string))];

  const fetchByIds = async (ids: string[], fields: string) => {
    const out: Record<string, any> = {};
    let failed = 0;
    let lastError = "";
    for (const group of chunk(ids, 50)) {
      try {
        Object.assign(out, await graph("", { ids: group.join(","), fields }));
      } catch (e) {
        // Um único ID apagado/sem acesso derruba o lote inteiro; tenta um a um.
        lastError = errorMessage(e);
        for (const id of group) {
          try {
            out[id] = await graph(id, { fields });
          } catch (e2) {
            failed++;
            lastError = errorMessage(e2);
          }
        }
      }
    }
    if (failed) warnings.push(`Não foi possível carregar detalhes de ${failed} item(ns): ${lastError}`);
    return out;
  };

  const [adInfo, adsetInfo, campaignInfo] = await Promise.all([
    fetchByIds(adIds, AD_DETAIL_FIELDS),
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
      // image_url só existe em criativos de imagem; vídeo/catálogo ficam com thumbnail_url.
      thumbnail: info.creative?.image_url || info.creative?.thumbnail_url || null,
      metrics: metricsFromInsight(r),
    };
  });

  const campaigns = buildTree(ads, adsetInfo, campaignInfo);
  applyMetaResults(campaigns, totals, campaignResults);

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

/** Nomes amigáveis para o indicador do campo `results` da Meta. */
export function resultLabel(indicator: string): string {
  const i = indicator.replace(/^actions:/, "");
  if (/messaging_conversation_started/.test(i)) return "Conversas iniciadas";
  if (/profile_visit|profile_view|ig_profile/.test(i)) return "Visitas ao perfil do Instagram";
  if (/follow/.test(i)) return "Seguidores no Instagram";
  if (/lead/.test(i)) return "Leads";
  if (/landing_page_view/.test(i)) return "Visualizações da página de destino";
  if (/link_click/.test(i)) return "Cliques no link";
  if (/reach/.test(i)) return "Alcance";
  if (/impressions/.test(i)) return "Impressões";
  if (/post_engagement/.test(i)) return "Engajamento com o post";
  if (/video_view|thruplay/.test(i)) return "Visualizações do vídeo";
  if (/purchase/.test(i)) return "Compras";
  return i;
}

function firstValue(x: any): number {
  if (x == null) return 0;
  if (Array.isArray(x.values)) return num(x.values[0]?.value);
  return num(x.value);
}

/**
 * Lê o campo `results` / `cost_per_result` (a coluna "Resultados" do Gerenciador).
 * Formato: [{ indicator: "actions:...", values: [{ value: "123" }] }].
 */
export function metaResultFrom(row: any): MetaResult | undefined {
  const r = Array.isArray(row?.results) ? row.results[0] : undefined;
  if (!r?.indicator) return undefined;
  const c = Array.isArray(row?.cost_per_result) ? row.cost_per_result[0] : undefined;
  const value = firstValue(r);
  const spend = num(row.spend);
  const cost = c ? firstValue(c) : value ? spend / value : 0;
  return { label: resultLabel(String(r.indicator)), indicator: String(r.indicator), value, cost };
}

/**
 * Junta a coluna "Resultados" da Meta a cada campanha. Quando o resultado oficial da
 * campanha é visita ao perfil ou seguidor e o número não veio nas ações, usa o da Meta —
 * assim campanhas de "visitas ao perfil do Instagram" aparecem certas no painel.
 */
export function applyMetaResults(campaigns: CampaignNode[], totals: AdMetrics, rows: any[]): void {
  const byId = new Map<string, MetaResult>();
  for (const r of rows) {
    const mr = metaResultFrom(r);
    if (mr && r.campaign_id) byId.set(String(r.campaign_id), mr);
  }
  let extraVisits = 0;
  let extraFollows = 0;
  for (const c of campaigns) {
    const mr = byId.get(c.id);
    if (!mr) continue;
    c.metaResult = mr;
    if (/profile_visit|profile_view|ig_profile/.test(mr.indicator) && c.metrics.profileVisits === 0) {
      c.metrics.profileVisits = mr.value;
      extraVisits += mr.value;
    }
    if (/follow/.test(mr.indicator) && !/unfollow/.test(mr.indicator) && c.metrics.follows === 0) {
      c.metrics.follows = mr.value;
      deriveCosts(c.metrics);
      extraFollows += mr.value;
    }
  }
  totals.profileVisits += extraVisits;
  totals.follows += extraFollows;
  deriveCosts(totals);
}
