import { accessError, json, jsonWriteError } from "../../../../lib/api-access";
import { getSalesAreas, parseSalesAreas, updateSalesAreas } from "../../../../lib/sales-areas";

export const runtime = "nodejs";

export async function GET() {
  const denied = await accessError();
  if (denied) return denied;
  try {
    return json(await getSalesAreas());
  } catch {
    return json({ error: "Area belum bisa dibaca. Cek kolom dan key area di SETTINGS." }, 502);
  }
}

export async function PUT(request: Request) {
  const denied = (await accessError()) ?? jsonWriteError(request);
  if (denied) return denied;
  if (Number(request.headers.get("content-length")) > 65_536) return json({ error: "Data area terlalu besar." }, 413);
  const text = await request.text().catch(() => "");
  if (Buffer.byteLength(text) > 65_536) return json({ error: "Data area terlalu besar." }, 413);
  let body: unknown;
  try { body = JSON.parse(text); } catch { return json({ error: "Kirim daftar area sebagai JSON." }, 400); }
  const areas = parseSalesAreas(body);
  if ("error" in areas) return json(areas, 400);

  try {
    await updateSalesAreas(areas);
    return json(areas);
  } catch {
    return json({ error: "Area belum bisa disimpan. Cek key area di SETTINGS dan coba lagi." }, 502);
  }
}
