import { accessError, json, jsonWriteError } from "../../../../lib/api-access";
import { ImportConflict, importInboundBatch, parseImportBatch } from "../../../../lib/lead-import";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const denied = (await accessError()) ?? jsonWriteError(request);
  if (denied) return denied;

  if (Number(request.headers.get("content-length")) > 128 * 1024) {
    return json({ error: "Ukuran batch maksimal 128 KB." }, 413);
  }
  const text = await request.text().catch(() => "");
  if (Buffer.byteLength(text) > 128 * 1024) return json({ error: "Ukuran batch maksimal 128 KB." }, 413);

  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return json({ error: "Isi batch harus JSON yang valid." }, 400);
  }
  const batch = parseImportBatch(parsed);
  if (!batch) return json({ error: "Isi source_file_id dan 1–100 baris di rows." }, 400);

  try {
    return json(await importInboundBatch(batch));
  } catch (error) {
    if (error instanceof ImportConflict) return json({ error: error.message }, 409);
    return json({ error: "Batch belum bisa diproses. Coba lagi dengan ID file yang sama." }, 502);
  }
}
