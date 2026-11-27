import { isIPv4 } from "node:net";
import { accessError, json, jsonWriteError } from "../../../lib/api-access";
import { prospectDatabaseId, readBusinessProspects } from "../../../lib/business-prospect-db";
import { outreachContext, outreachSystemPrompt, validateOutreachDraft } from "../../../lib/whatsapp-draft";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const host = request.headers.get("host") ?? "";
  const localOrigin = !process.env.VERCEL && /^127\.0\.0\.1(?::\d{1,5})?$/.test(host) ? `http://${host}` : undefined;
  const denied = (await accessError()) ?? jsonWriteError(request, localOrigin);
  if (denied) return denied;
  if (Number(request.headers.get("content-length")) > 512) return json({ error: "Data prospek terlalu besar." }, 413);
  const text = await request.text().catch(() => "");
  if (Buffer.byteLength(text) > 512) return json({ error: "Data prospek terlalu besar." }, 413);
  let id: unknown, promo: unknown;
  try { const body = JSON.parse(text); id = body?.id; promo = body?.promo; }
  catch { return json({ error: "Data prospek belum valid." }, 400); }
  if (typeof id !== "string" || !/^MAP-[a-f0-9]{24}$/.test(id)) return json({ error: "Pilih prospek tersimpan." }, 400);
  const promoText = typeof promo === "string" && promo.trim().length > 0 && promo.trim().length <= 300 ? promo.trim() : "";

  const databaseId = prospectDatabaseId();
  const base = URL.parse(process.env.WHATSAPP_AI_BASE_URL?.trim() ?? "");
  const key = process.env.WHATSAPP_AI_API_KEY?.trim();
  const model = process.env.WHATSAPP_AI_MODEL?.trim();
  const loopback = base && ["127.0.0.1", "localhost", "[::1]"].includes(base.hostname);
  const privateLan = base && isIPv4(base.hostname) && /^(?:10\.|172\.(?:1[6-9]|2\d|3[01])\.|192\.168\.)/.test(base.hostname);
  const localHttp = base?.protocol === "http:" && (loopback || (privateLan && Boolean(key)));
  if (!databaseId || !model || !base || base.username || base.password || base.search || base.hash
    || (base.protocol !== "https:" && !localHttp)) {
    return json({ error: "Koneksi AI WhatsApp belum dikonfigurasi. Pesan masih bisa ditulis manual." }, 503);
  }
  if (process.env.VERCEL && (loopback || localHttp)) return json({ error: "Vercel perlu URL HTTPS 9Router yang bisa dijangkau server." }, 503);
  base.pathname = `${base.pathname.replace(/\/+$/, "")}/chat/completions`;

  try {
    const { prospects } = await readBusinessProspects(databaseId);
    const prospect = prospects.find((row) => row.id === id);
    if (!prospect) return json({ error: "Prospek sudah tidak ada di database." }, 404);
    const context = outreachContext(prospect, promoText);
    const response = await fetch(base, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(key ? { Authorization: `Bearer ${key}` } : {}) },
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(35_000),
      body: JSON.stringify({
        model,
        max_tokens: 3200,
        stream: false,
        messages: [
          { role: "system", content: outreachSystemPrompt },
          { role: "user", content: JSON.stringify(context) },
        ],
        response_format: { type: "json_object" },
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
