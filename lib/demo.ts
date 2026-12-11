/**
 * Dados de EXEMPLO, usados só quando as variáveis da Meta não estão configuradas.
 * A tela mostra um aviso "Dados de exemplo" sempre que isso acontece.
 */
import { buildTree, finishRates, emptyMetrics } from "./meta/ads";
import { verdictFor } from "./meta/testing";
import { eachDay, last12Months } from "./period";
import type { AdMetrics, AdRow, AdsReport, IgPost, IgPostType, IgReport, IgStory, Period } from "./types";

function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

function placeholder(label: string, hue: number): string {
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='400' height='400'><rect width='400' height='400' fill='hsl(${hue},45%,88%)'/><text x='200' y='210' font-family='system-ui,sans-serif' font-size='30' text-anchor='middle' fill='hsl(${hue},40%,30%)'>${label}</text></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

const CAMPAIGNS = [
  { name: "[LEADS] Pós-graduação Dermatologia", objective: "OUTCOME_LEADS" },
  { name: "[LEADS] Pós-graduação Medicina Estética", objective: "OUTCOME_LEADS" },
  { name: "[MSG] Soft Skills para Médicos — WhatsApp", objective: "OUTCOME_ENGAGEMENT" },
  { name: "[TRÁFEGO] Perfil Instagram", objective: "OUTCOME_TRAFFIC" },
];
const ADSETS = ["Médicos 25-45 | Interesses", "Lookalike 1% Alunos", "Remarketing 30d"];
const CREATIVES = ["Depoimento aluna", "Carrossel grade", "Vídeo coordenador", "Estático oferta", "Reels bastidores"];

export function demoAds(period: Period): AdsReport {
  const r = rng(42);
  const days = eachDay(period.since, period.until).length;
  const ads: AdRow[] = [];
  CAMPAIGNS.forEach((c, ci) => {
    ADSETS.forEach((s, si) => {
      CREATIVES.slice(0, 2 + ((ci + si) % 3)).forEach((cr, ai) => {
        const spend = Math.round((15 + r() * 60) * days * 100) / 100;
        const impressions = Math.round(spend * (60 + r() * 60));
        const clicks = Math.round(impressions * (0.006 + r() * 0.02));
        const leads = c.objective === "OUTCOME_LEADS" ? Math.round(spend / (18 + r() * 40)) : 0;
        const conversations = c.objective === "OUTCOME_ENGAGEMENT" ? Math.round(spend / (9 + r() * 15)) : 0;
        const profileVisits = c.objective === "OUTCOME_TRAFFIC" ? Math.round(clicks * (0.6 + r() * 0.3)) : 0;
        const follows = Math.round(profileVisits * (0.08 + r() * 0.06));
        const m: AdMetrics = finishRates({
          ...emptyMetrics(),
          spend, impressions, reach: Math.round(impressions / (1.3 + r())), clicks,
          linkClicks: Math.round(clicks * 0.7), leads, conversations, profileVisits, follows,
        });
        const id = `demo_${ci}_${si}_${ai}`;
        ads.push({
          id,
          name: `${cr} — v${ai + 1}`,
          status: r() > 0.25 ? "ACTIVE" : "PAUSED",
          campaignId: `c${ci}`,
          campaignName: c.name,
          adsetId: `c${ci}_s${si}`,
          adsetName: s,
          thumbnail: placeholder(cr.split(" ")[0], (ci * 70 + ai * 35) % 360),
          metrics: m,
        });
      });
    });
  });
  const campaignInfo = Object.fromEntries(
    CAMPAIGNS.map((c, i) => [`c${i}`, { effective_status: i === 3 ? "PAUSED" : "ACTIVE", objective: c.objective }]),
  );
  const adsetInfo = Object.fromEntries(ads.map((a) => [a.adsetId, { effective_status: "ACTIVE" }]));
  const campaigns = buildTree(ads, adsetInfo, campaignInfo);
  const totals = finishRates(
    ads.reduce((t, a) => {
      for (const k of ["spend", "impressions", "reach", "clicks", "linkClicks", "leads", "conversations", "profileVisits", "follows"] as const)
        t[k] += a.metrics[k];
      return t;
    }, emptyMetrics()),
  );

  const year = last12Months();
  const monthly = [];
  const start = new Date(year.since + "T12:00:00Z");
  for (let i = 0; i < 12; i++) {
    const d = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + i, 1));
    const spend = Math.round(18000 + r() * 22000 + i * 900);
    const leads = Math.round(spend / (28 + r() * 18));
    const conversations = Math.round(spend / (40 + r() * 30));
    const clicks = Math.round(spend * (1.4 + r()));
    const results = leads + conversations;
    monthly.push({
      month: d.toISOString().slice(0, 7), spend, leads, cpl: spend / leads, ctr: 1 + r() * 1.4, clicks,
      conversations, results, cpr: spend / results,
    });
  }

  const daily = eachDay(period.since, period.until).map((date) => {
    const spend = (totals.spend / days) * (0.75 + r() * 0.5);
    const leads = Math.round((totals.leads / days) * (0.6 + r() * 0.8));
    const conversations = Math.round((totals.conversations / days) * (0.6 + r() * 0.8));
    return { date, spend, leads, conversations, results: leads + conversations };
  });

  return { demo: true, period, totals, monthly, daily, campaigns, ads, igNewFollowers: Math.round(days * 22), warnings: [] };
}

export function demoIg(period: Period): IgReport {
  const r = rng(7);
  const days = eachDay(period.since, period.until);
  const reachDaily = days.map((date) => ({ date, reach: Math.round(3500 + r() * 5000) }));
  const reach = reachDaily.reduce((s, d) => s + d.reach, 0) * 0.62;
  const types: IgPostType[] = ["Reels", "Carrossel", "Imagem", "Reels", "Carrossel"];
  const topics = [
    "3 erros comuns na prescrição de ácidos",
    "Como funciona a pós em Dermatologia",
    "Bastidores da aula prática",
    "Comunicação de más notícias ao paciente",
    "Depoimento: do plantão à clínica própria",
    "Liderança em equipes de saúde",
    "Inscrições abertas — turma de março",
  ];
  const postCount = Math.max(3, Math.round(days.length / 2.2));
  const posts: IgPost[] = Array.from({ length: postCount }, (_, i) => {
    const type = types[i % types.length];
    const pReach = Math.round(1500 + r() * (type === "Reels" ? 22000 : 7000));
    const likes = Math.round(pReach * (0.02 + r() * 0.05));
    const comments = Math.round(likes * (0.03 + r() * 0.08));
    const saves = Math.round(likes * (0.1 + r() * 0.4));
    const shares = Math.round(likes * (0.05 + r() * 0.3));
    const interactions = likes + comments + saves + shares;
    const ts = new Date(days[Math.floor((i / postCount) * days.length)] + "T15:00:00-03:00").toISOString();
    return {
      id: `p${i}`,
      caption: topics[i % topics.length],
      type,
      thumb: placeholder(type, (i * 47) % 360),
      permalink: "https://www.instagram.com/",
      timestamp: ts,
      likes, comments, saves, shares,
      reach: pReach,
      views: Math.round(pReach * (1.3 + r())),
      interactions,
      engagementRate: (interactions / pReach) * 100,
    };
  });
  const stories: IgStory[] = Array.from({ length: 6 }, (_, i) => {
    const sReach = Math.round(600 + r() * 1400);
    return {
      id: `s${i}`,
      thumb: placeholder("Story", (i * 60 + 200) % 360),
      permalink: "https://www.instagram.com/",
      timestamp: new Date(Date.now() - i * 3.5 * 3600 * 1000).toISOString(),
      reach: sReach,
      views: Math.round(sReach * 1.2),
      replies: Math.round(r() * 12),
      shares: Math.round(r() * 8),
      interactions: Math.round(r() * 40),
    };
  });
  const sum = (k: "likes" | "comments" | "saves" | "shares") => posts.reduce((s, p) => s + (p[k] ?? 0), 0);
  const interactions = posts.reduce((s, p) => s + p.interactions, 0) * 1.15;
  return {
    demo: true,
    period,
    profile: { username: "perfil_exemplo", name: "Perfil de Exemplo", picture: null, followers: 48210, follows: 312, mediaCount: 1284 },
    totals: {
      reach: Math.round(reach),
      views: Math.round(reach * 3.1),
      profileViews: Math.round(reach * 0.06),
      accountsEngaged: Math.round(reach * 0.045),
      interactions: Math.round(interactions),
      likes: sum("likes"),
      comments: sum("comments"),
      shares: sum("shares"),
      saves: sum("saves"),
      websiteClicks: Math.round(reach * 0.004),
      newFollowers: Math.round(days.length * (18 + r() * 20)),
      engagementRate: (interactions / reach) * 100,
    },
    reachDaily,
    posts,
    stories,
    warnings: [],
  };
}

export function demoTestAds(hours: number): import("./types").TestAdsReport {
  const r = rng(99);
  const base = demoAds({ key: "7d", label: "", since: "2026-01-01", until: "2026-01-07" });
  const baseline = base.totals;
  const now = Date.now();
  const ads = base.ads.slice(0, 7).map((a, i) => {
    const hoursLive = Math.min(hours, 4 + i * 9 + r() * 6);
    const f = hoursLive / 24 / 7 * (0.5 + r());
    const m = finishRates({
      ...emptyMetrics(),
      spend: a.metrics.spend * f,
      impressions: Math.round(a.metrics.impressions * f),
      reach: Math.round(a.metrics.reach * f),
      clicks: Math.round(a.metrics.clicks * f * (0.6 + r() * 0.9)),
      linkClicks: Math.round(a.metrics.linkClicks * f),
      leads: Math.round(a.metrics.leads * f * (0.5 + r())),
      conversations: Math.round(a.metrics.conversations * f * (0.5 + r())),
      profileVisits: Math.round(a.metrics.profileVisits * f),
      follows: Math.round(a.metrics.follows * f),
    });
    const v = verdictFor(m, baseline);
    return {
      ...a,
      id: `t${i}`,
      name: a.name.replace(/v\d/, `teste ${i + 1}`),
      status: "ACTIVE",
      metrics: m,
      createdTime: new Date(now - hoursLive * 3600000).toISOString(),
      hoursLive,
      verdict: v.verdict,
      verdictReason: v.reason,
    };
  });
  return { demo: true, hours, baseline, ads, warnings: [] };
}
