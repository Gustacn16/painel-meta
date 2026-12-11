export function LoadingReport({ title }: { title: string }) {
  return (
    <>
      <div className="page-head">
        <h1>{title}</h1>
        <span className="muted">Carregando relatórios da Meta… isso pode levar alguns segundos.</span>
      </div>
      <div className="grid kpis" style={{ marginTop: 24 }}>
        {Array.from({ length: 8 }, (_, i) => (
          <div key={i} className="card kpi skeleton" style={{ height: 84 }} />
        ))}
      </div>
      <div className="grid two" style={{ marginTop: 24 }}>
        <div className="card skeleton" style={{ height: 280 }} />
        <div className="card skeleton" style={{ height: 280 }} />
      </div>
    </>
  );
}
