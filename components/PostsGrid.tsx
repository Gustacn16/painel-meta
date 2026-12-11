"use client";

import { useMemo, useState } from "react";
import { fmt } from "@/lib/format";
import type { IgPost, IgPostType } from "@/lib/types";

type Key = "interactions" | "reach" | "engagementRate" | "saves" | "shares" | "views" | "timestamp";
const SORTS: { key: Key; label: string }[] = [
  { key: "interactions", label: "Interações" },
  { key: "reach", label: "Alcance" },
  { key: "engagementRate", label: "Taxa de engajamento" },
  { key: "saves", label: "Salvamentos" },
  { key: "shares", label: "Compartilhamentos" },
  { key: "views", label: "Visualizações" },
  { key: "timestamp", label: "Mais recentes" },
];
const TYPES: ("Todos" | IgPostType)[] = ["Todos", "Reels", "Carrossel", "Imagem", "Vídeo"];

export function PostsGrid({ posts }: { posts: IgPost[] }) {
  const [sort, setSort] = useState<Key>("interactions");
  const [type, setType] = useState<(typeof TYPES)[number]>("Todos");

  const list = useMemo(() => {
    const filtered = posts.filter((p) => type === "Todos" || p.type === type);
    return [...filtered].sort((a, b) => {
      if (sort === "timestamp") return b.timestamp.localeCompare(a.timestamp);
      return (Number(b[sort]) || 0) - (Number(a[sort]) || 0);
    });
  }, [posts, sort, type]);

  return (
    <>
      <div className="toolbar">
        <div className="seg" role="group" aria-label="Ordenar por">
          {SORTS.map((s) => (
            <button key={s.key} aria-pressed={sort === s.key} onClick={() => setSort(s.key)}>{s.label}</button>
          ))}
        </div>
        <div className="seg" role="group" aria-label="Formato">
          {TYPES.map((t) => (
            <button key={t} aria-pressed={type === t} onClick={() => setType(t)}>{t}</button>
          ))}
        </div>
      </div>
      {list.length === 0 ? <div className="card muted">Nenhum post nesse filtro.</div> : null}
      <div className="grid posts">
        {list.map((p, i) => (
          <a key={p.id} className="card post" href={p.permalink} target="_blank" rel="noreferrer" style={{ textDecoration: "none" }}>
            <div className="post-media">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {p.thumb ? <img src={p.thumb} alt="" loading="lazy" /> : <div style={{ aspectRatio: 1, background: "#eee" }} />}
              <span className="rank-badge">#{i + 1}</span>
            </div>
            <div className="body">
              <div className="meta"><span className="pill">{p.type}</span><span>{fmt.dateTime(p.timestamp)}</span></div>
              <div className="cap">{p.caption || <span className="muted">(sem legenda)</span>}</div>
              <div className="stats">
                <span>Alcance<b>{fmt.compact(p.reach)}</b></span>
                <span>Interações<b>{fmt.int(p.interactions)}</b></span>
                <span>Engaj.<b>{fmt.pct(p.engagementRate)}</b></span>
                <span>Curtidas<b>{fmt.int(p.likes)}</b></span>
                <span>Coment.<b>{fmt.int(p.comments)}</b></span>
                <span>Salvos<b>{fmt.int(p.saves)}</b></span>
                <span>Compart.<b>{fmt.int(p.shares)}</b></span>
                <span>Visualiz.<b>{fmt.compact(p.views)}</b></span>
              </div>
            </div>
          </a>
        ))}
      </div>
    </>
  );
}
