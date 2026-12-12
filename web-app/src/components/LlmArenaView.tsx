import {
  Eye,
  Loader2,
  Lock,
  MessageSquare,
  Play,
  Plus,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type {
  BenchmarkQuestion,
  CaseTypeIndex,
  ConditioningRegime,
  CourtLabWorkspaceState,
  CrossModelCritique,
  DifficultyLevel,
  ModelEvaluationRun,
  PreExistingLlmConfig,
  PriorKnowledgeCase,
  TeamMetricsProfile,
  TestSplitBenchmarkRow,
} from '../types/courtlab';
import { evaluateConsensus } from '../utils/consensusEngine';
import { buildArenaInputPreview } from '../utils/llmPromptPreview';

interface LlmArenaViewProps {
  state: CourtLabWorkspaceState;
  onUpdateCase: (updated: PriorKnowledgeCase) => void;
  onUpsertQuestion: (updated: BenchmarkQuestion) => void;
  onUpsertModel: (updated: PreExistingLlmConfig) => void;
  onUpsertRun: (run: ModelEvaluationRun) => void;
  onUpsertRunsBatch: (runs: ModelEvaluationRun[]) => void;
  onAddCritique: (critique: CrossModelCritique) => void;
  onAddCritiquesBatch: (critiques: CrossModelCritique[]) => void;
  onDeleteCritique: (id: string) => void;
  onUpdateTestSplitRow: (row: TestSplitBenchmarkRow) => void;
}

type ArenaSubTab =
  | 'cases-questions'
  | 'consensus-rounds'
  | 'cross-critique'
  | 'conditioning-splits';

const REGIME_LABELS: Record<ConditioningRegime, string> = {
  naive: '01. Completely Naive Model (Zero Context)',
  background_hypothesis: '02. Background Knowledge + Hypotheses',
  full_context_multiturn:
    '03. Full Methodology + Non-LLM Outputs + Critique Rounds',
};

export function LlmArenaView({
  state,
  onUpdateCase,
  onUpsertQuestion,
  onUpsertModel,
  onUpsertRun,
  onUpsertRunsBatch,
  onAddCritique,
  onAddCritiquesBatch,
  onDeleteCritique,
  onUpdateTestSplitRow,
}: LlmArenaViewProps) {
  const [subTab, setSubTab] = useState<ArenaSubTab>('cases-questions');
  const [selectedCaseType, setSelectedCaseType] = useState<CaseTypeIndex>(1);
  const [selectedDifficulty, setSelectedDifficulty] =
    useState<DifficultyLevel>('easy');
  const [selectedRegime, setSelectedRegime] =
    useState<ConditioningRegime>('naive');
  const [selectedRound, setSelectedRound] = useState<number>(1);
  const [selectedVariationId, setSelectedVariationId] = useState<string>('');
  const [providerOverride, setProviderOverride] = useState<'model_id' | 'gemini'>(
    'model_id'
  );
  const [liveLlmEnabled, setLiveLlmEnabled] = useState(false);
  const [showInputPreview, setShowInputPreview] = useState(false);
  const [isEvaluating, setIsEvaluating] = useState(false);
  const [evalError, setEvalError] = useState<string | null>(null);
  const [isCritiquing, setIsCritiquing] = useState(false);
  const [critiqueError, setCritiqueError] = useState<string | null>(null);

  const [newVariationLabel, setNewVariationLabel] = useState('');
  const [newVariationPrompt, setNewVariationPrompt] = useState('');

  const [showManualCritiqueForm, setShowManualCritiqueForm] = useState(false);
  const [editSplitsMode, setEditSplitsMode] = useState(false);

  const [critiqueReviewer, setCritiqueReviewer] = useState(
    state.llmModels[0]?.id ?? ''
  );
  const [critiqueTarget, setCritiqueTarget] = useState(
    state.llmModels[1]?.id ?? ''
  );
  const [critiqueText, setCritiqueText] = useState('');
  const [critiqueGap, setCritiqueGap] = useState('');
  const [critiqueSuggestion, setCritiqueSuggestion] = useState('');
  const [critiqueRevisedPred, setCritiqueRevisedPred] = useState('');

  useEffect(() => {
    if (state.llmModels.length > 0) {
      if (!state.llmModels.some((m) => m.id === critiqueReviewer)) {
        setCritiqueReviewer(state.llmModels[0].id);
      }
      if (!state.llmModels.some((m) => m.id === critiqueTarget)) {
        setCritiqueTarget(state.llmModels[1]?.id ?? state.llmModels[0].id);
      }
    }
  }, [state.llmModels, critiqueReviewer, critiqueTarget]);

  useEffect(() => {
    let active = true;
    void fetch('/api/llm-capabilities')
      .then((r) => (r.ok ? r.json() : null))
      .then(
        (
          caps: {
            liveLlmEnabled?: boolean;
            hasGeminiKey?: boolean;
            hasHfToken?: boolean;
          } | null
        ) => {
          if (!active || !caps) return;
          setLiveLlmEnabled(Boolean(caps.liveLlmEnabled));
          if (!caps.hasHfToken && caps.hasGeminiKey) {
            setProviderOverride('gemini');
          }
        }
      )
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const activeCase =
    state.priorCases.find((c) => c.caseType === selectedCaseType) ??
    state.priorCases[0];

  const linkedTrade = useMemo(
    () =>
      state.trades.find((t) => t.id === activeCase.linkedTradeId) ??
      state.trades[0] ??
      null,
    [activeCase.linkedTradeId, state.trades]
  );

  const selectableTrades = useMemo(() => {
    const head = state.trades.slice(0, 120);
    if (linkedTrade && !head.some((t) => t.id === linkedTrade.id)) {
      return [linkedTrade, ...head];
    }
    return head;
  }, [linkedTrade, state.trades]);

  const activeQuestion = useMemo(() => {
    const existing = state.questions.find(
      (q) => q.caseId === activeCase.id && q.difficulty === selectedDifficulty
    );
    if (existing) return existing;
    return {
      id: `q-${activeCase.id}-${selectedDifficulty}`,
      caseId: activeCase.id,
      difficulty: selectedDifficulty,
      baseQuery: '',
      expectedReferenceAnswer: '',
      variations: [],
    } satisfies BenchmarkQuestion;
  }, [activeCase.id, selectedDifficulty, state.questions]);

  useEffect(() => {
    setSelectedVariationId('');
    setEvalError(null);
    setCritiqueError(null);
  }, [activeCase.id, selectedDifficulty]);

  const matchingRuns = useMemo(
    () =>
      state.modelRuns.filter(
        (r) =>
          r.caseId === activeCase.id &&
          r.questionId === activeQuestion.id &&
          r.conditioningRegime === selectedRegime &&
          r.roundNumber === selectedRound
      ),
    [
      activeCase.id,
      activeQuestion.id,
      selectedRegime,
      selectedRound,
      state.modelRuns,
    ]
  );

  const consensus = useMemo(
    () => evaluateConsensus(matchingRuns),
    [matchingRuns]
  );

  const activeCritiques = useMemo(
    () => state.critiques.filter((c) => c.caseId === activeCase.id && c.roundNumber === 1),
    [activeCase.id, state.critiques]
  );

  function handleSelectRegime(nextRegime: ConditioningRegime) {
    setSelectedRegime(nextRegime);
    setSelectedRound(nextRegime === 'full_context_multiturn' ? 2 : 1);
  }

  function handleSelectRound(nextRound: number) {
    setSelectedRound(nextRound);
    if (nextRound === 2 && selectedRegime !== 'full_context_multiturn') {
      setSelectedRegime('full_context_multiturn');
    } else if (nextRound === 1 && selectedRegime === 'full_context_multiturn') {
      setSelectedRegime('background_hypothesis');
    }
  }

  function handleAddVariation(e: React.FormEvent) {
    e.preventDefault();
    if (!newVariationPrompt.trim()) return;
    onUpsertQuestion({
      ...activeQuestion,
      variations: [
        ...activeQuestion.variations,
        {
          id: `var-${Date.now()}`,
          label: newVariationLabel.trim() || `Variation ${activeQuestion.variations.length + 1}`,
          promptText: newVariationPrompt.trim(),
          changeNotes: '',
        },
      ],
    });
    setNewVariationLabel('');
    setNewVariationPrompt('');
  }

  function handleAddModelSlot() {
    const idx = state.llmModels.length + 1;
    onUpsertModel({
      id: `llm-slot-${Date.now()}`,
      displayName: `Pre-Existing Model Slot ${idx}`,
      providerOrHub: 'Hugging Face (Unassigned)',
      downloadUrl: '',
      parameterCount: '',
      roleInExperiment: '',
      acknowledgement: '',
    });
  }

  function handleSaveModelRunField(
    modelId: string,
    patch: Partial<ModelEvaluationRun>
  ) {
    const existing = matchingRuns.find((r) => r.modelId === modelId);
    const base: ModelEvaluationRun = existing ?? {
      id: `run-${modelId}-${activeCase.id}-${activeQuestion.id}-${selectedRegime}-r${selectedRound}`,
      modelId,
      caseId: activeCase.id,
      questionId: activeQuestion.id,
      conditioningRegime: selectedRegime,
      roundNumber: selectedRound,
      answerText: '',
      predictedClass: '',
      top1ConfidencePct: null,
      remainingClasses: [
        { label: 'Class 2', confidencePct: null },
        { label: 'Class 3', confidencePct: null },
      ],
      accuracyGradePct: null,
      commonKnowledgeAlignment: 'ungraded',
      latencyMs: null,
      throughputPerSec: null,
    };
    onUpsertRun({ ...base, ...patch });
  }

  function handleSubmitCritique(e: React.FormEvent) {
    e.preventDefault();
    if (!critiqueText.trim()) return;
    onAddCritique({
      id: `crit-${Date.now()}`,
      caseId: activeCase.id,
      questionId: activeQuestion.id,
      roundNumber: selectedRound,
      reviewerModelId: critiqueReviewer,
      targetModelId: critiqueTarget,
      critiqueText: critiqueText.trim(),
      identifiedFlawOrGap: critiqueGap.trim(),
      suggestedContextAddition: critiqueSuggestion.trim(),
      revisedTargetPrediction: critiqueRevisedPred.trim(),
      confidenceDeltaPct: null,
    });
    setCritiqueText('');
    setCritiqueGap('');
    setCritiqueSuggestion('');
    setCritiqueRevisedPred('');
  }

  function findTeamProfile(teamName: string): TeamMetricsProfile | null {
    const low = teamName.trim().toLowerCase();
    const norm = low === 'los angeles clippers' ? 'la clippers' : low;
    return (
      Object.values(state.teamMetrics).find(
        (t) =>
          t.teamName.toLowerCase() === norm ||
          t.abbreviation.toLowerCase() === norm
      ) ?? null
    );
  }

  const arenaInputPreview = useMemo(() => {
    const variation = activeQuestion.variations.find(
      (v) => v.id === selectedVariationId
    );
    const priorCritiques = state.critiques.filter(
      (c) => c.caseId === activeCase.id && c.roundNumber < selectedRound
    );
    return buildArenaInputPreview({
      caseData: activeCase,
      question: activeQuestion,
      variationPrompt: variation?.promptText,
      conditioningRegime: selectedRegime,
      roundNumber: selectedRound,
      trade: linkedTrade,
      teamAProfile: linkedTrade ? findTeamProfile(linkedTrade.teamAName) : null,
      teamBProfile: linkedTrade ? findTeamProfile(linkedTrade.teamBName) : null,
      teamNeedsByAbbr: state.recommenderModels?.teamNeedsByAbbr,
      priorCritiques,
    });
  }, [
    activeCase,
    activeQuestion,
    linkedTrade,
    selectedRegime,
    selectedRound,
    selectedVariationId,
    state.critiques,
    state.recommenderModels?.teamNeedsByAbbr,
    state.teamMetrics,
  ]);

  async function handleRunArenaModels() {
    if (isEvaluating || state.llmModels.length === 0) return;
    setIsEvaluating(true);
    setEvalError(null);
    try {
      const variation = activeQuestion.variations.find(
        (v) => v.id === selectedVariationId
      );
      const priorCritiques = state.critiques.filter(
        (c) => c.caseId === activeCase.id && c.roundNumber < selectedRound
      );
      const res = await fetch('/api/arena-eval', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          caseData: activeCase,
          question: activeQuestion,
          variationPrompt: variation?.promptText,
          conditioningRegime: selectedRegime,
          roundNumber: selectedRound,
          trade: linkedTrade,
          teamAProfile: linkedTrade
            ? findTeamProfile(linkedTrade.teamAName)
            : null,
          teamBProfile: linkedTrade
            ? findTeamProfile(linkedTrade.teamBName)
            : null,
          models: state.llmModels,
          priorCritiques,
          providerOverride,
        }),
      });
      const payload = (await res.json().catch(() => null)) as {
        error?: string;
        runs?: ModelEvaluationRun[];
        errors?: Array<{ modelId: string; message: string }>;
      } | null;
      if (!res.ok) {
        throw new Error(
          payload?.error || `Evaluation request failed (${res.status}).`
        );
      }
      if (payload?.runs && payload.runs.length > 0) {
        onUpsertRunsBatch(payload.runs);
      }
      if (payload?.errors && payload.errors.length > 0) {
        setEvalError(
          payload.errors.map((e) => `${e.modelId}: ${e.message}`).join(' | ')
        );
      }
    } catch (err: unknown) {
      setEvalError(
        err instanceof Error ? err.message : 'Failed to run model evaluation.'
      );
    } finally {
      setIsEvaluating(false);
    }
  }

  async function handleRunPeerCritiques() {
    if (isCritiquing) return;
    const populatedRuns = matchingRuns.filter(
      (r) => r.predictedClass.trim() !== '' || r.answerText.trim() !== ''
    );
    if (populatedRuns.length < 2) {
      setCritiqueError(
        'Run or enter at least 2 model responses in Consensus & Rounds for this round before running cross-model critiques.'
      );
      return;
    }
    setIsCritiquing(true);
    setCritiqueError(null);
    try {
      const res = await fetch('/api/arena-critique', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          caseData: activeCase,
          question: activeQuestion,
          roundNumber: selectedRound,
          runs: populatedRuns,
          models: state.llmModels,
          providerOverride,
        }),
      });
      const payload = (await res.json().catch(() => null)) as {
        error?: string;
        critiques?: CrossModelCritique[];
        errors?: Array<{ pair: string; message: string }>;
      } | null;
      if (!res.ok) {
        throw new Error(
          payload?.error || `Critique request failed (${res.status}).`
        );
      }
      if (payload?.critiques && payload.critiques.length > 0) {
        onAddCritiquesBatch(payload.critiques);
      }
      if (payload?.errors && payload.errors.length > 0) {
        setCritiqueError(
          payload.errors.map((e) => `${e.pair}: ${e.message}`).join(' | ')
        );
      }
    } catch (err: unknown) {
      setCritiqueError(
        err instanceof Error
          ? err.message
          : 'Failed to generate cross-model critiques.'
      );
    } finally {
      setIsCritiquing(false);
    }
  }

  function handleSyncTestSplitsFromRuns() {
    const qDiffMap = new Map<string, DifficultyLevel>();
    for (const q of state.questions) {
      qDiffMap.set(q.id, q.difficulty);
    }
    for (const row of state.testSplitRows) {
      if (row.modelId === 'non-llm') continue;
      const modelRuns = state.modelRuns.filter((r) => r.modelId === row.modelId);
      if (modelRuns.length === 0) continue;

      const avg = (nums: (number | null | undefined)[]) => {
        const clean = nums.filter(
          (n): n is number => n !== null && n !== undefined && Number.isFinite(n)
        );
        return clean.length > 0
          ? Number(
              (clean.reduce((s, n) => s + n, 0) / clean.length).toFixed(1)
            )
          : null;
      };

      const easyRuns = modelRuns.filter(
        (r) => qDiffMap.get(r.questionId) === 'easy'
      );
      const hardRuns = modelRuns.filter(
        (r) => qDiffMap.get(r.questionId) === 'hard'
      );

      onUpdateTestSplitRow({
        ...row,
        easyAccuracyPct: avg(easyRuns.map((r) => r.accuracyGradePct)),
        easyTop1ConfPct: avg(easyRuns.map((r) => r.top1ConfidencePct)),
        hardAccuracyPct: avg(hardRuns.map((r) => r.accuracyGradePct)),
        hardTop1ConfPct: avg(hardRuns.map((r) => r.top1ConfidencePct)),
        selfCreatedAccuracyPct: avg(modelRuns.map((r) => r.accuracyGradePct)),
        selfCreatedTop1ConfPct: avg(modelRuns.map((r) => r.top1ConfidencePct)),
      });
    }
  }

  function computeRegimeStats(regime: ConditioningRegime) {
    const runs = state.modelRuns.filter(
      (r) => r.conditioningRegime === regime && r.accuracyGradePct !== null
    );
    if (runs.length === 0) {
      return { count: 0, avgAccuracy: null, avgConf: null };
    }
    const avgAccuracy = Number(
      (
        runs.reduce((sum, r) => sum + (r.accuracyGradePct ?? 0), 0) / runs.length
      ).toFixed(1)
    );
    const confRuns = runs.filter((r) => r.top1ConfidencePct !== null);
    const avgConf =
      confRuns.length > 0
        ? Number(
            (
              confRuns.reduce(
                (sum, r) => sum + (r.top1ConfidencePct ?? 0),
                0
              ) / confRuns.length
            ).toFixed(1)
          )
        : null;
    return { count: runs.length, avgAccuracy, avgConf };
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Multi-LLM Benchmark &amp; Critique Arena
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            3 prior-knowledge cases × Easy/Medium/Hard tiers across Naive,
            Background+Hypothesis, and Full Context + Peer Critique rounds.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
          {(
            [
              ['cases-questions', 'Cases & Questions'],
              ['consensus-rounds', 'Consensus & Rounds'],
              ['cross-critique', 'Cross-Model Critique'],
              ['conditioning-splits', 'Conditioning & Test Splits'],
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
      </div>

      {/* Case Type & Difficulty Selector Strip */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-slate-500 mr-1">
            Prior-Knowledge Case:
          </span>
          {([1, 2, 3] as CaseTypeIndex[]).map((num) => (
            <button
              key={num}
              type="button"
              onClick={() => setSelectedCaseType(num)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md border transition-colors cursor-pointer whitespace-nowrap ${
                selectedCaseType === num
                  ? 'bg-blue-700 text-white border-blue-700'
                  : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
              }`}
            >
              Case Type {num}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-slate-500 mr-1">
            Difficulty Tier:
          </span>
          {(['easy', 'medium', 'hard'] as DifficultyLevel[]).map((tier) => (
            <button
              key={tier}
              type="button"
              onClick={() => setSelectedDifficulty(tier)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md border capitalize transition-colors cursor-pointer whitespace-nowrap ${
                selectedDifficulty === tier
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
              }`}
            >
              {tier}
            </button>
          ))}
        </div>
      </div>

      {/* SUB-TAB 1: 3 Prior-Knowledge Cases & Easy/Medium/Hard Questions */}
      {subTab === 'cases-questions' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <section className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <h2 className="text-base font-semibold text-slate-900">
              Case Type {activeCase.caseType} — Prior Knowledge &amp; Hypothesis
            </h2>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Case Title
                </label>
                <input
                  type="text"
                  value={activeCase.title}
                  onChange={(e) =>
                    onUpdateCase({ ...activeCase, title: e.target.value })
                  }
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:border-blue-700"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Linked Trade Proposal
                </label>
                <select
                  value={linkedTrade?.id ?? activeCase.linkedTradeId}
                  onChange={(e) =>
                    onUpdateCase({
                      ...activeCase,
                      linkedTradeId: e.target.value,
                    })
                  }
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:border-blue-700"
                >
                  {selectableTrades.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.title || t.id}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Prior-Knowledge Hypothesis (What we expect to happen)
                </label>
                <textarea
                  rows={3}
                  value={activeCase.priorKnowledgeHypothesis}
                  onChange={(e) =>
                    onUpdateCase({
                      ...activeCase,
                      priorKnowledgeHypothesis: e.target.value,
                    })
                  }
                  placeholder="Enter your team's domain hypothesis for this case type..."
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:border-blue-700"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Common Knowledge &amp; Background Grading Basis
                </label>
                <textarea
                  rows={2}
                  value={activeCase.commonKnowledgeBasis}
                  onChange={(e) =>
                    onUpdateCase({
                      ...activeCase,
                      commonKnowledgeBasis: e.target.value,
                    })
                  }
                  placeholder="Describe the NBA common knowledge / background criteria used to grade accuracy..."
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:border-blue-700"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Expected Outcome Label
                </label>
                <input
                  type="text"
                  value={activeCase.expectedOutcome}
                  onChange={(e) =>
                    onUpdateCase({
                      ...activeCase,
                      expectedOutcome: e.target.value,
                    })
                  }
                  placeholder="e.g., Team A Win Improvement / Positive Fit"
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:border-blue-700"
                />
              </div>
            </div>
          </section>

          <section className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <h2 className="text-base font-semibold text-slate-900 capitalize">
              {selectedDifficulty} Difficulty Query &amp; Prompt Variations
            </h2>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Base Query ({selectedDifficulty})
                </label>
                <textarea
                  rows={3}
                  value={activeQuestion.baseQuery}
                  onChange={(e) =>
                    onUpsertQuestion({
                      ...activeQuestion,
                      baseQuery: e.target.value,
                    })
                  }
                  placeholder={`Author the ${selectedDifficulty}-tier prompt for Case Type ${activeCase.caseType}...`}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:border-blue-700"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Expected Reference Answer / Grading Key
                </label>
                <input
                  type="text"
                  value={activeQuestion.expectedReferenceAnswer}
                  onChange={(e) =>
                    onUpsertQuestion({
                      ...activeQuestion,
                      expectedReferenceAnswer: e.target.value,
                    })
                  }
                  placeholder="Awaiting ground-truth answer key"
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:border-blue-700"
                />
              </div>
            </div>

            {(activeQuestion.variations.length > 0 || liveLlmEnabled) && (
              <div className="border-t border-slate-200 pt-4 space-y-3">
                <div className="text-xs font-semibold text-slate-800">
                  Prompt Variations
                </div>

                {activeQuestion.variations.length === 0 ? (
                  <div className="p-4 text-xs text-slate-500 border border-dashed border-slate-300 rounded-lg text-center">
                    No prompt variations added for this difficulty tier yet.
                  </div>
                ) : (
                  <ul className="space-y-2">
                    {activeQuestion.variations.map((v) => (
                      <li
                        key={v.id}
                        className="p-3 border border-slate-200 rounded-lg text-xs space-y-1 bg-slate-50/50"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-slate-900">
                            {v.label}
                          </span>
                          <button
                            type="button"
                            aria-label={`Delete ${v.label}`}
                            onClick={() =>
                              onUpsertQuestion({
                                ...activeQuestion,
                                variations: activeQuestion.variations.filter(
                                  (item) => item.id !== v.id
                                ),
                              })
                            }
                            className="text-slate-400 hover:text-red-600 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <p className="text-slate-700">{v.promptText}</p>
                      </li>
                    ))}
                  </ul>
                )}

                {liveLlmEnabled && (
                  <form onSubmit={handleAddVariation} className="space-y-2">
                    <input
                      type="text"
                      value={newVariationLabel}
                      onChange={(e) => setNewVariationLabel(e.target.value)}
                      placeholder="Variation name (e.g., Added prior40 stats context)"
                      className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded focus:outline-none focus:border-blue-700"
                    />
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={newVariationPrompt}
                        onChange={(e) => setNewVariationPrompt(e.target.value)}
                        placeholder="Modified prompt text..."
                        className="flex-1 px-3 py-1.5 text-xs bg-white border border-slate-300 rounded focus:outline-none focus:border-blue-700"
                      />
                      <button
                        type="submit"
                        className="px-3 py-1.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded cursor-pointer whitespace-nowrap"
                      >
                        Add Variation
                      </button>
                    </div>
                  </form>
                )}
              </div>
            )}
          </section>
        </div>
      )}

      {/* SUB-TAB 2: Multi-Model Consensus & Context Escalation Rounds */}
      {subTab === 'consensus-rounds' && (
        <div className="space-y-6">
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div className="flex flex-wrap items-end gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">
                    Conditioning Regime
                  </label>
                  <select
                    value={selectedRegime}
                    onChange={(e) =>
                      handleSelectRegime(e.target.value as ConditioningRegime)
                    }
                    className="px-3 py-1.5 text-xs font-medium bg-white border border-slate-300 rounded-md"
                  >
                    {Object.entries(REGIME_LABELS).map(([k, label]) => (
                      <option key={k} value={k}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>

                {activeQuestion.variations.length > 0 && (
                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 mb-1">
                      Prompt Variant
                    </label>
                    <select
                      value={selectedVariationId}
                      onChange={(e) => setSelectedVariationId(e.target.value)}
                      className="px-3 py-1.5 text-xs font-medium bg-white border border-slate-300 rounded-md"
                    >
                      <option value="">Base {selectedDifficulty} query</option>
                      {activeQuestion.variations.map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.label}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">
                    Round
                  </label>
                  <div className="flex items-center gap-1 p-0.5 bg-slate-100 rounded-md">
                    {[1, 2].map((r) => (
                      <button
                        key={r}
                        type="button"
                        onClick={() => handleSelectRound(r)}
                        className={`px-3 py-1 text-xs font-mono rounded cursor-pointer whitespace-nowrap ${
                          selectedRound === r
                            ? 'bg-white text-slate-900 shadow-xs font-semibold'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        R{r}
                      </button>
                    ))}
                  </div>
                </div>

                {liveLlmEnabled && (
                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 mb-1">
                      Inference Backend
                    </label>
                    <select
                      value={providerOverride}
                      onChange={(e) =>
                        setProviderOverride(
                          e.target.value as 'model_id' | 'gemini'
                        )
                      }
                      className="px-3 py-1.5 text-xs font-medium bg-white border border-slate-300 rounded-md"
                    >
                      <option value="model_id">
                        Hugging Face Hub IDs (HF_TOKEN)
                      </option>
                      <option value="gemini">
                        Gemini Hosted (GEMINI_API_KEY)
                      </option>
                    </select>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {liveLlmEnabled ? (
                  <>
                    <button
                      type="button"
                      disabled={isEvaluating || state.llmModels.length === 0}
                      onClick={() => void handleRunArenaModels()}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-50 disabled:cursor-not-allowed rounded-md cursor-pointer whitespace-nowrap"
                    >
                      {isEvaluating ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          Running Models...
                        </>
                      ) : (
                        <>
                          <Play className="w-3.5 h-3.5" />
                          Run Models (R{selectedRound})
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={handleAddModelSlot}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 rounded-md cursor-pointer whitespace-nowrap"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Add Pre-Existing LLM Slot
                    </button>
                  </>
                ) : (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-medium text-slate-600 bg-slate-50 border border-slate-200 rounded-md">
                    <Lock className="w-3 h-3 text-slate-500" />
                    Pre-Computed Benchmark ({state.modelRuns.length} Runs)
                  </span>
                )}

                <button
                  type="button"
                  onClick={() => setShowInputPreview((prev) => !prev)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border rounded-md cursor-pointer whitespace-nowrap ${
                    showInputPreview
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  <Eye className="w-3.5 h-3.5" />
                  {showInputPreview ? 'Hide Model Input' : 'View Model Input'}
                </button>
              </div>
            </div>

            {showInputPreview && (
              <div className="border-t border-slate-200 pt-3 space-y-1.5">
                <div className="text-[11px] font-semibold text-slate-700">
                  Exact Prompt Input Sent for Case {activeCase.caseType} ·{' '}
                  {selectedDifficulty.toUpperCase()} · Round {selectedRound} (
                  {REGIME_LABELS[selectedRegime]})
                </div>
                <pre className="p-3 text-[11px] font-mono text-slate-700 bg-slate-50 border border-slate-200 rounded-md overflow-x-auto max-h-60 whitespace-pre-wrap">
                  {arenaInputPreview}
                </pre>
              </div>
            )}

            {linkedTrade && (
              <div className="text-xs text-slate-600 border-t border-slate-200 pt-3">
                Linked Trade:{' '}
                <span className="font-semibold text-slate-900">
                  {linkedTrade.title}
                </span>
                {' · '}
                <span>{linkedTrade.salaryScreen ?? 'NEEDS_REVIEW'}</span>
                {linkedTrade.bpmGap !== null &&
                  linkedTrade.bpmGap !== undefined && (
                    <span className="font-mono">
                      {' '}
                      · |ΔBPM| {linkedTrade.bpmGap}
                    </span>
                  )}
              </div>
            )}

            {evalError && (
              <div className="px-3 py-2 text-xs text-rose-800 bg-rose-50 border border-rose-200 rounded-md">
                {evalError}
              </div>
            )}
          </div>

          {/* Live Consensus & Hard-Case Escalation Evaluator */}
          <div
            className={`border rounded-xl p-5 space-y-2 ${
              consensus.status === 'easy_unanimous'
                ? 'bg-green-50/70 border-green-200'
                : consensus.status === 'hard_escalate'
                ? 'bg-amber-50/70 border-amber-200'
                : 'bg-white border-slate-200'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-slate-900">
                Consensus Analyzer: {consensus.label}
              </h2>
              <div className="text-xs font-mono tabular-nums text-slate-700">
                Runs: {consensus.populatedRunCount} · Avg Top-1 Conf:{' '}
                {consensus.averageTop1ConfidencePct !== null
                  ? `${consensus.averageTop1ConfidencePct}%`
                  : '—'}{' '}
                · Avg Accuracy:{' '}
                {consensus.averageAccuracyGradePct !== null
                  ? `${consensus.averageAccuracyGradePct}%`
                  : '—'}
              </div>
            </div>
            <p className="text-xs text-slate-700">{consensus.detail}</p>
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <p className="text-xs text-slate-600">
                Expected Answer:{' '}
                <strong className="text-slate-900">
                  {activeQuestion.expectedReferenceAnswer || activeCase.expectedOutcome}
                </strong>{' '}
                · {consensus.recommendedAction}
              </p>
              {selectedRound === 1 && (
                <button
                  type="button"
                  onClick={() => handleSelectRound(2)}
                  className="px-3 py-1.5 text-xs font-semibold text-white bg-amber-700 hover:bg-amber-800 rounded-md cursor-pointer whitespace-nowrap"
                >
                  Compare Round 2 (Full Context + Critiques)
                </button>
              )}
            </div>
          </div>

          {/* Model Comparison Cards */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            {state.llmModels.map((model) => {
              const run = matchingRuns.find((r) => r.modelId === model.id);
              const pred = run?.predictedClass ?? '';
              const matchesRef =
                pred !== '' &&
                activeQuestion.expectedReferenceAnswer !== '' &&
                pred.toLowerCase() ===
                  activeQuestion.expectedReferenceAnswer.toLowerCase();
              const predBadgeClass =
                pred === 'Favorable Upgrade'
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                  : pred === 'Unfavorable / Cap Trap'
                  ? 'bg-rose-50 text-rose-800 border-rose-200'
                  : 'bg-amber-50 text-amber-800 border-amber-200';

              return (
                <div
                  key={model.id}
                  className="bg-white border border-slate-200 rounded-xl p-5 space-y-4 flex flex-col justify-between"
                >
                  <div className="space-y-3">
                    <div className="border-b border-slate-200 pb-3 space-y-1">
                      <div className="flex items-start justify-between gap-2">
                        <div className="text-sm font-semibold text-slate-900 break-words">
                          {model.displayName}
                        </div>
                        {model.parameterCount && (
                          <span className="px-2 py-0.5 text-[11px] font-mono font-semibold bg-slate-100 text-slate-700 rounded shrink-0">
                            {model.parameterCount}
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                        <span>{model.roleInExperiment || model.providerOrHub}</span>
                        {model.downloadUrl && (
                          <a
                            href={model.downloadUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="text-blue-700 hover:underline font-medium shrink-0"
                          >
                            HF Hub
                          </a>
                        )}
                      </div>
                    </div>

                    {liveLlmEnabled ? (
                      <div className="space-y-2.5 text-xs">
                        <div>
                          <label className="block text-slate-500 mb-1">
                            Predicted Outcome Class (Round {selectedRound})
                          </label>
                          <input
                            type="text"
                            value={run?.predictedClass ?? ''}
                            onChange={(e) =>
                              handleSaveModelRunField(model.id, {
                                predictedClass: e.target.value,
                              })
                            }
                            placeholder="Awaiting model prediction..."
                            className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded font-mono"
                          />
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="block text-slate-500 mb-1">
                              Top-1 Conf %
                            </label>
                            <input
                              type="number"
                              step="0.1"
                              value={run?.top1ConfidencePct ?? ''}
                              onChange={(e) =>
                                handleSaveModelRunField(model.id, {
                                  top1ConfidencePct:
                                    e.target.value === ''
                                      ? null
                                      : Number(e.target.value),
                                })
                              }
                              className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded font-mono tabular-nums"
                            />
                          </div>
                          <div>
                            <label className="block text-slate-500 mb-1">
                              Accuracy Grade %
                            </label>
                            <input
                              type="number"
                              step="0.1"
                              value={run?.accuracyGradePct ?? ''}
                              onChange={(e) =>
                                handleSaveModelRunField(model.id, {
                                  accuracyGradePct:
                                    e.target.value === ''
                                      ? null
                                      : Number(e.target.value),
                                })
                              }
                              className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded font-mono tabular-nums"
                            />
                          </div>
                        </div>
                        <div>
                          <label className="block text-slate-500 mb-1">
                            Model Response / Reasoning
                          </label>
                          <textarea
                            rows={3}
                            value={run?.answerText ?? ''}
                            onChange={(e) =>
                              handleSaveModelRunField(model.id, {
                                answerText: e.target.value,
                              })
                            }
                            className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded"
                          />
                        </div>
                      </div>
                    ) : run ? (
                      <div className="space-y-3 text-xs">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span
                            className={`px-2 py-0.5 text-[11px] font-semibold border rounded ${predBadgeClass}`}
                          >
                            {pred}
                          </span>
                          <span
                            className={`text-[11px] font-mono font-semibold ${
                              matchesRef ? 'text-emerald-700' : 'text-rose-700'
                            }`}
                          >
                            {matchesRef ? 'Matches Reference' : 'Off-Reference'}
                          </span>
                        </div>

                        <div className="grid grid-cols-3 gap-2 font-mono tabular-nums">
                          <div className="p-2 bg-slate-50 border border-slate-200 rounded">
                            <div className="text-[10px] font-sans text-slate-500">
                              Top-1 Conf
                            </div>
                            <div className="text-sm font-bold text-slate-900">
                              {run.top1ConfidencePct ?? '—'}%
                            </div>
                          </div>
                          <div className="p-2 bg-slate-50 border border-slate-200 rounded">
                            <div className="text-[10px] font-sans text-slate-500">
                              Accuracy
                            </div>
                            <div
                              className={`text-sm font-bold ${
                                (run.accuracyGradePct ?? 0) >= 75
                                  ? 'text-emerald-700'
                                  : 'text-rose-700'
                              }`}
                            >
                              {run.accuracyGradePct ?? '—'}%
                            </div>
                          </div>
                          <div className="p-2 bg-slate-50 border border-slate-200 rounded">
                            <div className="text-[10px] font-sans text-slate-500">
                              Alignment
                            </div>
                            <div className="text-xs font-semibold font-sans capitalize text-slate-800 mt-0.5">
                              {run.commonKnowledgeAlignment}
                            </div>
                          </div>
                        </div>

                        <p className="text-xs text-slate-700 leading-relaxed bg-slate-50/70 border border-slate-200 rounded-md p-2.5">
                          {run.answerText || 'No reasoning recorded.'}
                        </p>

                        {run.remainingClasses.length > 0 && (
                          <div className="space-y-1 pt-0.5">
                            <div className="text-[10px] font-medium text-slate-500 uppercase tracking-wide">
                              Remaining Class Probabilities
                            </div>
                            {run.remainingClasses.map((rc) => (
                              <div
                                key={rc.label}
                                className="flex items-center justify-between text-[11px] text-slate-600"
                              >
                                <span>{rc.label}</span>
                                <span className="font-mono tabular-nums">
                                  {rc.confidencePct ?? 0}%
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="py-6 text-center text-xs text-slate-400">
                        No run recorded for this slice.
                      </div>
                    )}
                  </div>

                  {run && (run.latencyMs !== null || run.throughputPerSec !== null) && (
                    <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] font-mono text-slate-500">
                      <span>
                        {run.latencyMs !== null ? `${run.latencyMs.toLocaleString()} ms` : '—'}
                      </span>
                      <span>
                        {run.throughputPerSec !== null ? `${run.throughputPerSec} tok/s` : '—'}
                      </span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* SUB-TAB 3: Cross-Model Critique Loop */}
      {subTab === 'cross-critique' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {(liveLlmEnabled || showManualCritiqueForm) && (
            <section className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-semibold text-slate-900">
                  Log Cross-Model Critique (Round 1)
                </h2>
                {!liveLlmEnabled && (
                  <button
                    type="button"
                    onClick={() => setShowManualCritiqueForm(false)}
                    className="text-xs text-slate-500 hover:text-slate-900 cursor-pointer"
                  >
                    Hide
                  </button>
                )}
              </div>
              <p className="text-xs text-slate-600">
                Record how one pre-existing LLM critiques another&apos;s reasoning
                to uncover missing context before Round 2.
              </p>

              <form onSubmit={handleSubmitCritique} className="space-y-3 text-xs">
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block font-medium text-slate-600 mb-1">
                      Reviewer Model
                    </label>
                    <select
                      value={critiqueReviewer}
                      onChange={(e) => setCritiqueReviewer(e.target.value)}
                      className="w-full px-2.5 py-2 bg-white border border-slate-300 rounded"
                    >
                      {state.llmModels.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.displayName}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-medium text-slate-600 mb-1">
                      Target Model
                    </label>
                    <select
                      value={critiqueTarget}
                      onChange={(e) => setCritiqueTarget(e.target.value)}
                      className="w-full px-2.5 py-2 bg-white border border-slate-300 rounded"
                    >
                      {state.llmModels.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.displayName}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block font-medium text-slate-600 mb-1">
                    Critique Analysis
                  </label>
                  <textarea
                    rows={3}
                    value={critiqueText}
                    onChange={(e) => setCritiqueText(e.target.value)}
                    placeholder="Enter cross-model critique findings..."
                    className="w-full px-2.5 py-2 bg-white border border-slate-300 rounded"
                  />
                </div>

                <div>
                  <label className="block font-medium text-slate-600 mb-1">
                    Identified Gap or Missing Basketball Context
                  </label>
                  <input
                    type="text"
                    value={critiqueGap}
                    onChange={(e) => setCritiqueGap(e.target.value)}
                    placeholder="e.g., Ignored defensive RAPM drop or salary cap apron"
                    className="w-full px-2.5 py-2 bg-white border border-slate-300 rounded"
                  />
                </div>

                <div>
                  <label className="block font-medium text-slate-600 mb-1">
                    Suggested Context Addition for Next Round
                  </label>
                  <input
                    type="text"
                    value={critiqueSuggestion}
                    onChange={(e) => setCritiqueSuggestion(e.target.value)}
                    placeholder="Context injected into next prompt round..."
                    className="w-full px-2.5 py-2 bg-white border border-slate-300 rounded"
                  />
                </div>

                <div>
                  <label className="block font-medium text-slate-600 mb-1">
                    Revised Target Prediction
                  </label>
                  <input
                    type="text"
                    value={critiqueRevisedPred}
                    onChange={(e) => setCritiqueRevisedPred(e.target.value)}
                    placeholder="Optional revised class"
                    className="w-full px-2.5 py-2 bg-white border border-slate-300 rounded font-mono"
                  />
                </div>

                <button
                  type="submit"
                  className="w-full py-2 px-4 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-md cursor-pointer"
                >
                  Add Critique Record
                </button>
              </form>
            </section>
          )}

          <section
            className={`${
              liveLlmEnabled || showManualCritiqueForm
                ? 'lg:col-span-7'
                : 'lg:col-span-12'
            } bg-white border border-slate-200 rounded-xl p-6 space-y-4`}
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Recorded Round 1 Peer Critiques · Case Type{' '}
                  {activeCase.caseType} ({activeCritiques.length})
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Each model reviews a peer&apos;s Round 1 Background+Hypothesis
                  reasoning; findings feed into Round 2 Full Context.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {liveLlmEnabled ? (
                  <button
                    type="button"
                    disabled={isCritiquing}
                    onClick={() => void handleRunPeerCritiques()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-50 disabled:cursor-not-allowed rounded-md cursor-pointer whitespace-nowrap"
                  >
                    {isCritiquing ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        Generating Critiques...
                      </>
                    ) : (
                      <>
                        <MessageSquare className="w-3.5 h-3.5" />
                        Run Peer Critiques (R1)
                      </>
                    )}
                  </button>
                ) : (
                  !showManualCritiqueForm && (
                    <button
                      type="button"
                      onClick={() => setShowManualCritiqueForm(true)}
                      className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md cursor-pointer"
                    >
                      + Log Critique Note
                    </button>
                  )
                )}
              </div>
            </div>

            {critiqueError && (
              <div className="px-3 py-2 text-xs text-rose-800 bg-rose-50 border border-rose-200 rounded-md">
                {critiqueError}
              </div>
            )}

            {activeCritiques.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500 border border-dashed border-slate-300 rounded-lg">
                No cross-model critiques recorded for Case Type{' '}
                {activeCase.caseType} yet.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {activeCritiques.map((c) => {
                  const rev =
                    state.llmModels.find((m) => m.id === c.reviewerModelId)
                      ?.displayName ?? c.reviewerModelId;
                  const tgt =
                    state.llmModels.find((m) => m.id === c.targetModelId)
                      ?.displayName ?? c.targetModelId;
                  const qTier =
                    state.questions.find((q) => q.id === c.questionId)
                      ?.difficulty ??
                    (c.questionId.includes('hard')
                      ? 'hard'
                      : c.questionId.includes('medium')
                      ? 'medium'
                      : 'easy');
                  return (
                    <div
                      key={c.id}
                      className="p-4 border border-slate-200 rounded-lg space-y-2 text-xs flex flex-col justify-between"
                    >
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="px-2 py-0.5 text-[10px] font-mono font-semibold uppercase bg-slate-100 text-slate-700 rounded">
                            {qTier}
                          </span>
                          <div className="flex items-center gap-2">
                            {c.confidenceDeltaPct !== null && (
                              <span
                                className={`font-mono text-[11px] font-semibold ${
                                  c.confidenceDeltaPct >= 0
                                    ? 'text-emerald-700'
                                    : 'text-rose-700'
                                }`}
                              >
                                Conf {c.confidenceDeltaPct > 0 ? '+' : ''}
                                {c.confidenceDeltaPct}%
                              </span>
                            )}
                            {liveLlmEnabled && (
                              <button
                                type="button"
                                onClick={() => onDeleteCritique(c.id)}
                                className="text-slate-400 hover:text-red-600 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                        <div className="font-semibold text-slate-900">
                          {rev} → {tgt}
                        </div>
                        <p className="text-slate-700 leading-relaxed">
                          {c.critiqueText}
                        </p>
                      </div>
                      <div className="pt-2 border-t border-slate-100 text-[11px] text-slate-500 space-y-1">
                        {c.revisedTargetPrediction && (
                          <div>
                            <span className="font-medium text-slate-700">
                              Revised Pred:{' '}
                            </span>
                            <span className="font-mono text-slate-900">
                              {c.revisedTargetPrediction}
                            </span>
                          </div>
                        )}
                        {c.identifiedFlawOrGap && (
                          <div>
                            <span className="font-medium text-slate-700">
                              Gap:{' '}
                            </span>
                            {c.identifiedFlawOrGap}
                          </div>
                        )}
                        {c.suggestedContextAddition && (
                          <div>
                            <span className="font-medium text-slate-700">
                              Context Added:{' '}
                            </span>
                            {c.suggestedContextAddition}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {/* SUB-TAB 4: Conditioning Ladder & Easy/Hard/Self-Created Test Splits */}
      {subTab === 'conditioning-splits' && (
        <div className="space-y-6">
          <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200">
              <h2 className="text-base font-semibold text-slate-900">
                Conditioning &amp; Context-&ldquo;Fine-Tuning&rdquo; Ladder
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Compares completely naive pre-existing models against
                background-conditioned and multi-round critiqued regimes.
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                    <th className="py-3 px-6">Conditioning Regime</th>
                    <th className="py-3 px-6 text-right">Evaluated Runs</th>
                    <th className="py-3 px-6 text-right">Avg Accuracy</th>
                    <th className="py-3 px-6 text-right">Avg Top-1 Confidence</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {(
                    [
                      'naive',
                      'background_hypothesis',
                      'full_context_multiturn',
                    ] as ConditioningRegime[]
                  ).map((reg) => {
                    const stats = computeRegimeStats(reg);
                    return (
                      <tr key={reg}>
                        <td className="py-3.5 px-6 font-medium text-slate-900">
                          {REGIME_LABELS[reg]}
                        </td>
                        <td className="py-3.5 px-6 text-right font-mono tabular-nums text-slate-700">
                          {stats.count > 0 ? stats.count : '—'}
                        </td>
                        <td className="py-3.5 px-6 text-right font-mono tabular-nums text-slate-900">
                          {stats.avgAccuracy !== null
                            ? `${stats.avgAccuracy}%`
                            : '—'}
                        </td>
                        <td className="py-3.5 px-6 text-right font-mono tabular-nums text-slate-900">
                          {stats.avgConf !== null ? `${stats.avgConf}%` : '—'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Multi-Model Benchmark: Easy vs. Hard vs. Overall Accuracy
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Computed across all 81 benchmark runs vs. historical Non-LLM
                  (Model 1 + Model 2 &gt; 0) validation baseline.
                </p>
              </div>
              <div className="flex items-center gap-2">
                {editSplitsMode && (
                  <button
                    type="button"
                    onClick={handleSyncTestSplitsFromRuns}
                    disabled={state.modelRuns.length === 0}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed rounded-md cursor-pointer whitespace-nowrap"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    Recompute from Runs
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setEditSplitsMode((prev) => !prev)}
                  className="px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-md cursor-pointer"
                >
                  {editSplitsMode ? 'Done' : 'Edit'}
                </button>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 font-medium text-slate-500">
                    <th className="py-3 px-5">Model</th>
                    <th className="py-3 px-4 text-right">Easy Acc %</th>
                    <th className="py-3 px-4 text-right">Easy Conf %</th>
                    <th className="py-3 px-4 text-right">Hard Acc %</th>
                    <th className="py-3 px-4 text-right">Hard Conf %</th>
                    <th className="py-3 px-4 text-right">Overall Acc %</th>
                    <th className="py-3 px-4 text-right">Overall Conf %</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 font-mono tabular-nums">
                  {state.testSplitRows.map((row) => (
                    <tr
                      key={row.id}
                      className={
                        row.modelId === 'non-llm' ? 'bg-slate-50/70' : ''
                      }
                    >
                      <td className="py-3 px-5 font-sans font-medium text-slate-900">
                        {row.modelLabel}
                      </td>
                      {(
                        [
                          'easyAccuracyPct',
                          'easyTop1ConfPct',
                          'hardAccuracyPct',
                          'hardTop1ConfPct',
                          'selfCreatedAccuracyPct',
                          'selfCreatedTop1ConfPct',
                        ] as const
                      ).map((field) => (
                        <td key={field} className="py-2.5 px-4 text-right">
                          {editSplitsMode ? (
                            <input
                              type="number"
                              step="0.1"
                              value={row[field] ?? ''}
                              onChange={(e) =>
                                onUpdateTestSplitRow({
                                  ...row,
                                  [field]:
                                    e.target.value === ''
                                      ? null
                                      : Number(e.target.value),
                                })
                              }
                              placeholder="—"
                              className="w-20 px-2 py-1 text-right bg-slate-50 border border-slate-200 rounded focus:bg-white focus:border-blue-700 focus:outline-none"
                            />
                          ) : (
                            <span
                              className={
                                field.includes('Accuracy')
                                  ? 'font-semibold text-slate-900'
                                  : 'text-slate-600'
                              }
                            >
                              {row[field] !== null ? `${row[field]}%` : '—'}
                            </span>
                          )}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
