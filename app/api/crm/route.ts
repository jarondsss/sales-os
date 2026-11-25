import { accessError, json, jsonWriteError } from "../../../lib/api-access";
import { applyCrmCommand, CrmConflict, getCrmData } from "../../../lib/crm-store";

export const runtime = "nodejs";

export async function GET() {
  const denied = await accessError();
  if (denied) return denied;
  try {
    return json(await getCrmData());
  } catch {
    return json({ error: "Data CRM belum bisa dibaca dari Google Sheets." }, 502);
  }
}

export async function POST(request: Request) {
  const denied = (await accessError()) ?? jsonWriteError(request);
  if (denied) return denied;
  if (Number(request.headers.get("content-length")) > 8192) return json({ error: "Perubahan CRM maksimal 8 KB." }, 413);
  const body = await request.text().catch(() => "");
  if (Buffer.byteLength(body) > 8192) return json({ error: "Perubahan CRM maksimal 8 KB." }, 413);
  let command;
  try { command = JSON.parse(body); } catch { return json({ error: "Kirim perubahan sebagai JSON." }, 400); }
  if (!command || typeof command.action !== "string" || typeof command.leadId !== "string" || !command.leadId.trim() || command.leadId.length > 128 ||
      typeof command.requestId !== "string" || !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(command.requestId)) {
    return json({ error: "Aksi, Lead ID, dan ID request wajib diisi." }, 400);
  }
  try {
    await applyCrmCommand(command);
    return json({ saved: true });
  } catch (error) {
    if (error instanceof CrmConflict) return json({ error: error.message }, 409);
    return json({ error: "Perubahan CRM belum terkonfirmasi. Coba simpan ulang." }, 502);
  }
}
