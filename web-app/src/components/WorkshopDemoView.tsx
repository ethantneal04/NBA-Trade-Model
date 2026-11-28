import { ExternalLink, Eye, Pencil, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import type {
  AlgorithmModificationLog,
  CourtLabWorkspaceState,
  DatasetStatisticsSpec,
  LiteratureNoveltySpec,
  OpenSourceAttribution,
  ProcessingComponentSpec,
  TeamMemberContribution,
  TrainingExampleRow,
} from '../types/courtlab';

interface WorkshopDemoViewProps {
  state: CourtLabWorkspaceState;
  onUpdateLiteratureNovelty: (val: LiteratureNoveltySpec) => void;
  onUpdateDatasetStats: (val: DatasetStatisticsSpec) => void;
  onUpsertTeamMember: (member: TeamMemberContribution) => void;
  onDeleteTeamMember: (id: string) => void;
  onUpsertProcessingComponent: (comp: ProcessingComponentSpec) => void;
  onUpsertAlgorithmLog: (log: AlgorithmModificationLog) => void;
  onUpsertAttribution: (attr: OpenSourceAttribution) => void;
  onDeleteAttribution: (id: string) => void;
}

type WorkshopSubTab = 'workshop-parts' | 'demo-workflow' | 'architecture-delta';

export function WorkshopDemoView({
  state,
  onUpdateLiteratureNovelty,
  onUpdateDatasetStats,
  onUpsertTeamMember,
  onDeleteTeamMember,
  onUpsertProcessingComponent,
  onUpsertAlgorithmLog,
  onUpsertAttribution,
  onDeleteAttribution,
}: WorkshopDemoViewProps) {
  const [subTab, setSubTab] = useState<WorkshopSubTab>('workshop-parts');
  const [presentationMode, setPresentationMode] = useState(false);

  const [newExampleSplit, setNewExampleSplit] = useState<'train' | 'test'>('train');
  const [newExampleInput, setNewExampleInput] = useState('');
  const [newExampleFeatures, setNewExampleFeatures] = useState('');
  const [newExampleLabel, setNewExampleLabel] = useState('');

  const [newAttrName, setNewAttrName] = useState('');
  const [newAttrCat, setNewAttrCat] =
    useState<OpenSourceAttribution['category']>('pretrained_llm');
  const [newAttrUrl, setNewAttrUrl] = useState('');
  const [newAttrHow, setNewAttrHow] = useState('');

  const activeTrade =
    state.trades.find((t) => t.id === state.activeTradeId) ?? state.trades[0];
  const activeNonLlm = state.nonLlmOutputs[activeTrade.id];

  function handleAddMember() {
    onUpsertTeamMember({
      id: `member-${Date.now()}`,
      memberName: `Team Member ${state.teamMembers.length + 1}`,
      roleTitle: '',
      ownedComponent: '',
      designSummary: '',
      noveltyHighlight: '',
      lessonsLearned: '',
      contributionToProject: '',
    });
  }

  function handleAddTrainingExample(e: React.FormEvent) {
    e.preventDefault();
    if (!newExampleInput.trim()) return;
    const item: TrainingExampleRow = {
      id: `ex-${Date.now()}`,
      split: newExampleSplit,
      inputSummary: newExampleInput.trim(),
      featureVectorSummary: newExampleFeatures.trim(),
      groundTruthLabel: newExampleLabel.trim(),
      notes: '',
    };
    onUpdateDatasetStats({
      ...state.datasetStats,
      trainingExamples: [...state.datasetStats.trainingExamples, item],
    });
    setNewExampleInput('');
    setNewExampleFeatures('');
    setNewExampleLabel('');
  }

  function handleAddAttribution(e: React.FormEvent) {
    e.preventDefault();
    if (!newAttrName.trim()) return;
    onUpsertAttribution({
      id: `attr-${Date.now()}`,
      packageName: newAttrName.trim(),
      category: newAttrCat,
      url: newAttrUrl.trim(),
      licenseOrNotes: '',
      howUsed: newAttrHow.trim(),
    });
    setNewAttrName('');
    setNewAttrUrl('');
    setNewAttrHow('');
  }

  const teamContributedComps = state.processingComponents.filter(
    (c) => c.ownership === 'team_contributed'
  );

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            03. Workshop (18 min) &amp; Professor Demo Suite
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Structured rubric workspace covering the 15-minute presentation (+3
            min Q&amp;A) and end-to-end professor demo requirements.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {(
              [
                ['workshop-parts', '01. Workshop & Team Parts'],
                ['demo-workflow', '02. Demo Workflow (1)'],
                ['architecture-delta', '03. Architecture & Delta (2 & 3)'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setSubTab(id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  subTab === id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setPresentationMode((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-md border transition-colors cursor-pointer whitespace-nowrap ${
              presentationMode
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-white text-slate-800 border-slate-300 hover:bg-slate-50'
            }`}
          >
            {presentationMode ? (
              <>
                <Pencil className="w-3.5 h-3.5" />
                Switch to Edit Mode
              </>
            ) : (
              <>
                <Eye className="w-3.5 h-3.5" />
                Presentation View
              </>
            )}
          </button>
        </div>
      </div>

      {/* SUB-TAB 1: Workshop Presentation & Per-Member Parts */}
      {subTab === 'workshop-parts' && (
        <div className="space-y-8">
          {/* Literature & Novelty */}
          <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
            <div className="flex items-center justify-between gap-4">
              <h2 className="text-base font-semibold text-slate-900">
                Ideas &amp; Novelty in Context of Existing Literature
              </h2>
              <span className="text-xs font-mono text-slate-500">
                15 min talk + 3 min Q&amp;A
              </span>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 text-sm">
              <div className="space-y-1.5">
                <div className="text-xs font-semibold text-slate-700">
                  Problem Statement
                </div>
                {presentationMode ? (
                  <p className="text-xs text-slate-700 leading-relaxed whitespace-pre-wrap p-3 bg-slate-50 border border-slate-200 rounded-lg min-h-24">
                    {state.literatureNovelty.problemStatement ||
                      'Awaiting problem statement input.'}
                  </p>
                ) : (
                  <textarea
                    rows={4}
                    value={state.literatureNovelty.problemStatement}
                    onChange={(e) =>
                      onUpdateLiteratureNovelty({
                        ...state.literatureNovelty,
                        problemStatement: e.target.value,
                      })
                    }
                    placeholder="Define the NBA trade prediction problem and why both non-LLM & LLM approaches matter..."
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-blue-700"
                  />
                )}
              </div>

              <div className="space-y-1.5">
                <div className="text-xs font-semibold text-slate-700">
                  Existing Literature Context
                </div>
                {presentationMode ? (
                  <p className="text-xs text-slate-700 leading-relaxed whitespace-pre-wrap p-3 bg-slate-50 border border-slate-200 rounded-lg min-h-24">
                    {state.literatureNovelty.existingLiteratureContext ||
                      'Awaiting literature review summary.'}
                  </p>
                ) : (
                  <textarea
                    rows={4}
                    value={state.literatureNovelty.existingLiteratureContext}
                    onChange={(e) =>
                      onUpdateLiteratureNovelty({
                        ...state.literatureNovelty,
                        existingLiteratureContext: e.target.value,
                      })
                    }
                    placeholder="Summarize prior sports analytics / LLM evaluation papers & baselines..."
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-blue-700"
                  />
                )}
              </div>

              <div className="space-y-1.5">
                <div className="text-xs font-semibold text-slate-700">
                  Project Novelty
                </div>
                {presentationMode ? (
                  <p className="text-xs text-slate-700 leading-relaxed whitespace-pre-wrap p-3 bg-slate-50 border border-slate-200 rounded-lg min-h-24">
                    {state.literatureNovelty.projectNoveltySummary ||
                      'Awaiting novelty summary.'}
                  </p>
                ) : (
                  <textarea
                    rows={4}
                    value={state.literatureNovelty.projectNoveltySummary}
                    onChange={(e) =>
                      onUpdateLiteratureNovelty({
                        ...state.literatureNovelty,
                        projectNoveltySummary: e.target.value,
                      })
                    }
                    placeholder="Highlight what is novel: multi-model consensus escalation, cross-critique, conditioning vs. naive..."
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-blue-700"
                  />
                )}
              </div>
            </div>
          </section>

          {/* System Architecture Diagram & Division of Labor */}
          <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <h2 className="text-base font-semibold text-slate-900">
              System Architecture &amp; Division of Labor
            </h2>
            <pre className="p-4 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono text-slate-800 overflow-x-auto leading-relaxed">
{`[1. NBA Data Pipeline (R/hoopR)] ──▶ [2. Non-LLM Trade Model] ──┐
  4 Tables (2010–2026)                  Win/Net Rating + Class Conf │
                                                                    ▼
[3. Pre-Existing Hugging Face LLMs] ◀── Context & Hypotheses ── [4. Consensus & Critique Engine]
  Naive vs. Conditioned Regimes         Easy / Med / Hard Cases     Round-by-Round Peer Critiques`}
            </pre>
          </section>

          {/* Per-Member Presentation ("Present Our Own Part") */}
          <section className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Team Member Parts (&ldquo;Present Our Own Part&rdquo;)
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Each member presents Design, Novelty, Lessons Learned, and
                  Contribution to the overall project.
                </p>
              </div>
              {!presentationMode && (
                <button
                  type="button"
                  onClick={handleAddMember}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 rounded-md cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Member
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {state.teamMembers.map((m) => (
                <div
                  key={m.id}
                  className="bg-white border border-slate-200 rounded-xl p-6 space-y-4"
                >
                  <div className="flex items-start justify-between gap-3 border-b border-slate-200 pb-3">
                    {presentationMode ? (
                      <div>
                        <h3 className="text-base font-semibold text-slate-900">
                          {m.memberName || 'Unnamed Member'}
                        </h3>
                        <div className="text-xs text-slate-500 mt-0.5">
                          {m.roleTitle || 'Role awaiting input'}
                          {m.ownedComponent ? ` · ${m.ownedComponent}` : ''}
                        </div>
                      </div>
                    ) : (
                      <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <input
                          type="text"
                          value={m.memberName}
                          onChange={(e) =>
                            onUpsertTeamMember({
                              ...m,
                              memberName: e.target.value,
                            })
                          }
                          placeholder="Member Name"
                          className="px-2.5 py-1.5 text-sm font-semibold bg-white border border-slate-300 rounded"
                        />
                        <input
                          type="text"
                          value={m.roleTitle}
                          onChange={(e) =>
                            onUpsertTeamMember({
                              ...m,
                              roleTitle: e.target.value,
                            })
                          }
                          placeholder="Assigned Role / Module"
                          className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded"
                        />
                      </div>
                    )}

                    {!presentationMode && state.teamMembers.length > 1 && (
                      <button
                        type="button"
                        aria-label={`Remove ${m.memberName}`}
                        onClick={() => onDeleteTeamMember(m.id)}
                        className="text-slate-400 hover:text-red-600 cursor-pointer p-1"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    {(
                      [
                        ['designSummary', 'Design'],
                        ['noveltyHighlight', 'Novelty'],
                        ['lessonsLearned', 'Lessons Learned'],
                        ['contributionToProject', 'Contribution to Overall Project'],
                      ] as const
                    ).map(([field, label]) => (
                      <div key={field} className="space-y-1">
                        <div className="font-semibold text-slate-700">
                          {label}
                        </div>
                        {presentationMode ? (
                          <p className="text-slate-600 leading-relaxed p-2.5 bg-slate-50 border border-slate-200 rounded min-h-16">
                            {m[field] || '—'}
                          </p>
                        ) : (
                          <textarea
                            rows={2}
                            value={m[field]}
                            onChange={(e) =>
                              onUpsertTeamMember({
                                ...m,
                                [field]: e.target.value,
                              })
                            }
                            placeholder={`Enter ${label.toLowerCase()}...`}
                            className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded"
                          />
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* SUB-TAB 2: Demo Workflow (1) Input -> Processing -> Output */}
      {subTab === 'demo-workflow' && (
        <div className="space-y-8">
          {/* 1A. Input Data Specs & 5-10 Training Examples */}
          <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-slate-900">
                1A. Input Data Source, Split Statistics &amp; 5–10 Training
                Examples
              </h2>
              <a
                href={state.datasetStats.sourceUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:underline"
              >
                {state.datasetStats.sourceUrl}
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div className="p-3.5 border border-slate-200 rounded-lg">
                <div className="text-slate-500">Dataset Size / Rows</div>
                {presentationMode ? (
                  <div className="text-sm font-mono font-semibold text-slate-900 mt-1">
                    {state.datasetStats.totalSizeDescription || '—'}
                  </div>
                ) : (
                  <input
                    type="text"
                    value={state.datasetStats.totalSizeDescription}
                    onChange={(e) =>
                      onUpdateDatasetStats({
                        ...state.datasetStats,
                        totalSizeDescription: e.target.value,
                      })
                    }
                    placeholder="e.g., 429,172 player-game rows"
                    className="w-full mt-1 px-2 py-1 font-mono bg-slate-50 border border-slate-200 rounded"
                  />
                )}
              </div>

              <div className="p-3.5 border border-slate-200 rounded-lg">
                <div className="text-slate-500">Attribute Count</div>
                {presentationMode ? (
                  <div className="text-sm font-mono tabular-nums font-semibold text-slate-900 mt-1">
                    {state.datasetStats.attributeCount ?? '—'}
                  </div>
                ) : (
                  <input
                    type="number"
                    value={state.datasetStats.attributeCount ?? ''}
                    onChange={(e) =>
                      onUpdateDatasetStats({
                        ...state.datasetStats,
                        attributeCount:
                          e.target.value === '' ? null : Number(e.target.value),
                      })
                    }
                    placeholder="—"
                    className="w-full mt-1 px-2 py-1 font-mono bg-slate-50 border border-slate-200 rounded"
                  />
                )}
              </div>

              <div className="p-3.5 border border-slate-200 rounded-lg">
                <div className="text-slate-500">Training : Test Ratio</div>
                {presentationMode ? (
                  <div className="text-sm font-mono font-semibold text-slate-900 mt-1">
                    {state.datasetStats.trainingTestRatio || '—'}
                  </div>
                ) : (
                  <input
                    type="text"
                    value={state.datasetStats.trainingTestRatio}
                    onChange={(e) =>
                      onUpdateDatasetStats({
                        ...state.datasetStats,
                        trainingTestRatio: e.target.value,
                      })
                    }
                    placeholder="e.g., 80:20"
                    className="w-full mt-1 px-2 py-1 font-mono bg-slate-50 border border-slate-200 rounded"
                  />
                )}
              </div>

              <div className="p-3.5 border border-slate-200 rounded-lg">
                <div className="text-slate-500">Uploaded CSVs Live</div>
                <div className="text-sm font-mono tabular-nums font-semibold text-slate-900 mt-1">
                  {
                    Object.values(state.datasets).filter(
                      (d) => d.fileName !== null
                    ).length
                  }{' '}
                  / 4 tables
                </div>
              </div>
            </div>

            {/* Samples Per Class */}
            <div className="border border-slate-200 rounded-lg overflow-hidden">
              <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-700">
                # Samples Per Class (Training vs. Testing)
              </div>
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2.5 px-4">Class Label</th>
                    <th className="py-2.5 px-4 text-right">Train Samples</th>
                    <th className="py-2.5 px-4 text-right">Test Samples</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 font-mono tabular-nums">
                  {state.datasetStats.samplesPerClass.map((cls) => (
                    <tr key={cls.id}>
                      <td className="py-2 px-4 font-sans text-slate-900">
                        {cls.className}
                      </td>
                      <td className="py-2 px-4 text-right">
                        {presentationMode ? (
                          cls.trainCount ?? '—'
                        ) : (
                          <input
                            type="number"
                            value={cls.trainCount ?? ''}
                            onChange={(e) =>
                              onUpdateDatasetStats({
                                ...state.datasetStats,
                                samplesPerClass:
                                  state.datasetStats.samplesPerClass.map(
                                    (item) =>
                                      item.id === cls.id
                                        ? {
                                            ...item,
                                            trainCount:
                                              e.target.value === ''
                                                ? null
                                                : Number(e.target.value),
                                          }
                                        : item
                                  ),
                              })
                            }
                            placeholder="—"
                            className="w-24 px-2 py-1 text-right bg-slate-50 border border-slate-200 rounded"
                          />
                        )}
                      </td>
                      <td className="py-2 px-4 text-right">
                        {presentationMode ? (
                          cls.testCount ?? '—'
                        ) : (
                          <input
                            type="number"
                            value={cls.testCount ?? ''}
                            onChange={(e) =>
                              onUpdateDatasetStats({
                                ...state.datasetStats,
                                samplesPerClass:
                                  state.datasetStats.samplesPerClass.map(
                                    (item) =>
                                      item.id === cls.id
                                        ? {
                                            ...item,
                                            testCount:
                                              e.target.value === ''
                                                ? null
                                                : Number(e.target.value),
                                          }
                                        : item
                                  ),
                              })
                            }
                            placeholder="—"
                            className="w-24 px-2 py-1 text-right bg-slate-50 border border-slate-200 rounded"
                          />
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* 5-10 Training Set Examples */}
            <div className="border border-slate-200 rounded-lg overflow-hidden">
              <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between text-xs font-semibold text-slate-700">
                <span>Training / Test Set Examples (Target: 5–10 Samples)</span>
                <span className="font-mono text-slate-500">
                  {state.datasetStats.trainingExamples.length} recorded
                </span>
              </div>

              {state.datasetStats.trainingExamples.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500">
                  No training set examples added yet. Add 5–10 representative
                  samples below for the demo.
                </div>
              ) : (
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500">
                      <th className="py-2 px-4">Split</th>
                      <th className="py-2 px-4">Input Sample</th>
                      <th className="py-2 px-4">Feature Summary</th>
                      <th className="py-2 px-4">Label</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {state.datasetStats.trainingExamples.map((ex) => (
                      <tr key={ex.id}>
                        <td className="py-2 px-4 font-mono uppercase text-slate-600">
                          {ex.split}
                        </td>
                        <td className="py-2 px-4 text-slate-900">
                          {ex.inputSummary}
                        </td>
                        <td className="py-2 px-4 font-mono text-slate-600">
                          {ex.featureVectorSummary || '—'}
                        </td>
                        <td className="py-2 px-4 font-mono font-medium text-blue-700">
                          {ex.groundTruthLabel || '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}

              {!presentationMode && (
                <form
                  onSubmit={handleAddTrainingExample}
                  className="p-3 bg-slate-50 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-6 gap-2 text-xs"
                >
                  <select
                    value={newExampleSplit}
                    onChange={(e) =>
                      setNewExampleSplit(e.target.value as 'train' | 'test')
                    }
                    className="px-2 py-1.5 bg-white border border-slate-300 rounded"
                  >
                    <option value="train">Train</option>
                    <option value="test">Test</option>
                  </select>
                  <input
                    type="text"
                    value={newExampleInput}
                    onChange={(e) => setNewExampleInput(e.target.value)}
                    placeholder="Trade / player sample..."
                    className="sm:col-span-2 px-2 py-1.5 bg-white border border-slate-300 rounded"
                  />
                  <input
                    type="text"
                    value={newExampleFeatures}
                    onChange={(e) => setNewExampleFeatures(e.target.value)}
                    placeholder="Key features (e.g., BPM, RAPM)"
                    className="px-2 py-1.5 bg-white border border-slate-300 rounded font-mono"
                  />
                  <input
                    type="text"
                    value={newExampleLabel}
                    onChange={(e) => setNewExampleLabel(e.target.value)}
                    placeholder="Ground-truth class"
                    className="px-2 py-1.5 bg-white border border-slate-300 rounded font-mono"
                  />
                  <button
                    type="submit"
                    className="px-3 py-1.5 font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded cursor-pointer"
                  >
                    Add Sample
                  </button>
                </form>
              )}
            </div>
          </section>

          {/* 1B. Team-Contributed Processing Components + Code Walkthrough */}
          <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
            <h2 className="text-base font-semibold text-slate-900">
              1B. Processing Components (Team-Contributed) &amp; Code Walkthrough
            </h2>
            {teamContributedComps.map((comp) => (
              <div
                key={comp.id}
                className="border border-slate-200 rounded-lg p-5 space-y-4"
              >
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  <div>
                    <div className="text-slate-500 mb-1">Component Name</div>
                    {presentationMode ? (
                      <div className="font-semibold text-slate-900">
                        {comp.name}
                      </div>
                    ) : (
                      <input
                        type="text"
                        value={comp.name}
                        onChange={(e) =>
                          onUpsertProcessingComponent({
                            ...comp,
                            name: e.target.value,
                          })
                        }
                        className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded font-semibold"
                      />
                    )}
                  </div>
                  <div>
                    <div className="text-slate-500 mb-1">Input Contract</div>
                    {presentationMode ? (
                      <div className="font-mono text-slate-700">
                        {comp.inputContract || '—'}
                      </div>
                    ) : (
                      <input
                        type="text"
                        value={comp.inputContract}
                        onChange={(e) =>
                          onUpsertProcessingComponent({
                            ...comp,
                            inputContract: e.target.value,
                          })
                        }
                        placeholder="e.g., Prior-40 features + trade proposal"
                        className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded font-mono"
                      />
                    )}
                  </div>
                  <div>
                    <div className="text-slate-500 mb-1">Output Contract</div>
                    {presentationMode ? (
                      <div className="font-mono text-slate-700">
                        {comp.outputContract || '—'}
                      </div>
                    ) : (
                      <input
                        type="text"
                        value={comp.outputContract}
                        onChange={(e) =>
                          onUpsertProcessingComponent({
                            ...comp,
                            outputContract: e.target.value,
                          })
                        }
                        placeholder="e.g., Class probabilities + critique score"
                        className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded font-mono"
                      />
                    )}
                  </div>
                </div>

                <div className="space-y-1.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-slate-800">
                      Code Walkthrough Snippet
                    </span>
                    {!presentationMode && (
                      <input
                        type="text"
                        value={comp.codeWalkthroughFileLabel}
                        onChange={(e) =>
                          onUpsertProcessingComponent({
                            ...comp,
                            codeWalkthroughFileLabel: e.target.value,
                          })
                        }
                        placeholder="File path / function name"
                        className="px-2 py-1 bg-slate-50 border border-slate-200 rounded font-mono text-[11px]"
                      />
                    )}
                  </div>
                  {presentationMode ? (
                    <pre className="p-4 bg-slate-900 text-slate-100 rounded-lg font-mono text-xs overflow-x-auto">
                      {comp.codeWalkthroughSnippet ||
                        '# Paste your team-contributed algorithm snippet in Edit Mode for live walkthrough.'}
                    </pre>
                  ) : (
                    <textarea
                      rows={5}
                      value={comp.codeWalkthroughSnippet}
                      onChange={(e) =>
                        onUpsertProcessingComponent({
                          ...comp,
                          codeWalkthroughSnippet: e.target.value,
                        })
                      }
                      placeholder="Paste the core code snippet you want to walk through during the professor demo..."
                      className="w-full p-3 font-mono text-xs bg-slate-900 text-slate-100 rounded-lg border border-slate-700 focus:outline-none"
                    />
                  )}
                </div>
              </div>
            ))}
          </section>

          {/* 1C. Output Results, Latency/Throughput & Top-1 vs Remaining Classes */}
          <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <h2 className="text-base font-semibold text-slate-900">
              1C. Output Performance &amp; Class Confidence Breakdown (Active
              Trade: {activeTrade.title})
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4 text-xs">
              <div className="p-4 border border-slate-200 rounded-lg">
                <div className="text-slate-500">Latency</div>
                <div className="text-xl font-mono tabular-nums font-bold text-slate-900 mt-1">
                  {activeNonLlm?.latencyMs !== null &&
                  activeNonLlm?.latencyMs !== undefined
                    ? `${activeNonLlm.latencyMs} ms`
                    : '—'}
                </div>
              </div>
              <div className="p-4 border border-slate-200 rounded-lg">
                <div className="text-slate-500">Throughput</div>
                <div className="text-xl font-mono tabular-nums font-bold text-slate-900 mt-1">
                  {activeNonLlm?.throughputPerSec !== null &&
                  activeNonLlm?.throughputPerSec !== undefined
                    ? `${activeNonLlm.throughputPerSec} /s`
                    : '—'}
                </div>
              </div>
              <div className="p-4 border border-slate-200 rounded-lg">
                <div className="text-slate-500">Top-1 Predicted Class</div>
                <div className="text-base font-mono font-semibold text-blue-700 mt-1">
                  {activeNonLlm?.top1PredictedClass || 'Awaiting output'}
                </div>
              </div>
              <div className="p-4 border border-slate-200 rounded-lg">
                <div className="text-slate-500">Top-1 Confidence</div>
                <div className="text-xl font-mono tabular-nums font-bold text-slate-900 mt-1">
                  {activeNonLlm?.top1ConfidencePct !== null &&
                  activeNonLlm?.top1ConfidencePct !== undefined
                    ? `${activeNonLlm.top1ConfidencePct}%`
                    : '—'}
                </div>
              </div>
            </div>

            <div className="border border-slate-200 rounded-lg p-4 space-y-2 text-xs">
              <div className="font-semibold text-slate-700">
                Remaining Classes Confidence Distribution
              </div>
              {activeNonLlm?.remainingClasses.map((c, idx) => (
                <div
                  key={`${c.label}-${idx}`}
                  className="flex items-center justify-between py-1 border-b border-slate-100 last:border-b-0"
                >
                  <span className="text-slate-700">{c.label}</span>
                  <span className="font-mono tabular-nums font-medium text-slate-900">
                    {c.confidencePct !== null ? `${c.confidencePct}%` : '—'}
                  </span>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* SUB-TAB 3: Architecture, Algorithms Modified, Acknowledgements & Project Delta */}
      {subTab === 'architecture-delta' && (
        <div className="space-y-8">
          {/* Algorithms & Configs Modified */}
          <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <h2 className="text-base font-semibold text-slate-900">
              2A. Algorithms &amp; Configurations Modified to Improve Results
            </h2>
            {state.algorithmLogs.map((log) => (
              <div
                key={log.id}
                className="grid grid-cols-1 md:grid-cols-4 gap-3 p-4 border border-slate-200 rounded-lg text-xs"
              >
                <div>
                  <div className="text-slate-500 mb-1">Target Component</div>
                  <input
                    type="text"
                    readOnly={presentationMode}
                    value={log.targetComponent}
                    onChange={(e) =>
                      onUpsertAlgorithmLog({
                        ...log,
                        targetComponent: e.target.value,
                      })
                    }
                    placeholder="e.g., Context Conditioning Prompt"
                    className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded"
                  />
                </div>
                <div>
                  <div className="text-slate-500 mb-1">Baseline Approach</div>
                  <input
                    type="text"
                    readOnly={presentationMode}
                    value={log.baselineApproach}
                    onChange={(e) =>
                      onUpsertAlgorithmLog({
                        ...log,
                        baselineApproach: e.target.value,
                      })
                    }
                    placeholder="e.g., Zero-shot naive prompt"
                    className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded"
                  />
                </div>
                <div>
                  <div className="text-slate-500 mb-1">
                    Modified Configuration
                  </div>
                  <input
                    type="text"
                    readOnly={presentationMode}
                    value={log.modifiedConfiguration}
                    onChange={(e) =>
                      onUpsertAlgorithmLog({
                        ...log,
                        modifiedConfiguration: e.target.value,
                      })
                    }
                    placeholder="e.g., Added prior40 + 2 critique rounds"
                    className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded"
                  />
                </div>
                <div>
                  <div className="text-slate-500 mb-1">Rationale &amp; Effect</div>
                  <input
                    type="text"
                    readOnly={presentationMode}
                    value={log.rationaleAndEffect}
                    onChange={(e) =>
                      onUpsertAlgorithmLog({
                        ...log,
                        rationaleAndEffect: e.target.value,
                      })
                    }
                    placeholder="Measured delta..."
                    className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded"
                  />
                </div>
              </div>
            ))}
          </section>

          {/* Open-Source & Pre-Trained Model Download Links */}
          <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <h2 className="text-base font-semibold text-slate-900">
              2B. Open-Source Code &amp; Pre-Trained Model Download Links /
              Acknowledgements
            </h2>
            <div className="overflow-x-auto border border-slate-200 rounded-lg">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-slate-500">
                    <th className="py-2.5 px-4">Package / Model</th>
                    <th className="py-2.5 px-4">Category</th>
                    <th className="py-2.5 px-4">Download / Source URL</th>
                    <th className="py-2.5 px-4">Usage &amp; Acknowledgement</th>
                    {!presentationMode && <th className="py-2.5 px-4"></th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {state.attributions.map((attr) => (
                    <tr key={attr.id}>
                      <td className="py-2.5 px-4 font-semibold text-slate-900">
                        {attr.packageName}
                      </td>
                      <td className="py-2.5 px-4 font-mono text-slate-600">
                        {attr.category}
                      </td>
                      <td className="py-2.5 px-4 font-mono">
                        {attr.url ? (
                          <a
                            href={attr.url}
                            target="_blank"
                            rel="noreferrer"
                            className="text-blue-700 hover:underline inline-flex items-center gap-1"
                          >
                            {attr.url}
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="py-2.5 px-4 text-slate-700">
                        {attr.howUsed || attr.licenseOrNotes || '—'}
                      </td>
                      {!presentationMode && (
                        <td className="py-2.5 px-4 text-right">
                          <button
                            type="button"
                            onClick={() => onDeleteAttribution(attr.id)}
                            className="text-slate-400 hover:text-red-600 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {!presentationMode && (
              <form
                onSubmit={handleAddAttribution}
                className="grid grid-cols-1 sm:grid-cols-5 gap-2 text-xs pt-1"
              >
                <input
                  type="text"
                  value={newAttrName}
                  onChange={(e) => setNewAttrName(e.target.value)}
                  placeholder="Model / Package name"
                  className="px-2.5 py-1.5 bg-white border border-slate-300 rounded"
                />
                <select
                  value={newAttrCat}
                  onChange={(e) =>
                    setNewAttrCat(
                      e.target.value as OpenSourceAttribution['category']
                    )
                  }
                  className="px-2.5 py-1.5 bg-white border border-slate-300 rounded"
                >
                  <option value="pretrained_llm">Pre-trained LLM</option>
                  <option value="open_source_code">Open-source Code</option>
                  <option value="dataset">Dataset</option>
                </select>
                <input
                  type="url"
                  value={newAttrUrl}
                  onChange={(e) => setNewAttrUrl(e.target.value)}
                  placeholder="https://huggingface.co/..."
                  className="px-2.5 py-1.5 bg-white border border-slate-300 rounded font-mono"
                />
                <input
                  type="text"
                  value={newAttrHow}
                  onChange={(e) => setNewAttrHow(e.target.value)}
                  placeholder="Acknowledgement / usage"
                  className="px-2.5 py-1.5 bg-white border border-slate-300 rounded"
                />
                <button
                  type="submit"
                  className="px-3 py-1.5 font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded cursor-pointer"
                >
                  Add Link
                </button>
              </form>
            )}
          </section>

          {/* 3. Project Delta Over Open Source & Custom Test Data */}
          <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <h2 className="text-base font-semibold text-slate-900">
              3. What Our Project Built On Top of Open-Source Packages &amp;
              Self-Created Test Data
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5 text-xs">
              <div className="space-y-1.5">
                <div className="font-semibold text-slate-700">
                  Contributions Beyond Existing Open-Source Packages
                </div>
                {presentationMode ? (
                  <p className="p-3 bg-slate-50 border border-slate-200 rounded-lg text-slate-700 leading-relaxed min-h-24">
                    {state.literatureNovelty.deltaOverOpenSource || '—'}
                  </p>
                ) : (
                  <textarea
                    rows={4}
                    value={state.literatureNovelty.deltaOverOpenSource}
                    onChange={(e) =>
                      onUpdateLiteratureNovelty({
                        ...state.literatureNovelty,
                        deltaOverOpenSource: e.target.value,
                      })
                    }
                    placeholder="Summarize what your team built on top of hoopR, NBA-Trade-Model, and pre-trained Hugging Face models..."
                    className="w-full p-3 bg-white border border-slate-300 rounded-md"
                  />
                )}
              </div>

              <div className="space-y-1.5">
                <div className="font-semibold text-slate-700">
                  Self-Created External Test Dataset Summary
                </div>
                {presentationMode ? (
                  <p className="p-3 bg-slate-50 border border-slate-200 rounded-lg text-slate-700 leading-relaxed min-h-24">
                    {state.literatureNovelty.selfCreatedTestDataSummary || '—'}
                  </p>
                ) : (
                  <textarea
                    rows={4}
                    value={state.literatureNovelty.selfCreatedTestDataSummary}
                    onChange={(e) =>
                      onUpdateLiteratureNovelty({
                        ...state.literatureNovelty,
                        selfCreatedTestDataSummary: e.target.value,
                      })
                    }
                    placeholder="Describe the new test cases you authored outside downloaded pre-trained datasets (Easy vs. Hard vs. Custom)..."
                    className="w-full p-3 bg-white border border-slate-300 rounded-md"
                  />
                )}
              </div>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
