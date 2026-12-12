import { ArrowRight, Download, ExternalLink, Upload } from 'lucide-react';
import {
  EXPECTED_TABLE_SCHEMAS,
  GITHUB_REPO_REFERENCE_URL,
} from '../placeholders/dataPlaceholders';
import type {
  CourtLabWorkspaceState,
  DatasetTableKey,
  WorkspaceTab,
} from '../types/courtlab';
import { computeWorkspaceReadiness } from '../utils/consensusEngine';
import {
  downloadEmptyCsvTemplate,
  downloadLlmRunsTemplate,
  downloadNonLlmOutputTemplate,
  exportWorkspaceSnapshot,
} from '../utils/csvJsonEngine';

interface OverviewViewProps {
  state: CourtLabWorkspaceState;
  onNavigate: (tab: WorkspaceTab) => void;
  onOpenImport: () => void;
}

export function OverviewView({
  state,
  onNavigate,
  onOpenImport,
}: OverviewViewProps) {
  const readiness = computeWorkspaceReadiness(state);
  const tableKeys: DatasetTableKey[] = [
    'player_games',
    'team_games',
    'player_stints',
    'player_team_seasons',
  ];

  const moduleRows = [
    {
      name: '01. Base NBA Datasets (2010–2026)',
      status:
        readiness.uploadedDatasetCount > 0
          ? `${readiness.uploadedDatasetCount} of ${readiness.totalDatasetTables} CSV tables loaded`
          : 'Awaiting CSV upload',
      populated: readiness.uploadedDatasetCount > 0,
      targetTab: 'trade-lab' as WorkspaceTab,
      actionLabel: 'Inspect Schemas',
    },
    {
      name: '02. Non-LLM Trade Model Outputs',
      status:
        readiness.populatedNonLlmCount > 0
          ? `${readiness.populatedNonLlmCount} trade output populated`
          : 'Awaiting model output JSON / hook',
      populated: readiness.populatedNonLlmCount > 0,
      targetTab: 'trade-lab' as WorkspaceTab,
      actionLabel: 'Open Trade Lab',
    },
    {
      name: '03. Pre-Existing LLM Slots & 3 Case Types',
      status: `${readiness.authoredCaseCount} of 3 cases authored · ${readiness.configuredModelCount} models configured`,
      populated:
        readiness.authoredCaseCount > 0 || readiness.configuredModelCount > 0,
      targetTab: 'llm-arena' as WorkspaceTab,
      actionLabel: 'Open LLM Arena',
    },
    {
      name: '04. Multi-Model Runs & Cross-Critiques',
      status:
        readiness.populatedLlmRunCount > 0
          ? `${readiness.populatedLlmRunCount} runs · ${readiness.populatedCritiqueCount} critiques`
          : 'Awaiting LLM responses & critiques',
      populated: readiness.populatedLlmRunCount > 0,
      targetTab: 'llm-arena' as WorkspaceTab,
      actionLabel: 'Review Arena',
    },
    {
      name: '05. Workshop (18 min) & Professor Demo Brief',
      status: `${readiness.completedMemberBriefCount} of ${readiness.totalMemberCount} member parts filled`,
      populated: readiness.completedMemberBriefCount > 0,
      targetTab: 'workshop-demo' as WorkspaceTab,
      actionLabel: 'Open Workshop Suite',
    },
  ];

  return (
    <div className="space-y-10">
      <section className="bg-white border border-slate-200 rounded-xl p-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-8 space-y-4">
            <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-slate-500">
              <span>NBA Trade Evaluation Platform</span>
              <span aria-hidden="true">·</span>
              <span>Model 1 + Model 2 Non-LLM Suite</span>
              <span aria-hidden="true">·</span>
              <span>Multi-LLM Benchmark Arena</span>
            </div>

            <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 text-balance max-w-2xl">
              NBA Trade Model Workbench &amp; Multi-LLM Benchmark Arena
            </h1>

            <p className="text-base text-slate-600 leading-relaxed max-w-2xl">
              Synced read-only with the upstream{' '}
              <code className="font-mono text-slate-800">
                nba_trade_recommender
              </code>{' '}
              pipeline (Model 1 7-metric needs screen + BPM gate and Model 2
              240-minute rotation quality ranker), paired with 2025–26 30-team
              metrics, CBA salary screening, and Naive vs. Context-Conditioned
              LLM ranking.
            </p>

            <div className="pt-2 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={onOpenImport}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-md transition-colors cursor-pointer"
              >
                <Upload className="w-4 h-4" />
                Upload CSV or JSON Data
              </button>
              <button
                type="button"
                onClick={() => onNavigate('workshop-demo')}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 rounded-md transition-colors cursor-pointer"
              >
                Open Workshop &amp; Demo Suite
                <ArrowRight className="w-4 h-4" />
              </button>
              <a
                href={GITHUB_REPO_REFERENCE_URL}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-2.5 text-sm font-medium text-slate-600 hover:text-blue-700 transition-colors"
              >
                Upstream R Pipeline (Read-Only)
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          </div>

          <div className="lg:col-span-4 bg-slate-50 border border-slate-200 rounded-lg p-5 space-y-4">
            <h2 className="text-sm font-semibold text-slate-900">
              End-to-End Experimental Pipeline
            </h2>
            <ol className="space-y-3 text-xs text-slate-700">
              <li className="flex items-start gap-3">
                <span className="font-mono text-slate-500 shrink-0">01.</span>
                <span>
                  Ingest R-preprocessed 2010–2026 NBA tables (`player_games`,
                  `team_games`, `player_stints`, `player_team_seasons`).
                </span>
              </li>
              <li className="flex items-start gap-3">
                <span className="font-mono text-slate-500 shrink-0">02.</span>
                <span>
                  Bind Non-LLM quantitative trade outputs, Top-1 + remaining
                  class confidences, and latency/throughput stats.
                </span>
              </li>
              <li className="flex items-start gap-3">
                <span className="font-mono text-slate-500 shrink-0">03.</span>
                <span>
                  Evaluate pre-existing LLMs (e.g., Hugging Face) across 3 prior
                  cases, Easy/Medium/Hard tiers, and Naive vs. Conditioned
                  regimes.
                </span>
              </li>
              <li className="flex items-start gap-3">
                <span className="font-mono text-slate-500 shrink-0">04.</span>
                <span>
                  Resolve divergent answers as Hard Cases via extra context
                  rounds and cross-model critiques, then present in Workshop &amp;
                  Demo.
                </span>
              </li>
            </ol>
          </div>
        </div>
      </section>

      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              01. Placeholder &amp; Data Slot Readiness
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Live status of every data-dependent module in the workspace.
            </p>
          </div>
          <button
            type="button"
            onClick={() => exportWorkspaceSnapshot(state)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Export Workspace JSON
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                <th className="py-3 px-6">Workspace Module</th>
                <th className="py-3 px-6">Current State</th>
                <th className="py-3 px-6">Integration Path</th>
                <th className="py-3 px-6 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-sm">
              {moduleRows.map((row) => (
                <tr key={row.name} className="hover:bg-slate-50/70">
                  <td className="py-3.5 px-6 font-medium text-slate-900">
                    {row.name}
                  </td>
                  <td className="py-3.5 px-6 font-mono text-xs tabular-nums">
                    <span
                      className={
                        row.populated ? 'text-green-700' : 'text-amber-700'
                      }
                    >
                      {row.populated ? 'Populated' : 'Blank / Awaiting Input'}
                    </span>
                    <span className="text-slate-400 mx-2">·</span>
                    <span className="text-slate-600">{row.status}</span>
                  </td>
                  <td className="py-3.5 px-6 text-xs text-slate-600">
                    In-app CSV/JSON upload or{' '}
                    <code className="font-mono text-slate-800">
                      src/placeholders/dataPlaceholders.ts
                    </code>
                  </td>
                  <td className="py-3.5 px-6 text-right">
                    <button
                      type="button"
                      onClick={() => onNavigate(row.targetTab)}
                      className="text-xs font-semibold text-blue-700 hover:text-blue-900 cursor-pointer whitespace-nowrap"
                    >
                      {row.actionLabel} →
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="flex items-center justify-between gap-4">
            <h2 className="text-base font-semibold text-slate-900">
              02. Upstream CSV Schema Alignment
            </h2>
            <span className="text-xs font-mono text-slate-500">
              4 R-Pipeline Tables
            </span>
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">
            Upload full or sampled CSV files generated by{' '}
            <code className="font-mono text-slate-800">
              load_base_data_final.R
            </code>
            , or download empty schema headers to verify column formatting.
          </p>

          <div className="divide-y divide-slate-200 border border-slate-200 rounded-lg">
            {tableKeys.map((key) => {
              const schema = EXPECTED_TABLE_SCHEMAS[key];
              const uploaded = state.datasets[key];
              return (
                <div
                  key={key}
                  className="p-3.5 flex items-center justify-between gap-4 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-medium text-slate-900 truncate">
                      {schema.label}
                    </div>
                    <div className="font-mono text-slate-500 truncate mt-0.5">
                      {uploaded.fileName
                        ? `${uploaded.fileName} (${uploaded.totalRowsInFile.toLocaleString()} rows)`
                        : `${schema.expectedFileName} · Awaiting file`}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => downloadEmptyCsvTemplate(key)}
                    className="px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    CSV Template
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="flex items-center justify-between gap-4">
            <h2 className="text-base font-semibold text-slate-900">
              03. Blank JSON Output Templates
            </h2>
            <span className="text-xs font-mono text-slate-500">
              Non-LLM &amp; LLM Hooks
            </span>
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">
            Export pre-structured empty JSON templates matching the exact fields
            expected by the Non-LLM Model Workbench and Multi-LLM Arena.
          </p>

          <div className="space-y-3 pt-1">
            <div className="p-4 border border-slate-200 rounded-lg flex items-center justify-between gap-4">
              <div>
                <div className="text-sm font-medium text-slate-900">
                  Non-LLM Trade Output Payload
                </div>
                <div className="text-xs text-slate-500 mt-0.5">
                  Includes win-delta, net rating, Top-1 &amp; remaining class
                  confidences, latency &amp; throughput.
                </div>
              </div>
              <button
                type="button"
                onClick={() => downloadNonLlmOutputTemplate(state.activeTradeId)}
                className="px-3 py-1.5 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-md whitespace-nowrap shrink-0 cursor-pointer"
              >
                Download JSON
              </button>
            </div>

            <div className="p-4 border border-slate-200 rounded-lg flex items-center justify-between gap-4">
              <div>
                <div className="text-sm font-medium text-slate-900">
                  Multi-LLM Evaluation Runs Array
                </div>
                <div className="text-xs text-slate-500 mt-0.5">
                  Includes model ID, case ID, question ID, conditioning regime,
                  round number &amp; accuracy grade.
                </div>
              </div>
              <button
                type="button"
                onClick={downloadLlmRunsTemplate}
                className="px-3 py-1.5 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-md whitespace-nowrap shrink-0 cursor-pointer"
              >
                Download JSON
              </button>
            </div>

            <div className="p-4 border border-slate-200 rounded-lg flex items-center justify-between gap-4">
              <div>
                <div className="text-sm font-medium text-slate-900">
                  Code-Level Placeholder Reference
                </div>
                <div className="text-xs text-slate-500 mt-0.5">
                  Inspect typed TypeScript hook signatures for Hugging Face and
                  R/Python outputs.
                </div>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('data-hooks')}
                className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md whitespace-nowrap shrink-0 cursor-pointer"
              >
                View Hooks
              </button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
