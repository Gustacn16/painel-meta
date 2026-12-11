import { getAdsReport } from "@/lib/data";
import { resolvePeriod } from "@/lib/period";
import { fmt } from "@/lib/format";
import { Kpi, PageHead, Section, StatusBanners } from "@/components/ui";
import { ColumnChart, TrendChart } from "@/components/charts";
import { AdsRanking } from "@/components/AdsRanking";
import { CampaignTree } from "@/components/CampaignTree";
import { AdsSubNav } from "@/components/AdsSubNav";

export const dynamic = "force-dynamic";
export const maxDuration = 60; // segundos: a coleta na Meta pode demorar

export default async function AdsPage({ searchParams }: { searchParams: Promise<{ period?: string }> }) {
  const { period: key } = await searchParams;
  const period = resolvePeriod(key);
  const { data, error } = await getAdsReport(period);
  const t = data.totals;
  const activeCampaigns = data.campaigns.filter((c) => c.status === "ACTIVE").length;
  // Custos só sobre o investimento das campanhas que geraram aquele resultado.
  const spendWith = (k: "profileVisits" | "follows") =>
    data.campaigns.filter((c) => c.metrics[k] > 0).reduce((s, c) => s + c.metrics.spend, 0);
  const costPerVisit = t.profileVisits ? spendWith("profileVisits") / t.profileVisits : null;
  const costPerAdFollow = t.follows ? spendWith("follows") / t.follows : null;
  const igFollowers = data.igNewFollowers ?? null;
  const costPerFollower = igFollowers ? t.spend / igFollowers : null;

  return (
    <>
      <PageHead title="Meta Ads" period={period} />
      <AdsSubNav />
      <StatusBanners demo={data.demo} error={error} warnings={data.warnings} />

      <Section title="Resumo do período">
        <div className="grid kpis">
          <Kpi hero label="Investimento" value={fmt.money(t.spend)} />
          <Kpi hero label="Resultados" value={fmt.int(t.results)} hint="Leads + conversas iniciadas" />
          <Kpi hero label="Custo por resultado" value={t.results ? fmt.money(t.cpr) : "—"} />
          <Kpi label="Conversas iniciadas" value={fmt.int(t.conversations)} hint={t.conversations ? `${fmt.money(t.cpConv)} por conversa · WhatsApp / Direct` : "WhatsApp / Direct"} />
          <Kpi label="Leads (formulário / site)" value={fmt.int(t.leads)} hint={t.leads ? `CPL ${fmt.money(t.cpl)}` : "Sem leads de formulário no período"} />
          <Kpi
            label="Visitas ao perfil (anúncios)"
            value={fmt.int(t.profileVisits)}
            hint={costPerVisit != null ? `${fmt.money(costPerVisit)} por visita` : "Nenhuma campanha de visita ao perfil no período"}
          />
          <Kpi
            label="Seguidores (anúncios)"
            value={fmt.int(t.follows)}
            hint={costPerAdFollow != null ? `${fmt.money(costPerAdFollow)} por seguidor` : "A Meta não informou seguidores atribuídos"}
          />
          <Kpi
            label="Custo por seguidor (geral)"
            value={costPerFollower != null ? fmt.money(costPerFollower) : "—"}
            hint={igFollowers != null ? `Investimento ÷ ${fmt.int(igFollowers)} seguidores novos no Instagram` : "Seguidores do Instagram indisponíveis"}
          />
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
            <div className="chart-title">Resultados por mês (leads + conversas)</div>
            <ColumnChart data={data.monthly} x="month" y="results" name="Resultados" color="var(--series-2)" format="int" xFormat="month" />
          </div>
        </div>
        <div className="card" style={{ marginTop: 12 }}>
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr><th>Mês</th><th>Investimento</th><th>Resultados</th><th>Custo/resultado</th><th>Conversas</th><th>Leads</th><th>CPL</th><th>Cliques</th><th>CTR</th></tr>
              </thead>
              <tbody>
                {[...data.monthly].reverse().map((m) => (
                  <tr key={m.month}>
                    <td>{fmt.month(m.month)}</td>
                    <td>{fmt.money(m.spend)}</td>
                    <td>{fmt.int(m.results)}</td>
                    <td>{m.results ? fmt.money(m.cpr) : "—"}</td>
                    <td>{fmt.int(m.conversations)}</td>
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
            <div className="chart-title">Resultados por dia (leads + conversas)</div>
            <TrendChart data={data.daily} x="date" y="results" name="Resultados" color="var(--series-2)" format="int" />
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
