import { Check, Copy, Download, RotateCcw, Upload } from 'lucide-react';
import { useState } from 'react';
import { EXPECTED_TABLE_SCHEMAS } from '../placeholders/dataPlaceholders';
import type { CourtLabWorkspaceState, DatasetTableKey } from '../types/courtlab';
import {
  downloadEmptyCsvTemplate,
  downloadLlmRunsTemplate,
  downloadNonLlmOutputTemplate,
  downloadTeamMetricsTemplate,
  exportWorkspaceSnapshot,
} from '../utils/csvJsonEngine';

interface DataHooksViewProps {
  state: CourtLabWorkspaceState;
  hostedSources: string[];
  onOpenImport: () => void;
  onReloadHostedData: () => void;
  onResetWorkspace: () => void;
}

const CODE_SNIPPET_NON_LLM = `// File: src/placeholders/dataPlaceholders.ts
export async function runNonLlmTradeModelHook(
  proposal: TradeProposal
): Promise<NonLlmModelOutput> {
  // Replace with your R/Python endpoint or local JSON loader:
  return {
    tradeId: proposal.id,
    modelName: "YourNonLlmModel",
    status: "populated",
    projectedWinDeltaTeamA: 3.4,
    projectedWinDeltaTeamB: -1.8,
    netRatingDeltaTeamA: 2.1,
    netRatingDeltaTeamB: -1.2,
    stintEfficiencyShift: 0.04,
    salaryCapDeltaMillions: -2.5,
    top1PredictedClass: "Positive_Team_A",
    top1ConfidencePct: 78.4,
    remainingClasses: [
      { label: "Neutral", confidencePct: 14.2 },
      { label: "Negative_Team_A", confidencePct: 7.4 }
    ],
    latencyMs: 14.2,
    throughputPerSec: 70.4,
    featureAttributions: [],
    notes: ""
  };
}`;

const CODE_SNIPPET_LLM_HOOK = `// File: src/placeholders/dataPlaceholders.ts
export async function queryPreExistingLlmHook({
  model,
  caseData,
  question,
  conditioningRegime,
  roundNumber,
}): Promise<ModelEvaluationRun | null> {
  // Wire to your Hugging Face / local inference script or static JSON logs:
  return {
    id: \`run-\${model.id}-\${question.id}-r\${roundNumber}\`,
    modelId: model.id,
    caseId: caseData.id,
    questionId: question.id,
    conditioningRegime,
    roundNumber,
    answerText: "...",
    predictedClass: "...",
    top1ConfidencePct: null,
    remainingClasses: [],
    accuracyGradePct: null,
    commonKnowledgeAlignment: "ungraded",
    latencyMs: null,
    throughputPerSec: null,
  };
}`;

export function DataHooksView({
  state,
  hostedSources,
  onOpenImport,
  onReloadHostedData,
  onResetWorkspace,
}: DataHooksViewProps) {
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  async function handleCopy(id: string, text: string) {
    await navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1500);
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            04. Data Ingestion &amp; Typed Code Hooks
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Drop JSON or CSV files into <code className="font-mono">public/data/</code>{' '}
            in GitHub so every visitor loads them automatically without{' '}
            <code className="font-mono">localStorage</code>, or import files for
            this session.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onReloadHostedData}
            className="px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md cursor-pointer"
          >
            Reload Hosted Data
          </button>
          <button
            type="button"
            onClick={onOpenImport}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-md cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            Import CSV / JSON
          </button>
          <button
            type="button"
            onClick={() => exportWorkspaceSnapshot(state)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 rounded-md cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Export Snapshot JSON
          </button>
        </div>
      </div>

      <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-2 text-xs">
        <div className="font-semibold text-slate-900">
          Hosted Repository Data Status (<code className="font-mono">public/data/</code>)
        </div>
        <p className="text-slate-600">
          {hostedSources.length > 0
            ? `Automatically loaded from hosted static files: ${hostedSources.join(', ')}.`
            : 'All hosted placeholder files in public/data/ are currently empty. To publish data for all visitors without localStorage, export your snapshot as public/data/courtlab_workspace.json (or populate public/data/team_metrics.json, trades_and_non_llm.json, llm_benchmark.json, workshop_demo.json, or manifest.json for CSVs).'}
        </p>
      </section>

      {/* Downloadable Templates */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <h2 className="text-base font-semibold text-slate-900">
          Empty Schema Templates &amp; R-Pipeline Column Reference
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {(Object.keys(EXPECTED_TABLE_SCHEMAS) as DatasetTableKey[]).map(
            (key) => {
              const s = EXPECTED_TABLE_SCHEMAS[key];
              const uploaded = state.datasets[key];
              return (
                <div
                  key={key}
                  className="p-4 border border-slate-200 rounded-lg space-y-2 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-900">
                      {s.label}
                    </span>
                    <button
                      type="button"
                      onClick={() => downloadEmptyCsvTemplate(key)}
                      className="px-2.5 py-1 font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 rounded cursor-pointer"
                    >
                      Download CSV
                    </button>
                  </div>
                  <p className="text-slate-600">{s.description}</p>
                  <div className="font-mono text-[11px] text-slate-500">
                    Keys: {s.requiredKeyColumns.join(', ')} ·{' '}
                    {uploaded.fileName
                      ? `Loaded (${uploaded.totalRowsInFile.toLocaleString()} rows)`
                      : 'Not loaded'}
                  </div>
                </div>
              );
            }
          )}
        </div>

        <div className="pt-2 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => downloadNonLlmOutputTemplate(state.activeTradeId)}
            className="px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md cursor-pointer"
          >
            Download Non-LLM Output Template (.json)
          </button>
          <button
            type="button"
            onClick={downloadLlmRunsTemplate}
            className="px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md cursor-pointer"
          >
            Download LLM Runs Template (.json)
          </button>
          <button
            type="button"
            onClick={() => downloadTeamMetricsTemplate(state.selectedTeamId || 'BOS')}
            className="px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md cursor-pointer"
          >
            Download Team Metrics Template (.json)
          </button>
        </div>
      </section>

      {/* Code Hook Contracts */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">
              Code Hook 01: Non-LLM Trade Model Adapter
            </h2>
            <button
              type="button"
              onClick={() => handleCopy('nonllm', CODE_SNIPPET_NON_LLM)}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-600 hover:text-slate-900 bg-slate-100 rounded cursor-pointer"
            >
              {copiedId === 'nonllm' ? (
                <>
                  <Check className="w-3.5 h-3.5 text-green-700" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  Copy
                </>
              )}
            </button>
          </div>
          <pre className="p-4 bg-slate-900 text-slate-100 rounded-lg text-[11px] font-mono overflow-x-auto leading-relaxed">
            {CODE_SNIPPET_NON_LLM}
          </pre>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">
              Code Hook 02: Pre-Existing LLM Query Adapter
            </h2>
            <button
              type="button"
              onClick={() => handleCopy('llm', CODE_SNIPPET_LLM_HOOK)}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-600 hover:text-slate-900 bg-slate-100 rounded cursor-pointer"
            >
              {copiedId === 'llm' ? (
                <>
                  <Check className="w-3.5 h-3.5 text-green-700" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  Copy
                </>
              )}
            </button>
          </div>
          <pre className="p-4 bg-slate-900 text-slate-100 rounded-lg text-[11px] font-mono overflow-x-auto leading-relaxed">
            {CODE_SNIPPET_LLM_HOOK}
          </pre>
        </div>
      </section>

      {/* Reset Workspace */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">
            Reset Session View to Blank Placeholders
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Clears in-memory session changes and restores every dataset, model
            output, and workshop note back to its blank state.
          </p>
        </div>

        {!confirmReset ? (
          <button
            type="button"
            onClick={() => setConfirmReset(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-red-700 bg-red-50 hover:bg-red-100 border border-red-200 rounded-md cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset All Data
          </button>
        ) : (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                onResetWorkspace();
                setConfirmReset(false);
              }}
              className="px-3.5 py-2 text-xs font-semibold text-white bg-red-700 hover:bg-red-800 rounded-md cursor-pointer"
            >
              Confirm Blank Reset
            </button>
            <button
              type="button"
              onClick={() => setConfirmReset(false)}
              className="px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md cursor-pointer"
            >
              Cancel
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
