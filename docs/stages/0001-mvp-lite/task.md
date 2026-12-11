# Stage 0001: MVP Lite PoC

**Status:** done
**Started:** Dec 2026
**Completed:** 2026-12-11

> This file is the original technical specification of the project
> (migrated from `plan-start.md`, which was removed after this migration).

## 1. Goal

Build a working proof of concept for **Mentat** — a personal life-tracker with
**tasks**, **money** and **food** sections, `ru`/`en` i18n, simple auth, and
AI-powered **text and voice input**. Two clients (web + Android) against one
shared backend and one shared schema.

No complex repetitions, subtasks, conflict resolution, or heavy architectural
machinery at this step.

## 2. Languages (`ru` / `en`)

- A `RU` / `EN` switch is available in the UI (auto-detect on first run).
- The selected language is used for buttons, labels, statuses, errors and AI answers.

## 3. Auth (as simple as possible)

- Register and login by **email + password** (or a quick demo account for testing).
- Logout.
- All tasks, expenses and meals belong to the current user (`userId`).

## 4. Main sections (simple CRUD)

### 4.1 Tasks
- **Create:** title (required), short note / date (optional).
- **View:** list of tasks (active and completed).
- **Edit:** change the title or note.
- **Complete / restore:** check / uncheck a checkbox.
- **Delete.**

### 4.2 Money (expenses / purchases / income)
- **Create:** description, amount, type (`expense` / `purchase` / `income` if needed), date.
- **View:** list of entries + basic sum for a period / day.
- **Edit:** change description, amount or type.
- **Delete.**

### 4.3 Food (calorie tracking)
- **Create:** what was eaten, calories (kcal), optionally protein/fat/carbs, time.
- **View:** list of meals + total calories for the day.
- **Edit:** fix the name or calories.
- **Delete.**

## 5. AI text & voice input

- The home screen has a **text input field** and a **voice (microphone) button**.
- **Voice:** record a phrase → transcribe to text (the user can correct it if
  recognition was bad) → send to the AI.
- **Text:** a phrase like *"bought coffee for 250, ate oatmeal with 320 kcal,
  remind me to send the invoice"* → the AI splits the phrase into separate
  actions (task, expense, food) and shows a preview before saving.
- The user can confirm with one tap or edit the fields first.

## 6. Out of scope for this stage

- Complex repetition rules, stage cascades, subtasks.
- Complex offline sync with conflict resolution.
- Custom AI providers, API keys and fine model settings in the UI.
- Analytics, charts, report export.

## 7. Readiness criteria (MVP Lite)

1. A user can register, log in and log out.
2. The UI can be switched between `ru` and `en`.
3. Create / view / edit / complete / delete works for tasks, money and food.
4. A text (or voice) phrase is split by the AI into entities and saved into the right sections.

## 8. Tech stack (strict)

- **Monorepo:** `pnpm workspaces` + `Turborepo` (`turbo.json`).
- **Web + backend (`apps/next`):** `Next.js` (App Router, TypeScript), API via `Hono`.
- **Mobile (`apps/expo`):** `React Native` + `Expo` (Expo Router, targeted at the
  Android Development Build), UI on `gluestack-ui` **v5** + `NativeWind v5`.
- **Shared DB & validation (`packages/db`):** `Drizzle ORM` + `SQLite` +
  `drizzle-zod` + `zod`.
  - `packages/db` holds only shared table schemas (`sqliteTable`), types and Zod schemas.
  - Server (`apps/next`): driver `drizzle-orm/better-sqlite3` (or libsql).
  - Client (`apps/expo`): local DB via `drizzle-orm/expo-sqlite` + `expo-sqlite`
    with auto-migrations.
- **Shared AI module (`packages/ai`):** Vercel AI SDK (`ai`, `@ai-sdk/openai`)
  with support for a custom `baseURL` and `apiKey` (BYOK / OpenRouter / local
  OpenAI-compatible endpoints).
- **Client state & native (`apps/expo`):** TanStack Query, Zustand,
  `@react-native-community/netinfo`, `expo-audio`, `expo-notifications`,
  `expo-secure-store`, `expo-haptics`.

## 9. Monorepo layout

```text
mentat/
├── apps/
│   ├── next/          # Next.js (web UI + sync/AI API)
│   └── expo/          # Expo React Native (Android client, offline-first)
├── packages/
│   ├── db/            # shared Drizzle schema, Zod validators, ID utils (UUIDv7)
│   ├── ai/            # prompts, phrase-parsing router
│   └── tsconfig/      # base TypeScript config
├── package.json
├── pnpm-workspace.yaml
└── turbo.json
```
