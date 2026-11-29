import type {
  BenchmarkQuestion,
  ConditioningRegime,
  CrossModelCritique,
  PriorKnowledgeCase,
  TeamMetricsProfile,
  TeamNeedsProfile,
  TradeAssetItem,
  TradeProposal,
} from '../types/courtlab';

function normalizeTeam(name: string): string {
  const low = String(name || '').trim().toLowerCase();
  return low === 'los angeles clippers' ? 'la clippers' : low;
}

function isTeamMatch(sideName: string, team: TeamMetricsProfile): boolean {
  const norm = normalizeTeam(sideName);
  return (
    norm === normalizeTeam(team.teamName) ||
    norm === team.abbreviation.toLowerCase()
  );
}

export function formatTeamMetricsSummary(team: TeamMetricsProfile): string {
  return [
    `Team: ${team.teamName} (${team.abbreviation}) | Season: ${team.season || '2025-26'} | Record: ${team.wins ?? '—'}-${team.losses ?? '—'}`,
    `Ratings: ORtg=${team.offensiveRating ?? '—'}, DRtg=${team.defensiveRating ?? '—'}, Net=${team.netRating ?? '—'}, Pace=${team.pace ?? '—'}`,
    `Payroll: $${team.payrollMillions ?? '—'}M (${team.capTierLabel || 'unknown'})`,
    `7 Evaluation Metrics: Three-Point Volume=${team.threePointVolumePct ?? '—'}% (${team.threePointAttemptsPerGame ?? '—'} 3PA/G), Playmaking=${team.playmakingPct ?? '—'}% (${team.assistsPerGame ?? '—'} AST/G), Three-Point Accuracy=${team.threePointAccuracyPct ?? '—'}%, Scoring Efficiency=${team.trueShootingPct ?? '—'}% TS (${team.efgPct ?? '—'}% eFG), Ball Security=${team.ballSecurityPct ?? '—'}% (${team.turnoverPct ?? '—'}% TOV), Offensive Rebounding=${team.offensiveReboundPct ?? '—'}%, Defensive Rebounding=${team.defensiveReboundPct ?? '—'}%`,
  ].join('\n');
}

export function buildTradeNaiveInputPreview(
  team: TeamMetricsProfile,
  trades: TradeProposal[]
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
  return `Selected Team: ${team.teamName} (${team.abbreviation})\nCandidate Trades (${trades.length}):\n${lines.join('\n')}`;
}

export function buildTradeContextInputPreview(
  team: TeamMetricsProfile,
  trades: TradeProposal[],
  teamDeficiencies?: string[]
): string {
  const teamSummary = formatTeamMetricsSummary(team);
  const deficiencyLine =
    teamDeficiencies && teamDeficiencies.length > 0
      ? `Model 1 Team Deficiencies (<50th pct): ${teamDeficiencies.join(', ')}`
      : 'Model 1 Team Deficiencies (<50th pct): None flagged';

  const fmt = (arr: TradeAssetItem[]) =>
    arr
      .map(
        (a) =>
          `${a.name} (${a.position || '?'}, $${a.salaryMillions ?? '?'}M, ${a.notes || ''})`
      )
      .join('; ');

  const lines = trades.map((t) => {
    const isA = isTeamMatch(t.teamAName, team);
    const outAssets = isA ? t.teamAOutgoing : t.teamBOutgoing;
    const inAssets = isA ? t.teamBOutgoing : t.teamAOutgoing;
    const partner = isA ? t.teamBName : t.teamAName;
    const outSal = outAssets.reduce((s, a) => s + (a.salaryMillions ?? 0), 0);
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

  return `${teamSummary}\n${deficiencyLine}\n\nCandidate Trades (${trades.length}):\n${lines.join('\n')}`;
}

export function buildArenaInputPreview(params: {
  caseData: PriorKnowledgeCase;
  question: BenchmarkQuestion;
  variationPrompt?: string;
  conditioningRegime: ConditioningRegime;
  roundNumber: number;
  trade?: TradeProposal | null;
  teamAProfile?: TeamMetricsProfile | null;
  teamBProfile?: TeamMetricsProfile | null;
  teamNeedsByAbbr?: Record<string, TeamNeedsProfile>;
  priorCritiques?: CrossModelCritique[];
}): string {
  const {
    caseData,
    question,
    variationPrompt,
    conditioningRegime,
    roundNumber,
    trade,
    teamAProfile,
    teamBProfile,
    teamNeedsByAbbr,
    priorCritiques,
  } = params;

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
      const fmtFull = (arr: TradeAssetItem[]) =>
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
        `Trade Swap Detail: ${trade.title}\n- ${trade.teamAName} Outgoing: ${fmtFull(trade.teamAOutgoing)}\n- ${trade.teamBName} Outgoing: ${fmtFull(trade.teamBOutgoing)}\n- Model 1 BPM Δ (Team A / B): ${trade.model1BpmDeltaTeamA ?? '—'} (${trade.model1BpmGateTeamA ? 'PASS' : 'FAIL'}) / ${trade.model1BpmDeltaTeamB ?? '—'} (${trade.model1BpmGateTeamB ? 'PASS' : 'FAIL'}) · Model 2 Positive Lineup (> 0): ${m2A} / ${m2B}\n- |ΔBPM|: ${trade.bpmGap ?? '—'} | SalaryScreen: ${trade.salaryScreen ?? 'NEEDS_REVIEW'}`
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
      `Expected Outcome Reference: ${question.expectedReferenceAnswer || caseData.expectedOutcome}`
    );
  }

  if (conditioningRegime === 'full_context_multiturn') {
    if (teamAProfile) {
      const defs =
        teamNeedsByAbbr?.[teamAProfile.abbreviation]?.deficiencies ?? [];
      parts.push(
        `Team A Profile:\n${formatTeamMetricsSummary(teamAProfile)}\nModel 1 Deficiencies (<50th pct): ${defs.length > 0 ? defs.join(', ') : 'None'}`
      );
    }
    if (teamBProfile) {
      const defs =
        teamNeedsByAbbr?.[teamBProfile.abbreviation]?.deficiencies ?? [];
      parts.push(
        `Team B Profile:\n${formatTeamMetricsSummary(teamBProfile)}\nModel 1 Deficiencies (<50th pct): ${defs.length > 0 ? defs.join(', ') : 'None'}`
      );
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

  return parts.join('\n\n');
}
