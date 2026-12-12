# CourtLab — NBA Trade Model & Multi-LLM Benchmark Arena

A static React + TypeScript + Vite web application combining an NBA Trade Simulator & Non-LLM Model Workbench with a Multi-LLM Benchmark & Critique Arena and an 18-minute Workshop & Professor Demo Suite.

## Permanent Website Hosting (Zero `localStorage` Required)

This app loads data files directly from `public/data/` at startup (`./data/...`) so any visitor opening your permanent URL sees your team's datasets, charts, trades, LLM runs, and workshop notes automatically—without relying on browser `localStorage`.

### Recommended Free Permanent Host: GitHub Pages, Vercel, or Netlify

1. **GitHub Pages (via `.github/workflows/deploy.yml`)**:
   - Push this folder (including `public/data/` and `.github/workflows/deploy.yml`) to a GitHub branch (e.g., `main`, or update `branches:` in `deploy.yml` to your branch name).
   - On GitHub, open **Settings → Pages** and set **Source** to **GitHub Actions**.
   - GitHub automatically builds and publishes a permanent `https://<username>.github.io/<repo>/` URL.
2. **Vercel / Netlify**:
   - Connect your GitHub repository (build command `npm run build`, output directory `dist`) for an instant permanent `https://...vercel.app` or `https://...netlify.app` link.

### Adding Your Data Without `localStorage`

- Put your real JSON or CSV files inside `public/data/` (see `public/data/README.md`) and commit them to GitHub, **or**
- Fill out your workspace in the app, click **Export Snapshot JSON** in **Data & Hooks**, save it as `public/data/courtlab_workspace.json`, and push to GitHub.

## Running Locally

```bash
npm install
npm run dev
```

Then open `http://localhost:3000`.
