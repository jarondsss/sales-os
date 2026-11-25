import { auth, isAllowedEmail } from "../../../../auth";
import { getSpkTarget, isSpkTarget, updateSpkTarget } from "../../../../lib/spk-target";

export const runtime = "nodejs";

function json(body: object, status = 200) {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

async function accessError() {
  const session = await auth();
  if (!session?.user?.email) return json({ error: "Masuk dulu untuk melanjutkan." }, 401);
  if (!isAllowedEmail(session.user.email)) return json({ error: "Akun ini tidak punya akses." }, 403);
  return null;
}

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
  const denied = await accessError();
  if (denied) return denied;

  if (request.headers.get("origin") !== new URL(request.url).origin) {
    return json({ error: "Perubahan harus dikirim dari Sales OS." }, 403);
  }

  const contentType = request.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
  if (contentType !== "application/json") {
    return json({ error: "Kirim target dalam format JSON." }, 415);
  }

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
