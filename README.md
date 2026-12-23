# People Map

A printable one-page map of the people around one person. It runs on your own computer, and your data never leaves the browser.

## Getting started

You need Node 24 and pnpm. With Node installed, `corepack enable` provides the right pnpm version.

```bash
pnpm install
pnpm dev
```

Then open http://localhost:3777. Your maps belong to this exact address, so the app stops with a message when the port is taken instead of using another one.

## Commands

| Command             | What it does                                                   |
| ------------------- | -------------------------------------------------------------- |
| `pnpm dev`          | Start the app for development                                  |
| `pnpm build`        | Write the static export to `out/`                              |
| `pnpm start`        | Serve `out/` on port 3777                                      |
| `pnpm test`         | Run the unit tests                                             |
| `pnpm test:e2e`     | Run the browser tests against `out/`                           |
| `pnpm lint`         | Check the code and the folder boundaries                       |
| `pnpm check-types`  | Check the types                                                |
| `pnpm prettier`     | Format everything; `pnpm format:check` only checks             |
| `pnpm react-doctor` | Scan the React code for performance and accessibility problems |

The browser tests need their browsers once: `pnpm exec playwright install chromium webkit`.

The decisions behind the project are in [SPEC.md](SPEC.md).
