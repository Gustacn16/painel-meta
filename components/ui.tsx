import { fmt } from "@/lib/format";
import type { Period } from "@/lib/types";

export function Kpi({ label, value, hint, hero }: { label: string; value: string; hint?: string; hero?: boolean }) {
  return (
    <div className={`card kpi${hero ? " hero" : ""}`}>
      <div className="label">{label}</div>
      <div className="value">{value}</div>
      {hint ? <div className="hint">{hint}</div> : null}
    </div>
  );
}

export function Section({ title, sub, children }: { title: string; sub?: string; children: React.ReactNode }) {
  return (
    <section className="section">
      <h2>{title}</h2>
      {sub ? <p className="sub">{sub}</p> : null}
      {children}
    </section>
  );
}

export function PageHead({ title, period }: { title: string; period: Period }) {
  return (
    <div className="page-head">
      <h1>{title}</h1>
      <span className="muted">
        {period.label} · {fmt.date(period.since)} a {fmt.date(period.until)}
      </span>
    </div>
  );
}

export function StatusBanners({ demo, error, warnings }: { demo: boolean; error?: string; warnings?: string[] }) {
  return (
    <>
      {error ? (
        <div className="banner error">
          <b>Erro ao consultar a API da Meta:</b> {error}. Os números abaixo são de exemplo.
        </div>
      ) : demo ? (
        <div className="banner warn">
          <b>Dados de exemplo.</b> Configure as variáveis da Meta (veja o README) para ver os números reais.
        </div>
      ) : null}
      {warnings && warnings.length > 0 ? (
        <div className="banner warn">
          Algumas métricas não vieram da API ({warnings.length}).
          <details>
            <summary>Ver detalhes</summary>
            <ul>{[...new Set(warnings)].map((w) => <li key={w}>{w}</li>)}</ul>
          </details>
        </div>
      ) : null}
    </>
  );
}

export function StatusPill({ status }: { status: string }) {
  if (!status) return null;
  const on = status === "ACTIVE";
  const label =
    { ACTIVE: "Ativo", PAUSED: "Pausado", CAMPAIGN_PAUSED: "Pausado", ADSET_PAUSED: "Pausado", ARCHIVED: "Arquivado" }[status] ??
    status.toLowerCase();
  return <span className={`pill ${on ? "on" : "off"}`}>{label}</span>;
}
