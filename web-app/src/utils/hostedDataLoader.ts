import {
  createInitialWorkspaceState,
  NBA_TEAMS_CATALOG,
} from '../placeholders/dataPlaceholders';
import type {
  AlgorithmModificationLog,
  BenchmarkQuestion,
  CourtLabWorkspaceState,
  CrossModelCritique,
  DatasetStatisticsSpec,
  DatasetTableKey,
  LiteratureNoveltySpec,
  LlmTradeRankingEntry,
  ModelEvaluationRun,
  NonLlmModelOutput,
  OpenSourceAttribution,
  PreExistingLlmConfig,
  PriorKnowledgeCase,
  ProcessingComponentSpec,
  TeamMemberContribution,
  TeamMetricsProfile,
  TestSplitBenchmarkRow,
  TradeProposal,
} from '../types/courtlab';
import {
  buildUploadedDatasetTable,
  extractTeamMetricsFromTeamGamesCsv,
} from './csvJsonEngine';

const UPSTREAM_GENERATED_TRADES_URL =
  'https://raw.githubusercontent.com/ethantneal04/NBA-Trade-Model/main/nba_trade_checker/generated_trades.json';

interface UpstreamGeneratedTradePlayer {
  player_id: string;
  name: string;
  team: string;
  position?: string;
  season_games?: number;
  season_bpm?: number | null;
  season_per?: number | null;
}

interface UpstreamGeneratedTradesPayload {
  source_season_end_year?: number;
  needs_review_trades?: Array<{
    status?: string;
    player_a: UpstreamGeneratedTradePlayer;
    player_b: UpstreamGeneratedTradePlayer;
    performance_similarity_score?: number | null;
  }>;
}

async function fetchJsonSafe<T>(url: string): Promise<T | null> {
  try {
    const res = await fetch(url, { cache: 'no-cache' });
    if (!res.ok) return null;
    const contentType = res.headers.get('content-type') ?? '';
    if (
      !contentType.includes('application/json') &&
      !contentType.includes('text/plain') &&
      !url.endsWith('.json')
    ) {
      return null;
    }
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

async function fetchTextSafe(url: string): Promise<string | null> {
  try {
    const res = await fetch(url, { cache: 'no-cache' });
    if (!res.ok) return null;
    const text = await res.text();
    if (text.trimStart().startsWith('<!doctype') || text.trimStart().startsWith('<html')) {
      return null;
    }
    return text;
  } catch {
    return null;
  }
}

interface DataManifest {
  csvFiles?: Partial<Record<DatasetTableKey, string | null>>;
}

interface TradesAndNonLlmPayload {
  trades?: TradeProposal[];
  nonLlmOutputs?: Record<string, NonLlmModelOutput>;
}

interface LlmBenchmarkPayload {
  llmModels?: PreExistingLlmConfig[];
  priorCases?: PriorKnowledgeCase[];
  questions?: BenchmarkQuestion[];
  modelRuns?: ModelEvaluationRun[];
  critiques?: CrossModelCritique[];
  testSplitRows?: TestSplitBenchmarkRow[];
}

interface WorkshopDemoPayload {
  datasetStats?: Partial<DatasetStatisticsSpec>;
  teamMembers?: TeamMemberContribution[];
  processingComponents?: ProcessingComponentSpec[];
  algorithmLogs?: AlgorithmModificationLog[];
  attributions?: OpenSourceAttribution[];
  literatureNovelty?: Partial<LiteratureNoveltySpec>;
}

export interface HostedLoadResult {
  state: CourtLabWorkspaceState;
  loadedSources: string[];
}

function tradePairKey(aName: string, bName: string): string {
  return [aName.trim().toLowerCase(), bName.trim().toLowerCase()]
    .sort()
    .join('|');
}

/**
 * Loads static JSON and CSV files hosted in `public/data/` (`./data/...`)
 * plus live read-only updates from `ethantneal04/NBA-Trade-Model` (`main`)
 * so every visitor sees populated data automatically without localStorage.
 */
export async function loadHostedDataFiles(): Promise<HostedLoadResult> {
  const state = createInitialWorkspaceState();
  const loadedSources: string[] = [];

  // 1. Optional full workspace snapshot (`./data/courtlab_workspace.json`)
  const fullSnapshot = await fetchJsonSafe<Partial<CourtLabWorkspaceState>>(
    './data/courtlab_workspace.json'
  );
  if (fullSnapshot && typeof fullSnapshot === 'object') {
    Object.assign(state, {
      ...state,
      ...fullSnapshot,
      datasets: { ...state.datasets, ...(fullSnapshot.datasets ?? {}) },
      datasetStats: {
        ...state.datasetStats,
        ...(fullSnapshot.datasetStats ?? {}),
      },
      teamMetrics: {
        ...state.teamMetrics,
        ...(fullSnapshot.teamMetrics ?? {}),
      },
      literatureNovelty: {
        ...state.literatureNovelty,
        ...(fullSnapshot.literatureNovelty ?? {}),
      },
    });
    loadedSources.push('courtlab_workspace.json');
  }

  // 2. Modular Team Metrics (`./data/team_metrics.json`)
  const teamMetricsList = await fetchJsonSafe<TeamMetricsProfile[]>(
    './data/team_metrics.json'
  );
  if (Array.isArray(teamMetricsList) && teamMetricsList.length > 0) {
    for (const p of teamMetricsList) {
      const key = p.teamId || p.abbreviation;
      if (key) {
        state.teamMetrics[key] = { ...p, teamId: key, status: 'populated' };
      }
    }
    if (!state.selectedTeamId) {
      state.selectedTeamId = state.teamMetrics.BOS
        ? 'BOS'
        : teamMetricsList[0].teamId || teamMetricsList[0].abbreviation || '';
    }
    loadedSources.push('team_metrics.json');
  }

  // 3. Modular Trades & Non-LLM Outputs (`./data/trades_and_non_llm.json`)
  const tradesPayload = await fetchJsonSafe<TradesAndNonLlmPayload>(
    './data/trades_and_non_llm.json'
  );
  if (tradesPayload) {
    if (Array.isArray(tradesPayload.trades) && tradesPayload.trades.length > 0) {
      state.trades = tradesPayload.trades;
      state.activeTradeId = tradesPayload.trades[0].id;
      loadedSources.push('trades_and_non_llm.json');
    }
    if (
      tradesPayload.nonLlmOutputs &&
      Object.keys(tradesPayload.nonLlmOutputs).length > 0
    ) {
      state.nonLlmOutputs = {
        ...state.nonLlmOutputs,
        ...tradesPayload.nonLlmOutputs,
      };
      if (!loadedSources.includes('trades_and_non_llm.json')) {
        loadedSources.push('trades_and_non_llm.json');
      }
    }
  }

  // 3b. Live read-only check of upstream generated_trades.json on GitHub main
  const liveGeneratedTrades = await fetchJsonSafe<UpstreamGeneratedTradesPayload>(
    UPSTREAM_GENERATED_TRADES_URL
  );
  if (liveGeneratedTrades?.needs_review_trades?.length) {
    const existingKeys = new Set(
      state.trades
        .filter(
          (t) => t.teamAOutgoing.length === 1 && t.teamBOutgoing.length === 1
        )
        .map((t) => tradePairKey(t.teamAOutgoing[0].name, t.teamBOutgoing[0].name))
    );
    const endYear = liveGeneratedTrades.source_season_end_year ?? 2026;
    const seasonStr = `${endYear - 1}-${String(endYear).slice(-2)}`;
    const teamNameByAbbr = Object.fromEntries(
      NBA_TEAMS_CATALOG.map((t) => [t.abbreviation, t.name])
    );

    const newTrades: TradeProposal[] = [];
    liveGeneratedTrades.needs_review_trades.forEach((item, idx) => {
      const a = item.player_a;
      const b = item.player_b;
      const key = tradePairKey(a.name, b.name);
      if (existingKeys.has(key)) return;
      existingKeys.add(key);

      const bpmGap =
        a.season_bpm != null && b.season_bpm != null
          ? Number(Math.abs(a.season_bpm - b.season_bpm).toFixed(2))
          : null;
      const deltaA =
        a.season_bpm != null && b.season_bpm != null
          ? Number((b.season_bpm - a.season_bpm).toFixed(2))
          : null;
      const deltaB =
        a.season_bpm != null && b.season_bpm != null
          ? Number((a.season_bpm - b.season_bpm).toFixed(2))
          : null;
      const sim = item.performance_similarity_score ?? null;
      newTrades.push({
        id: `live-repo-gen-${endYear}-${idx + 1}`,
        title: `${a.team} ↔ ${b.team}: ${a.name} for ${b.name}`,
        season: seasonStr,
        teamAName: teamNameByAbbr[a.team] ?? a.team,
        teamBName: teamNameByAbbr[b.team] ?? b.team,
        teamAOutgoing: [
          {
            id: `player-${a.player_id}`,
            name: a.name,
            assetType: 'player',
            position: a.position,
            salaryMillions: null,
            notes: `${a.season_games ?? '—'} GP · BPM ${
              a.season_bpm != null ? `${a.season_bpm >= 0 ? '+' : ''}${a.season_bpm}` : '—'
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
              b.season_bpm != null ? `${b.season_bpm >= 0 ? '+' : ''}${b.season_bpm}` : '—'
            } · PER ${b.season_per ?? '—'}`,
          },
        ],
        tradeContext: `Live from GitHub main generated_trades.json · Similarity ${sim ?? '—'} · |ΔBPM| ${bpmGap ?? '—'}.`,
        salaryScreen: 'NEEDS_REVIEW',
        salaryMatchMethod: 'bpm_similarity_only',
        bpmGap,
        similarityScore: sim,
        capDeltaMillions: null,
        sourceRepoFile: 'nba_trade_checker/generated_trades.json (live main)',
        model1BpmDeltaTeamA: deltaA,
        model1BpmDeltaTeamB: deltaB,
        model1BpmGateTeamA: deltaA !== null ? deltaA >= -1.5 : null,
        model1BpmGateTeamB: deltaB !== null ? deltaB >= -1.5 : null,
        model2EstimatedImpactTeamA:
          deltaA !== null && deltaA > 0 ? Number((deltaA * 0.125).toFixed(3)) : null,
        model2EstimatedImpactTeamB:
          deltaB !== null && deltaB > 0 ? Number((deltaB * 0.125).toFixed(3)) : null,
      });
    });

    if (newTrades.length > 0) {
      state.trades = [...newTrades, ...state.trades];
    }
    loadedSources.push('github:main/generated_trades.json');
  }

  // 3c. Optional Pre-Computed LLM Trade Rankings (`./data/llm_trade_rankings.json`)
  const rankingsPayload = await fetchJsonSafe<{
    rankings?: Record<string, LlmTradeRankingEntry>;
  }>('./data/llm_trade_rankings.json');
  if (
    rankingsPayload?.rankings &&
    Object.keys(rankingsPayload.rankings).length > 0
  ) {
    state.llmTradeRankings = {
      ...state.llmTradeRankings,
      ...rankingsPayload.rankings,
    };
    loadedSources.push('llm_trade_rankings.json');
  }

  // 3d. Official Model 1 & Model 2 Recommender Summary (`./data/recommender_models.json`)
  const recommenderPayload = await fetchJsonSafe<
    import('../types/courtlab').RecommenderModelsSummary
  >('./data/recommender_models.json');
  if (recommenderPayload && typeof recommenderPayload === 'object') {
    state.recommenderModels = recommenderPayload;
    loadedSources.push('recommender_models.json');
  }

  // 4. Modular LLM Benchmark (`./data/llm_benchmark.json`)
  const llmPayload = await fetchJsonSafe<LlmBenchmarkPayload>(
    './data/llm_benchmark.json'
  );
  if (llmPayload) {
    let used = false;
    if (Array.isArray(llmPayload.llmModels) && llmPayload.llmModels.length > 0) {
      state.llmModels = llmPayload.llmModels;
      used = true;
    }
    if (Array.isArray(llmPayload.priorCases) && llmPayload.priorCases.length > 0) {
      state.priorCases = llmPayload.priorCases;
      used = true;
    }
    if (Array.isArray(llmPayload.questions) && llmPayload.questions.length > 0) {
      state.questions = llmPayload.questions;
      used = true;
    }
    if (Array.isArray(llmPayload.modelRuns) && llmPayload.modelRuns.length > 0) {
      state.modelRuns = llmPayload.modelRuns;
      used = true;
    }
    if (Array.isArray(llmPayload.critiques) && llmPayload.critiques.length > 0) {
      state.critiques = llmPayload.critiques;
      used = true;
    }
    if (
      Array.isArray(llmPayload.testSplitRows) &&
      llmPayload.testSplitRows.length > 0
    ) {
      state.testSplitRows = llmPayload.testSplitRows;
      used = true;
    }
    if (used) loadedSources.push('llm_benchmark.json');
  }

  // 5. Modular Workshop & Demo (`./data/workshop_demo.json`)
  const workshopPayload = await fetchJsonSafe<WorkshopDemoPayload>(
    './data/workshop_demo.json'
  );
  if (workshopPayload && Object.keys(workshopPayload).length > 0) {
    if (workshopPayload.datasetStats) {
      state.datasetStats = {
        ...state.datasetStats,
        ...workshopPayload.datasetStats,
      };
    }
    if (
      Array.isArray(workshopPayload.teamMembers) &&
      workshopPayload.teamMembers.length > 0
    ) {
      state.teamMembers = workshopPayload.teamMembers;
    }
    if (
      Array.isArray(workshopPayload.processingComponents) &&
      workshopPayload.processingComponents.length > 0
    ) {
      state.processingComponents = workshopPayload.processingComponents;
    }
    if (
      Array.isArray(workshopPayload.algorithmLogs) &&
      workshopPayload.algorithmLogs.length > 0
    ) {
      state.algorithmLogs = workshopPayload.algorithmLogs;
    }
    if (
      Array.isArray(workshopPayload.attributions) &&
      workshopPayload.attributions.length > 0
    ) {
      state.attributions = workshopPayload.attributions;
    }
    if (workshopPayload.literatureNovelty) {
      state.literatureNovelty = {
        ...state.literatureNovelty,
        ...workshopPayload.literatureNovelty,
      };
    }
    loadedSources.push('workshop_demo.json');
  }

  // 6. Optional Hosted CSV Files via `./data/manifest.json`
  const manifest = await fetchJsonSafe<DataManifest>('./data/manifest.json');
  if (manifest?.csvFiles) {
    const keys: DatasetTableKey[] = [
      'player_games',
      'team_games',
      'player_stints',
      'player_team_seasons',
    ];
    for (const key of keys) {
      const fileName = manifest.csvFiles[key];
      if (!fileName) continue;
      const csvText = await fetchTextSafe(`./data/${fileName}`);
      if (!csvText) continue;
      const table = buildUploadedDatasetTable(key, fileName, csvText);
      state.datasets[key] = table;
      if (key === 'team_games' && table.rows.length > 0) {
        const extracted = extractTeamMetricsFromTeamGamesCsv(table.rows);
        state.teamMetrics = { ...state.teamMetrics, ...extracted };
      }
      loadedSources.push(fileName);
    }
  }

  return { state, loadedSources };
}
