import { fmt, objectiveLabel } from "@/lib/format";
import type { AdMetrics, CampaignNode } from "@/lib/types";
import { StatusPill } from "./ui";

function Nums({ m }: { m: AdMetrics }) {
  return (
    <>
      <span className="n">{fmt.money(m.spend)}</span>
      <span className="n">{fmt.int(m.impressions)}</span>
      <span className="n">{fmt.pct(m.ctr)}</span>
      <span className="n">{fmt.int(m.conversations)}</span>
      <span className="n">{fmt.int(m.leads)}</span>
      <span className="n">{m.results ? fmt.money(m.cpr) : "—"}</span>
    </>
  );
}

export function CampaignTree({ campaigns }: { campaigns: CampaignNode[] }) {
  if (!campaigns.length) return <div className="card muted">Nenhuma campanha com veiculação no período.</div>;
  return (
    <div className="card tree tree-scroll">
      <div className="tree-inner">
        <div className="head">
          <span>Campanha › Conjunto › Anúncio</span>
          <span>Investimento</span>
          <span>Impressões</span>
          <span>CTR</span>
          <span>Conversas</span>
          <span>Leads</span>
          <span>Custo/resultado</span>
        </div>
        {campaigns.map((c) => (
          <details key={c.id} className="lvl1">
            <summary>
              <span>
                <span className="caret">▸</span>
                {c.name} <StatusPill status={c.status} />{" "}
                {c.objective ? <span className="pill">{objectiveLabel(c.objective)}</span> : null}
                <span className="muted small"> · {c.adsets.length} conjunto(s)</span>
                {c.metaResult ? (
                  <span className="small" style={{ display: "block", paddingLeft: 14, fontWeight: 400 }}>
                    Resultado (Meta): <b>{fmt.int(c.metaResult.value)}</b> {c.metaResult.label.toLowerCase()}
                    {c.metaResult.cost ? ` · ${fmt.money(c.metaResult.cost)} cada` : ""}
                  </span>
                ) : null}
              </span>
              <Nums m={c.metrics} />
            </summary>
            {c.adsets.map((s) => (
              <details key={s.id} className="lvl2">
                <summary>
                  <span>
                    <span className="caret">▸</span>
                    {s.name} <StatusPill status={s.status} />
                    <span className="muted small"> · {s.ads.length} anúncio(s)</span>
                  </span>
                  <Nums m={s.metrics} />
                </summary>
                {s.ads.map((a) => (
                  <div key={a.id} className="lvl3">
                    <span className="ad-cell" style={{ minWidth: 0 }}>
                      {a.thumbnail ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img className="thumb" style={{ width: 36, height: 36 }} src={a.thumbnail} alt="" loading="lazy" />
                      ) : null}
                      <span>{a.name} <StatusPill status={a.status} /></span>
                    </span>
                    <Nums m={a.metrics} />
                  </div>
                ))}
              </details>
            ))}
          </details>
        ))}
      </div>
    </div>
  );
}
