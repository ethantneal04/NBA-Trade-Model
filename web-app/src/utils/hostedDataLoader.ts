import { createInitialWorkspaceState } from '../placeholders/dataPlaceholders';
import type {
  AlgorithmModificationLog,
  BenchmarkQuestion,
  CourtLabWorkspaceState,
  CrossModelCritique,
  DatasetStatisticsSpec,
  DatasetTableKey,
  LiteratureNoveltySpec,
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

async function fetchJsonSafe<T>(url: string): Promise<T | null> {
  try {
    const res = await fetch(url, { cache: 'no-cache' });
    if (!res.ok) return null;
    const contentType = res.headers.get('content-type') ?? '';
    if (!contentType.includes('application/json') && !url.endsWith('.json')) {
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

/**
 * Loads static JSON and CSV files hosted in `public/data/` (`./data/...`)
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
