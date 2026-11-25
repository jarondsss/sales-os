import { accessError, json, jsonWriteError } from "../../../lib/api-access";
import { isIntent, parseEvidence, scoreLead } from "../../../lib/lead-score";
import { classifyIntent, extractSignals } from "../../../lib/openrouter-intent";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const denied = (await accessError()) ?? jsonWriteError(request);
  if (denied) return denied;

  if (Number(request.headers.get("content-length")) > 8_192) return json({ error: "Payload maksimal 8 KB." }, 413);
  const text = await request.text().catch(() => "");
  if (Buffer.byteLength(text) > 8_192) return json({ error: "Payload maksimal 8 KB." }, 413);

  let input;
  try {
    input = JSON.parse(text);
  } catch {
    return json({ error: "Kirim JSON yang valid." }, 400);
  }
  if (!input || typeof input !== "object" || Array.isArray(input) ||
      Object.keys(input).some((key) => !["note", "manualIntent", "evidence"].includes(key))) {
    return json({ error: "Isi penilaian tidak valid." }, 400);
  }

  const note: unknown = input.note ?? "";
  const manualIntent: unknown = input.manualIntent ?? "unknown";
  const evidence = parseEvidence(input.evidence);
  if (typeof note !== "string" || note.length > 800 || !isIntent(manualIntent) || !evidence) {
    return json({ error: "Periksa catatan, pilihan intent, dan faktor scoring." }, 400);
  }

  const signals = extractSignals(note);
  const classification = await classifyIntent(signals, manualIntent);
  return json({ classification, signals, scoring: scoreLead(classification.intent, evidence) });
}
