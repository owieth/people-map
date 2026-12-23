export type ModelErrorCode =
  | 'invalid-value'
  | 'limit-reached'
  | 'not-found'
  | 'duplicate-id'
  | 'self-link'
  | 'duplicate-link'
  | 'ancestor-cycle'
  | 'duplicate-membership'
  | 'primary-group'
  | 'center-person';

/** `path` points at the value, such as `["birthday"]` for a person's birthday. */
export class ModelError extends Error {
  override readonly name = 'ModelError';

  constructor(
    readonly code: ModelErrorCode,
    message: string,
    readonly path: readonly (string | number)[] = []
  ) {
    super(message);
  }
}
