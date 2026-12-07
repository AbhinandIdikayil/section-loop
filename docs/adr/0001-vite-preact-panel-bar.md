# 0001: Vite + TypeScript + Preact, Panel inserted as a bar

Date: 2026-12-07
Status: Accepted

## Context

SectionLoop is a Manifest V3 Chrome extension injecting UI into YouTube watch pages. Options considered for the stack were vanilla JS with no build step (maximally robust to YouTube DOM changes) versus a Vite + TypeScript + Preact build (typed components, fast iteration). For UI placement, options were a floating overlay on the video, a compact button in the player control bar, or a bar inserted into the page between the channel row and the video details (description) area.

## Decision

Build with Vite + TypeScript + Preact, bundled to a single IIFE content script loaded unpacked from `dist/` during development. The Panel is a bar inserted into the watch page between the channel row and the description area — not an overlay, not in the player chrome.

## Consequences

- Type safety and component structure from day one; YouTube DOM coupling is isolated to a small `youtube-dom` module.
- The content script must be self-contained (IIFE); CSS is injected at runtime.
- The Panel pushes page content down rather than overlaying it; if YouTube reshuffles its watch metadata layout, the insertion point must be revisited.
- A build step is required for every change (acceptable: `npm run build` / watch mode).
