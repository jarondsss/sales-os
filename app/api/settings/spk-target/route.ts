import { accessError, json, jsonWriteError } from "../../../../lib/api-access";
import { getSpkTarget, isSpkTarget, updateSpkTarget } from "../../../../lib/spk-target";

export const runtime = "nodejs";

export async function GET() {
  const denied = await accessError();
  if (denied) return denied;

  try {
    return json({ monthlySpkTarget: await getSpkTarget() });
  } catch {
    return json({ error: "Target SPK belum bisa dibaca dari Google Sheets." }, 502);
  }
}

export async function PUT(request: Request) {
  const denied = (await accessError()) ?? jsonWriteError(request);
  if (denied) return denied;

  const body = await request.json().catch(() => null);
  const target: unknown = body?.monthlySpkTarget;
  if (!isSpkTarget(target)) {
    return json({ error: "Target SPK harus bilangan bulat di atas nol." }, 400);
  }

  try {
    await updateSpkTarget(target);
    return json({ monthlySpkTarget: target });
  } catch {
    return json({ error: "Target SPK belum bisa disimpan ke Google Sheets." }, 502);
  }
}
