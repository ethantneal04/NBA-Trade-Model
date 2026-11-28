# CourtLab — NBA Trade Model & Multi-LLM Benchmark Arena

A static React + TypeScript + Vite web application combining an NBA Trade Simulator & Non-LLM Model Workbench with a Multi-LLM Benchmark & Critique Arena and an 18-minute Workshop & Professor Demo Suite.

## Running Online via a URL

1. **Instant Preview URL (AI Studio)**: Use the Share / Deploy button in AI Studio to open the live hosted link (`Shared App URL`).
2. **Free Public Website Hosting (GitHub Pages / Vercel / Netlify)**:
   - Run `npm install && npm run build` to generate the self-contained `dist/` folder (already configured with relative asset paths via `base: './'` in `vite.config.ts`).
   - **Netlify Drop (No CLI required)**: Drag and drop the `dist/` folder onto [app.netlify.com/drop](https://app.netlify.com/drop) to get an instant `https://...netlify.app` link.
   - **GitHub Pages**: Push this folder to a GitHub repository and enable **Settings → Pages → Deploy from a branch** (or GitHub Actions) serving `dist/`.
   - **Vercel**: Import the repository on Vercel with build command `npm run build` and output directory `dist`.

## Running Locally

```bash
npm install
npm run dev
```

Then open `http://localhost:3000`.

## Plugging In Your Data & Models

- **In-App Upload**: Click **Import Data** in the top navigation bar to upload `.csv` files from your R pipeline (`nba_player_games_2010_2026.csv`, `nba_team_games_2010_2026.csv`, `nba_player_stints_2010_2026.csv`, `nba_player_team_seasons_2010_2026.csv`) or `.json` files for Team Metrics, Non-LLM Outputs, and LLM Runs.
- **In-Code Placeholders**: Edit `src/placeholders/dataPlaceholders.ts` directly to bind typed hooks (`runNonLlmTradeModelHook`, `queryPreExistingLlmHook`, `getTeamMetricsHook`) before building.
