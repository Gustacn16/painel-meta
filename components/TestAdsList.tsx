"use client";

import { useMemo, useState } from "react";
import { fmt } from "@/lib/format";
import type { TestAd, TestVerdict } from "@/lib/types";
import { StatusPill } from "./ui";

const VERDICT: Record<TestVerdict, { label: string; icon: string; cls: string }> = {
  melhor: { label: "Acima da média", icon: "▲", cls: "v-good" },
  pior: { label: "Abaixo da média", icon: "▼", cls: "v-bad" },
  na_media: { label: "Na média", icon: "●", cls: "v-mid" },
  poucos_dados: { label: "Poucos dados", icon: "…", cls: "v-wait" },
};

const FILTERS: { key: "todos" | TestVerdict; label: string }[] = [
  { key: "todos", label: "Todos" },
  { key: "melhor", label: "Acima da média" },
  { key: "na_media", label: "Na média" },
  { key: "pior", label: "Abaixo da média" },
  { key: "poucos_dados", label: "Poucos dados" },
];

function live(h: number) {
  if (h < 1) return "há menos de 1h";
  if (h < 72) return `há ${Math.round(h)}h`;
  return `há ${Math.round(h / 24)} dias`;
}

export function TestAdsList({ ads }: { ads: TestAd[] }) {
  const [filter, setFilter] = useState<(typeof FILTERS)[number]["key"]>("todos");
  const list = useMemo(() => ads.filter((a) => filter === "todos" || a.verdict === filter), [ads, filter]);
  const count = (k: TestVerdict) => ads.filter((a) => a.verdict === k).length;

  return (
    <>
      <div className="toolbar">
        <div className="seg" role="group" aria-label="Filtrar">
          {FILTERS.map((f) => (
            <button key={f.key} aria-pressed={filter === f.key} onClick={() => setFilter(f.key)}>
              {f.label} ({f.key === "todos" ? ads.length : count(f.key)})
            </button>
          ))}
        </div>
      </div>
      {list.length === 0 ? <div className="card muted">Nenhum anúncio nesse filtro.</div> : null}
      <div className="grid posts">
        {list.map((a) => {
          const v = VERDICT[a.verdict];
          const m = a.metrics;
          return (
            <div key={a.id} className="card post">
              <div className="post-media">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {a.thumbnail ? <img src={a.thumbnail} alt="" loading="lazy" /> : <div style={{ aspectRatio: 1, background: "#eee" }} />}
                <span className={`verdict ${v.cls}`}>{v.icon} {v.label}</span>
              </div>
              <div className="body">
                <div className="meta">
                  <span>Subido {live(a.hoursLive)}</span>
                  <span>{fmt.dateTime(a.createdTime)}</span>
                </div>
                <div style={{ fontWeight: 600, fontSize: 13 }}>{a.name} <StatusPill status={a.status} /></div>
                <div className="small muted">{a.campaignName} › {a.adsetName}</div>
                <div className="small">{a.verdictReason}</div>
                <div className="stats">
                  <span>Investido<b>{fmt.money(m.spend)}</b></span>
                  <span>Impressões<b>{fmt.compact(m.impressions)}</b></span>
                  <span>CTR<b>{fmt.pct(m.ctr)}</b></span>
                  <span>CPC<b>{m.clicks ? fmt.money(m.cpc) : "—"}</b></span>
                  <span>Resultados<b>{fmt.int(m.results)}</b></span>
                  <span>Custo/result.<b>{m.results ? fmt.money(m.cpr) : "—"}</b></span>
                  <span>Conversas<b>{fmt.int(m.conversations)}</b></span>
                  <span>Leads<b>{fmt.int(m.leads)}</b></span>
                  <span>Visitas perfil<b>{fmt.int(m.profileVisits)}</b></span>
                </div>
                {a.metaResult ? (
                  <div className="small muted">
                    Resultado (Meta): {fmt.int(a.metaResult.value)} {a.metaResult.label.toLowerCase()}
                    {a.metaResult.cost ? ` · ${fmt.money(a.metaResult.cost)} cada` : ""}
                  </div>
                ) : null}
              </div>
            </div>
          );
        })}
      </div>
    </>
  );
}
