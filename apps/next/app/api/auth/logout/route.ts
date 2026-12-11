import { createApp } from "@/lib/hono";
import {
  clearSessionCookieHeader,
  getAuthToken,
  revokeSession,
} from "@/lib/auth";

export const runtime = "nodejs";

const app = createApp();

app.post("/", async (c) => {
  const token = getAuthToken(c.req.raw);
  if (token) await revokeSession(token);
  const res = c.json({ ok: true });
  res.headers.append("Set-Cookie", clearSessionCookieHeader());
  return res;
});

export async function POST(req: Request) {
  return app.fetch(req);
}
