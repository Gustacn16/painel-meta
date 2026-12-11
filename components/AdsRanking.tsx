"use client";

import { useMemo, useState } from "react";
import { fmt } from "@/lib/format";
import type { AdRow } from "@/lib/types";
import { StatusPill } from "./ui";

type Key = "profileVisits" | "follows" | "results" | "cpr" | "leads" | "cpl" | "ctr" | "spend" | "clicks" | "conversations" | "cpConv" | "impressions" | "cpc";

const COLS: { key: Key; label: string; f: (n: number) => string; lowerIsBetter?: boolean }[] = [
  { key: "spend", label: "Investimento", f: fmt.money },
  { key: "impressions", label: "Impressões", f: fmt.int },
  { key: "clicks", label: "Cliques", f: fmt.int },
  { key: "ctr", label: "CTR", f: fmt.pct },
  { key: "cpc", label: "CPC", f: fmt.money, lowerIsBetter: true },
  { key: "results", label: "Resultados", f: fmt.int },
  { key: "cpr", label: "Custo/resultado", f: fmt.money, lowerIsBetter: true },
  { key: "conversations", label: "Conversas", f: fmt.int },
  { key: "cpConv", label: "Custo/conversa", f: fmt.money, lowerIsBetter: true },
  { key: "leads", label: "Leads", f: fmt.int },
  { key: "cpl", label: "CPL", f: fmt.money, lowerIsBetter: true },
  { key: "profileVisits", label: "Visitas perfil", f: fmt.int },
  { key: "follows", label: "Seguidores", f: fmt.int },
];

const SORTS: { key: Key; label: string }[] = [
  { key: "results", label: "Mais resultados" },
  { key: "cpr", label: "Menor custo/resultado" },
  { key: "ctr", label: "Maior CTR" },
  { key: "spend", label: "Maior investimento" },
  { key: "conversations", label: "Mais conversas" },
  { key: "leads", label: "Mais leads" },
  { key: "profileVisits", label: "Mais visitas ao perfil" },
];

export function AdsRanking({ ads }: { ads: AdRow[] }) {
  const [sort, setSort] = useState<Key>("results");
  const [onlyActive, setOnlyActive] = useState(false);

  const rows = useMemo(() => {
    const col = COLS.find((c) => c.key === sort)!;
    const list = ads.filter((a) => a.metrics.spend > 0 && (!onlyActive || a.status === "ACTIVE"));
    return [...list].sort((a, b) => {
      const va = a.metrics[sort];
      const vb = b.metrics[sort];
      if (col.lowerIsBetter) {
        // Sem conversão (0) vai para o fim
        if (!va) return 1;
        if (!vb) return -1;
        return va - vb;
      }
      return vb - va;
    });
  }, [ads, sort, onlyActive]);

  return (
    <div className="card">
      <div className="toolbar">
        <div className="seg" role="group" aria-label="Ordenar por">
          {SORTS.map((s) => (
            <button key={s.key} aria-pressed={sort === s.key} onClick={() => setSort(s.key)}>
              {s.label}
            </button>
          ))}
        </div>
        <label className="small muted">
          <input type="checkbox" checked={onlyActive} onChange={(e) => setOnlyActive(e.target.checked)} /> Só anúncios ativos
        </label>
      </div>
      <div className="table-wrap">
        <table className="data">
          <thead>
            <tr>
              <th>#</th>
              <th style={{ textAlign: "left" }}>Anúncio</th>
              {COLS.map((c) => (
                <th
                  key={c.key}
                  className={`sortable${sort === c.key ? " sorted" : ""}`}
                  onClick={() => setSort(c.key)}
                  title="Ordenar"
                >
                  {c.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((a, i) => (
              <tr key={a.id}>
                <td className="rank">{i + 1}</td>
                <td>
                  <div className="ad-cell">
                    {a.thumbnail ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img className="thumb" src={a.thumbnail} alt="" loading="lazy" />
                    ) : (
                      <div className="thumb" />
                    )}
                    <div>
                      <div className="name">{a.name} <StatusPill status={a.status} /></div>
                      <div className="path">{a.campaignName} › {a.adsetName}</div>
                    </div>
                  </div>
                </td>
                {COLS.map((c) => (
                  <td key={c.key}>{c.lowerIsBetter && !a.metrics[c.key] ? "—" : c.f(a.metrics[c.key])}</td>
                ))}
              </tr>
            ))}
            {rows.length === 0 ? (
              <tr><td colSpan={COLS.length + 2} className="muted">Nenhum anúncio com veiculação no período.</td></tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </div>
  );
}
