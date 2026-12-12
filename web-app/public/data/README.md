# Hosted Static Data Folder (`public/data/`)

Files placed in this folder are served directly with the website so **every visitor sees your data automatically without needing browser `localStorage`**.

## Two Ways to Populate Hosted Data

1. **Full Snapshot (Easiest)**:
   - Fill out trades, cases, or workshop notes in the live app, click **Export Snapshot JSON** in **Data & Hooks**, and save the downloaded file here as `public/data/courtlab_workspace.json`.
   - Commit and push to GitHub—the website will load that snapshot automatically for every visitor.

2. **Modular Files**:
   - `team_metrics.json`: Array of `TeamMetricsProfile` objects (`[{ "teamId": "BOS", ... }]`).
   - `trades_and_non_llm.json`: `{ "trades": [...], "nonLlmOutputs": { ... } }`.
   - `llm_trade_rankings.json`: `{ "rankings": { ... } }` generated offline by `scripts/run_llm_trade_rankings.mjs` or `scripts/run_hf_trade_rankings.py`.
   - `llm_benchmark.json`: `{ "llmModels": [...], "priorCases": [...], "questions": [...], "modelRuns": [...], "critiques": [...], "testSplitRows": [...] }`.
   - `workshop_demo.json`: Workshop & demo metadata (`datasetStats`, `teamMembers`, `processingComponents`, `algorithmLogs`, `attributions`, `literatureNovelty`).
   - **CSV Files**: Place CSV files in `public/data/` and set their filename in `manifest.json` (e.g., `"team_games": "nba_team_games.csv"`).

## Offline LLM Generation (Read-Only Frontend)
- **Local / Google Colab T4 (Free, no hosted HF credit cost)**:
  `python scripts/run_hf_trade_rankings.py --backend local --load-in-4bit --target all --team ALL --limit 15 --bundle-zip`
- **Tiny-Chunk Hosted Hugging Face API (Safe Free-Limit Guardrail)**:
  `node scripts/run_llm_trade_rankings.mjs --provider=hf --target=rankings --team=BOS --limit=5 --batch-size=5 --max-calls=6 --max-spend=0.05`
  Add `--dry-run` first to inspect planned calls and remaining local monthly budget tracked in `.hf_usage_ledger.json`.
- **Node Offline Script (Full Gemini run if using a paid/high-quota key)**:
  `npm run llm:offline`
