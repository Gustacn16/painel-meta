import { test } from "node:test";
import assert from "node:assert/strict";
import {
  buildTree,
  emptyMetrics,
  finishRates,
  leadsFrom,
  metricsFromInsight,
  profileVisitsFrom,
  sumMetrics,
} from "../lib/meta/ads";
import type { AdMetrics, AdRow } from "../lib/types";

test("leadsFrom: usa só o agregado `lead` quando presente (sem contar duas vezes)", () => {
  const actions = [
    { action_type: "lead", value: "10" },
    { action_type: "onsite_conversion.lead_grouped", value: "6" },
    { action_type: "offsite_conversion.fb_pixel_lead", value: "4" },
    { action_type: "onsite_web_lead", value: "4" },
  ];
  assert.equal(leadsFrom(actions), 10);
});

test("leadsFrom: sem agregado soma formulário + pixel", () => {
  assert.equal(
    leadsFrom([
      { action_type: "onsite_conversion.lead_grouped", value: "6" },
      { action_type: "offsite_conversion.fb_pixel_lead", value: "4" },
    ]),
    10,
  );
});

test("leadsFrom: onsite_web_lead não soma junto com o lead do pixel", () => {
  assert.equal(
    leadsFrom([
      { action_type: "offsite_conversion.fb_pixel_lead", value: "4" },
      { action_type: "onsite_web_lead", value: "4" },
    ]),
    4,
  );
  assert.equal(leadsFrom([{ action_type: "onsite_web_lead", value: "3" }]), 3);
});

test("leadsFrom: vazio, indefinido e valores inválidos", () => {
  assert.equal(leadsFrom(undefined), 0);
  assert.equal(leadsFrom([]), 0);
  assert.equal(leadsFrom([{ action_type: "link_click", value: "50" }]), 0);
  assert.equal(leadsFrom([{ action_type: "lead", value: "abc" }]), 0);
});

test("profileVisitsFrom: pega o maior entre nomes duplicados em vez de somar", () => {
  assert.equal(
    profileVisitsFrom([
      { action_type: "ig_profile_visit", value: "7" },
      { action_type: "onsite_conversion.ig_profile_visit", value: "7" },
      { action_type: "link_click", value: "99" },
    ]),
    7,
  );
  assert.equal(profileVisitsFrom(undefined), 0);
});

test("metricsFromInsight: converte strings da API e calcula CPL", () => {
  const m = metricsFromInsight({
    spend: "150.50",
    impressions: "10000",
    reach: "4000",
    frequency: "2.5",
    clicks: "200",
    inline_link_clicks: "120",
    ctr: "2",
    cpc: "0.7525",
    cpm: "15.05",
    actions: [
      { action_type: "lead", value: "5" },
      { action_type: "onsite_conversion.messaging_conversation_started_7d", value: "3" },
      { action_type: "ig_profile_visit", value: "9" },
    ],
  });
  assert.equal(m.spend, 150.5);
  assert.equal(m.impressions, 10000);
  assert.equal(m.reach, 4000);
  assert.equal(m.frequency, 2.5);
  assert.equal(m.clicks, 200);
  assert.equal(m.linkClicks, 120);
  assert.equal(m.ctr, 2);
  assert.equal(m.leads, 5);
  assert.equal(m.cpl, 30.1);
  assert.equal(m.conversations, 3);
  assert.equal(m.profileVisits, 9);
});

test("metricsFromInsight: linha sem ações nem campos vira zeros", () => {
  assert.deepEqual(metricsFromInsight({}), emptyMetrics());
});

function metrics(p: Partial<AdMetrics>): AdMetrics {
  return { ...emptyMetrics(), ...p };
}

test("sumMetrics: soma contagens e recalcula as taxas", () => {
  const t = sumMetrics([
    metrics({ spend: 100, impressions: 10000, reach: 5000, clicks: 100, linkClicks: 50, leads: 4, conversations: 1, profileVisits: 2, ctr: 99 }),
    metrics({ spend: 50, impressions: 5000, reach: 2500, clicks: 50, linkClicks: 25, leads: 1, conversations: 2, profileVisits: 3 }),
  ]);
  assert.equal(t.spend, 150);
  assert.equal(t.impressions, 15000);
  assert.equal(t.reach, 7500);
  assert.equal(t.clicks, 150);
  assert.equal(t.linkClicks, 75);
  assert.equal(t.leads, 5);
  assert.equal(t.conversations, 3);
  assert.equal(t.profileVisits, 5);
  assert.equal(t.ctr, 1); // 150 / 15000 * 100
  assert.equal(t.cpc, 1);
  assert.equal(t.cpm, 10);
  assert.equal(t.cpl, 30);
  assert.equal(t.frequency, 2);
});

test("finishRates: sem divisão por zero", () => {
  const t = finishRates(emptyMetrics());
  assert.equal(t.ctr, 0);
  assert.equal(t.cpc, 0);
  assert.equal(t.cpm, 0);
  assert.equal(t.cpl, 0);
  assert.equal(t.frequency, 0);
  assert.deepEqual(sumMetrics([]), emptyMetrics());
});

function ad(id: string, campaignId: string, adsetId: string, spend: number, leads = 0): AdRow {
  return {
    id,
    name: `Anúncio ${id}`,
    status: "ACTIVE",
    campaignId,
    campaignName: `Campanha ${campaignId}`,
    adsetId,
    adsetName: `Conjunto ${adsetId}`,
    thumbnail: null,
    metrics: metrics({ spend, leads, impressions: spend * 100, clicks: spend }),
  };
}

test("buildTree: agrupa campanha › conjunto › anúncio, soma e ordena por investimento", () => {
  const tree = buildTree(
    [ad("a1", "c1", "s1", 10, 1), ad("a2", "c1", "s1", 30, 2), ad("a3", "c1", "s2", 5), ad("a4", "c2", "s3", 100, 4)],
    { s1: { effective_status: "ACTIVE" }, s2: { effective_status: "PAUSED" } },
    { c1: { effective_status: "ACTIVE", objective: "OUTCOME_LEADS" } },
  );
  assert.deepEqual(tree.map((c) => c.id), ["c2", "c1"]);
  const c1 = tree[1];
  assert.equal(c1.objective, "OUTCOME_LEADS");
  assert.equal(c1.status, "ACTIVE");
  assert.equal(c1.metrics.spend, 45);
  assert.equal(c1.metrics.leads, 3);
  assert.equal(c1.metrics.cpl, 15);
  assert.deepEqual(c1.adsets.map((s) => s.id), ["s1", "s2"]);
  assert.equal(c1.adsets[1].status, "PAUSED");
  assert.deepEqual(c1.adsets[0].ads.map((a) => a.id), ["a2", "a1"]);
  // Sem info de conjunto/campanha: status/objetivo vazios, sem quebrar.
  assert.equal(tree[0].status, "");
  assert.equal(tree[0].objective, "");
  assert.equal(tree[0].adsets[0].status, "");
});

test("buildTree: lista vazia", () => {
  assert.deepEqual(buildTree([]), []);
});

test("deriveCosts: resultados = leads + conversas e custos por tipo", async () => {
  const { deriveCosts, emptyMetrics } = await import("../lib/meta/ads");
  const m = deriveCosts({ ...emptyMetrics(), spend: 2255.54, leads: 0, conversations: 175 });
  assert.equal(m.results, 175);
  assert.equal(m.cpl, 0);
  assert.ok(Math.abs(m.cpConv - 12.8888) < 0.001);
  assert.ok(Math.abs(m.cpr - 12.8888) < 0.001);
  const n = deriveCosts({ ...emptyMetrics(), spend: 300, leads: 10, conversations: 20 });
  assert.equal(n.results, 30);
  assert.equal(n.cpr, 10);
  assert.equal(n.cpl, 30);
  assert.equal(n.cpConv, 15);
});

test("followsFrom: conta seguidores e ignora unfollow", async () => {
  const { followsFrom } = await import("../lib/meta/ads");
  assert.equal(followsFrom([{ action_type: "onsite_conversion.ig_follow", value: "12" }, { action_type: "ig_unfollow", value: "3" }]), 12);
  assert.equal(followsFrom([{ action_type: "link_click", value: "5" }]), 0);
});

test("metaResultFrom: lê a coluna Resultados da Meta", async () => {
  const { metaResultFrom } = await import("../lib/meta/ads");
  const r = metaResultFrom({
    spend: "100",
    results: [{ indicator: "actions:onsite_conversion.messaging_conversation_started_7d", values: [{ value: "25" }] }],
    cost_per_result: [{ indicator: "actions:onsite_conversion.messaging_conversation_started_7d", values: [{ value: "4" }] }],
  });
  assert.equal(r?.value, 25);
  assert.equal(r?.cost, 4);
  assert.equal(r?.label, "Conversas iniciadas");
  assert.equal(metaResultFrom({ spend: "10" }), undefined);
});

test("applyMetaResults: usa visitas ao perfil da Meta quando as ações não trazem", async () => {
  const { applyMetaResults, emptyMetrics, deriveCosts } = await import("../lib/meta/ads");
  const camp = {
    id: "c2", name: "Perfil", status: "ACTIVE", objective: "OUTCOME_TRAFFIC", adsets: [],
    metrics: deriveCosts({ ...emptyMetrics(), spend: 50 }),
  };
  const totals = deriveCosts({ ...emptyMetrics(), spend: 150 });
  applyMetaResults([camp as any], totals, [
    { campaign_id: "c2", spend: "50", results: [{ indicator: "actions:ig_profile_visit", values: [{ value: "200" }] }] },
  ]);
  assert.equal(camp.metrics.profileVisits, 200);
  assert.equal(totals.profileVisits, 200);
  assert.equal((camp as any).metaResult.label, "Visitas ao perfil do Instagram");
});

test("verdictFor: compara anúncio novo com a média da conta", async () => {
  const { verdictFor } = await import("../lib/meta/testing");
  const { emptyMetrics, finishRates } = await import("../lib/meta/ads");
  const base = finishRates({ ...emptyMetrics(), spend: 1000, impressions: 100000, clicks: 1500, conversations: 100 }); // cpr 10, ctr 1,5%
  const mk = (p: object) => finishRates({ ...emptyMetrics(), ...p });
  assert.equal(verdictFor(mk({ spend: 10, impressions: 500, clicks: 10 }), base).verdict, "poucos_dados");
  assert.equal(verdictFor(mk({ spend: 70, impressions: 5000, clicks: 50, conversations: 10 }), base).verdict, "melhor"); // cpr 7
  assert.equal(verdictFor(mk({ spend: 150, impressions: 5000, clicks: 50, conversations: 10 }), base).verdict, "pior"); // cpr 15
  assert.equal(verdictFor(mk({ spend: 100, impressions: 5000, clicks: 76, conversations: 10 }), base).verdict, "na_media");
  assert.equal(verdictFor(mk({ spend: 40, impressions: 4000, clicks: 100 }), base).verdict, "melhor"); // sem resultado, CTR 2,5%
});
