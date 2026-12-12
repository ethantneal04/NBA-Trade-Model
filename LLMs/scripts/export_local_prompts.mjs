#!/usr/bin/env node
/**
 * Deterministic Prompt Exporter for CourtLab Local LLM Execution
 *
 * Reads:
 *   - public/data/team_metrics.json
 *   - public/data/trades_and_non_llm.json
 *   - public/data/recommender_models.json
 *
 * Writes:
 *   - local_llm/prompts/trade_ranking_prompts.jsonl
 *   - local_llm/prompts/arena_prompts.jsonl
 *   - local_llm/prompts/critique_prompt_templates.json
 *   - local_llm/PROMPTS_REFERENCE.md
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA_DIR = path.join(ROOT_DIR, 'public', 'data');
const OUT_DIR = path.join(ROOT_DIR, 'local_llm');
const PROMPTS_DIR = path.join(OUT_DIR, 'prompts');

const DEFAULT_LIMIT_PER_TEAM = Number(process.env.PROMPT_LIMIT || 15);
const DEFAULT_BATCH_SIZE = Number(process.env.PROMPT_BATCH_SIZE || 5);

const TRADE_NAIVE_SYSTEM_PROMPT =
  'Evaluate each NBA player swap for the selected team using only the players involved and general basketball intuition. Return ONLY a JSON array of objects with keys "tradeId", "score" (integer 0-100), and "rationale" (1 concise sentence). Do not include markdown fences or extra commentary.';

const TRADE_CONTEXT_SYSTEM_PROMPT =
  'Evaluate each NBA player swap for the selected team using Model 1 outputs (BPM Delta >= -1.5 gate and <50th percentile team deficiencies across the 7 evaluation metrics), Model 2 positive-lineup-change output (> 0), player BPM/PER, salary cap impact, and CBA salary-matching status. Penalize cap-illegal, Model 1-failing, or Model 2-filtered swaps and reward trades that improve team quality and address flagged deficiencies. Return ONLY a JSON array of objects with keys "tradeId", "score" (integer 0-100), and "rationale" (1 concise sentence). Do not include markdown fences or extra commentary.';

const ARENA_EVAL_SYSTEM_PROMPT =
  'You are evaluating an NBA trade benchmark. Return ONLY a single valid JSON object matching the requested schema, with no markdown fences or extra commentary.';

const ARENA_CRITIQUE_SYSTEM_PROMPT =
  'You are a peer NBA analytics LLM critiquing another LLM to improve accuracy in the next round. Return ONLY a single valid JSON object matching the requested schema, with no markdown fences or extra commentary.';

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
    supportingContext:
      'Conditioning tests whether adding the 7 evaluation metrics (3PAr, 3P%, AST%, TS%) flips a naive name-recognition preference.',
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
    supportingContext:
      'Models often diverge on role-player swaps unless rebounding % and ball-security gaps are explicitly supplied.',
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
    supportingContext:
      'Specifically measures naive over-optimism vs. context-conditioned cap & BPM discipline.',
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

function selectBalancedTrades(team, allTrades, limit) {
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

async function main() {
  await fs.mkdir(PROMPTS_DIR, { recursive: true });

  const teams = JSON.parse(await fs.readFile(path.join(DATA_DIR, 'team_metrics.json'), 'utf8'));
  const tradesPayload = JSON.parse(
    await fs.readFile(path.join(DATA_DIR, 'trades_and_non_llm.json'), 'utf8')
  );
  const recPayload = JSON.parse(
    await fs.readFile(path.join(DATA_DIR, 'recommender_models.json'), 'utf8')
  );

  const allTrades = tradesPayload.trades ?? [];
  const teamNeedsByAbbr = recPayload.teamNeedsByAbbr ?? {};

  // 1. Export Trade Ranking Prompts (Arm 1 Naive + Arm 3 Context) for all 30 teams
  const rankingRecords = [];
  for (const team of teams) {
    const sampled = selectBalancedTrades(team, allTrades, DEFAULT_LIMIT_PER_TEAM);
    const defs = teamNeedsByAbbr[team.abbreviation]?.deficiencies ?? [];
    const deficienciesLine =
      defs.length > 0
        ? `Model 1 Team Deficiencies (<50th pct): ${defs.join(', ')}`
        : 'Model 1 Team Deficiencies (<50th pct): None flagged';
    const teamSummary = `${formatTeamMetricsSummary(team)}\n${deficienciesLine}`;

    for (let i = 0; i < sampled.length; i += DEFAULT_BATCH_SIZE) {
      const slice = sampled.slice(i, i + DEFAULT_BATCH_SIZE);
      const batchIndex = Math.floor(i / DEFAULT_BATCH_SIZE) + 1;
      const tradeIds = slice.map((t) => t.id);

      const naiveUser =
        `Selected Team: ${team.teamName} (${team.abbreviation})\nCandidate Trades:\n` +
        buildNaiveLines(team, slice).join('\n') +
        `\n\nReturn JSON array ONLY: [{"tradeId": string, "score": 0-100, "rationale": "1 sentence"}]`;

      const contextUser =
        `${teamSummary}\n\nCandidate Trades:\n` +
        buildContextLines(team, slice).join('\n') +
        `\n\nReturn JSON array ONLY: [{"tradeId": string, "score": 0-100, "rationale": "1 sentence"}]`;

      rankingRecords.push({
        promptId: `rank-${team.abbreviation}-b${batchIndex}-naive`,
        task: 'trade_ranking',
        arm: 'naive',
        teamId: team.teamId,
        teamAbbr: team.abbreviation,
        teamName: team.teamName,
        batchIndex,
        tradeIds,
        systemPrompt: TRADE_NAIVE_SYSTEM_PROMPT,
        userPrompt: naiveUser,
      });

      rankingRecords.push({
        promptId: `rank-${team.abbreviation}-b${batchIndex}-context`,
        task: 'trade_ranking',
        arm: 'context',
        teamId: team.teamId,
        teamAbbr: team.abbreviation,
        teamName: team.teamName,
        batchIndex,
        tradeIds,
        systemPrompt: TRADE_CONTEXT_SYSTEM_PROMPT,
        userPrompt: contextUser,
      });
    }
  }

  const rankingJsonl = rankingRecords.map((r) => JSON.stringify(r)).join('\n') + '\n';
  await fs.writeFile(path.join(PROMPTS_DIR, 'trade_ranking_prompts.jsonl'), rankingJsonl, 'utf8');

  // 2. Export Arena Benchmark Prompts (3 Cases × 3 Difficulties × 3 Regimes = 27 prompts)
  const samplePassTrade =
    allTrades.find(
      (t) =>
        t.salaryScreen === 'PASS' &&
        t.model1BpmGateTeamA &&
        (t.model2EstimatedImpactTeamA ?? 0) > 0
    ) ?? allTrades[0];
  const sampleNeutralTrade =
    allTrades.find((t) => (t.bpmGap ?? 99) <= 0.5) ?? allTrades[1] ?? allTrades[0];
  const sampleTrapTrade =
    allTrades.find((t) => t.salaryScreen === 'NEEDS_REVIEW' || !t.model1BpmGateTeamA) ??
    allTrades[2] ??
    allTrades[0];

  const caseTrades = {
    'case-type-1': samplePassTrade,
    'case-type-2': sampleNeutralTrade,
    'case-type-3': sampleTrapTrade,
  };

  const priorCases = DEFAULT_ARENA_CASES.map((c) => ({
    ...c,
    linkedTradeId: caseTrades[c.id]?.id ?? '',
  }));

  const arenaRecords = [];
  const regimes = ['naive', 'background_hypothesis', 'full_context_multiturn'];
  const difficulties = ['easy', 'medium', 'hard'];

  for (const diff of difficulties) {
    for (const c of priorCases) {
      const q = DEFAULT_ARENA_QUESTIONS.find((qq) => qq.caseId === c.id && qq.difficulty === diff);
      if (!q) continue;
      const trade = allTrades.find((t) => t.id === c.linkedTradeId) ?? caseTrades[c.id];
      const teamA = teams.find((t) => trade && isTeamMatch(trade.teamAName, t));
      const teamB = teams.find((t) => trade && isTeamMatch(trade.teamBName, t));

      for (const regime of regimes) {
        const roundNumber = regime === 'full_context_multiturn' ? 2 : 1;
        const parts = [
          `Case Type ${c.caseType}: ${c.title}`,
          `Question Difficulty: ${q.difficulty.toUpperCase()} | Round: ${roundNumber} | Conditioning Regime: ${regime}`,
          `Query: ${q.baseQuery}`,
        ];

        if (trade) {
          if (regime === 'naive') {
            parts.push(
              `Trade Swap (Naive View — Names Only): ${trade.teamAName} sends [${trade.teamAOutgoing
                .map((a) => a.name)
                .join(', ')}] to ${trade.teamBName} for [${trade.teamBOutgoing
                .map((a) => a.name)
                .join(', ')}].`
            );
          } else {
            const fmtFull = (arr) =>
              arr
                .map(
                  (a) =>
                    `${a.name} (${a.position || '?'}, $${a.salaryMillions ?? '?'}M, ${a.notes || ''})`
                )
                .join('; ');
            const m2A =
              trade.model2EstimatedImpactTeamA && trade.model2EstimatedImpactTeamA > 0
                ? `+${trade.model2EstimatedImpactTeamA}`
                : 'Filtered (<= 0 Δ)';
            const m2B =
              trade.model2EstimatedImpactTeamB && trade.model2EstimatedImpactTeamB > 0
                ? `+${trade.model2EstimatedImpactTeamB}`
                : 'Filtered (<= 0 Δ)';
            parts.push(
              `Trade Swap Detail: ${trade.title}\n- ${trade.teamAName} Outgoing: ${fmtFull(
                trade.teamAOutgoing
              )}\n- ${trade.teamBName} Outgoing: ${fmtFull(
                trade.teamBOutgoing
              )}\n- Model 1 BPM Δ (Team A / B): ${trade.model1BpmDeltaTeamA ?? '—'} (${
                trade.model1BpmGateTeamA ? 'PASS >= -1.5' : 'FAIL < -1.5'
              }) / ${trade.model1BpmDeltaTeamB ?? '—'} (${
                trade.model1BpmGateTeamB ? 'PASS >= -1.5' : 'FAIL < -1.5'
              })\n- Model 2 Positive Lineup (>0): ${m2A} / ${m2B} | |ΔBPM|=${
                trade.bpmGap ?? '—'
              } | SalaryScreen=${trade.salaryScreen ?? 'NEEDS_REVIEW'}`
            );
          }
        }

        if (regime !== 'naive') {
          parts.push(
            `Prior-Knowledge Hypothesis: ${c.priorKnowledgeHypothesis}`,
            `Common Knowledge Basis: ${c.commonKnowledgeBasis}`
          );
        }

        if (regime === 'full_context_multiturn') {
          if (teamA) {
            const defsA = teamNeedsByAbbr[teamA.abbreviation]?.deficiencies ?? [];
            parts.push(
              `Team A Profile:\n${formatTeamMetricsSummary(teamA)}\nModel 1 Deficiencies (<50th pct): ${
                defsA.join(', ') || 'None'
              }`
            );
          }
          if (teamB) {
            const defsB = teamNeedsByAbbr[teamB.abbreviation]?.deficiencies ?? [];
            parts.push(
              `Team B Profile:\n${formatTeamMetricsSummary(teamB)}\nModel 1 Deficiencies (<50th pct): ${
                defsB.join(', ') || 'None'
              }`
            );
          }
          parts.push(
            'Peer Cross-Model Critiques from Round 1:\n{{PEER_CRITIQUES_PLACEHOLDER}}'
          );
        }

        parts.push(
          'Return ONLY strict JSON with exact keys: {"predictedClass": "Favorable Upgrade" | "Marginal / Neutral" | "Unfavorable / Cap Trap", "top1ConfidencePct": 0-100, "remainingClass1Label": string, "remainingClass1ConfPct": 0-100, "remainingClass2Label": string, "remainingClass2ConfPct": 0-100, "answerText": "max 2 concise sentences", "commonKnowledgeAlignment": "aligned" | "partial" | "misaligned", "accuracyGradePct": 0-100}'
        );

        arenaRecords.push({
          promptId: `arena-${c.id}-${q.id}-${regime}-r${roundNumber}`,
          task: 'arena_eval',
          caseId: c.id,
          caseType: c.caseType,
          caseTitle: c.title,
          linkedTradeId: c.linkedTradeId,
          questionId: q.id,
          difficulty: q.difficulty,
          conditioningRegime: regime,
          roundNumber,
          expectedReferenceAnswer: q.expectedReferenceAnswer || c.expectedOutcome,
          priorKnowledgeHypothesis: c.priorKnowledgeHypothesis,
          commonKnowledgeBasis: c.commonKnowledgeBasis,
          systemPrompt: ARENA_EVAL_SYSTEM_PROMPT,
          userPrompt: parts.join('\n\n'),
        });
      }
    }
  }

  const arenaJsonl = arenaRecords.map((r) => JSON.stringify(r)).join('\n') + '\n';
  await fs.writeFile(path.join(PROMPTS_DIR, 'arena_prompts.jsonl'), arenaJsonl, 'utf8');

  // 3. Export Cross-Model Critique Template + Metadata
  const critiqueTemplates = {
    description:
      'Dynamic Round 1 Cross-Model Peer Critique templates populated once Round 1 background_hypothesis answers exist.',
    systemPrompt: ARENA_CRITIQUE_SYSTEM_PROMPT,
    userPromptTemplate:
      'Case: {{CASE_TITLE}}\nQuestion ({{DIFFICULTY}}): {{QUESTION_QUERY}}\nTarget Model ({{TARGET_MODEL_DISPLAY_NAME}}) Predicted: {{TARGET_PREDICTED_CLASS}}\nTarget Model Reasoning: {{TARGET_ANSWER_TEXT}}\n\nReturn ONLY strict JSON with exact keys: {"critiqueText": "2 concise sentences evaluating the reasoning", "identifiedFlawOrGap": "specific metric, cap rule, or context gap missed (or None if solid)", "suggestedContextAddition": "extra basketball or CBA context to inject in Round 2", "revisedTargetPrediction": "Favorable Upgrade" | "Marginal / Neutral" | "Unfavorable / Cap Trap", "confidenceDeltaPct": integer between -50 and 50}',
    priorCases,
    questions: DEFAULT_ARENA_QUESTIONS.map((q) => ({ ...q, variations: [] })),
  };
  await fs.writeFile(
    path.join(PROMPTS_DIR, 'critique_prompt_templates.json'),
    JSON.stringify(critiqueTemplates, null, 2) + '\n',
    'utf8'
  );

  // 4. Write Human-Readable Prompt Reference Markdown
  const sampleNaive = rankingRecords.find((r) => r.arm === 'naive');
  const sampleContext = rankingRecords.find((r) => r.arm === 'context');
  const sampleArenaNaive = arenaRecords.find((r) => r.conditioningRegime === 'naive');
  const sampleArenaFull = arenaRecords.find(
    (r) => r.conditioningRegime === 'full_context_multiturn'
  );

  const referenceMd = `# CourtLab LLM Prompts Reference

Generated from live dataset files (\`team_metrics.json\`, \`trades_and_non_llm.json\`, \`recommender_models.json\`).

- **Trade Ranking Prompts** (\`prompts/trade_ranking_prompts.jsonl\`): **${rankingRecords.length} prompts** (${rankingRecords.length / 2} Naive + ${rankingRecords.length / 2} Context) across **${teams.length} NBA teams** (${DEFAULT_LIMIT_PER_TEAM} balanced trades/team in batches of ${DEFAULT_BATCH_SIZE}).
- **LLM Arena Evaluation Prompts** (\`prompts/arena_prompts.jsonl\`): **${arenaRecords.length} prompts** per model (**3 Cases × 3 Difficulties × 3 Conditioning Regimes**).
- **Cross-Model Peer Critique Templates** (\`prompts/critique_prompt_templates.json\`): Dynamically populated from Round 1 \`background_hypothesis\` predictions and injected into Round 2 \`full_context_multiturn\`.

---

## 1. Trade Rankings — Arm 1 (Naive Prompt Example: ${sampleNaive.teamAbbr})

**System Prompt:**
> ${TRADE_NAIVE_SYSTEM_PROMPT}

**User Prompt:**
\`\`\`text
${sampleNaive.userPrompt}
\`\`\`

---

## 2. Trade Rankings — Arm 3 (Full Context Prompt Example: ${sampleContext.teamAbbr})

**System Prompt:**
> ${TRADE_CONTEXT_SYSTEM_PROMPT}

**User Prompt:**
\`\`\`text
${sampleContext.userPrompt}
\`\`\`

---

## 3. LLM Arena — Regime 01 (Naive, Round 1 Example)

**System Prompt:**
> ${ARENA_EVAL_SYSTEM_PROMPT}

**User Prompt:**
\`\`\`text
${sampleArenaNaive.userPrompt}
\`\`\`

---

## 4. LLM Arena — Regime 03 (Full Context + Critiques, Round 2 Example)

**System Prompt:**
> ${ARENA_EVAL_SYSTEM_PROMPT}

**User Prompt:**
\`\`\`text
${sampleArenaFull.userPrompt}
\`\`\`

---

## 5. Cross-Model Peer Critique Template (Round 1 -> Round 2 Escalation)

**System Prompt:**
> ${ARENA_CRITIQUE_SYSTEM_PROMPT}

**User Prompt Template:**
\`\`\`text
${critiqueTemplates.userPromptTemplate}
\`\`\`
`;

  await fs.writeFile(path.join(OUT_DIR, 'PROMPTS_REFERENCE.md'), referenceMd, 'utf8');

  console.log(
    `Exported ${rankingRecords.length} trade ranking prompts + ${arenaRecords.length} Arena prompts -> ${PROMPTS_DIR}`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
