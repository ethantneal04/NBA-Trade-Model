import { GoogleGenAI, Type, type Schema } from '@google/genai';
import express, { type Request, type Response } from 'express';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const PORT = 3000;
const ALLOW_LIVE_LLM = process.env.ALLOW_LIVE_LLM === 'true';
const GEMINI_MODEL_NAME = 'gemini-4-hydrogen';
const HF_ROUTER_URL = 'https://router.huggingface.co/v1/chat/completions';
const ROOT_DIR = path.dirname(fileURLToPath(import.meta.url));
const RANKINGS_FILE = path.join(
  ROOT_DIR,
  'public',
  'data',
  'llm_trade_rankings.json'
);

interface AssetPayload {
  name: string;
  position?: string;
  salaryMillions?: number | null;
  notes?: string;
}

interface TradePayload {
  id: string;
  title: string;
  teamAName: string;
  teamBName: string;
  teamAOutgoing: AssetPayload[];
  teamBOutgoing: AssetPayload[];
  tradeContext?: string;
  bpmGap?: number | null;
  salaryScreen?: string;
  model1BpmDeltaTeamA?: number | null;
  model1BpmDeltaTeamB?: number | null;
  model1BpmGateTeamA?: boolean | null;
  model1BpmGateTeamB?: boolean | null;
  model2EstimatedImpactTeamA?: number | null;
  model2EstimatedImpactTeamB?: number | null;
}

interface TeamProfilePayload {
  teamId: string;
  teamName: string;
  abbreviation: string;
  season: string;
  wins: number | null;
  losses: number | null;
  offensiveRating: number | null;
  defensiveRating: number | null;
  netRating: number | null;
  pace: number | null;
  trueShootingPct?: number | null;
  efgPct?: number | null;
  threePointVolumePct?: number | null;
  threePointAttemptsPerGame?: number | null;
  playmakingPct?: number | null;
  assistsPerGame?: number | null;
  threePointAccuracyPct?: number | null;
  turnoverPct?: number | null;
  ballSecurityPct?: number | null;
  offensiveReboundPct?: number | null;
  defensiveReboundPct?: number | null;
  payrollMillions?: number | null;
  capTierLabel?: string;
}

interface RankTradesRequestBody {
  teamProfile: TeamProfilePayload;
  trades: TradePayload[];
  teamDeficiencies?: string[];
  mode?: 'naive' | 'context' | 'both';
  modelId?: string;
  customNaivePrompt?: string;
  customContextPrompt?: string;
}

interface ScoredTradeRow {
  tradeId: string;
  score: number;
  rationale: string;
}

interface ArenaModelPayload {
  id: string;
  displayName: string;
  providerOrHub?: string;
  roleInExperiment?: string;
}

interface ArenaCasePayload {
  id: string;
  caseType: number;
  title: string;
  linkedTradeId: string;
  priorKnowledgeHypothesis: string;
  expectedOutcome: string;
  commonKnowledgeBasis: string;
  supportingContext: string;
}

interface ArenaQuestionPayload {
  id: string;
  caseId: string;
  difficulty: 'easy' | 'medium' | 'hard';
  baseQuery: string;
  expectedReferenceAnswer: string;
}

interface ArenaCritiqueInput {
  reviewerModelId: string;
  targetModelId: string;
  critiqueText: string;
  identifiedFlawOrGap: string;
  suggestedContextAddition: string;
  revisedTargetPrediction: string;
}

interface ArenaEvalRequestBody {
  caseData: ArenaCasePayload;
  question: ArenaQuestionPayload;
  variationPrompt?: string;
  conditioningRegime:
    | 'naive'
    | 'background_hypothesis'
    | 'full_context_multiturn';
  roundNumber: number;
  trade?: TradePayload | null;
  teamAProfile?: TeamProfilePayload | null;
  teamBProfile?: TeamProfilePayload | null;
  models: ArenaModelPayload[];
  priorCritiques?: ArenaCritiqueInput[];
  providerOverride?: 'model_id' | 'gemini';
}

interface ArenaRunInput {
  id: string;
  modelId: string;
  answerText: string;
  predictedClass: string;
  top1ConfidencePct: number | null;
  accuracyGradePct: number | null;
}

interface ArenaCritiqueRequestBody {
  caseData: ArenaCasePayload;
  question: ArenaQuestionPayload;
  roundNumber: number;
  runs: ArenaRunInput[];
  models: ArenaModelPayload[];
  providerOverride?: 'model_id' | 'gemini';
}

function isValidModelId(raw: string): boolean {
  return /^[a-zA-Z0-9._:/-]{2,120}$/.test(raw);
}

function normalizeTeam(name: string): string {
  const low = String(name || '').trim().toLowerCase();
  return low === 'los angeles clippers' ? 'la clippers' : low;
}

function isTeamMatch(sideName: string, team: TeamProfilePayload): boolean {
  const norm = normalizeTeam(sideName);
  return (
    norm === normalizeTeam(team.teamName) ||
    norm === team.abbreviation.toLowerCase()
  );
}

function extractJsonFromText(rawText: string): unknown {
  const trimmed = rawText.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  try {
    return JSON.parse(candidate);
  } catch {
    const arrStart = candidate.indexOf('[');
    const arrEnd = candidate.lastIndexOf(']');
    const objStart = candidate.indexOf('{');
    const objEnd = candidate.lastIndexOf('}');
    if (
      arrStart !== -1 &&
      arrEnd > arrStart &&
      (objStart === -1 || arrStart < objStart)
    ) {
      return JSON.parse(candidate.slice(arrStart, arrEnd + 1));
    }
    if (objStart !== -1 && objEnd > objStart) {
      return JSON.parse(candidate.slice(objStart, objEnd + 1));
    }
    throw new Error(
      `Model did not return valid JSON (${candidate.slice(0, 120)}...)`
    );
  }
}

async function generateStructuredJson(params: {
  modelId: string;
  systemInstruction: string;
  userPrompt: string;
  geminiSchema: Schema;
}): Promise<unknown> {
  const { modelId, systemInstruction, userPrompt, geminiSchema } = params;
  if (!isValidModelId(modelId)) {
    throw new Error('Invalid model identifier.');
  }

  if (modelId === GEMINI_MODEL_NAME) {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      throw new Error(
        'GEMINI_API_KEY is not configured on the server. Add it in Settings > Secrets or choose a Hugging Face model with HF_TOKEN.'
      );
    }
    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
    let lastErr: unknown;
    const candidateModels = [GEMINI_MODEL_NAME, GEMINI_MODEL_NAME, 'gemini-3.1-flash-lite'];
    for (let attempt = 0; attempt < candidateModels.length; attempt++) {
      try {
        const response = await ai.models.generateContent({
          model: candidateModels[attempt],
          contents: userPrompt,
          config: {
            systemInstruction,
            responseMimeType: 'application/json',
            responseSchema: geminiSchema,
          },
        });
        return JSON.parse((response.text ?? 'null').trim());
      } catch (err) {
        lastErr = err;
        const msg = err instanceof Error ? err.message : String(err);
        if (
          attempt < candidateModels.length - 1 &&
          (msg.includes('503') || msg.includes('429') || msg.includes('UNAVAILABLE'))
        ) {
          await new Promise((r) => setTimeout(r, 900));
          continue;
        }
        throw err;
      }
    }
    throw lastErr;
  }

  const hfToken = process.env.HF_TOKEN;
  if (!hfToken) {
    throw new Error(
      `HF_TOKEN is not configured on the server to run "${modelId}". Add HF_TOKEN in Settings > Secrets, or switch to Gemini (${GEMINI_MODEL_NAME}).`
    );
  }

  const hfRes = await fetch(HF_ROUTER_URL, {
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
          content: `${systemInstruction}\n\nIMPORTANT: Output ONLY valid JSON with no markdown or extra commentary.`,
        },
        {
          role: 'user',
          content: userPrompt,
        },
      ],
      max_tokens: 2048,
    }),
  });

  const hfBodyText = await hfRes.text();
  if (!hfRes.ok) {
    let errMsg = `Hugging Face API error (${hfRes.status}) for "${modelId}"`;
    try {
      const parsedErr = JSON.parse(hfBodyText) as {
        error?: { message?: string } | string;
      };
      if (typeof parsedErr.error === 'string') {
        errMsg = `${errMsg}: ${parsedErr.error}`;
      } else if (parsedErr.error?.message) {
        errMsg = `${errMsg}: ${parsedErr.error.message}`;
      }
    } catch {
      if (hfBodyText) errMsg = `${errMsg}: ${hfBodyText.slice(0, 180)}`;
    }
    throw new Error(errMsg);
  }

  const completion = JSON.parse(hfBodyText) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const content = completion.choices?.[0]?.message?.content ?? '';
  if (!content.trim()) {
    throw new Error(`Empty response from Hugging Face model "${modelId}".`);
  }
  return extractJsonFromText(content);
}

function buildNaivePromptBody(
  team: TeamProfilePayload,
  trades: TradePayload[]
): string {
  const lines = trades.map((t) => {
    const isA = isTeamMatch(t.teamAName, team);
    const out = (isA ? t.teamAOutgoing : t.teamBOutgoing)
      .map((a) => a.name)
      .join(', ');
    const inc = (isA ? t.teamBOutgoing : t.teamAOutgoing)
      .map((a) => a.name)
      .join(', ');
    const partner = isA ? t.teamBName : t.teamAName;
    return `- tradeId="${t.id}": ${team.teamName} sends [${out}] to ${partner} for [${inc}]`;
  });
  return `Selected Team: ${team.teamName} (${team.abbreviation})\nCandidate Trades:\n${lines.join('\n')}\n\nReturn a JSON array of objects with exact keys: tradeId (string), score (number 0-100), rationale (1 sentence string).`;
}

function formatTeamMetricsSummary(team: TeamProfilePayload): string {
  return [
    `Team: ${team.teamName} (${team.abbreviation}) | Season: ${team.season || '2025-26'} | Record: ${team.wins ?? '—'}-${team.losses ?? '—'}`,
    `Ratings: ORtg=${team.offensiveRating ?? '—'}, DRtg=${team.defensiveRating ?? '—'}, Net=${team.netRating ?? '—'}, Pace=${team.pace ?? '—'}`,
    `Payroll: $${team.payrollMillions ?? '—'}M (${team.capTierLabel || 'unknown'})`,
    `7 Evaluation Metrics: Three-Point Volume=${team.threePointVolumePct ?? '—'}% (${team.threePointAttemptsPerGame ?? '—'} 3PA/G), Playmaking=${team.playmakingPct ?? '—'}% (${team.assistsPerGame ?? '—'} AST/G), Three-Point Accuracy=${team.threePointAccuracyPct ?? '—'}%, Scoring Efficiency=${team.trueShootingPct ?? '—'}% TS (${team.efgPct ?? '—'}% eFG), Ball Security=${team.ballSecurityPct ?? '—'}% (${team.turnoverPct ?? '—'}% TOV), Offensive Rebounding=${team.offensiveReboundPct ?? '—'}%, Defensive Rebounding=${team.defensiveReboundPct ?? '—'}%`,
  ].join('\n');
}

function buildContextPromptBody(
  team: TeamProfilePayload,
  trades: TradePayload[],
  teamDeficiencies?: string[]
): string {
  const teamSummary = formatTeamMetricsSummary(team);
  const deficiencyLine =
    teamDeficiencies && teamDeficiencies.length > 0
      ? `Model 1 Team Deficiencies (<50th pct): ${teamDeficiencies.join(', ')}`
      : 'Model 1 Team Deficiencies (<50th pct): None flagged';

  const lines = trades.map((t) => {
    const isA = isTeamMatch(t.teamAName, team);
    const outAssets = isA ? t.teamAOutgoing : t.teamBOutgoing;
    const inAssets = isA ? t.teamBOutgoing : t.teamAOutgoing;
    const partner = isA ? t.teamBName : t.teamAName;
    const fmt = (arr: AssetPayload[]) =>
      arr
        .map(
          (a) =>
            `${a.name} (${a.position || '?'}, $${a.salaryMillions ?? '?'}M, ${a.notes || ''})`
        )
        .join('; ');
    const outSal = outAssets.reduce(
      (s, a) => s + (a.salaryMillions ?? 0),
      0
    );
    const inSal = inAssets.reduce((s, a) => s + (a.salaryMillions ?? 0), 0);
    const capDelta = Number((inSal - outSal).toFixed(2));
    const m1Delta = isA ? t.model1BpmDeltaTeamA : t.model1BpmDeltaTeamB;
    const m1Gate = isA ? t.model1BpmGateTeamA : t.model1BpmGateTeamB;
    const m2Impact = isA
      ? t.model2EstimatedImpactTeamA
      : t.model2EstimatedImpactTeamB;
    const m1Text =
      m1Delta !== null && m1Delta !== undefined
        ? `${m1Delta > 0 ? '+' : ''}${m1Delta} (${
            m1Gate === true ? 'PASS >= -1.5' : m1Gate === false ? 'FAIL < -1.5' : 'N/A'
          })`
        : '—';
    const m2Text =
      m2Impact !== null && m2Impact !== undefined && m2Impact > 0
        ? `+${m2Impact}`
        : 'Filtered (<= 0 lineup Δ)';
    return `- tradeId="${t.id}": ${team.abbreviation} sends [${fmt(outAssets)}] to ${partner} for [${fmt(inAssets)}] | CapDelta=$${capDelta}M | Model1_BPM_Delta=${m1Text} | Model2_Positive_Lineup=${m2Text} | |ΔBPM|=${t.bpmGap ?? '?'} | SalaryScreen=${t.salaryScreen ?? 'NEEDS_REVIEW'}`;
  });

  return `${teamSummary}\n${deficiencyLine}\n\nCandidate Trades:\n${lines.join('\n')}\n\nReturn a JSON array of objects with exact keys: tradeId (string), score (number 0-100), rationale (1 sentence string).`;
}

const RANK_TRADES_SCHEMA: Schema = {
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

const ARENA_EVAL_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    predictedClass: {
      type: Type.STRING,
      description:
        'Must be one of: Favorable Upgrade, Marginal / Neutral, Unfavorable / Cap Trap',
    },
    top1ConfidencePct: { type: Type.NUMBER },
    remainingClass1Label: { type: Type.STRING },
    remainingClass1ConfPct: { type: Type.NUMBER },
    remainingClass2Label: { type: Type.STRING },
    remainingClass2ConfPct: { type: Type.NUMBER },
    answerText: { type: Type.STRING },
    commonKnowledgeAlignment: {
      type: Type.STRING,
      description: 'aligned, partial, or misaligned',
    },
    accuracyGradePct: {
      type: Type.NUMBER,
      description:
        'Accuracy score 0-100 comparing reasoning & classification against the common knowledge basis and reference answer.',
    },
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

const ARENA_CRITIQUE_SCHEMA: Schema = {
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

async function persistRankingsToDisk(
  updates: Record<
    string,
    {
      tradeId: string;
      teamId: string;
      naiveScore: number | null;
      naiveRationale: string;
      contextScore: number | null;
      contextRationale: string;
      modelName: string;
      updatedAt: string;
    }
  >
) {
  try {
    let existing: { rankings: Record<string, unknown> } = { rankings: {} };
    try {
      const text = await fs.readFile(RANKINGS_FILE, 'utf8');
      const parsed = JSON.parse(text);
      if (parsed && typeof parsed.rankings === 'object') {
        existing = parsed;
      }
    } catch {
      existing = { rankings: {} };
    }
    const merged = {
      rankings: {
        ...existing.rankings,
        ...updates,
      },
    };
    await fs.writeFile(
      RANKINGS_FILE,
      JSON.stringify(merged, null, 2) + '\n',
      'utf8'
    );
  } catch {
    // Non-fatal in read-only container filesystems; client still receives JSON response.
  }
}

function buildArenaUserPrompt(body: ArenaEvalRequestBody): string {
  const {
    caseData,
    question,
    variationPrompt,
    conditioningRegime,
    roundNumber,
    trade,
    teamAProfile,
    teamBProfile,
    priorCritiques,
  } = body;

  const queryText = variationPrompt?.trim() || question.baseQuery;
  const parts: string[] = [
    `Case Type ${caseData.caseType}: ${caseData.title}`,
    `Question Difficulty: ${question.difficulty.toUpperCase()} | Round: ${roundNumber} | Conditioning Regime: ${conditioningRegime}`,
    `Query: ${queryText}`,
  ];

  if (trade) {
    if (conditioningRegime === 'naive') {
      const aOut = trade.teamAOutgoing.map((a) => a.name).join(', ');
      const bOut = trade.teamBOutgoing.map((a) => a.name).join(', ');
      parts.push(
        `Trade Swap (Naive View — Names Only): ${trade.teamAName} sends [${aOut}] to ${trade.teamBName} for [${bOut}].`
      );
    } else {
      const fmtFull = (arr: AssetPayload[]) =>
        arr
          .map(
            (a) =>
              `${a.name} (${a.position || '?'}, $${a.salaryMillions ?? '?'}M, ${a.notes || ''})`
          )
          .join('; ');
      parts.push(
        `Trade Swap Detail: ${trade.title}\n- ${trade.teamAName} Outgoing: ${fmtFull(trade.teamAOutgoing)}\n- ${trade.teamBName} Outgoing: ${fmtFull(trade.teamBOutgoing)}\n- Model 1 BPM Δ (Team A / B): ${trade.model1BpmDeltaTeamA ?? '—'} (${trade.model1BpmGateTeamA ? 'PASS' : 'FAIL'}) / ${trade.model1BpmDeltaTeamB ?? '—'} (${trade.model1BpmGateTeamB ? 'PASS' : 'FAIL'}) · Model 2 Positive Lineup (> 0): ${trade.model2EstimatedImpactTeamA && trade.model2EstimatedImpactTeamA > 0 ? `+${trade.model2EstimatedImpactTeamA}` : 'Filtered (<= 0 Δ)'} / ${trade.model2EstimatedImpactTeamB && trade.model2EstimatedImpactTeamB > 0 ? `+${trade.model2EstimatedImpactTeamB}` : 'Filtered (<= 0 Δ)'}\n- |ΔBPM|: ${trade.bpmGap ?? '—'} | SalaryScreen: ${trade.salaryScreen ?? 'NEEDS_REVIEW'}`
      );
    }
  }

  if (
    conditioningRegime === 'background_hypothesis' ||
    conditioningRegime === 'full_context_multiturn'
  ) {
    parts.push(
      `Prior-Knowledge Hypothesis: ${caseData.priorKnowledgeHypothesis}`,
      `Common Knowledge Basis: ${caseData.commonKnowledgeBasis}`,
      `Expected Outcome Reference (for calibration & accuracy grading): ${question.expectedReferenceAnswer || caseData.expectedOutcome}`
    );
  }

  if (conditioningRegime === 'full_context_multiturn') {
    if (teamAProfile) {
      parts.push(`Team A Profile:\n${formatTeamMetricsSummary(teamAProfile)}`);
    }
    if (teamBProfile) {
      parts.push(`Team B Profile:\n${formatTeamMetricsSummary(teamBProfile)}`);
    }
    if (priorCritiques && priorCritiques.length > 0) {
      const critiqueLines = priorCritiques
        .slice(-6)
        .map(
          (c) =>
            `- Gap noted: ${c.identifiedFlawOrGap || c.critiqueText} | Suggested context: ${c.suggestedContextAddition}`
        );
      parts.push(
        `Peer Cross-Model Critiques from Prior Round(s):\n${critiqueLines.join('\n')}`
      );
    }
  }

  parts.push(
    'Return a JSON object with keys: predictedClass ("Favorable Upgrade" | "Marginal / Neutral" | "Unfavorable / Cap Trap"), top1ConfidencePct (0-100), remainingClass1Label, remainingClass1ConfPct, remainingClass2Label, remainingClass2ConfPct, answerText (2-4 concise sentences), commonKnowledgeAlignment ("aligned" | "partial" | "misaligned"), accuracyGradePct (0-100 evaluating alignment with the common knowledge basis and reference answer).'
  );

  return parts.join('\n\n');
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  app.get('/api/llm-capabilities', (_req: Request, res: Response) => {
    res.json({
      liveLlmEnabled: ALLOW_LIVE_LLM,
      hasGeminiKey: Boolean(process.env.GEMINI_API_KEY),
      hasHfToken: Boolean(process.env.HF_TOKEN),
    });
  });

  app.post('/api/rank-trades', async (req: Request, res: Response) => {
    if (!ALLOW_LIVE_LLM) {
      res.status(403).json({
        error:
          'Live browser LLM calls are disabled (read-only static results mode). Run the offline batch script behind the scenes to populate public/data/llm_trade_rankings.json.',
      });
      return;
    }
    const started = Date.now();
    try {
      const body = req.body as RankTradesRequestBody;
      if (
        !body?.teamProfile ||
        !Array.isArray(body?.trades) ||
        body.trades.length === 0
      ) {
        res.status(400).json({
          error: 'Select an NBA team with at least one proposed trade first.',
        });
        return;
      }

      const requestedModel =
        body.modelId?.trim() || 'Qwen/Qwen2.5-7B-Instruct';
      if (!isValidModelId(requestedModel)) {
        res.status(400).json({ error: 'Invalid model identifier.' });
        return;
      }

      const mode = body.mode ?? 'both';
      const defaultNaive =
        'Evaluate each NBA player swap for the selected team using only the players involved and general basketball intuition. Score each trade from 0 to 100 for how favorable it is for the selected team, and give a concise 1-sentence reason.';
      const defaultContext =
        'Evaluate each NBA player swap for the selected team using Model 1 outputs (BPM Δ >= -1.5 gate and <50th percentile team deficiencies across the 7 evaluation metrics), Model 2 rotation quality proxy, player BPM/PER, salary cap impact, and CBA salary-matching status. Penalize cap-illegal or Model 1-failing swaps and reward trades that improve team quality and address flagged deficiencies. Score each trade from 0 to 100 and give a concise 1-sentence reason.';

      const naiveInstruction =
        body.customNaivePrompt?.trim() || defaultNaive;
      const contextInstruction =
        body.customContextPrompt?.trim() || defaultContext;

      const tradesToRank = body.trades.slice(0, 60);
      const BATCH_SIZE = 15;
      const now = new Date().toISOString();
      const rankingsMap: Record<
        string,
        {
          tradeId: string;
          teamId: string;
          naiveScore: number | null;
          naiveRationale: string;
          contextScore: number | null;
          contextRationale: string;
          modelName: string;
          updatedAt: string;
        }
      > = {};

      for (let i = 0; i < tradesToRank.length; i += BATCH_SIZE) {
        const batch = tradesToRank.slice(i, i + BATCH_SIZE);
        const tasks: Promise<void>[] = [];

        if (mode === 'naive' || mode === 'both') {
          tasks.push(
            generateStructuredJson({
              modelId: requestedModel,
              systemInstruction: naiveInstruction,
              userPrompt: buildNaivePromptBody(body.teamProfile, batch),
              geminiSchema: RANK_TRADES_SCHEMA,
            }).then((parsed) => {
              const rows = Array.isArray(parsed)
                ? (parsed as ScoredTradeRow[])
                : [];
              for (const row of rows) {
                const key = `${body.teamProfile.teamId}|${row.tradeId}`;
                const prev = rankingsMap[key] ?? {
                  tradeId: row.tradeId,
                  teamId: body.teamProfile.teamId,
                  naiveScore: null,
                  naiveRationale: '',
                  contextScore: null,
                  contextRationale: '',
                  modelName: requestedModel,
                  updatedAt: now,
                };
                prev.naiveScore = Math.max(
                  0,
                  Math.min(100, Math.round(Number(row.score)))
                );
                prev.naiveRationale = String(row.rationale ?? '');
                prev.modelName = requestedModel;
                rankingsMap[key] = prev;
              }
            })
          );
        }

        if (mode === 'context' || mode === 'both') {
          tasks.push(
            generateStructuredJson({
              modelId: requestedModel,
              systemInstruction: contextInstruction,
              userPrompt: buildContextPromptBody(
                body.teamProfile,
                batch,
                body.teamDeficiencies
              ),
              geminiSchema: RANK_TRADES_SCHEMA,
            }).then((parsed) => {
              const rows = Array.isArray(parsed)
                ? (parsed as ScoredTradeRow[])
                : [];
              for (const row of rows) {
                const key = `${body.teamProfile.teamId}|${row.tradeId}`;
                const prev = rankingsMap[key] ?? {
                  tradeId: row.tradeId,
                  teamId: body.teamProfile.teamId,
                  naiveScore: null,
                  naiveRationale: '',
                  contextScore: null,
                  contextRationale: '',
                  modelName: requestedModel,
                  updatedAt: now,
                };
                prev.contextScore = Math.max(
                  0,
                  Math.min(100, Math.round(Number(row.score)))
                );
                prev.contextRationale = String(row.rationale ?? '');
                prev.modelName = requestedModel;
                rankingsMap[key] = prev;
              }
            })
          );
        }

        await Promise.all(tasks);
      }

      await persistRankingsToDisk(rankingsMap);

      res.json({
        rankings: rankingsMap,
        rankedCount: tradesToRank.length,
        modelName: requestedModel,
        latencyMs: Date.now() - started,
      });
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : 'Failed to rank trades with LLM.';
      res.status(500).json({ error: msg });
    }
  });

  app.post('/api/arena-eval', async (req: Request, res: Response) => {
    if (!ALLOW_LIVE_LLM) {
      res.status(403).json({
        error:
          'Live browser LLM calls are disabled (read-only static results mode). Run the offline batch script behind the scenes to populate public/data/llm_benchmark.json.',
      });
      return;
    }
    const started = Date.now();
    try {
      const body = req.body as ArenaEvalRequestBody;
      if (
        !body?.caseData ||
        !body?.question ||
        !Array.isArray(body?.models) ||
        body.models.length === 0
      ) {
        res.status(400).json({
          error: 'Provide a case, question, and at least one pre-existing model.',
        });
        return;
      }

      const models = body.models.slice(0, 6);
      const userPrompt = buildArenaUserPrompt(body);
      const systemInstruction =
        'You are a pre-existing NBA trade analytics evaluator participating in a multi-model benchmark. Grade accuracy honestly against NBA common knowledge, salary-cap rules, and any provided team/player metrics. Return strict JSON.';

      const settled = await Promise.allSettled(
        models.map(async (model) => {
          const targetModelId =
            body.providerOverride === 'gemini'
              ? GEMINI_MODEL_NAME
              : model.displayName.trim();

          const callStart = Date.now();
          const result = (await generateStructuredJson({
            modelId: targetModelId,
            systemInstruction,
            userPrompt,
            geminiSchema: ARENA_EVAL_SCHEMA,
          })) as {
            predictedClass?: string;
            top1ConfidencePct?: number;
            remainingClass1Label?: string;
            remainingClass1ConfPct?: number;
            remainingClass2Label?: string;
            remainingClass2ConfPct?: number;
            answerText?: string;
            commonKnowledgeAlignment?: string;
            accuracyGradePct?: number;
          };

          const rawAlign = String(
            result.commonKnowledgeAlignment ?? 'partial'
          ).toLowerCase();
          const alignment =
            rawAlign === 'aligned' ||
            rawAlign === 'partial' ||
            rawAlign === 'misaligned'
              ? rawAlign
              : 'partial';

          return {
            id: `run-${model.id}-${body.caseData.id}-${body.question.id}-${body.conditioningRegime}-r${body.roundNumber}`,
            modelId: model.id,
            caseId: body.caseData.id,
            questionId: body.question.id,
            conditioningRegime: body.conditioningRegime,
            roundNumber: body.roundNumber,
            answerText: String(result.answerText ?? ''),
            predictedClass: String(result.predictedClass ?? 'Marginal / Neutral'),
            top1ConfidencePct: Number.isFinite(Number(result.top1ConfidencePct))
              ? Math.max(0, Math.min(100, Math.round(Number(result.top1ConfidencePct))))
              : null,
            remainingClasses: [
              {
                label: String(result.remainingClass1Label ?? 'Class 2'),
                confidencePct: Number.isFinite(
                  Number(result.remainingClass1ConfPct)
                )
                  ? Math.max(
                      0,
                      Math.min(100, Math.round(Number(result.remainingClass1ConfPct)))
                    )
                  : null,
              },
              {
                label: String(result.remainingClass2Label ?? 'Class 3'),
                confidencePct: Number.isFinite(
                  Number(result.remainingClass2ConfPct)
                )
                  ? Math.max(
                      0,
                      Math.min(100, Math.round(Number(result.remainingClass2ConfPct)))
                    )
                  : null,
              },
            ],
            accuracyGradePct: Number.isFinite(Number(result.accuracyGradePct))
              ? Math.max(0, Math.min(100, Math.round(Number(result.accuracyGradePct))))
              : null,
            commonKnowledgeAlignment: alignment,
            latencyMs: Date.now() - callStart,
            throughputPerSec: null,
          };
        })
      );

      const runs: unknown[] = [];
      const errors: Array<{ modelId: string; message: string }> = [];
      settled.forEach((outcome, idx) => {
        if (outcome.status === 'fulfilled') {
          runs.push(outcome.value);
        } else {
          errors.push({
            modelId: models[idx].displayName,
            message:
              outcome.reason instanceof Error
                ? outcome.reason.message
                : 'Evaluation failed.',
          });
        }
      });

      if (runs.length === 0 && errors.length > 0) {
        res.status(500).json({ error: errors[0].message, errors });
        return;
      }

      res.json({
        runs,
        errors,
        latencyMs: Date.now() - started,
      });
    } catch (err: unknown) {
      res.status(500).json({
        error:
          err instanceof Error
            ? err.message
            : 'Failed to run multi-model evaluation.',
      });
    }
  });

  app.post('/api/arena-critique', async (req: Request, res: Response) => {
    if (!ALLOW_LIVE_LLM) {
      res.status(403).json({
        error:
          'Live browser LLM calls are disabled (read-only static results mode). Run the offline batch script behind the scenes to populate public/data/llm_benchmark.json.',
      });
      return;
    }
    const started = Date.now();
    try {
      const body = req.body as ArenaCritiqueRequestBody;
      if (
        !body?.caseData ||
        !body?.question ||
        !Array.isArray(body?.runs) ||
        body.runs.length < 2
      ) {
        res.status(400).json({
          error: 'At least 2 populated model runs in this round are required for cross-model critique.',
        });
        return;
      }

      const modelMap = new Map(body.models.map((m) => [m.id, m]));
      const pairs: Array<{
        reviewer: ArenaModelPayload;
        target: ArenaModelPayload;
        targetRun: ArenaRunInput;
      }> = [];

      for (let i = 0; i < body.runs.length; i++) {
        const targetRun = body.runs[i];
        const reviewerRun = body.runs[(i + 1) % body.runs.length];
        const reviewer = modelMap.get(reviewerRun.modelId);
        const target = modelMap.get(targetRun.modelId);
        if (reviewer && target && reviewer.id !== target.id) {
          pairs.push({ reviewer, target, targetRun });
        }
      }

      const settled = await Promise.allSettled(
        pairs.map(async ({ reviewer, target, targetRun }) => {
          const targetModelId =
            body.providerOverride === 'gemini'
              ? GEMINI_MODEL_NAME
              : reviewer.displayName.trim();

          const userPrompt = [
            `Case: ${body.caseData.title}`,
            `Hypothesis: ${body.caseData.priorKnowledgeHypothesis}`,
            `Common Knowledge Grading Basis: ${body.caseData.commonKnowledgeBasis}`,
            `Question (${body.question.difficulty}): ${body.question.baseQuery}`,
            `Target Model (${target.displayName}) Round ${body.roundNumber} Prediction: "${targetRun.predictedClass}" (Top-1 Conf: ${targetRun.top1ConfidencePct ?? '—'}%)`,
            `Target Model Reasoning: "${targetRun.answerText}"`,
            'Critique the target model response: identify any flaw, blind spot, or missing NBA metric/CBA context, suggest what extra info should be added in the next round, and state your revised prediction + confidence adjustment (-50 to +50). Return strict JSON.',
          ].join('\n\n');

          const parsed = (await generateStructuredJson({
            modelId: targetModelId,
            systemInstruction:
              'You are a peer NBA analytics LLM critiquing another LLM to improve singular model accuracy in the next context round. Return strict JSON.',
            userPrompt,
            geminiSchema: ARENA_CRITIQUE_SCHEMA,
          })) as {
            critiqueText?: string;
            identifiedFlawOrGap?: string;
            suggestedContextAddition?: string;
            revisedTargetPrediction?: string;
            confidenceDeltaPct?: number;
          };

          return {
            id: `crit-${reviewer.id}-${target.id}-r${body.roundNumber}-${Date.now()}`,
            caseId: body.caseData.id,
            questionId: body.question.id,
            roundNumber: body.roundNumber,
            reviewerModelId: reviewer.id,
            targetModelId: target.id,
            critiqueText: String(parsed.critiqueText ?? ''),
            identifiedFlawOrGap: String(parsed.identifiedFlawOrGap ?? ''),
            suggestedContextAddition: String(
              parsed.suggestedContextAddition ?? ''
            ),
            revisedTargetPrediction: String(
              parsed.revisedTargetPrediction ?? ''
            ),
            confidenceDeltaPct: Number.isFinite(Number(parsed.confidenceDeltaPct))
              ? Math.round(Number(parsed.confidenceDeltaPct))
              : null,
          };
        })
      );

      const critiques: unknown[] = [];
      const errors: Array<{ pair: string; message: string }> = [];
      settled.forEach((outcome, idx) => {
        if (outcome.status === 'fulfilled') {
          critiques.push(outcome.value);
        } else {
          errors.push({
            pair: `${pairs[idx].reviewer.displayName} → ${pairs[idx].target.displayName}`,
            message:
              outcome.reason instanceof Error
                ? outcome.reason.message
                : 'Critique failed.',
          });
        }
      });

      if (critiques.length === 0 && errors.length > 0) {
        res.status(500).json({ error: errors[0].message, errors });
        return;
      }

      res.json({
        critiques,
        errors,
        latencyMs: Date.now() - started,
      });
    } catch (err: unknown) {
      res.status(500).json({
        error:
          err instanceof Error
            ? err.message
            : 'Failed to run cross-model critiques.',
      });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.join(ROOT_DIR, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`CourtLab server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error(err);
  process.exit(1);
});
