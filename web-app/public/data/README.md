# Hosted Static Data Folder (`public/data/`)

Files placed in this folder are served directly with the website so **every visitor sees your data automatically without needing browser `localStorage`**.

## Two Ways to Populate Hosted Data

1. **Full Snapshot (Easiest)**:
   - Fill out trades, cases, or workshop notes in the live app, click **Export Snapshot JSON** in **Data & Hooks**, and save the downloaded file here as `public/data/courtlab_workspace.json`.
   - Commit and push to GitHub—the website will load that snapshot automatically for every visitor.

2. **Modular Files**:
   - `team_metrics.json`: Array of `TeamMetricsProfile` objects (`[{ "teamId": "BOS", ... }]`).
   - `trades_and_non_llm.json`: `{ "trades": [...], "nonLlmOutputs": { ... } }`.
   - `llm_benchmark.json`: `{ "llmModels": [...], "priorCases": [...], "questions": [...], "modelRuns": [...], "critiques": [...], "testSplitRows": [...] }`.
   - `workshop_demo.json`: Workshop & demo metadata (`datasetStats`, `teamMembers`, `processingComponents`, `algorithmLogs`, `attributions`, `literatureNovelty`).
   - **CSV Files**: Place CSV files in `public/data/` and set their filename in `manifest.json` (e.g., `"team_games": "nba_team_games.csv"`).
