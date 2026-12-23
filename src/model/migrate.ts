import { SCHEMA_VERSION } from './types';

export type RawDocument = Readonly<Record<string, unknown>>;

/** Turns a document of version `n` into version `n + 1`, without validating it. */
export type Migration = (document: RawDocument) => RawDocument;

/** Keyed by the version a migration starts from. */
export const MIGRATIONS: Readonly<Record<number, Migration>> = {};

export type MigrationResult =
  | { readonly ok: true; readonly document: RawDocument }
  | {
      readonly ok: false;
      readonly code: 'not-a-map' | 'newer-version' | 'invalid';
    };

function isRecord(value: unknown): value is RawDocument {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function migrateDocument(
  input: unknown,
  migrations: Readonly<Record<number, Migration>> = MIGRATIONS,
  targetVersion: number = SCHEMA_VERSION
): MigrationResult {
  if (!isRecord(input)) return { ok: false, code: 'not-a-map' };
  const version = input.schemaVersion;
  if (
    typeof version !== 'number' ||
    !Number.isInteger(version) ||
    version < 1
  ) {
    return { ok: false, code: 'not-a-map' };
  }
  if (version > targetVersion) return { ok: false, code: 'newer-version' };

  let document = input;
  for (let from = version; from < targetVersion; from += 1) {
    const migrate = migrations[from];
    if (!migrate)
      throw new Error(`There is no migration from schema version ${from}.`);
    try {
      document = { ...migrate(document), schemaVersion: from + 1 };
    } catch {
      // Migrations read unvalidated data, so a damaged document can break them.
      return { ok: false, code: 'invalid' };
    }
  }
  return { ok: true, document };
}
