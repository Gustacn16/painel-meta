import { test, mock } from "node:test";
import assert from "node:assert/strict";
import { chunkRange, eachDay, last12Months, resolvePeriod } from "../lib/period";

function at(isoInstant: string, fn: () => void) {
  mock.timers.enable({ apis: ["Date"], now: new Date(isoInstant) });
  try {
    fn();
  } finally {
    mock.timers.reset();
  }
}

test("resolvePeriod: últimos 30 dias termina ontem (fuso de São Paulo)", () => {
  // 02:00 UTC do dia 15 ainda é dia 14 em São Paulo.
  at("2026-03-15T02:00:00Z", () => {
    const p = resolvePeriod("30d");
    assert.equal(p.until, "2026-03-13");
    assert.equal(p.since, "2026-02-12");
    assert.equal(eachDay(p.since, p.until).length, 30);
  });
});

test("resolvePeriod: chave desconhecida cai em 30 dias", () => {
  at("2026-03-15T15:00:00Z", () => {
    assert.equal(resolvePeriod("xyz").key, "30d");
    assert.equal(resolvePeriod(undefined).key, "30d");
  });
});

test("resolvePeriod: 7d, 90d, mês, mês passado e ano", () => {
  at("2026-03-15T15:00:00Z", () => {
    assert.deepEqual(pick(resolvePeriod("7d")), ["2026-03-08", "2026-03-14"]);
    assert.deepEqual(pick(resolvePeriod("90d")), ["2025-12-15", "2026-03-14"]);
    assert.deepEqual(pick(resolvePeriod("mes")), ["2026-03-01", "2026-03-15"]);
    assert.deepEqual(pick(resolvePeriod("mes_passado")), ["2026-02-01", "2026-02-28"]);
    assert.deepEqual(pick(resolvePeriod("ano")), ["2026-01-01", "2026-03-15"]);
  });
  at("2026-01-10T15:00:00Z", () => {
    assert.deepEqual(pick(resolvePeriod("mes_passado")), ["2025-12-01", "2025-12-31"]);
  });
});

function pick(p: { since: string; until: string }) {
  return [p.since, p.until];
}

test("last12Months: do 1º dia de 11 meses atrás até hoje", () => {
  at("2026-03-15T15:00:00Z", () => {
    assert.deepEqual(last12Months(), { since: "2025-04-01", until: "2026-03-15" });
  });
});

test("chunkRange: blocos de até 30 dias, contíguos e sem sobreposição", () => {
  const chunks = chunkRange("2026-01-01", "2026-03-15", 30);
  assert.deepEqual(chunks, [
    { since: "2026-01-01", until: "2026-01-30" },
    { since: "2026-01-31", until: "2026-03-01" },
    { since: "2026-03-02", until: "2026-03-15" },
  ]);
  const days = chunks.flatMap((c) => eachDay(c.since, c.until));
  assert.deepEqual(days, eachDay("2026-01-01", "2026-03-15"));
  assert.deepEqual(chunkRange("2026-01-01", "2026-01-01"), [{ since: "2026-01-01", until: "2026-01-01" }]);
  assert.deepEqual(chunkRange("2026-01-02", "2026-01-01"), []);
});

test("eachDay: atravessa fim de mês e ano bissexto", () => {
  assert.deepEqual(eachDay("2028-02-28", "2028-03-01"), ["2028-02-28", "2028-02-29", "2028-03-01"]);
});
