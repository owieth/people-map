# People Map: specification

A website that runs locally and draws a printable one-page map of the people around one person. This file records shared decisions; the GitHub issues carry the detailed scope.

## Scope

**In:** several local maps; people, family links and groups with undo; photos with a quick crop; automatic layout; print/PDF on A4 and A3; PNG; project file export and import; a fictional sample; deleting all local data.

**Out:** accounts, backend, deployment, installable app, sync, share links, collaboration, reminders, AI, contact import, genealogy formats, dark mode, manual card positioning, translations.

## Fixed decisions

- **Static export.** Client-side only: no API routes, server actions or environment variables. The editor loads in the browser only.
- **No dynamic map route.** A static export cannot know local map ids, so the open map is a query parameter (`/?map=<id>`), never `/maps/[id]`.
- **Port 3777, always.** Browser storage belongs to the exact address `http://localhost:3777`. A taken port is an error, never a reason to move.
- **Nothing leaves the browser.** No third-party requests; fonts are self-hosted; Next.js telemetry is off. A content security policy blocks loads and connections to other addresses (`src/content-security-policy.mjs`): a new kind of source, such as a worker or a frame, has to be added there.
- **App name** lives only in `src/config.ts`.
- **Project file** is one JSON file with photos as base64. No zip dependency.

## Data model (`src/model`)

`MapDocument` is plain JSON: `schemaVersion`, `id`, `title`, `centerPersonId`, `revision`, `page` (paper, orientation, visible details), and lists of the records below. Page settings are per map, so they are undoable and part of the project file. Records refer to each other by id. List order carries no meaning; `order` fields do.

| Record        | Fields                                                                                                                                                                           |
| ------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Person`      | `id`, `name`, `order`; optional `nickname`, `photoId`, `birthday` (`month`, `day`, optional `year`), `job`, `workplace`, `location`, `note`, `customLabel`, `deceased`, `gender` |
| `ParentLink`  | `parentId`, `childId`, type: biological, adoptive, step, unknown                                                                                                                 |
| `PartnerLink` | two people, type: partner, married, separated, divorced, widowed                                                                                                                 |
| `SiblingLink` | two people, for siblings whose shared parents are not on the map. If the two also share a parent, the parent links decide the label                                              |
| `Group`       | `name`, type (friends, work, club, other), `order`                                                                                                                               |
| `Membership`  | `personId`, `groupId`, `primary`                                                                                                                                                 |

- **Gender** (female, male, unspecified) is optional. "Maternal grandmother" cannot be derived from links alone. "+ Mother" and "+ Father" set it; without it labels are neutral ("Grandparent", "Sibling").
- **Half-siblings** share one parent, and the other parent of each is known. It is also enough when their other parent is a step-parent of the person in the middle.
- **Sibling links:** "+ Mother" and "+ Father" link the new parent to the person and to everyone joined to them by sibling links, as one undo step.
- **Rules:** no self links, ancestor cycles or duplicate links; exactly one primary group for a person who has groups; the centre person cannot be removed; birthdays are real dates (29 February without a year is valid).
- **Operations** are pure: document and ids in, new document out, `ModelError` when a rule is broken. Callers create the ids. Removing a person removes their links and memberships.
- **Revision** belongs to storage, which raises it on each save and rejects a stale one. Operations never change it, undo keeps the last saved one, and an import starts at 0.
- **Untrusted input** goes through one function: migrate by `schemaVersion`, validate the shape, then check the rules.

## Storage (`src/storage`)

- One IndexedDB database with maps and photos. Photos are keyed by map and photo id, so maps never share one. A stored photo never changes; a new crop gets a new id.
- Undo may need a removed photo, so unused photos are deleted only when no tab has the map open. The editor holds a session (`openMap`) for that.
- Autosave waits for a short pause, saves at once when the tab is hidden, and owns the revision. A page that is going away cannot finish a save, so the browser asks before closing a tab with unsaved edits.
- Failures are a `StorageError` with a code; the interface chooses the text.

## Layout (`src/layout`)

A pure function of document, labels, page, visible details and text measurer. No DOM, clock, randomness or physics. Units are points (1/72 inch), so 7 pt in the layout is 7 pt on paper. Labels are display text only; the layout works out positions from the links itself, using the shared family index in `src/model`.

1. **Place** each person once. Family goes in the tree; other relatives in "More family"; everyone else in their primary group; people with neither in "Others". Sort by `order`, then id.
2. **Tree rows:** grandparents (father's side left, mother's side right), parents, then siblings, centre person (largest card) and partner, then children. The partner's parents and siblings form a small tree on the partner's side. New partners of parents stand on the outside, former partners of the centre person opposite the current one, and their families go in "More family". Rows that are too wide stack siblings on top of each other. If names stay small, siblings with different parents share a column, each group on its own line.
3. **Connect** relatives with horizontal and vertical segments in the gaps between cards. Lines only join people in the tree who are in the same row as partners or siblings, or in neighbouring rows as parent and child. Someone with two roles keeps the first, so a grandmother who adopted the centre person stands with the parents and only that line is drawn.
4. **Cluster** groups around the tree as labelled blocks, without lines. Groups without anyone to show are left out; the editor shows them in a row above the map, with a "+" for the first person.
5. **Fit:** shrink names to 9 pt, then drop details one at a time (birthday, other groups, location, workplace, job, nickname), then shrink to 7 pt, and only then cut names. Until then every name is in full: it takes more lines, then a slightly smaller size (never below 7 pt), then a wider card, and breaks inside a word only when nothing else works. Details dropped last return if there is room at the final size. If it still does not fit, return a layout larger than the page, without overlaps. When the tree is wider than the page even then, cards become narrower before names are cut. Nothing that fits has names below 7 pt. Dropped details, cut names and a map that does not fit each come with a warning that suggests what can still help: turning the page, A3 or hiding details.

**Text measurement** uses an advance-width table generated from the self-hosted font files, so Node and every browser agree. The result holds final positions and wrapped text lines; the renderer only draws them. It takes photos as a map from `photoId` to image URL, so it never touches storage; PNG export passes data URLs.

**Drawing:** `MapSvg` is the one drawing for screen, print and PNG. It needs only the two fonts from the page around it. `MapView` adds zoom, pan, selection and file drops on screen; "+" buttons go in its `overlay`, which is HTML outside the SVG and so never printed or exported.

## Editor (`src/editor`)

One store per open map (`editor-store.ts`). Read it with `useEditorState(state => state.document)`, act through `useEditorStore()`.

- **Edits:** `edit(map => …)` applies any number of model operations as one undo step and saves. A broken rule comes back as a `ModelError`, and the map stays as it was.
- **Typing:** pass `{ field: 'person:<id>:job' }` with each change; it becomes one undo step. Report text that cannot be saved with `holdInvalidText`, and call `endField` on blur: the next undo, or leaving the field, then takes back only that text and leaves no undo step.
- **Photos:** everything that takes files calls `requestPhoto`, which opens the crop dialog. `addPhoto(blob, change)` stores the result and makes the edit that uses it. `photoUrls` holds the image URLs. A photo for a person replaces theirs; without a person, each file asks for a name and becomes a new person. The stored JPEG has at most 512 × 512 px and is drawn from pixels, so nothing of the original's metadata remains.
- **Selection:** `select` a person or the list of groups to open the details panel; not undoable. It ends when the person leaves the map, and undo does not select them again.
- **Focus** returns to the element with the person's `data-person-id` on the map when the panel closes.
- **Shortcuts** leave text fields and dialogs alone, except a dialog marked with `ALLOW_UNDO`.
- **Leaving** saves and closes the map. If saving fails, the store stays in memory until the map is opened again (`editor-sessions.ts`).
- **Slots**, one folder per issue: `add-people` (#12) on top of the map, `details` (#13) next to it, `photos` (#14) for the crop dialog. `map-canvas.tsx` holds the map.

## Output (`src/output`)

- **Print** goes through the browser: it prints vectors and saves PDFs. `usePrintSheet` hides everything else on paper and draws `MapSvg` at the moment of printing, so the button and the browser's own menu give the same page. CSS sets the exact page size; browsers that ignore it need the paper chosen by hand, so the dialog names it. The map is as wide as the page instead of a number of millimetres, which Safari enlarges.
- **PNG** is the same `MapSvg` as a standalone SVG with photos and fonts inside, drawn on a canvas at 300 dots per inch. Above the browser's canvas limit the resolution steps down to 100, and the dialog says so. Safari may draw before photos and fonts are decoded, so the export compares both with the drawing and draws again until they are there.
- **Page settings** in the dialog are ordinary, undoable edits of the map.
- **A map that is too large** is made smaller until it fits on the one page. The dialog says that names would be below 7 pt and offers what helps: turning the page or A3.

## File structure

Each folder has one owner at a time and exports through its `index.ts`. Unit tests sit next to the code; browser tests are in `e2e/`.

| Folder              | Contents                                 | May import                           | Issues       |
| ------------------- | ---------------------------------------- | ------------------------------------ | ------------ |
| `src/model`         | types, validation, operations            | nothing (zod only)                   | #3           |
| `src/relationships` | labels from links                        | model                                | #6           |
| `src/layout`        | layout contract, tree, clusters, fitting | model, relationships (types)         | #3, #8, #9   |
| `src/storage`       | IndexedDB, autosave                      | model                                | #4           |
| `src/sample`        | sample map, avatars, test fixtures       | model                                | #7           |
| `src/project-file`  | project file export and import           | model, storage                       | #17          |
| `src/map-view`      | SVG renderer, zoom and pan               | model, layout                        | #10          |
| `src/output`        | print and PNG                            | model, map-view, layout              | #15, #16     |
| `src/photos`        | drop, crop, re-encode                    | model, storage                       | #14          |
| `src/editor`        | store, undo, "+" buttons, details panel  | all of the above, except sample      | #11 to #13   |
| `src/start`         | start screen, map list                   | model, storage, sample, project-file | #5           |
| `src/ui`            | shared primitives, `cn`                  | nothing                              | #2, then all |
| `src/app`           | routes, global styles, fonts             | everything                           | #2           |

Folders with React components may also import `ui`. Any folder may import `src/config.ts`. Tests may import anything, so they can share the fixtures in `sample`. `model`, `relationships` and `layout` are type-checked without DOM types and must not import React. ESLint enforces these rules.

## Dependencies

Installed with pnpm, exact versions only, none younger than seven days. All are installed before parallel work starts, so branches do not touch the lockfile.

- **Stack:** next, react, react-dom, tailwindcss.
- **Interface:** @base-ui/react (accessible dialogs, menus, fields), clsx and tailwind-merge (the `cn` helper), lucide-react (one icon set, bundled locally).
- **Data:** idb (promises and types for IndexedDB), zod (validation of untrusted input).
- **Tests:** vitest, fake-indexeddb (storage in Node), @playwright/test, @axe-core/playwright (accessibility), pdfjs-dist (page count, size and fonts of printed PDFs), fontkit (generates the advance-width table).
- **Checks:** prettier with prettier-plugin-tailwindcss, eslint, react-doctor (React performance and accessibility).

## Milestones

M0 spec (#1) → M1 foundation (#2 to #5, #7) → M2 layout (#6, #8 to #10) → M3 editing (#11 to #13) → M4 photos (#14) → M5 output (#15 to #17) → M6 polish (#18 to #21).

## Open questions and defaults

| Question                                  | Default                                                                                              |
| ----------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| Siblings without known parents?           | Join them with a `SiblingLink`                                                                       |
| Someone with no family link and no group? | An "Others" cluster                                                                                  |
| Birthday with only a year?                | Not supported; it can go in the note                                                                 |
| Default paper?                            | A3 landscape for the sample, A4 landscape for new maps                                               |
| Fonts?                                    | Source Serif 4 for names, Source Sans 3 for the rest: readable at 7 pt, many languages, open licence |
| Browsers?                                 | Chromium and Safari are tested; Firefox should work                                                  |
