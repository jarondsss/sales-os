import type { Intent } from "./lead-score";

export const stages = ["New", "Contacted", "Responded", "Qualified", "Credit Simulation", "Appointment / Test Drive", "Negotiation", "SPK", "Leasing Survey", "Credit Approval", "Delivery", "After Sales", "Referral", "Review", "Lost"] as const;
export type Stage = (typeof stages)[number];
export const channels = ["whatsapp", "phone", "email", "in_person"] as const;
export const consentStatuses = ["unknown", "granted", "declined", "opt_out"] as const;
export type Consent = (typeof consentStatuses)[number];

export type Lead = { id: string; createdAt: string; name: string; area: string; model: string; source: string; channel: string; contact: string; consent: Consent; evidence: string; consentAt: string; stage: Stage; intent: Intent; score: number | null; scoreReason: string; payment: string };
export type Task = { id: string; leadId: string; date: string; title: string; status: string; closedAt: string; outcome: string };
export type Contact = { id: string; leadId: string; time: string; channel: string; direction: string; outcome: string; notes: string };
export type Event = { id: string; leadId: string; from: string; to: string; time: string; reason: string };
export type Order = { id: string; leadId: string; signed: string; status: string; leasing: string; decision: string; canceled: string; delivered: string; notes: string };
export type ImportSummary = { id: string; date: string; accepted: number; duplicate: number; invalid: number; issues: { row: number; status: string; issue: string }[] };
export type CrmData = { leads: Lead[]; tasks: Task[]; contacts: Contact[]; events: Event[]; orders: Order[]; imports: ImportSummary[]; target: number | null; areas: string[]; sources: Record<string, string>; today: string };

export function jakartaToday(now = new Date()) {
  return now.toLocaleDateString("sv-SE", { timeZone: "Asia/Jakarta" });
}

export function canFollowUp(lead: Lead) {
  return lead.consent === "granted" && Boolean(lead.evidence.trim()) && channels.some((channel) => channel === lead.channel);
}

export function nextStages(stage: Stage, order?: Order): Stage[] {
  if (stage === "Lost" || stage === "Referral") return [];
  if (stage === "Review") return order ? [] : ["Qualified", "Lost"];
  if (stage === "Delivery") return ["After Sales"];
  if (stage === "After Sales") return ["Referral"];
  if (order) return stage === "SPK" && order.leasing === "pending" ? ["Leasing Survey"] : [];
  const next = stages[stages.indexOf(stage) + 1];
  return next && stages.indexOf(next) < stages.indexOf("SPK") ? [next, "Review", "Lost"] : ["Review", "Lost"];
}

export function monthlyMetrics(data: CrmData, month: string) {
  const matches = (date: string) => date.slice(0, 7) === month;
  const leadSources = new Map(data.leads.map((lead) => [lead.id, lead.source]));
  const seen = new Set<string>();
  const bySource = new Map<string, { id: string; label: string; signed: number; approved: number; delivered: number }>();
  let signed = 0, approved = 0, rejected = 0, delivered = 0, canceled = 0, pending = 0;
  for (const order of data.orders) {
    if (!order.id || seen.has(order.id)) continue;
    seen.add(order.id);
    const s = Number(matches(order.signed));
    const a = Number(order.leasing === "approved" && matches(order.decision));
    const d = Number(matches(order.delivered));
    signed += s;
    approved += a;
    delivered += d;
    rejected += Number(order.leasing === "rejected" && matches(order.decision));
    canceled += Number(matches(order.canceled));
    pending += Number(s && order.leasing === "pending" && !order.canceled && order.status !== "canceled");
    if (s || a || d) {
      const source = leadSources.get(order.leadId) || "";
      const entry = bySource.get(source) ?? { id: source, label: data.sources[source] || source || "Sumber belum dicatat", signed: 0, approved: 0, delivered: 0 };
      entry.signed += s;
      entry.approved += a;
      entry.delivered += d;
      bySource.set(source, entry);
    }
  }
  const decided = approved + rejected;
  return { signed, approved, rejected, delivered, canceled, pending, rate: decided ? Math.round(100 * approved / decided) : null, bySource: [...bySource.values()] };
}
