import { accessError, json, jsonWriteError } from "../../../lib/api-access";
import { BusinessSearchError, runnerInstalled, searchBusinesses } from "../../../lib/business-prospects";
import { markProspectFollowedUp, prospectDatabaseId, readBusinessProspects, saveBusinessProspects, signBusinessProspects, verifiedBusinessProspects } from "../../../lib/business-prospect-db";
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
  const denied = await accessError();
  if (denied) return denied;
  if (new URL(request.url).searchParams.get("view") === "saved") {
    const databaseId = prospectDatabaseId();
    if (!databaseId) return json({ error: "Database prospek belum dikonfigurasi." }, 503);
    try { return json(await readBusinessProspects(databaseId)); }
    catch { return json({ error: "Daftar prospek belum bisa dimuat. Coba lagi." }, 502); }
  }
  const unavailable = runnerError(request);
  if (unavailable) return unavailable;
  try { return json(await getSalesAreas()); }
  catch { return json({ error: "Area penjualan belum bisa dimuat. Coba lagi." }, 502); }
}

function writeOrigin(request: Request) {
  // Next normalizes its internal URL to localhost, including when the browser uses 127.0.0.1.
  return `${new URL(request.url).protocol}//${request.headers.get("host")?.toLowerCase()}`;
}

async function writeError(request: Request) {
  return (await accessError()) ?? runnerError(request) ?? jsonWriteError(request, writeOrigin(request));
}

export async function PATCH(request: Request) {
  const denied = (await accessError()) ?? jsonWriteError(request, writeOrigin(request));
  if (denied) return denied;
  const databaseId = prospectDatabaseId();
  if (!databaseId) return json({ error: "Database prospek belum dikonfigurasi." }, 503);
  if (Number(request.headers.get("content-length")) > 1024) return json({ error: "Data prospek terlalu besar." }, 413);
  const text = await request.text().catch(() => "");
  if (Buffer.byteLength(text) > 1024) return json({ error: "Data prospek terlalu besar." }, 413);
  let body: { id?: unknown } | null;
  try { body = JSON.parse(text); }
  catch { return json({ error: "Data prospek belum valid." }, 400); }
  const id = body?.id;
  if (typeof id !== "string" || !/^MAP-[0-9a-f]{24}$/.test(id)) return json({ error: "ID prospek belum valid." }, 400);
  try {
    if (await markProspectFollowedUp(databaseId, id)) return json({ followedUp: true });
    return json({ error: "Prospek tidak ditemukan." }, 404);
  } catch {
    return json({ error: "Status follow-up belum bisa disimpan. Coba lagi." }, 502);
  }
}

export async function POST(request: Request) {
  const denied = await writeError(request);
  if (denied) return denied;
  if (Number(request.headers.get("content-length")) > 2048) return json({ error: "Data pencarian terlalu besar." }, 413);
  const text = await request.text().catch(() => "");
  if (Buffer.byteLength(text) > 2048) return json({ error: "Data pencarian terlalu besar." }, 413);
  let body: { term?: unknown; area?: unknown } | null;
  try { body = JSON.parse(text); }
  catch { return json({ error: "Data pencarian belum valid." }, 400); }

  if (running) return json({ error: "Runner sedang mencari. Tunggu pencarian itu selesai." }, 409);
  running = true;
  try {
    const result = await searchBusinesses(body?.term, body?.area);
    return json({ ...result, signature: prospectDatabaseId() && result.candidates.length ? signBusinessProspects(result) : null });
  }
  catch (error) {
    if (error instanceof BusinessSearchError) return json({ error: error.message }, 400);
    return json({ error: "Pencarian gagal. Cek koneksi dan setup browser runner, lalu coba lagi." }, 502);
  } finally {
    running = false;
  }
}

export async function PUT(request: Request) {
  const denied = await writeError(request);
  if (denied) return denied;
  const databaseId = prospectDatabaseId();
  if (!databaseId) return json({ error: "Database prospek belum dikonfigurasi." }, 503);
  if (Number(request.headers.get("content-length")) > 65_536) return json({ error: "Data prospek terlalu besar." }, 413);
  const text = await request.text().catch(() => "");
  if (Buffer.byteLength(text) > 65_536) return json({ error: "Data prospek terlalu besar." }, 413);
  let body: unknown;
  try { body = JSON.parse(text); }
  catch { return json({ error: "Data prospek belum valid." }, 400); }

  try {
    const result = verifiedBusinessProspects(body);
    if (!result) return json({ error: "Hasil belum bisa diverifikasi. Jalankan pencarian lagi." }, 400);
    return json(await saveBusinessProspects(result, databaseId));
  } catch {
    return json({ error: "Penyimpanan belum terkonfirmasi. Coba simpan ulang hasil yang sama." }, 502);
  }
}
