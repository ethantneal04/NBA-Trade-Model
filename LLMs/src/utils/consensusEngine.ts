import type {
  CourtLabWorkspaceState,
  DatasetTableKey,
  ModelEvaluationRun,
} from '../types/courtlab';

export interface ConsensusEvaluation {
  status: 'awaiting_outputs' | 'easy_unanimous' | 'hard_escalate';
  label: string;
  detail: string;
  populatedRunCount: number;
  distinctPredictions: string[];
  averageTop1ConfidencePct: number | null;
  averageAccuracyGradePct: number | null;
  recommendedAction: string;
}

/**
 * Evaluates multi-model consensus according to the professor's proposal notes:
 * - Fewer than 2 populated outputs -> Awaiting Outputs
 * - All populated models predict the same outcome -> Easy / Unanimous Consensus
 * - Models diverge -> Average metrics & escalate as Hard Case for extra context rounds
 */
export function evaluateConsensus(
  runs: ModelEvaluationRun[]
): ConsensusEvaluation {
  const populated = runs.filter(
    (r) => r.predictedClass.trim() !== '' || r.answerText.trim() !== ''
  );

  if (populated.length < 2) {
    return {
      status: 'awaiting_outputs',
      label: 'Awaiting Model Outputs',
      detail:
        populated.length === 0
          ? 'No model responses recorded for this question/regime yet.'
          : '1 model recorded; supply at least 2 model runs to measure consensus.',
      populatedRunCount: populated.length,
      distinctPredictions: populated
        .map((r) => r.predictedClass.trim())
        .filter(Boolean),
      averageTop1ConfidencePct:
        populated[0]?.top1ConfidencePct ?? null,
      averageAccuracyGradePct:
        populated[0]?.accuracyGradePct ?? null,
      recommendedAction:
        'Upload LLM runs JSON or populate code hooks for 2+ pre-existing models.',
    };
  }

  const predictions = populated
    .map((r) => r.predictedClass.trim())
    .filter(Boolean);
  const distinct = Array.from(new Set(predictions.map((p) => p.toLowerCase())));

  const confValues = populated
    .map((r) => r.top1ConfidencePct)
    .filter((v): v is number => v !== null && Number.isFinite(v));
  const avgConf =
    confValues.length > 0
      ? Number(
          (confValues.reduce((a, b) => a + b, 0) / confValues.length).toFixed(1)
        )
      : null;

  const accValues = populated
    .map((r) => r.accuracyGradePct)
    .filter((v): v is number => v !== null && Number.isFinite(v));
  const avgAcc =
    accValues.length > 0
      ? Number(
          (accValues.reduce((a, b) => a + b, 0) / accValues.length).toFixed(1)
        )
      : null;

  if (distinct.length === 1 && predictions.length === populated.length) {
    return {
      status: 'easy_unanimous',
      label: 'Unanimous Consensus (Easy Case)',
      detail: `All ${populated.length} models agree on "${predictions[0]}".`,
      populatedRunCount: populated.length,
      distinctPredictions: Array.from(new Set(predictions)),
      averageTop1ConfidencePct: avgConf,
      averageAccuracyGradePct: avgAcc,
      recommendedAction:
        'Classified as Easy agreement. Optionally verify against non-LLM ground truth.',
    };
  }

  return {
    status: 'hard_escalate',
    label: 'Divergent Outputs (Escalate as Hard Case)',
    detail: `Models produced ${Math.max(distinct.length, 2)} differing answers across ${populated.length} runs.`,
    populatedRunCount: populated.length,
    distinctPredictions: Array.from(new Set(predictions)),
    averageTop1ConfidencePct: avgConf,
    averageAccuracyGradePct: avgAcc,
    recommendedAction:
      'Escalate to next context round: inject additional background stats, hypotheses, and cross-model critiques.',
  };
}

export interface WorkspaceReadinessSummary {
  uploadedDatasetCount: number;
  totalDatasetTables: number;
  populatedNonLlmCount: number;
  configuredModelCount: number;
  authoredCaseCount: number;
  populatedLlmRunCount: number;
  populatedCritiqueCount: number;
  completedMemberBriefCount: number;
  totalMemberCount: number;
}

export function computeWorkspaceReadiness(
  state: CourtLabWorkspaceState
): WorkspaceReadinessSummary {
  const tableKeys: DatasetTableKey[] = [
    'player_games',
    'team_games',
    'player_stints',
    'player_team_seasons',
  ];
  const uploadedDatasetCount = tableKeys.filter(
    (k) => state.datasets[k].fileName !== null
  ).length;

  const populatedNonLlmCount = Object.values(state.nonLlmOutputs).filter(
    (out) =>
      out.status === 'populated' ||
      out.projectedWinDeltaTeamA !== null ||
      out.top1ConfidencePct !== null
  ).length;

  const configuredModelCount = state.llmModels.filter(
    (m) => m.downloadUrl.trim() !== '' || !m.displayName.includes('Slot')
  ).length;

  const authoredCaseCount = state.priorCases.filter(
    (c) =>
      c.priorKnowledgeHypothesis.trim() !== '' ||
      c.expectedOutcome.trim() !== ''
  ).length;

  const populatedLlmRunCount = state.modelRuns.filter(
    (r) => r.answerText.trim() !== '' || r.predictedClass.trim() !== ''
  ).length;

  const populatedCritiqueCount = state.critiques.filter(
    (c) => c.critiqueText.trim() !== ''
  ).length;

  const completedMemberBriefCount = state.teamMembers.filter(
    (m) =>
      m.designSummary.trim() !== '' ||
      m.noveltyHighlight.trim() !== '' ||
      m.contributionToProject.trim() !== ''
  ).length;

  return {
    uploadedDatasetCount,
    totalDatasetTables: tableKeys.length,
    populatedNonLlmCount,
    configuredModelCount,
    authoredCaseCount,
    populatedLlmRunCount,
    populatedCritiqueCount,
    completedMemberBriefCount,
    totalMemberCount: state.teamMembers.length,
  };
}
