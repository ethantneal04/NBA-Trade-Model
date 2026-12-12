import type {
  TeamMetricsProfile,
  TradeAssetItem,
  UploadedDatasetTable,
} from '../types/courtlab';

export type QualityDirection = 'improves' | 'worsens' | 'neutral';

export interface TradeQualityComponentDelta {
  key: string;
  label: string;
  source: 'synced_trade' | 'uploaded_player_games';
  outgoingDisplay: string;
  incomingDisplay: string;
  deltaDisplay: string;
  direction: QualityDirection;
  addressesTeamDeficiency?: boolean;
}

export interface TradeQualityAnalysis {
  improves: TradeQualityComponentDelta[];
  worsens: TradeQualityComponentDelta[];
  neutral: TradeQualityComponentDelta[];
  hasUploadedSkillSplits: boolean;
}

interface ParsedAssetMetrics {
  bpm: number | null;
  per: number | null;
  gp: number | null;
  salaryMillions: number | null;
  position: string | null;
  playerIds: string[];
}

function parseAssetNotes(assets: TradeAssetItem[]): ParsedAssetMetrics {
  const bpms: number[] = [];
  const pers: number[] = [];
  const gps: number[] = [];
  let salarySum = 0;
  let hasSalary = false;
  const positions: string[] = [];
  const playerIds: string[] = [];

  for (const a of assets) {
    if (a.id.startsWith('player-')) {
      playerIds.push(a.id.replace(/^player-/, ''));
    }
    if (a.position) positions.push(a.position);
    if (a.salaryMillions !== null && a.salaryMillions !== undefined) {
      salarySum += a.salaryMillions;
      hasSalary = true;
    }
    if (a.notes) {
      const bpmMatch = a.notes.match(/BPM\s*([+-]?\d+(?:\.\d+)?)/i);
      if (bpmMatch) {
        const v = Number(bpmMatch[1]);
        if (Number.isFinite(v)) bpms.push(v);
      }
      const perMatch = a.notes.match(/PER\s*([+-]?\d+(?:\.\d+)?)/i);
      if (perMatch) {
        const v = Number(perMatch[1]);
        if (Number.isFinite(v)) pers.push(v);
      }
      const gpMatch = a.notes.match(/(\d+)\s*GP/i);
      if (gpMatch) {
        const v = Number(gpMatch[1]);
        if (Number.isFinite(v)) gps.push(v);
      }
    }
  }

  const avg = (arr: number[]) =>
    arr.length > 0
      ? Number((arr.reduce((s, v) => s + v, 0) / arr.length).toFixed(2))
      : null;

  return {
    bpm: avg(bpms),
    per: avg(pers),
    gp: avg(gps),
    salaryMillions: hasSalary ? Number(salarySum.toFixed(2)) : null,
    position: positions.join('/') || null,
    playerIds,
  };
}

function fmtSigned(val: number, decimals = 2, suffix = ''): string {
  const sign = val > 0 ? '+' : '';
  return `${sign}${val.toFixed(decimals)}${suffix}`;
}

function toNum(v: unknown): number | null {
  if (v === null || v === undefined || v === '' || v === 'NA') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

interface AggSkillProfile {
  fg3a36: number | null;
  fg3Pct: number | null;
  tsPct: number | null;
  ast36: number | null;
  tov36: number | null;
  oreb36: number | null;
  dreb36: number | null;
}

function aggregateUploadedPlayerSkills(
  playerGamesTable: UploadedDatasetTable | undefined,
  assets: TradeAssetItem[]
): AggSkillProfile | null {
  if (!playerGamesTable || playerGamesTable.rows.length === 0) return null;
  const targetNames = new Set(assets.map((a) => a.name.trim().toLowerCase()));
  const targetIds = new Set(
    assets
      .filter((a) => a.id.startsWith('player-'))
      .map((a) => a.id.replace(/^player-/, ''))
  );

  let min = 0;
  let pts = 0;
  let fga = 0;
  let fg3a = 0;
  let fg3m = 0;
  let fta = 0;
  let ast = 0;
  let tov = 0;
  let oreb = 0;
  let dreb = 0;
  let matchedRows = 0;

  for (const row of playerGamesTable.rows) {
    const pid = row.player_id !== undefined ? String(row.player_id) : '';
    const pname = String(
      row.player_name ?? row.player ?? row.athlete_display_name ?? ''
    )
      .trim()
      .toLowerCase();
    if (!targetIds.has(pid) && !targetNames.has(pname)) continue;

    matchedRows++;
    min += toNum(row.minutes ?? row.min) ?? 0;
    pts += toNum(row.pts) ?? 0;
    fga += toNum(row.fga) ?? 0;
    fg3a += toNum(row.fg3a) ?? 0;
    fg3m += toNum(row.fg3m) ?? 0;
    fta += toNum(row.fta) ?? 0;
    ast += toNum(row.ast) ?? 0;
    tov += toNum(row.tov) ?? 0;
    oreb += toNum(row.oreb) ?? 0;
    dreb += toNum(row.dreb) ?? 0;
  }

  if (matchedRows === 0 || min <= 0) return null;

  const tsDen = 2 * (fga + 0.44 * fta);
  return {
    fg3a36: Number(((fg3a / min) * 36).toFixed(2)),
    fg3Pct: fg3a > 0 ? Number(((fg3m / fg3a) * 100).toFixed(1)) : null,
    tsPct: tsDen > 0 ? Number(((pts / tsDen) * 100).toFixed(1)) : null,
    ast36: Number(((ast / min) * 36).toFixed(2)),
    tov36: Number(((tov / min) * 36).toFixed(2)),
    oreb36: Number(((oreb / min) * 36).toFixed(2)),
    dreb36: Number(((dreb / min) * 36).toFixed(2)),
  };
}

/**
 * Evaluates which components of team quality improve vs. worsen for a focal
 * team receiving `incomingAssets` and sending `outgoingAssets`.
 */
export function analyzeTradeQualityImpact(params: {
  outgoingAssets: TradeAssetItem[];
  incomingAssets: TradeAssetItem[];
  teamProfile?: TeamMetricsProfile | null;
  teamDeficiencyKeys?: Set<string>;
  playerGamesTable?: UploadedDatasetTable;
}): TradeQualityAnalysis {
  const {
    outgoingAssets,
    incomingAssets,
    teamDeficiencyKeys,
    playerGamesTable,
  } = params;

  const out = parseAssetNotes(outgoingAssets);
  const inc = parseAssetNotes(incomingAssets);
  const allComponents: TradeQualityComponentDelta[] = [];

  // 1. Two-Way Impact (Box Plus/Minus — Model 1 core quality signal)
  if (out.bpm !== null && inc.bpm !== null) {
    const delta = Number((inc.bpm - out.bpm).toFixed(2));
    const direction: QualityDirection =
      delta > 0.1 ? 'improves' : delta < -0.1 ? 'worsens' : 'neutral';
    allComponents.push({
      key: 'bpm',
      label: 'Two-Way Impact (BPM)',
      source: 'synced_trade',
      outgoingDisplay: fmtSigned(out.bpm, 1),
      incomingDisplay: fmtSigned(inc.bpm, 1),
      deltaDisplay: `${fmtSigned(delta, 2)} BPM`,
      direction,
    });
  }

  // 2. Per-Minute Box Production (PER)
  if (out.per !== null && inc.per !== null) {
    const delta = Number((inc.per - out.per).toFixed(2));
    const direction: QualityDirection =
      delta > 0.3 ? 'improves' : delta < -0.3 ? 'worsens' : 'neutral';
    allComponents.push({
      key: 'per',
      label: 'Box-Score Production (PER)',
      source: 'synced_trade',
      outgoingDisplay: out.per.toFixed(1),
      incomingDisplay: inc.per.toFixed(1),
      deltaDisplay: `${fmtSigned(delta, 2)} PER`,
      direction,
    });
  }

  // 3. Model 2 Rotation Quality Share Proxy (ΔBPM * 30 MPG share)
  if (out.bpm !== null && inc.bpm !== null) {
    const rotDelta = Number(((inc.bpm - out.bpm) * 0.125).toFixed(3));
    const direction: QualityDirection =
      rotDelta > 0.015 ? 'improves' : rotDelta < -0.015 ? 'worsens' : 'neutral';
    allComponents.push({
      key: 'rotation_quality',
      label: '240-Min Rotation Quality (M2 Proxy)',
      source: 'synced_trade',
      outgoingDisplay: fmtSigned(out.bpm * 0.125, 3),
      incomingDisplay: fmtSigned(inc.bpm * 0.125, 3),
      deltaDisplay: fmtSigned(rotDelta, 3),
      direction,
    });
  }

  // 4. Cap Flexibility (lower incoming payroll = improves cap flexibility)
  if (out.salaryMillions !== null && inc.salaryMillions !== null) {
    const capDelta = Number(
      (inc.salaryMillions - out.salaryMillions).toFixed(2)
    );
    const direction: QualityDirection =
      capDelta < -0.25 ? 'improves' : capDelta > 0.25 ? 'worsens' : 'neutral';
    allComponents.push({
      key: 'cap_flexibility',
      label: 'Cap Flexibility',
      source: 'synced_trade',
      outgoingDisplay: `$${out.salaryMillions.toFixed(2)}M`,
      incomingDisplay: `$${inc.salaryMillions.toFixed(2)}M`,
      deltaDisplay:
        capDelta < 0
          ? `Saves $${Math.abs(capDelta).toFixed(2)}M`
          : capDelta > 0
          ? `Adds $${capDelta.toFixed(2)}M`
          : '$0.00M',
      direction,
    });
  }

  // 5. Availability / Durability (Games Played)
  if (out.gp !== null && inc.gp !== null) {
    const gpDelta = Math.round(inc.gp - out.gp);
    const direction: QualityDirection =
      gpDelta >= 3 ? 'improves' : gpDelta <= -3 ? 'worsens' : 'neutral';
    allComponents.push({
      key: 'availability',
      label: 'Availability (Games Played)',
      source: 'synced_trade',
      outgoingDisplay: `${Math.round(out.gp)} GP`,
      incomingDisplay: `${Math.round(inc.gp)} GP`,
      deltaDisplay: `${gpDelta > 0 ? '+' : ''}${gpDelta} GP`,
      direction,
    });
  }

  // 6. Optional exact 7-category Model 1 skill comparisons if player_games CSV is uploaded
  const outSkills = aggregateUploadedPlayerSkills(
    playerGamesTable,
    outgoingAssets
  );
  const incSkills = aggregateUploadedPlayerSkills(
    playerGamesTable,
    incomingAssets
  );
  let hasUploadedSkillSplits = false;

  if (outSkills && incSkills) {
    hasUploadedSkillSplits = true;
    const specs: Array<{
      key: string;
      teamMetricKey: string;
      label: string;
      outVal: number | null;
      incVal: number | null;
      unit: string;
      lowerIsBetter?: boolean;
      threshold: number;
    }> = [
      {
        key: 'fg3a36',
        teamMetricKey: 'threePointVolumePct',
        label: 'Three-Point Volume (3PA/36)',
        outVal: outSkills.fg3a36,
        incVal: incSkills.fg3a36,
        unit: '',
        threshold: 0.25,
      },
      {
        key: 'fg3Pct',
        teamMetricKey: 'threePointAccuracyPct',
        label: 'Three-Point Accuracy (3P%)',
        outVal: outSkills.fg3Pct,
        incVal: incSkills.fg3Pct,
        unit: '%',
        threshold: 0.5,
      },
      {
        key: 'tsPct',
        teamMetricKey: 'trueShootingPct',
        label: 'Scoring Efficiency (TS%)',
        outVal: outSkills.tsPct,
        incVal: incSkills.tsPct,
        unit: '%',
        threshold: 0.5,
      },
      {
        key: 'ast36',
        teamMetricKey: 'playmakingPct',
        label: 'Playmaking (AST/36)',
        outVal: outSkills.ast36,
        incVal: incSkills.ast36,
        unit: '',
        threshold: 0.25,
      },
      {
        key: 'tov36',
        teamMetricKey: 'ballSecurityPct',
        label: 'Ball Security (TOV/36)',
        outVal: outSkills.tov36,
        incVal: incSkills.tov36,
        unit: '',
        lowerIsBetter: true,
        threshold: 0.15,
      },
      {
        key: 'oreb36',
        teamMetricKey: 'offensiveReboundPct',
        label: 'Offensive Rebounding (OREB/36)',
        outVal: outSkills.oreb36,
        incVal: incSkills.oreb36,
        unit: '',
        threshold: 0.15,
      },
      {
        key: 'dreb36',
        teamMetricKey: 'defensiveReboundPct',
        label: 'Defensive Rebounding (DREB/36)',
        outVal: outSkills.dreb36,
        incVal: incSkills.dreb36,
        unit: '',
        threshold: 0.25,
      },
    ];

    for (const s of specs) {
      if (s.outVal === null || s.incVal === null) continue;
      const diff = Number((s.incVal - s.outVal).toFixed(2));
      const favorableDiff = s.lowerIsBetter ? -diff : diff;
      const direction: QualityDirection =
        favorableDiff > s.threshold
          ? 'improves'
          : favorableDiff < -s.threshold
          ? 'worsens'
          : 'neutral';
      allComponents.push({
        key: s.key,
        label: s.label,
        source: 'uploaded_player_games',
        outgoingDisplay: `${s.outVal}${s.unit}`,
        incomingDisplay: `${s.incVal}${s.unit}`,
        deltaDisplay: `${fmtSigned(diff, 2)}${s.unit}`,
        direction,
        addressesTeamDeficiency: teamDeficiencyKeys?.has(s.teamMetricKey),
      });
    }
  }

  return {
    improves: allComponents.filter((c) => c.direction === 'improves'),
    worsens: allComponents.filter((c) => c.direction === 'worsens'),
    neutral: allComponents.filter((c) => c.direction === 'neutral'),
    hasUploadedSkillSplits,
  };
}
