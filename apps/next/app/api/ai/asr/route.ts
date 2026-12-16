import { createApp } from "@/lib/hono";
import { getAuthedUser } from "@/lib/auth";

export const runtime = "nodejs";

/**
 * Base URL of the local GigaAM ASR server as seen by the clients
 * (LAN-reachable for the Android app), e.g. `ws://10.93.0.89:8100`.
 * Returned to the authenticated app so the URL is not baked into the APK.
 *
 * Stage 0016 (temporary): the app no longer calls this endpoint — voice
 * input is non-streaming now (the app records the whole phrase and posts
 * the WAV to POST /api/ai/transcribe, which the backend forwards to the
 * cloud ASR endpoint from ASR_API_BASE_URL). The route is kept so the
 * local streaming path can be restored without re-adding it.
 */
const ASR_PUBLIC_URL = process.env.ASR_PUBLIC_URL ?? "";

/** Base URL of the ASR server as seen by this backend (health probes). */
const ASR_INTERNAL_URL = (
  process.env.ASR_INTERNAL_URL ?? "http://127.0.0.1:8100"
).replace(/\/+$/, "");

async function probeHealth(timeoutMs = 2000): Promise<boolean> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(`${ASR_INTERNAL_URL}/health`, {
      signal: ctrl.signal,
      cache: "no-store",
    });
    return res.ok;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

const app = createApp();

/**
 * Authenticated lookup for the app: where to open the streaming
 * WebSocket, and whether the ASR server is up. The app then connects to
 * `<url>/stream?token=<session token>` directly (Next.js route handlers
 * cannot hijack WebSocket upgrades, so the audio path bypasses them).
 */
app.get("/", async (c) => {
  const user = await getAuthedUser(c.req.raw);
  if (!user) return c.json({ error: "unauthorized" }, 401);

  if (!ASR_PUBLIC_URL) {
    return c.json({ error: "asr_not_configured" }, 503);
  }
  const ok = await probeHealth();
  if (!ok) {
    return c.json({ error: "asr_unavailable", message: ASR_INTERNAL_URL }, 503);
  }
  return c.json({ url: ASR_PUBLIC_URL });
});

export async function GET(req: Request) {
  return app.fetch(req);
}
