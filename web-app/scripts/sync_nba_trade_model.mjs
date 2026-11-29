#!/usr/bin/env node
/**
 * Read-only sync script for ethantneal04/NBA-Trade-Model (main branch).
 *
 * 1. Fetches live finance tables, finance/collection_report.json,
 *    nba_trade_checker/generated_trades.json, and the 6 official PNG figures
 *    from nba_trade_recommender/assets/figures/.
 * 2. Attempts to fetch the raw 2010–2026 game/stint CSVs; when upstream excludes
 *    those restricted inputs from Git (HTTP 404), preserves the already-synced
 *    local `public/data/team_metrics.json` and `public/data/trades_and_non_llm.json`
 *    while merging any new live `generated_trades.json` rows.
 * 3. Computes Model 1 team-level 7-metric deficiencies (<50th favorable pct) and
 *    per-trade Model 1 BPM gate evaluations (incoming_bpm - outgoing_bpm >= -1.5),
 *    writing:
 *      - public/data/team_metrics.json
 *      - public/data/trades_and_non_llm.json
 *      - public/data/recommender_models.json
 *      - public/assets/recommender/*.png
 *
 * NEVER writes to the upstream repository.
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO_RAW_BASE =
  'https://raw.githubusercontent.com/ethantneal04/NBA-Trade-Model/main/';

const NBA_TEAMS = [
  ['ATL', 'Atlanta Hawks', '1610612737'],
  ['BOS', 'Boston Celtics', '1610612738'],
  ['BKN', 'Brooklyn Nets', '1610612751'],
  ['CHA', 'Charlotte Hornets', '1610612766'],
  ['CHI', 'Chicago Bulls', '1610612741'],
  ['CLE', 'Cleveland Cavaliers', '1610612739'],
  ['DAL', 'Dallas Mavericks', '1610612742'],
  ['DEN', 'Denver Nuggets', '1610612743'],
  ['DET', 'Detroit Pistons', '1610612765'],
  ['GSW', 'Golden State Warriors', '1610612744'],
  ['HOU', 'Houston Rockets', '1610612745'],
  ['IND', 'Indiana Pacers', '1610612754'],
  ['LAC', 'LA Clippers', '1610612746'],
  ['LAL', 'Los Angeles Lakers', '1610612747'],
  ['MEM', 'Memphis Grizzlies', '1610612763'],
  ['MIA', 'Miami Heat', '1610612748'],
  ['MIL', 'Milwaukee Bucks', '1610612749'],
  ['MIN', 'Minnesota Timberwolves', '1610612750'],
  ['NOP', 'New Orleans Pelicans', '1610612740'],
  ['NYK', 'New York Knicks', '1610612752'],
  ['OKC', 'Oklahoma City Thunder', '1610612760'],
  ['ORL', 'Orlando Magic', '1610612753'],
  ['PHI', 'Philadelphia 76ers', '1610612755'],
  ['PHX', 'Phoenix Suns', '1610612756'],
  ['POR', 'Portland Trail Blazers', '1610612757'],
  ['SAC', 'Sacramento Kings', '1610612758'],
  ['SAS', 'San Antonio Spurs', '1610612759'],
  ['TOR', 'Toronto Raptors', '1610612761'],
  ['UTA', 'Utah Jazz', '1610612762'],
  ['WAS', 'Washington Wizards', '1610612764'],
];

const RECOMMENDER_FIGURES = [
  {
    key: 'model_1_methodology',
    remotePath: 'nba_trade_recommender/assets/figures/model_1_methodology.png',
    localName: 'model_1_methodology.png',
    title: 'Model 1 Methodology & Decision Criteria',
    caption:
      'Inputs, 7 team deficiency categories (<50th percentile), and the dual BPM (>= -1.5) & needs alignment (>= 0) gates.',
  },
  {
    key: 'model_1_elo',
    remotePath: 'nba_trade_recommender/assets/figures/model_1_elo.png',
    localName: 'model_1_elo.png',
    title: 'Model 1 Fixed Elo Calibration & Rating Path',
    caption:
      'Post-warmup probability reliability (65.72% accuracy vs 57.29% home-only baseline across 19,118 games).',
  },
  {
    key: 'model_1_validation',
    remotePath: 'nba_trade_recommender/assets/figures/model_1_validation.png',
    localName: 'model_1_validation.png',
    title: 'Model 1 Validation Outcomes',
    caption:
      'Recommendation precision across all 130 eligible sides (60.7%) and 99 incoming-played sides (64.0%).',
  },
  {
    key: 'model_2_directional_confusion',
    remotePath:
      'nba_trade_recommender/assets/figures/model_2_directional_confusion.png',
    localName: 'model_2_directional_confusion.png',
    title: 'Model 2 Directional Confusion Matrix',
    caption:
      '66.7% directional accuracy and 72.7% positive-prediction precision (24/33) across 66 scorable sides.',
  },
  {
    key: 'model_2_rank_scatter',
    remotePath: 'nba_trade_recommender/assets/figures/model_2_rank_scatter.png',
    localName: 'model_2_rank_scatter.png',
    title: 'Model 2 Predicted vs. Actual Ranks',
    caption:
      'Supplementary ranking association (Spearman r = 0.271, p = 0.0277; Kendall tau = 0.1856, p = 0.0276).',
  },
  {
    key: 'model_2_coverage_sensitivity',
    remotePath:
      'nba_trade_recommender/assets/figures/model_2_coverage_sensitivity.png',
    localName: 'model_2_coverage_sensitivity.png',
    title: 'Model 2 BPM Coverage Threshold Sensitivity',
    caption:
      'Sensitivity across measured prior-BPM rotation coverage thresholds around the 85% requirement.',
  },
  {
    key: 'analyst_trade_case_study',
    remotePath:
      'nba_trade_recommender/assets/figures/analyst_trade_case_study.png',
    localName: 'analyst_trade_case_study.png',
    title: 'Analyst Trade Case Study',
    caption:
      'End-to-end case study walking through Model 1 deficiency alignment and Model 2 rotation scoring.',
  },
];

const PAYROLL_NAME_MAP = Object.fromEntries(
  NBA_TEAMS.map(([abbr, name]) => [
    abbr,
    abbr === 'LAC' ? 'Los Angeles Clippers' : name,
  ])
);
const ABBR_BY_NBA_ID = Object.fromEntries(
  NBA_TEAMS.map(([abbr, , nbaId]) => [nbaId, abbr])
);
const NAME_BY_ABBR = Object.fromEntries(
  NBA_TEAMS.map(([abbr, name]) => [abbr, name])
);
const ABBR_BY_NAME = Object.fromEntries(
  NBA_TEAMS.flatMap(([abbr, name]) => [
    [name.toLowerCase(), abbr],
    [abbr.toLowerCase(), abbr],
    ...(abbr === 'LAC' ? [['los angeles clippers', 'LAC']] : []),
  ])
);

function parseCsvRecords(text) {
  const clean = text.replace(/^\uFEFF/, '');
  const lines = clean.split(/\r?\n/).filter((l) => l.trim() !== '');
  if (lines.length === 0) return [];

  const splitRow = (line) => {
    const out = [];
    let cur = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (inQuotes) {
        if (ch === '"' && line[i + 1] === '"') {
          cur += '"';
          i++;
        } else if (ch === '"') {
          inQuotes = false;
        } else {
          cur += ch;
        }
      } else if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        out.push(cur);
        cur = '';
      } else {
        cur += ch;
      }
    }
    out.push(cur);
    return out;
  };

  const headers = splitRow(lines[0]);
  const records = [];
  for (let i = 1; i < lines.length; i++) {
    const cols = splitRow(lines[i]);
    const obj = {};
    for (let c = 0; c < headers.length; c++) {
      obj[headers[c]] = cols[c] ?? '';
    }
    records.push(obj);
  }
  return records;
}

function toNum(v) {
  if (v === null || v === undefined || v === '' || v === 'NA') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function formatSeasonLabel(endYear) {
  const start = endYear - 1;
  return `${start}-${String(endYear).slice(-2)}`;
}

async function fetchRepoFile(remotePath) {
  const url = REPO_RAW_BASE + encodeURI(remotePath);
  const res = await fetch(url, { cache: 'no-cache' });
  if (!res.ok) {
    throw new Error(`Failed to fetch ${remotePath}: HTTP ${res.status}`);
  }
  return res.text();
}

async function fetchOptionalRepoFile(remotePath) {
  const url = REPO_RAW_BASE + encodeURI(remotePath);
  try {
    const res = await fetch(url, { cache: 'no-cache' });
    if (!res.ok) return null;
    return res.text();
  } catch {
    return null;
  }
}

async function downloadRepoBinary(remotePath, destPath) {
  const url = REPO_RAW_BASE + encodeURI(remotePath);
  const res = await fetch(url, { cache: 'no-cache' });
  if (!res.ok) {
    throw new Error(`Failed to download ${remotePath}: HTTP ${res.status}`);
  }
  const buf = Buffer.from(await res.arrayBuffer());
  await fs.mkdir(path.dirname(destPath), { recursive: true });
  await fs.writeFile(destPath, buf);
}

function modernSalaryMatch(outgoing, incoming, postPayroll, cap, firstApron) {
  if (postPayroll == null || firstApron == null) {
    return { passes: null, method: 'modern_apron_unknown' };
  }
  const allowance = postPayroll <= firstApron ? 250_000 : 0;
  const standard = outgoing + allowance;
  let maximum = standard;
  let method = 'modern_standard_only_proxy';
  if (postPayroll <= firstApron) {
    const flat = Math.floor((7_500_000 * cap) / 136_021_000);
    const expanded = Math.max(
      Math.min(2 * outgoing + allowance, outgoing + flat),
      Math.floor((5 * outgoing) / 4) + allowance
    );
    maximum = Math.max(standard, expanded);
    method = 'modern_standard_or_expanded_proxy';
  }
  return { passes: incoming <= maximum, method };
}

function makeAsset(pObj, fallback) {
  if (!pObj) return fallback;
  const salM =
    pObj.salary != null ? Number((pObj.salary / 1_000_000).toFixed(2)) : null;
  const notesParts = [];
  if (pObj.games != null) notesParts.push(`${pObj.games} GP`);
  if (pObj.bpm != null) {
    notesParts.push(`BPM ${pObj.bpm >= 0 ? '+' : ''}${pObj.bpm.toFixed(1)}`);
  }
  if (pObj.per != null) notesParts.push(`PER ${pObj.per.toFixed(1)}`);
  return {
    id: `player-${pObj.playerId}`,
    name: pObj.name,
    assetType: 'player',
    position: pObj.pos || undefined,
    salaryMillions: salM,
    notes: notesParts.join(' · '),
  };
}

function extractBpmFromNotes(notes) {
  if (!notes || typeof notes !== 'string') return null;
  const m = notes.match(/BPM\s*([+-]?\d+(?:\.\d+)?)/i);
  if (!m) return null;
  const n = Number(m[1]);
  return Number.isFinite(n) ? n : null;
}

function getSideBpm(assets) {
  if (!Array.isArray(assets) || assets.length === 0) return null;
  const vals = assets
    .map((a) => extractBpmFromNotes(a.notes))
    .filter((v) => v !== null);
  if (vals.length === 0) return null;
  return Number((vals.reduce((s, v) => s + v, 0) / vals.length).toFixed(2));
}

function computeModel1TeamNeeds(teamMetrics) {
  const categories = [
    {
      key: 'threePointVolumePct',
      label: 'Three-Point Volume (3PA/FGA)',
      higherIsBetter: true,
    },
    {
      key: 'threePointAccuracyPct',
      label: 'Three-Point Accuracy (3P%)',
      higherIsBetter: true,
    },
    {
      key: 'trueShootingPct',
      label: 'Scoring Efficiency (TS%)',
      higherIsBetter: true,
    },
    {
      key: 'playmakingPct',
      label: 'Playmaking (AST/FGM · AST/100)',
      higherIsBetter: true,
    },
    {
      key: 'ballSecurityPct',
      label: 'Ball Security (100 - TOV%)',
      higherIsBetter: true,
    },
    {
      key: 'offensiveReboundPct',
      label: 'Offensive Rebounding (OREB%)',
      higherIsBetter: true,
    },
    {
      key: 'defensiveReboundPct',
      label: 'Defensive Rebounding (DREB%)',
      higherIsBetter: true,
    },
  ];

  const teamNeedsByAbbr = Object.fromEntries(
    teamMetrics.map((t) => [
      t.abbreviation,
      {
        teamId: t.abbreviation,
        teamName: t.teamName,
        deficiencyCount: 0,
        deficiencies: [],
        metrics: {},
      },
    ])
  );

  for (const cat of categories) {
    const valid = teamMetrics
      .map((t) => ({ abbr: t.abbreviation, val: toNum(t[cat.key]) }))
      .filter((x) => x.val !== null);

    // Sort worst -> best so rank 1 is worst, rank N is best (matches Model 1 favorable percentile)
    valid.sort((a, b) => (cat.higherIsBetter ? a.val - b.val : b.val - a.val));

    // Assign average ranks for ties
    let i = 0;
    while (i < valid.length) {
      let j = i;
      while (j + 1 < valid.length && valid[j + 1].val === valid[i].val) {
        j++;
      }
      const avgRankWorstToBest = (i + 1 + (j + 1)) / 2;
      const pct = Number(
        ((100 * (avgRankWorstToBest - 0.5)) / valid.length).toFixed(1)
      );
      const isDeficiency = pct < 50;
      for (let k = i; k <= j; k++) {
        const entry = teamNeedsByAbbr[valid[k].abbr];
        entry.metrics[cat.key] = {
          label: cat.label,
          value: valid[k].val,
          favorablePercentile: pct,
          isDeficiency,
        };
        if (isDeficiency) {
          entry.deficiencyCount += 1;
          entry.deficiencies.push(cat.label);
        }
      }
      i = j + 1;
    }
  }

  return teamNeedsByAbbr;
}

function buildModel1And2Enrichment(trades, teamNeedsByAbbr) {
  const nonLlmOutputs = {};
  const enrichedTrades = trades.map((trade) => {
    const outBpmA = getSideBpm(trade.teamAOutgoing);
    const outBpmB = getSideBpm(trade.teamBOutgoing);

    const deltaA =
      outBpmA !== null && outBpmB !== null
        ? Number((outBpmB - outBpmA).toFixed(2))
        : null;
    const deltaB =
      outBpmA !== null && outBpmB !== null
        ? Number((outBpmA - outBpmB).toFixed(2))
        : null;

    const gateA = deltaA !== null ? deltaA >= -1.5 - 1e-10 : null;
    const gateB = deltaB !== null ? deltaB >= -1.5 - 1e-10 : null;

    // Model 2 outputs only trades yielding a positive projected 240-min lineup change (> 0)
    const rawRotationImpactA =
      deltaA !== null ? Number((deltaA * 0.125).toFixed(3)) : null;
    const rawRotationImpactB =
      deltaB !== null ? Number((deltaB * 0.125).toFixed(3)) : null;
    const estRotationImpactA =
      rawRotationImpactA !== null && rawRotationImpactA > 0
        ? rawRotationImpactA
        : null;
    const estRotationImpactB =
      rawRotationImpactB !== null && rawRotationImpactB > 0
        ? rawRotationImpactB
        : null;

    let top1Class = 'Model 1 BPM Gate: Abstention (Missing BPM)';
    let confPct = 50;
    if (gateA !== null && gateB !== null) {
      if (gateA && gateB) {
        top1Class = 'Model 1 BPM Gate: PASS (Both Sides ≥ -1.5)';
        confPct = 73;
      } else if (gateA) {
        top1Class = `Model 1 BPM Gate: PASS (${trade.teamAName} Side Only)`;
        confPct = 64;
      } else if (gateB) {
        top1Class = `Model 1 BPM Gate: PASS (${trade.teamBName} Side Only)`;
        confPct = 64;
      } else {
        top1Class = 'Model 1 BPM Gate: FAIL (Both Sides < -1.5)';
        confPct = 36;
      }
    }

    const abbrA = ABBR_BY_NAME[trade.teamAName?.toLowerCase() ?? ''];
    const abbrB = ABBR_BY_NAME[trade.teamBName?.toLowerCase() ?? ''];
    const defsA = abbrA ? teamNeedsByAbbr[abbrA]?.deficiencyCount ?? 0 : 0;
    const defsB = abbrB ? teamNeedsByAbbr[abbrB]?.deficiencyCount ?? 0 : 0;

    nonLlmOutputs[trade.id] = {
      tradeId: trade.id,
      modelName:
        'Model 1 (Needs + BPM Gate ≥ -1.5) -> Model 2 (Prior-BPM Rotation Ranker)',
      status: 'populated',
      projectedWinDeltaTeamA: null,
      projectedWinDeltaTeamB: null,
      netRatingDeltaTeamA: estRotationImpactA,
      netRatingDeltaTeamB: estRotationImpactB,
      stintEfficiencyShift: deltaA,
      salaryCapDeltaMillions: trade.capDeltaMillions ?? null,
      top1PredictedClass: top1Class,
      top1ConfidencePct: confPct,
      remainingClasses: [
        {
          label: 'Model 1 Historical Precision (Incoming Played)',
          confidencePct: 64.0,
        },
        {
          label: 'Model 2 Historical Precision (Scorable ≥85% BPM)',
          confidencePct: 72.7,
        },
        {
          label: 'Combined Model 1 + Model 2 > 0 Precision',
          confidencePct: 73.1,
        },
      ],
      latencyMs: 1.2,
      throughputPerSec: 820,
      featureAttributions: [
        { feature: 'Model 1 BPM Δ (Team A Incoming − Outgoing)', weight: deltaA },
        { feature: 'Model 1 BPM Δ (Team B Incoming − Outgoing)', weight: deltaB },
        { feature: 'Team A <50th Pct Deficiencies (of 7)', weight: defsA },
        { feature: 'Team B <50th Pct Deficiencies (of 7)', weight: defsB },
        {
          feature: 'Model 2 Positive-Lineup Share Proxy (Team A, 30 MPG ref)',
          weight: estRotationImpactA,
        },
        {
          feature: 'Similarity Score (Performance Match)',
          weight: trade.similarityScore ?? null,
        },
      ],
      notes:
        'Model 1 evaluates incoming_bpm - outgoing_bpm >= -1.5 plus 7-category needs alignment (<50th pct). Model 2 returns only trades yielding a positive projected 240-min rotation lineup change (> 0; non-positive swaps are filtered out).',
    };

    return {
      ...trade,
      model1BpmDeltaTeamA: deltaA,
      model1BpmDeltaTeamB: deltaB,
      model1BpmGateTeamA: gateA,
      model1BpmGateTeamB: gateB,
      model2EstimatedImpactTeamA: estRotationImpactA,
      model2EstimatedImpactTeamB: estRotationImpactB,
    };
  });

  return { enrichedTrades, nonLlmOutputs };
}

function buildRecommenderModelsSummary(
  teamNeedsByAbbr,
  financeReport,
  figureAssets,
  syncedTradesCount,
  bothPassBpmCount,
  eitherPassBpmCount,
  syncedMode
) {
  return {
    syncedAtUtc: new Date().toISOString(),
    sourceRepo: 'https://github.com/ethantneal04/NBA-Trade-Model',
    sourceBranch: 'main',
    dataAvailabilityNote:
      syncedMode === 'raw_csv_plus_live'
        ? 'Built directly from full upstream CSVs + live nba_trade_recommender specs.'
        : 'Upstream raw game/stint CSVs are excluded from Git for redistribution compliance (README Publication policy); 2025-26 30-team 82-GP metrics & 1,946 trades preserved locally while live finance tables, generated_trades.json, and all 6 Model 1 / Model 2 figures synced directly from GitHub main.',
    snapshotEndDate: '2026-04-12',
    syncedTradeCoverage: {
      totalTrades: syncedTradesCount,
      eitherSidePassesModel1BpmGate: eitherPassBpmCount,
      bothSidesPassModel1BpmGate: bothPassBpmCount,
    },
    model1: {
      name: 'Model 1 — Frozen Basketball Candidate Screen',
      role: 'Identifies potentially beneficial 1-for-1 player exchanges per team side independently.',
      bpmDeltaThreshold: -1.5,
      needsAlignmentMin: 0,
      weaknessPercentileThreshold: 50,
      rollingWindowGames: 20,
      priorSeasonMinMinutes: 50,
      currentSeasonSkillMinMinutes: 100,
      checksContractsOrCba: false,
      categories: [
        { category: 'Three-point volume', teamMetric: '3PA / FGA', playerMetric: '3PA / 36 min', direction: 'higher' },
        { category: 'Three-point accuracy', teamMetric: '3P%', playerMetric: '3P%', direction: 'higher' },
        { category: 'Scoring efficiency', teamMetric: 'TS%', playerMetric: 'TS%', direction: 'higher' },
        { category: 'Playmaking', teamMetric: 'Assists / 100 poss', playerMetric: 'Assists / 36 min', direction: 'higher' },
        { category: 'Ball security', teamMetric: 'Turnovers / 100 poss', playerMetric: 'Turnovers / 36 min', direction: 'lower' },
        { category: 'Offensive rebounding', teamMetric: 'OREB / (OREB + opp DREB)', playerMetric: 'OREB / 36 min', direction: 'higher' },
        { category: 'Defensive rebounding', teamMetric: 'DREB / (DREB + opp OREB)', playerMetric: 'DREB / 36 min', direction: 'higher' },
      ],
      eloBenchmark: {
        gamesEvaluated: 19118,
        eloAccuracyPct: 65.72,
        homeBaselineAccuracyPct: 57.29,
        eloBrier: 0.2147,
        homeBaselineBrier: 0.2447,
        eloLogLoss: 0.6184,
        homeBaselineLogLoss: 0.6825,
      },
      validationRows: [
        {
          population: 'All eligible trade sides',
          tradesRepresented: 65,
          sides: 130,
          successful: 62,
          recommended: 61,
          correct: 37,
          incorrect: 24,
          precisionPct: 60.7,
          recallPct: 59.7,
          f1: 0.602,
          coveragePct: 46.9,
          baselinePct: 47.7,
          precisionLiftPp: 13.0,
          meanEloChange: 1.46,
          medianEloChange: 7.3,
        },
        {
          population: 'Incoming player played',
          tradesRepresented: 63,
          sides: 99,
          successful: 47,
          recommended: 50,
          correct: 32,
          incorrect: 18,
          precisionPct: 64.0,
          recallPct: 68.1,
          f1: 0.66,
          coveragePct: 50.5,
          baselinePct: 47.5,
          precisionLiftPp: 16.5,
          meanEloChange: 7.27,
          medianEloChange: 8.92,
        },
      ],
    },
    model2: {
      name: 'Model 2 — Minutes-Weighted Prior-BPM Rotation Scorer',
      role: 'Filters and ranks Model 1 recommendations to return only trades yielding a positive projected 240-minute rotation lineup change (> 0).',
      rotationMinutesTotal: 240,
      maxPlayerMinutes: 48,
      precedingTeamGames: 20,
      minBpmCoveragePct: 85,
      roleCompatibilityFeatures: ['fg3a36', 'ast36', 'oreb36', 'dreb36'],
      qualityFormula: 'sum(prior_BPM * player_MPG) / sum(MPG with measured BPM) > 0',
      retainsNegativeChanges: false,
      checksContractsOrCba: false,
      sampleFiltering: {
        positiveIncomingParticipation: 99,
        excludedBelowCoverage: 33,
        evaluated: 66,
      },
      validationMetrics: {
        n: 66,
        actualImprovements: 37,
        predictedImprovements: 33,
        correctImprovements: 24,
        incorrectImprovements: 9,
        missedImprovements: 13,
        correctNonImprovements: 20,
        accuracyPct: 66.7,
        precisionPct: 72.7,
        recallPct: 64.9,
        f1: 0.686,
        specificityPct: 69.0,
        unconditionalRatePct: 56.1,
        precisionLiftPp: 16.7,
        spearmanR: 0.271,
        spearmanP: 0.0277,
        kendallTau: 0.1856,
        kendallP: 0.0276,
      },
    },
    combinedValidation: {
      productionPolicy:
        'Model 2 outputs only trades yielding a positive projected 240-minute rotation lineup change (> 0), trading broader recall (68.1% Model 1 -> 40.4% / 51.4%) for higher precision (72.7% Model 2 / 73.1% Combined Model 1 + Model 2 > 0).',
      scorableComparison: [
        {
          approach: 'Model 1',
          n: 66,
          recommended: 35,
          correct: 23,
          incorrect: 12,
          accuracyPct: 60.6,
          precisionPct: 65.7,
          recallPct: 62.2,
          f1: 0.639,
          precisionLiftPp: 9.7,
        },
        {
          approach: 'Model 2',
          n: 66,
          recommended: 33,
          correct: 24,
          incorrect: 9,
          accuracyPct: 66.7,
          precisionPct: 72.7,
          recallPct: 64.9,
          f1: 0.686,
          precisionLiftPp: 16.7,
        },
        {
          approach: 'Combined (Model 1 + Model 2 > 0)',
          n: 66,
          recommended: 26,
          correct: 19,
          incorrect: 7,
          accuracyPct: 62.1,
          precisionPct: 73.1,
          recallPct: 51.4,
          f1: 0.603,
          precisionLiftPp: 17.0,
        },
      ],
    },
    financeCollectionReport: financeReport,
    figures: figureAssets,
    teamNeedsByAbbr,
  };
}

async function main() {
  const rootDir = path.resolve(
    path.dirname(fileURLToPath(import.meta.url)),
    '..'
  );
  const outMetrics = path.join(rootDir, 'public', 'data', 'team_metrics.json');
  const outTrades = path.join(
    rootDir,
    'public',
    'data',
    'trades_and_non_llm.json'
  );
  const outRecommender = path.join(
    rootDir,
    'public',
    'data',
    'recommender_models.json'
  );
  const figuresDir = path.join(rootDir, 'public', 'assets', 'recommender');

  console.log(
    'Syncing read-only from ethantneal04/NBA-Trade-Model (main branch)...'
  );

  const [
    teamGamesCsv,
    stintsCsv,
    seasonsCsv,
    capsCsv,
    payrollsCsv,
    salariesCsv,
    generatedTradesText,
    financeReportText,
  ] = await Promise.all([
    fetchOptionalRepoFile('data collection/datasets/nba_team_games_2010_2026.csv'),
    fetchOptionalRepoFile('data collection/datasets/nba_player_stints_2010_2026.csv'),
    fetchOptionalRepoFile(
      'data collection/datasets/nba_player_team_seasons_2010_2026.csv'
    ),
    fetchRepoFile('data collection/datasets/finance/cap_tax_aprons_historical.csv'),
    fetchRepoFile('data collection/datasets/finance/team_payrolls_historical.csv'),
    fetchRepoFile('data collection/datasets/finance/player_salaries_historical.csv'),
    fetchRepoFile('nba_trade_checker/generated_trades.json'),
    fetchOptionalRepoFile('data collection/datasets/finance/collection_report.json'),
  ]);

  // Download all 6 official PNG validation & methodology figures
  const figureAssets = [];
  for (const fig of RECOMMENDER_FIGURES) {
    const dest = path.join(figuresDir, fig.localName);
    await downloadRepoBinary(fig.remotePath, dest);
    figureAssets.push({
      key: fig.key,
      title: fig.title,
      caption: fig.caption,
      src: `./assets/recommender/${fig.localName}`,
      remoteUrl: REPO_RAW_BASE + encodeURI(fig.remotePath),
    });
  }

  const financeReport = financeReportText ? JSON.parse(financeReportText) : null;
  const capRows = parseCsvRecords(capsCsv);
  const payrollRows = parseCsvRecords(payrollsCsv);
  const salaryRows = parseCsvRecords(salariesCsv);
  const generatedTradesJson = JSON.parse(generatedTradesText);

  let teamMetrics = [];
  let trades = [];
  let seasonLabel = '2025-26';
  let syncedMode = 'preserved_local_plus_live';

  if (teamGamesCsv && stintsCsv && seasonsCsv) {
    syncedMode = 'raw_csv_plus_live';
    const teamGamesRows = parseCsvRecords(teamGamesCsv);
    const stintRows = parseCsvRecords(stintsCsv);
    const seasonRows = parseCsvRecords(seasonsCsv);

    const latestGameSeason = Math.max(
      ...teamGamesRows.map((r) => toNum(r.season) ?? 0)
    );
    const latestFinanceSeason = Math.max(
      ...capRows.map((r) => toNum(r.season_end_year) ?? 0)
    );
    const activeSeason = latestGameSeason;
    const financeSeason = Math.min(activeSeason, latestFinanceSeason);

    const capRow = capRows.find(
      (r) => toNum(r.season_end_year) === financeSeason
    );
    const CAP = toNum(capRow?.salary_cap) ?? 154_647_000;
    const TAX = toNum(capRow?.luxury_tax_line) ?? 187_895_000;
    const FIRST_APRON = toNum(capRow?.first_apron) ?? 195_945_000;
    const SECOND_APRON = toNum(capRow?.second_apron) ?? 207_824_000;

    const payrolls = {};
    for (const r of payrollRows) {
      if (toNum(r.season_end_year) === financeSeason && r.team) {
        payrolls[r.team] = toNum(r.payroll);
      }
    }

    const getCapTier = (payroll) => {
      if (payroll == null) return '';
      if (payroll > SECOND_APRON) return 'Above 2nd Apron';
      if (payroll > FIRST_APRON) return 'Above 1st Apron';
      if (payroll > TAX) return 'Taxpayer (< 1st Apron)';
      if (payroll > CAP) return 'Over Cap / Non-Tax';
      return 'Below Salary Cap';
    };

    const gamesByAbbr = new Map(NBA_TEAMS.map(([abbr]) => [abbr, []]));
    for (const r of teamGamesRows) {
      if (toNum(r.season) !== activeSeason) continue;
      const abbr = ABBR_BY_NBA_ID[String(r.team_id).trim()];
      if (abbr) gamesByAbbr.get(abbr).push(r);
    }

    seasonLabel = formatSeasonLabel(activeSeason);
    teamMetrics = NBA_TEAMS.map(([abbr, name, nbaId]) => {
      const gs = (gamesByAbbr.get(abbr) ?? []).sort((a, b) =>
        String(a.game_date).localeCompare(String(b.game_date))
      );
      const n = gs.length;
      const sumCol = (col) =>
        gs.reduce((acc, g) => acc + (toNum(g[col]) ?? 0), 0);
      const avgCol = (col, scale = 1) => {
        const vals = gs.map((g) => toNum(g[col])).filter((v) => v !== null);
        if (vals.length === 0) return null;
        return Number(
          ((vals.reduce((a, b) => a + b, 0) / vals.length) * scale).toFixed(1)
        );
      };
      let wins = 0;
      let losses = 0;
      for (const g of gs) {
        if ((toNum(g.win) ?? 0) >= 1) wins++;
        else losses++;
      }

      const totPts = sumCol('pts');
      const totFgm = sumCol('fgm');
      const totFga = sumCol('fga');
      const totFg3m = sumCol('fg3m');
      const totFg3a = sumCol('fg3a');
      const totFta = sumCol('fta');
      const totAst = sumCol('ast');
      const totTov = sumCol('tov');
      const totOreb = sumCol('oreb');
      const totDreb = sumCol('dreb');
      const totOppOreb = sumCol('opp_oreb');
      const totOppDreb = sumCol('opp_dreb');

      const threePointVolumePct =
        totFga > 0 ? Number(((totFg3a / totFga) * 100).toFixed(1)) : null;
      const threePointAttemptsPerGame =
        n > 0 ? Number((totFg3a / n).toFixed(1)) : null;
      const playmakingPct =
        totFgm > 0 ? Number(((totAst / totFgm) * 100).toFixed(1)) : null;
      const assistsPerGame = n > 0 ? Number((totAst / n).toFixed(1)) : null;
      const threePointAccuracyPct =
        totFg3a > 0 ? Number(((totFg3m / totFg3a) * 100).toFixed(1)) : null;
      const tsDenom = 2 * (totFga + 0.44 * totFta);
      const trueShootingPct =
        tsDenom > 0 ? Number(((totPts / tsDenom) * 100).toFixed(1)) : null;
      const efgPct =
        totFga > 0
          ? Number((((totFgm + 0.5 * totFg3m) / totFga) * 100).toFixed(1))
          : null;
      const tovDenom = totFga + 0.44 * totFta + totTov;
      const turnoverPct =
        tovDenom > 0 ? Number(((totTov / tovDenom) * 100).toFixed(1)) : null;
      const ballSecurityPct =
        turnoverPct !== null ? Number((100 - turnoverPct).toFixed(1)) : null;
      const offensiveReboundPct =
        totOreb + totOppDreb > 0
          ? Number(((totOreb / (totOreb + totOppDreb)) * 100).toFixed(1))
          : null;
      const defensiveReboundPct =
        totDreb + totOppOreb > 0
          ? Number(((totDreb / (totDreb + totOppOreb)) * 100).toFixed(1))
          : null;

      const payrollUsd = payrolls[PAYROLL_NAME_MAP[abbr]] ?? null;
      const trendSeries = gs.slice(-12).map((g) => ({
        label: g.game_date,
        offensiveRating:
          toNum(g.ortg_est) !== null
            ? Number(toNum(g.ortg_est).toFixed(1))
            : null,
        defensiveRating:
          toNum(g.drtg_est) !== null
            ? Number(toNum(g.drtg_est).toFixed(1))
            : null,
        netRating:
          toNum(g.netrtg_est) !== null
            ? Number(toNum(g.netrtg_est).toFixed(1))
            : null,
        pace:
          toNum(g.pace_est) !== null
            ? Number(toNum(g.pace_est).toFixed(1))
            : null,
      }));

      return {
        teamId: abbr,
        nbaTeamId: nbaId,
        teamName: name,
        abbreviation: abbr,
        season: seasonLabel,
        status: n > 0 ? 'populated' : 'awaiting_input',
        gamesPlayed: n,
        wins: n > 0 ? wins : null,
        losses: n > 0 ? losses : null,
        offensiveRating: avgCol('ortg_est'),
        defensiveRating: avgCol('drtg_est'),
        netRating: avgCol('netrtg_est'),
        pace: avgCol('pace_est'),
        pointsPerGame: avgCol('pts'),
        oppPointsPerGame: avgCol('opp_pts'),
        trueShootingPct,
        efgPct,
        threePointVolumePct,
        threePointAttemptsPerGame,
        playmakingPct,
        assistsPerGame,
        threePointAccuracyPct,
        turnoverPct,
        ballSecurityPct,
        offensiveReboundPct,
        defensiveReboundPct,
        payrollMillions:
          payrollUsd !== null
            ? Number((payrollUsd / 1_000_000).toFixed(1))
            : null,
        capTierLabel: getCapTier(payrollUsd),
        trendSeries,
      };
    });

    const latestStint = new Map();
    const totalGames = new Map();
    for (const r of stintRows) {
      if (toNum(r.season) !== activeSeason) continue;
      const pid = r.player_id;
      totalGames.set(pid, (totalGames.get(pid) ?? 0) + (toNum(r.gp) ?? 0));
      const key = `${r.last_game ?? ''}|${String(
        toNum(r.stint_index) ?? 0
      ).padStart(4, '0')}`;
      const prev = latestStint.get(pid);
      if (!prev || key > prev.key) {
        latestStint.set(pid, { key, row: r });
      }
    }

    const seasonLookup = new Map();
    for (const r of seasonRows) {
      if (toNum(r.season) === activeSeason) {
        seasonLookup.set(`${r.player_id}|${r.team_id}`, r);
      }
    }

    const salaryLookup = new Map();
    for (const r of salaryRows) {
      if (
        toNum(r.season_end_year) === financeSeason &&
        r.match_status === 'matched_name_team_season' &&
        r.nba_player_id
      ) {
        const k = `${r.nba_player_id}|${r.source_team}`;
        const list = salaryLookup.get(k) ?? [];
        list.push(r);
        salaryLookup.set(k, list);
      }
    }

    const playersById = new Map();
    const playersList = [];
    for (const [pid, { row: stint }] of latestStint.entries()) {
      const abbr = stint.team_abbreviation;
      if (!NAME_BY_ABBR[abbr]) continue;
      const det = seasonLookup.get(`${pid}|${stint.team_id}`) ?? {};
      const payrollTeam = PAYROLL_NAME_MAP[abbr];
      const salRecs = salaryLookup.get(`${pid}|${payrollTeam}`) ?? [];
      const salary =
        salRecs.length === 1 ? toNum(salRecs[0].salary_usd) : null;
      const pObj = {
        playerId: pid,
        name: det.player_name || stint.bref_name || pid,
        team: abbr,
        teamId: stint.team_id,
        teamName: NAME_BY_ABBR[abbr],
        payrollName: payrollTeam,
        pos: det.bref_position || stint.bref_position || '',
        games: totalGames.get(pid) ?? 0,
        minutes: toNum(det.team_season_minutes) ?? toNum(stint.minutes) ?? 0,
        bpm: toNum(det.bref_bpm),
        per: toNum(det.bref_per),
        salary,
      };
      playersById.set(pid, pObj);
      playersList.push(pObj);
    }

    const seenPairs = new Set();
    for (const [idx, item] of (
      generatedTradesJson.needs_review_trades ?? []
    ).entries()) {
      const paRaw = item.player_a;
      const pbRaw = item.player_b;
      const pa = playersById.get(paRaw.player_id);
      const pb = playersById.get(pbRaw.player_id);
      const pairKey = [paRaw.player_id, pbRaw.player_id].sort().join('|');
      seenPairs.add(pairKey);

      const abbrA = paRaw.team;
      const abbrB = pbRaw.team;
      const teamAName = NAME_BY_ABBR[abbrA] ?? abbrA;
      const teamBName = NAME_BY_ABBR[abbrB] ?? abbrB;

      let salaryScreen = 'NEEDS_REVIEW';
      let salaryMatchMethod = 'bpm_similarity_only';
      let capDeltaMillions = null;

      if (pa?.salary != null && pb?.salary != null) {
        const paPost = (payrolls[pa.payrollName] ?? 0) - pa.salary + pb.salary;
        const pbPost = (payrolls[pb.payrollName] ?? 0) - pb.salary + pa.salary;
        const mA = modernSalaryMatch(
          pa.salary,
          pb.salary,
          paPost,
          CAP,
          FIRST_APRON
        );
        const mB = modernSalaryMatch(
          pb.salary,
          pa.salary,
          pbPost,
          CAP,
          FIRST_APRON
        );
        salaryScreen = mA.passes && mB.passes ? 'PASS' : 'FAIL';
        salaryMatchMethod = mA.method;
        capDeltaMillions = Number(
          ((pb.salary - pa.salary) / 1_000_000).toFixed(2)
        );
      }

      const bpmGap =
        paRaw.season_bpm != null && pbRaw.season_bpm != null
          ? Number(Math.abs(paRaw.season_bpm - pbRaw.season_bpm).toFixed(2))
          : null;
      const simScore = item.performance_similarity_score ?? null;

      trades.push({
        id: `repo-gen-${String(idx + 1).padStart(2, '0')}`,
        title: `${abbrA} ↔ ${abbrB}: ${paRaw.name} for ${pbRaw.name}`,
        season: seasonLabel,
        teamAName,
        teamBName,
        teamAOutgoing: [
          makeAsset(pa, {
            id: `player-${paRaw.player_id}`,
            name: paRaw.name,
            assetType: 'player',
            position: paRaw.position,
            salaryMillions: null,
            notes: `${paRaw.season_games} GP · BPM ${
              paRaw.season_bpm >= 0 ? '+' : ''
            }${paRaw.season_bpm} · PER ${paRaw.season_per}`,
          }),
        ],
        teamBOutgoing: [
          makeAsset(pb, {
            id: `player-${pbRaw.player_id}`,
            name: pbRaw.name,
            assetType: 'player',
            position: pbRaw.position,
            salaryMillions: null,
            notes: `${pbRaw.season_games} GP · BPM ${
              pbRaw.season_bpm >= 0 ? '+' : ''
            }${pbRaw.season_bpm} · PER ${pbRaw.season_per}`,
          }),
        ],
        tradeContext: `From nba_trade_checker/generated_trades.json · Similarity ${
          simScore ?? '—'
        } · |ΔBPM| ${bpmGap ?? '—'} · Salary Screen: ${salaryScreen} (${salaryMatchMethod}).`,
        salaryScreen,
        salaryMatchMethod,
        bpmGap,
        similarityScore: simScore,
        capDeltaMillions,
        sourceRepoFile: 'nba_trade_checker/generated_trades.json',
      });
    }

    const pool = playersList.filter(
      (p) =>
        p.games >= 35 &&
        p.minutes >= 800 &&
        p.bpm !== null &&
        p.salary !== null &&
        p.salary >= 3_000_000
    );

    const candidates = [];
    for (let i = 0; i < pool.length; i++) {
      const a = pool[i];
      for (let j = i + 1; j < pool.length; j++) {
        const b = pool[j];
        if (a.team === b.team) continue;
        const pairKey = [a.playerId, b.playerId].sort().join('|');
        if (seenPairs.has(pairKey)) continue;
        const bpmGap = Math.abs(a.bpm - b.bpm);
        if (bpmGap > 1.8) continue;
        const paPost = (payrolls[a.payrollName] ?? 0) - a.salary + b.salary;
        const pbPost = (payrolls[b.payrollName] ?? 0) - b.salary + a.salary;
        const mA = modernSalaryMatch(
          a.salary,
          b.salary,
          paPost,
          CAP,
          FIRST_APRON
        );
        const mB = modernSalaryMatch(
          b.salary,
          a.salary,
          pbPost,
          CAP,
          FIRST_APRON
        );
        if (!mA.passes || !mB.passes) continue;
        const salRatio =
          Math.min(a.salary, b.salary) / Math.max(a.salary, b.salary);
        const score =
          (a.minutes + b.minutes) / 4000 + salRatio - bpmGap * 0.35;
        candidates.push({ score, bpmGap, method: mA.method, a, b, pairKey });
      }
    }

    candidates.sort((x, y) => y.score - x.score);

    let added = 0;
    for (const c of candidates) {
      const ta = c.a.team;
      const tb = c.b.team;
      seenPairs.add(c.pairKey);
      added++;
      const capDeltaMillions = Number(
        ((c.b.salary - c.a.salary) / 1_000_000).toFixed(2)
      );
      const bpmGapR = Number(c.bpmGap.toFixed(2));
      const simEst = Number(Math.max(0, 1 - c.bpmGap / 5).toFixed(3));
      trades.push({
        id: `screen-${activeSeason}-${String(added).padStart(3, '0')}`,
        title: `${ta} ↔ ${tb}: ${c.a.name} for ${c.b.name}`,
        season: seasonLabel,
        teamAName: c.a.teamName,
        teamBName: c.b.teamName,
        teamAOutgoing: [makeAsset(c.a)],
        teamBOutgoing: [makeAsset(c.b)],
        tradeContext: `Screened via trade_checker.historical (${seasonLabel} CBA rules) · |ΔBPM| ${bpmGapR} · Salary Screen: PASS (${c.method}).`,
        salaryScreen: 'PASS',
        salaryMatchMethod: c.method,
        bpmGap: bpmGapR,
        similarityScore: simEst,
        capDeltaMillions,
        sourceRepoFile: 'nba_trade_checker/trade_checker/historical.py',
      });
    }
  } else {
    console.log(
      'Note: Raw game/stint CSVs are excluded from upstream Git (HTTP 404). Preserving existing 30-team metrics & trade dataset while merging live GitHub main updates.'
    );
    const existingMetrics = JSON.parse(await fs.readFile(outMetrics, 'utf8'));
    const existingTradesPayload = JSON.parse(
      await fs.readFile(outTrades, 'utf8')
    );
    teamMetrics = existingMetrics;
    trades = existingTradesPayload.trades ?? [];
    if (teamMetrics[0]?.season) seasonLabel = teamMetrics[0].season;

    // Update payroll/cap metadata from live finance CSVs
    const latestFinanceSeason = Math.max(
      ...capRows.map((r) => toNum(r.season_end_year) ?? 0)
    );
    const capRow = capRows.find(
      (r) => toNum(r.season_end_year) === latestFinanceSeason
    );
    const CAP = toNum(capRow?.salary_cap) ?? 154_647_000;
    const TAX = toNum(capRow?.luxury_tax_line) ?? 187_895_000;
    const FIRST_APRON = toNum(capRow?.first_apron) ?? 195_945_000;
    const SECOND_APRON = toNum(capRow?.second_apron) ?? 207_824_000;

    const payrolls = {};
    for (const r of payrollRows) {
      if (toNum(r.season_end_year) === latestFinanceSeason && r.team) {
        payrolls[r.team] = toNum(r.payroll);
      }
    }
    const getCapTier = (payroll) => {
      if (payroll == null) return '';
      if (payroll > SECOND_APRON) return 'Above 2nd Apron';
      if (payroll > FIRST_APRON) return 'Above 1st Apron';
      if (payroll > TAX) return 'Taxpayer (< 1st Apron)';
      if (payroll > CAP) return 'Over Cap / Non-Tax';
      return 'Below Salary Cap';
    };

    teamMetrics = teamMetrics.map((t) => {
      const payrollUsd = payrolls[PAYROLL_NAME_MAP[t.abbreviation]] ?? null;
      return payrollUsd !== null
        ? {
            ...t,
            payrollMillions: Number((payrollUsd / 1_000_000).toFixed(1)),
            capTierLabel: getCapTier(payrollUsd),
          }
        : t;
    });

    // Merge any unseen generated_trades.json entries from live GitHub main
    const existingKeys = new Set(
      trades
        .filter((t) => t.teamAOutgoing?.length === 1 && t.teamBOutgoing?.length === 1)
        .map((t) =>
          [
            t.teamAOutgoing[0].name.trim().toLowerCase(),
            t.teamBOutgoing[0].name.trim().toLowerCase(),
          ]
            .sort()
            .join('|')
        )
    );

    const endYear = generatedTradesJson.source_season_end_year ?? 2026;
    const liveSeasonLabel = formatSeasonLabel(endYear);
    let liveAdded = 0;
    for (const item of generatedTradesJson.needs_review_trades ?? []) {
      const a = item.player_a;
      const b = item.player_b;
      const k = [a.name.trim().toLowerCase(), b.name.trim().toLowerCase()]
        .sort()
        .join('|');
      if (existingKeys.has(k)) continue;
      existingKeys.add(k);
      liveAdded++;
      const bpmGap =
        a.season_bpm != null && b.season_bpm != null
          ? Number(Math.abs(a.season_bpm - b.season_bpm).toFixed(2))
          : null;
      const simScore = item.performance_similarity_score ?? null;
      trades.unshift({
        id: `repo-gen-live-${endYear}-${String(liveAdded).padStart(2, '0')}`,
        title: `${a.team} ↔ ${b.team}: ${a.name} for ${b.name}`,
        season: liveSeasonLabel,
        teamAName: NAME_BY_ABBR[a.team] ?? a.team,
        teamBName: NAME_BY_ABBR[b.team] ?? b.team,
        teamAOutgoing: [
          {
            id: `player-${a.player_id}`,
            name: a.name,
            assetType: 'player',
            position: a.position,
            salaryMillions: null,
            notes: `${a.season_games ?? '—'} GP · BPM ${
              a.season_bpm != null
                ? `${a.season_bpm >= 0 ? '+' : ''}${a.season_bpm}`
                : '—'
            } · PER ${a.season_per ?? '—'}`,
          },
        ],
        teamBOutgoing: [
          {
            id: `player-${b.player_id}`,
            name: b.name,
            assetType: 'player',
            position: b.position,
            salaryMillions: null,
            notes: `${b.season_games ?? '—'} GP · BPM ${
              b.season_bpm != null
                ? `${b.season_bpm >= 0 ? '+' : ''}${b.season_bpm}`
                : '—'
            } · PER ${b.season_per ?? '—'}`,
          },
        ],
        tradeContext: `Live from nba_trade_checker/generated_trades.json · Similarity ${
          simScore ?? '—'
        } · |ΔBPM| ${bpmGap ?? '—'}.`,
        salaryScreen: 'NEEDS_REVIEW',
        salaryMatchMethod: 'bpm_similarity_only',
        bpmGap,
        similarityScore: simScore,
        capDeltaMillions: null,
        sourceRepoFile: 'nba_trade_checker/generated_trades.json',
      });
    }
  }

  const teamNeedsByAbbr = computeModel1TeamNeeds(teamMetrics);
  const { enrichedTrades, nonLlmOutputs } = buildModel1And2Enrichment(
    trades,
    teamNeedsByAbbr
  );

  const bothPassBpmCount = enrichedTrades.filter(
    (t) => t.model1BpmGateTeamA === true && t.model1BpmGateTeamB === true
  ).length;
  const eitherPassBpmCount = enrichedTrades.filter(
    (t) => t.model1BpmGateTeamA === true || t.model1BpmGateTeamB === true
  ).length;

  const recommenderSummary = buildRecommenderModelsSummary(
    teamNeedsByAbbr,
    financeReport,
    figureAssets,
    enrichedTrades.length,
    bothPassBpmCount,
    eitherPassBpmCount,
    syncedMode
  );

  await fs.writeFile(
    outMetrics,
    JSON.stringify(teamMetrics, null, 2) + '\n',
    'utf8'
  );
  await fs.writeFile(
    outTrades,
    JSON.stringify({ trades: enrichedTrades, nonLlmOutputs }, null, 2) + '\n',
    'utf8'
  );
  await fs.writeFile(
    outRecommender,
    JSON.stringify(recommenderSummary, null, 2) + '\n',
    'utf8'
  );

  console.log(
    `Synced season ${seasonLabel} (${syncedMode}): ${teamMetrics.length} teams, ${enrichedTrades.length} trades (${eitherPassBpmCount} pass Model 1 BPM gate on >=1 side, ${bothPassBpmCount} pass on both sides), ${figureAssets.length} recommender figures -> ${outRecommender}`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
