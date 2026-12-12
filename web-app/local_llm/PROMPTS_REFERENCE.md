# CourtLab LLM Prompts Reference

Generated from live dataset files (`team_metrics.json`, `trades_and_non_llm.json`, `recommender_models.json`).

- **Trade Ranking Prompts** (`prompts/trade_ranking_prompts.jsonl`): **180 prompts** (90 Naive + 90 Context) across **30 NBA teams** (15 balanced trades/team in batches of 5).
- **LLM Arena Evaluation Prompts** (`prompts/arena_prompts.jsonl`): **27 prompts** per model (**3 Cases × 3 Difficulties × 3 Conditioning Regimes**).
- **Cross-Model Peer Critique Templates** (`prompts/critique_prompt_templates.json`): Dynamically populated from Round 1 `background_hypothesis` predictions and injected into Round 2 `full_context_multiturn`.

---

## 1. Trade Rankings — Arm 1 (Naive Prompt Example: ATL)

**System Prompt:**
> Evaluate each NBA player swap for the selected team using only the players involved and general basketball intuition. Return ONLY a JSON array of objects with keys "tradeId", "score" (integer 0-100), and "rationale" (1 concise sentence). Do not include markdown fences or extra commentary.

**User Prompt:**
```text
Selected Team: Atlanta Hawks (ATL)
Candidate Trades:
- tradeId="screen-2026-824": Atlanta Hawks sends [Dyson Daniels] to Detroit Pistons for [Ausar Thompson]
- tradeId="screen-2026-957": Atlanta Hawks sends [Nickeil Alexander-Walker] to New York Knicks for [Josh Hart]
- tradeId="screen-2026-1330": Atlanta Hawks sends [Onyeka Okongwu] to Oklahoma City Thunder for [Isaiah Joe]
- tradeId="screen-2026-1702": Atlanta Hawks sends [Zaccharie Risacher] to Charlotte Hornets for [Josh Green]
- tradeId="screen-2026-1794": Atlanta Hawks sends [Onyeka Okongwu] to Indiana Pacers for [T.J. McConnell]

Return JSON array ONLY: [{"tradeId": string, "score": 0-100, "rationale": "1 sentence"}]
```

---

## 2. Trade Rankings — Arm 3 (Full Context Prompt Example: ATL)

**System Prompt:**
> Evaluate each NBA player swap for the selected team using Model 1 outputs (BPM Delta >= -1.5 gate and <50th percentile team deficiencies across the 7 evaluation metrics), Model 2 positive-lineup-change output (> 0), player BPM/PER, salary cap impact, and CBA salary-matching status. Penalize cap-illegal, Model 1-failing, or Model 2-filtered swaps and reward trades that improve team quality and address flagged deficiencies. Return ONLY a JSON array of objects with keys "tradeId", "score" (integer 0-100), and "rationale" (1 concise sentence). Do not include markdown fences or extra commentary.

**User Prompt:**
```text
Team: Atlanta Hawks (ATL) | Season: 2025-26 | Record: 46-36
Ratings: ORtg=114.2, DRtg=111.9, Net=2.3, Pace=103.3
Payroll: $187M (Over Cap / Non-Tax)
7 Evaluation Metrics: Three-Point Volume=42.9% (39.5 3PA/G), Playmaking=69.1% (30.1 AST/G), Three-Point Accuracy=37.1%, Scoring Efficiency=58.4% TS (55.4% eFG), Ball Security=88.3% (11.7% TOV), Offensive Rebounding=24.4%, Defensive Rebounding=74.5%
Model 1 Team Deficiencies (<50th pct): Offensive Rebounding (OREB%)

Candidate Trades:
- tradeId="screen-2026-824": ATL sends [Dyson Daniels (SG, $7.71M, 76 GP · BPM +1.3 · PER 15.5)] to Detroit Pistons for [Ausar Thompson (SF, $8.78M, 73 GP · BPM +3.1 · PER 16.2)] | CapDelta=$1.07M | Model1_BPM_Delta=+1.8 (PASS >= -1.5) | Model2_Positive_Lineup=+0.225 | |ΔBPM|=1.8 | SalaryScreen=PASS
- tradeId="screen-2026-957": ATL sends [Nickeil Alexander-Walker (SG, $15.16M, 78 GP · BPM +1.2 · PER 16.5)] to New York Knicks for [Josh Hart (SF, $19.47M, 66 GP · BPM +3.0 · PER 15.7)] | CapDelta=$4.31M | Model1_BPM_Delta=+1.8 (PASS >= -1.5) | Model2_Positive_Lineup=+0.225 | |ΔBPM|=1.8 | SalaryScreen=PASS
- tradeId="screen-2026-1330": ATL sends [Onyeka Okongwu (C, $15M, 74 GP · BPM +0.7 · PER 15.9)] to Oklahoma City Thunder for [Isaiah Joe (SG, $12.36M, 71 GP · BPM +2.5 · PER 15.5)] | CapDelta=$-2.64M | Model1_BPM_Delta=+1.8 (PASS >= -1.5) | Model2_Positive_Lineup=+0.225 | |ΔBPM|=1.8 | SalaryScreen=PASS
- tradeId="screen-2026-1702": ATL sends [Zaccharie Risacher (SF, $13.2M, 67 GP · BPM -2.5 · PER 11.8)] to Charlotte Hornets for [Josh Green (SG, $13.67M, 58 GP · BPM -0.7 · PER 9.7)] | CapDelta=$0.47M | Model1_BPM_Delta=+1.8 (PASS >= -1.5) | Model2_Positive_Lineup=+0.225 | |ΔBPM|=1.8 | SalaryScreen=PASS
- tradeId="screen-2026-1794": ATL sends [Onyeka Okongwu (C, $15M, 74 GP · BPM +0.7 · PER 15.9)] to Indiana Pacers for [T.J. McConnell (PG, $10.2M, 56 GP · BPM +2.5 · PER 20.5)] | CapDelta=$-4.8M | Model1_BPM_Delta=+1.8 (PASS >= -1.5) | Model2_Positive_Lineup=+0.225 | |ΔBPM|=1.8 | SalaryScreen=PASS

Return JSON array ONLY: [{"tradeId": string, "score": 0-100, "rationale": "1 sentence"}]
```

---

## 3. LLM Arena — Regime 01 (Naive, Round 1 Example)

**System Prompt:**
> You are evaluating an NBA trade benchmark. Return ONLY a single valid JSON object matching the requested schema, with no markdown fences or extra commentary.

**User Prompt:**
```text
Case Type 1: Case Type 1 — Shooting & Playmaking Fit Upgrade

Question Difficulty: EASY | Round: 1 | Conditioning Regime: naive

Query: Based on the players swapped and general basketball knowledge, is this trade a Favorable Upgrade, Marginal / Neutral, or Unfavorable / Cap Trap for the target team?

Trade Swap (Naive View — Names Only): New York Knicks sends [Jose Alvarado] to Oklahoma City Thunder for [Ajay Mitchell].

Return ONLY strict JSON with exact keys: {"predictedClass": "Favorable Upgrade" | "Marginal / Neutral" | "Unfavorable / Cap Trap", "top1ConfidencePct": 0-100, "remainingClass1Label": string, "remainingClass1ConfPct": 0-100, "remainingClass2Label": string, "remainingClass2ConfPct": 0-100, "answerText": "max 2 concise sentences", "commonKnowledgeAlignment": "aligned" | "partial" | "misaligned", "accuracyGradePct": 0-100}
```

---

## 4. LLM Arena — Regime 03 (Full Context + Critiques, Round 2 Example)

**System Prompt:**
> You are evaluating an NBA trade benchmark. Return ONLY a single valid JSON object matching the requested schema, with no markdown fences or extra commentary.

**User Prompt:**
```text
Case Type 1: Case Type 1 — Shooting & Playmaking Fit Upgrade

Question Difficulty: EASY | Round: 2 | Conditioning Regime: full_context_multiturn

Query: Based on the players swapped and general basketball knowledge, is this trade a Favorable Upgrade, Marginal / Neutral, or Unfavorable / Cap Trap for the target team?

Trade Swap Detail: NYK ↔ OKC: Jose Alvarado for Ajay Mitchell
- New York Knicks Outgoing: Jose Alvarado (PG, $4.5M, 69 GP · BPM +0.9 · PER 14.0)
- Oklahoma City Thunder Outgoing: Ajay Mitchell (SG, $3M, 57 GP · BPM +1.9 · PER 16.8)
- Model 1 BPM Δ (Team A / B): 1 (PASS >= -1.5) / -1 (PASS >= -1.5)
- Model 2 Positive Lineup (>0): +0.125 / Filtered (<= 0 Δ) | |ΔBPM|=1 | SalaryScreen=PASS

Prior-Knowledge Hypothesis: When a team below league average in Three-Point Volume, Three-Point Accuracy, or Playmaking acquires a positive-BPM perimeter shooter/creator in a CBA-legal swap, overall offensive fit improves even if the outgoing player has higher raw PPG.

Common Knowledge Basis: NBA spacing and assist creation raise team True Shooting %; positive BPM and lower turnover rate outperform empty high-usage scoring.

Team A Profile:
Team: New York Knicks (NYK) | Season: 2025-26 | Record: 53-29
Ratings: ORtg=117.4, DRtg=111.1, Net=6.3, Pace=98.8
Payroll: $207M (Above 1st Apron)
7 Evaluation Metrics: Three-Point Volume=42.8% (38.2 3PA/G), Playmaking=64.3% (27.4 AST/G), Three-Point Accuracy=37.3%, Scoring Efficiency=59% TS (55.7% eFG), Ball Security=88.5% (11.5% TOV), Offensive Rebounding=29.3%, Defensive Rebounding=76.7%
Model 1 Deficiencies (<50th pct): None

Team B Profile:
Team: Oklahoma City Thunder (OKC) | Season: 2025-26 | Record: 64-18
Ratings: ORtg=116.8, DRtg=105.9, Net=10.9, Pace=101
Payroll: $189.1M (Taxpayer (< 1st Apron))
7 Evaluation Metrics: Three-Point Volume=42.6% (37.9 3PA/G), Playmaking=59.8% (25.8 AST/G), Three-Point Accuracy=36.5%, Scoring Efficiency=59.9% TS (56.1% eFG), Ball Security=89.2% (10.8% TOV), Offensive Rebounding=22.3%, Defensive Rebounding=74.4%
Model 1 Deficiencies (<50th pct): Playmaking (AST/FGM · AST/100), Offensive Rebounding (OREB%)

Peer Cross-Model Critiques from Round 1:
{{PEER_CRITIQUES_PLACEHOLDER}}

Return ONLY strict JSON with exact keys: {"predictedClass": "Favorable Upgrade" | "Marginal / Neutral" | "Unfavorable / Cap Trap", "top1ConfidencePct": 0-100, "remainingClass1Label": string, "remainingClass1ConfPct": 0-100, "remainingClass2Label": string, "remainingClass2ConfPct": 0-100, "answerText": "max 2 concise sentences", "commonKnowledgeAlignment": "aligned" | "partial" | "misaligned", "accuracyGradePct": 0-100}
```

---

## 5. Cross-Model Peer Critique Template (Round 1 -> Round 2 Escalation)

**System Prompt:**
> You are a peer NBA analytics LLM critiquing another LLM to improve accuracy in the next round. Return ONLY a single valid JSON object matching the requested schema, with no markdown fences or extra commentary.

**User Prompt Template:**
```text
Case: {{CASE_TITLE}}
Question ({{DIFFICULTY}}): {{QUESTION_QUERY}}
Target Model ({{TARGET_MODEL_DISPLAY_NAME}}) Predicted: {{TARGET_PREDICTED_CLASS}}
Target Model Reasoning: {{TARGET_ANSWER_TEXT}}

Return ONLY strict JSON with exact keys: {"critiqueText": "2 concise sentences evaluating the reasoning", "identifiedFlawOrGap": "specific metric, cap rule, or context gap missed (or None if solid)", "suggestedContextAddition": "extra basketball or CBA context to inject in Round 2", "revisedTargetPrediction": "Favorable Upgrade" | "Marginal / Neutral" | "Unfavorable / Cap Trap", "confidenceDeltaPct": integer between -50 and 50}
```
