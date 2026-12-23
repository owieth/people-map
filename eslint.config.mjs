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
const FOLDERS = Object.keys(ALLOWED_IMPORTS).join("|");

// Folders that run without a browser, and the only packages they may use.
const PURE_FOLDER_PACKAGES = { model: ["zod"], relationships: [], layout: [] };
const TYPE_ONLY_IMPORTS = { layout: ["relationships"] };

const either = (names) => `(${names.join("|")})$`;

function forbiddenImports(folder, allowed) {
  const allowedFolders = allowed.length ? `(?!${either(allowed)})` : "";
  const patterns = [
    {
      regex: `^(@/|(\\./)*(\\.\\./)+)${allowedFolders}(${FOLDERS}|app)(/|$)`,
      message: `src/${folder} may only import the index of: ${allowed.join(", ") || "no other folder"}. See SPEC.md.`,
    },
  ];
  const packages = PURE_FOLDER_PACKAGES[folder];
  if (packages) {
    const allowedPackages = packages.length ? `(?!${either(packages)})` : "";
    patterns.push({
      regex: `^${allowedPackages}([^.@]|@[^/])`,
      message: `src/${folder} must stay pure. Allowed packages: ${packages.join(", ") || "none"}.`,
    });
  }
  return patterns;
}

function folderRules([folder, allowed]) {
  const patterns = forbiddenImports(folder, allowed);
  const typeOnly = (TYPE_ONLY_IMPORTS[folder] ?? []).map((name) => ({
    regex: `^@/${name}$`,
    allowTypeImports: true,
    message: `src/${folder} may import only types from src/${name}.`,
  }));
  return {
    files: [`src/${folder}/**/*.{ts,tsx}`],
    ignores: ["**/*.test.{ts,tsx}"],
    rules: {
      "@typescript-eslint/no-restricted-imports": [
        "error",
        { patterns: [...patterns, ...typeOnly] },
      ],
      "no-restricted-syntax": [
        "error",
        ...patterns.map(({ regex, message }) => ({
          selector: `ImportExpression[source.value=/${regex.replaceAll("/", "\\/")}/]`,
          message,
        })),
      ],
    },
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
