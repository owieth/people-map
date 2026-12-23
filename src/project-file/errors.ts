export type ProjectFileErrorCode =
  /** The browser could not read the file. */
  | 'unreadable'
  | 'too-large'
  /** Not JSON, or JSON of something else. */
  | 'not-a-project-file'
  | 'damaged'
  | 'newer-version';

/** The message is for developers; choose the text to show by `code`. */
export class ProjectFileError extends Error {
  override readonly name = 'ProjectFileError';

  constructor(
    readonly code: ProjectFileErrorCode,
    message: string,
    options?: ErrorOptions
  ) {
    super(message, options);
  }
}

const TEXTS: Readonly<Record<ProjectFileErrorCode, string>> = {
  unreadable: 'This file could not be read. Check that it still exists.',
  'too-large': 'This file is too large to be a saved map.',
  'not-a-project-file':
    'This file is not a saved map, or it is damaged. Nothing was imported.',
  damaged: 'This file is damaged. Nothing was imported.',
  'newer-version':
    'This file was made with a newer version of the app. Update the app, then try again.',
};

export function projectFileErrorText(code: ProjectFileErrorCode): string {
  return TEXTS[code];
}
