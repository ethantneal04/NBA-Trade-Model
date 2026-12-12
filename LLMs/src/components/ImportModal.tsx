import { AlertCircle, CheckCircle2, FileSpreadsheet, Upload, X } from 'lucide-react';
import { useState } from 'react';
import { EXPECTED_TABLE_SCHEMAS } from '../placeholders/dataPlaceholders';
import type {
  CourtLabWorkspaceState,
  CrossModelCritique,
  DatasetTableKey,
  LlmTradeRankingEntry,
  ModelEvaluationRun,
  NonLlmModelOutput,
  PreExistingLlmConfig,
  PriorKnowledgeCase,
  BenchmarkQuestion,
  TeamMetricsProfile,
  TestSplitBenchmarkRow,
  UploadedDatasetTable,
} from '../types/courtlab';
import {
  buildUploadedDatasetTable,
  detectDatasetTableKey,
  downloadEmptyCsvTemplate,
  downloadLlmRunsTemplate,
  downloadNonLlmOutputTemplate,
  downloadTeamMetricsTemplate,
  validateTableHeaders,
} from '../utils/csvJsonEngine';

export interface LlmBenchmarkImportPayload {
  llmModels?: PreExistingLlmConfig[];
  priorCases?: PriorKnowledgeCase[];
  questions?: BenchmarkQuestion[];
  modelRuns?: ModelEvaluationRun[];
  critiques?: CrossModelCritique[];
  testSplitRows?: TestSplitBenchmarkRow[];
}

interface ImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  activeTradeId: string;
  onUploadDataset: (table: UploadedDatasetTable) => void;
  onImportNonLlmOutput: (output: NonLlmModelOutput) => void;
  onImportLlmRuns: (runs: ModelEvaluationRun[]) => void;
  onImportLlmTradeRankings: (rankings: Record<string, LlmTradeRankingEntry>) => void;
  onImportLlmBenchmark: (payload: LlmBenchmarkImportPayload) => void;
  onImportTeamMetrics: (profiles: TeamMetricsProfile[]) => void;
  onRestoreWorkspace: (snapshot: CourtLabWorkspaceState) => void;
}

export function ImportModal({
  isOpen,
  onClose,
  activeTradeId,
  onUploadDataset,
  onImportNonLlmOutput,
  onImportLlmRuns,
  onImportLlmTradeRankings,
  onImportLlmBenchmark,
  onImportTeamMetrics,
  onRestoreWorkspace,
}: ImportModalProps) {
  const [selectedCsvTarget, setSelectedCsvTarget] = useState<'auto' | DatasetTableKey>('auto');
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  if (!isOpen) return null;

  async function handleFiles(fileList: FileList | null) {
    if (!fileList || fileList.length === 0) return;
    const file = fileList[0];
    setFeedback(null);

    try {
      const text = await file.text();
      if (file.name.toLowerCase().endsWith('.csv')) {
        const preliminary = buildUploadedDatasetTable(
          selectedCsvTarget === 'auto' ? 'player_games' : selectedCsvTarget,
          file.name,
          text
        );
        if (preliminary.headers.length === 0) {
          setFeedback({
            type: 'error',
            message: 'CSV appears empty or missing header columns.',
          });
          return;
        }
        const detected =
          selectedCsvTarget === 'auto'
            ? detectDatasetTableKey(file.name, preliminary.headers)
            : selectedCsvTarget;

        if (!detected) {
          setFeedback({
            type: 'error',
            message:
              'Could not auto-detect which R-pipeline table this CSV belongs to. Pick the target table manually above.',
          });
          return;
        }

        const validation = validateTableHeaders(detected, preliminary.headers);
        const finalTable: UploadedDatasetTable = {
          ...preliminary,
          key: detected,
        };
        onUploadDataset(finalTable);
        setFeedback({
          type: 'success',
          message: validation.valid
            ? `Loaded ${file.name} into "${EXPECTED_TABLE_SCHEMAS[detected].label}" (${finalTable.totalRowsInFile.toLocaleString()} rows).`
            : `Loaded ${file.name} into "${EXPECTED_TABLE_SCHEMAS[detected].label}" (${finalTable.totalRowsInFile.toLocaleString()} rows). Missing expected key columns: ${validation.missingKeys.join(', ')}.`,
        });
        return;
      }

      if (file.name.toLowerCase().endsWith('.json')) {
        const parsed = JSON.parse(text) as unknown;

        if (
          parsed &&
          typeof parsed === 'object' &&
          'datasets' in parsed &&
          'priorCases' in parsed
        ) {
          onRestoreWorkspace(parsed as CourtLabWorkspaceState);
          setFeedback({
            type: 'success',
            message: `Restored full CourtLab workspace snapshot from ${file.name}.`,
          });
          return;
        }

        if (Array.isArray(parsed)) {
          if (
            parsed.length > 0 &&
            typeof parsed[0] === 'object' &&
            parsed[0] !== null &&
            'teamId' in parsed[0] &&
            'offensiveRating' in parsed[0]
          ) {
            onImportTeamMetrics(parsed as TeamMetricsProfile[]);
            setFeedback({
              type: 'success',
              message: `Imported ${parsed.length} team metrics profiles from ${file.name}.`,
            });
            return;
          }
          onImportLlmRuns(parsed as ModelEvaluationRun[]);
          setFeedback({
            type: 'success',
            message: `Imported ${parsed.length} LLM evaluation run records from ${file.name}.`,
          });
          return;
        }

        if (
          parsed &&
          typeof parsed === 'object' &&
          'teamId' in parsed &&
          'offensiveRating' in parsed
        ) {
          onImportTeamMetrics([parsed as TeamMetricsProfile]);
          setFeedback({
            type: 'success',
            message: `Imported team metrics for "${(parsed as TeamMetricsProfile).teamName || (parsed as TeamMetricsProfile).teamId}".`,
          });
          return;
        }

        if (
          parsed &&
          typeof parsed === 'object' &&
          'tradeId' in parsed &&
          'top1PredictedClass' in parsed
        ) {
          onImportNonLlmOutput(parsed as NonLlmModelOutput);
          setFeedback({
            type: 'success',
            message: `Imported Non-LLM trade model output for "${(parsed as NonLlmModelOutput).tradeId}".`,
          });
          return;
        }

        if (
          parsed &&
          typeof parsed === 'object' &&
          'rankings' in parsed &&
          parsed.rankings &&
          typeof parsed.rankings === 'object'
        ) {
          const rankings = parsed.rankings as Record<string, LlmTradeRankingEntry>;
          onImportLlmTradeRankings(rankings);
          setFeedback({
            type: 'success',
            message: `Imported ${Object.keys(rankings).length} LLM trade rankings from ${file.name}.`,
          });
          return;
        }

        if (
          parsed &&
          typeof parsed === 'object' &&
          ('modelRuns' in parsed || 'llmModels' in parsed || 'critiques' in parsed)
        ) {
          const bench = parsed as LlmBenchmarkImportPayload;
          onImportLlmBenchmark(bench);
          setFeedback({
            type: 'success',
            message: `Imported ${bench.modelRuns?.length ?? 0} Arena runs and ${bench.critiques?.length ?? 0} critiques from ${file.name}.`,
          });
          return;
        }

        setFeedback({
          type: 'error',
          message:
            'JSON structure not recognized. Expected Team Metrics JSON, Non-LLM Output JSON, LLM Trade Rankings JSON, LLM Benchmark JSON, or full CourtLab Workspace Snapshot.',
        });
        return;
      }

      setFeedback({
        type: 'error',
        message: 'Unsupported file type. Please upload a .csv or .json file.',
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message:
          err instanceof Error ? err.message : 'Failed to parse uploaded file.',
      });
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="import-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-[1px] p-4"
    >
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-xl shadow-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div>
            <h2
              id="import-modal-title"
              className="text-base font-semibold text-slate-900"
            >
              Import NBA Datasets or Model Outputs
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Runs locally in your browser. Nothing is uploaded to external
              servers.
            </p>
          </div>
          <button
            type="button"
            aria-label="Close import modal"
            onClick={onClose}
            className="p-1.5 text-slate-500 hover:text-slate-900 rounded-md cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          <div className="space-y-1.5">
            <label
              htmlFor="csv-target-select"
              className="block text-xs font-medium text-slate-700"
            >
              CSV Target Table (used when uploading .csv files)
            </label>
            <select
              id="csv-target-select"
              value={selectedCsvTarget}
              onChange={(e) =>
                setSelectedCsvTarget(e.target.value as 'auto' | DatasetTableKey)
              }
              className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:border-blue-700"
            >
              <option value="auto">
                Auto-detect from filename or key columns
              </option>
              <option value="player_games">
                nba_player_games_2010_2026.csv
              </option>
              <option value="team_games">nba_team_games_2010_2026.csv</option>
              <option value="player_stints">
                nba_player_stints_2010_2026.csv
              </option>
              <option value="player_team_seasons">
                nba_player_team_seasons_2010_2026.csv
              </option>
            </select>
          </div>

          <label
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              void handleFiles(e.dataTransfer.files);
            }}
            className="flex flex-col items-center justify-center border border-dashed border-slate-300 hover:border-blue-700 bg-slate-50 hover:bg-blue-50/40 rounded-lg p-8 text-center transition-colors cursor-pointer"
          >
            <Upload className="w-6 h-6 text-blue-700 mb-2" />
            <span className="text-sm font-semibold text-slate-900">
              Drop a .csv or .json file here, or click to browse
            </span>
            <span className="text-xs text-slate-500 mt-1">
              Supports llm_trade_rankings.json, llm_benchmark.json, Team
              Metrics / Non-LLM JSON, or optional R-pipeline CSVs
            </span>
            <input
              type="file"
              accept=".csv,.json"
              className="sr-only"
              onChange={(e) => void handleFiles(e.target.files)}
            />
          </label>

          {feedback && (
            <div
              className={`p-3 rounded-lg border text-xs flex items-start gap-2.5 ${
                feedback.type === 'success'
                  ? 'bg-green-50 border-green-200 text-green-800'
                  : 'bg-red-50 border-red-200 text-red-800'
              }`}
            >
              {feedback.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              )}
              <span>{feedback.message}</span>
            </div>
          )}

          <div className="border-t border-slate-200 pt-4 space-y-2">
            <div className="text-xs font-medium text-slate-700">
              Need an empty schema template first?
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => downloadEmptyCsvTemplate('player_games')}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded cursor-pointer"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                Player Games CSV
              </button>
              <button
                type="button"
                onClick={() => downloadNonLlmOutputTemplate(activeTradeId)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded cursor-pointer"
              >
                Non-LLM Output JSON
              </button>
              <button
                type="button"
                onClick={downloadLlmRunsTemplate}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded cursor-pointer"
              >
                LLM Runs JSON
              </button>
              <button
                type="button"
                onClick={() => downloadTeamMetricsTemplate('BOS')}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded cursor-pointer"
              >
                Team Metrics JSON
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
