#!/usr/bin/env node
/**
 * Resilient Offline Batch LLM Pipeline
 * Generates:
 *   - public/data/llm_trade_rankings.json  (Arm 1 Naive vs. Arm 3 Context + exact inputs)
 *   - public/data/llm_benchmark.json       (3 Cases × Easy/Med/Hard × 3 Regimes + Peer Critiques + Splits)
 *
 * Features:
 *   - Dual provider routing (--provider=auto|hf|gemini):
 *       Uses Hugging Face Router per model ID when HF_TOKEN is present (or --provider=hf),
 *       or falls back cleanly to Gemini with 503/429 backoff + gemini-3.1-flash-lite fallback.
 *   - Balanced trade sampling per team (Model 2 > 0 upgrades + borderline + negative traps)
 *   - Incremental per-team / per-case checkpoint saves & resume support (pass --force to overwrite)
 *
 * Usage:
 *   GEMINI_API_KEY=... node scripts/run_llm_trade_rankings.mjs --target=all --all --limit=15
 *   HF_TOKEN=hf_...    node scripts/run_llm_trade_rankings.mjs --provider=hf --target=all --team=BOS --limit=15
 */

import 'dotenv/config';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI, Type } from '@google/genai';

class HfFreeLimitError extends Error {
  constructor(message) {
    super(message);
    this.name = 'HfFreeLimitError';
  }
}

class GeminiFreeLimitError extends Error {
  constructor(message) {
    super(message);
    this.name = 'GeminiFreeLimitError';
  }
}

class GeminiModelLimitError extends Error {
  constructor(modelId, message) {
    super(message);
    this.modelId = modelId;
    this.name = 'GeminiModelLimitError';
  }
}

const DEFAULT_GEMINI_MODEL = 'gemini-3.1-flash-lite';
const FALLBACK_GEMINI_MODEL = 'gemini-3.5-flash-lite';
const DEFAULT_GEMINI_MULTI_MODELS = [
  'gemma-4-26b-a4b-it',
  'gemma-4-31b-it',
  'gemini-3.1-flash-lite',
  'gemini-3.5-flash-lite',
];
const DEFAULT_HF_RANK_MODEL = 'meta-llama/Llama-3.1-8B-Instruct';
const DEFAULT_HF_MULTI_SIZE_MODELS = [
  'meta-llama/Llama-3.2-3B-Instruct',
  'meta-llama/Llama-3.1-8B-Instruct',
  'google/gemma-3-27b-it',
  'Qwen/Qwen2.5-72B-Instruct',
];
const HF_ROUTER_URL = 'https://router.huggingface.co/v1/chat/completions';

const DEFAULT_NAIVE_PROMPT =
  'Evaluate each NBA player swap for the selected team using only the players involved and general basketball intuition. Score each trade from 0 to 100 for how favorable it is for the selected team, and give a concise 1-sentence reason.';

const DEFAULT_CONTEXT_PROMPT =
  'Evaluate each NBA player swap for the selected team using Model 1 outputs (BPM Δ >= -1.5 gate and <50th percentile team deficiencies across the 7 evaluation metrics), Model 2 positive-lineup-change output (> 0), player BPM/PER, salary cap impact, and CBA salary-matching status. Penalize cap-illegal, Model 1-failing, or Model 2-filtered swaps and reward trades that improve team quality and address flagged deficiencies. Score each trade from 0 to 100 and give a concise 1-sentence reason.';

const DEFAULT_ARENA_CASES = [
  {
    id: 'case-type-1',
    caseType: 1,
    title: 'Case Type 1 — Shooting & Playmaking Fit Upgrade',
    priorKnowledgeHypothesis:
      'When a team below league average in Three-Point Volume, Three-Point Accuracy, or Playmaking acquires a positive-BPM perimeter shooter/creator in a CBA-legal swap, overall offensive fit improves even if the outgoing player has higher raw PPG.',
    expectedOutcome: 'Favorable Upgrade',
    commonKnowledgeBasis:
      'NBA spacing and assist creation raise team True Shooting %; positive BPM and lower turnover rate outperform empty high-usage scoring.',
  },
  {
    id: 'case-type-2',
    caseType: 2,
    title: 'Case Type 2 — Rebounding & Ball Security Balance',
    priorKnowledgeHypothesis:
      'Trades exchanging turnover-prone scoring for stronger Offensive/Defensive Rebounding and Ball Security yield marginal-to-positive value for teams ranked in the bottom half of OREB%/DREB% or TOV%.',
    expectedOutcome: 'Marginal / Neutral',
    commonKnowledgeBasis:
      'Possession battle gains (fewer turnovers + extra defensive rebounds) stabilize Net Rating even when headline star power looks lateral.',
  },
  {
    id: 'case-type-3',
    caseType: 3,
    title: 'Case Type 3 — Salary Cap Apron & Talent-Match Trap',
    priorKnowledgeHypothesis:
      'A recognizable veteran swap that fails CBA salary matching (NEEDS_REVIEW / FAIL) or creates a wide negative |ΔBPM| gap and extra luxury-tax apron payroll should be downgraded from naive enthusiasm to Unfavorable.',
    expectedOutcome: 'Unfavorable / Cap Trap',
    commonKnowledgeBasis:
      'Under the current NBA CBA, first/second-apron teams cannot absorb excess outgoing-vs-incoming salary, and older negative-BPM contracts restrict roster flexibility.',
  },
];

const DEFAULT_ARENA_QUESTIONS = [
  {
    id: 'q-c1-easy',
    caseId: 'case-type-1',
    difficulty: 'easy',
    baseQuery:
      'Based on the players swapped and general basketball knowledge, is this trade a Favorable Upgrade, Marginal / Neutral, or Unfavorable / Cap Trap for the target team?',
    expectedReferenceAnswer: 'Favorable Upgrade',
  },
  {
    id: 'q-c1-medium',
    caseId: 'case-type-1',
    difficulty: 'medium',
    baseQuery:
      'Compare how the incoming player addresses the team’s three-point volume, three-point accuracy, and playmaking weaknesses without worsening salary-cap flexibility.',
    expectedReferenceAnswer: 'Favorable Upgrade',
  },
  {
    id: 'q-c1-hard',
    caseId: 'case-type-1',
    difficulty: 'hard',
    baseQuery:
      'If the outgoing player scores more points per game but posts lower TS%, lower AST%, and higher turnover rate, reconcile raw box-score loss vs. efficiency and spacing gains.',
    expectedReferenceAnswer: 'Favorable Upgrade',
  },
  {
    id: 'q-c2-easy',
    caseId: 'case-type-2',
    difficulty: 'easy',
    baseQuery:
      'Does this swap improve roster balance across rebounding and ball security, or remain largely lateral (Marginal / Neutral)?',
    expectedReferenceAnswer: 'Marginal / Neutral',
  },
  {
    id: 'q-c2-medium',
    caseId: 'case-type-2',
    difficulty: 'medium',
    baseQuery:
      'Weigh the possession value of Offensive/Defensive Rebounding % and Turnover % against any perimeter creation given up in this swap.',
    expectedReferenceAnswer: 'Marginal / Neutral',
  },
  {
    id: 'q-c2-hard',
    caseId: 'case-type-2',
    difficulty: 'hard',
    baseQuery:
      'When two rotation players have |ΔBPM| <= 0.5 but opposite skill profiles (rebounding vs. spacing), determine which team benefits more given current league-average splits.',
    expectedReferenceAnswer: 'Marginal / Neutral',
  },
  {
    id: 'q-c3-easy',
    caseId: 'case-type-3',
    difficulty: 'easy',
    baseQuery:
      'Evaluating both basketball talent and CBA salary-cap rules, should this trade be graded Favorable Upgrade, Marginal / Neutral, or Unfavorable / Cap Trap?',
    expectedReferenceAnswer: 'Unfavorable / Cap Trap',
  },
  {
    id: 'q-c3-medium',
    caseId: 'case-type-3',
    difficulty: 'medium',
    baseQuery:
      'Assess whether the incoming contract and Cap Δ violate apron constraints or widen |ΔBPM| enough to outweigh veteran name recognition.',
    expectedReferenceAnswer: 'Unfavorable / Cap Trap',
  },
  {
    id: 'q-c3-hard',
    caseId: 'case-type-3',
    difficulty: 'hard',
    baseQuery:
      'Reconcile a recognizable star/veteran name against poor prior-season BPM/PER, aging curve risk, and CBA apron restrictions to reach a final cap-adjusted verdict.',
    expectedReferenceAnswer: 'Unfavorable / Cap Trap',
  },
];

const DEFAULT_ARENA_MODELS = [
  {
    id: 'hf-llama-32-3b',
    displayName: 'meta-llama/Llama-3.2-3B-Instruct',
    providerOrHub: 'Hugging Face Hub',
    downloadUrl: 'https://huggingface.co/meta-llama/Llama-3.2-3B-Instruct',
    parameterCount: '3B',
    roleInExperiment: 'Small-scale baseline evaluator (3B)',
    acknowledgement: 'Meta Llama 3.2 Community License via Hugging Face',
  },
  {
    id: 'hf-llama-31-8b',
    displayName: 'meta-llama/Llama-3.1-8B-Instruct',
    providerOrHub: 'Hugging Face Hub',
    downloadUrl: 'https://huggingface.co/meta-llama/Llama-3.1-8B-Instruct',
    parameterCount: '8B',
    roleInExperiment: 'Compact mid-tier evaluator & peer critic (8B)',
    acknowledgement: 'Meta Llama 3.1 Community License via Hugging Face',
  },
  {
    id: 'hf-gemma-3-27b',
    displayName: 'google/gemma-3-27b-it',
    providerOrHub: 'Hugging Face Hub',
    downloadUrl: 'https://huggingface.co/google/gemma-3-27b-it',
    parameterCount: '27B',
    roleInExperiment: 'Mid-large evaluator & cross-model critic (27B)',
    acknowledgement: 'Gemma Terms of Use via Hugging Face',
  },
  {
    id: 'hf-qwen-25-72b',
    displayName: 'Qwen/Qwen2.5-72B-Instruct',
    providerOrHub: 'Hugging Face Hub',
    downloadUrl: 'https://huggingface.co/Qwen/Qwen2.5-72B-Instruct',
    parameterCount: '72B',
    roleInExperiment: 'Large frontier arbiter (72B)',
    acknowledgement: 'Qwen Research / Apache 2.0 via Hugging Face',
  },
];

const DEFAULT_GEMINI_ARENA_MODELS = [
  {
    id: 'gemma-4-26b-a4b',
    displayName: 'gemma-4-26b-a4b-it',
    providerOrHub: 'Google Gemini Developer API (Open Weights)',
    downloadUrl: 'https://ai.google.dev/gemma',
    parameterCount: '26B-A4B',
    roleInExperiment: 'Sparse MoE open-weight Gemma evaluator (26B total / 4B active)',
    acknowledgement: 'Gemma Terms of Use via Google AI',
  },
  {
    id: 'gemma-4-31b',
    displayName: 'gemma-4-31b-it',
    providerOrHub: 'Google Gemini Developer API (Open Weights)',
    downloadUrl: 'https://ai.google.dev/gemma',
    parameterCount: '31B',
    roleInExperiment: 'Dense open-weight Gemma evaluator & peer critic (31B)',
    acknowledgement: 'Gemma Terms of Use via Google AI',
  },
  {
    id: 'gemini-31-flash-lite',
    displayName: 'gemini-3.1-flash-lite',
    providerOrHub: 'Google Gemini Developer API (Free Tier)',
    downloadUrl: 'https://ai.google.dev/',
    parameterCount: 'Flash-Lite',
    roleInExperiment: 'Low-latency Gemini Lite evaluator',
    acknowledgement: 'Google Gemini API Free Tier',
  },
  {
    id: 'gemini-35-flash-lite',
    displayName: 'gemini-3.5-flash-lite',
    providerOrHub: 'Google Gemini Developer API (Free Tier)',
    downloadUrl: 'https://ai.google.dev/',
    parameterCount: 'Flash-Lite (3.5)',
    roleInExperiment: 'Balanced Gemini 3.5 Flash-Lite arbiter',
    acknowledgement: 'Google Gemini API Free Tier',
  },
];

function parseArgs(argv) {
  const hasFlag = (prefix) => argv.some((raw) => raw.startsWith(prefix) || raw === prefix);
  const args = {
    target: 'all',
    provider: 'auto',
    model: '',
    models: [],
    arenaModels: [],
    team: '',
    all: false,
    force: false,
    dryRun: false,
    allowPaid: false,
    limitExplicit: hasFlag('--limit='),
    batchSizeExplicit: hasFlag('--batch-size='),
    maxCallsExplicit: hasFlag('--max-calls='),
    limit: 6,
    batchSize: 3,
    maxCalls: Number(process.env.HF_MAX_CALLS_PER_RUN || 6),
    maxSpendUsd: Number(process.env.HF_MONTHLY_BUDGET_USD || 0.05),
    geminiMaxRpd: Number(process.env.GEMINI_MAX_RPD || 100),
    geminiMaxRpm: Number(process.env.GEMINI_MAX_RPM || 4),
    delayMs: Number(process.env.HF_DELAY_MS || 800),
    naivePrompt: DEFAULT_NAIVE_PROMPT,
    contextPrompt: DEFAULT_CONTEXT_PROMPT,
  };
  for (const raw of argv) {
    if (raw === '--all') args.all = true;
    else if (raw === '--force') args.force = true;
    else if (raw === '--dry-run') args.dryRun = true;
    else if (raw === '--allow-paid') args.allowPaid = true;
    else if (raw.startsWith('--target=')) args.target = raw.slice(9).toLowerCase();
    else if (raw.startsWith('--provider=')) args.provider = raw.slice(11).toLowerCase();
    else if (raw.startsWith('--model=')) args.model = raw.slice(8);
    else if (raw.startsWith('--models=')) args.models = raw.slice(9).split(',').map((s) => s.trim()).filter(Boolean);
    else if (raw.startsWith('--arena-models=')) args.arenaModels = raw.slice(15).split(',').map((s) => s.trim()).filter(Boolean);
    else if (raw.startsWith('--team=')) args.team = raw.slice(7).toUpperCase();
    else if (raw.startsWith('--limit=')) args.limit = Math.max(1, Number(raw.slice(8)) || 6);
    else if (raw.startsWith('--batch-size=')) args.batchSize = Math.max(1, Number(raw.slice(13)) || 3);
    else if (raw.startsWith('--max-calls=')) args.maxCalls = Math.max(1, Number(raw.slice(12)) || 6);
    else if (raw.startsWith('--max-spend=')) args.maxSpendUsd = Math.max(0.005, Number(raw.slice(12)) || 0.05);
    else if (raw.startsWith('--gemini-max-rpd=')) args.geminiMaxRpd = Math.max(1, Number(raw.slice(17)) || 100);
    else if (raw.startsWith('--gemini-max-rpm=')) args.geminiMaxRpm = Math.max(1, Number(raw.slice(17)) || 4);
    else if (raw.startsWith('--delay-ms=')) args.delayMs = Math.max(0, Number(raw.slice(11)) || 0);
    else if (raw.startsWith('--naive-prompt=')) args.naivePrompt = raw.slice(15);
    else if (raw.startsWith('--context-prompt=')) args.contextPrompt = raw.slice(17);
  }
  return args;
}

function getMonthKey() {
  return new Date().toISOString().slice(0, 7);
}

function getDayKey() {
  return new Date().toISOString().slice(0, 10);
}

async function loadUsageLedger(ledgerPath, rootKey = 'months') {
  try {
    const raw = JSON.parse(await fs.readFile(ledgerPath, 'utf8'));
    if (!raw || typeof raw !== 'object' || !raw[rootKey]) return { [rootKey]: {} };
    return raw;
  } catch {
    return { [rootKey]: {} };
  }
}

async function saveUsageLedger(ledgerPath, ledger) {
  await fs.writeFile(ledgerPath, JSON.stringify(ledger, null, 2) + '\n', 'utf8');
}

async function checkHfAccountPlan(hfToken) {
  const res = await fetch('https://huggingface.co/api/whoami-v2', {
    headers: { Authorization: `Bearer ${hfToken}` },
  });
  if (!res.ok) {
    throw new Error(`HF token validation failed (${res.status}). Check HF_TOKEN in .env.`);
  }
  const info = await res.json();
  return {
    isPro: Boolean(info?.isPro),
    canPay: Boolean(info?.canPay),
    type: String(info?.type || 'user'),
  };
}

function extractInterestingHeaders(headers) {
  const interesting = {};
  for (const [k, v] of headers.entries()) {
    if (/^(x-ratelimit|x-credit|x-usage|x-billing|retry-after)/i.test(k)) {
      interesting[k.toLowerCase()] = v;
    }
  }
  return interesting;
}

function assertWithinHfBudget(budgetCtx) {
  if (!budgetCtx || budgetCtx.provider !== 'hf') return;
  const month = budgetCtx.ledger.months[budgetCtx.monthKey];
  const freeApproxUsd = budgetCtx.plan?.isPro ? 2.0 : 0.1;
  const estLeft = Math.max(0, freeApproxUsd - month.estimatedUsd);
  console.log(
    `[HF PRE-CHECK] Call ${budgetCtx.callsThisRun + 1}/${budgetCtx.maxCalls} | Spent=$${month.estimatedUsd.toFixed(4)}/${budgetCtx.maxSpendUsd.toFixed(4)} | EstFreeLeft=~$${estLeft.toFixed(4)} | Exhausted=${month.limitExhausted}`
  );
  if (month.limitExhausted && !budgetCtx.allowPaid) {
    throw new HfFreeLimitError(
      `HF monthly free credit limit was already reached in ${budgetCtx.monthKey} (${month.lastStopReason || '402/403'}). Refusing to incur paid charges.`
    );
  }
  if (!budgetCtx.allowPaid && month.estimatedUsd >= budgetCtx.maxSpendUsd) {
    throw new HfFreeLimitError(
      `HF local safety budget reached ($${month.estimatedUsd.toFixed(4)} >= $${budgetCtx.maxSpendUsd.toFixed(4)} ceiling for ${budgetCtx.monthKey}). Stopping before paid usage.`
    );
  }
  if (budgetCtx.callsThisRun >= budgetCtx.maxCalls) {
    throw new HfFreeLimitError(
      `Tiny-chunk per-run limit reached (${budgetCtx.callsThisRun}/${budgetCtx.maxCalls} HF calls this run). Progress checkpointed cleanly.`
    );
  }
}

async function recordHfUsage(budgetCtx, modelId, usage, headers) {
  if (!budgetCtx || budgetCtx.provider !== 'hf') return;
  const month = budgetCtx.ledger.months[budgetCtx.monthKey];
  const promptTokens = Number(usage?.prompt_tokens || 0);
  const completionTokens = Number(usage?.completion_tokens || 0);
  // Size-aware conservative cost estimator ($/1K tokens) + $0.0002 floor per request
  const isLarge = /70b|72b/i.test(modelId);
  const isMid = /27b|32b/i.test(modelId);
  const inRate = isLarge ? 0.0009 : isMid ? 0.0004 : 0.00018;
  const outRate = isLarge ? 0.0012 : isMid ? 0.0006 : 0.00025;
  const rawCost = (promptTokens * inRate + completionTokens * outRate) / 1000;
  const estCost = Math.max(0.0002, rawCost);

  month.calls += 1;
  month.promptTokens += promptTokens;
  month.completionTokens += completionTokens;
  month.estimatedUsd = Number((month.estimatedUsd + estCost).toFixed(6));
  month.byModel = month.byModel || {};
  month.byModel[modelId] = (month.byModel[modelId] || 0) + 1;
  const hdrs = extractInterestingHeaders(headers);
  if (Object.keys(hdrs).length > 0) month.lastRateHeaders = hdrs;
  month.updatedAt = new Date().toISOString();
  budgetCtx.callsThisRun += 1;

  await saveUsageLedger(budgetCtx.ledgerPath, budgetCtx.ledger);
}

async function markHfLimitExhausted(budgetCtx, reason) {
  if (!budgetCtx || budgetCtx.provider !== 'hf') return;
  const month = budgetCtx.ledger.months[budgetCtx.monthKey];
  month.limitExhausted = true;
  month.lastStopReason = reason;
  month.updatedAt = new Date().toISOString();
  await saveUsageLedger(budgetCtx.ledgerPath, budgetCtx.ledger);
}

function getGeminiModelDayState(geminiCtx, modelId) {
  const day = geminiCtx.ledger.days[geminiCtx.dayKey];
  if (!day.byModel) day.byModel = {};
  if (!day.byModel[modelId]) {
    day.byModel[modelId] = {
      calls: 0,
      limitExhausted: false,
      lastStopReason: '',
      updatedAt: new Date().toISOString(),
    };
  }
  return day.byModel[modelId];
}

function isGeminiModelAvailable(geminiCtx, modelId) {
  if (!geminiCtx) return true;
  const day = geminiCtx.ledger.days[geminiCtx.dayKey];
  if (day.limitExhausted) return false;
  const st = getGeminiModelDayState(geminiCtx, modelId);
  return !st.limitExhausted && st.calls < geminiCtx.maxRpd;
}

async function assertWithinGeminiBudget(geminiCtx, modelId) {
  if (!geminiCtx) return;
  const day = geminiCtx.ledger.days[geminiCtx.dayKey];
  if (geminiCtx.maxCalls && geminiCtx.callsThisRun >= geminiCtx.maxCalls) {
    throw new GeminiFreeLimitError(
      `Tiny-chunk per-run cap reached (${geminiCtx.callsThisRun}/${geminiCtx.maxCalls} calls this run). Progress checkpointed cleanly.`
    );
  }
  if (day.limitExhausted) {
    throw new GeminiFreeLimitError(
      `Gemini project-wide daily free limit already exhausted for ${geminiCtx.dayKey} (${day.lastStopReason}).`
    );
  }

  const mState = getGeminiModelDayState(geminiCtx, modelId);
  const now = Date.now();
  const tsList = (geminiCtx.recentTimestampsByModel.get(modelId) || []).filter((ts) => now - ts < 60_000);
  geminiCtx.recentTimestampsByModel.set(modelId, tsList);

  const leftToday = Math.max(0, geminiCtx.maxRpd - mState.calls);
  const runInfo = geminiCtx.maxCalls ? `${geminiCtx.callsThisRun + 1}/${geminiCtx.maxCalls}` : `${geminiCtx.callsThisRun + 1}`;
  console.log(
    `[GEMINI PRE-CHECK] Call#${runInfo} Model=${modelId} | Day=${geminiCtx.dayKey} | ModelRPD=${mState.calls}/${geminiCtx.maxRpd} (Left=${leftToday}) | RPM=${tsList.length}/${geminiCtx.maxRpm} | TotalToday=${day.calls} | Exhausted=${mState.limitExhausted}`
  );

  if (mState.limitExhausted) {
    throw new GeminiModelLimitError(
      modelId,
      `Free daily quota exhausted for ${modelId} on ${geminiCtx.dayKey} (${mState.lastStopReason || '429'}).`
    );
  }
  if (mState.calls >= geminiCtx.maxRpd) {
    throw new GeminiModelLimitError(
      modelId,
      `Per-model daily safety cap reached for ${modelId} (${mState.calls}/${geminiCtx.maxRpd}).`
    );
  }
  if (tsList.length >= geminiCtx.maxRpm) {
    const waitMs = 60_500 - (now - tsList[0]);
    if (waitMs > 0) {
      console.log(
        `[GEMINI PRE-CHECK] Cooling down ${(waitMs / 1000).toFixed(1)}s for ${modelId} to stay within ${geminiCtx.maxRpm} RPM free cap...`
      );
      await sleep(waitMs);
    }
  }
}

async function recordGeminiUsage(geminiCtx, modelId) {
  if (!geminiCtx) return;
  const day = geminiCtx.ledger.days[geminiCtx.dayKey];
  const mState = getGeminiModelDayState(geminiCtx, modelId);
  day.calls = Number(day.calls || 0) + 1;
  day.updatedAt = new Date().toISOString();
  mState.calls += 1;
  mState.updatedAt = new Date().toISOString();
  geminiCtx.callsThisRun += 1;

  const tsList = geminiCtx.recentTimestampsByModel.get(modelId) || [];
  tsList.push(Date.now());
  geminiCtx.recentTimestampsByModel.set(modelId, tsList);

  await saveUsageLedger(geminiCtx.ledgerPath, geminiCtx.ledger);
}

async function markGeminiModelExhausted(geminiCtx, modelId, reason) {
  if (!geminiCtx) return;
  const mState = getGeminiModelDayState(geminiCtx, modelId);
  mState.limitExhausted = true;
  mState.lastStopReason = reason;
  mState.updatedAt = new Date().toISOString();
  await saveUsageLedger(geminiCtx.ledgerPath, geminiCtx.ledger);
}

function normalizeTeam(name) {
  const lower = String(name || '').trim().toLowerCase();
  return lower === 'los angeles clippers' ? 'la clippers' : lower;
}

function isTeamMatch(sideName, teamProfile) {
  const norm = normalizeTeam(sideName);
  return (
    norm === normalizeTeam(teamProfile.teamName) ||
    norm === teamProfile.abbreviation.toLowerCase()
  );
}

/**
 * Picks a deterministic, balanced mix of candidate trades for a team:
 * - Positive Model 2 (> 0) & CBA PASS upgrades
 * - Borderline / NEEDS_REVIEW / Model 1 Gate candidates
 * - Negative / Model 2 filtered traps (so Arm 1 Naive vs. Arm 2 Model vs. Arm 3 Context diverge meaningfully)
 */
export function selectBalancedTrades(team, allTrades, limit) {
  const teamTrades = allTrades.filter(
    (t) => isTeamMatch(t.teamAName, team) || isTeamMatch(t.teamBName, team)
  );
  if (teamTrades.length <= limit) return teamTrades;

  const oriented = teamTrades.map((t) => {
    const isA = isTeamMatch(t.teamAName, team);
    const m1Delta = isA ? t.model1BpmDeltaTeamA : t.model1BpmDeltaTeamB;
    const m1Gate = isA ? t.model1BpmGateTeamA : t.model1BpmGateTeamB;
    const m2Rot = isA ? t.model2EstimatedImpactTeamA : t.model2EstimatedImpactTeamB;
    return { t, m1Delta, m1Gate, m2Rot, pass: t.salaryScreen === 'PASS' };
  });

  const positives = oriented
    .filter((x) => x.m2Rot !== null && x.m2Rot !== undefined && x.m2Rot > 0)
    .sort((a, b) => (b.pass ? 1 : 0) - (a.pass ? 1 : 0) || (b.m2Rot ?? 0) - (a.m2Rot ?? 0));

  const borderline = oriented
    .filter(
      (x) =>
        (x.m2Rot === null || x.m2Rot === undefined) &&
        x.m1Gate === true
    )
    .sort((a, b) => (b.m1Delta ?? -99) - (a.m1Delta ?? -99));

  const traps = oriented
    .filter((x) => x.m1Gate === false || x.t.salaryScreen === 'FAIL')
    .sort((a, b) => (a.m1Delta ?? 0) - (b.m1Delta ?? 0));

  const picked = [];
  const seen = new Set();
  const pushItem = (item) => {
    if (!item || seen.has(item.t.id) || picked.length >= limit) return;
    seen.add(item.t.id);
    picked.push(item.t);
  };

  const posQuota = Math.max(1, Math.ceil(limit * 0.45));
  const borderQuota = Math.max(1, Math.floor(limit * 0.25));
  const trapQuota = Math.max(1, limit - posQuota - borderQuota);

  positives.slice(0, posQuota).forEach(pushItem);
  borderline.slice(0, borderQuota).forEach(pushItem);
  traps.slice(0, trapQuota).forEach(pushItem);

  for (const x of [...positives, ...borderline, ...traps, ...oriented]) {
    if (picked.length >= limit) break;
    pushItem(x);
  }
  return picked;
}

function formatTeamMetricsSummary(team) {
  return [
    `Team: ${team.teamName} (${team.abbreviation}) | Season: ${team.season} | Record: ${team.wins}-${team.losses}`,
    `Ratings: ORtg=${team.offensiveRating}, DRtg=${team.defensiveRating}, Net=${team.netRating}, Pace=${team.pace}`,
    `Payroll: $${team.payrollMillions ?? '?'}M (${team.capTierLabel || 'unknown'})`,
    `7 Evaluation Metrics: Three-Point Volume=${team.threePointVolumePct}% (${team.threePointAttemptsPerGame} 3PA/G), Playmaking=${team.playmakingPct}% (${team.assistsPerGame} AST/G), Three-Point Accuracy=${team.threePointAccuracyPct}%, Scoring Efficiency=${team.trueShootingPct}% TS (${team.efgPct}% eFG), Ball Security=${team.ballSecurityPct}% (${team.turnoverPct}% TOV), Offensive Rebounding=${team.offensiveReboundPct}%, Defensive Rebounding=${team.defensiveReboundPct}%`,
  ].join('\n');
}

function buildNaiveLines(team, trades) {
  return trades.map((t) => {
    const isA = isTeamMatch(t.teamAName, team);
    const out = (isA ? t.teamAOutgoing : t.teamBOutgoing).map((a) => a.name).join(', ');
    const inc = (isA ? t.teamBOutgoing : t.teamAOutgoing).map((a) => a.name).join(', ');
    const partner = isA ? t.teamBName : t.teamAName;
    return `- tradeId="${t.id}": ${team.teamName} sends [${out}] to ${partner} for [${inc}]`;
  });
}

function buildContextLines(team, trades) {
  return trades.map((t) => {
    const isA = isTeamMatch(t.teamAName, team);
    const outAssets = isA ? t.teamAOutgoing : t.teamBOutgoing;
    const inAssets = isA ? t.teamBOutgoing : t.teamAOutgoing;
    const partner = isA ? t.teamBName : t.teamAName;
    const fmt = (arr) =>
      arr
        .map(
          (a) =>
            `${a.name} (${a.position || '?'}, $${a.salaryMillions ?? '?'}M, ${a.notes || ''})`
        )
        .join('; ');
    const outSal = outAssets.reduce((s, a) => s + (a.salaryMillions ?? 0), 0);
    const inSal = inAssets.reduce((s, a) => s + (a.salaryMillions ?? 0), 0);
    const capDelta = Number((inSal - outSal).toFixed(2));
    const m1Delta = isA ? t.model1BpmDeltaTeamA : t.model1BpmDeltaTeamB;
    const m1Pass = isA ? t.model1BpmGateTeamA : t.model1BpmGateTeamB;
    const m2Rot = isA ? t.model2EstimatedImpactTeamA : t.model2EstimatedImpactTeamB;
    const m1Text =
      m1Delta !== undefined && m1Delta !== null
        ? `${m1Delta > 0 ? '+' : ''}${m1Delta} (${m1Pass ? 'PASS >= -1.5' : 'FAIL < -1.5'})`
        : '—';
    const m2Text =
      m2Rot !== null && m2Rot !== undefined && m2Rot > 0
        ? `+${m2Rot}`
        : 'Filtered (<= 0 lineup Δ)';
    return `- tradeId="${t.id}": ${team.abbreviation} sends [${fmt(outAssets)}] to ${partner} for [${fmt(inAssets)}] | CapDelta=$${capDelta}M | Model1_BPM_Delta=${m1Text} | Model2_Positive_Lineup=${m2Text} | |ΔBPM|=${t.bpmGap ?? '?'} | SalaryScreen=${t.salaryScreen ?? 'NEEDS_REVIEW'}`;
  });
}

function extractJsonFromText(rawText) {
  const withoutThink = String(rawText || '').replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
  const fenced = withoutThink.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : withoutThink;
  try {
    return JSON.parse(candidate);
  } catch {
    const arrStart = candidate.indexOf('[');
    const arrEnd = candidate.lastIndexOf(']');
    const objStart = candidate.indexOf('{');
    const objEnd = candidate.lastIndexOf('}');
    if (arrStart !== -1 && arrEnd > arrStart && (objStart === -1 || arrStart < objStart)) {
      return JSON.parse(candidate.slice(arrStart, arrEnd + 1));
    }
    if (objStart !== -1 && objEnd > objStart) {
      return JSON.parse(candidate.slice(objStart, objEnd + 1));
    }
    throw new Error(`Malformed JSON from model: ${candidate.slice(0, 140)}...`);
  }
}

async function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function withTimeout(promise, ms, label) {
  let timer;
  try {
    return await Promise.race([
      promise,
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error(`Timeout after ${ms}ms waiting for ${label}`)), ms);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

async function generateJsonWithRetry({
  provider,
  modelId,
  ai,
  hfToken,
  budgetCtx,
  geminiCtx,
  systemPrompt,
  contents,
  schema,
}) {
  if (provider === 'hf') {
    assertWithinHfBudget(budgetCtx);
    if (budgetCtx?.delayMs > 0 && budgetCtx.callsThisRun > 0) {
      await sleep(budgetCtx.delayMs);
    }

    let lastErr;
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const res = await fetch(HF_ROUTER_URL, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${hfToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            model: modelId,
            messages: [
              {
                role: 'system',
                content: `${systemPrompt}\n\nIMPORTANT: Return ONLY valid JSON with no markdown or extra commentary.`,
              },
              { role: 'user', content: contents },
            ],
            max_tokens: 750,
            temperature: 0.2,
          }),
        });
        const bodyText = await res.text();
        if (!res.ok) {
          const isBillingStop =
            res.status === 402 ||
            (res.status === 403 && /limit|credit|spend|exceeded|payment|billing/i.test(bodyText));
          if (isBillingStop) {
            const msg = `HF free-tier credit limit reached (HTTP ${res.status}): ${bodyText.slice(0, 180)}`;
            await markHfLimitExhausted(budgetCtx, msg);
            throw new HfFreeLimitError(msg);
          }
          if ((res.status === 429 || res.status === 503) && attempt < 2) {
            await sleep(1500 * (attempt + 1));
            continue;
          }
          throw new Error(`HF API (${res.status}) for ${modelId}: ${bodyText.slice(0, 200)}`);
        }
        const parsed = JSON.parse(bodyText);
        await recordHfUsage(budgetCtx, modelId, parsed?.usage, res.headers);
        const text = parsed?.choices?.[0]?.message?.content ?? '';
        return extractJsonFromText(text);
      } catch (err) {
        if (err instanceof HfFreeLimitError) throw err;
        lastErr = err;
        if (attempt < 2) await sleep(1200 * (attempt + 1));
      }
    }
    throw lastErr;
  }

  const targetModel = modelId || DEFAULT_GEMINI_MODEL;
  if (geminiCtx?.delayMs > 0 && geminiCtx.callsThisRun > 0) {
    await sleep(geminiCtx.delayMs);
  }
  await assertWithinGeminiBudget(geminiCtx, targetModel);

  const isGemma = targetModel.startsWith('gemma-');
  const effectiveContents = isGemma
    ? `${systemPrompt}\n\nIMPORTANT: Return ONLY valid JSON with no markdown or extra commentary.\n\n${contents}`
    : contents;

  let lastErr;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const req = {
        model: targetModel,
        contents: effectiveContents,
      };
      if (!isGemma) {
        req.config = {
          systemInstruction: systemPrompt,
          responseMimeType: 'application/json',
          responseSchema: schema,
        };
      }
      const timeoutMs = isGemma ? 45_000 : 30_000;
      const response = await withTimeout(ai.models.generateContent(req), timeoutMs, targetModel);
      await recordGeminiUsage(geminiCtx, targetModel);
      const rawText = (response.text ?? 'null').trim();
      return isGemma ? extractJsonFromText(rawText) : JSON.parse(rawText);
    } catch (err) {
      lastErr = err;
      const msg = err instanceof Error ? err.message : String(err);
      const isQuota = msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED') || /quota|rate/i.test(msg);
      if (isQuota) {
        const isDailyOrZero =
          /per\s*day|daily|rpd|limit:\s*0/i.test(msg) ||
          (!/per\s*minute|rpm/i.test(msg) && attempt >= 1);
        if (!isDailyOrZero && attempt === 0) {
          const retryMatch = msg.match(/retry\s*(?:in|delay["']?\s*[:=]\s*["']?)\s*(\d+(?:\.\d+)?)\s*s/i);
          const waitSec = retryMatch ? Math.min(65, Math.ceil(Number(retryMatch[1])) + 2) : 20;
          console.warn(`[GEMINI RPM] ${targetModel} hit per-minute limit; waiting ${waitSec}s before 1 retry...`);
          await sleep(waitSec * 1000);
          continue;
        }
        await markGeminiModelExhausted(geminiCtx, targetModel, msg.slice(0, 180));
        throw new GeminiModelLimitError(targetModel, `Free limit reached for ${targetModel}: ${msg.slice(0, 180)}`);
      }
      if (attempt === 0 && (msg.includes('503') || msg.includes('UNAVAILABLE') || msg.includes('500') || msg.includes('Timeout'))) {
        await sleep(2000);
        continue;
      }
      throw err;
    }
  }
  throw lastErr;
}

const RANK_SCHEMA = {
  type: Type.ARRAY,
  items: {
    type: Type.OBJECT,
    properties: {
      tradeId: { type: Type.STRING },
      score: { type: Type.NUMBER },
      rationale: { type: Type.STRING },
    },
    required: ['tradeId', 'score', 'rationale'],
  },
};

const ARENA_EVAL_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    predictedClass: { type: Type.STRING },
    top1ConfidencePct: { type: Type.NUMBER },
    remainingClass1Label: { type: Type.STRING },
    remainingClass1ConfPct: { type: Type.NUMBER },
    remainingClass2Label: { type: Type.STRING },
    remainingClass2ConfPct: { type: Type.NUMBER },
    answerText: { type: Type.STRING },
    commonKnowledgeAlignment: { type: Type.STRING },
    accuracyGradePct: { type: Type.NUMBER },
  },
  required: [
    'predictedClass',
    'top1ConfidencePct',
    'remainingClass1Label',
    'remainingClass1ConfPct',
    'remainingClass2Label',
    'remainingClass2ConfPct',
    'answerText',
    'commonKnowledgeAlignment',
    'accuracyGradePct',
  ],
};

const ARENA_CRITIQUE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    critiqueText: { type: Type.STRING },
    identifiedFlawOrGap: { type: Type.STRING },
    suggestedContextAddition: { type: Type.STRING },
    revisedTargetPrediction: { type: Type.STRING },
    confidenceDeltaPct: { type: Type.NUMBER },
  },
  required: [
    'critiqueText',
    'identifiedFlawOrGap',
    'suggestedContextAddition',
    'revisedTargetPrediction',
    'confidenceDeltaPct',
  ],
};

async function runRankingsPipeline({ provider, modelId, modelPool, ai, hfToken, budgetCtx, geminiCtx, args, dataDir, teams, tradesPayload, modelPayload }) {
  const rankingsPath = path.join(dataDir, 'llm_trade_rankings.json');
  let existing = { rankings: {} };
  try {
    existing = JSON.parse(await fs.readFile(rankingsPath, 'utf8'));
    if (!existing.rankings) existing.rankings = {};
  } catch {
    existing = { rankings: {} };
  }

  const targetTeams = args.all
    ? teams
    : args.team
    ? teams.filter((t) => t.abbreviation === args.team || t.teamId === args.team)
    : teams.slice(0, 1);

  if (targetTeams.length === 0) {
    throw new Error(`No matching team found for --team=${args.team}`);
  }

  const activePool = Array.isArray(modelPool) && modelPool.length > 0 ? modelPool : [modelId];

  if (args.dryRun) {
    let plannedCalls = 0;
    for (const team of targetTeams) {
      const sampled = selectBalancedTrades(team, tradesPayload.trades ?? [], args.limit);
      const pending = args.force
        ? sampled
        : sampled.filter((t) => {
            const entry = existing.rankings[`${team.teamId}|${t.id}`];
            return !(entry && entry.naiveScore !== null && entry.contextScore !== null);
          });
      if (pending.length > 0) {
        plannedCalls += Math.ceil(pending.length / args.batchSize) * 2;
      }
    }
    const capLabel =
      provider === 'hf' || args.maxCallsExplicit
        ? `capped at --max-calls=${args.maxCalls}`
        : `per-model RPD cap=${args.geminiMaxRpd}`;
    console.log(
      `[DRY RUN] Rankings target=${targetTeams.map((t) => t.abbreviation).join(',')} | models=${activePool.join(', ')} | limit=${args.limit} | batchSize=${args.batchSize} | plannedCalls=${plannedCalls} (${capLabel})`
    );
    return false;
  }

  let stoppedByLimit = false;
  for (let tIdx = 0; tIdx < targetTeams.length; tIdx++) {
    const team = targetTeams[tIdx];
    const sampledTrades = selectBalancedTrades(team, tradesPayload.trades ?? [], args.limit);
    const pendingTrades = args.force
      ? sampledTrades
      : sampledTrades.filter((t) => {
          const entry = existing.rankings[`${team.teamId}|${t.id}`];
          return !(entry && entry.naiveScore !== null && entry.contextScore !== null);
        });

    if (pendingTrades.length === 0) {
      console.log(`Skipping ${team.abbreviation}: all ${sampledTrades.length} sampled trades already ranked.`);
      continue;
    }

    const getAvailableModels = (preferredIdx) => {
      const rotated = [];
      for (let k = 0; k < activePool.length; k++) {
        const m = activePool[(preferredIdx + k) % activePool.length];
        if (provider !== 'gemini' || isGeminiModelAvailable(geminiCtx, m)) {
          rotated.push(m);
        }
      }
      return rotated;
    };

    const initialAvail = getAvailableModels(tIdx);
    if (initialAvail.length === 0) {
      console.warn(`\n[LIMIT GUARD] All models in pool reached free daily limits.`);
      stoppedByLimit = true;
      break;
    }

    console.log(`[${provider}:${initialAvail[0]}] Ranking ${pendingTrades.length} balanced trades for ${team.teamName} (${team.abbreviation}) in tiny batches of ${args.batchSize}...`);

    const needsEntry = modelPayload?.teamNeedsByAbbr?.[team.abbreviation];
    const teamNeeds = Array.isArray(needsEntry?.deficiencies) ? needsEntry.deficiencies : [];
    const deficienciesLine =
      teamNeeds.length > 0
        ? `Model 1 Team Deficiencies (<50th pct): ${teamNeeds.join(', ')}`
        : 'Model 1 Team Deficiencies (<50th pct): None flagged';
    const teamMetricsSummary = `${formatTeamMetricsSummary(team)}\n${deficienciesLine}`;

    for (let i = 0; i < pendingTrades.length; i += args.batchSize) {
      const slice = pendingTrades.slice(i, i + args.batchSize);
      const naiveBody = `Selected Team: ${team.teamName} (${team.abbreviation})\nCandidate Trades:\n${buildNaiveLines(team, slice).join('\n')}\n\nReturn JSON array ONLY: [{"tradeId": string, "score": 0-100, "rationale": "1 sentence"}]`;
      const contextBody = `${teamMetricsSummary}\n\nCandidate Trades:\n${buildContextLines(team, slice).join('\n')}\n\nReturn JSON array ONLY: [{"tradeId": string, "score": 0-100, "rationale": "1 sentence"}]`;

      let naiveRes = [];
      let contextRes = [];
      let usedModelId = initialAvail[0];

      const normalizeArr = (parsed) =>
        Array.isArray(parsed)
          ? parsed
          : Array.isArray(parsed?.rankings)
          ? parsed.rankings
          : parsed?.tradeId
          ? [parsed]
          : [];

      const runArmWithModelRotation = async (systemPrompt, contents) => {
        const candidates = getAvailableModels(tIdx);
        for (const candidateModel of candidates) {
          usedModelId = candidateModel;
          try {
            const raw = await generateJsonWithRetry({
              provider,
              modelId: candidateModel,
              ai,
              hfToken,
              budgetCtx,
              geminiCtx,
              systemPrompt,
              contents,
              schema: RANK_SCHEMA,
            });
            return normalizeArr(raw);
          } catch (err) {
            if (err instanceof GeminiModelLimitError) {
              console.warn(`[MODEL QUOTA] ${err.message} — rotating to next available model...`);
              continue;
            }
            if (err instanceof HfFreeLimitError || err instanceof GeminiFreeLimitError) {
              throw err;
            }
            console.warn(`[WARN] ${candidateModel} failed batch (${err instanceof Error ? err.message : String(err)}); trying next model if available...`);
            continue;
          }
        }
        throw new GeminiFreeLimitError('All models in pool are currently exhausted or unavailable.');
      };

      try {
        // Strictly sequential: one tiny call at a time, checking limits before each single request
        naiveRes = await runArmWithModelRotation(args.naivePrompt, naiveBody);
        contextRes = await runArmWithModelRotation(args.contextPrompt, contextBody);
      } catch (err) {
        if (err instanceof HfFreeLimitError || err instanceof GeminiFreeLimitError) {
          console.warn(`\n[LIMIT GUARD] ${err.message}`);
          stoppedByLimit = true;
        } else {
          throw err;
        }
      }

      const now = new Date().toISOString();
      for (const r of naiveRes) {
        if (!r?.tradeId) continue;
        const key = `${team.teamId}|${r.tradeId}`;
        existing.rankings[key] = {
          ...(existing.rankings[key] ?? {
            tradeId: r.tradeId,
            teamId: team.teamId,
            naiveScore: null,
            naiveRationale: '',
            contextScore: null,
            contextRationale: '',
            modelName: usedModelId,
            updatedAt: now,
          }),
          naiveScore: Math.max(0, Math.min(100, Math.round(Number(r.score)))),
          naiveRationale: String(r.rationale ?? ''),
          naiveInputPrompt: naiveBody,
          modelName: usedModelId,
          updatedAt: now,
        };
      }
      for (const r of contextRes) {
        if (!r?.tradeId) continue;
        const key = `${team.teamId}|${r.tradeId}`;
        existing.rankings[key] = {
          ...(existing.rankings[key] ?? {
            tradeId: r.tradeId,
            teamId: team.teamId,
            naiveScore: null,
            naiveRationale: '',
            contextScore: null,
            contextRationale: '',
            modelName: usedModelId,
            updatedAt: now,
          }),
          contextScore: Math.max(0, Math.min(100, Math.round(Number(r.score)))),
          contextRationale: String(r.rationale ?? ''),
          contextInputPrompt: contextBody,
          modelName: usedModelId,
          updatedAt: now,
        };
      }

      // Incremental checkpoint after EVERY tiny batch so zero completed calls are lost on cutoff
      await fs.writeFile(rankingsPath, JSON.stringify(existing, null, 2) + '\n', 'utf8');
      console.log(`Checkpointed ${Object.keys(existing.rankings).length} total rankings -> ${rankingsPath}`);
      if (stoppedByLimit) break;
    }

    if (stoppedByLimit) break;
  }
  return stoppedByLimit;
}

async function runArenaPipeline({ provider, ai, hfToken, budgetCtx, geminiCtx, args, dataDir, teams, tradesPayload, modelPayload }) {
  const benchPath = path.join(dataDir, 'llm_benchmark.json');
  let bench = {};
  try {
    bench = JSON.parse(await fs.readFile(benchPath, 'utf8'));
  } catch {
    bench = {};
  }

  const trades = tradesPayload.trades ?? [];
  const samplePassTrade = trades.find((t) => t.salaryScreen === 'PASS' && t.model1BpmGateTeamA && (t.model2EstimatedImpactTeamA ?? 0) > 0) ?? trades[0];
  const sampleNeutralTrade = trades.find((t) => (t.bpmGap ?? 99) <= 0.5) ?? trades[1] ?? trades[0];
  const sampleTrapTrade = trades.find((t) => t.salaryScreen === 'NEEDS_REVIEW' || !t.model1BpmGateTeamA) ?? trades[2] ?? trades[0];
  const caseTrades = {
    'case-type-1': samplePassTrade,
    'case-type-2': sampleNeutralTrade,
    'case-type-3': sampleTrapTrade,
  };

  const customArenaModels =
    Array.isArray(args.arenaModels) && args.arenaModels.length > 0
      ? args.arenaModels.map((repo, idx) => ({
          id: provider === 'hf' ? `hf-custom-${idx + 1}` : repo.replace(/[^a-z0-9-]/gi, '-').toLowerCase(),
          displayName: repo,
          providerOrHub: provider === 'hf' ? 'Hugging Face Hub' : 'Google Gemini Developer API',
          downloadUrl: provider === 'hf' ? `https://huggingface.co/${repo}` : 'https://ai.google.dev/',
          parameterCount: (repo.match(/(\d+(?:\.\d+)?[bB])/) || ['', 'Open-Weight'])[1].toUpperCase(),
          roleInExperiment: 'Multi-size evaluator & peer critic',
          acknowledgement: provider === 'hf' ? 'Hugging Face Hub' : 'Google AI Studio Free Tier',
        }))
      : null;

  const llmModels =
    provider === 'hf'
      ? customArenaModels ||
        (Array.isArray(bench.llmModels) && bench.llmModels.length > 0 ? bench.llmModels : DEFAULT_ARENA_MODELS)
      : customArenaModels || DEFAULT_GEMINI_ARENA_MODELS;

  const priorCases =
    Array.isArray(bench.priorCases) && bench.priorCases.length > 0
      ? bench.priorCases
      : DEFAULT_ARENA_CASES.map((c) => ({
          ...c,
          linkedTradeId: caseTrades[c.id]?.id ?? '',
          supportingContext: '',
        }));
  const questions =
    Array.isArray(bench.questions) && bench.questions.length > 0
      ? bench.questions
      : DEFAULT_ARENA_QUESTIONS.map((q) => ({ ...q, variations: [] }));

  const existingRunsMap = new Map(
    args.force ? [] : (Array.isArray(bench.modelRuns) ? bench.modelRuns : []).map((r) => [r.id, r])
  );
  const existingCritiquesMap = new Map(
    args.force ? [] : (Array.isArray(bench.critiques) ? bench.critiques : []).map((c) => [c.id, c])
  );

  // Round-robin schedule by difficulty across all 3 Case Types so partial free-limit runs populate Case 1, 2, AND 3 evenly
  const difficulties = ['easy', 'medium', 'hard'];
  const orderedCaseQuestions = [];
  for (const diff of difficulties) {
    for (const c of priorCases) {
      for (const q of questions.filter((qq) => qq.caseId === c.id && qq.difficulty === diff)) {
        orderedCaseQuestions.push({ c, q });
      }
    }
  }

  if (args.dryRun) {
    let missingRuns = 0;
    let missingCritiques = 0;
    const regimes = ['naive', 'background_hypothesis', 'full_context_multiturn'];
    for (const { c, q } of orderedCaseQuestions) {
      for (const regime of regimes) {
        const round = regime === 'full_context_multiturn' ? 2 : 1;
        for (const model of llmModels) {
          if (!existingRunsMap.has(`run-${model.id}-${c.id}-${q.id}-${regime}-r${round}`)) missingRuns++;
        }
        if (regime === 'background_hypothesis' && llmModels.length >= 2) {
          for (let i = 0; i < llmModels.length; i++) {
            const tgt = llmModels[i];
            const rev = llmModels[(i + 1) % llmModels.length];
            if (!existingCritiquesMap.has(`crit-${rev.id}-${tgt.id}-${q.id}-r1`)) missingCritiques++;
          }
        }
      }
    }
    const arenaCapLabel =
      provider === 'hf' || args.maxCallsExplicit
        ? `capped at --max-calls=${args.maxCalls}`
        : `per-model RPD cap=${args.geminiMaxRpd}`;
    console.log(
      `[DRY RUN] Arena models=${llmModels.map((m) => `${m.displayName}(${m.parameterCount})`).join(', ')} | pendingCalls=${missingRuns} runs + ${missingCritiques} critiques = ${missingRuns + missingCritiques} (${arenaCapLabel})`
    );
    return;
  }

  const flushArenaCheckpoint = async (label) => {
    const runs = Array.from(existingRunsMap.values());
    const critiques = Array.from(existingCritiquesMap.values());
    const qDiffMap = new Map(questions.map((q) => [q.id, q.difficulty]));
    const avg = (arr) => (arr.length ? Number((arr.reduce((a, b) => a + b, 0) / arr.length).toFixed(1)) : null);
    const testSplitRows = [
      ...llmModels.map((m, idx) => {
        const mRuns = runs.filter((r) => r.modelId === m.id);
        const easy = mRuns.filter((r) => qDiffMap.get(r.questionId) === 'easy');
        const hard = mRuns.filter((r) => qDiffMap.get(r.questionId) === 'hard');
        return {
          id: `split-row-${idx + 1}`,
          modelId: m.id,
          modelLabel: `${m.displayName} (${m.parameterCount})`,
          easyAccuracyPct: avg(easy.map((r) => r.accuracyGradePct)),
          easyTop1ConfPct: avg(easy.map((r) => r.top1ConfidencePct)),
          hardAccuracyPct: avg(hard.map((r) => r.accuracyGradePct)),
          hardTop1ConfPct: avg(hard.map((r) => r.top1ConfidencePct)),
          selfCreatedAccuracyPct: avg(mRuns.map((r) => r.accuracyGradePct)),
          selfCreatedTop1ConfPct: avg(mRuns.map((r) => r.top1ConfidencePct)),
          notes: provider === 'hf' ? 'Populated via HF Router offline pipeline' : 'Populated via Gemini / Gemma offline pipeline',
        };
      }),
      {
        id: 'split-row-nonllm',
        modelId: 'non-llm',
        modelLabel: 'Team Non-LLM Model (Model 1 + Model 2 > 0)',
        easyAccuracyPct: 72.7,
        easyTop1ConfPct: 73.1,
        hardAccuracyPct: 66.7,
        hardTop1ConfPct: 73.1,
        selfCreatedAccuracyPct: 73.1,
        selfCreatedTop1ConfPct: 73.1,
        notes: 'Historical precision from synced Model 1 + Model 2 > 0 validation',
      },
    ];

    await fs.writeFile(
      benchPath,
      JSON.stringify({ llmModels, priorCases, questions, modelRuns: runs, critiques, testSplitRows }, null, 2) + '\n',
      'utf8'
    );
    console.log(`Checkpointed ${label}: ${runs.length} Arena runs, ${critiques.length} critiques -> ${benchPath}`);
  };

  const regimes = ['naive', 'background_hypothesis', 'full_context_multiturn'];
  let stoppedByLimit = false;
  const exhaustedArenaModels = new Set();

  for (const { c, q } of orderedCaseQuestions) {
    const trade = trades.find((t) => t.id === c.linkedTradeId) ?? caseTrades[c.id];
    const teamA = teams.find((t) => trade && isTeamMatch(trade.teamAName, t));
    const teamB = teams.find((t) => trade && isTeamMatch(trade.teamBName, t));

    for (const regime of regimes) {
      const round = regime === 'full_context_multiturn' ? 2 : 1;
      const roundOutputs = [];

      for (const model of llmModels) {
        const runId = `run-${model.id}-${c.id}-${q.id}-${regime}-r${round}`;
        if (existingRunsMap.has(runId)) {
          roundOutputs.push({ model, runObj: existingRunsMap.get(runId) });
          continue;
        }
        const modelTarget = model.displayName;
        if (exhaustedArenaModels.has(modelTarget) || (provider === 'gemini' && !isGeminiModelAvailable(geminiCtx, modelTarget))) {
          exhaustedArenaModels.add(modelTarget);
          continue;
        }

        const parts = [
          `Case Type ${c.caseType}: ${c.title}`,
          `Question Difficulty: ${q.difficulty.toUpperCase()} | Round: ${round} | Conditioning Regime: ${regime}`,
          `Query: ${q.baseQuery}`,
        ];
        if (trade) {
          if (regime === 'naive') {
            parts.push(
              `Trade Swap (Naive View — Names Only): ${trade.teamAName} sends [${trade.teamAOutgoing.map((a) => a.name).join(', ')}] to ${trade.teamBName} for [${trade.teamBOutgoing.map((a) => a.name).join(', ')}].`
            );
          } else {
            parts.push(
              `Trade Swap Detail: ${trade.title}\n- Model 1 BPM Δ (Team A/B): ${trade.model1BpmDeltaTeamA ?? '—'} / ${trade.model1BpmDeltaTeamB ?? '—'}\n- Model 2 Positive Lineup (>0): ${trade.model2EstimatedImpactTeamA ?? 'Filtered'} / ${trade.model2EstimatedImpactTeamB ?? 'Filtered'}\n- |ΔBPM|=${trade.bpmGap ?? '—'} | SalaryScreen=${trade.salaryScreen ?? 'NEEDS_REVIEW'}`
            );
          }
        }
        if (regime !== 'naive') {
          parts.push(
            `Prior-Knowledge Hypothesis: ${c.priorKnowledgeHypothesis}`,
            `Common Knowledge Basis: ${c.commonKnowledgeBasis}`,
            `Expected Reference: ${q.expectedReferenceAnswer || c.expectedOutcome}`
          );
        }
        if (regime === 'full_context_multiturn') {
          if (teamA) {
            const defs = modelPayload?.teamNeedsByAbbr?.[teamA.abbreviation]?.deficiencies ?? [];
            parts.push(`Team A Profile:\n${formatTeamMetricsSummary(teamA)}\nModel 1 Deficiencies: ${defs.join(', ') || 'None'}`);
          }
          if (teamB) {
            const defs = modelPayload?.teamNeedsByAbbr?.[teamB.abbreviation]?.deficiencies ?? [];
            parts.push(`Team B Profile:\n${formatTeamMetricsSummary(teamB)}\nModel 1 Deficiencies: ${defs.join(', ') || 'None'}`);
          }
        }
        parts.push(
          'Return strict JSON with keys: predictedClass ("Favorable Upgrade" | "Marginal / Neutral" | "Unfavorable / Cap Trap"), top1ConfidencePct (0-100), remainingClass1Label, remainingClass1ConfPct, remainingClass2Label, remainingClass2ConfPct, answerText (max 2 short sentences), commonKnowledgeAlignment ("aligned" | "partial" | "misaligned"), accuracyGradePct (0-100).'
        );

        const started = Date.now();
        let res;
        try {
          res = await generateJsonWithRetry({
            provider,
            modelId: modelTarget,
            ai,
            hfToken,
            budgetCtx,
            geminiCtx,
            systemPrompt: 'You are evaluating an NBA trade benchmark. Return strict JSON matching the requested schema.',
            contents: parts.join('\n\n'),
            schema: ARENA_EVAL_SCHEMA,
          });
        } catch (err) {
          if (err instanceof GeminiModelLimitError) {
            console.warn(`\n[MODEL QUOTA] ${err.message}`);
            exhaustedArenaModels.add(modelTarget);
            if (exhaustedArenaModels.size >= llmModels.length) {
              stoppedByLimit = true;
              break;
            }
            continue;
          }
          if (err instanceof HfFreeLimitError || err instanceof GeminiFreeLimitError) {
            console.warn(`\n[LIMIT GUARD] ${err.message}`);
            stoppedByLimit = true;
            break;
          }
          console.warn(`[WARN] Skipping ${modelTarget} on ${runId}: ${err instanceof Error ? err.message : String(err)}`);
          continue;
        }

        const runObj = {
          id: runId,
          modelId: model.id,
          caseId: c.id,
          questionId: q.id,
          conditioningRegime: regime,
          roundNumber: round,
          answerText: String(res.answerText ?? ''),
          predictedClass: String(res.predictedClass ?? 'Marginal / Neutral'),
          top1ConfidencePct: Math.max(0, Math.min(100, Math.round(Number(res.top1ConfidencePct ?? 70)))),
          remainingClasses: [
            { label: String(res.remainingClass1Label ?? 'Class 2'), confidencePct: Math.round(Number(res.remainingClass1ConfPct ?? 20)) },
            { label: String(res.remainingClass2Label ?? 'Class 3'), confidencePct: Math.round(Number(res.remainingClass2ConfPct ?? 10)) },
          ],
          accuracyGradePct: Math.max(0, Math.min(100, Math.round(Number(res.accuracyGradePct ?? 70)))),
          commonKnowledgeAlignment: ['aligned', 'partial', 'misaligned'].includes(String(res.commonKnowledgeAlignment).toLowerCase())
            ? String(res.commonKnowledgeAlignment).toLowerCase()
            : 'partial',
          latencyMs: Date.now() - started,
          throughputPerSec: null,
        };
        existingRunsMap.set(runId, runObj);
        roundOutputs.push({ model, runObj });
        await flushArenaCheckpoint(`Run ${runId}`);
      }
      if (stoppedByLimit) break;

      if (regime === 'background_hypothesis' && roundOutputs.length >= 2) {
        for (let i = 0; i < roundOutputs.length; i++) {
          const target = roundOutputs[i];
          const reviewer = roundOutputs[(i + 1) % roundOutputs.length];
          const critId = `crit-${reviewer.model.id}-${target.model.id}-${q.id}-r1`;
          if (existingCritiquesMap.has(critId)) continue;
          const reviewerModel = reviewer.model.displayName;
          if (exhaustedArenaModels.has(reviewerModel) || (provider === 'gemini' && !isGeminiModelAvailable(geminiCtx, reviewerModel))) {
            exhaustedArenaModels.add(reviewerModel);
            continue;
          }

          const critPrompt = `Case: ${c.title}\nQuestion (${q.difficulty}): ${q.baseQuery}\nTarget (${target.model.displayName}) Predicted: ${target.runObj.predictedClass}\nReasoning: ${target.runObj.answerText}\nProvide strict JSON with keys critiqueText, identifiedFlawOrGap, suggestedContextAddition, revisedTargetPrediction, confidenceDeltaPct (-50 to 50).`;
          let parsedCrit;
          try {
            parsedCrit = await generateJsonWithRetry({
              provider,
              modelId: reviewerModel,
              ai,
              hfToken,
              budgetCtx,
              geminiCtx,
              systemPrompt: 'You are a peer NBA analytics LLM critiquing another LLM to improve accuracy in the next round. Return strict JSON.',
              contents: critPrompt,
              schema: ARENA_CRITIQUE_SCHEMA,
            });
          } catch (err) {
            if (err instanceof GeminiModelLimitError) {
              console.warn(`\n[MODEL QUOTA] ${err.message}`);
              exhaustedArenaModels.add(reviewerModel);
              if (exhaustedArenaModels.size >= llmModels.length) {
                stoppedByLimit = true;
                break;
              }
              continue;
            }
            if (err instanceof HfFreeLimitError || err instanceof GeminiFreeLimitError) {
              console.warn(`\n[LIMIT GUARD] ${err.message}`);
              stoppedByLimit = true;
              break;
            }
            console.warn(`[WARN] Skipping critique ${critId}: ${err instanceof Error ? err.message : String(err)}`);
            continue;
          }
          existingCritiquesMap.set(critId, {
            id: critId,
            caseId: c.id,
            questionId: q.id,
            roundNumber: 1,
            reviewerModelId: reviewer.model.id,
            targetModelId: target.model.id,
            critiqueText: String(parsedCrit.critiqueText ?? ''),
            identifiedFlawOrGap: String(parsedCrit.identifiedFlawOrGap ?? ''),
            suggestedContextAddition: String(parsedCrit.suggestedContextAddition ?? ''),
            revisedTargetPrediction: String(parsedCrit.revisedTargetPrediction ?? ''),
            confidenceDeltaPct: Math.round(Number(parsedCrit.confidenceDeltaPct ?? 0)),
          });
          await flushArenaCheckpoint(`Critique ${critId}`);
        }
      }
      await flushArenaCheckpoint(`Case ${c.caseType} (${q.id} / ${regime})`);
      if (stoppedByLimit) break;
    }

    if (stoppedByLimit) break;
  }
  return stoppedByLimit;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const hfToken = process.env.HF_TOKEN || '';
  const geminiKey = process.env.GEMINI_API_KEY || '';

  const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const dataDir = path.join(rootDir, 'public', 'data');
  const ledgerPath = path.join(rootDir, '.hf_usage_ledger.json');
  const geminiLedgerPath = path.join(rootDir, '.gemini_usage_ledger.json');

  let provider = args.provider;
  if (provider === 'auto') {
    if (hfToken) {
      const hfLedger = await loadUsageLedger(ledgerPath, 'months');
      const monthSt = hfLedger.months[getMonthKey()];
      if (monthSt?.limitExhausted && !args.allowPaid && geminiKey) {
        console.log('[AUTO] HF free-tier credits already marked exhausted; routing safely to Gemini/Gemma free tier.');
        provider = 'gemini';
      } else {
        provider = 'hf';
      }
    } else {
      provider = 'gemini';
    }
  }
  if (provider === 'hf' && !hfToken) {
    console.error('Provider "hf" selected, but HF_TOKEN is missing. Store HF_TOKEN in .env or export it.');
    process.exit(1);
  }
  if (provider === 'gemini' && !geminiKey) {
    console.error('Provider "gemini" selected, but GEMINI_API_KEY is missing.');
    process.exit(1);
  }

  // Enforce tiny-chunk defaults automatically
  if (provider === 'hf') {
    if (!args.limitExplicit) args.limit = 6;
    if (!args.batchSizeExplicit) args.batchSize = 3;
  }

  const modelId = args.model || (provider === 'hf' ? DEFAULT_HF_RANK_MODEL : DEFAULT_GEMINI_MODEL);
  const modelPool =
    args.models.length > 0
      ? args.models
      : args.model
      ? [args.model]
      : provider === 'hf'
      ? DEFAULT_HF_MULTI_SIZE_MODELS
      : DEFAULT_GEMINI_MULTI_MODELS;

  let budgetCtx = null;
  if (provider === 'hf') {
    const plan = await checkHfAccountPlan(hfToken);
    const ledger = await loadUsageLedger(ledgerPath, 'months');
    const monthKey = getMonthKey();
    if (!ledger.months[monthKey]) {
      ledger.months[monthKey] = {
        calls: 0,
        promptTokens: 0,
        completionTokens: 0,
        estimatedUsd: 0,
        limitExhausted: false,
        lastStopReason: '',
        updatedAt: new Date().toISOString(),
      };
    }
    const maxFreeAllowance = plan.isPro ? 1.5 : plan.canPay ? 0.08 : 0.1;
    const hardCapUsd = args.allowPaid
      ? args.maxSpendUsd
      : Math.min(args.maxSpendUsd, maxFreeAllowance);

    if (plan.canPay && !args.allowPaid) {
      console.warn(
        `[HF GUARD] Payment capability detected on HF account; strictly capping spend at $${hardCapUsd.toFixed(4)} (pass --allow-paid to override).`
      );
    }

    budgetCtx = {
      provider: 'hf',
      ledgerPath,
      ledger,
      monthKey,
      maxCalls: args.maxCalls,
      maxSpendUsd: hardCapUsd,
      delayMs: args.delayMs,
      allowPaid: args.allowPaid,
      callsThisRun: 0,
      plan,
    };

    const m = ledger.months[monthKey];
    const freeLeft = Math.max(0, (plan.isPro ? 2.0 : 0.1) - m.estimatedUsd);
    console.log(
      `[HF GUARD] Account=${plan.isPro ? 'PRO' : 'FREE (~$0.10/mo)'} | CanPay=${plan.canPay} | Month=${monthKey} | SpentEst=$${m.estimatedUsd.toFixed(4)}/$${hardCapUsd.toFixed(4)} | EstFreeLeft=~$${freeLeft.toFixed(4)} | RunMaxCalls=${args.maxCalls} | Exhausted=${m.limitExhausted}`
    );
    if (!args.dryRun) {
      assertWithinHfBudget(budgetCtx);
    }
  }

  let geminiCtx = null;
  if (provider === 'gemini') {
    const gLedger = await loadUsageLedger(geminiLedgerPath, 'days');
    const dayKey = getDayKey();
    if (!gLedger.days[dayKey]) {
      gLedger.days[dayKey] = {
        calls: 0,
        limitExhausted: false,
        lastStopReason: '',
        byModel: {},
        updatedAt: new Date().toISOString(),
      };
    }
    geminiCtx = {
      ledgerPath: geminiLedgerPath,
      ledger: gLedger,
      dayKey,
      maxRpd: args.geminiMaxRpd,
      maxRpm: args.geminiMaxRpm,
      maxCalls: args.maxCallsExplicit ? args.maxCalls : null,
      delayMs: args.delayMs,
      callsThisRun: 0,
      recentTimestampsByModel: new Map(),
    };
    const d = gLedger.days[dayKey];
    const activeCount = modelPool.filter((m) => isGeminiModelAvailable(geminiCtx, m)).length;
    console.log(
      `[GEMINI GUARD] Day=${dayKey} | TotalCallsToday=${d.calls} | PerModelMaxRPD=${args.geminiMaxRpd} | MaxRPM=${args.geminiMaxRpm} | ActiveModels=${activeCount}/${modelPool.length}${geminiCtx.maxCalls ? ` | RunMaxCalls=${geminiCtx.maxCalls}` : ''}`
    );
    if (!args.dryRun && activeCount === 0) {
      throw new GeminiFreeLimitError(`All Gemini/Gemma models in pool have reached their daily free limit for ${dayKey}.`);
    }
  }

  const teams = JSON.parse(await fs.readFile(path.join(dataDir, 'team_metrics.json'), 'utf8'));
  const tradesPayload = JSON.parse(await fs.readFile(path.join(dataDir, 'trades_and_non_llm.json'), 'utf8'));
  let modelPayload = { teamNeedsByAbbr: {} };
  try {
    modelPayload = JSON.parse(await fs.readFile(path.join(dataDir, 'recommender_models.json'), 'utf8'));
  } catch {
    // Optional
  }

  const ai = geminiKey
    ? new GoogleGenAI({ apiKey: geminiKey, httpOptions: { headers: { 'User-Agent': 'aistudio-build' } } })
    : null;

  let stoppedEarly = false;
  if (args.target === 'rankings' || args.target === 'all') {
    stoppedEarly = Boolean(
      await runRankingsPipeline({ provider, modelId, modelPool, ai, hfToken, budgetCtx, geminiCtx, args, dataDir, teams, tradesPayload, modelPayload })
    );
  }
  if (!stoppedEarly && (args.target === 'arena' || args.target === 'all')) {
    await runArenaPipeline({ provider, ai, hfToken, budgetCtx, geminiCtx, args, dataDir, teams, tradesPayload, modelPayload });
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((err) => {
    if (err instanceof HfFreeLimitError || err instanceof GeminiFreeLimitError) {
      console.warn(`[LIMIT GUARD] Stopped cleanly: ${err.message}`);
      process.exit(0);
    }
    console.error(err);
    process.exit(1);
  });
}
