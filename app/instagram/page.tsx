import { getIgReport } from "@/lib/data";
import { resolvePeriod } from "@/lib/period";
import { fmt } from "@/lib/format";
import { Kpi, PageHead, Section, StatusBanners } from "@/components/ui";
import { HBarChart, TrendChart } from "@/components/charts";
import { PostsGrid } from "@/components/PostsGrid";

export const dynamic = "force-dynamic";
export const maxDuration = 60; // segundos: a coleta na Meta pode demorar

export default async function InstagramPage({ searchParams }: { searchParams: Promise<{ period?: string }> }) {
  const { period: key } = await searchParams;
  const period = resolvePeriod(key);
  const { data, error } = await getIgReport(period);
  const { profile: p, totals: t, posts, stories } = data;

  const byType = (["Reels", "Carrossel", "Imagem", "Vídeo"] as const)
    .map((type) => {
      const list = posts.filter((x) => x.type === type);
      const reach = list.reduce((s, x) => s + (x.reach ?? 0), 0);
      const inter = list.reduce((s, x) => s + x.interactions, 0);
      return { type, count: list.length, avgReach: list.length ? reach / list.length : 0, engagement: reach ? (inter / reach) * 100 : 0 };
    })
    .filter((x) => x.count > 0);

  const interactionsBreakdown = [
    { k: "Curtidas", v: t.likes },
    { k: "Comentários", v: t.comments },
    { k: "Salvamentos", v: t.saves },
    { k: "Compartilhamentos", v: t.shares },
  ].filter((x) => x.v != null);

  return (
    <>
      <PageHead title="Instagram" period={period} />
      <StatusBanners demo={data.demo} error={error} warnings={data.warnings} />

      <div className="card profile" style={{ marginTop: 16 }}>
        {p.picture ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img className="avatar" src={p.picture} alt="" />
        ) : (
          <div className="avatar">{p.username.slice(0, 1).toUpperCase()}</div>
        )}
        <div>
          <div style={{ fontWeight: 650, fontSize: 16 }}>@{p.username}</div>
          <div className="muted">{p.name}</div>
        </div>
        <div className="spacer" />
        <div className="profile-stats">
          <div><div className="muted small">Seguidores</div><div style={{ fontSize: 20, fontWeight: 650 }}>{fmt.int(p.followers)}</div></div>
          <div><div className="muted small">Seguindo</div><div style={{ fontSize: 20, fontWeight: 650 }}>{fmt.int(p.follows)}</div></div>
          <div><div className="muted small">Publicações (total)</div><div style={{ fontSize: 20, fontWeight: 650 }}>{fmt.int(p.mediaCount)}</div></div>
        </div>
      </div>

      <Section title="Resumo do período">
        <div className="grid kpis">
          <Kpi hero label="Alcance" value={fmt.int(t.reach)} hint="Contas únicas alcançadas" />
          <Kpi hero label="Taxa de engajamento" value={fmt.pct(t.engagementRate)} hint="Interações ÷ alcance" />
          <Kpi hero label="Novos seguidores" value={fmt.int(t.newFollowers)} />
          <Kpi label="Visualizações" value={fmt.int(t.views)} />
          <Kpi label="Visitas ao perfil" value={fmt.int(t.profileViews)} />
          <Kpi label="Contas com engajamento" value={fmt.int(t.accountsEngaged)} />
          <Kpi label="Interações totais" value={fmt.int(t.interactions)} />
          <Kpi label="Cliques no link da bio" value={fmt.int(t.websiteClicks)} />
          <Kpi label="Posts no feed" value={fmt.int(posts.length)} hint="Feed + Reels + Carrossel" />
          <Kpi label="Stories" value={fmt.int(stories.length)} hint="Ativos nas últimas 24h" />
        </div>
      </Section>

      <Section title="Alcance dia a dia">
        <div className="card">
          <TrendChart data={data.reachDaily} x="date" y="reach" name="Alcance" format="int" />
        </div>
      </Section>

      <Section title="Conteúdo por formato">
        <div className="grid two">
          <div className="card">
            <div className="chart-title">Quantidade de posts por formato</div>
            <HBarChart data={byType} x="type" y="count" name="Posts" format="int" />
          </div>
          <div className="card">
            <div className="chart-title">Alcance médio por post</div>
            <HBarChart data={byType} x="type" y="avgReach" name="Alcance médio" format="int" />
          </div>
          <div className="card">
            <div className="chart-title">Engajamento por formato</div>
            <HBarChart data={byType} x="type" y="engagement" name="Engajamento" format="pct" />
          </div>
          <div className="card">
            <div className="chart-title">Interações por tipo</div>
            <HBarChart data={interactionsBreakdown} x="k" y="v" name="Total" format="int" />
          </div>
        </div>
      </Section>

      <Section title="Melhores conteúdos" sub="Posts publicados no período. Clique para abrir no Instagram.">
        <PostsGrid posts={posts} />
      </Section>

      <Section
        title="Stories"
        sub="A Meta só fornece métricas de stories nas primeiras 24 horas. Para guardar o histórico, será preciso uma coleta diária (próxima etapa)."
      >
        {stories.length === 0 ? (
          <div className="card muted">Nenhum story ativo agora.</div>
        ) : (
          <div className="grid stories">
            {stories.map((s) => (
              <a key={s.id} className="card story" href={s.permalink} target="_blank" rel="noreferrer" style={{ textDecoration: "none", padding: 10 }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {s.thumb ? <img src={s.thumb} alt="" loading="lazy" /> : null}
                <div className="small muted" style={{ marginTop: 6 }}>{fmt.dateTime(s.timestamp)}</div>
                <div className="small" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 4, marginTop: 4 }}>
                  <span>Alcance <b>{fmt.int(s.reach)}</b></span>
                  <span>Visualiz. <b>{fmt.int(s.views)}</b></span>
                  <span>Respostas <b>{fmt.int(s.replies)}</b></span>
                  <span>Compart. <b>{fmt.int(s.shares)}</b></span>
                </div>
              </a>
            ))}
          </div>
        )}
      </Section>
    </>
  );
}
