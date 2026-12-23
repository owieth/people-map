import type { z } from 'zod';
import { ModelError } from '../errors';

export function validate<T>(schema: z.ZodType<T, unknown>, value: unknown): T {
  const result = schema.safeParse(value);
  if (result.success) return result.data;
  const [issue] = result.error.issues;
  throw new ModelError(
    'invalid-value',
    issue?.message ?? 'Invalid value',
    (issue?.path ?? []).map(key =>
      typeof key === 'symbol' ? String(key) : key
    )
  );
}

export function assertExists(
  items: readonly { id: string }[],
  id: string,
  kind: string
): void {
  if (!items.some(item => item.id === id)) {
    throw new ModelError('not-found', `There is no ${kind} ${id}.`);
  }
}
