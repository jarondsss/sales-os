import { accessError, json, jsonWriteError } from "../../../lib/api-access";
import { prospectDatabaseId, readBusinessProspects } from "../../../lib/business-prospect-db";
import { outreachContext, outreachModels, outreachSystemPrompt, validateOutreachDraft } from "../../../lib/whatsapp-draft";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const host = request.headers.get("host") ?? "";
  const localOrigin = !process.env.VERCEL && /^127\.0\.0\.1(?::\d{1,5})?$/.test(host) ? `http://${host}` : undefined;
  const denied = (await accessError()) ?? jsonWriteError(request, localOrigin);
  if (denied) return denied;
  if (Number(request.headers.get("content-length")) > 512) return json({ error: "Data prospek terlalu besar." }, 413);
  const text = await request.text().catch(() => "");
  if (Buffer.byteLength(text) > 512) return json({ error: "Data prospek terlalu besar." }, 413);
  let id: unknown;
  try { id = JSON.parse(text)?.id; }
  catch { return json({ error: "Data prospek belum valid." }, 400); }
  if (typeof id !== "string" || !/^MAP-[a-f0-9]{24}$/.test(id)) return json({ error: "Pilih prospek tersimpan." }, 400);

  const databaseId = prospectDatabaseId();
  const key = process.env.OPENROUTER_API_KEY?.trim();
  const model = process.env.OPENROUTER_MODEL?.trim() || "openrouter/free";
  if (!databaseId || !key || (model !== "openrouter/free" && !model.endsWith(":free"))) {
    return json({ error: "AI draft belum dikonfigurasi. Pesan masih bisa ditulis manual." }, 503);
  }

  try {
    const { prospects } = await readBusinessProspects(databaseId);
    const prospect = prospects.find((row) => row.id === id);
    if (!prospect) return json({ error: "Prospek sudah tidak ada di database." }, 404);
    const context = outreachContext(prospect);
    const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(25_000),
      body: JSON.stringify({
        model,
        provider: { require_parameters: true, data_collection: "deny" },
        max_tokens: 3200,
        messages: [
          { role: "system", content: outreachSystemPrompt },
          { role: "user", content: JSON.stringify(context) },
        ],
        response_format: { type: "json_schema", json_schema: { name: "whatsapp_draft", strict: true, schema: {
          type: "object",
          properties: {
            draft: { type: "string" },
            model: context.rekomendasi_awal
              ? { type: "string", enum: [context.rekomendasi_awal.model] }
              : { type: ["string", "null"], enum: [...outreachModels, null] },
          },
          required: ["draft", "model"], additionalProperties: false,
        } } },
      }),
    });
    if (response.status === 429) return json({ error: "Kuota AI sedang penuh. Coba lagi atau tulis pesan manual." }, 429);
    if (!response.ok) throw new Error("AI draft unavailable");
    const envelope = await response.json();
    const result = JSON.parse(envelope?.choices?.[0]?.message?.content ?? "");
    const draft = validateOutreachDraft(result, context.rekomendasi_awal?.model);
    if (!draft) throw new Error("Invalid AI draft");
    return json({ draft });
  } catch {
    return json({ error: "AI belum bisa membuat draft. Coba lagi atau tulis pesan manual." }, 502);
  }
}
