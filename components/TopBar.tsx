"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { PERIOD_OPTIONS } from "@/lib/period";

export function TopBar() {
  const pathname = usePathname();
  const router = useRouter();
  const params = useSearchParams();
  const period = params.get("period") || "30d";
  const q = `?period=${period}`;

  return (
    <header className="topbar">
      <div className="topbar-inner">
        <div className="brand">Painel de Relatórios</div>
        <nav className="tabs" aria-label="Seções">
          <Link className="tab" href={`/ads${q}`} aria-current={pathname.startsWith("/ads") ? "page" : undefined}>
            Meta Ads
          </Link>
          <Link className="tab" href={`/instagram${q}`} aria-current={pathname.startsWith("/instagram") ? "page" : undefined}>
            Instagram
          </Link>
        </nav>
        <div className="spacer" />
        <Link className="small muted" href="/diagnostico" style={{ textDecoration: "none" }}>Diagnóstico</Link>
        <label className="small muted" htmlFor="period">Período</label>
        <select
          id="period"
          className="select"
          value={period}
          onChange={(e) => router.push(`${pathname}?period=${e.target.value}`)}
        >
          {PERIOD_OPTIONS.map((o) => (
            <option key={o.key} value={o.key}>{o.label}</option>
          ))}
        </select>
      </div>
    </header>
  );
}
