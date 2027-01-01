# BandMate

## Download

**macOS**
- [BandMate for Mac (Apple Silicon)](https://github.com/ashley8127/bandmate/releases/download/v0.1.0/BandMate-0.1.0-arm64-mac.zip)
- [BandMate for Mac (Intel)](https://github.com/ashley8127/bandmate/releases/download/v0.1.0/BandMate-0.1.0-mac.zip)

**Windows**
- [BandMate for Windows (.exe)](https://github.com/ashley8127/bandmate/releases/download/v0.1.0/BandMate-0.1.0-win-x64.exe)
- [BandMate for Windows (.zip)](https://github.com/ashley8127/bandmate/releases/download/v0.1.0/BandMate-0.1.0-win.zip)

All versions: [GitHub Releases](https://github.com/ashley8127/bandmate/releases). The app updates itself in-app from Releases and keeps your study data.

IELTS computer-test practice: import tests, Reading/Listening exam simulation with blind marking, Writing AI grading (4 criteria, version 2 comparison), Speaking recording practice (Part 1/2/3), error notebook with 1/3/7-day review, vocabulary export to CozyInk/Anki/Quizlet, and in-app updates from GitHub Releases (ashley8127/bandmate) that keep your study data.

IELTS computer-test practice desktop app (Mac/Windows). Version 0.1:
Reading + Listening exam simulation, blind marking with retry of wrong
answers, error notebook with 1/3/7-day spaced review, vocabulary
notebook with export to CozyInk / Quizlet / Anki.

No IELTS/IDP/British Council branding or material is used; the built-in
sample tests are original and shortened (see below).

## Run

```sh
npm install
npm start            # Electron app
```

## Demo in a browser (no Electron)

```sh
node tools/make-demo.js          # http://localhost:5179/
```

- `/` serves `src/index.html`; `/__demo` lists every screen in `src/`
  plus the data endpoints, so each screen can be opened directly.
- `/api/samples.json` — built-in sample tests (answers + evidence).
- `/api/state.json` — fresh store state seeded with the samples.

Persistence (`window.bandmate.load/save`, provided by the Electron
preload) is unavailable in the browser demo.

## Build

```sh
npm run dist:mac     # zip for arm64 + x64, icon assets/icon.png
npm run dist:win     # zip for x64
npm test             # node --test test/*.test.js
```

Regenerate the icon (512×512, teal/cream, drawn with PIL):

```sh
python3 tools/make-icon.py
```

## Layout

| File | What |
| --- | --- |
| `main.js`, `preload.js` | Electron shell; `store:load/save` (userData `bandmate-data.json`), `file:saveText` |
| `src/index.html` (+ UI files) | Renderer / exam screens |
| `src/store.js` | Local data model (below) — pure functions, `window.BandMateStore` + `module.exports` |
| `src/sample-tests.js` | Built-in sample tests — `window.BandMateSamples` + `module.exports` |
| `assets/icon.png` | App icon |
| `tools/make-demo.js` | Static demo server for `src/` |
| `tools/make-icon.py` | Icon generator |

## Data model (`src/store.js`)

State is versioned JSON (`version: 1`): `tests`, `attempts`,
`errorNotebook`, `vocabulary`, `settings`. `migrate()` upgrades
unversioned/partial data and refuses newer versions;
`serialize`/`deserialize` wrap it for `window.bandmate.save/load`.

- **Tests** — `{ id, skill, title, passages|sections, groups, questions }`;
  each question has `answer`, optional `acceptedAnswers`, and
  `evidence { quote, explanation, explanationVi }`. Use
  `publicTest(test)` for the exam screen: it strips answers/evidence so
  blind marking cannot leak keys.
- **Attempts** — per-question `answer`, `correct`, `seconds`,
  `confidence` (`sure`/`guess`), `review` flag and
  `changedFromCorrect`; `attemptSummary()` splits sure vs guessed score.
- **Error notebook** — wrong answers enter at stage 0, due in 1 day;
  a correct review advances to 3 days, then 7 days, then `mastered`.
  Wrong again resets to 1 day. `dueErrors(state)` lists what is due.
- **Vocabulary** — `{ lemma, word, ipa, pos, vi, en, context,
  sourceTestId, sourceTitle, savedAt }`, deduped by lemma, newest first.
- **Settings** — font size, theme (`light`/`cream`/`dark`), listening
  volume, target band, exam date.

### Vocabulary export

`exportVocab(entries, 'cozyink' | 'quizlet' | 'anki')` returns
`{ text, count, skipped, sanitized, destination }`, byte-compatible
with Daily Knowledge (`tu-kien-thuc-moi-ngay/src/vocab.js`) so the
same file imports from any of the three apps:

- **CozyInk** — block cards separated by one blank line:
  word / IPA / Vietnamese meaning / context (IPA or context line
  dropped when absent; neither → one-line `word : meaning`). Cap 100
  cards (`canExport` enforces it).
- **Quizlet** — `term<TAB>definition` per line, paste-ready, no header.
- **Anki** — `#separator:Tab`, `#html:false`,
  `#columns:Front<TAB>Back<TAB>Tags`, `#tags column:3`, then
  `front<TAB>back<TAB>tags` rows with a trailing newline.

Entries without a Vietnamese meaning are skipped and counted.
`exportFileName(date, destination)` → `bandmate-vocab-<dest>-YYYYMMDD.txt`.

## Sample tests (`src/sample-tests.js`)

Original material written for BandMate — no Cambridge text. Both are
**shortened samples**, labelled as such in their titles:

- **Reading** “Keeping a City Cool” — 1 passage (6 paragraphs),
  14 questions: True/False/Not Given, multiple choice, sentence
  completion. A full paper is 3 passages / 40 questions.
- **Listening** — 4 sections × 5 questions = 20, each with a full
  transcript (speaker turns) and a flat `ttsScript` the app reads
  aloud with `speechSynthesis` until real audio is imported.

Every question carries its answer, accepted variants where relevant,
and an evidence quote copied verbatim from the passage/transcript
with an English and Vietnamese explanation, for the review screen.
