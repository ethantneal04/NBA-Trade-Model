export type WorkspaceTab =
  | 'team-explorer'
  | 'overview'
  | 'trade-lab'
  | 'llm-arena'
  | 'workshop-demo'
  | 'data-hooks';

export type DatasetTableKey =
  | 'player_games'
  | 'team_games'
  | 'player_stints'
  | 'player_team_seasons';

export interface UploadedDatasetTable {
  key: DatasetTableKey;
  fileName: string | null;
  uploadedAt: string | null;
  headers: string[];
  rows: Record<string, string | number | null>[];
  totalRowsInFile: number;
  truncatedForPreview: boolean;
}

export interface ClassSampleSplit {
  id: string;
  className: string;
  trainCount: number | null;
  testCount: number | null;
}

export interface TrainingExampleRow {
  id: string;
  split: 'train' | 'test';
  inputSummary: string;
  featureVectorSummary: string;
  groundTruthLabel: string;
  notes: string;
}

export interface DatasetStatisticsSpec {
  sourceUrl: string;
  datasetName: string;
  totalSizeDescription: string;
  attributeCount: number | null;
  totalSamples: number | null;
  trainingTestRatio: string;
  samplesPerClass: ClassSampleSplit[];
  trainingExamples: TrainingExampleRow[];
}

export interface TradeAssetItem {
  id: string;
  name: string;
  assetType: 'player' | 'pick' | 'cash_exception';
  position?: string;
  salaryMillions?: number | null;
  notes?: string;
}

export interface TradeProposal {
  id: string;
  title: string;
  season: string;
  teamAName: string;
  teamBName: string;
  teamAOutgoing: TradeAssetItem[];
  teamBOutgoing: TradeAssetItem[];
  tradeContext: string;
  salaryScreen?: 'PASS' | 'NEEDS_REVIEW' | 'FAIL';
  salaryMatchMethod?: string;
  bpmGap?: number | null;
  similarityScore?: number | null;
  capDeltaMillions?: number | null;
  sourceRepoFile?: string;
  model1BpmDeltaTeamA?: number | null;
  model1BpmDeltaTeamB?: number | null;
  model1BpmGateTeamA?: boolean | null;
  model1BpmGateTeamB?: boolean | null;
  model2EstimatedImpactTeamA?: number | null;
  model2EstimatedImpactTeamB?: number | null;
}

export interface ClassConfidenceItem {
  label: string;
  confidencePct: number | null;
}

export interface NonLlmModelOutput {
  tradeId: string;
  modelName: string;
  status: 'awaiting_input' | 'populated';
  projectedWinDeltaTeamA: number | null;
  projectedWinDeltaTeamB: number | null;
  netRatingDeltaTeamA: number | null;
  netRatingDeltaTeamB: number | null;
  stintEfficiencyShift: number | null;
  salaryCapDeltaMillions: number | null;
  top1PredictedClass: string;
  top1ConfidencePct: number | null;
  remainingClasses: ClassConfidenceItem[];
  latencyMs: number | null;
  throughputPerSec: number | null;
  featureAttributions: { feature: string; weight: number | null }[];
  notes: string;
}

export type CaseTypeIndex = 1 | 2 | 3;
export type DifficultyLevel = 'easy' | 'medium' | 'hard';
export type ConditioningRegime =
  | 'naive'
  | 'background_hypothesis'
  | 'full_context_multiturn';

export interface PriorKnowledgeCase {
  id: string;
  caseType: CaseTypeIndex;
  title: string;
  linkedTradeId: string;
  priorKnowledgeHypothesis: string;
  expectedOutcome: string;
  commonKnowledgeBasis: string;
  supportingContext: string;
}

export interface PromptVariation {
  id: string;
  label: string;
  promptText: string;
  changeNotes: string;
}

export interface BenchmarkQuestion {
  id: string;
  caseId: string;
  difficulty: DifficultyLevel;
  baseQuery: string;
  expectedReferenceAnswer: string;
  variations: PromptVariation[];
}

export interface PreExistingLlmConfig {
  id: string;
  displayName: string;
  providerOrHub: string;
  downloadUrl: string;
  parameterCount: string;
  roleInExperiment: string;
  acknowledgement: string;
}

export interface ModelEvaluationRun {
  id: string;
  modelId: string;
  caseId: string;
  questionId: string;
  conditioningRegime: ConditioningRegime;
  roundNumber: number;
  answerText: string;
  predictedClass: string;
  top1ConfidencePct: number | null;
  remainingClasses: ClassConfidenceItem[];
  accuracyGradePct: number | null;
  commonKnowledgeAlignment: 'ungraded' | 'aligned' | 'partial' | 'misaligned';
  latencyMs: number | null;
  throughputPerSec: number | null;
}

export interface CrossModelCritique {
  id: string;
  caseId: string;
  questionId: string;
  roundNumber: number;
  reviewerModelId: string;
  targetModelId: string;
  critiqueText: string;
  identifiedFlawOrGap: string;
  suggestedContextAddition: string;
  revisedTargetPrediction: string;
  confidenceDeltaPct: number | null;
}

export interface TestSplitBenchmarkRow {
  id: string;
  modelId: string;
  modelLabel: string;
  easyAccuracyPct: number | null;
  easyTop1ConfPct: number | null;
  hardAccuracyPct: number | null;
  hardTop1ConfPct: number | null;
  selfCreatedAccuracyPct: number | null;
  selfCreatedTop1ConfPct: number | null;
  notes: string;
}

export interface TeamMemberContribution {
  id: string;
  memberName: string;
  roleTitle: string;
  ownedComponent: string;
  designSummary: string;
  noveltyHighlight: string;
  lessonsLearned: string;
  contributionToProject: string;
}

export interface ProcessingComponentSpec {
  id: string;
  name: string;
  ownership: 'team_contributed' | 'open_source_package';
  purpose: string;
  inputContract: string;
  outputContract: string;
  codeWalkthroughTitle: string;
  codeWalkthroughFileLabel: string;
  codeWalkthroughSnippet: string;
  codeWalkthroughNotes: string;
}

export interface AlgorithmModificationLog {
  id: string;
  targetComponent: string;
  baselineApproach: string;
  modifiedConfiguration: string;
  rationaleAndEffect: string;
}

export interface OpenSourceAttribution {
  id: string;
  packageName: string;
  category: 'dataset' | 'open_source_code' | 'pretrained_llm';
  url: string;
  licenseOrNotes: string;
  howUsed: string;
}

export interface LiteratureNoveltySpec {
  problemStatement: string;
  existingLiteratureContext: string;
  projectNoveltySummary: string;
  deltaOverOpenSource: string;
  selfCreatedTestDataSummary: string;
}

export interface TeamMetricSeriesPoint {
  label: string;
  offensiveRating: number | null;
  defensiveRating: number | null;
  netRating: number | null;
  pace: number | null;
}

export interface TeamMetricsProfile {
  teamId: string;
  nbaTeamId?: string;
  teamName: string;
  abbreviation: string;
  season: string;
  status: 'awaiting_input' | 'populated';
  gamesPlayed?: number | null;
  offensiveRating: number | null;
  defensiveRating: number | null;
  netRating: number | null;
  pace: number | null;
  pointsPerGame: number | null;
  oppPointsPerGame: number | null;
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
  wins: number | null;
  losses: number | null;
  trendSeries: TeamMetricSeriesPoint[];
}

export interface LlmTradeRankingEntry {
  tradeId: string;
  teamId: string;
  naiveScore: number | null;
  naiveRationale: string;
  contextScore: number | null;
  contextRationale: string;
  modelName: string;
  updatedAt: string;
  naiveInputPrompt?: string;
  contextInputPrompt?: string;
}

export interface RecommenderCategorySpec {
  category: string;
  teamMetric: string;
  playerMetric: string;
  direction: 'higher' | 'lower';
}

export interface Model1ValidationRow {
  population: string;
  tradesRepresented: number;
  sides: number;
  successful: number;
  recommended: number;
  correct: number;
  incorrect: number;
  precisionPct: number;
  recallPct: number;
  f1: number;
  coveragePct: number;
  baselinePct: number;
  precisionLiftPp: number;
  meanEloChange: number;
  medianEloChange: number;
}

export interface CombinedValidationRow {
  approach: string;
  n: number;
  recommended: number;
  correct: number;
  incorrect: number;
  accuracyPct: number;
  precisionPct: number;
  recallPct: number;
  f1: number;
  precisionLiftPp: number;
}

export interface RecommenderFigureAsset {
  key: string;
  title: string;
  caption: string;
  src: string;
  remoteUrl: string;
}

export interface TeamNeedsProfile {
  teamId: string;
  teamName: string;
  deficiencyCount: number;
  deficiencies: string[];
  metrics: Record<
    string,
    {
      label: string;
      value: number | null;
      favorablePercentile: number;
      isDeficiency: boolean;
    }
  >;
}

export interface RecommenderModelsSummary {
  syncedAtUtc: string;
  sourceRepo: string;
  sourceBranch: string;
  dataAvailabilityNote: string;
  snapshotEndDate: string;
  syncedTradeCoverage: {
    totalTrades: number;
    eitherSidePassesModel1BpmGate: number;
    bothSidesPassModel1BpmGate: number;
  };
  model1: {
    name: string;
    role: string;
    bpmDeltaThreshold: number;
    needsAlignmentMin: number;
    weaknessPercentileThreshold: number;
    rollingWindowGames: number;
    priorSeasonMinMinutes: number;
    currentSeasonSkillMinMinutes: number;
    checksContractsOrCba: boolean;
    categories: RecommenderCategorySpec[];
    eloBenchmark: {
      gamesEvaluated: number;
      eloAccuracyPct: number;
      homeBaselineAccuracyPct: number;
      eloBrier: number;
      homeBaselineBrier: number;
      eloLogLoss: number;
      homeBaselineLogLoss: number;
    };
    validationRows: Model1ValidationRow[];
  };
  model2: {
    name: string;
    role: string;
    rotationMinutesTotal: number;
    maxPlayerMinutes: number;
    precedingTeamGames: number;
    minBpmCoveragePct: number;
    roleCompatibilityFeatures: string[];
    qualityFormula: string;
    retainsNegativeChanges: boolean;
    checksContractsOrCba: boolean;
    sampleFiltering: {
      positiveIncomingParticipation: number;
      excludedBelowCoverage: number;
      evaluated: number;
    };
    validationMetrics: {
      n: number;
      actualImprovements: number;
      predictedImprovements: number;
      correctImprovements: number;
      incorrectImprovements: number;
      missedImprovements: number;
      correctNonImprovements: number;
      accuracyPct: number;
      precisionPct: number;
      recallPct: number;
      f1: number;
      specificityPct: number;
      unconditionalRatePct: number;
      precisionLiftPp: number;
      spearmanR: number;
      spearmanP: number;
      kendallTau: number;
      kendallP: number;
    };
  };
  combinedValidation: {
    productionPolicy: string;
    scorableComparison: CombinedValidationRow[];
  };
  financeCollectionReport: {
    source_repo?: string;
    source_snapshot?: string;
    historical_player_rows?: number;
    team_payroll_rows?: number;
    cap_rows?: number;
    limitations?: string[];
  } | null;
  figures: RecommenderFigureAsset[];
  teamNeedsByAbbr: Record<string, TeamNeedsProfile>;
}

export interface CourtLabWorkspaceState {
  datasets: Record<DatasetTableKey, UploadedDatasetTable>;
  datasetStats: DatasetStatisticsSpec;
  selectedTeamId: string;
  teamMetrics: Record<string, TeamMetricsProfile>;
  trades: TradeProposal[];
  activeTradeId: string;
  nonLlmOutputs: Record<string, NonLlmModelOutput>;
  llmTradeRankings: Record<string, LlmTradeRankingEntry>;
  recommenderModels: RecommenderModelsSummary | null;
  llmModels: PreExistingLlmConfig[];
  priorCases: PriorKnowledgeCase[];
  questions: BenchmarkQuestion[];
  modelRuns: ModelEvaluationRun[];
  critiques: CrossModelCritique[];
  testSplitRows: TestSplitBenchmarkRow[];
  teamMembers: TeamMemberContribution[];
  processingComponents: ProcessingComponentSpec[];
  algorithmLogs: AlgorithmModificationLog[];
  attributions: OpenSourceAttribution[];
  literatureNovelty: LiteratureNoveltySpec;
}
