# Score Annotator

A browser app for marking up music scores. Projects hold PDFs (scores, reductions, essays) and notation figures. Mark-up includes highlights, boxes, shapes, pen, form marks at levels you name (they build the contents, timeline and form chart), Roman numerals and chord symbols (with key labels and pivot chords), cadences, key areas at any level of the form (keys, modes or scales), text, and notes that link to essays or other projects. The Legend lists every mark with its name and look; marks can have lighter and darker shades and sit in groups that can be shown or hidden. Recordings can be lined up with a score automatically (on a computer the app reads the notes from the page first, once for each score), or by tapping a key on each downbeat, and the score then follows the audio. Any measure can be moved by hand. The Notebook holds linked pages, shared by all projects, with passages from the scores and essays on them. Boards in the Notebook hold loose notes, arrows and groups that can be filed under pages later. A page can list every place in the scores that has its name, or of a chosen mark.

Measures and staves are found on the page and can be corrected by hand. The players of a piece are kept in one list: a staff can hold several players, and a player can have more than one instrument (flute 2 and piccolo). Time signatures are listed with the measures they start at. After the measures, printed time signatures and instrument names are read automatically and marked to check; correcting one time signature also corrects the ones that look the same.

It installs as an app (PWA) and works offline. Projects, PDFs, recordings, marks and the notebook are stored in the browser on each device, not on a server.

## Run locally

Any static file server works:

```
python3 -m http.server 8000
```

Then open http://localhost:8000.

## Deploy

The site is plain static files with no build step.

- **Netlify:** connect this repository (it works with private repos). There's no build command, and the publish directory is the repository root (set in `netlify.toml`).
- **GitHub Pages:** Settings > Pages > Deploy from a branch > `main` / root. On a free GitHub plan this needs a public repository.

After a new deploy, an installed copy picks up the change the next time it opens online. The cache version lives at the top of `sw.js`.

## Section lengths

Lengths and percentages come from the measure map, or from a recording that has been synced ("Time"). "% of piece" means the movement when movements are marked. The Length button in the Notebook puts a live value on a page or a board.

## Files

| File | Purpose |
| --- | --- |
| `index.html` | The app |
| `notation.js` | Notation editor |
| `finder.js` | Measure finder |
| `reader.js` | Reads printed time signatures, and turns printed labels into instrument names |
| `follow.js` | Lines a recording up with the notes of a score |
| `notes.js` | Reads the notes of a staff. Based on homr, AGPL-3.0 with the homr app permission |
| `notes/` | The note reader's large files (66 MB), fetched the first time someone reads a score and kept offline. See `notes/LICENSE.txt` |
| `ocr/` | Tesseract.js 7 and its data for reading printed letters (Apache 2.0, see `ocr/LICENSE.txt`) |
| `vexflow.js` | VexFlow 4.2.5, notation rendering |
| `pdf.min.js`, `pdf.worker.min.js` | pdf.js 3.11.174, PDF rendering |
| `pdf-lib.min.js` | pdf-lib 1.17.1, PDF export with markups |
| `piano.js` | Piano samples for playback |
| `sw.js` | Offline cache (service worker) |
| `manifest.webmanifest`, `icon-*.png` | Install metadata |

## Third-party credits

- pdf.js, Mozilla, Apache License 2.0
- VexFlow, MIT License
- pdf-lib, Andrew Dillon, MIT License
- Piano samples: FluidR3 GM soundfont (Frank Wen), CC BY 3.0, via gleitz/midi-js-soundfonts
- Fonts load from Google Fonts: IBM Plex Sans, Source Serif 4, Noto Music (SIL Open Font License)
- Uses homr (https://github.com/liebharc/homr), licensed under AGPL-3.0 with the homr app permission: `notes.js`
- homr model weights by the homr contributors, https://github.com/liebharc/homr, licensed under CC BY-SA 4.0 (packed and cut into pieces)
- ONNX Runtime Web, Microsoft, MIT License

## Taking the note reader out

Delete `notes.js` and `notes/`, take `'notes.js',` out of `sw.js`, and make `ntCan` in `index.html` return `false`. Line up then asks for a notes file, as before. Projects keep the notes that were read.
