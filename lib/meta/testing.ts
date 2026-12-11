import { graph, graphAll, metaConfig, chunk, errorMessage } from "./client";
import {
  AD_DETAIL_FIELDS, COMMON_INSIGHT_PARAMS, INSIGHT_FIELDS, deriveCosts, emptyMetrics, metaResultFrom, metricsFromInsight,
} from "./ads";
import type { AdMetrics, TestAd, TestAdsReport, TestVerdict } from "../types";

/** Abaixo disso o anúncio ainda não tem entrega suficiente para comparar. */
export const MIN_IMPRESSIONS = 1000;

/**
 * Compara o anúncio novo com a média da conta (últimos 7 dias).
 * Usa o custo por resultado quando os dois têm resultado; senão, o CTR.
 * Margem de 15% para não chamar de melhor/pior o que é só ruído.
 */
export function verdictFor(m: AdMetrics, base: AdMetrics): { verdict: TestVerdict; reason: string } {
  if (m.impressions < MIN_IMPRESSIONS) {
    return { verdict: "poucos_dados", reason: `Menos de ${MIN_IMPRESSIONS.toLocaleString("pt-BR")} impressões` };
  }
  const pct = (x: number) => `${Math.abs(Math.round(x * 100))}%`;
  if (m.results > 0 && base.cpr > 0) {
    const diff = (m.cpr - base.cpr) / base.cpr; // negativo = mais barato = melhor
    if (diff <= -0.15) return { verdict: "melhor", reason: `Custo por resultado ${pct(diff)} menor que a média` };
    if (diff >= 0.15) return { verdict: "pior", reason: `Custo por resultado ${pct(diff)} maior que a média` };
    return { verdict: "na_media", reason: "Custo por resultado na média da conta" };
  }
  if (base.ctr > 0) {
    const diff = (m.ctr - base.ctr) / base.ctr; // positivo = melhor
    if (diff >= 0.15) return { verdict: "melhor", reason: `CTR ${pct(diff)} acima da média${m.results ? "" : " (ainda sem resultados)"}` };
    if (diff <= -0.15) return { verdict: "pior", reason: `CTR ${pct(diff)} abaixo da média${m.results ? "" : " (ainda sem resultados)"}` };
    return { verdict: "na_media", reason: `CTR na média da conta${m.results ? "" : " (ainda sem resultados)"}` };
  }
  return { verdict: "poucos_dados", reason: "Sem média da conta para comparar" };
}

export async function fetchTestAds(hours: number): Promise<TestAdsReport> {
  const { adAccount } = metaConfig();
  const warnings: string[] = [];
  const now = Date.now();
  const cutoff = now - hours * 3600 * 1000;

  const adFields = `id,name,created_time,effective_status,campaign{id,name},adset{id,name},${AD_DETAIL_FIELDS.replace(/^effective_status,/, "")}`;

  // 1) Anúncios criados na janela. Tenta filtrar na própria API; se a conta não aceitar o
  //    filtro por data de criação, busca os mais recentes e filtra aqui.
  let rawAds: any[];
  try {
    rawAds = await graphAll(`${adAccount}/ads`, {
      fields: adFields,
      filtering: JSON.stringify([{ field: "created_time", operator: "GREATER_THAN", value: Math.floor(cutoff / 1000) }]),
      limit: 200,
    }, { maxPages: 5 });
  } catch {
    rawAds = await graphAll(`${adAccount}/ads`, { fields: adFields, limit: 200 }, { maxPages: 5 });
  }
  const recent = rawAds.filter((a) => new Date(a.created_time).getTime() >= cutoff);

  // 2) Média da conta nos últimos 7 dias (base de comparação).
  const baseRes = await graph(`${adAccount}/insights`, {
    ...COMMON_INSIGHT_PARAMS, fields: INSIGHT_FIELDS, date_preset: "last_7d",
  }).catch((e) => {
    warnings.push(`Média da conta indisponível: ${errorMessage(e)}`);
    return { data: [] };
  });
  const baseline = baseRes.data?.[0] ? metricsFromInsight(baseRes.data[0]) : emptyMetrics();

  // 3) Métricas desde a criação de cada anúncio novo.
  const insightsById = new Map<string, any>();
  for (const ids of chunk(recent.map((a) => String(a.id)), 50)) {
    const base = {
      ...COMMON_INSIGHT_PARAMS,
      level: "ad",
      date_preset: "maximum",
      filtering: JSON.stringify([{ field: "ad.id", operator: "IN", value: ids }]),
      limit: 100,
    };
    try {
      let rows: any[];
      try {
        rows = await graphAll(`${adAccount}/insights`, { ...base, fields: `ad_id,${INSIGHT_FIELDS},results,cost_per_result` });
      } catch {
        rows = await graphAll(`${adAccount}/insights`, { ...base, fields: `ad_id,${INSIGHT_FIELDS}` });
      }
      for (const r of rows) insightsById.set(String(r.ad_id), r);
    } catch (e) {
      warnings.push(`Métricas de alguns anúncios novos indisponíveis: ${errorMessage(e)}`);
    }
  }

  const ads: TestAd[] = recent.map((a) => {
    const row = insightsById.get(String(a.id));
    const metrics = row ? metricsFromInsight(row) : emptyMetrics();
    const metaResult = row ? metaResultFrom(row) : undefined;
    if (metaResult && /profile_visit|profile_view|ig_profile/.test(metaResult.indicator) && !metrics.profileVisits) {
      metrics.profileVisits = metaResult.value;
    }
    if (metaResult && /follow/.test(metaResult.indicator) && !/unfollow/.test(metaResult.indicator) && !metrics.follows) {
      metrics.follows = metaResult.value;
      deriveCosts(metrics);
    }
    const v = verdictFor(metrics, baseline);
    return {
      id: String(a.id),
      name: a.name,
      status: a.effective_status || "",
      campaignId: a.campaign?.id || "",
      campaignName: a.campaign?.name || "",
      adsetId: a.adset?.id || "",
      adsetName: a.adset?.name || "",
      thumbnail: a.creative?.image_url || a.creative?.thumbnail_url || null,
      metrics,
      createdTime: a.created_time,
      hoursLive: Math.max(0, (now - new Date(a.created_time).getTime()) / 3600000),
      metaResult,
      verdict: v.verdict,
      verdictReason: v.reason,
    };
  });
  ads.sort((x, y) => y.createdTime.localeCompare(x.createdTime));

  return { demo: false, hours, baseline, ads, warnings };
}
