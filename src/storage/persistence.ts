/**
 * Asks the browser not to clear the maps when space runs low. Some browsers ask
 * the user, so call it after an action such as creating a map.
 */
export async function requestPersistentStorage(): Promise<boolean> {
  try {
    return (
      (await navigator.storage.persisted()) ||
      (await navigator.storage.persist())
    );
  } catch {
    return false;
  }
}
