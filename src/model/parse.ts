import { ModelError } from './errors';
import { migrateDocument } from './migrate';
import { validate } from './operations/validate';
import { assertRules } from './rules';
import { mapDocumentSchema } from './schema';
import type { MapDocument } from './types';

export type ParseResult =
  | { readonly ok: true; readonly document: MapDocument }
  | {
      readonly ok: false;
      readonly code: 'not-a-map' | 'newer-version' | 'invalid';
      /** For developers and logs, not for display. */
      readonly reason: string;
    };

/** The only way in for documents from files or storage. Unknown fields are dropped. */
export function parseMapDocument(input: unknown): ParseResult {
  const migrated = migrateDocument(input);
  if (!migrated.ok) return { ...migrated, reason: migrated.code };
  try {
    const document = assertRules(
      validate(mapDocumentSchema, migrated.document)
    );
    return { ok: true, document };
  } catch (error) {
    if (!(error instanceof ModelError)) throw error;
    const place = error.path.length ? ` (at ${error.path.join('.')})` : '';
    return { ok: false, code: 'invalid', reason: `${error.message}${place}` };
  }
}
