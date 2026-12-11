import { metaConfig, MetaApiError } from "./meta/client";
import { fetchAdsReport } from "./meta/ads";
import { fetchIgReport } from "./meta/instagram";
import { demoAds, demoIg } from "./demo";
import type { AdsReport, IgReport, Period } from "./types";

export type Result<T> = { data: T; error?: string };

export async function getAdsReport(period: Period): Promise<Result<AdsReport>> {
  const cfg = metaConfig();
  if (!cfg.token || !cfg.adAccount) return { data: demoAds(period) };
  try {
    return { data: await fetchAdsReport(period) };
  } catch (e) {
    return { data: demoAds(period), error: (e as MetaApiError).message };
  }
}

export async function getIgReport(period: Period): Promise<Result<IgReport>> {
  const cfg = metaConfig();
  if (!cfg.token || !cfg.igUser) return { data: demoIg(period) };
  try {
    return { data: await fetchIgReport(period) };
  } catch (e) {
    return { data: demoIg(period), error: (e as MetaApiError).message };
  }
}
