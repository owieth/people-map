<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

# People Map: project guide

A single Next.js app that runs locally and is built as a static export. Read [SPEC.md](SPEC.md) first: it holds the shared decisions and the folder each issue owns.

## Commands

- `pnpm dev`, `pnpm build`, `pnpm start` (serves `out/`), `pnpm test`, `pnpm test:e2e` (run `pnpm build` first), `pnpm test:dev` (starts `pnpm dev` itself, so port 3777 must be free).
- Before pushing: `pnpm prettier`, then `pnpm lint`, `pnpm check-types`, `pnpm test` and `pnpm react-doctor:check`. CI runs the same checks.
- `pnpm dev` always uses port 3777 and fails when it is taken. In a second worktree, use `pnpm exec next dev --port <port>`; its data is separate. The browser tests pick a port per checkout; `E2E_PORT` overrides it.

## Conventions

- **Dependencies:** pnpm only, exact versions, and nothing published in the last seven days (`minimumReleaseAge`). Add a package only when SPEC.md can justify it, with the lockfile in the same commit.
- **Commits:** conventional commits, atomic, on a branch. Pull requests are merged with a merge commit, never squashed.
- **Files:** kebab-case names. Unit tests sit next to the code as `*.test.ts`; browser tests are `e2e/*.spec.ts`. `e2e/map-view` serves the map view on its own with Vite, without a build. `e2e/dev-server` only runs with `pnpm test:dev`.
- **Imports:** `@/<folder>` across folders, relative paths inside one. ESLint enforces the table in SPEC.md; keep both in sync.
- **Privacy:** no request may leave the app's own address, and no real people in code, tests or issues.
- **UI:** Base UI primitives, Tailwind tokens from `src/app/globals.css`, and `cn` from `@/ui`.
