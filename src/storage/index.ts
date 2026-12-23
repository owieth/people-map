export {
  type Autosave,
  type AutosaveStatus,
  createAutosave,
  flushWhenLeaving,
} from './autosave';
export { storageErrorText } from './error-text';
export { StorageError, type StorageErrorCode } from './errors';
export {
  createMapStorage,
  type MapListItem,
  type MapSession,
  type MapStorage,
  mapStorage,
  type Photos,
  type SaveInfo,
  type StoredMap,
} from './map-storage';
export { requestPersistentStorage } from './persistence';
