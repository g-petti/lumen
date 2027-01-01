# LUMEN · Mission Control

**English** · [Italiano](README.it.md)

A block-based programming game for vocational and technical schools, set in space: the **L-07** probe has to relight the beacons of **33 sectors** across **5 worlds**. Students build programs by dragging blocks and, line by line, see the **equivalent Python** generated from them.

The Python panel is **read-only**: you never type code, you edit the program. The translation is always in sync and highlighting is two-way (block ↔ Python line). The game is fully **bilingual Italian / English**, switchable at any time from the flag buttons in the top bar.

No backend, no accounts: the app is a static website and stores progress, drafts and preferences in the device's `localStorage`.

**Play online: [https://g-petti.github.io/lumen/](https://g-petti.github.io/lumen/)**

![LUMEN mission screen: blocks, the space scene and the live Python panel](docs/screenshot-en.png)

---

## Highlights

- **33 sectors, 5 worlds, 99 stars**: short missions that introduce sequences, loops, conditions and procedures one step at a time, plus **10 Brutal** puzzles for students who want a real challenge.
- **Blocks ↔ Python, always in sync**: the Python code is generated from the blocks on every change, with a console that narrates each step and a map linking every block to its line.
- **Guided first sector**: an interactive tutorial checks the real program and walks the student through their first victory.
- **Bilingual Italian / English**: interface, blocks, generated Python, hints, engine messages, story and all 33 sectors are translated; pick the language with the two round flag buttons.
- **Teacher mode with a built-in sector editor**: create, duplicate, edit and test sectors, import/export `levels.json`, and keep changes in a local draft.
- **Accessible and responsive**: resizable panels, adjustable text size, keyboard shortcuts, drag & drop with mouse and touch, usable down to 360 px wide.
- **Static and private**: no server, no tracking; everything runs in the browser.

---

## How to play

1. **Build** – **drag** a block from the palette into the program: a glowing line shows exactly where it will be inserted (at the top, between two blocks, at the end, or inside Repeat, If, While and Procedure). You can also tap a palette block to append it. To move a program block, drag it from **anywhere** on the block (not only the handle), including into or out of containers; inner controls (repeat count, condition capsule) do not start a drag. **There are no buttons next to blocks**: to delete a block, drag it onto the single **bin in the header**; the header stays pinned while dragging, the bin turns red and reads "Release to delete" when the block is over it. After a deletion, the message at the bottom offers **Undo**. Clicking the idle bin clears the program with a confirmation; dragging a palette block onto the bin does nothing. Works with mouse and touch; dropping outside the program cancels the drag.
2. **Run** – `Run` animates the program, `Step` executes one instruction at a time, `Reset` sends the probe back to the start. You can pick a speed (0.5×, 1×, 2×) and pause at any moment.
3. **Watch and optimise** – during execution the active block and its Python line light up together; the execution console explains every step. The fewer blocks a program uses, the more stars you earn.

**Condition capsules** – In `If` and `While` blocks the condition is not one long sentence: it is a capsule of two short words. The first says what the probe looks at (`ahead` or `beacon`), the second what must be true (`clear`/`blocked` for ahead, `on`/`off` for the beacon). Only words that can change in that sector become menus; the rest stay fixed text. Internal ids never change, so saved programs keep working in both languages.

### Guided tour of the first sector

Sector **01 First contact** comes with a step-by-step guide that reads the real state of the program:

1. it highlights *Forward* in the palette and the empty program;
2. after the first block it asks for *Light*, then *Forward* and *Light* again;
3. once the sequence is complete it points to **Run**;
4. at the first victory a recap explains how stars are earned.

The guide advances by itself when the program matches, points out extra blocks to remove, and never blocks the interface. It can be closed with the ✕ ("Skip") and reopened from the top-right help button with **"Review the guide for sector 01"**, which resets only the first sector. Once completed or skipped it does not come back by itself (`tutorialDone` is saved).

### Stars and progress

- 3★ when the program needs at most `par` blocks, 2★ up to `par2`, 1★ for any working solution.
- Stars keep the best result; the block record is the minimum.
- **Every sector is always playable**: no locks, no "finish the previous one first" chain.
- When the program fails, a diagnosis box explains what went wrong in the current language and offers a hint; if the program is incomplete, it says so instead of showing a misleading result.

### The 33 sectors in 5 worlds

| World | Chapter | Sectors |
| --- | --- | --- |
| 1 · Low orbit | Sequence | 01 First contact · 02 Change of course · 03 Compass · 04 Stairway of light · 05 The blind circuit · 06 The light beetle |
| 2 · Asteroid belt | Loops | 07 Meteor shower · 08 Solar wind · 09 Ring of light · 10 Double orbit · 11 The rose of the four winds · 12 The two-stroke gear |
| 3 · Unstable orbits | Sensors and decisions | 13 Surprise beacons · 14 Shaky edge · 15 Stop at the beacon · 16 Blind beacon · 17 The memory beacon · 18 The dragon’s comb |
| 4 · Deep space | Procedures | 19 Orbital module · 20 Orbital rake · 21 Carousel of light · 22 Callback · 23 The echo of the procedure · 24 Ettore’s Greek key |
| 5 · Light horizon | Transfer challenges | 25 Spiral · 26 Threshold · 27 Sunrise on Mars · 28 The double staircase · 29 Ettore’s spiral · 30 The big serpent · 31 The three-ring clock · 32 L-07’s embroidery · 33 Final ring |

Each sector has: id, world, name, chapter, summary, objective, diary line, key concept (with an optional Python example), tools, conditions, grid (platform / beacons / start), `par`/`par2` thresholds, **difficulty** (`1` Base · `2` Medium · `3` Tough · `4` Brutal), challenge flag and a reference solution (used by the tests).

**Difficulty** is shown on the map as four diamonds (filled up to the level), with a label in the selected-sector card and in the on-stage objective card (accessible `title`/`aria-label`); **Brutal** cards also carry a clearly visible tag. If an older JSON or draft omits the field, the validator applies a per-world default (1→Base, 2–3→Medium, 4–5→Tough).

Every world has **at least two Brutal sectors**, placed at the end of the chapter after the tools: *The blind circuit* and *The light beetle* (Sequence), *The rose of the four winds* and *The two-stroke gear* (Loops), *The memory beacon* and *The dragon’s comb* (Sensors), *The echo of the procedure* and *Ettore’s Greek key* (Procedures), *The three-ring clock* and *L-07’s embroidery* (Challenges). Their reference solution earns 3★, but any correct non-optimal solution still earns 1★ or 2★. In World 5, before *Final ring* (which stays the last sector and the story finale), there are four Brutal puzzles – *Ettore’s spiral*, *The big serpent*, *The three-ring clock* and *L-07’s embroidery* – preceded by *The double staircase* (Tough).

### Sector map

![LUMEN sector map with worlds, sectors and the selected sector card](docs/map-en.png)

The map (opened from the sector name in the top bar) lists all 33 sectors grouped by world, shows earned stars, difficulty and Brutal tags, and displays the diary line and summary of the selected sector. **Teacher mode** is toggled from the bottom of the map.

---

## Languages (Italian / English)

- **Flag selector** – two round, hand-drawn SVG flags (Italy and United Kingdom) in the top bar, next to the `A−`/`A+` text-size buttons. The active language has a glowing amber ring; tooltips and accessible labels read "Italiano" and "English" (or "Lumen current language: …" / "Switch to …" in the active language). The group stays tidy on narrow phones down to 360 px.
- **First visit** – Italian if the browser's preferred language is Italian; **English for every other browser language**. After that, the saved choice is used, exactly like the other settings.
- **Switching language** – updates `<html lang>`, the tab title and the meta description. Program, stars and progress are preserved; only the last run is cleared (trace, scene result, diagnosis/completion box, console) so no message from the old language stays on screen.
- **Everything visible is translated** – top bar, palette, block labels, condition capsules, generated Python and console, guide, quick guide (`?`), sector map, scene/HUD, completion card, engine error messages, hints, Python panel states, editor and toasts.
- **Blocks and Python in English**:

| Concept | Italian | English | Python (IT) | Python (EN) |
| --- | --- | --- | --- | --- |
| Move | Avanti | Forward | `avanti()` | `forward()` |
| Light beacon | Accendi | Light | `accendi()` | `light()` |
| Turn | Gira a destra / sinistra | Turn right / Turn left | `gira_a_destra()` / `gira_a_sinistra()` | `turn_right()` / `turn_left()` |
| Loop | Ripeti | Repeat | `for _ in range(n):` | `for _ in range(n):` |
| Branch | Se / Finché | If / While | `if …:` / `while …:` | `if …:` / `while …:` |
| Procedure | Procedura / Passo | Procedure / Call | `def passo():` / `passo()` | `def step():` / `step()` |
| Conditions | il faro c’è / davanti libero | beacon on / ahead clear | `su_faro()` / `davanti_libero()` | `on_beacon()` / `ahead_clear()` |
| Negations | il faro non c’è / davanti bloccato | beacon off / ahead blocked | `not su_faro()` / `not davanti_libero()` | `not on_beacon()` / `not ahead_clear()` |

  Internal ids (`avanti`, `su_faro`, `s01-primo-contatto`, …) never change, so programs and stars saved in either language keep working. The Python tokenizer and the parser used by tests accept the names of both languages.

- **Sector contents** – the canonical Italian data lives in `public/levels.json`; the English translation lives in a separate file, `public/levels.en.json` (names, objectives, summaries, diary lines, concepts and Python snippets, worlds, story title and epilogue). The English texts are applied **at display time**: a field is translated only while the current Italian text is still the official one. If a teacher edits a sector, the English view shows the edited text as written; unchanged fields of that sector still get their English translation. New or custom sectors are shown in the language they were written in.
- **Loading** – `levels.json` and `levels.en.json` are read at runtime; if the English file is unreachable or invalid, the app warns and falls back to the bundled English copy (or to Italian for sectors missing from a custom overlay).

The Italian README is [README.it.md](README.it.md). The two files are not mixed: each language has its own page and screenshots.

---

## The Python panel

- **Generated** from the blocks on every change: no editing, no reverse conversion, no `textarea` or `contenteditable`.
- Shows the file name (`mission_01.py` in English, `missione_01.py` in Italian), translation status (synced, running, paused, complete, error, incomplete, waiting) and line count.
- Hovering a line highlights the linked block and vice versa; clicking a line selects the block.
- While running, the active line shows a label (`running`, `check`, `call`, `definition`, `error`).
- The `Block ↔ Python` map summarises at any moment which block corresponds to which line.
- The execution console lists completed steps with step number, message and Python line; the bottom bar shows progress.
- The generated code is valid Python: 4-space indentation, `pass` in empty bodies, `for _ in range(n):`, `if`/`while` with `and`/`or`/`not`, `def step():` (English) or `def passo():` (Italian) and matching calls.
- The panel is hidden and shown with the eye icon in the top bar (or `P`). When hidden it becomes `inert` and is unreachable from the keyboard. The preference is saved.

---

## Interface and accessibility

- **Resizable panels** – handles between panels can be dragged with the mouse or adjusted from the keyboard (`←`/`→`, `Shift` for 32 px steps, `Home`/`End`, `Enter` to reset). Double-click restores the default width. The stage never shrinks below 430 px; widths are saved.
- **Adjustable text** – `A−`/`A+` buttons in the top bar or `−`/`+` (`=`) keys: five steps from 90% to 130%, saved.
- **Global shortcuts** – see the quick guide (`?` top right). Single-key shortcuts are ignored while typing in text fields or menus.
- **Keyboard** – every block is focusable: `Enter`/`Space` selects, `Del`/`Backspace` deletes (like dragging it to the bin), `Alt`+`↑`/`↓` moves it. Dialogs are modal with focus management and `Esc` to close.
- **Touch drag** – on touch screens dragging starts from the block body; scrolling uses empty areas.
- **Layout** – three columns on desktop; below 1080 px panels stack in a scrolling column and resizers disappear; the layout holds down to **360 px** wide.

### Keyboard shortcuts

| Keys | Action |
| --- | --- |
| `Ctrl`/`⌘` + `Enter` | Run, pause or resume |
| `P` | Show or hide the Python panel |
| `Esc` | Close the active dialog, the mission recap or cancel a drag |
| `+` or `=` / `−` or `_` | Increase / decrease text size |
| `Alt` + `↑` / `↓` | Move the selected block up / down |
| `Del` / `Backspace` | Delete the selected block (same as dragging it to the bin) |

![LUMEN on a phone: stacked layout with the flag buttons and the guided tour](docs/mobile-en.png)

---

## Story: Prof. Ettore Netto

The story appears in the map menu (top bar) and in each world's card: Prof. **Ettore Netto** is a computer science teacher at a vocational school, and the Dawn Mission leaves for Mars. Sector diary lines appear in the map when a sector is selected. Each world card is shown **only once**; the epilogue appears at the first victory in *Final ring*. The last line of the story is signed "G.". English title: *Dawn Mission — Prof. Netto’s Diary*.

---

## Levels: files and editor

Levels live in `public/levels.json` and are read at **runtime** (no rebuild): the validator checks structure, unique ids, tools, conditions, grid cells, start and reference solutions (3★). If the file is unreachable or invalid, the built-in copy is used and the error is reported — validation messages follow the active language. `public/levels.en.json` is the optional English overlay described above.

**Teacher mode** (from the map or the quick guide) opens the built-in **editor**:

- **Onboarding guide** – the "How to use the editor" box summarises in 4 numbered steps how to pick a sector, edit texts and data, use the grid, and test/save. Close it with "Got it" or the ✕, reopen it with the **Guide** button; "Don't show again" hides it permanently (`lumen-editor-guide-v1`).
- **Sector list** – on the left, every sector shows number, name and world; buttons **New sector**, **Duplicate**, **Up**, **Down**, **Delete** (with "Are you sure?" confirmation). New sectors are created in the active language.
- **Sector tab** – texts and data: name, world, chapter, summary, objective, diary line, concept, tools, conditions, `par`/`par2`, difficulty, challenge. The **Story** tab edits title, epilogue, worlds and their cards.
- **Grid** – three clear colour-coded modes: **Platform** (blue), **Beacons** (amber), **Start** (green); a sentence always explains what a click does. The grid grows by itself when you click a cell.
- **Preview** – the scene lives inside its own box and "Test solution" shows outcome, blocks, steps and stars.
- **File** – "Download copy" (a copy of `levels.json`), "Import file", "Save to file" (where the browser allows it), "Restore" (two confirmation clicks). Every edit is already saved in this browser as a **local draft** (`lumen-levels-draft-v1`, "saved here" badge), applied immediately to the game and restored on reload.
- **Closing** – **Close ✕** button always visible (first button on narrow screens), `Esc` key or click on the backdrop.

The English overlay only translates fields that still match the official Italian text, so whatever a teacher writes in the editor is shown exactly as written in both languages.

---

## Saves

Everything lives in `localStorage`, key `lumen-save-v1` (version 2):

- `levelIndex` – current sector;
- `programs` – program draft for each sector;
- `progress` – stars, block records and completion per sector;
- `settings` – panel widths, text size, speed, Python panel visibility and **language** (`it`/`en`);
- `teacherMode`, `seenWorlds`, `tutorialDone`, `tutorialCelebrated`.

v1 saves are migrated (`unlockAll` → `teacherMode`). Older saves without a language stay in Italian; corrupted or missing values fall back safely. The current run state, modals, selected block, toasts and the Undo snapshot are never saved. On load, data is normalised and **read defensively**: widths clamped, text scale and speed among allowed values, sector within the 33, programs rebuilt block by block (unknown kinds dropped, duplicate ids regenerated, repeats 1–10, invalid conditions replaced, children of non-container blocks ignored). An unreadable save never prevents startup; if the **editor draft** is invalid a notice appears with **"Start over"**, which clears the draft and local progress and reloads the original levels. Data never leaves the device.

---

## Run locally

Requirements: **Node.js 20 or newer** (tested on Node 22) and npm.

```bash
npm install        # only the first time
npm run dev        # development → http://127.0.0.1:5173
```

For the production build:

```bash
npm run build      # type-check (tsc) + static bundle in dist/
npm run preview    # preview the bundle → http://127.0.0.1:4173
```

`dist/` is fully static and uses relative paths (`base: './'`): it can be published on GitHub Pages, Netlify, a school server, or served by any web server.

Fonts (Space Grotesk and JetBrains Mono) are loaded from Google Fonts; without a network connection the interface falls back to system fonts.

---

## Tests

```bash
npm test
```

The suite (Vitest) covers:

- `blocks.test.ts` – block tree operations (moves, loops, guards);
- `python.test.ts` – Python generation, synthetic lines (`pass`), block→line map, tokenizer;
- `engine.test.ts` – simulation, conditions, errors, limits, stars, all 33 reference solutions;
- `hints.test.ts` – diagnosis reasons and hint selection;
- `scroll.test.ts` – scroll-into-view helpers;
- `levels.test.ts` – integrity of the 33 sectors, order within the 5 worlds, validator, fallback, serialization;
- `i18n.test.ts` – dictionary key parity and placeholder parity, browser language detection, block/condition/Python translations in both languages, English simulation and diagnosis, coverage of `levels.en.json` (all 33 ids, all worlds, story), localisation rules (teacher-edited fields and custom sectors), English overlay loading and fallback, localised validation errors;
- `store.test.ts` – editing, insertion at a precise slot (palette drag), deletion with Undo, starting every sector, settings, run/pause/step, record saving, tutorial, language switching (program, stars and progress kept; runtime cleared), persistence, migration and defensive reading of corrupted saves;
- `draft.test.ts` – local editor draft (saving, validation, export).

The existing Italian tests stay as they were where possible; English behaviour is covered by dedicated tests.

---

## Project structure

```text
src/
  main.tsx              entry point (React 19 + StrictMode); levels bootstrap
  App.tsx               layout, resizing, run timer, shortcuts, toasts
  styles.css            hand-written CSS (space theme, animations, responsive, flags)
  components/
    TopBar.tsx          sector, world, stars, Python toggle (eye), map, help, flags
    BlocksPanel.tsx     program, draggable palette, single bin (clear / drag to delete), objective and concept
    BlockDrag.tsx       unified dragging palette→program, block→program, block→bin, ghost, drop indicator
    ProgramEditor.tsx   block tree, condition capsule, drop indicator (no per-block buttons)
    Guide.tsx           interactive tour of sector 01 (spotlight, steps, celebration)
    Stage.tsx           viewport, HUD, world card, completion overlay, epilogue, transport
    Scene.tsx           animated SVG scene (isometric platform, beacons, probe, planet, stars)
    PythonPanel.tsx     Python code, tokenizer, block↔line map, console
    Resizer.tsx         accessible panel resizer handle
    LevelPicker.tsx     map of the 33 sectors in 5 worlds + selected sector detail
    LevelEditor.tsx     sector editor (Teacher mode)
    HelpModal.tsx       quick guide, blocks/sensors, shortcuts, teachers
    Icons.tsx           SVG icons
  game/
    types.ts            domain types (blocks, levels, programs, story)
    blocks.ts           immutable block-tree operations + block/condition labels in both languages
    python.ts           Python generation, synthetic lines, block→line map, tokenizer
    engine.ts           pure simulator: precomputed frame trace, conditions, stars, diagnosis
    hints.ts            hints and diagnosis reasons
    i18n.ts             in-house i18n: it/en dictionaries, t(), browser language detection
    scroll.ts           scroll-into-view helpers for the editor and scene
    levels.ts           runtime loader/validator, live registry, fallback, English overlay, localisation
    draft.ts            local editor draft (save, import/export)
    store.ts            Zustand state + persistence + game rules + language actions
    *.test.ts           Vitest tests
  ../public/
    levels.json         canonical Italian levels, worlds and story
    levels.en.json      English overlay (names, texts, concepts, story)
  ../docs/              screenshots used by the READMEs
```

### Execution engine

- `simulate(level, program, lang)` is a pure function: it executes the program once and returns a **precomputed trace** of frames (`start`, actions `move`/`turn`/`light`, condition `check`s, `def`, `call`, then `success`/`incomplete`/`error`, with `probe`, `lit`, `blockId`, `line`, `step`, `message`, `tone`). `message` is generated in the requested language.
- Playback, pause, single step, block/line highlighting and the console read **only** the frames: the engine is never re-run during the animation.
- `step` counts only actions; conditions and structure events do not consume steps. Pause and single-step work on any frame.
- Safety limits: 400 actions, 4000 operations, maximum recursion depth 40. A `forward()` into a missing cell is a fatal error; `light()` with no beacon or on a beacon already lit consumes a step and produces a warning without stopping the program.
- Conditions: `su_faro()` / `on_beacon()` is true only when the probe stands on an **unlit** beacon; `davanti_libero()` / `ahead_clear()` is true when the cell ahead exists. Negations are `not_su_faro`/`not on_beacon()` and `not_davanti_libero`/`not ahead_clear()`.
- `def passo():` / `def step():` registers the procedure when encountered: calling it before the definition is an error, as in Python. Only one procedure per sector is allowed.
- `starsFor(level, program)` computes 3★/2★/1★ from the block count; the store applies it only to successful missions.
- `diagnoseRun(level, program, sim, lang)` explains failures and incomplete programs in the active language and suggests a hint; changing language clears the stored diagnosis.

### Store (Zustand 5)

A single store holds persisted state (sector, programs, progress, settings, teacher mode, tutorial, language) and transient state (frames, index, playback, selection, hover, modals, toasts, Undo snapshot). Every program change resets the current trace; `insertBlockAt(kind, parentId, index)` inserts a new block in an exact slot, `deleteBlock` saves a snapshot and `undoDelete` restores it (invalidated by any other edit or by changing sector). `setLanguage(lang)` persists the new language, clears the runtime and updates `<html lang>`, title and meta description. The main actions are covered by tests.

### Internationalisation

`src/game/i18n.ts` is a small in-house layer with no external libraries: paired `it`/`en` dictionaries (the English object is typed `Record<DictKey, string>`, so a missing key fails the TypeScript build), a `t(lang, key, params)` function with `{name}` placeholders, and `detectLanguage()` which inspects the browser's preferred languages (Italian only for `it*`, English for everything else). The store's `useI18n()` hook returns the current language and a stable translator. Levels use the separate `levels.en.json` overlay, applied at display time by `localizeLevel`, `localizeWorld` and `localizeStory`.

### Tech stack

React 19, TypeScript 5.8 (strict, `noUnusedLocals`), Vite 7, Zustand 5, Vitest 3. No drag-and-drop or animation library: drag & drop uses Pointer Events and DOM slot calculations, graphics are SVG and CSS.

---

## Static deployment

```bash
npm run build
# publish the contents of dist/ to your static host
```

No environment variables, redirects or server functions: `dist/index.html` and the assets in `dist/assets/` are enough (plus `dist/levels.json`, `dist/levels.en.json` and the favicon). The repository includes a GitHub Actions workflow (`.github/workflows/deploy.yml`) that runs tests, builds and publishes to GitHub Pages on every push to `main`.

---

## Credits and licence

- **LUMEN** was designed and written by **g-petti**.
- Fonts: **Space Grotesk** and **JetBrains Mono** from [Google Fonts](https://fonts.google.com/), used under the SIL Open Font License; without a network connection system fonts are used.
- No external UI, drag-and-drop, animation or i18n libraries: React, Zustand and Vite are the only runtime/build dependencies.

The code and contents of this repository are released under the **GNU Affero General Public License v3.0 (AGPL-3.0)** — see [LICENSE](LICENSE) and [NOTICE](NOTICE).

In short:

- anyone, **companies included**, may use, copy, modify, host and even sell LUMEN;
- **attribution is required**: every copy and modified version must keep the copyright notice, the credit "LUMEN by g-petti" and a link to the original repository;
- if a modified version is **distributed or made available over a network**, its complete source code must be published under the same AGPL-3.0 license: modified versions cannot become proprietary;
- modifications kept **private and never shared** do not have to be published.
