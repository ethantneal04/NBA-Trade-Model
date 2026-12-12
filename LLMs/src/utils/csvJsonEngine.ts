import {
  EXPECTED_TABLE_SCHEMAS,
  NBA_TEAMS_CATALOG,
} from '../placeholders/dataPlaceholders';
import type {
  CourtLabWorkspaceState,
  DatasetTableKey,
  ModelEvaluationRun,
  NonLlmModelOutput,
  TeamMetricSeriesPoint,
  TeamMetricsProfile,
  UploadedDatasetTable,
} from '../types/courtlab';

const MAX_PREVIEW_ROWS = 250;

/**
 * Parses a CSV string cleanly respecting quoted values, commas, and CRLF/LF newlines.
 * Caps stored preview rows to keep browser memory responsive on large NBA tables (429k+ rows),
 * while still recording the exact total row count in the uploaded file.
 */
export function parseCsvText(
  text: string,
  maxRows = MAX_PREVIEW_ROWS
): {
  headers: string[];
  rows: Record<string, string | number | null>[];
  totalRows: number;
  truncated: boolean;
} {
  const clean = text.replace(/^\uFEFF/, '');
  const parsedLines: string[][] = [];
  let currentField = '';
  let currentRow: string[] = [];
  let inQuotes = false;

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    const next = clean[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        currentField += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        currentField += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      currentRow.push(currentField.trim());
      currentField = '';
    } else if (ch === '\r' && next === '\n') {
      currentRow.push(currentField.trim());
      if (currentRow.some((cell) => cell !== '')) {
        parsedLines.push(currentRow);
      }
      currentRow = [];
      currentField = '';
      i++;
    } else if (ch === '\n' || ch === '\r') {
      currentRow.push(currentField.trim());
      if (currentRow.some((cell) => cell !== '')) {
        parsedLines.push(currentRow);
      }
      currentRow = [];
      currentField = '';
    } else {
      currentField += ch;
    }
  }

  if (currentField !== '' || currentRow.length > 0) {
    currentRow.push(currentField.trim());
    if (currentRow.some((cell) => cell !== '')) {
      parsedLines.push(currentRow);
    }
  }

  if (parsedLines.length === 0) {
    return { headers: [], rows: [], totalRows: 0, truncated: false };
  }

  const headers = parsedLines[0];
  const dataLines = parsedLines.slice(1);
  const totalRows = dataLines.length;
  const sliceCount = Math.min(totalRows, maxRows);

  const rows: Record<string, string | number | null>[] = [];
  for (let r = 0; r < sliceCount; r++) {
    const line = dataLines[r];
    const obj: Record<string, string | number | null> = {};
    for (let c = 0; c < headers.length; c++) {
      const raw = line[c] ?? '';
      if (raw === '' || raw === 'NA' || raw === 'null') {
        obj[headers[c]] = null;
      } else if (/^-?\d+(\.\d+)?$/.test(raw)) {
        const num = Number(raw);
        obj[headers[c]] = Number.isFinite(num) ? num : raw;
      } else {
        obj[headers[c]] = raw;
      }
    }
    rows.push(obj);
  }

  return {
    headers,
    rows,
    totalRows,
    truncated: totalRows > maxRows,
  };
}

/**
 * Attempts to detect which of the 4 R-pipeline CSV tables an uploaded CSV belongs to
 * based on filename or required key columns.
 */
export function detectDatasetTableKey(
  fileName: string,
  headers: string[]
): DatasetTableKey | null {
  const lowerName = fileName.toLowerCase();
  if (lowerName.includes('player_games')) return 'player_games';
  if (lowerName.includes('team_games')) return 'team_games';
  if (lowerName.includes('player_stints')) return 'player_stints';
  if (lowerName.includes('player_team_seasons')) return 'player_team_seasons';

  const headerSet = new Set(headers.map((h) => h.trim()));
  if (headerSet.has('stint_index') && headerSet.has('player_id')) {
    return 'player_stints';
  }
  if (
    headerSet.has('player_id') &&
    headerSet.has('game_id') &&
    headerSet.has('season')
  ) {
    return 'player_games';
  }
  if (
    headerSet.has('team_id') &&
    headerSet.has('game_id') &&
    !headerSet.has('player_id')
  ) {
    return 'team_games';
  }
  if (
    headerSet.has('player_id') &&
    headerSet.has('team_id') &&
    headerSet.has('season') &&
    !headerSet.has('game_id')
  ) {
    return 'player_team_seasons';
  }
  return null;
}

export function buildUploadedDatasetTable(
  key: DatasetTableKey,
  fileName: string,
  csvText: string
): UploadedDatasetTable {
  const parsed = parseCsvText(csvText);
  return {
    key,
    fileName,
    uploadedAt: new Date().toISOString(),
    headers: parsed.headers,
    rows: parsed.rows,
    totalRowsInFile: parsed.totalRows,
    truncatedForPreview: parsed.truncated,
  };
}

export function validateTableHeaders(
  key: DatasetTableKey,
  headers: string[]
): { valid: boolean; missingKeys: string[] } {
  const required = EXPECTED_TABLE_SCHEMAS[key].requiredKeyColumns;
  const set = new Set(headers.map((h) => h.trim()));
  const missingKeys = required.filter((col) => !set.has(col));
  return {
    valid: missingKeys.length === 0,
    missingKeys,
  };
}

export function triggerFileDownload(
  fileName: string,
  content: string,
  mimeType: string
): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function downloadEmptyCsvTemplate(key: DatasetTableKey): void {
  const schema = EXPECTED_TABLE_SCHEMAS[key];
  const headerLine = schema.exampleColumns.join(',') + '\n';
  triggerFileDownload(
    `template_${schema.expectedFileName}`,
    headerLine,
    'text/csv;charset=utf-8'
  );
}

export function downloadNonLlmOutputTemplate(tradeId: string): void {
  const template: NonLlmModelOutput = {
    tradeId,
    modelName: 'your_non_llm_model_name',
    status: 'populated',
    projectedWinDeltaTeamA: null,
    projectedWinDeltaTeamB: null,
    netRatingDeltaTeamA: null,
    netRatingDeltaTeamB: null,
    stintEfficiencyShift: null,
    salaryCapDeltaMillions: null,
    top1PredictedClass: '',
    top1ConfidencePct: null,
    remainingClasses: [
      { label: 'Class 2', confidencePct: null },
      { label: 'Class 3', confidencePct: null },
    ],
    latencyMs: null,
    throughputPerSec: null,
    featureAttributions: [
      { feature: 'prior_bref_bpm', weight: null },
      { feature: 'prior_impact_o_adj_rapm', weight: null },
    ],
    notes: '',
  };
  triggerFileDownload(
    'template_non_llm_output.json',
    JSON.stringify(template, null, 2),
    'application/json'
  );
}

export function downloadLlmRunsTemplate(): void {
  const template: ModelEvaluationRun[] = [
    {
      id: 'run-template-1',
      modelId: 'llm-slot-1',
      caseId: 'case-type-1',
      questionId: 'q-c1-easy',
      conditioningRegime: 'naive',
      roundNumber: 1,
      answerText: '',
      predictedClass: '',
      top1ConfidencePct: null,
      remainingClasses: [
        { label: 'Class 2', confidencePct: null },
        { label: 'Class 3', confidencePct: null },
      ],
      accuracyGradePct: null,
      commonKnowledgeAlignment: 'ungraded',
      latencyMs: null,
      throughputPerSec: null,
    },
  ];
  triggerFileDownload(
    'template_llm_runs.json',
    JSON.stringify(template, null, 2),
    'application/json'
  );
}

export function downloadTeamMetricsTemplate(teamId = 'BOS'): void {
  const match =
    NBA_TEAMS_CATALOG.find((t) => t.id === teamId) ?? NBA_TEAMS_CATALOG[0];
  const template: TeamMetricsProfile = {
    teamId: match.id,
    teamName: match.name,
    abbreviation: match.abbreviation,
    season: '',
    status: 'populated',
    offensiveRating: null,
    defensiveRating: null,
    netRating: null,
    pace: null,
    pointsPerGame: null,
    oppPointsPerGame: null,
    wins: null,
    losses: null,
    trendSeries: [
      {
        label: 'Window 1',
        offensiveRating: null,
        defensiveRating: null,
        netRating: null,
        pace: null,
      },
    ],
  };
  triggerFileDownload(
    `template_team_metrics_${match.abbreviation.toLowerCase()}.json`,
    JSON.stringify(template, null, 2),
    'application/json'
  );
}

function toFiniteNum(val: string | number | null | undefined): number | null {
  if (val === null || val === undefined || val === '') return null;
  const n = typeof val === 'number' ? val : Number(val);
  return Number.isFinite(n) ? n : null;
}

function avg(nums: number[]): number | null {
  if (nums.length === 0) return null;
  return Number((nums.reduce((a, b) => a + b, 0) / nums.length).toFixed(1));
}

const NBA_ID_TO_ABBR: Record<string, string> = {
  '1610612737': 'ATL',
  '1610612738': 'BOS',
  '1610612751': 'BKN',
  '1610612766': 'CHA',
  '1610612741': 'CHI',
  '1610612739': 'CLE',
  '1610612742': 'DAL',
  '1610612743': 'DEN',
  '1610612765': 'DET',
  '1610612744': 'GSW',
  '1610612745': 'HOU',
  '1610612754': 'IND',
  '1610612746': 'LAC',
  '1610612747': 'LAL',
  '1610612763': 'MEM',
  '1610612748': 'MIA',
  '1610612749': 'MIL',
  '1610612750': 'MIN',
  '1610612740': 'NOP',
  '1610612752': 'NYK',
  '1610612760': 'OKC',
  '1610612753': 'ORL',
  '1610612755': 'PHI',
  '1610612756': 'PHX',
  '1610612757': 'POR',
  '1610612758': 'SAC',
  '1610612759': 'SAS',
  '1610612761': 'TOR',
  '1610612762': 'UTA',
  '1610612764': 'WAS',
};

export function extractTeamMetricsFromTeamGamesCsv(
  rows: Record<string, string | number | null>[]
): Record<string, TeamMetricsProfile> {
  const grouped = new Map<string, Record<string, string | number | null>[]>();
  for (const row of rows) {
    const teamIdRaw =
      row.team_id !== null && row.team_id !== undefined
        ? String(row.team_id).trim()
        : '';
    const mappedAbbr = NBA_ID_TO_ABBR[teamIdRaw];
    const abbrRaw =
      mappedAbbr ??
      row.team_abbreviation ??
      row.team_abbr ??
      row.abbreviation ??
      row.team;
    const nameRaw = row.team_name ?? row.team_display_name;
    const catalogMatch = NBA_TEAMS_CATALOG.find(
      (t) =>
        (typeof abbrRaw === 'string' &&
          t.abbreviation.toUpperCase() === abbrRaw.trim().toUpperCase()) ||
        (typeof nameRaw === 'string' &&
          t.name.toLowerCase() === nameRaw.trim().toLowerCase())
    );
    const key =
      catalogMatch?.id ??
      (typeof abbrRaw === 'string' && abbrRaw.trim() !== ''
        ? abbrRaw.trim().toUpperCase()
        : '');
    if (!key) continue;
    const list = grouped.get(key) ?? [];
    list.push(row);
    grouped.set(key, list);
  }

  const extracted: Record<string, TeamMetricsProfile> = {};
  for (const [teamId, teamRows] of grouped.entries()) {
    const catalogMatch = NBA_TEAMS_CATALOG.find((t) => t.id === teamId);
    const seasons = teamRows
      .map((r) => (r.season !== null && r.season !== undefined ? String(r.season) : ''))
      .filter(Boolean);
    const latestSeason =
      seasons.length > 0 ? seasons.sort()[seasons.length - 1] : '';
    const seasonRows = (
      latestSeason
        ? teamRows.filter((r) => String(r.season ?? '') === latestSeason)
        : teamRows
    ).sort((a, b) => String(a.game_date ?? '').localeCompare(String(b.game_date ?? '')));

    const ortgs = seasonRows
      .map((r) => toFiniteNum(r.ortg_est ?? r.est_ortg ?? r.ortg ?? r.offensive_rating))
      .filter((n): n is number => n !== null);
    const drtgs = seasonRows
      .map((r) => toFiniteNum(r.drtg_est ?? r.est_drtg ?? r.drtg ?? r.defensive_rating))
      .filter((n): n is number => n !== null);
    const paces = seasonRows
      .map((r) => toFiniteNum(r.pace_est ?? r.est_pace ?? r.pace))
      .filter((n): n is number => n !== null);
    const pts = seasonRows
      .map((r) => toFiniteNum(r.pts ?? r.points))
      .filter((n): n is number => n !== null);
    const oppPts = seasonRows
      .map((r) => toFiniteNum(r.opp_pts ?? r.opp_points))
      .filter((n): n is number => n !== null);
    const netRtgs = seasonRows
      .map((r) => toFiniteNum(r.netrtg_est ?? r.prior40_net_rtg ?? r.net_rating))
      .filter((n): n is number => n !== null);
    const tsVals = seasonRows
      .map((r) => toFiniteNum(r.ts))
      .filter((n): n is number => n !== null)
      .map((n) => (n <= 1 ? n * 100 : n));
    const efgVals = seasonRows
      .map((r) => toFiniteNum(r.efg))
      .filter((n): n is number => n !== null)
      .map((n) => (n <= 1 ? n * 100 : n));
    const threeParVals = seasonRows
      .map((r) => toFiniteNum(r.three_par))
      .filter((n): n is number => n !== null)
      .map((n) => (n <= 1 ? n * 100 : n));
    const astPctVals = seasonRows
      .map((r) => toFiniteNum(r.ast_pct_proxy))
      .filter((n): n is number => n !== null)
      .map((n) => (n <= 1 ? n * 100 : n));
    const tovPctVals = seasonRows
      .map((r) => toFiniteNum(r.tov_pct_proxy))
      .filter((n): n is number => n !== null)
      .map((n) => (n <= 1 ? n * 100 : n));
    const orebPctVals = seasonRows
      .map((r) => toFiniteNum(r.oreb_pct))
      .filter((n): n is number => n !== null)
      .map((n) => (n <= 1 ? n * 100 : n));
    const drebPctVals = seasonRows
      .map((r) => toFiniteNum(r.dreb_pct))
      .filter((n): n is number => n !== null)
      .map((n) => (n <= 1 ? n * 100 : n));
    const fg3aSum = seasonRows.reduce(
      (acc, r) => acc + (toFiniteNum(r.fg3a) ?? 0),
      0
    );
    const fg3mSum = seasonRows.reduce(
      (acc, r) => acc + (toFiniteNum(r.fg3m) ?? 0),
      0
    );
    const astSum = seasonRows.reduce(
      (acc, r) => acc + (toFiniteNum(r.ast) ?? 0),
      0
    );
    const avgTovPct = avg(tovPctVals);

    const avgOrtg = avg(ortgs);
    const avgDrtg = avg(drtgs);
    const computedNet =
      avg(netRtgs) ??
      (avgOrtg !== null && avgDrtg !== null
        ? Number((avgOrtg - avgDrtg).toFixed(1))
        : null);

    let wins = 0;
    let losses = 0;
    let hasRecord = false;
    for (const r of seasonRows) {
      const winFlag = toFiniteNum(r.win);
      if (winFlag !== null) {
        hasRecord = true;
        if (winFlag >= 1) wins++;
        else losses++;
        continue;
      }
      const p = toFiniteNum(r.pts);
      const op = toFiniteNum(r.opp_pts);
      if (p !== null && op !== null) {
        hasRecord = true;
        if (p > op) wins++;
        else if (p < op) losses++;
      }
    }

    const recentSlice = seasonRows.slice(-12);
    const trendSeries: TeamMetricSeriesPoint[] = recentSlice.map((r, idx) => {
      const o = toFiniteNum(r.ortg_est ?? r.est_ortg ?? r.ortg ?? r.offensive_rating);
      const d = toFiniteNum(r.drtg_est ?? r.est_drtg ?? r.drtg ?? r.defensive_rating);
      const net =
        toFiniteNum(r.netrtg_est ?? r.prior40_net_rtg ?? r.net_rating) ??
        (o !== null && d !== null ? Number((o - d).toFixed(1)) : null);
      return {
        label:
          typeof r.game_date === 'string' && r.game_date.trim() !== ''
            ? r.game_date.trim()
            : `G${idx + 1}`,
        offensiveRating: o !== null ? Number(o.toFixed(1)) : null,
        defensiveRating: d !== null ? Number(d.toFixed(1)) : null,
        netRating: net !== null ? Number(net.toFixed(1)) : null,
        pace: toFiniteNum(r.pace_est ?? r.est_pace ?? r.pace),
      };
    });

    extracted[teamId] = {
      teamId,
      teamName:
        catalogMatch?.name ??
        String(teamRows[0]?.team_name ?? teamId),
      abbreviation: catalogMatch?.abbreviation ?? teamId,
      season: latestSeason,
      status: 'populated',
      gamesPlayed: seasonRows.length,
      offensiveRating: avgOrtg,
      defensiveRating: avgDrtg,
      netRating: computedNet,
      pace: avg(paces),
      pointsPerGame: avg(pts),
      oppPointsPerGame: avg(oppPts),
      trueShootingPct: avg(tsVals),
      efgPct: avg(efgVals),
      threePointVolumePct: avg(threeParVals),
      threePointAttemptsPerGame:
        seasonRows.length > 0 && fg3aSum > 0
          ? Number((fg3aSum / seasonRows.length).toFixed(1))
          : null,
      playmakingPct: avg(astPctVals),
      assistsPerGame:
        seasonRows.length > 0 && astSum > 0
          ? Number((astSum / seasonRows.length).toFixed(1))
          : null,
      threePointAccuracyPct:
        fg3aSum > 0 ? Number(((fg3mSum / fg3aSum) * 100).toFixed(1)) : null,
      turnoverPct: avgTovPct,
      ballSecurityPct:
        avgTovPct !== null ? Number((100 - avgTovPct).toFixed(1)) : null,
      offensiveReboundPct: avg(orebPctVals),
      defensiveReboundPct: avg(drebPctVals),
      wins: hasRecord ? wins : null,
      losses: hasRecord ? losses : null,
      trendSeries,
    };
  }
  return extracted;
}

export function exportWorkspaceSnapshot(state: CourtLabWorkspaceState): void {
  triggerFileDownload(
    `courtlab_workspace_${new Date().toISOString().slice(0, 10)}.json`,
    JSON.stringify(state, null, 2),
    'application/json'
  );
}
