import { useEffect, useState } from 'react';
import { DataHooksView } from './components/DataHooksView';
import { ImportModal } from './components/ImportModal';
import { LlmArenaView } from './components/LlmArenaView';
import { OverviewView } from './components/OverviewView';
import { TeamExplorerPage } from './components/TeamExplorerPage';
import { TopBar } from './components/TopBar';
import { TradeLabView } from './components/TradeLabView';
import { WorkshopDemoView } from './components/WorkshopDemoView';
import {
  createInitialWorkspaceState,
  GITHUB_REPO_REFERENCE_URL,
} from './placeholders/dataPlaceholders';
import type {
  CourtLabWorkspaceState,
  LlmTradeRankingEntry,
  ModelEvaluationRun,
  NonLlmModelOutput,
  TeamMetricsProfile,
  UploadedDatasetTable,
  WorkspaceTab,
} from './types/courtlab';
import { extractTeamMetricsFromTeamGamesCsv } from './utils/csvJsonEngine';
import { loadHostedDataFiles } from './utils/hostedDataLoader';

const ENABLED_TABS = new Set<WorkspaceTab>([
  'team-explorer',
  'trade-lab',
  'llm-arena',
]);

export default function App() {
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('team-explorer');
  const visibleTab: WorkspaceTab = ENABLED_TABS.has(activeTab)
    ? activeTab
    : 'team-explorer';
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [state, setState] = useState<CourtLabWorkspaceState>(
    createInitialWorkspaceState
  );
  const [hostedSources, setHostedSources] = useState<string[]>([]);

  async function refreshFromHostedData() {
    const result = await loadHostedDataFiles();
    setState(result.state);
    setHostedSources(result.loadedSources);
  }

  useEffect(() => {
    let active = true;
    void loadHostedDataFiles().then((result) => {
      if (!active) return;
      setState(result.state);
      setHostedSources(result.loadedSources);
    });
    return () => {
      active = false;
    };
  }, []);

  function handleUploadDataset(table: UploadedDatasetTable) {
    setState((prev) => {
      let nextTeamMetrics = prev.teamMetrics;
      if (table.key === 'team_games' && table.rows.length > 0) {
        const extracted = extractTeamMetricsFromTeamGamesCsv(table.rows);
        if (Object.keys(extracted).length > 0) {
          nextTeamMetrics = { ...prev.teamMetrics, ...extracted };
        }
      }
      return {
        ...prev,
        datasets: {
          ...prev.datasets,
          [table.key]: table,
        },
        teamMetrics: nextTeamMetrics,
        datasetStats: {
          ...prev.datasetStats,
          attributeCount:
            prev.datasetStats.attributeCount ?? table.headers.length,
          totalSamples:
            prev.datasetStats.totalSamples ?? table.totalRowsInFile,
        },
      };
    });
  }

  function handleImportTeamMetrics(profiles: TeamMetricsProfile[]) {
    setState((prev) => {
      const next = { ...prev.teamMetrics };
      for (const p of profiles) {
        const key = p.teamId || p.abbreviation;
        if (key) {
          next[key] = { ...p, teamId: key, status: 'populated' };
        }
      }
      return {
        ...prev,
        teamMetrics: next,
      };
    });
  }

  function handleImportNonLlmOutput(output: NonLlmModelOutput) {
    setState((prev) => ({
      ...prev,
      nonLlmOutputs: {
        ...prev.nonLlmOutputs,
        [output.tradeId]: { ...output, status: 'populated' },
      },
    }));
  }

  function handleImportLlmRuns(runs: ModelEvaluationRun[]) {
    setState((prev) => {
      const map = new Map(prev.modelRuns.map((r) => [r.id, r]));
      for (const r of runs) {
        map.set(r.id, r);
      }
      return {
        ...prev,
        modelRuns: Array.from(map.values()),
      };
    });
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC] text-[#0F172A]">
      <TopBar
        activeTab={visibleTab}
        onSelectTab={setActiveTab}
        onOpenImport={() => setImportModalOpen(true)}
      />

      <main className="flex-1 w-full max-w-[1360px] mx-auto px-6 py-8">
        {visibleTab === 'team-explorer' && (
          <TeamExplorerPage
            state={state}
            onSelectTeam={(selectedTeamId) =>
              setState((prev) => ({ ...prev, selectedTeamId }))
            }
            onInspectTradeInLab={(tradeId) => {
              setState((prev) => ({ ...prev, activeTradeId: tradeId }));
              setActiveTab('trade-lab');
            }}
            onMergeLlmTradeRankings={(updates: Record<string, LlmTradeRankingEntry>) =>
              setState((prev) => ({
                ...prev,
                llmTradeRankings: {
                  ...prev.llmTradeRankings,
                  ...updates,
                },
              }))
            }
          />
        )}

        {visibleTab === 'overview' && (
          <OverviewView
            state={state}
            onNavigate={setActiveTab}
            onOpenImport={() => setImportModalOpen(true)}
          />
        )}

        {visibleTab === 'trade-lab' && (
          <TradeLabView
            state={state}
            onSelectTrade={(tradeId) =>
              setState((prev) => ({ ...prev, activeTradeId: tradeId }))
            }
            onUpsertTrade={(trade) =>
              setState((prev) => {
                const exists = prev.trades.some((t) => t.id === trade.id);
                return {
                  ...prev,
                  trades: exists
                    ? prev.trades.map((t) => (t.id === trade.id ? trade : t))
                    : [...prev.trades, trade],
                };
              })
            }
            onUpdateNonLlmOutput={handleImportNonLlmOutput}
            onOpenImport={() => setImportModalOpen(true)}
          />
        )}

        {visibleTab === 'llm-arena' && (
          <LlmArenaView
            state={state}
            onUpdateCase={(updated) =>
              setState((prev) => ({
                ...prev,
                priorCases: prev.priorCases.map((c) =>
                  c.id === updated.id ? updated : c
                ),
              }))
            }
            onUpsertQuestion={(updated) =>
              setState((prev) => {
                const exists = prev.questions.some((q) => q.id === updated.id);
                return {
                  ...prev,
                  questions: exists
                    ? prev.questions.map((q) =>
                        q.id === updated.id ? updated : q
                      )
                    : [...prev.questions, updated],
                };
              })
            }
            onUpsertModel={(updated) =>
              setState((prev) => {
                const exists = prev.llmModels.some((m) => m.id === updated.id);
                return {
                  ...prev,
                  llmModels: exists
                    ? prev.llmModels.map((m) =>
                        m.id === updated.id ? updated : m
                      )
                    : [...prev.llmModels, updated],
                };
              })
            }
            onUpsertRun={(run) =>
              setState((prev) => {
                const exists = prev.modelRuns.some((r) => r.id === run.id);
                return {
                  ...prev,
                  modelRuns: exists
                    ? prev.modelRuns.map((r) => (r.id === run.id ? run : r))
                    : [...prev.modelRuns, run],
                };
              })
            }
            onUpsertRunsBatch={(newRuns) =>
              setState((prev) => {
                const map = new Map(prev.modelRuns.map((r) => [r.id, r]));
                for (const run of newRuns) {
                  map.set(run.id, run);
                }
                return {
                  ...prev,
                  modelRuns: Array.from(map.values()),
                };
              })
            }
            onAddCritique={(critique) =>
              setState((prev) => ({
                ...prev,
                critiques: [...prev.critiques, critique],
              }))
            }
            onAddCritiquesBatch={(newCritiques) =>
              setState((prev) => ({
                ...prev,
                critiques: [...prev.critiques, ...newCritiques],
              }))
            }
            onDeleteCritique={(id) =>
              setState((prev) => ({
                ...prev,
                critiques: prev.critiques.filter((c) => c.id !== id),
              }))
            }
            onUpdateTestSplitRow={(row) =>
              setState((prev) => ({
                ...prev,
                testSplitRows: prev.testSplitRows.map((item) =>
                  item.id === row.id ? row : item
                ),
              }))
            }
          />
        )}

        {visibleTab === 'workshop-demo' && (
          <WorkshopDemoView
            state={state}
            onUpdateLiteratureNovelty={(literatureNovelty) =>
              setState((prev) => ({ ...prev, literatureNovelty }))
            }
            onUpdateDatasetStats={(datasetStats) =>
              setState((prev) => ({ ...prev, datasetStats }))
            }
            onUpsertTeamMember={(member) =>
              setState((prev) => {
                const exists = prev.teamMembers.some((m) => m.id === member.id);
                return {
                  ...prev,
                  teamMembers: exists
                    ? prev.teamMembers.map((m) =>
                        m.id === member.id ? member : m
                      )
                    : [...prev.teamMembers, member],
                };
              })
            }
            onDeleteTeamMember={(id) =>
              setState((prev) => ({
                ...prev,
                teamMembers: prev.teamMembers.filter((m) => m.id !== id),
              }))
            }
            onUpsertProcessingComponent={(comp) =>
              setState((prev) => ({
                ...prev,
                processingComponents: prev.processingComponents.map((c) =>
                  c.id === comp.id ? comp : c
                ),
              }))
            }
            onUpsertAlgorithmLog={(log) =>
              setState((prev) => ({
                ...prev,
                algorithmLogs: prev.algorithmLogs.map((l) =>
                  l.id === log.id ? log : l
                ),
              }))
            }
            onUpsertAttribution={(attr) =>
              setState((prev) => {
                const exists = prev.attributions.some((a) => a.id === attr.id);
                return {
                  ...prev,
                  attributions: exists
                    ? prev.attributions.map((a) =>
                        a.id === attr.id ? attr : a
                      )
                    : [...prev.attributions, attr],
                };
              })
            }
            onDeleteAttribution={(id) =>
              setState((prev) => ({
                ...prev,
                attributions: prev.attributions.filter((a) => a.id !== id),
              }))
            }
          />
        )}

        {visibleTab === 'data-hooks' && (
          <DataHooksView
            state={state}
            hostedSources={hostedSources}
            onOpenImport={() => setImportModalOpen(true)}
            onReloadHostedData={() => void refreshFromHostedData()}
            onResetWorkspace={() => {
              setState(createInitialWorkspaceState());
              setHostedSources([]);
            }}
          />
        )}
      </main>

      <footer className="border-t border-slate-200 bg-white">
        <div className="max-w-[1360px] mx-auto px-6 py-4 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-500">
          <span>
            CourtLab · NBA Trade Model &amp; Multi-LLM Benchmark Suite
          </span>
          <div className="flex items-center gap-4">
            <a
              href={GITHUB_REPO_REFERENCE_URL}
              target="_blank"
              rel="noreferrer"
              className="hover:text-slate-900"
            >
              Upstream Dataset Repo (Read-Only)
            </a>
            {ENABLED_TABS.has('data-hooks') && (
              <button
                type="button"
                onClick={() => setActiveTab('data-hooks')}
                className="hover:text-slate-900 cursor-pointer"
              >
                Code Hooks &amp; Templates
              </button>
            )}
          </div>
        </div>
      </footer>

      <ImportModal
        isOpen={importModalOpen}
        onClose={() => setImportModalOpen(false)}
        activeTradeId={state.activeTradeId}
        onUploadDataset={handleUploadDataset}
        onImportNonLlmOutput={handleImportNonLlmOutput}
        onImportLlmRuns={handleImportLlmRuns}
        onImportLlmTradeRankings={(rankings) =>
          setState((prev) => ({
            ...prev,
            llmTradeRankings: {
              ...prev.llmTradeRankings,
              ...rankings,
            },
          }))
        }
        onImportLlmBenchmark={(bench) =>
          setState((prev) => ({
            ...prev,
            llmModels:
              Array.isArray(bench.llmModels) && bench.llmModels.length > 0
                ? bench.llmModels
                : prev.llmModels,
            priorCases:
              Array.isArray(bench.priorCases) && bench.priorCases.length > 0
                ? bench.priorCases
                : prev.priorCases,
            questions:
              Array.isArray(bench.questions) && bench.questions.length > 0
                ? bench.questions
                : prev.questions,
            modelRuns: Array.isArray(bench.modelRuns)
              ? bench.modelRuns
              : prev.modelRuns,
            critiques: Array.isArray(bench.critiques)
              ? bench.critiques
              : prev.critiques,
            testSplitRows:
              Array.isArray(bench.testSplitRows) && bench.testSplitRows.length > 0
                ? bench.testSplitRows
                : prev.testSplitRows,
          }))
        }
        onImportTeamMetrics={handleImportTeamMetrics}
        onRestoreWorkspace={(snapshot) => setState(snapshot)}
      />
    </div>
  );
}
