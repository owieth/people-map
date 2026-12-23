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
  undo,
} from './history';

export interface EditorState {
  /** Its `revision` is out of date after a save; use `saveInfo.revision`. */
  readonly document: MapDocument;
  /** Null when nobody is selected, or the selected person is not on the map. */
  readonly selectedPersonId: PersonId | null;
  /** An image URL for every photo undo or redo can show. */
  readonly photoUrls: ReadonlyMap<PhotoId, string>;
  readonly canUndo: boolean;
  readonly canRedo: boolean;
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
  /** Call it when a text field loses the focus. */
  readonly endField: () => void;
  readonly undo: () => void;
  readonly redo: () => void;
  readonly selectPerson: (personId: PersonId | null) => void;
  /**
   * Stores a photo that is ready to show, and resolves with its new id for
   * `updatePerson`. Rejects with a `StorageError`. An unused photo is deleted
   * when the map closes.
   */
  readonly addPhoto: (photo: Blob) => Promise<PhotoId>;
  /** Saves now, for example before an export. Never rejects. */
  readonly flush: () => Promise<AutosaveStatus>;
  readonly hasUnsavedEdits: () => boolean;
  /** Saves and closes the map. The store cannot be used afterwards. */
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
  let selection: PersonId | null = null;
  let saveStatus: AutosaveStatus = { state: 'saved' };
  let saveInfo = session.info;
  let state = readState();

  function readState(): EditorState {
    const document = history.present;
    const isOnMap = document.people.some(person => person.id === selection);
    return {
      document,
      selectedPersonId: isOnMap ? selection : null,
      photoUrls,
      canUndo: history.past.length > 0,
      canRedo: history.future.length > 0,
      saveStatus,
      saveInfo,
    };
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
    if (next === history) return;
    const isEdited = next.present !== history.present;
    history = next;
    if (!isEdited) return;
    autosave.schedule(history.present);
    publish();
  }

  return {
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    edit(change, { field } = {}) {
      try {
        moveTo(recordEdit(history, change(history.present), field));
        return null;
      } catch (error) {
        if (error instanceof ModelError) return error;
        throw error;
      }
    },
    endField: () => moveTo(closeField(history)),
    undo: () => moveTo(undo(history)),
    redo: () => moveTo(redo(history)),
    selectPerson(personId) {
      if (personId === selection) return;
      selection = personId;
      publish();
    },
    async addPhoto(photo) {
      const photoId = crypto.randomUUID();
      await storage.addPhoto(mapId, photoId, photo);
      photoUrls = new Map(photoUrls).set(photoId, URL.createObjectURL(photo));
      publish();
      return photoId;
    },
    flush: autosave.flush,
    hasUnsavedEdits: autosave.hasUnsavedEdits,
    async close() {
      await autosave.flush();
      listeners.clear();
      for (const url of photoUrls.values()) URL.revokeObjectURL(url);
      await session.close({ keepPhotos: autosave.hasUnsavedEdits() });
    },
  };
}
