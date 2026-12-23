import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

// The table in SPEC.md, "File structure". Keep both in sync.
const ALLOWED_IMPORTS = {
  model: [],
  relationships: ["model"],
  layout: ["model", "relationships"],
  storage: ["model"],
  sample: ["model"],
  "project-file": ["model", "storage", "ui"],
  "map-view": ["model", "layout", "ui"],
  output: ["model", "layout", "map-view", "ui"],
  photos: ["model", "storage", "ui"],
  editor: [
    "model",
    "relationships",
    "layout",
    "storage",
    "project-file",
    "map-view",
    "output",
    "photos",
    "ui",
  ],
  start: ["model", "storage", "sample", "project-file", "ui"],
  ui: [],
};
const PURE_FOLDERS = ["model", "relationships", "layout"];
const FOLDERS = Object.keys(ALLOWED_IMPORTS).join("|");

function folderRules([folder, allowed]) {
  const allowedEntry = allowed.length ? `(?!(${allowed.join("|")})$)` : "";
  const patterns = [
    {
      regex: `^(@/|(\\.\\./)+)${allowedEntry}(${FOLDERS}|app)(/|$)`,
      message: `src/${folder} may only import the index of: ${allowed.join(", ") || "no other folder"}. See SPEC.md.`,
    },
  ];
  if (PURE_FOLDERS.includes(folder)) {
    patterns.push({
      regex: "^(react|react-dom|next)(/|$)",
      message: `src/${folder} must stay free of React and Next.js.`,
    });
  }
  return {
    files: [`src/${folder}/**/*.{ts,tsx}`],
    ignores: ["**/*.test.{ts,tsx}"],
    rules: { "no-restricted-imports": ["error", { patterns }] },
  };
}

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  ...Object.entries(ALLOWED_IMPORTS).map(folderRules),
  globalIgnores([
    ".next/**",
    "out/**",
    "next-env.d.ts",
    "playwright-report/**",
    "test-results/**",
  ]),
]);
