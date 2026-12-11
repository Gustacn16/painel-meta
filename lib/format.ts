const brl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const brl0 = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });
const int = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 0 });
const compact = new Intl.NumberFormat("pt-BR", { notation: "compact", maximumFractionDigits: 1 });
const dec2 = new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const fmt = {
  money: (n: number | null | undefined) => (n == null || !isFinite(n) ? "—" : brl.format(n)),
  money0: (n: number | null | undefined) => (n == null || !isFinite(n) ? "—" : brl0.format(n)),
  int: (n: number | null | undefined) => (n == null || !isFinite(n) ? "—" : int.format(n)),
  compact: (n: number | null | undefined) => (n == null || !isFinite(n) ? "—" : compact.format(n)),
  pct: (n: number | null | undefined) => (n == null || !isFinite(n) ? "—" : dec2.format(n) + "%"),
  dec: (n: number | null | undefined) => (n == null || !isFinite(n) ? "—" : dec2.format(n)),
  date: (s: string) => {
    const d = new Date(s.length === 10 ? s + "T12:00:00Z" : s);
    return d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", timeZone: "America/Sao_Paulo" });
  },
  dateTime: (s: string) =>
    new Date(s).toLocaleString("pt-BR", {
      day: "2-digit",
      month: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "America/Sao_Paulo",
    }),
  month: (ym: string) => {
    const [y, m] = ym.split("-").map(Number);
    const d = new Date(Date.UTC(y, m - 1, 15));
    const s = d.toLocaleDateString("pt-BR", { month: "short", year: "2-digit", timeZone: "UTC" });
    return s.replace(".", "");
  },
};

export function statusLabel(s: string): string {
  const map: Record<string, string> = {
    ACTIVE: "Ativo",
    PAUSED: "Pausado",
    CAMPAIGN_PAUSED: "Campanha pausada",
    ADSET_PAUSED: "Conjunto pausado",
    ARCHIVED: "Arquivado",
    DELETED: "Excluído",
    IN_PROCESS: "Em processamento",
    WITH_ISSUES: "Com problemas",
    PENDING_REVIEW: "Em análise",
    DISAPPROVED: "Reprovado",
  };
  return map[s] ?? s;
}

export function objectiveLabel(s: string): string {
  const map: Record<string, string> = {
    OUTCOME_LEADS: "Leads",
    OUTCOME_SALES: "Vendas",
    OUTCOME_TRAFFIC: "Tráfego",
    OUTCOME_ENGAGEMENT: "Engajamento",
    OUTCOME_AWARENESS: "Reconhecimento",
    OUTCOME_APP_PROMOTION: "Promoção de app",
    LEAD_GENERATION: "Leads",
    MESSAGES: "Mensagens",
    CONVERSIONS: "Conversões",
    LINK_CLICKS: "Tráfego",
  };
  return map[s] ?? s;
}
