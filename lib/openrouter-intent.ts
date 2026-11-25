import { intentLevels, isIntent, type Intent } from "./lead-score";

const patterns = {
  ready_to_book: /\b(?:siap|mau|ingin|pengen|langsung|akan)\s+(?:langsung\s+)?(?:booking|pesan|spk)\b/g,
  requested_test_drive: /\b(?:jadwal(?:kan)?|mau|ingin|bisa|pesan)\s+(?:coba\s+)?(?:test[ -]?drive|uji coba)\b/g,
  requested_quote: /\b(?:(?:minta|butuh|kirim|boleh)\s+(?:surat\s+)?penawaran|minta\s+quotation)\b/g,
  asked_financing: /\b(?:(?:simulasi|skema)\s+(?:kredit|cicilan)|berapa\s+(?:dp|cicilan|angsuran)|tanya\s+kredit)\b/g,
  asked_price: /\b(?:(?:tanya|nanya|berapa|minta|cek)\s+(?:soal\s+)?harga|harga\s+(?:berapa|otr))\b/g,
  research_only: /\b(?:cuma|hanya|baru|masih|sekadar)\s+(?:lagi\s+)?(?:lihat[ -]lihat|riset|bandingkan|cari info|cari tahu)\b/g,
  not_interested: /\b(?:tidak|belum|nggak|enggak|gak|ga|tak)\s+(?:tertarik|minat)\b/g,
};

export type Signal = keyof typeof patterns;
export type ReviewReason = "no_signal" | "missing_key" | "unsupported_model" | "rate_limit" | "invalid_response" | "unavailable" | "ambiguous";
export type Classification =
  | { intent: Intent; source: "manual" | "openrouter"; reason: null }
  | { intent: "unknown"; source: "manual_review"; reason: ReviewReason };

const negatedPrefix = /\b(?:tidak|belum|nggak|enggak|gak|ga|tak|bukan)(?:\s+\S+){0,2}\s*$/;

export function extractSignals(note: string) {
  const signals = new Set<Signal>();
  for (const clause of note.toLowerCase().replace(/[^\p{L}\p{N}\s,.!?;\-]/gu, " ").split(/[,.!?;\n]/)) {
    for (const [signal, pattern] of Object.entries(patterns) as [Signal, RegExp][]) {
      for (const match of clause.matchAll(pattern)) {
        if (signal === "not_interested" || !negatedPrefix.test(clause.slice(0, match.index))) {
          signals.add(signal);
          break;
        }
      }
    }
  }
  return [...signals];
}

function review(reason: ReviewReason): Classification {
  return { intent: "unknown", source: "manual_review", reason };
}

export async function classifyIntent(signals: Signal[], manualIntent: Intent): Promise<Classification> {
  if (manualIntent !== "unknown") return { intent: manualIntent, source: "manual", reason: null };
  if (!signals.length) return review("no_signal");

  const hasHighSignal = signals.includes("ready_to_book") || signals.includes("requested_test_drive");
  const hasMediumSignal = signals.includes("requested_quote") || signals.includes("asked_financing") || signals.includes("asked_price");
  if (signals.includes("not_interested") && (hasHighSignal || hasMediumSignal)) return review("ambiguous");

  const key = process.env.OPENROUTER_API_KEY?.trim();
  if (!key) return review("missing_key");
  const model = process.env.OPENROUTER_MODEL?.trim() || "openrouter/free";
  if (model !== "openrouter/free" && !model.endsWith(":free")) return review("unsupported_model");

  let response: Response;
  try {
    response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model,
        messages: [
          { role: "system", content: "Classify car purchase intent from these predefined signals only. high: ready to book or requested a test drive. medium: requested a quote, financing, or price. low: research only or expressly not interested. unknown: evidence is insufficient or ambiguous. Do not infer facts outside the signals. Return only the schema object." },
          { role: "user", content: JSON.stringify({ signals }) },
        ],
        provider: { require_parameters: true, data_collection: "deny" },
        temperature: 0,
        max_tokens: 160,
        response_format: { type: "json_schema", json_schema: {
          name: "sales_intent", strict: true, schema: {
            type: "object", properties: { intent: { type: "string", enum: intentLevels } },
            required: ["intent"], additionalProperties: false,
          },
        } },
      }),
      signal: AbortSignal.timeout(12_000),
      cache: "no-store",
    });
  } catch {
    return review("unavailable");
  }

  if (response.status === 429) return review("rate_limit");
  if (!response.ok) return review("unavailable");

  try {
    const envelope = await response.json();
    const content = envelope?.choices?.[0]?.message?.content;
    if (typeof content !== "string") return review("invalid_response");
    const result = JSON.parse(content);
    if (!result || Object.keys(result).length !== 1 || !isIntent(result.intent)) return review("invalid_response");
    if ((result.intent === "high" && !hasHighSignal) || (result.intent === "medium" && !hasMediumSignal) ||
        (result.intent === "low" && !signals.includes("research_only") && !signals.includes("not_interested"))) {
      return review("invalid_response");
    }
    if (result.intent === "unknown") return review("ambiguous");
    return { intent: result.intent, source: "openrouter", reason: null };
  } catch {
    return review("invalid_response");
  }
}
