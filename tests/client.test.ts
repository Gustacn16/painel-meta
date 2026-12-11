import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";

const TOKEN = "EAAtesteTOKENsecreto1234567890abcdef";
process.env.META_ACCESS_TOKEN = TOKEN;

import { graph, graphAll, isRateLimitCode, MetaApiError, redact, retryConfig } from "../lib/meta/client";

const realFetch = globalThis.fetch;
let calls: string[] = [];

function mockFetch(responses: Array<{ status: number; body: any } | Error>) {
  calls = [];
  let i = 0;
  globalThis.fetch = (async (url: string) => {
    calls.push(String(url));
    const r = responses[Math.min(i++, responses.length - 1)];
    if (r instanceof Error) throw r;
    return new Response(JSON.stringify(r.body), { status: r.status, headers: { "content-type": "application/json" } });
  }) as typeof fetch;
}

beforeEach(() => {
  retryConfig.baseDelayMs = 0;
  retryConfig.attempts = 3;
});
afterEach(() => {
  globalThis.fetch = realFetch;
});

test("isRateLimitCode: códigos de limite da Meta", () => {
  for (const c of [4, 17, 32, 613, 80000, 80002, 80004, 80014]) assert.ok(isRateLimitCode(c), String(c));
  for (const c of [undefined, 1, 10, 100, 190, 200, 80015]) assert.ok(!isRateLimitCode(c), String(c));
});

test("redact: esconde o token e qualquer access_token em URL", () => {
  const msg = `falhou https://graph.facebook.com/v23.0/me?access_token=${TOKEN}&fields=id e token ${TOKEN}`;
  const out = redact(msg);
  assert.ok(!out.includes(TOKEN));
  assert.ok(out.includes("access_token=[oculto]"));
  assert.ok(!redact("chave EAABsomethingLong1234567890XYZ").includes("EAABsomethingLong1234567890XYZ"));
});

test("graph: tenta de novo em limite de chamadas e depois funciona", async () => {
  mockFetch([
    { status: 400, body: { error: { message: "User request limit reached", code: 17 } } },
    { status: 400, body: { error: { message: "Too many calls", code: 80004 } } },
    { status: 200, body: { ok: true } },
  ]);
  const res = await graph("act_1/insights", { fields: "spend" });
  assert.deepEqual(res, { ok: true });
  assert.equal(calls.length, 3);
});

test("graph: desiste após as tentativas com mensagem clara", async () => {
  mockFetch([{ status: 400, body: { error: { message: "Application request limit reached", code: 4 } } }]);
  await assert.rejects(graph("act_1/insights"), (e: any) => {
    assert.ok(e instanceof MetaApiError);
    assert.equal(e.code, 4);
    assert.match(e.message, /Limite de chamadas/);
    return true;
  });
  assert.equal(calls.length, 3);
});

test("graph: erro definitivo (métrica inválida) não tenta de novo", async () => {
  mockFetch([{ status: 400, body: { error: { message: "(#100) metric[0] must be one of ...", code: 100 } } }]);
  await assert.rejects(graph("123/insights"), /metric\[0\]/);
  assert.equal(calls.length, 1);
});

test("graph: token nunca aparece na mensagem de erro", async () => {
  mockFetch([
    { status: 400, body: { error: { message: `Invalid token ${TOKEN} em ?access_token=${TOKEN}`, code: 190 } } },
  ]);
  await assert.rejects(graph("me"), (e: any) => {
    assert.ok(!e.message.includes(TOKEN));
    return true;
  });
  mockFetch([new TypeError(`fetch failed for https://graph.facebook.com/v23.0/me?access_token=${TOKEN}`)]);
  await assert.rejects(graph("me"), (e: any) => {
    assert.ok(e instanceof MetaApiError);
    assert.ok(!e.message.includes(TOKEN));
    return true;
  });
  assert.equal(calls.length, 3);
});

test("graphAll: segue paging.next e respeita stopWhen", async () => {
  mockFetch([
    { status: 200, body: { data: [1, 2], paging: { next: "https://graph.facebook.com/v23.0/x?after=a" } } },
    { status: 200, body: { data: [3], paging: { next: "https://graph.facebook.com/v23.0/x?after=b" } } },
    { status: 200, body: { data: [4] } },
  ]);
  assert.deepEqual(await graphAll("x"), [1, 2, 3, 4]);
  assert.equal(calls.length, 3);

  mockFetch([
    { status: 200, body: { data: [1, 2], paging: { next: "https://graph.facebook.com/v23.0/x?after=a" } } },
    { status: 200, body: { data: [3] } },
  ]);
  assert.deepEqual(await graphAll<number>("x", {}, { stopWhen: (p) => p.includes(2) }), [1, 2]);
  assert.equal(calls.length, 1);
});

test("graphAll: maxPages não faz uma chamada a mais", async () => {
  mockFetch([{ status: 200, body: { data: [1], paging: { next: "https://graph.facebook.com/v23.0/x?after=a" } } }]);
  assert.deepEqual(await graphAll("x", {}, { maxPages: 2 }), [1, 1]);
  assert.equal(calls.length, 2);
});
