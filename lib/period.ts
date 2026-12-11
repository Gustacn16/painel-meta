import type { Period } from "./types";

const TZ = "America/Sao_Paulo";

function todayInTz(): Date {
  const s = new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date());
  return new Date(s + "T12:00:00Z");
}

export function iso(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function addDays(d: Date, n: number): Date {
  const c = new Date(d);
  c.setUTCDate(c.getUTCDate() + n);
  return c;
}

export const PERIOD_OPTIONS = [
  { key: "7d", label: "Últimos 7 dias" },
  { key: "30d", label: "Últimos 30 dias" },
  { key: "90d", label: "Últimos 90 dias" },
  { key: "mes", label: "Este mês" },
  { key: "mes_passado", label: "Mês passado" },
  { key: "ano", label: "Este ano" },
] as const;

export function resolvePeriod(key?: string): Period {
  const today = todayInTz();
  const yesterday = addDays(today, -1);
  const opt = PERIOD_OPTIONS.find((o) => o.key === key) ?? PERIOD_OPTIONS[1];
  let since: Date;
  let until: Date = today;
  switch (opt.key) {
    case "7d":
      since = addDays(yesterday, -6);
      until = yesterday;
      break;
    case "90d":
      since = addDays(yesterday, -89);
      until = yesterday;
      break;
    case "mes":
      since = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 1, 12));
      break;
    case "mes_passado": {
      since = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - 1, 1, 12));
      until = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 0, 12));
      break;
    }
    case "ano":
      since = new Date(Date.UTC(today.getUTCFullYear(), 0, 1, 12));
      break;
    default:
      since = addDays(yesterday, -29);
      until = yesterday;
  }
  return { key: opt.key, label: opt.label, since: iso(since), until: iso(until) };
}

/** Os últimos 12 meses, incluindo o atual (para o gráfico de investimento por mês). */
export function last12Months(): { since: string; until: string } {
  const today = todayInTz();
  const since = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - 11, 1, 12));
  return { since: iso(since), until: iso(today) };
}

/** Divide um intervalo em blocos de até `maxDays` dias (a API do Instagram limita a 30). */
export function chunkRange(since: string, until: string, maxDays = 30): { since: string; until: string }[] {
  const out: { since: string; until: string }[] = [];
  let start = new Date(since + "T12:00:00Z");
  const end = new Date(until + "T12:00:00Z");
  while (start <= end) {
    const chunkEnd = addDays(start, maxDays - 1);
    const realEnd = chunkEnd > end ? end : chunkEnd;
    out.push({ since: iso(start), until: iso(realEnd) });
    start = addDays(realEnd, 1);
  }
  return out;
}

export function eachDay(since: string, until: string): string[] {
  const out: string[] = [];
  let d = new Date(since + "T12:00:00Z");
  const end = new Date(until + "T12:00:00Z");
  while (d <= end) {
    out.push(iso(d));
    d = addDays(d, 1);
  }
  return out;
}
