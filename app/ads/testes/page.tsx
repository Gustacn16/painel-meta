import Link from "next/link";
import { getTestAds } from "@/lib/data";
import { fmt } from "@/lib/format";
import { Kpi, Section, StatusBanners } from "@/components/ui";
import { AdsSubNav } from "@/components/AdsSubNav";
import { TestAdsList } from "@/components/TestAdsList";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const WINDOWS = [
  { h: 24, label: "24 horas" },
  { h: 48, label: "48 horas" },
  { h: 72, label: "72 horas" },
  { h: 168, label: "7 dias" },
];

export default async function TestesPage({ searchParams }: { searchParams: Promise<{ janela?: string; period?: string }> }) {
  const sp = await searchParams;
  const hours = WINDOWS.find((w) => String(w.h) === sp.janela)?.h ?? 72;
  const { data, error } = await getTestAds(hours);
  const b = data.baseline;
  const total = data.ads.reduce(
    (s, a) => ({ spend: s.spend + a.metrics.spend, results: s.results + a.metrics.results }),
    { spend: 0, results: 0 },
  );
  const keep = sp.period ? `&period=${sp.period}` : "";

  return (
    <>
      <div className="page-head">
        <h1>Meta Ads</h1>
        <span className="muted">Anúncios criados nas últimas {WINDOWS.find((w) => w.h === hours)!.label}</span>
      </div>
      <AdsSubNav />
      <StatusBanners demo={data.demo} error={error} warnings={data.warnings} />

      <Section title="Janela de teste">
        <div className="seg" role="group" aria-label="Janela">
          {WINDOWS.map((w) => (
            <Link key={w.h} href={`/ads/testes?janela=${w.h}${keep}`} aria-current={w.h === hours ? "page" : undefined}>
              Últimas {w.label}
            </Link>
          ))}
        </div>
      </Section>

      <Section title="Resumo dos testes" sub="Métricas desde que cada anúncio foi subido.">
        <div className="grid kpis">
          <Kpi hero label="Anúncios em teste" value={fmt.int(data.ads.length)} />
          <Kpi hero label="Investido nos testes" value={fmt.money(total.spend)} />
          <Kpi hero label="Resultados dos testes" value={fmt.int(total.results)} hint={total.results ? `${fmt.money(total.spend / total.results)} por resultado` : undefined} />
          <Kpi label="Acima da média" value={fmt.int(data.ads.filter((a) => a.verdict === "melhor").length)} />
          <Kpi label="Abaixo da média" value={fmt.int(data.ads.filter((a) => a.verdict === "pior").length)} />
        </div>
        <p className="small muted" style={{ marginTop: 10 }}>
          Média da conta nos últimos 7 dias (base de comparação): CTR {fmt.pct(b.ctr)} · CPC {fmt.money(b.cpc)} · custo por resultado{" "}
          {b.results ? fmt.money(b.cpr) : "—"}. Um anúncio só é comparado depois de 1.000 impressões; a diferença precisa passar de 15%.
        </p>
      </Section>

      <Section title="Anúncios">
        {data.ads.length === 0 ? (
          <div className="card muted">Nenhum anúncio criado nessa janela.</div>
        ) : (
          <TestAdsList ads={data.ads} />
        )}
      </Section>
    </>
  );
}
