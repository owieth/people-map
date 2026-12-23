import {
  type MapDocument,
  type MapId,
  ModelError,
  type PersonId,
  type PhotoId,
} from '@/model';
import {
  type AutosaveStatus,
  createAutosave,
  type MapStorage,
  mapStorage,
  type SaveInfo,
} from '@/storage';
import {
  closeField,
  createHistory,
  type History,
  recordEdit,
  redo,
  revertField,
  undo,
} from './history';

/** What the details panel shows. */
export type Selection =
  | { readonly kind: 'person'; readonly personId: PersonId }
  | { readonly kind: 'groups' };

/** Files on their way into the crop dialog. */
export interface PhotoRequest {
  readonly files: readonly File[];
  /** Null to create a new person for the photo. */
  readonly personId: PersonId | null;
}

export interface EditorState {
  /** Its `revision` is out of date after a save; use `saveInfo.revision`. */
  readonly document: MapDocument;
  /** Ends when the person leaves the map; undo does not select them again. */
  readonly selection: Selection | null;
  readonly photoRequest: PhotoRequest | null;
  /** An image URL for every photo undo or redo can show. */
  readonly photoUrls: ReadonlyMap<PhotoId, string>;
  readonly canUndo: boolean;
  readonly canRedo: boolean;
  /** A field holds text that cannot be saved. The next undo takes it back. */
  readonly hasInvalidText: boolean;
  readonly saveStatus: AutosaveStatus;
  readonly saveInfo: SaveInfo;
}

export interface EditOptions {
  /**
   * Names the text field being typed in, such as `person:<id>:job`. Changes to
   * the same field become one undo step until `endField` or another edit.
   */
  readonly field?: string;
}

/** Text in a field that cannot be saved, such as an empty name. */
export interface InvalidText {
  readonly field: string;
  /** Shows the saved value in the field again. */
  readonly discard: () => void;
}

export interface EditorStore {
  readonly getState: () => EditorState;
  readonly subscribe: (listener: () => void) => () => void;
  /**
   * Applies operations of `@/model` as one undo step and saves the result:
   * `edit(map => addPartnerLink(addPerson(map, person), link))`.
   * Returns the broken rule instead when there is one; the map is then unchanged.
   */
  readonly edit: (
    change: (document: MapDocument) => MapDocument,
    options?: EditOptions
  ) => ModelError | null;
  /**
   * Call it when a field gets text that cannot be saved. Until the text is valid
   * again, the next undo, or leaving the field, takes back all that was typed.
   */
  readonly holdInvalidText: (text: InvalidText) => void;
  /** Call it when a text field loses the focus. */
  readonly endField: () => void;
  readonly undo: () => void;
  readonly redo: () => void;
  readonly select: (selection: Selection | null) => void;
  /** Drops, the file picker and paste all go through here; null ends the request. */
  readonly requestPhoto: (request: PhotoRequest | null) => void;
  /**
   * Stores a photo that is ready to show, then makes the edit that uses it:
   * `addPhoto(blob, (map, photoId) => updatePerson(map, id, { photoId }))`.
   * Leaving the map waits for it, also while the photo is still being made, so pass
   * the promise. Rejects with a `StorageError`.
   */
  readonly addPhoto: (
    photo: Blob | Promise<Blob>,
    change: (document: MapDocument, photoId: PhotoId) => MapDocument
  ) => Promise<ModelError | null>;
  /** Saves now, for example before an export. Never rejects. */
  readonly flush: () => Promise<AutosaveStatus>;
  /** False for edits that can never be saved, because the map was deleted. */
  readonly hasUnsavedEdits: () => boolean;
  /**
   * Saves if possible and closes the map; edits that cannot be saved are lost.
   * Later edits do nothing.
   */
  readonly close: () => Promise<void>;
}

/** Rejects with a `StorageError` when the map cannot be opened. */
export async function openEditor(
  mapId: MapId,
  storage: MapStorage = mapStorage
): Promise<EditorStore> {
  const session = await storage.openMap(mapId);
  // `close` revokes every URL.
  let photoUrls: ReadonlyMap<PhotoId, string> = new Map(
    // react-doctor-disable-next-line react-doctor/no-create-object-url-without-revoke
    [...session.photos].map(([id, photo]) => [id, URL.createObjectURL(photo)])
  );

  const listeners = new Set<() => void>();
  let history = createHistory(session.document);
  let selection: Selection | null = null;
  let photoRequest: PhotoRequest | null = null;
  let invalidText: InvalidText | null = null;
  let isClosed = false;
  const pendingPhotos = new Set<Promise<unknown>>();
  let saveStatus: AutosaveStatus = { state: 'saved' };
  let saveInfo = session.info;
  let state = readState();

  function readState(): EditorState {
    const document = history.present;
    return {
      document,
      selection,
      photoRequest,
      photoUrls,
      canUndo: invalidText !== null || history.past.length > 0,
      canRedo: history.future.length > 0,
      hasInvalidText: invalidText !== null,
      saveStatus,
      saveInfo,
    };
  }

  function isGone(target: Selection | null): boolean {
    return (
      target?.kind === 'person' &&
      !history.present.people.some(person => person.id === target.personId)
    );
  }

  function publish(): void {
    state = readState();
    for (const listener of listeners) listener();
  }

  const autosave = createAutosave({
    save: storage.saveMap,
    revision: session.info.revision,
    onSaved(info) {
      saveInfo = info;
    },
    onChange(status) {
      saveStatus = status;
      publish();
    },
  });

  function moveTo(next: History): void {
    if (isClosed || next === history) return;
    const isEdited = next.present !== history.present;
    history = next;
    if (!isEdited) return;
    if (isGone(selection)) selection = null;
    autosave.schedule(history.present);
    publish();
  }

  /** Says whether there was any. */
  function takeBackInvalidText(): boolean {
    if (!invalidText) return false;
    const { field, discard } = invalidText;
    invalidText = null;
    discard();
    moveTo(revertField(history, field));
    publish();
    return true;
  }

  const edit: EditorStore['edit'] = (change, { field } = {}) => {
    if (invalidText?.field !== field) takeBackInvalidText();
    try {
      const document = change(history.present);
      const wasInvalid = invalidText !== null;
      invalidText = null;
      moveTo(recordEdit(history, document, field));
      if (wasInvalid && !isClosed) {
        autosave.schedule(history.present);
        publish();
      }
      return null;
    } catch (error) {
      if (error instanceof ModelError) return error;
      throw error;
    }
  };

  async function storePhoto(making: Blob | Promise<Blob>): Promise<PhotoId> {
    const photo = await making;
    const photoId = crypto.randomUUID();
    await storage.addPhoto(mapId, photoId, photo);
    photoUrls = new Map(photoUrls).set(photoId, URL.createObjectURL(photo));
    publish();
    return photoId;
  }

  async function flush(): Promise<AutosaveStatus> {
    // Without photos on their way, the save has to start before the tab is gone.
    if (pendingPhotos.size > 0) await Promise.allSettled(pendingPhotos);
    return autosave.flush();
  }

  return {
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    edit,
    holdInvalidText(text) {
      if (isClosed) return;
      if (invalidText?.field !== text.field) takeBackInvalidText();
      invalidText = text;
      // Never leaves a half-deleted name behind when the tab closes now.
      const { present } = revertField(history, text.field);
      if (present !== history.present) autosave.schedule(present);
      publish();
    },
    endField() {
      if (!takeBackInvalidText()) moveTo(closeField(history));
    },
    undo() {
      if (!takeBackInvalidText()) moveTo(undo(history));
    },
    redo() {
      takeBackInvalidText();
      moveTo(redo(history));
    },
    select(next) {
      selection = isGone(next) ? null : next;
      publish();
    },
    requestPhoto(request) {
      photoRequest = request;
      publish();
    },
    async addPhoto(photo, change) {
      if (isClosed) return null;
      const adding = storePhoto(photo).then(photoId =>
        edit(document => change(document, photoId))
      );
      pendingPhotos.add(adding);
      try {
        return await adding;
      } finally {
        pendingPhotos.delete(adding);
      }
    },
    flush,
    hasUnsavedEdits() {
      if (isClosed) return false;
      const isMapGone =
        saveStatus.state === 'failed' && saveStatus.error.code === 'not-found';
      return (
        pendingPhotos.size > 0 || (autosave.hasUnsavedEdits() && !isMapGone)
      );
    },
    async close() {
      if (isClosed) return;
      await flush();
      isClosed = true;
      listeners.clear();
      for (const url of photoUrls.values()) URL.revokeObjectURL(url);
      await session.close();
    },
  };
}
