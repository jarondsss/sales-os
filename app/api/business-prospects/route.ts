import { accessError, json, jsonWriteError } from "../../../lib/api-access";
import { BusinessSearchError, runnerInstalled, searchBusinesses } from "../../../lib/business-prospects";
import { getSalesAreas } from "../../../lib/sales-areas";

export const runtime = "nodejs";

let running = false;

function runnerError(request: Request) {
  const host = request.headers.get("host") ?? "";
  if (process.env.VERCEL || !/^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d{1,5})?$/i.test(host)) {
    return json({ error: "Buka Sales OS di komputer yang menjalankan scraper." }, 503);
  }
  if (!runnerInstalled()) return json({ error: "Runner gosom belum terpasang. Cek petunjuk setup di progress.md." }, 503);
  return null;
}

export async function GET(request: Request) {
  const denied = (await accessError()) ?? runnerError(request);
  if (denied) return denied;
  try { return json(await getSalesAreas()); }
  catch { return json({ error: "Area penjualan belum bisa dimuat. Coba lagi." }, 502); }
}

export async function POST(request: Request) {
  const denied = (await accessError()) ?? runnerError(request);
  if (denied) return denied;
  // Next normalizes its internal URL to localhost, including when the browser uses 127.0.0.1.
  const origin = `${new URL(request.url).protocol}//${request.headers.get("host")?.toLowerCase()}`;
  const invalidRequest = jsonWriteError(request, origin);
  if (invalidRequest) return invalidRequest;
  if (Number(request.headers.get("content-length")) > 2048) return json({ error: "Data pencarian terlalu besar." }, 413);
  const text = await request.text().catch(() => "");
  if (Buffer.byteLength(text) > 2048) return json({ error: "Data pencarian terlalu besar." }, 413);
  let body: { term?: unknown; area?: unknown } | null;
  try { body = JSON.parse(text); }
  catch { return json({ error: "Data pencarian belum valid." }, 400); }

  if (running) return json({ error: "Runner sedang mencari. Tunggu pencarian itu selesai." }, 409);
  running = true;
  try { return json(await searchBusinesses(body?.term, body?.area)); }
  catch (error) {
    if (error instanceof BusinessSearchError) return json({ error: error.message }, 400);
    return json({ error: "Pencarian gagal. Cek koneksi dan setup browser runner, lalu coba lagi." }, 502);
  } finally {
    running = false;
  }
}
