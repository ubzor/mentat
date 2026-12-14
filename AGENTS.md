# Mentat — project instructions

This file is loaded into context automatically for every OpenCode session
in this repo.

## HARD RULE: commit & push ONLY on the user's explicit command

- **Never run `git commit` or `git push` unless the user explicitly asks in
  the current conversation.** No exceptions — not at the end of a stage,
  not "when the work looks done", not as part of "finishing up",
  not because the stage convention says to commit.
- All changes stay in the working tree (uncommitted) until the user says
  to commit.
- Committing and pushing are TWO separate explicit commands. Even if the
  user says "коммить", do not push until they also say "пуш" / "push".
- Never rewrite shared history (`git reset --hard`, `git rebase`,
  `git push --force`) without explicit confirmation of that specific
  operation.
- EN: **Commit and push ONLY when the user explicitly commands it. Never
  commit or push on your own initiative.**

## Repo basics (for quick orientation)

- Monorepo: pnpm workspaces + turbo. `apps/expo` (React Native, package
  name `mentat-mobile`), `apps/next` (Next.js backend, package name `web`),
  `packages/db` (`@mentat/db`), `packages/ai`, `packages/asr`.
- Stage docs: `docs/stages/NNNN-slug/` (`task.md` / `log.md` / `summary.md`)
  + one index row in `docs/README.md`.
- Ops runbook: `docs/OPS.md` (dev stack via `pnpm dev`, JS-only APK build
  command + device-testing notes).
- Stage gate: typecheck (`pnpm --filter mentat-mobile typecheck`,
  `tsc --noEmit` in apps/next, `pnpm --filter @mentat/db typecheck`)
  + `npx expo lint` (apps/expo) before declaring a stage done.
