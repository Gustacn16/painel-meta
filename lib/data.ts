import { metaConfig, MetaApiError } from "./meta/client";
import { fetchAdsReport } from "./meta/ads";
import { discoverIgUser, fetchIgReport, newFollowers } from "./meta/instagram";
import { demoAds, demoIg } from "./demo";
import type { AdsReport, IgReport, Period } from "./types";

export type Result<T> = { data: T; error?: string };

export async function getAdsReport(period: Period): Promise<Result<AdsReport>> {
  const cfg = metaConfig();
  if (!cfg.token || !cfg.adAccount) return { data: demoAds(period) };
  try {
    const report = await fetchAdsReport(period);
    // Seguidores novos do Instagram no período, para o "custo por seguidor (geral)".
    try {
      const igUser = await resolveIgUser();
      report.igNewFollowers = await newFollowers(igUser.id, period, report.warnings);
    } catch (e) {
      report.warnings.push(`Seguidores do Instagram indisponíveis para o custo por seguidor: ${(e as MetaApiError).message}`);
    }
    return { data: report };
  } catch (e) {
    return { data: demoAds(period), error: (e as MetaApiError).message };
  }
}

export async function getIgReport(period: Period): Promise<Result<IgReport>> {
  const cfg = metaConfig();
  if (!cfg.token) return { data: demoIg(period) };
  try {
    const found = await resolveIgUser();
    const report = await fetchIgReport(period, found.id);
    if (found.warning) report.warnings.unshift(found.warning);
    return { data: report };
  } catch (e) {
    return { data: demoIg(period), error: (e as MetaApiError).message };
  }
}

/** ID do Instagram: o cadastrado em META_IG_USER_ID ou, se não houver, o descoberto pelo token. */
export async function resolveIgUser(): Promise<{ id: string; warning?: string }> {
  const cfg = metaConfig();
  if (cfg.igUser) return { id: cfg.igUser };
  return discoverIgUser();
}
