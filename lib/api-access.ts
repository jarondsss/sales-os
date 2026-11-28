import { auth, isAllowedEmail } from "../auth";

export function json(body: object, status = 200) {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

export async function accessError() {
  const session = await auth();
  if (!session?.user?.email) return json({ error: "Masuk dulu untuk melanjutkan." }, 401);
  if (!isAllowedEmail(session.user.email)) return json({ error: "Akun ini tidak punya akses." }, 403);
  return null;
}

export function jsonWriteError(request: Request, origin?: string) {
  if (!origin) {
    const url = new URL(request.url);
    const host = request.headers.get("host")?.toLowerCase();
    // Next.js normalizes loopback addresses to localhost in the internal URL.
    origin = url.hostname === "localhost" && host &&
      [`127.0.0.1${url.port ? `:${url.port}` : ""}`, `[::1]${url.port ? `:${url.port}` : ""}`].includes(host)
      ? `${url.protocol}//${host}`
      : url.origin;
  }
  if (request.headers.get("origin") !== origin) {
    return json({ error: "Perubahan harus dikirim dari Sales OS." }, 403);
  }
  const contentType = request.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
  return contentType === "application/json" ? null : json({ error: "Kirim data dalam format JSON." }, 415);
}
