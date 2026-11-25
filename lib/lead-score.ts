export const intentLevels = ["high", "medium", "low", "unknown"] as const;
export type Intent = (typeof intentLevels)[number];

export const evidenceLevels = ["strong", "partial", "none", "unknown"] as const;
export type Evidence = (typeof evidenceLevels)[number];

export const factors = [
  { key: "budget", title: "Kesesuaian budget", weight: 20, labels: ["Sesuai", "Sesuai sebagian", "Di luar budget", "Belum diketahui"] },
  { key: "timeline", title: "Timeline pembelian", weight: 20, labels: ["30 hari ke depan", "31–90 hari", "Lebih dari 90 hari", "Belum diketahui"] },
  { key: "response", title: "Respons komunikasi", weight: 15, labels: ["Aktif berdiskusi", "Sudah membalas", "Belum merespons setelah dihubungi", "Belum diketahui"] },
  { key: "product", title: "Kesesuaian produk", weight: 10, labels: ["Sesuai", "Sesuai sebagian", "Tidak sesuai", "Belum diketahui"] },
  { key: "area", title: "Kesesuaian area", weight: 5, labels: ["Sesuai", "Sesuai sebagian", "Tidak sesuai", "Belum diketahui"] },
] as const;

export type FactorKey = (typeof factors)[number]["key"];
export type EvidenceInputs = Partial<Record<FactorKey, Evidence>>;

export function isIntent(value: unknown): value is Intent {
  return intentLevels.some((intent) => intent === value);
}

export function parseEvidence(value: unknown): EvidenceInputs | null {
  if (value === undefined) return {};
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const evidence: EvidenceInputs = {};
  for (const [key, level] of Object.entries(value)) {
    const factor = factors.find((item) => item.key === key);
    const validLevel = evidenceLevels.find((item) => item === level);
    if (!factor || !validLevel) return null;
    evidence[factor.key] = validLevel;
  }
  return evidence;
}

const intentEvidence = { high: "strong", medium: "partial", low: "none", unknown: "unknown" } as const;
const points = { strong: 1, partial: 0.5, none: 0, unknown: 0 } as const;

export function scoreLead(intent: Intent, evidence: EvidenceInputs) {
  const inputs = [
    { key: "intent", title: "Buying intent", weight: 30, level: intentEvidence[intent] },
    ...factors.map(({ key, title, weight }) => ({ key, title, weight, level: evidence[key] ?? "unknown" })),
  ];
  const breakdown = inputs.map(({ key, title, weight, level }) => ({ key, title, level, weight, points: weight * points[level] }));
  const coverage = breakdown.reduce((sum, item) => sum + (item.level === "unknown" ? 0 : item.weight), 0);
  const score = coverage > 0 ? Math.round(breakdown.reduce((sum, item) => sum + item.points, 0)) : null;
  const band = score === null || coverage < 60 ? null : score >= 80 ? "Hot" : score >= 60 ? "Warm" : score >= 40 ? "Potential" : "Cold";
  return { score, band, coverage, breakdown };
}
