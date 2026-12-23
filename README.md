# People Map

Make a one-page map of the people around one person: family, friends and colleagues, with photos. Print it, or save it as a PDF or a picture. The app runs on your own computer. Once installed, it works without the internet and sends your maps and photos nowhere.

- [Make a map](#make-a-map)
- [Work on the code](#work-on-the-code)

## Make a map

### Start the app

You need [Git](https://git-scm.com) and [Node.js](https://nodejs.org/en/download) **version 24** (24.5 or newer). Later versions do not include the `corepack` command used below. In a terminal (Terminal on a Mac, PowerShell on Windows):

```bash
git clone https://github.com/owieth/people-map.git
cd people-map
corepack enable
pnpm install
pnpm build
pnpm start
```

If `corepack enable` reports a permission error on a Mac or Linux, run `sudo corepack enable`. If you are asked to download pnpm, answer yes.

Open **http://localhost:3777** in your browser. Keep the terminal open while you use the app, and press Ctrl+C there to stop it. Next time, `pnpm start` in the same folder is enough.

To see what a finished map looks like, choose **Open the sample map**. Its people are made up.

### Add people

1. Type a name under **Who is in the middle?** and choose **Create map**.
2. Select someone in the family. The **+** buttons add a father, mother, sibling, partner or child. Type a name and press Enter; Escape cancels.
3. For friends, colleagues and others, choose **+ Group**, name the group, then add its people.
4. Fill in the details in the panel: job, birthday, family links and more.

The app arranges the map and saves every change by itself. Undo works for as long as the map stays open. Deleting a whole map cannot be undone.

### Photos

Drop a photo on a card, or select a person and paste it or choose **Add photo**. Then move and zoom it to choose the part to show. A photo dropped on empty space becomes a new person once you type a name.

- JPEG, PNG and WebP work in every browser, up to 100 MB and 250 megapixels. HEIC photos from an iPhone only work if your browser can read them; if not, the app tells you, and you can save the photo as JPEG first.
- The app keeps only the square you choose, as a small copy without the place, time and camera stored in the original.

### Relationship labels

The app works out labels such as "Maternal grandmother" from the family links. This has limits:

- It covers partners, parents, grandparents, children, grandchildren, siblings, aunts, uncles, cousins, nieces, nephews, and step-relatives and in-laws close to the person in the middle. Anyone further away, such as a great-grandmother, gets no label.
- Without a gender in the details, a brother is a "Sibling" and a daughter a "Child". Only **+ Father** and **+ Mother** set it for you.
- A new partner is a "Partner". For "Wife", "Husband" or "Mother-in-law", change the link to **Married** under **Family** in the details.
- A new sibling gets the same parents. For a half-sister, open her details, remove the parent you do not share under **Family**, and add her other parent.
- Someone related in two ways gets one label, for the closer relationship.
- Automatic labels are in English.

If a label is missing or wrong, write your own under **Relationship label** in the details. It always replaces the automatic one. Empty the field to get the automatic one back.

### Save your map to a file

**Your maps exist only in this browser, at exactly http://localhost:3777.** Another browser, a private window, another port or another computer does not show them. For this reason the app stops with a message when port 3777 is taken, instead of moving to another one. Usually the app is then already running in another terminal window.

**Browsers can delete these maps**, for example when you clear your browsing data or the disk is full. So after you make changes, choose **Save to file**, then **Save file**. Your browser downloads a file ending in `.people-map.json`. The app shows whether your latest changes are in a file. To get a map back, choose **Import a file** on the start page. This always adds a new map and never replaces one. A PDF or picture cannot be turned back into a map.

**The file contains the details and photos of other people, and it is not encrypted.** Anyone who has the file can read it. Keep it somewhere safe and share it only with someone you trust. The same goes for a printed map, a PDF or a picture.

**Delete all local data** on the start page removes every map from this browser, but not the files you saved.

### Print, or save as PDF or picture

1. Choose **Print or image** at the top of the map.
2. Choose A4 or A3, the orientation, and which details appear on the cards. The sample map is made for A3 landscape; choose A4 if your printer takes nothing larger.
3. To print, choose **Print**. In your browser's print window, pick the same paper and orientation and, if it asks, a scale of 100% and no margins. Safari may ignore the paper size the app asks for, so check it there. For a PDF, save as PDF in that window instead of printing.
4. For a picture, choose **Save image**. Your browser downloads the page as a PNG file, sharp enough to print. If the window stays open with a message, read it: the picture may be less sharp or lack a photo.

The app fits the map on one page. If space is short, it first leaves out some details and then makes everything smaller, and it tells you so. Larger paper or fewer details help. If a second page comes out, the paper or orientation in the print window does not match.

### Update the app

Save your maps to files first. Stop the app, then run this in its folder:

```bash
git pull
pnpm install
pnpm build
pnpm start
```

## Work on the code

A Next.js app, built as a static export: no backend, no accounts, no environment variables. Maps are stored in IndexedDB.

`pnpm dev` starts it at the same address with live reload, and so with the same maps. It cannot run at the same time as `pnpm start`.

| Command             | What it does                                                    |
| ------------------- | --------------------------------------------------------------- |
| `pnpm dev`          | Start the app for development                                   |
| `pnpm build`        | Write the static export to `out/`                               |
| `pnpm start`        | Serve `out/` on port 3777                                       |
| `pnpm test`         | Run the unit tests                                              |
| `pnpm test:e2e`     | Run the browser tests against `out/`, so run `pnpm build` first |
| `pnpm test:dev`     | Run a few browser tests against `pnpm dev`, which they start    |
| `pnpm lint`         | Check the code and the folder boundaries                        |
| `pnpm check-types`  | Check the types                                                 |
| `pnpm prettier`     | Format everything; `pnpm format:check` only checks              |
| `pnpm react-doctor` | Scan the React code for performance and accessibility problems  |

The browser tests need their browsers once:

```bash
pnpm exec playwright install chromium webkit
```

### Where things are

| Folder                               | What it holds                                           |
| ------------------------------------ | ------------------------------------------------------- |
| `src/model`                          | The map as data: types, rules and every possible change |
| `src/relationships`                  | Labels worked out from family links                     |
| `src/layout`                         | Where each card and line goes on the page               |
| `src/map-view`, `src/output`         | Drawing the map on screen, on paper and as PNG          |
| `src/storage`, `src/project-file`    | Saving in the browser and to a file                     |
| `src/photos`                         | Reading, cropping and shrinking photos                  |
| `src/start`, `src/editor`, `src/app` | The start page, the editor and the page around them     |
| `src/ui`                             | Shared buttons, fields and dialogs                      |
| `src/sample`                         | The sample map                                          |
| `e2e`                                | Browser tests; unit tests sit next to the code          |

[SPEC.md](SPEC.md) explains the decisions and which folder may import which. [AGENTS.md](AGENTS.md) has the conventions and the checks to run before a pull request.
