import { createApp } from "@/lib/hono";
import { z } from "zod";
import { transcribe } from "@mentat/ai";
import { getAuthedUser } from "@/lib/auth";

export const runtime = "nodejs";

const Body = z.object({
  /** base64-encoded audio */
  audio: z.string().min(1).max(10 * 1024 * 1024),
  mimeType: z.string().min(1).max(100).default("audio/webm"),
});

const app = createApp();

app.post("/", async (c) => {
  const user = await getAuthedUser(c.req.raw);
  if (!user) return c.json({ error: "unauthorized" }, 401);

  const raw = await c.req.json().catch(() => null);
  const parsed = Body.safeParse(raw);
  if (!parsed.success) return c.json({ error: "invalid_body" }, 400);

  try {
    const text = await transcribe(parsed.data.audio, parsed.data.mimeType);
    return c.json({ text });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return c.json({ error: "transcribe_failed", message }, 502);
  }
});

export async function POST(req: Request) {
  return app.fetch(req);
}
