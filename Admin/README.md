# Silent Screen Admin

The web app uses React, JavaScript and Vite. It runs independently of Metro and the Android app. Keep the three project folders together so that Vite can read the shared game catalogues and fonts.

## Start locally

Use Node.js 22.12 or later and npm. On a fresh checkout, run these commands from the repository root.

```powershell
cd Admin
npm ci
npm run dev
```

If dependencies are already installed, start with `npm run dev` inside `Admin`. Open the local address Vite prints, usually `http://127.0.0.1:5173`. Neither a running API nor a database connection is needed for the preview.

## Word library

Search in English, Urdu or Roman Urdu. For example, try `apple`, `سیب` or `seb`. Filter by category and level, then select a word to review its minimum age, accepted variants and bilingual clues. For colours, the level indicates when the colour first appears.

[Vite configuration](vite.config.js) reads the [picture catalogue](../backend/src/shared/namingCatalog.js) and [colour catalogue](../backend/src/shared/colourCatalog.js) at startup or build time. Restart the development server after a catalogue change. Font files and their licences come from the mobile app's assets.

## Scope

This is a local, read-only preview of bundled educational content. It does not authenticate admins, display family records or publish changes. Server-side admin permissions are the next step before adding editing, publishing and model management. Keep server credentials out of this app.
