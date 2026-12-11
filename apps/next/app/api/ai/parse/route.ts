import { createApp } from "@/lib/hono";
import { z } from "zod";
import { parsePhrase } from "@mentat/ai";
import { getAuthedUser } from "@/lib/auth";

export const runtime = "nodejs";

const Body = z.object({
  text: z.string().trim().min(1).max(2000),
});

const app = createApp();

app.post("/", async (c) => {
  const user = await getAuthedUser(c.req.raw);
  if (!user) return c.json({ error: "unauthorized" }, 401);

  const raw = await c.req.json().catch(() => null);
  const parsed = Body.safeParse(raw);
  if (!parsed.success) return c.json({ error: "invalid_body" }, 400);

  try {
    const actions = await parsePhrase(parsed.data.text, user.locale);
    return c.json({ actions });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    const isConfig = /AI_BASE_URL/.test(message);
    return c.json(
      { error: isConfig ? "ai_not_configured" : "ai_error", message },
      isConfig ? 503 : 502,
    );
  }
});

export async function POST(req: Request) {
  return app.fetch(req);
}
