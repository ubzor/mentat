import { createApp } from "@/lib/hono";
import { z } from "zod";
import { estimateFoodValues } from "@mentat/ai";
import { getAuthedUser } from "@/lib/auth";

export const runtime = "nodejs";

const Body = z.object({
  title: z.string().trim().min(1).max(200),
  grams: z.number().finite().positive().max(100_000),
});

const app = createApp();

/**
 * Manual food add: the client sends only the name and the amount in grams;
 * the AI estimates kcal + macros (stage 0006 — no macro inputs in the app).
 */
app.post("/", async (c) => {
  const user = await getAuthedUser(c.req.raw);
  if (!user) return c.json({ error: "unauthorized" }, 401);

  const raw = await c.req.json().catch(() => null);
  const parsed = Body.safeParse(raw);
  if (!parsed.success) return c.json({ error: "invalid_body" }, 400);

  try {
    const estimate = await estimateFoodValues(
      parsed.data.title,
      parsed.data.grams,
      user.locale,
    );
    return c.json(estimate);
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
