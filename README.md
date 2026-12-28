# SectionLoop — A–B Loop for YouTube

https://github.com/user-attachments/assets/05b188ae-16bd-435e-96ab-99ca9806e02f

Prefer YouTube? [Watch the demo on YouTube](https://youtu.be/hSJSCBPgfiY).

Loop a specific part of any YouTube video. Set A and B on the progress bar, toggle the loop, control playback speed, and hide suggestions and comments for a clean watch page.

## Download & Install

[![Download SectionLoop](https://img.shields.io/badge/Download-SectionLoop-blue?style=for-the-badge)](https://github.com/AbhinandIdikayil/section-loop/releases/download/v0.1.0/sectionloop-v0.1.0.zip)

1. Download and extract the ZIP file.
2. Open `chrome://extensions` in Chrome and enable **Developer mode**.
3. Click **Load unpacked** and select the extracted folder containing `manifest.json`.

Open or refresh a YouTube video and click the loop button next to the dislike button to get started.

**Note:** This is a manual installation for desktop Chrome. Keep the extracted folder on your computer.

[View all releases](https://github.com/AbhinandIdikayil/section-loop/releases)

## Features

- **A–B loop**: set the region from the current playback position or drag the handles on the panel's progress strip; one region per video, remembered across visits (loop restores with markers, loop stays off). By default the region spans the whole video until you set A/B.
- **Loop toggle**: one click to loop the region forever; turn it off for stock YouTube playback.
- **Playback rate**: 0.5× 0.75× 1× 1.25× 1.5× 2× 3× — global and remembered across sessions.
- **Hide suggestions / hide comments**: independent toggles, session-only (not persisted), watch pages only. When hiding suggestions with no playlist present, the whole right rail is hidden so the layout re-centers.
- Handles YouTube's SPA navigation automatically.

## Develop

```sh
npm install
npm run build        # type-checks and builds into dist/
npm run dev          # watch mode
```

Load the extension:

1. Open `chrome://extensions`
2. Enable **Developer mode** (top right)
3. **Load unpacked** → select the `dist/` folder
4. Open any YouTube page and navigate to a watch page — a loop button appears in the action row (next to the dislike button, before Share). Click it to show/hide the SectionLoop panel between the channel row and the description. Works across SPA navigation (no reload needed).

Regenerate icons after changing the script: `node scripts/generate-icons.mjs`.

## Project layout

```
public/manifest.json   MV3 manifest (copied to dist/ on build)
public/icons/          generated PNG icons
src/content.tsx        entry: mounting, SPA navigation, loop engine, storage wiring
src/panel.tsx          Preact UI (bar, handles, buttons)
src/panel.css          panel styles (injected at runtime)
src/storage.ts         chrome.storage.sync helpers (settings + per-video region)
src/youtube-dom.ts     watch-page DOM access (anchor, video, hide rules)
GLOSSARY.md            domain language
docs/adr/              architecture decision records
```

## Not in v1

Keyboard shortcuts, per-section speed/repeat counts, YouTube Music, multiple named loops per video. See `docs/adr/` and `GLOSSARY.md` for scope decisions.
