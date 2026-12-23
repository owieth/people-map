import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createMapDocument, type MapDocument, renameMap } from '@/model';
import {
  type Autosave,
  type AutosaveStatus,
  createAutosave,
  flushWhenLeaving,
} from './autosave';
import { StorageError } from './errors';
import type { SaveInfo } from './map-storage';

const document = createMapDocument({
  id: 'map',
  title: 'Map',
  centerPerson: { id: 'center', name: 'Robin' },
});
const titled = (title: string) => renameMap(document, title);
const saved = ({ revision }: MapDocument): SaveInfo => ({
  revision: revision + 1,
  changedAt: 1,
  isFileCurrent: false,
});

const save = vi.fn<(document: MapDocument) => Promise<SaveInfo>>();
let statuses: AutosaveStatus['state'][];
let autosave: Autosave;

const savedTitles = () => save.mock.calls.map(([{ title }]) => title);
const savedRevisions = () => save.mock.calls.map(([{ revision }]) => revision);

beforeEach(() => {
  vi.useFakeTimers();
  save.mockReset().mockImplementation(async edited => saved(edited));
  statuses = [];
  autosave = createAutosave({
    save,
    revision: 5,
    onChange: status => statuses.push(status.state),
    delay: 400,
    maxDelay: 1000,
  });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('createAutosave', () => {
  it('saves the latest edit once after a pause', async () => {
    autosave.schedule(titled('A'));
    await vi.advanceTimersByTimeAsync(300);
    autosave.schedule(titled('B'));
    await vi.advanceTimersByTimeAsync(399);
    expect(save).not.toHaveBeenCalled();
    expect(autosave.hasUnsavedEdits()).toBe(true);
    await vi.advanceTimersByTimeAsync(1);
    expect(savedTitles()).toEqual(['B']);
    expect(statuses).toEqual(['saving', 'saved']);
    expect(autosave.hasUnsavedEdits()).toBe(false);
    await vi.advanceTimersByTimeAsync(5000);
    expect(save).toHaveBeenCalledTimes(1);
  });

  it('saves during editing without pauses', async () => {
    for (let step = 0; step < 6; step += 1) {
      autosave.schedule(titled(`Step ${step}`));
      await vi.advanceTimersByTimeAsync(200);
    }
    expect(savedTitles()).toEqual(['Step 4']);
  });

  it('puts the last saved revision on every document, also after an undo', async () => {
    autosave.schedule(titled('A'));
    await autosave.flush();
    autosave.schedule(document);
    await autosave.flush();
    expect(savedRevisions()).toEqual([5, 6]);
  });

  it('never runs two saves at once and saves edits made during a save', async () => {
    let finish = () => {};
    save.mockImplementationOnce(
      edited =>
        new Promise(resolve => {
          finish = () => resolve(saved(edited));
        })
    );
    autosave.schedule(titled('A'));
    const flushed = autosave.flush();
    autosave.schedule(titled('B'));
    await vi.advanceTimersByTimeAsync(5000);
    expect(savedTitles()).toEqual(['A']);
    finish();
    expect(await flushed).toEqual({ state: 'saved' });
    expect(savedTitles()).toEqual(['A', 'B']);
    expect(savedRevisions()).toEqual([5, 6]);
  });

  it('keeps the edit after a failure and saves it with the next try', async () => {
    const error = new StorageError('full', 'Full');
    save.mockRejectedValueOnce(error);
    autosave.schedule(titled('A'));
    expect(await autosave.flush()).toEqual({ state: 'failed', error });
    expect(autosave.hasUnsavedEdits()).toBe(true);
    expect(await autosave.flush()).toEqual({ state: 'saved' });
    expect(savedTitles()).toEqual(['A', 'A']);
    expect(savedRevisions()).toEqual([5, 5]);
  });

  it('saves an edit made while reporting', async () => {
    let unsavedWhenSaved: boolean | undefined;
    const reporting: Autosave = createAutosave({
      save,
      revision: 0,
      onChange({ state }) {
        if (state !== 'saved' || unsavedWhenSaved !== undefined) return;
        unsavedWhenSaved = reporting.hasUnsavedEdits();
        reporting.schedule(titled('B'));
        void reporting.flush();
      },
    });
    reporting.schedule(titled('A'));
    await reporting.flush();
    await vi.runAllTimersAsync();
    expect(savedTitles()).toEqual(['A', 'B']);
    expect(unsavedWhenSaved).toBe(false);
    expect(reporting.hasUnsavedEdits()).toBe(false);
  });

  it('does nothing when there is nothing to save', async () => {
    expect(await autosave.flush()).toEqual({ state: 'saved' });
    expect(save).not.toHaveBeenCalled();
  });
});

describe('flushWhenLeaving', () => {
  function stubTab() {
    const tab = Object.assign(new EventTarget(), {
      visibilityState: 'visible',
    });
    vi.stubGlobal('document', tab);
    vi.stubGlobal('window', new EventTarget());
    return tab;
  }

  const leave = () => {
    const event = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(event);
    return event;
  };

  it('saves at once when the tab is hidden', () => {
    const tab = stubTab();
    flushWhenLeaving(autosave);
    autosave.schedule(titled('A'));
    tab.dispatchEvent(new Event('visibilitychange'));
    expect(save).not.toHaveBeenCalled();
    tab.visibilityState = 'hidden';
    tab.dispatchEvent(new Event('visibilitychange'));
    expect(savedTitles()).toEqual(['A']);
  });

  it('saves at once when the page goes away', () => {
    stubTab();
    flushWhenLeaving(autosave);
    autosave.schedule(titled('A'));
    window.dispatchEvent(new Event('pagehide'));
    expect(savedTitles()).toEqual(['A']);
  });

  it('asks before leaving only while there are unsaved edits', async () => {
    const tab = stubTab();
    const stop = flushWhenLeaving(autosave);
    expect(leave().defaultPrevented).toBe(false);
    autosave.schedule(titled('A'));
    expect(leave().defaultPrevented).toBe(true);
    expect(savedTitles()).toEqual(['A']);
    await autosave.flush();
    expect(leave().defaultPrevented).toBe(false);

    stop();
    autosave.schedule(titled('B'));
    expect(leave().defaultPrevented).toBe(false);
    window.dispatchEvent(new Event('pagehide'));
    tab.visibilityState = 'hidden';
    tab.dispatchEvent(new Event('visibilitychange'));
    expect(savedTitles()).toEqual(['A']);
  });
});
