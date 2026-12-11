import { Hono } from "hono";

/**
 * Creates a Hono app scoped to the single route path "/".
 *
 * Next.js route handlers receive the full request URL
 * (e.g. `/api/tasks`), but each Hono app below registers its handler
 * at `/`. Pinning `getPath` to `/` makes Hono match regardless of the
 * incoming URL, so `app.fetch(req)` always resolves to our handler.
 */
export function createApp(): Hono {
  return new Hono({ getPath: () => "/" });
}
