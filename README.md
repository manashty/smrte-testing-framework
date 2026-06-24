# smrtE Managed Recurring Testing Engine

Web MVP for assigning, completing, and reporting recurring smrtE testing missions.

## Local Development

```bash
npm install
npm run dev -- --port 5173
```

Open `http://127.0.0.1:5173`.

## Local Verification

```bash
npm test
npm run build
```

The production build is emitted to `dist/`.

## Azure Static Web Apps Deployment

Recommended Azure settings:

- App location: `/`
- API location: leave blank
- Output location: `dist`
- Build command: `npm run build:azure`
- Node version: `22`

Deployment flow:

1. Create an Azure Static Web App.
2. Connect this repository.
3. Use the settings above.
4. Azure builds the Vite app and deploys the generated `dist/` folder.

The included `public/staticwebapp.config.json` is copied into `dist/` during the Vite build and provides SPA fallback routing plus security headers. Markdown definitions under `testing-engine/` are bundled into the frontend at build time.

## Product Structure

- `testing-engine/products`: product Markdown definitions.
- `testing-engine/features`: feature requirements and prompt templates.
- `testing-engine/releases`: release focus and assignment rules.
- `src/data/markdown.ts`: Markdown import and parser.
- `src/data/engine.ts`: assignment, scoring, readiness, filtering, CSV export.
- `src/App.tsx`: Tester Portal, Admin Portal, and Release Dashboard.
