import { getAdsReport } from "@/lib/data";
import { resolvePeriod } from "@/lib/period";
import { fmt } from "@/lib/format";
import { Kpi, PageHead, Section, StatusBanners } from "@/components/ui";
import { ColumnChart, TrendChart } from "@/components/charts";
import { AdsRanking } from "@/components/AdsRanking";
import { CampaignTree } from "@/components/CampaignTree";

export const dynamic = "force-dynamic";
export const maxDuration = 60; // segundos: a coleta na Meta pode demorar

export default async function AdsPage({ searchParams }: { searchParams: Promise<{ period?: string }> }) {
  const { period: key } = await searchParams;
  const period = resolvePeriod(key);
  const { data, error } = await getAdsReport(period);
  const t = data.totals;
  const activeCampaigns = data.campaigns.filter((c) => c.status === "ACTIVE").length;

  return (
    <>
      <PageHead title="Meta Ads" period={period} />
      <StatusBanners demo={data.demo} error={error} warnings={data.warnings} />

      <Section title="Resumo do período">
        <div className="grid kpis">
          <Kpi hero label="Investimento" value={fmt.money(t.spend)} />
          <Kpi hero label="Leads gerados" value={fmt.int(t.leads)} />
          <Kpi hero label="Custo por lead (CPL)" value={t.leads ? fmt.money(t.cpl) : "—"} />
          <Kpi label="Conversas iniciadas" value={fmt.int(t.conversations)} hint="WhatsApp / Direct" />
          <Kpi label="Visitas ao perfil (anúncios)" value={fmt.int(t.profileVisits)} />
          <Kpi label="CTR" value={fmt.pct(t.ctr)} hint={`${fmt.int(t.clicks)} cliques`} />
          <Kpi label="CPC" value={fmt.money(t.cpc)} />
          <Kpi label="CPM" value={fmt.money(t.cpm)} />
          <Kpi label="Impressões" value={fmt.int(t.impressions)} />
          <Kpi label="Alcance" value={fmt.int(t.reach)} hint={`Frequência ${fmt.dec(t.frequency)}`} />
          <Kpi label="Campanhas com veiculação" value={fmt.int(data.campaigns.length)} hint={`${activeCampaigns} ativas`} />
          <Kpi label="Anúncios com veiculação" value={fmt.int(data.ads.length)} />
        </div>
      </Section>

      <Section title="Evolução mensal" sub="Últimos 12 meses, independente do período selecionado.">
        <div className="grid two">
          <div className="card">
            <div className="chart-title">Investimento por mês</div>
            <ColumnChart data={data.monthly} x="month" y="spend" name="Investimento" format="money" xFormat="month" />
          </div>
          <div className="card">
            <div className="chart-title">Leads por mês</div>
            <ColumnChart data={data.monthly} x="month" y="leads" name="Leads" color="var(--series-2)" format="int" xFormat="month" />
          </div>
        </div>
        <div className="card" style={{ marginTop: 12 }}>
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr><th>Mês</th><th>Investimento</th><th>Leads</th><th>CPL</th><th>Cliques</th><th>CTR</th></tr>
              </thead>
              <tbody>
                {[...data.monthly].reverse().map((m) => (
                  <tr key={m.month}>
                    <td>{fmt.month(m.month)}</td>
                    <td>{fmt.money(m.spend)}</td>
                    <td>{fmt.int(m.leads)}</td>
                    <td>{m.leads ? fmt.money(m.cpl) : "—"}</td>
                    <td>{fmt.int(m.clicks)}</td>
                    <td>{fmt.pct(m.ctr)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </Section>

      <Section title="Dia a dia no período">
        <div className="grid two">
          <div className="card">
            <div className="chart-title">Investimento diário</div>
            <TrendChart data={data.daily} x="date" y="spend" name="Investimento" format="money" />
          </div>
          <div className="card">
            <div className="chart-title">Leads por dia</div>
            <TrendChart data={data.daily} x="date" y="leads" name="Leads" color="var(--series-2)" format="int" />
          </div>
        </div>
      </Section>

      <Section title="Ranking de anúncios" sub="Todos os anúncios com veiculação no período. Clique no título da coluna para ordenar.">
        <AdsRanking ads={data.ads} />
      </Section>

      <Section title="Estrutura das campanhas" sub="Clique para abrir campanha › conjunto de anúncios › anúncio.">
        <CampaignTree campaigns={data.campaigns} />
      </Section>
    </>
  );
}
