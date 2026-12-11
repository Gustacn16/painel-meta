import { graph, graphAll, metaConfig, errorMessage } from "@/lib/meta/client";
import { findIgCandidates } from "@/lib/meta/instagram";
import { metaResultFrom } from "@/lib/meta/ads";
import { resolvePeriod } from "@/lib/period";
import { fmt } from "@/lib/format";
import { Section } from "@/components/ui";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

type Check = { ok: boolean; label: string; detail: string };

async function attempt<T>(fn: () => Promise<T>): Promise<{ ok: true; value: T } | { ok: false; error: string }> {
  try {
    return { ok: true, value: await fn() };
  } catch (e) {
    return { ok: false, error: errorMessage(e) };
  }
}

function Row({ c }: { c: Check }) {
  return (
    <tr>
      <td>{c.ok ? "✅" : "❌"} {c.label}</td>
      <td style={{ textAlign: "left", whiteSpace: "normal" }}>{c.detail}</td>
    </tr>
  );
}

export default async function Diagnostico() {
  const cfg = metaConfig();
  const period = resolvePeriod("30d");
  const checks: Check[] = [];

  checks.push({
    ok: !!cfg.token,
    label: "META_ACCESS_TOKEN",
    detail: cfg.token ? `cadastrado (${cfg.token.length} caracteres)` : "não cadastrado",
  });
  checks.push({ ok: !!cfg.adAccount, label: "META_AD_ACCOUNT_ID", detail: cfg.adAccount || "não cadastrado" });
  checks.push({
    ok: true,
    label: "META_IG_USER_ID",
    detail: cfg.igUser || "não cadastrado (o painel tenta descobrir pelo token)",
  });

  const me = cfg.token ? await attempt(() => graph("me", { fields: "id,name" })) : null;
  if (me) checks.push({ ok: me.ok, label: "Token válido", detail: me.ok ? `${me.value.name} (ID ${me.value.id})` : me.error });

  const perms = cfg.token ? await attempt(() => graph("me/permissions")) : null;
  const needed = ["ads_read", "read_insights", "instagram_basic", "instagram_manage_insights", "pages_read_engagement", "pages_show_list"];
  if (perms) {
    if (perms.ok) {
      const granted = new Set((perms.value.data || []).filter((p: any) => p.status === "granted").map((p: any) => p.permission));
      const missing = needed.filter((p) => !granted.has(p));
      checks.push({
        ok: missing.length === 0,
        label: "Permissões do token",
        detail: missing.length ? `faltando: ${missing.join(", ")}. Concedidas: ${[...granted].join(", ")}` : `todas as necessárias concedidas (${[...granted].join(", ")})`,
      });
    } else {
      checks.push({ ok: false, label: "Permissões do token", detail: perms.error });
    }
  }

  const account = cfg.token && cfg.adAccount
    ? await attempt(() => graph(cfg.adAccount, { fields: "name,account_status,currency,timezone_name" }))
    : null;
  if (account)
    checks.push({
      ok: account.ok,
      label: "Conta de anúncios",
      detail: account.ok
        ? `${account.value.name} · moeda ${account.value.currency} · fuso ${account.value.timezone_name} · status ${account.value.account_status === 1 ? "ativa" : account.value.account_status}`
        : account.error,
    });

  // Instagram
  const ig = cfg.token ? await findIgCandidates() : { found: [], tried: [] };
  let igProfile: { ok: boolean; detail: string } | null = null;
  const igId = cfg.igUser || ig.found[0]?.id;
  if (cfg.token && igId) {
    const p = await attempt(() => graph(igId, { fields: "username,followers_count,media_count" }));
    igProfile = p.ok
      ? { ok: true, detail: `@${p.value.username} · ${fmt.int(p.value.followers_count)} seguidores · ${fmt.int(p.value.media_count)} publicações (ID ${igId})` }
      : { ok: false, detail: p.error };
  }
  checks.push({
    ok: !!igProfile?.ok,
    label: "Instagram",
    detail: igProfile ? igProfile.detail : `nenhuma conta encontrada. Tentativas: ${ig.tried.join("; ") || "—"}`,
  });
  const igMetrics =
    cfg.token && igId
      ? await attempt(() =>
          graph(`${igId}/insights`, {
            metric: "reach,profile_views,follows_and_unfollows",
            period: "day",
            metric_type: "total_value",
            since: Math.floor(Date.now() / 1000) - 7 * 86400,
            until: Math.floor(Date.now() / 1000),
          }),
        )
      : null;
  if (igMetrics)
    checks.push({
      ok: igMetrics.ok,
      label: "Insights do Instagram",
      detail: igMetrics.ok
        ? (igMetrics.value.data || []).map((d: any) => `${d.name}: ${fmt.int(Number(d.total_value?.value ?? 0))}`).join(" · ") || "sem dados"
        : igMetrics.error,
    });

  // Ações por campanha (nomes exatos que a Meta devolve)
  const camp =
    cfg.token && cfg.adAccount
      ? await attempt(async () => {
          const base = {
            level: "campaign",
            time_range: JSON.stringify({ since: period.since, until: period.until }),
            use_unified_attribution_setting: true,
            limit: 100,
          };
          try {
            return await graphAll(`${cfg.adAccount}/insights`, { ...base, fields: "campaign_id,campaign_name,objective,spend,actions,results,cost_per_result" });
          } catch {
            return await graphAll(`${cfg.adAccount}/insights`, { ...base, fields: "campaign_id,campaign_name,objective,spend,actions" });
          }
        })
      : null;

  return (
    <>
      <div className="page-head">
        <h1>Diagnóstico da conexão</h1>
        <span className="muted">Confere token, permissões, conta de anúncios e Instagram. Nenhum segredo é exibido.</span>
      </div>

      <Section title="Verificações">
        <div className="card table-wrap">
          <table className="data">
            <tbody>{checks.map((c) => <Row key={c.label} c={c} />)}</tbody>
          </table>
        </div>
        {ig.found.length > 1 ? (
          <p className="small muted">
            Contas do Instagram encontradas: {ig.found.map((f) => `@${f.username} (ID ${f.id}, via ${f.via})`).join(" · ")}
          </p>
        ) : null}
      </Section>

      <Section
        title="O que a Meta devolve por campanha (últimos 30 dias)"
        sub="Nomes exatos das ações. Serve para acertar métricas como visitas ao perfil e seguidores."
      >
        {!camp ? (
          <div className="card muted">Sem token ou conta de anúncios.</div>
        ) : !camp.ok ? (
          <div className="banner error">{camp.error}</div>
        ) : (
          <div className="grid" style={{ gap: 12 }}>
            {camp.value.map((c: any) => {
              const mr = metaResultFrom(c);
              return (
                <div key={c.campaign_id} className="card">
                  <div style={{ fontWeight: 650 }}>{c.campaign_name}</div>
                  <div className="small muted">
                    Objetivo: {c.objective} · Investimento {fmt.money(Number(c.spend))}
                    {mr ? ` · Resultado (Meta): ${fmt.int(mr.value)} — ${mr.indicator}` : " · campo results indisponível"}
                  </div>
                  <div className="table-wrap" style={{ marginTop: 8, maxHeight: 320 }}>
                    <table className="data">
                      <thead><tr><th>action_type</th><th>valor</th></tr></thead>
                      <tbody>
                        {(c.actions || []).map((a: any) => (
                          <tr key={a.action_type}><td><code>{a.action_type}</code></td><td>{fmt.int(Number(a.value))}</td></tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              );
            })}
            {camp.value.length === 0 ? <div className="card muted">Nenhuma campanha com veiculação nos últimos 30 dias.</div> : null}
          </div>
        )}
      </Section>
    </>
  );
}
