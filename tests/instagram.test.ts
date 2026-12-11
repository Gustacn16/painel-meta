import { test } from "node:test";
import assert from "node:assert/strict";
import {
  dailySeriesFrom,
  followsFromBreakdown,
  parseMediaInsights,
  parseTotalValues,
  postType,
  toUnix,
} from "../lib/meta/instagram";

test("parseTotalValues: lê total_value por nome", () => {
  const res = {
    data: [
      { name: "reach", period: "day", total_value: { value: 1234 } },
      { name: "views", period: "day", total_value: { value: 5678 } },
      { name: "likes", period: "day", total_value: {} },
    ],
  };
  assert.deepEqual(parseTotalValues(res), { reach: 1234, views: 5678, likes: 0 });
  assert.deepEqual(parseTotalValues({}), {});
});

test("followsFromBreakdown: conta só FOLLOWER (quem seguiu)", () => {
  const res = {
    data: [
      {
        name: "follows_and_unfollows",
        total_value: {
          breakdowns: [
            {
              dimension_keys: ["follow_type"],
              results: [
                { dimension_values: ["FOLLOWER"], value: 42 },
                { dimension_values: ["NON_FOLLOWER"], value: 7 },
              ],
            },
          ],
        },
      },
    ],
  };
  assert.equal(followsFromBreakdown(res), 42);
  assert.equal(followsFromBreakdown({ data: [] }), 0);
});

test("dailySeriesFrom: end_time é o fim do dia, volta um dia", () => {
  const map = dailySeriesFrom({
    data: [
      {
        name: "reach",
        values: [
          { value: 10, end_time: "2026-05-02T07:00:00+0000" },
          { value: 20, end_time: "2026-05-03T07:00:00+0000" },
          { value: 5, end_time: "inválido" },
        ],
      },
    ],
  });
  assert.deepEqual([...map.entries()], [
    ["2026-05-01", 10],
    ["2026-05-02", 20],
  ]);
});

test("parseMediaInsights: aceita values[0] e total_value", () => {
  const res = {
    data: [
      { name: "reach", period: "lifetime", values: [{ value: 300 }] },
      { name: "views", total_value: { value: 900 } },
      { name: "saved", values: [{ value: "4" }] },
    ],
  };
  assert.deepEqual(parseMediaInsights(res), { reach: 300, views: 900, saved: 4 });
});

test("postType: classifica por media_product_type e media_type", () => {
  assert.equal(postType({ media_product_type: "REELS", media_type: "VIDEO" }), "Reels");
  assert.equal(postType({ media_product_type: "FEED", media_type: "CAROUSEL_ALBUM" }), "Carrossel");
  assert.equal(postType({ media_product_type: "FEED", media_type: "VIDEO" }), "Vídeo");
  assert.equal(postType({ media_product_type: "FEED", media_type: "IMAGE" }), "Imagem");
});

test("toUnix: início e fim do dia em UTC-3", () => {
  assert.equal(toUnix("2026-01-01"), Date.UTC(2026, 0, 1, 3) / 1000);
  assert.equal(toUnix("2026-01-01", true), Date.UTC(2026, 0, 2, 2, 59, 59) / 1000);
});

test("discoverIgUser: acha a conta do Instagram ligada às Páginas do token", async () => {
  const { discoverIgUser } = await import("../lib/meta/instagram");
  const { retryConfig } = await import("../lib/meta/client");
  retryConfig.baseDelayMs = 0;
  const original = globalThis.fetch;
  const reply = (body: unknown) =>
    (async () => new Response(JSON.stringify(body), { status: 200 })) as typeof fetch;
  try {
    globalThis.fetch = reply({ data: [{ name: "Página A" }, { name: "Página B", instagram_business_account: { id: "1784", username: "perfil_b" } }] });
    assert.deepEqual(await discoverIgUser(), { id: "1784" });

    globalThis.fetch = reply({
      data: [
        { name: "A", instagram_business_account: { id: "1", username: "a" } },
        { name: "B", instagram_business_account: { id: "2", username: "b" } },
      ],
    });
    const two = await discoverIgUser();
    assert.equal(two.id, "1");
    assert.match(two.warning || "", /2 contas/);

    globalThis.fetch = reply({ data: [{ name: "Sem IG" }] });
    await assert.rejects(discoverIgUser(), /Nenhuma conta do Instagram/);
  } finally {
    globalThis.fetch = original;
  }
});
