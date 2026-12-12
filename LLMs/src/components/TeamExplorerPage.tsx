import {
  BarChart3,
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  Loader2,
  Lock,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import {
  createEmptyTeamMetricsProfile,
  DEFAULT_CONTEXT_RANKING_PROMPT,
  DEFAULT_NAIVE_RANKING_PROMPT,
  HF_MODEL_CATALOG,
} from '../placeholders/dataPlaceholders';
import type {
  CourtLabWorkspaceState,
  LlmTradeRankingEntry,
  TeamMetricsProfile,
  TradeAssetItem,
  TradeProposal,
} from '../types/courtlab';
import { triggerFileDownload } from '../utils/csvJsonEngine';
import {
  buildTradeContextInputPreview,
  buildTradeNaiveInputPreview,
} from '../utils/llmPromptPreview';
import {
  analyzeTradeQualityImpact,
  type TradeQualityAnalysis,
} from '../utils/tradeQualityComponents';

interface TeamExplorerPageProps {
  state: CourtLabWorkspaceState;
  onSelectTeam: (teamId: string) => void;
  onInspectTradeInLab: (tradeId: string) => void;
  onMergeLlmTradeRankings: (updates: Record<string, LlmTradeRankingEntry>) => void;
}

type ChartViewMode = 'evaluation' | 'ratings' | 'trend';
type TradeQualityFilter =
  | 'all'
  | 'llm_ranked'
  | 'pass'
  | 'model1_gate'
  | 'model2_positive'
  | 'improves_bpm'
  | 'tight_bpm'
  | 'needs_review';
type TradeSortOption =
  | 'best_match'
  | 'net_bpm_desc'
  | 'context_desc'
  | 'naive_desc'
  | 'rank_shift_desc'
  | 'lowest_bpm_gap'
  | 'cap_savings'
  | 'cap_addition';
type LlmBatchScope = 'top15' | 'next60' | 'rerank60';

const PAGE_SIZE = 5;

interface MetricBarSpec {
  key: string;
  label: string;
  subtitle: string;
  value: number | null;
  detailText: string;
  min: number;
  max: number;
  leagueAvg: number | null;
  rank: number | null;
  totalRanked: number;
  favorablePercentile: number | null;
  isModel1Deficiency: boolean;
  colorClass: string;
}

interface OrientedTrade {
  trade: TradeProposal;
  isSelectedTeamA: boolean;
  outgoingAssets: TradeAssetItem[];
  incomingAssets: TradeAssetItem[];
  partnerTeamName: string;
  capDeltaForSelected: number | null;
  bpmGap: number | null;
  model1BpmDelta: number | null;
  model1BpmGate: boolean | null;
  model2EstImpact: number | null;
  qualityImpact: TradeQualityAnalysis;
  similarityScore: number;
  screenStatus: 'PASS' | 'NEEDS_REVIEW' | 'FAIL';
  compositeQuality: number;
  llmRanking: LlmTradeRankingEntry | null;
  naiveRank: number | null;
  contextRank: number | null;
  rankShift: number | null;
}

function computeBarPercent(
  value: number | null | undefined,
  min: number,
  max: number
): number {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return 0;
  }
  const span = Math.max(max - min, 0.1);
  const clamped = Math.max(min, Math.min(max, value));
  return Math.round(((clamped - min) / span) * 100);
}

function normalizeTeamName(raw: string): string {
  const lower = raw.trim().toLowerCase();
  if (lower === 'los angeles clippers') return 'la clippers';
  return lower;
}

function isTeamInTradeSide(
  sideName: string,
  profile: TeamMetricsProfile
): boolean {
  const sideNorm = normalizeTeamName(sideName);
  if (!sideNorm) return false;
  return (
    sideNorm === normalizeTeamName(profile.teamName) ||
    sideNorm === profile.abbreviation.toLowerCase()
  );
}

function sumOutgoingSalary(assets: TradeAssetItem[]): number | null {
  if (assets.length === 0) return null;
  let total = 0;
  let hasAny = false;
  for (const a of assets) {
    if (a.salaryMillions !== null && a.salaryMillions !== undefined) {
      total += a.salaryMillions;
      hasAny = true;
    }
  }
  return hasAny ? Number(total.toFixed(2)) : null;
}

function formatSignedNumber(val: number | null | undefined, suffix = ''): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return '—';
  const sign = val > 0 ? '+' : '';
  return `${sign}${val}${suffix}`;
}

function extractAvgBpmFromAssets(assets: TradeAssetItem[]): number | null {
  const vals: number[] = [];
  for (const a of assets) {
    if (!a.notes) continue;
    const m = a.notes.match(/BPM\s*([+-]?\d+(?:\.\d+)?)/i);
    if (m) {
      const n = Number(m[1]);
      if (Number.isFinite(n)) vals.push(n);
    }
  }
  if (vals.length === 0) return null;
  return Number((vals.reduce((s, v) => s + v, 0) / vals.length).toFixed(2));
}

function computeLeagueContext(
  allTeams: TeamMetricsProfile[],
  selectedTeamId: string,
  getter: (t: TeamMetricsProfile) => number | null | undefined,
  lowerIsBetter = false
): {
  leagueAvg: number | null;
  min: number | null;
  max: number | null;
  rank: number | null;
  total: number;
} {
  const pairs: { teamId: string; val: number }[] = [];
  for (const t of allTeams) {
    const v = getter(t);
    if (v !== null && v !== undefined && Number.isFinite(v)) {
      pairs.push({ teamId: t.teamId, val: v });
    }
  }
  if (pairs.length === 0) {
    return { leagueAvg: null, min: null, max: null, rank: null, total: 0 };
  }
  const avg = Number(
    (pairs.reduce((acc, p) => acc + p.val, 0) / pairs.length).toFixed(1)
  );
  const vals = pairs.map((p) => p.val);
  const min = Math.min(...vals);
  const max = Math.max(...vals);
  const sorted = [...pairs].sort((a, b) =>
    lowerIsBetter ? a.val - b.val : b.val - a.val
  );
  const idx = sorted.findIndex((p) => p.teamId === selectedTeamId);
  return {
    leagueAvg: avg,
    min,
    max,
    rank: idx >= 0 ? idx + 1 : null,
    total: pairs.length,
  };
}

export function TeamExplorerPage({
  state,
  onSelectTeam,
  onInspectTradeInLab,
  onMergeLlmTradeRankings,
}: TeamExplorerPageProps) {
  const [chartMode, setChartMode] = useState<ChartViewMode>('evaluation');

  // Proposed trades controls
  const [tradeQuery, setTradeQuery] = useState('');
  const [partnerFilter, setPartnerFilter] = useState('');
  const [playerFilter, setPlayerFilter] = useState('');
  const [qualityFilter, setQualityFilter] =
    useState<TradeQualityFilter>('all');
  const [sortBy, setSortBy] = useState<TradeSortOption>('context_desc');
  const [page, setPage] = useState(1);
  const [showLandscape, setShowLandscape] = useState(true);
  const [hoveredTradeId, setHoveredTradeId] = useState<string | null>(null);
  const [pinnedTradeId, setPinnedTradeId] = useState<string | null>(null);

  // One-click LLM trade ranking controls (Naive vs. Context-Conditioned)
  const [naivePrompt, setNaivePrompt] = useState(DEFAULT_NAIVE_RANKING_PROMPT);
  const [contextPrompt, setContextPrompt] = useState(
    DEFAULT_CONTEXT_RANKING_PROMPT
  );
  const [showPromptEditor, setShowPromptEditor] = useState(false);
  const [selectedModelId, setSelectedModelId] = useState<string>(
    'gemma-4-26b-a4b-it'
  );
  const [customModelId, setCustomModelId] = useState<string>('');
  const [rankScope, setRankScope] = useState<LlmBatchScope>('top15');
  const [liveLlmEnabled, setLiveLlmEnabled] = useState(false);
  const [isRanking, setIsRanking] = useState(false);
  const [rankError, setRankError] = useState<string | null>(null);
  const [lastRankMeta, setLastRankMeta] = useState<{
    rankedCount: number;
    modelName: string;
    latencyMs: number;
  } | null>(null);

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
            setSelectedModelId('gemini-3.1-flash-lite');
          }
        }
      )
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    setTradeQuery('');
    setPartnerFilter('');
    setPlayerFilter('');
    setQualityFilter('all');
    setSortBy('context_desc');
    setPage(1);
    setHoveredTradeId(null);
    setPinnedTradeId(null);
    setRankError(null);
    setLastRankMeta(null);
  }, [state.selectedTeamId]);

  const teamOptions = useMemo(
    () =>
      Object.values(state.teamMetrics).sort((a, b) =>
        a.teamName.localeCompare(b.teamName)
      ),
    [state.teamMetrics]
  );

  const selectedProfile: TeamMetricsProfile | null = useMemo(() => {
    if (!state.selectedTeamId) return null;
    return (
      state.teamMetrics[state.selectedTeamId] ??
      createEmptyTeamMetricsProfile(
        state.selectedTeamId,
        state.selectedTeamId,
        state.selectedTeamId
      )
    );
  }, [state.selectedTeamId, state.teamMetrics]);

  // All trades involving the selected team, oriented from the selected team's perspective
  const teamTrades: OrientedTrade[] = useMemo(() => {
    if (!selectedProfile) return [];
    const items: OrientedTrade[] = [];
    for (const trade of state.trades) {
      const isA = isTeamInTradeSide(trade.teamAName, selectedProfile);
      const isB = isTeamInTradeSide(trade.teamBName, selectedProfile);
      if (!isA && !isB) continue;
      const isSelectedTeamA = isA;
      const outgoingAssets = isSelectedTeamA
        ? trade.teamAOutgoing
        : trade.teamBOutgoing;
      const incomingAssets = isSelectedTeamA
        ? trade.teamBOutgoing
        : trade.teamAOutgoing;
      const partnerTeamName = isSelectedTeamA
        ? trade.teamBName
        : trade.teamAName;

      const outSal = sumOutgoingSalary(outgoingAssets);
      const inSal = sumOutgoingSalary(incomingAssets);
      const capDeltaForSelected =
        outSal !== null && inSal !== null
          ? Number((inSal - outSal).toFixed(2))
          : null;
      const bpmGap =
        trade.bpmGap !== null && trade.bpmGap !== undefined
          ? trade.bpmGap
          : null;
      const fallbackOutBpm = extractAvgBpmFromAssets(outgoingAssets);
      const fallbackInBpm = extractAvgBpmFromAssets(incomingAssets);
      const rawModel1Delta = isSelectedTeamA
        ? trade.model1BpmDeltaTeamA
        : trade.model1BpmDeltaTeamB;
      const model1BpmDelta =
        rawModel1Delta !== null && rawModel1Delta !== undefined
          ? rawModel1Delta
          : fallbackInBpm !== null && fallbackOutBpm !== null
          ? Number((fallbackInBpm - fallbackOutBpm).toFixed(2))
          : null;
      const rawModel1Gate = isSelectedTeamA
        ? trade.model1BpmGateTeamA
        : trade.model1BpmGateTeamB;
      const model1BpmGate =
        rawModel1Gate !== null && rawModel1Gate !== undefined
          ? rawModel1Gate
          : model1BpmDelta !== null
          ? model1BpmDelta >= -1.5 - 1e-10
          : null;
      const rawModel2Impact = isSelectedTeamA
        ? trade.model2EstimatedImpactTeamA
        : trade.model2EstimatedImpactTeamB;
      const model2EstImpact =
        rawModel2Impact !== null && rawModel2Impact !== undefined
          ? rawModel2Impact > 0
            ? rawModel2Impact
            : null
          : model1BpmDelta !== null && model1BpmDelta > 0
          ? Number((model1BpmDelta * 0.125).toFixed(3))
          : null;
      const similarityScore =
        trade.similarityScore !== null && trade.similarityScore !== undefined
          ? trade.similarityScore
          : bpmGap !== null
          ? Number(Math.max(0, 1 - bpmGap / 5).toFixed(3))
          : 0;
      const screenStatus = trade.salaryScreen ?? 'NEEDS_REVIEW';
      const screenBonus =
        screenStatus === 'PASS' ? 1 : screenStatus === 'NEEDS_REVIEW' ? 0.35 : 0;
      const compositeQuality = Number(
        (similarityScore + screenBonus * 0.5).toFixed(4)
      );
      const rankingKey = `${selectedProfile.teamId}|${trade.id}`;
      const llmRanking = state.llmTradeRankings[rankingKey] ?? null;

      const teamNeedMetrics =
        state.recommenderModels?.teamNeedsByAbbr?.[selectedProfile.abbreviation]
          ?.metrics;
      const teamDeficiencyKeys = new Set<string>(
        teamNeedMetrics
          ? Object.entries(teamNeedMetrics)
              .filter(([, m]) => m.isDeficiency)
              .map(([k]) => k)
          : []
      );
      const qualityImpact = analyzeTradeQualityImpact({
        outgoingAssets,
        incomingAssets,
        teamProfile: selectedProfile,
        teamDeficiencyKeys,
        playerGamesTable: state.datasets.player_games,
      });

      items.push({
        trade,
        isSelectedTeamA,
        outgoingAssets,
        incomingAssets,
        partnerTeamName,
        capDeltaForSelected,
        bpmGap,
        model1BpmDelta,
        model1BpmGate,
        model2EstImpact,
        qualityImpact,
        similarityScore,
        screenStatus,
        compositeQuality,
        llmRanking,
        naiveRank: null,
        contextRank: null,
        rankShift: null,
      });
    }

    // Compute per-team ordinals (#1..N) for Naive and Context-Conditioned scores
    const naiveSorted = items
      .filter(
        (i) =>
          i.llmRanking?.naiveScore !== null &&
          i.llmRanking?.naiveScore !== undefined
      )
      .sort(
        (a, b) =>
          (b.llmRanking?.naiveScore ?? -1) - (a.llmRanking?.naiveScore ?? -1)
      );
    const naiveRankMap = new Map<string, number>();
    naiveSorted.forEach((it, idx) => naiveRankMap.set(it.trade.id, idx + 1));

    const contextSorted = items
      .filter(
        (i) =>
          i.llmRanking?.contextScore !== null &&
          i.llmRanking?.contextScore !== undefined
      )
      .sort(
        (a, b) =>
          (b.llmRanking?.contextScore ?? -1) -
          (a.llmRanking?.contextScore ?? -1)
      );
    const contextRankMap = new Map<string, number>();
    contextSorted.forEach((it, idx) => contextRankMap.set(it.trade.id, idx + 1));

    for (const item of items) {
      const nRank = naiveRankMap.get(item.trade.id) ?? null;
      const cRank = contextRankMap.get(item.trade.id) ?? null;
      item.naiveRank = nRank;
      item.contextRank = cRank;
      item.rankShift =
        nRank !== null && cRank !== null ? nRank - cRank : null;
    }

    return items;
  }, [
    selectedProfile,
    state.trades,
    state.llmTradeRankings,
    state.recommenderModels,
    state.datasets.player_games,
  ]);

  // Filter dropdown options derived directly from the selected team's available trades
  const partnerOptions = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of teamTrades) {
      if (item.partnerTeamName) {
        counts.set(
          item.partnerTeamName,
          (counts.get(item.partnerTeamName) ?? 0) + 1
        );
      }
    }
    return Array.from(counts.entries()).sort((a, b) =>
      a[0].localeCompare(b[0])
    );
  }, [teamTrades]);

  const rosterPlayerOptions = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of teamTrades) {
      for (const a of item.outgoingAssets) {
        counts.set(a.name, (counts.get(a.name) ?? 0) + 1);
      }
    }
    return Array.from(counts.entries()).sort((a, b) =>
      a[0].localeCompare(b[0])
    );
  }, [teamTrades]);

  const filteredSortedTrades = useMemo(() => {
    const q = tradeQuery.trim().toLowerCase();
    const filtered = teamTrades.filter((item) => {
      if (partnerFilter && item.partnerTeamName !== partnerFilter) return false;
      if (
        playerFilter &&
        !item.outgoingAssets.some((a) => a.name === playerFilter)
      ) {
        return false;
      }
      if (
        qualityFilter === 'llm_ranked' &&
        (item.llmRanking?.contextScore === null ||
          item.llmRanking?.contextScore === undefined)
      ) {
        return false;
      }
      if (qualityFilter === 'pass' && item.screenStatus !== 'PASS') return false;
      if (qualityFilter === 'model1_gate' && item.model1BpmGate !== true) {
        return false;
      }
      if (
        qualityFilter === 'model2_positive' &&
        (item.model2EstImpact === null || item.model2EstImpact <= 0)
      ) {
        return false;
      }
      if (
        qualityFilter === 'improves_bpm' &&
        (item.model1BpmDelta === null || item.model1BpmDelta <= 0)
      ) {
        return false;
      }
      if (
        qualityFilter === 'tight_bpm' &&
        (item.bpmGap === null || item.bpmGap > 0.5)
      ) {
        return false;
      }
      if (
        qualityFilter === 'needs_review' &&
        item.screenStatus !== 'NEEDS_REVIEW'
      ) {
        return false;
      }
      if (q) {
        const matches =
          item.trade.title.toLowerCase().includes(q) ||
          item.partnerTeamName.toLowerCase().includes(q) ||
          item.outgoingAssets.some((a) => a.name.toLowerCase().includes(q)) ||
          item.incomingAssets.some((a) => a.name.toLowerCase().includes(q));
        if (!matches) return false;
      }
      return true;
    });

    const sorted = [...filtered];
    sorted.sort((a, b) => {
      if (sortBy === 'net_bpm_desc') {
        return (
          (b.model1BpmDelta ?? -99) - (a.model1BpmDelta ?? -99) ||
          b.compositeQuality - a.compositeQuality
        );
      }
      if (sortBy === 'context_desc') {
        return (
          (b.llmRanking?.contextScore ?? -1) -
            (a.llmRanking?.contextScore ?? -1) ||
          b.compositeQuality - a.compositeQuality
        );
      }
      if (sortBy === 'naive_desc') {
        return (
          (b.llmRanking?.naiveScore ?? -1) -
            (a.llmRanking?.naiveScore ?? -1) ||
          b.compositeQuality - a.compositeQuality
        );
      }
      if (sortBy === 'rank_shift_desc') {
        const aShift = a.rankShift !== null ? Math.abs(a.rankShift) : -1;
        const bShift = b.rankShift !== null ? Math.abs(b.rankShift) : -1;
        return bShift - aShift || b.compositeQuality - a.compositeQuality;
      }
      if (sortBy === 'lowest_bpm_gap') {
        return (a.bpmGap ?? 99) - (b.bpmGap ?? 99);
      }
      if (sortBy === 'cap_savings') {
        return (a.capDeltaForSelected ?? 999) - (b.capDeltaForSelected ?? 999);
      }
      if (sortBy === 'cap_addition') {
        return (b.capDeltaForSelected ?? -999) - (a.capDeltaForSelected ?? -999);
      }
      return b.compositeQuality - a.compositeQuality;
    });

    return sorted;
  }, [
    teamTrades,
    partnerFilter,
    playerFilter,
    qualityFilter,
    tradeQuery,
    sortBy,
  ]);

  const rankingStats = useMemo(() => {
    const ranked = teamTrades.filter(
      (i) =>
        i.llmRanking?.naiveScore !== null &&
        i.llmRanking?.naiveScore !== undefined &&
        i.llmRanking?.contextScore !== null &&
        i.llmRanking?.contextScore !== undefined
    );
    if (ranked.length === 0) {
      return {
        rankedCount: 0,
        avgNaive: null as number | null,
        avgContext: null as number | null,
        biggestShiftText: '—',
      };
    }
    const avgNaive = Number(
      (
        ranked.reduce((s, i) => s + (i.llmRanking?.naiveScore ?? 0), 0) /
        ranked.length
      ).toFixed(1)
    );
    const avgContext = Number(
      (
        ranked.reduce((s, i) => s + (i.llmRanking?.contextScore ?? 0), 0) /
        ranked.length
      ).toFixed(1)
    );
    let maxShiftItem: OrientedTrade | null = null;
    for (const item of ranked) {
      if (item.rankShift === null) continue;
      if (
        !maxShiftItem ||
        Math.abs(item.rankShift) > Math.abs(maxShiftItem.rankShift ?? 0)
      ) {
        maxShiftItem = item;
      }
    }
    const biggestShiftText =
      maxShiftItem && maxShiftItem.rankShift !== null
        ? `${maxShiftItem.rankShift > 0 ? '↑' : maxShiftItem.rankShift < 0 ? '↓' : ''}${Math.abs(maxShiftItem.rankShift)} spots`
        : '—';

    return {
      rankedCount: ranked.length,
      avgNaive,
      avgContext,
      biggestShiftText,
    };
  }, [teamTrades]);

  const threeWayComparison = useMemo(() => {
    const summarizeArm = (label: string, subset: OrientedTrade[]) => {
      if (subset.length === 0) return null;
      const cbaPass = subset.filter((t) => t.screenStatus === 'PASS').length;
      const cbaPassPct = Math.round((cbaPass / subset.length) * 100);
      const m1WithGate = subset.filter((t) => t.model1BpmGate !== null);
      const m1PassPct =
        m1WithGate.length > 0
          ? Math.round(
              (m1WithGate.filter((t) => t.model1BpmGate === true).length /
                m1WithGate.length) *
                100
            )
          : null;
      const bpmVals = subset
        .map((t) => t.model1BpmDelta)
        .filter((v): v is number => v !== null && Number.isFinite(v));
      const avgBpmDelta =
        bpmVals.length > 0
          ? Number(
              (bpmVals.reduce((s, v) => s + v, 0) / bpmVals.length).toFixed(2)
            )
          : null;
      const capVals = subset
        .map((t) => t.capDeltaForSelected)
        .filter((v): v is number => v !== null && Number.isFinite(v));
      const avgCapDelta =
        capVals.length > 0
          ? Number(
              (capVals.reduce((s, v) => s + v, 0) / capVals.length).toFixed(2)
            )
          : null;
      const top = subset[0];
      return {
        label,
        count: subset.length,
        cbaPassPct,
        m1PassPct,
        avgBpmDelta,
        avgCapDelta,
        topTradeId: top.trade.id,
        topTradeTitle: top.trade.title,
        topScoreText:
          label.startsWith('Arm 1') && top.llmRanking?.naiveScore != null
            ? `${top.llmRanking.naiveScore}/100`
            : label.startsWith('Arm 3') && top.llmRanking?.contextScore != null
            ? `${top.llmRanking.contextScore}/100`
            : top.model1BpmDelta !== null
            ? `${top.model1BpmDelta > 0 ? '+' : ''}${top.model1BpmDelta} BPM`
            : '—',
      };
    };

    const filterPositiveModel2 = (arr: OrientedTrade[]) =>
      [...arr]
        .filter((t) => t.model2EstImpact !== null && t.model2EstImpact > 0)
        .sort(
          (a, b) =>
            (b.model1BpmGate === true ? 1 : 0) -
              (a.model1BpmGate === true ? 1 : 0) ||
            (b.model2EstImpact ?? -99) - (a.model2EstImpact ?? -99) ||
            b.compositeQuality - a.compositeQuality
        );

    const rankedPool = teamTrades.filter(
      (i) =>
        i.llmRanking?.naiveScore !== null &&
        i.llmRanking?.naiveScore !== undefined &&
        i.llmRanking?.contextScore !== null &&
        i.llmRanking?.contextScore !== undefined
    );

    const fullModelPositive = filterPositiveModel2(teamTrades);
    const fullModelTop5 = fullModelPositive.slice(0, 5);
    const fullModelSummary = summarizeArm(
      `Arm 2: Model 1 + Model 2 > 0 (${fullModelPositive.length}/${teamTrades.length} positive)`,
      fullModelTop5
    );

    if (rankedPool.length === 0) {
      return {
        hasLlmRuns: false,
        poolSize: 0,
        k: 0,
        arms: fullModelSummary ? [fullModelSummary] : [],
        naiveOverlapPct: null as number | null,
        contextOverlapPct: null as number | null,
      };
    }

    const k = Math.min(5, rankedPool.length);
    const naiveTop = [...rankedPool]
      .sort(
        (a, b) =>
          (b.llmRanking?.naiveScore ?? -1) - (a.llmRanking?.naiveScore ?? -1)
      )
      .slice(0, k);
    const modelPositivePool = filterPositiveModel2(rankedPool);
    const modelTop = modelPositivePool.slice(0, k);
    const contextTop = [...rankedPool]
      .sort(
        (a, b) =>
          (b.llmRanking?.contextScore ?? -1) -
          (a.llmRanking?.contextScore ?? -1)
      )
      .slice(0, k);

    const modelIds = new Set(modelTop.map((t) => t.trade.id));
    const naiveOverlapPct =
      modelTop.length > 0
        ? Math.round(
            (naiveTop.filter((t) => modelIds.has(t.trade.id)).length / k) * 100
          )
        : 0;
    const contextOverlapPct =
      modelTop.length > 0
        ? Math.round(
            (contextTop.filter((t) => modelIds.has(t.trade.id)).length / k) *
              100
          )
        : 0;

    const arm1 = summarizeArm('Arm 1: Naive LLM (Names Only)', naiveTop);
    const arm2 =
      summarizeArm(
        `Arm 2: Model 1 + Model 2 > 0 (${modelPositivePool.length}/${rankedPool.length} returned)`,
        modelTop
      ) ?? {
        label: `Arm 2: Model 1 + Model 2 > 0 (0/${rankedPool.length} returned)`,
        count: 0,
        cbaPassPct: 0,
        m1PassPct: null,
        avgBpmDelta: null,
        avgCapDelta: null,
        topTradeId: '',
        topTradeTitle: 'No positive lineup Δ trades in batch',
        topScoreText: '0 returned',
      };
    const arm3 = summarizeArm(
      'Arm 3: Context LLM (Model 1/2 + 7 Metrics + CBA)',
      contextTop
    );

    return {
      hasLlmRuns: true,
      poolSize: rankedPool.length,
      k,
      arms: [arm1, arm2, arm3].filter(
        (x): x is NonNullable<typeof x> => x !== null
      ),
      naiveOverlapPct,
      contextOverlapPct,
    };
  }, [teamTrades]);

  const totalWorkspaceRankings = Object.keys(state.llmTradeRankings).length;

  const inputPreviewPair = useMemo(() => {
    if (!selectedProfile || filteredSortedTrades.length === 0) {
      return { naiveInput: '', contextInput: '' };
    }
    const sampleTrades = filteredSortedTrades.slice(0, 5).map((i) => i.trade);
    const defs =
      state.recommenderModels?.teamNeedsByAbbr?.[selectedProfile.abbreviation]
        ?.deficiencies ?? [];
    const storedEntry = filteredSortedTrades.find(
      (t) =>
        t.llmRanking?.naiveInputPrompt || t.llmRanking?.contextInputPrompt
    )?.llmRanking;
    return {
      naiveInput:
        storedEntry?.naiveInputPrompt ||
        buildTradeNaiveInputPreview(selectedProfile, sampleTrades),
      contextInput:
        storedEntry?.contextInputPrompt ||
        buildTradeContextInputPreview(selectedProfile, sampleTrades, defs),
    };
  }, [filteredSortedTrades, selectedProfile, state.recommenderModels]);

  async function handleRunLlmRanking() {
    if (!selectedProfile || filteredSortedTrades.length === 0 || isRanking) {
      return;
    }
    const effectiveModelId =
      selectedModelId === '__custom__'
        ? customModelId.trim()
        : selectedModelId;
    if (!effectiveModelId) {
      setRankError('Enter a Hugging Face model ID (e.g., Qwen/Qwen2.5-7B-Instruct).');
      return;
    }

    setIsRanking(true);
    setRankError(null);

    try {
      let candidates: OrientedTrade[];
      if (rankScope === 'top15') {
        candidates = filteredSortedTrades.slice(0, 15);
      } else if (rankScope === 'next60') {
        const unranked = filteredSortedTrades.filter(
          (i) =>
            i.llmRanking?.naiveScore === null ||
            i.llmRanking?.naiveScore === undefined ||
            i.llmRanking?.contextScore === null ||
            i.llmRanking?.contextScore === undefined
        );
        candidates = (
          unranked.length > 0 ? unranked : filteredSortedTrades
        ).slice(0, 60);
      } else {
        candidates = filteredSortedTrades.slice(0, 60);
      }

      const teamDeficiencies =
        state.recommenderModels?.teamNeedsByAbbr?.[selectedProfile.abbreviation]
          ?.deficiencies ?? [];

      const res = await fetch('/api/rank-trades', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          teamProfile: selectedProfile,
          trades: candidates.map((c) => c.trade),
          teamDeficiencies,
          mode: 'both',
          modelId: effectiveModelId,
          customNaivePrompt: naivePrompt,
          customContextPrompt: contextPrompt,
        }),
      });

      const payload = (await res.json().catch(() => null)) as {
        error?: string;
        rankings?: Record<string, LlmTradeRankingEntry>;
        rankedCount?: number;
        modelName?: string;
        latencyMs?: number;
      } | null;

      if (!res.ok) {
        throw new Error(
          payload?.error || `Ranking request failed with status ${res.status}.`
        );
      }

      if (payload?.rankings) {
        onMergeLlmTradeRankings(payload.rankings);
        setLastRankMeta({
          rankedCount: payload.rankedCount ?? candidates.length,
          modelName: payload.modelName ?? 'gemini-4-hydrogen',
          latencyMs: payload.latencyMs ?? 0,
        });
        setSortBy('context_desc');
        setPage(1);
      }
    } catch (err: unknown) {
      setRankError(
        err instanceof Error
          ? err.message
          : 'Failed to run LLM trade ranking.'
      );
    } finally {
      setIsRanking(false);
    }
  }

  const totalPages = Math.max(
    1,
    Math.ceil(filteredSortedTrades.length / PAGE_SIZE)
  );
  const safePage = Math.min(page, totalPages);
  const visibleTrades = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredSortedTrades.slice(start, start + PAGE_SIZE);
  }, [filteredSortedTrades, safePage]);

  const focusedScatterTrade = useMemo(() => {
    const targetId = hoveredTradeId ?? pinnedTradeId;
    if (!targetId) return null;
    return (
      filteredSortedTrades.find((item) => item.trade.id === targetId) ?? null
    );
  }, [filteredSortedTrades, hoveredTradeId, pinnedTradeId]);

  const hasActiveTradeFilters =
    partnerFilter !== '' ||
    playerFilter !== '' ||
    qualityFilter !== 'all' ||
    tradeQuery.trim() !== '' ||
    pinnedTradeId !== null;

  function resetTradeFilters() {
    setTradeQuery('');
    setPartnerFilter('');
    setPlayerFilter('');
    setQualityFilter('all');
    setPinnedTradeId(null);
    setHoveredTradeId(null);
    setPage(1);
  }

  function handleSelectScatterTrade(tradeId: string) {
    setPinnedTradeId((prev) => (prev === tradeId ? null : tradeId));
    const idx = filteredSortedTrades.findIndex((i) => i.trade.id === tradeId);
    if (idx >= 0) {
      setPage(Math.floor(idx / PAGE_SIZE) + 1);
    }
  }

  const evaluationBars: MetricBarSpec[] = useMemo(() => {
    if (!selectedProfile) return [];

    const buildSpec = (
      key: string,
      label: string,
      subtitle: string,
      getter: (t: TeamMetricsProfile) => number | null | undefined,
      detailText: string,
      fallbackMin: number,
      fallbackMax: number,
      colorClass: string,
      lowerIsBetter = false
    ): MetricBarSpec => {
      const value = getter(selectedProfile) ?? null;
      const ctx = computeLeagueContext(
        teamOptions,
        selectedProfile.teamId,
        getter,
        lowerIsBetter
      );
      const pad = Math.max(
        ((ctx.max ?? fallbackMax) - (ctx.min ?? fallbackMin)) * 0.15,
        1.5
      );
      const syncedMetricNeed =
        state.recommenderModels?.teamNeedsByAbbr?.[selectedProfile.abbreviation]
          ?.metrics?.[key];
      const favorablePercentile =
        syncedMetricNeed?.favorablePercentile ??
        (ctx.rank !== null && ctx.total > 0
          ? Number(
              (((ctx.total - ctx.rank + 1 - 0.5) / ctx.total) * 100).toFixed(1)
            )
          : null);
      const isModel1Deficiency =
        syncedMetricNeed?.isDeficiency ??
        (favorablePercentile !== null && favorablePercentile < 50);
      return {
        key,
        label,
        subtitle,
        value,
        detailText,
        min: ctx.min !== null ? Number((ctx.min - pad).toFixed(1)) : fallbackMin,
        max: ctx.max !== null ? Number((ctx.max + pad).toFixed(1)) : fallbackMax,
        leagueAvg: ctx.leagueAvg,
        rank: ctx.rank,
        totalRanked: ctx.total,
        favorablePercentile,
        isModel1Deficiency,
        colorClass,
      };
    };

    return [
      buildSpec(
        'threePointVolumePct',
        'Three-Point Volume',
        '3PAr (3PA / FGA)',
        (t) => t.threePointVolumePct,
        selectedProfile.threePointVolumePct !== null &&
          selectedProfile.threePointVolumePct !== undefined
          ? `${selectedProfile.threePointVolumePct}%${
              selectedProfile.threePointAttemptsPerGame !== null &&
              selectedProfile.threePointAttemptsPerGame !== undefined
                ? ` (${selectedProfile.threePointAttemptsPerGame} 3PA/G)`
                : ''
            }`
          : '—',
        30,
        52,
        'bg-blue-700'
      ),
      buildSpec(
        'playmakingPct',
        'Playmaking',
        'Assist % (AST / FGM)',
        (t) => t.playmakingPct,
        selectedProfile.playmakingPct !== null &&
          selectedProfile.playmakingPct !== undefined
          ? `${selectedProfile.playmakingPct}%${
              selectedProfile.assistsPerGame !== null &&
              selectedProfile.assistsPerGame !== undefined
                ? ` (${selectedProfile.assistsPerGame} AST/G)`
                : ''
            }`
          : '—',
        55,
        74,
        'bg-indigo-600'
      ),
      buildSpec(
        'threePointAccuracyPct',
        'Three-Point Accuracy',
        '3P% (3PM / 3PA)',
        (t) => t.threePointAccuracyPct,
        selectedProfile.threePointAccuracyPct !== null &&
          selectedProfile.threePointAccuracyPct !== undefined
          ? `${selectedProfile.threePointAccuracyPct}%`
          : '—',
        32,
        42,
        'bg-sky-600'
      ),
      buildSpec(
        'trueShootingPct',
        'Scoring Efficiency',
        'True Shooting % (TS%)',
        (t) => t.trueShootingPct,
        selectedProfile.trueShootingPct !== null &&
          selectedProfile.trueShootingPct !== undefined
          ? `${selectedProfile.trueShootingPct}%${
              selectedProfile.efgPct !== null &&
              selectedProfile.efgPct !== undefined
                ? ` (${selectedProfile.efgPct}% eFG)`
                : ''
            }`
          : '—',
        53,
        64,
        'bg-emerald-600'
      ),
      buildSpec(
        'ballSecurityPct',
        'Ball Security',
        '100% − Turnover % (higher = fewer TOVs)',
        (t) => t.ballSecurityPct,
        selectedProfile.ballSecurityPct !== null &&
          selectedProfile.ballSecurityPct !== undefined
          ? `${selectedProfile.ballSecurityPct}%${
              selectedProfile.turnoverPct !== null &&
              selectedProfile.turnoverPct !== undefined
                ? ` (${selectedProfile.turnoverPct}% TOV)`
                : ''
            }`
          : '—',
        84,
        91,
        'bg-slate-800'
      ),
      buildSpec(
        'offensiveReboundPct',
        'Offensive Rebounding',
        'OREB% (OREB / avail. OREB)',
        (t) => t.offensiveReboundPct,
        selectedProfile.offensiveReboundPct !== null &&
          selectedProfile.offensiveReboundPct !== undefined
          ? `${selectedProfile.offensiveReboundPct}%`
          : '—',
        19,
        37,
        'bg-amber-600'
      ),
      buildSpec(
        'defensiveReboundPct',
        'Defensive Rebounding',
        'DREB% (DREB / avail. DREB)',
        (t) => t.defensiveReboundPct,
        selectedProfile.defensiveReboundPct !== null &&
          selectedProfile.defensiveReboundPct !== undefined
          ? `${selectedProfile.defensiveReboundPct}%`
          : '—',
        68,
        80,
        'bg-slate-600'
      ),
    ];
  }, [selectedProfile, teamOptions, state.recommenderModels]);

  const ratingsBars: MetricBarSpec[] = useMemo(() => {
    if (!selectedProfile) return [];
    const buildSpec = (
      key: string,
      label: string,
      subtitle: string,
      getter: (t: TeamMetricsProfile) => number | null | undefined,
      detailText: string,
      fallbackMin: number,
      fallbackMax: number,
      colorClass: string,
      lowerIsBetter = false
    ): MetricBarSpec => {
      const value = getter(selectedProfile) ?? null;
      const ctx = computeLeagueContext(
        teamOptions,
        selectedProfile.teamId,
        getter,
        lowerIsBetter
      );
      const pad = Math.max(
        ((ctx.max ?? fallbackMax) - (ctx.min ?? fallbackMin)) * 0.12,
        2
      );
      return {
        key,
        label,
        subtitle,
        value,
        detailText,
        min: ctx.min !== null ? Number((ctx.min - pad).toFixed(1)) : fallbackMin,
        max: ctx.max !== null ? Number((ctx.max + pad).toFixed(1)) : fallbackMax,
        leagueAvg: ctx.leagueAvg,
        rank: ctx.rank,
        totalRanked: ctx.total,
        favorablePercentile: null,
        isModel1Deficiency: false,
        colorClass,
      };
    };

    return [
      buildSpec(
        'offensiveRating',
        'Offensive Rating',
        'Points per 100 possessions (est.)',
        (t) => t.offensiveRating,
        selectedProfile.offensiveRating !== null
          ? `${selectedProfile.offensiveRating}`
          : '—',
        102,
        126,
        'bg-blue-700'
      ),
      buildSpec(
        'defensiveRating',
        'Defensive Rating',
        'Opponent points per 100 poss. (lower is better)',
        (t) => t.defensiveRating,
        selectedProfile.defensiveRating !== null
          ? `${selectedProfile.defensiveRating}`
          : '—',
        102,
        126,
        'bg-slate-700',
        true
      ),
      buildSpec(
        'netRating',
        'Net Rating',
        'ORtg − DRtg per 100 possessions',
        (t) => t.netRating,
        formatSignedNumber(selectedProfile.netRating),
        -14,
        14,
        selectedProfile.netRating !== null && selectedProfile.netRating >= 0
          ? 'bg-emerald-600'
          : 'bg-amber-600'
      ),
      buildSpec(
        'pace',
        'Pace',
        'Estimated possessions per 48 min',
        (t) => t.pace,
        selectedProfile.pace !== null ? `${selectedProfile.pace}` : '—',
        93,
        107,
        'bg-blue-500'
      ),
      buildSpec(
        'pointsPerGame',
        'Points Per Game',
        'Team scoring average',
        (t) => t.pointsPerGame,
        selectedProfile.pointsPerGame !== null
          ? `${selectedProfile.pointsPerGame}`
          : '—',
        102,
        128,
        'bg-slate-800'
      ),
      buildSpec(
        'oppPointsPerGame',
        'Opponent PPG',
        'Points allowed per game (lower is better)',
        (t) => t.oppPointsPerGame,
        selectedProfile.oppPointsPerGame !== null
          ? `${selectedProfile.oppPointsPerGame}`
          : '—',
        102,
        128,
        'bg-slate-500',
        true
      ),
    ];
  }, [selectedProfile, teamOptions]);

  const trendPoints = selectedProfile?.trendSeries ?? [];
  const hasTrendData = trendPoints.some(
    (p) => p.offensiveRating !== null || p.defensiveRating !== null
  );
  const latestGameDate =
    trendPoints.length > 0 ? trendPoints[trendPoints.length - 1].label : '';

  const activeBars = chartMode === 'evaluation' ? evaluationBars : ratingsBars;

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {/* 1. NBA Team Dropdown */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold text-slate-900">
              NBA Team Metrics &amp; Proposed Trades
            </h1>
            <p className="text-xs text-slate-500 mt-1">
              Select an NBA team to view its current team metrics chart and
              proposed trades below.
            </p>
          </div>

          <div className="w-full sm:w-72 shrink-0">
            <label htmlFor="nba-team-dropdown" className="sr-only">
              Select an NBA team
            </label>
            <select
              id="nba-team-dropdown"
              value={state.selectedTeamId}
              onChange={(e) => onSelectTeam(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm font-medium bg-white border border-slate-300 rounded-md focus:outline-none focus:border-blue-700"
            >
              <option value="">Select an NBA team...</option>
              {teamOptions.map((team) => (
                <option key={team.teamId} value={team.teamId}>
                  {team.teamName} ({team.abbreviation})
                </option>
              ))}
            </select>
          </div>
        </div>

        {!selectedProfile && (
          <div className="border border-dashed border-slate-300 rounded-lg p-10 text-center space-y-2 bg-slate-50/50">
            <BarChart3 className="w-6 h-6 text-slate-400 mx-auto" />
            <div className="text-sm font-medium text-slate-800">
              No Team Selected
            </div>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              Choose an NBA team from the dropdown menu above to display its
              current team metrics chart and proposed trades.
            </p>
          </div>
        )}
      </section>

      {/* 2. Current Team Metrics Chart (shown once an NBA team is selected) */}
      {selectedProfile && (
        <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
            <div>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                <span className="font-mono font-semibold text-slate-800">
                  {selectedProfile.abbreviation}
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  {selectedProfile.season || 'Latest season'}
                  {latestGameDate ? ` (through ${latestGameDate})` : ''}
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">
                  Record:{' '}
                  {selectedProfile.wins !== null &&
                  selectedProfile.losses !== null
                    ? `${selectedProfile.wins}–${selectedProfile.losses}`
                    : '—'}
                  {selectedProfile.gamesPlayed
                    ? ` (${selectedProfile.gamesPlayed} GP)`
                    : ''}
                </span>
                {selectedProfile.payrollMillions !== null &&
                  selectedProfile.payrollMillions !== undefined && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        Payroll: ${selectedProfile.payrollMillions.toFixed(1)}M
                        {selectedProfile.capTierLabel
                          ? ` (${selectedProfile.capTierLabel})`
                          : ''}
                      </span>
                    </>
                  )}
              </div>
              <h2 className="text-lg font-bold text-slate-900 mt-0.5">
                {selectedProfile.teamName} — Current Team Metrics
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
              <button
                type="button"
                onClick={() => setChartMode('evaluation')}
                className={`px-3 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  chartMode === 'evaluation'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                7 Evaluation Metrics
              </button>
              <button
                type="button"
                onClick={() => setChartMode('ratings')}
                className={`px-3 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  chartMode === 'ratings'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Ratings &amp; Pace
              </button>
              <button
                type="button"
                onClick={() => setChartMode('trend')}
                className={`px-3 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  chartMode === 'trend'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Recent Games Trend
              </button>
            </div>
          </div>

          {/* 4-cell Summary Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="border border-slate-200 rounded-lg px-3.5 py-2.5 bg-slate-50/40">
              <div className="text-[11px] font-medium text-slate-500">
                Offensive Rating
              </div>
              <div className="text-lg font-bold font-mono tabular-nums text-slate-900 mt-0.5">
                {selectedProfile.offensiveRating ?? '—'}
              </div>
            </div>
            <div className="border border-slate-200 rounded-lg px-3.5 py-2.5 bg-slate-50/40">
              <div className="text-[11px] font-medium text-slate-500">
                Defensive Rating
              </div>
              <div className="text-lg font-bold font-mono tabular-nums text-slate-900 mt-0.5">
                {selectedProfile.defensiveRating ?? '—'}
              </div>
            </div>
            <div className="border border-slate-200 rounded-lg px-3.5 py-2.5 bg-slate-50/40">
              <div className="text-[11px] font-medium text-slate-500">
                Net Rating
              </div>
              <div
                className={`text-lg font-bold font-mono tabular-nums mt-0.5 ${
                  selectedProfile.netRating !== null &&
                  selectedProfile.netRating > 0
                    ? 'text-emerald-700'
                    : selectedProfile.netRating !== null &&
                      selectedProfile.netRating < 0
                    ? 'text-amber-700'
                    : 'text-slate-900'
                }`}
              >
                {formatSignedNumber(selectedProfile.netRating)}
              </div>
            </div>
            <div className="border border-slate-200 rounded-lg px-3.5 py-2.5 bg-slate-50/40">
              <div className="text-[11px] font-medium text-slate-500">
                Scoring Eff. (TS%)
              </div>
              <div className="text-lg font-bold font-mono tabular-nums text-slate-900 mt-0.5">
                {selectedProfile.trueShootingPct !== null &&
                selectedProfile.trueShootingPct !== undefined
                  ? `${selectedProfile.trueShootingPct}%`
                  : '—'}
              </div>
            </div>
          </div>

          {chartMode !== 'trend' ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                <span>
                  {chartMode === 'evaluation'
                    ? `Core 7 Model 1 evaluation factors across 30 teams · ${
                        evaluationBars.filter((b) => b.isModel1Deficiency).length
                      } deficiencies (<50th pct) flagged`
                    : 'Possession ratings & scoring averages scaled across all 30 NBA teams'}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-0.5 h-3 bg-slate-900 inline-block" />
                  Vertical tick marks league average
                </span>
              </div>

              <div className="space-y-3.5">
                {activeBars.map((bar) => {
                  const pct = computeBarPercent(bar.value, bar.min, bar.max);
                  const avgPct =
                    bar.leagueAvg !== null
                      ? computeBarPercent(bar.leagueAvg, bar.min, bar.max)
                      : null;
                  const hasVal =
                    bar.value !== null &&
                    bar.value !== undefined &&
                    Number.isFinite(bar.value);
                  return (
                    <div key={bar.key} className="space-y-1">
                      <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs">
                        <div className="flex flex-wrap items-baseline gap-2">
                          <span className="font-semibold text-slate-800">
                            {bar.label}
                          </span>
                          <span className="text-[11px] text-slate-500">
                            {bar.subtitle}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 font-mono tabular-nums">
                          {bar.rank !== null && bar.totalRanked > 0 && (
                            <span
                              className={`text-[11px] ${
                                bar.isModel1Deficiency
                                  ? 'text-amber-700 font-medium'
                                  : 'text-slate-500'
                              }`}
                            >
                              Rank #{bar.rank}/{bar.totalRanked}
                              {chartMode === 'evaluation' &&
                              bar.favorablePercentile !== null
                                ? ` · ${bar.favorablePercentile.toFixed(0)}th pct${
                                    bar.isModel1Deficiency
                                      ? ' · Model 1 Deficiency'
                                      : ''
                                  }`
                                : ''}
                            </span>
                          )}
                          <span className="font-semibold text-slate-900">
                            {bar.detailText}
                          </span>
                        </div>
                      </div>
                      <div className="relative h-4 w-full bg-slate-50 border border-slate-200 rounded-sm overflow-hidden flex items-center">
                        {hasVal ? (
                          <div
                            className={`h-full ${bar.colorClass} transition-all duration-200`}
                            style={{ width: `${Math.max(pct, 3)}%` }}
                          />
                        ) : (
                          <div className="w-full h-full border-t border-dashed border-slate-300" />
                        )}
                        {avgPct !== null && (
                          <div
                            title={`League avg: ${bar.leagueAvg}`}
                            className="absolute top-0 bottom-0 w-0.5 bg-slate-900/70"
                            style={{ left: `${avgPct}%` }}
                          />
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {selectedProfile.status === 'awaiting_input' && (
                <p className="pt-2 text-xs text-slate-500">
                  Awaiting team metrics data for {selectedProfile.teamName}.
                </p>
              )}
            </div>
          ) : !hasTrendData ? (
            <div className="h-48 border border-dashed border-slate-300 rounded-lg bg-slate-50/50 flex items-center justify-center text-xs text-slate-500 p-4 text-center">
              Awaiting rolling game/window trend data for{' '}
              {selectedProfile.teamName}.
            </div>
          ) : (
            <div className="border border-slate-200 rounded-lg p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
                <span className="font-medium text-slate-800">
                  Last {trendPoints.length} Games — Game-by-Game Efficiency
                </span>
                <div className="flex items-center gap-4">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-3 h-0.5 bg-blue-700 inline-block" />
                    Offensive Rating
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-3 h-0.5 border-t-2 border-dashed border-amber-600 inline-block" />
                    Defensive Rating
                  </span>
                </div>
              </div>
              <TrendSvgChart points={trendPoints} />
            </div>
          )}
        </section>
      )}

      {/* 3. Proposed Trades Below the Chart */}
      {selectedProfile && (
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          {/* Header */}
          <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Proposed Trades for {selectedProfile.teamName}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {filteredSortedTrades.length} matching{' '}
                {filteredSortedTrades.length === 1 ? 'candidate' : 'candidates'}
                {filteredSortedTrades.length !== teamTrades.length
                  ? ` (of ${teamTrades.length} total)`
                  : ''}{' '}
                · Click any point in the chart or filter below.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowLandscape((prev) => !prev)}
              className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-md cursor-pointer whitespace-nowrap"
            >
              {showLandscape ? 'Hide Landscape Chart' : 'Show Landscape Chart'}
            </button>
          </div>

          {/* All-Trades Landscape Visualization */}
          {showLandscape && filteredSortedTrades.length > 0 && (
            <div className="px-6 py-4 border-b border-slate-200 bg-slate-50/40 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                <span className="font-medium text-slate-700">
                  Trade Landscape ({filteredSortedTrades.length} trades plotted:
                  Cap Impact vs. Talent Match)
                </span>
                <div className="flex flex-wrap items-center gap-3">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-emerald-600 inline-block" />
                    Salary PASS
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-amber-500 inline-block" />
                    Needs Review
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-rose-600 inline-block" />
                    Fail
                  </span>
                </div>
              </div>

              <TradeLandscapeScatter
                trades={filteredSortedTrades}
                hoveredTradeId={hoveredTradeId}
                pinnedTradeId={pinnedTradeId}
                onHoverTrade={setHoveredTradeId}
                onSelectTrade={handleSelectScatterTrade}
              />

              {/* Live inspect bar under the scatter plot */}
              <div className="min-h-[34px] px-3 py-2 bg-white border border-slate-200 rounded-md flex flex-wrap items-center justify-between gap-2 text-xs">
                {focusedScatterTrade ? (
                  <>
                    <div className="flex flex-wrap items-center gap-2 min-w-0">
                      <span className="font-semibold text-slate-900 truncate">
                        {focusedScatterTrade.trade.title}
                      </span>
                      <span className="font-mono text-[11px] text-slate-500">
                        Cap Δ:{' '}
                        {focusedScatterTrade.capDeltaForSelected !== null
                          ? `${focusedScatterTrade.capDeltaForSelected > 0 ? '+' : ''}$${focusedScatterTrade.capDeltaForSelected.toFixed(2)}M`
                          : '—'}{' '}
                        · |ΔBPM|:{' '}
                        {focusedScatterTrade.bpmGap !== null
                          ? focusedScatterTrade.bpmGap.toFixed(2)
                          : '—'}{' '}
                        · Screen: {focusedScatterTrade.screenStatus}
                      </span>
                    </div>
                    {pinnedTradeId && (
                      <button
                        type="button"
                        onClick={() => setPinnedTradeId(null)}
                        className="text-[11px] font-medium text-blue-700 hover:underline cursor-pointer shrink-0"
                      >
                        Unpin point
                      </button>
                    )}
                  </>
                ) : (
                  <span className="text-slate-400">
                    Hover or click any dot to inspect that trade and jump to it
                    in the list below.
                  </span>
                )}
              </div>
            </div>
          )}

          {/* One-Click LLM Trade Ranking Controls (Naive vs. Context-Conditioned) */}
          {teamTrades.length > 0 && (
            <div className="px-6 py-4 border-b border-slate-200 bg-slate-50/60 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="text-xs font-semibold text-slate-900 flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-blue-700" />
                    3-Way Trade Ranking: Naive LLM vs. Model 1+2 vs. Context LLM
                  </div>
                  <p className="text-[11px] text-slate-500">
                    Scores matching trades twice—once naively (names only) and
                    once conditioned on {selectedProfile.abbreviation}&apos;s
                    Model 1 (&lt;50th pct deficiencies + ΔBPM ≥ -1.5 gate), Model
                    2 rotation proxy, 7 metrics, and CBA cap rules—then compares
                    both against standalone Model 1+2.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {liveLlmEnabled ? (
                    <>
                      <select
                        aria-label="Pre-existing LLM model"
                        value={selectedModelId}
                        onChange={(e) => setSelectedModelId(e.target.value)}
                        className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-blue-700"
                      >
                        {HF_MODEL_CATALOG.map((m) => (
                          <option key={m.repoId} value={m.repoId}>
                            {m.label}
                          </option>
                        ))}
                        <option value="__custom__">
                          Custom Hugging Face ID...
                        </option>
                      </select>

                      {selectedModelId === '__custom__' && (
                        <input
                          type="text"
                          value={customModelId}
                          onChange={(e) => setCustomModelId(e.target.value)}
                          placeholder="org/hf-model-id"
                          aria-label="Custom Hugging Face model ID"
                          className="w-44 px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded-md focus:outline-none focus:border-blue-700"
                        />
                      )}

                      <select
                        aria-label="LLM ranking batch scope"
                        value={rankScope}
                        onChange={(e) =>
                          setRankScope(e.target.value as LlmBatchScope)
                        }
                        className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-blue-700"
                      >
                        <option value="top15">
                          Top {Math.min(15, filteredSortedTrades.length)} filtered
                        </option>
                        <option value="next60">
                          Next {Math.min(60, filteredSortedTrades.length)}{' '}
                          unranked
                        </option>
                        <option value="rerank60">
                          Re-rank top {Math.min(60, filteredSortedTrades.length)}
                        </option>
                      </select>

                      <button
                        type="button"
                        disabled={
                          isRanking || filteredSortedTrades.length === 0
                        }
                        onClick={() => void handleRunLlmRanking()}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-50 disabled:cursor-not-allowed rounded-md cursor-pointer whitespace-nowrap"
                      >
                        {isRanking ? (
                          <>
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            Ranking...
                          </>
                        ) : (
                          <>
                            <Sparkles className="w-3.5 h-3.5" />
                            Run LLM Ranking
                          </>
                        )}
                      </button>
                    </>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-medium text-slate-600 bg-white border border-slate-200 rounded-md">
                      <Lock className="w-3 h-3 text-slate-500" />
                      Pre-Computed Results ({rankingStats.rankedCount} Ranked)
                    </span>
                  )}

                  <button
                    type="button"
                    onClick={() => setShowPromptEditor((prev) => !prev)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border rounded-md cursor-pointer whitespace-nowrap ${
                      showPromptEditor
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    {liveLlmEnabled ? (
                      <>
                        <SlidersHorizontal className="w-3.5 h-3.5" />
                        Prompts &amp; Inputs
                      </>
                    ) : (
                      <>
                        <Eye className="w-3.5 h-3.5" />
                        View LLM Inputs
                      </>
                    )}
                  </button>

                  {totalWorkspaceRankings > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        triggerFileDownload(
                          'llm_trade_rankings.json',
                          JSON.stringify(
                            { rankings: state.llmTradeRankings },
                            null,
                            2
                          ),
                          'application/json'
                        )
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md cursor-pointer whitespace-nowrap"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Export JSON
                    </button>
                  )}
                </div>
              </div>

              {showPromptEditor && (
                <div className="bg-white border border-slate-200 rounded-lg p-3.5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-800">
                      {liveLlmEnabled
                        ? 'Prompt Instructions & Exact Model Inputs'
                        : 'Exact LLM Prompt Instructions & Model Inputs (Read-Only)'}
                    </span>
                    {liveLlmEnabled && (
                      <button
                        type="button"
                        onClick={() => {
                          setNaivePrompt(DEFAULT_NAIVE_RANKING_PROMPT);
                          setContextPrompt(DEFAULT_CONTEXT_RANKING_PROMPT);
                        }}
                        className="text-[11px] font-medium text-blue-700 hover:underline cursor-pointer"
                      >
                        Reset to Defaults
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <label
                        htmlFor="naive-prompt-input"
                        className="block text-[11px] font-medium text-slate-600"
                      >
                        Arm 1 Naive Instruction (sees only player names &amp;
                        partner team)
                      </label>
                      <textarea
                        id="naive-prompt-input"
                        rows={3}
                        readOnly={!liveLlmEnabled}
                        value={naivePrompt}
                        onChange={(e) => setNaivePrompt(e.target.value)}
                        className="w-full px-2.5 py-2 text-xs bg-slate-50 border border-slate-300 rounded-md focus:outline-none focus:border-blue-700"
                      />
                      <div className="text-[11px] font-medium text-slate-600">
                        Naive Input Payload Preview (Top 5 filtered):
                      </div>
                      <pre className="p-2.5 text-[11px] font-mono text-slate-700 bg-slate-50 border border-slate-200 rounded-md overflow-x-auto max-h-44 whitespace-pre-wrap">
                        {inputPreviewPair.naiveInput || 'No candidate trades.'}
                      </pre>
                    </div>
                    <div className="space-y-1.5">
                      <label
                        htmlFor="context-prompt-input"
                        className="block text-[11px] font-medium text-slate-600"
                      >
                        Arm 3 Context Instruction (sees Model 1 gate &amp;
                        deficiencies, Model 2 positive lineup, 7 metrics &amp;
                        CBA)
                      </label>
                      <textarea
                        id="context-prompt-input"
                        rows={3}
                        readOnly={!liveLlmEnabled}
                        value={contextPrompt}
                        onChange={(e) => setContextPrompt(e.target.value)}
                        className="w-full px-2.5 py-2 text-xs bg-slate-50 border border-slate-300 rounded-md focus:outline-none focus:border-blue-700"
                      />
                      <div className="text-[11px] font-medium text-slate-600">
                        Context Input Payload Preview (Top 5 filtered):
                      </div>
                      <pre className="p-2.5 text-[11px] font-mono text-slate-700 bg-slate-50 border border-slate-200 rounded-md overflow-x-auto max-h-44 whitespace-pre-wrap">
                        {inputPreviewPair.contextInput ||
                          'No candidate trades.'}
                      </pre>
                    </div>
                  </div>
                </div>
              )}

              {rankError && (
                <div className="px-3 py-2 text-xs text-rose-800 bg-rose-50 border border-rose-200 rounded-md">
                  {rankError}
                </div>
              )}

              {rankingStats.rankedCount > 0 && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <div className="bg-white border border-slate-200 rounded-md px-3 py-2">
                    <div className="text-[11px] text-slate-500">
                      Trades LLM-Ranked
                    </div>
                    <div className="text-sm font-bold font-mono tabular-nums text-slate-900">
                      {rankingStats.rankedCount} / {teamTrades.length}
                    </div>
                  </div>
                  <div className="bg-white border border-slate-200 rounded-md px-3 py-2">
                    <div className="text-[11px] text-slate-500">
                      Avg Naive Score
                    </div>
                    <div className="text-sm font-bold font-mono tabular-nums text-slate-900">
                      {rankingStats.avgNaive !== null
                        ? `${rankingStats.avgNaive} / 100`
                        : '—'}
                    </div>
                  </div>
                  <div className="bg-white border border-slate-200 rounded-md px-3 py-2">
                    <div className="text-[11px] text-slate-500">
                      Avg Context Score
                    </div>
                    <div className="text-sm font-bold font-mono tabular-nums text-blue-700">
                      {rankingStats.avgContext !== null
                        ? `${rankingStats.avgContext} / 100`
                        : '—'}
                    </div>
                  </div>
                  <div className="bg-white border border-slate-200 rounded-md px-3 py-2">
                    <div className="text-[11px] text-slate-500">
                      Max Naive → Context Shift
                    </div>
                    <div className="text-sm font-bold font-mono tabular-nums text-slate-900">
                      {rankingStats.biggestShiftText}
                    </div>
                  </div>
                </div>
              )}

              {lastRankMeta && (
                <div className="text-[11px] text-slate-500 font-mono">
                  Last run scored {lastRankMeta.rankedCount} trades in{' '}
                  {(lastRankMeta.latencyMs / 1000).toFixed(1)}s via{' '}
                  {lastRankMeta.modelName}. Batch CLI script:{' '}
                  <code>python local_llm/run_local_transformers.py</code>.
                </div>
              )}

              {/* 3-Way Comparison: Naive LLM vs Standalone Model 1+2 vs Context-Conditioned LLM */}
              {threeWayComparison.arms.length > 0 && (
                <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
                  <div className="px-3.5 py-2.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-slate-900">
                      3-Way Comparison:{' '}
                      {threeWayComparison.hasLlmRuns
                        ? `Top ${threeWayComparison.k} Picks across ${threeWayComparison.poolSize} Evaluated Trades`
                        : 'Run LLM Ranking to Compare Naive LLM vs. Model 1+2 vs. Context LLM'}
                    </span>
                    {threeWayComparison.hasLlmRuns && (
                      <span className="font-mono text-[11px] text-slate-600">
                        Top-{threeWayComparison.k} overlap with Model 1+2:{' '}
                        Naive {threeWayComparison.naiveOverlapPct}% vs. Context{' '}
                        <strong className="text-blue-700">
                          {threeWayComparison.contextOverlapPct}%
                        </strong>
                      </span>
                    )}
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 text-[11px] text-slate-500 bg-white">
                          <th className="py-2 px-3">Ranking Arm</th>
                          <th className="py-2 px-2 text-right">CBA Pass</th>
                          <th className="py-2 px-2 text-right">M1 Gate</th>
                          <th className="py-2 px-2 text-right">Avg BPM Δ</th>
                          <th className="py-2 px-2 text-right">Avg Cap Δ</th>
                          <th className="py-2 px-3">#1 Top Pick</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 font-mono tabular-nums">
                        {threeWayComparison.arms.map((arm) => (
                          <tr
                            key={arm.label}
                            className={
                              arm.label.startsWith('Arm 3')
                                ? 'bg-blue-50/40'
                                : ''
                            }
                          >
                            <td className="py-2 px-3 font-sans font-medium text-slate-900">
                              {arm.label}
                            </td>
                            <td className="py-2 px-2 text-right font-semibold text-slate-900">
                              {arm.cbaPassPct}%
                            </td>
                            <td className="py-2 px-2 text-right text-slate-700">
                              {arm.m1PassPct !== null
                                ? `${arm.m1PassPct}%`
                                : '—'}
                            </td>
                            <td
                              className={`py-2 px-2 text-right font-semibold ${
                                arm.avgBpmDelta !== null && arm.avgBpmDelta > 0
                                  ? 'text-emerald-700'
                                  : arm.avgBpmDelta !== null &&
                                    arm.avgBpmDelta < 0
                                  ? 'text-rose-700'
                                  : 'text-slate-700'
                              }`}
                            >
                              {arm.avgBpmDelta !== null
                                ? `${arm.avgBpmDelta > 0 ? '+' : ''}${arm.avgBpmDelta}`
                                : '—'}
                            </td>
                            <td className="py-2 px-2 text-right text-slate-700">
                              {arm.avgCapDelta !== null
                                ? `${arm.avgCapDelta > 0 ? '+' : ''}$${arm.avgCapDelta.toFixed(2)}M`
                                : '—'}
                            </td>
                            <td className="py-2 px-3 font-sans text-slate-700 max-w-[240px] truncate">
                              {arm.topTradeId ? (
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleSelectScatterTrade(arm.topTradeId)
                                  }
                                  className="text-left hover:text-blue-700 hover:underline cursor-pointer truncate max-w-full"
                                  title={`${arm.topTradeTitle} (${arm.topScoreText})`}
                                >
                                  {arm.topTradeTitle}{' '}
                                  <span className="font-mono text-[11px] text-slate-500">
                                    ({arm.topScoreText})
                                  </span>
                                </button>
                              ) : (
                                <span className="text-slate-400">
                                  {arm.topTradeTitle}
                                </span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Multi-Factor Filter & Sort Toolbar */}
          {teamTrades.length > 0 && (
            <div className="px-6 py-3.5 border-b border-slate-200 bg-white space-y-2.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
                <select
                  aria-label="Filter by partner team"
                  value={partnerFilter}
                  onChange={(e) => {
                    setPartnerFilter(e.target.value);
                    setPage(1);
                  }}
                  className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-blue-700"
                >
                  <option value="">All Partner Teams ({partnerOptions.length})</option>
                  {partnerOptions.map(([teamName, cnt]) => (
                    <option key={teamName} value={teamName}>
                      {teamName} ({cnt})
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Filter by player involved"
                  value={playerFilter}
                  onChange={(e) => {
                    setPlayerFilter(e.target.value);
                    setPage(1);
                  }}
                  className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-blue-700"
                >
                  <option value="">
                    All {selectedProfile.abbreviation} Players (
                    {rosterPlayerOptions.length})
                  </option>
                  {rosterPlayerOptions.map(([playerName, cnt]) => (
                    <option key={playerName} value={playerName}>
                      {playerName} ({cnt})
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Filter by trade quality"
                  value={qualityFilter}
                  onChange={(e) => {
                    setQualityFilter(e.target.value as TradeQualityFilter);
                    setPage(1);
                  }}
                  className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-blue-700"
                >
                  <option value="all">All Quality Tiers</option>
                  {rankingStats.rankedCount > 0 && (
                    <option value="llm_ranked">
                      LLM-Evaluated Only ({rankingStats.rankedCount})
                    </option>
                  )}
                  <option value="pass">Salary Screen: PASS Only</option>
                  <option value="model1_gate">
                    Model 1 BPM Gate: ΔBPM ≥ -1.5
                  </option>
                  <option value="model2_positive">
                    Model 2 Output: Positive Lineup Δ (&gt; 0)
                  </option>
                  <option value="improves_bpm">
                    Improves Two-Way Impact (+BPM)
                  </option>
                  <option value="tight_bpm">Tight Talent Match (|ΔBPM| ≤ 0.5)</option>
                  <option value="needs_review">Needs Review Only</option>
                </select>

                <select
                  aria-label="Sort proposed trades"
                  value={sortBy}
                  onChange={(e) => {
                    setSortBy(e.target.value as TradeSortOption);
                    setPage(1);
                  }}
                  className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-blue-700"
                >
                  <option value="best_match">Sort: Best Overall Match</option>
                  <option value="net_bpm_desc">
                    Sort: Model 1/2 Net BPM Δ (In − Out)
                  </option>
                  <option value="context_desc">
                    Sort: Context LLM Score
                  </option>
                  <option value="naive_desc">Sort: Naive LLM Score</option>
                  <option value="rank_shift_desc">
                    Sort: Biggest Rank Shift
                  </option>
                  <option value="lowest_bpm_gap">Sort: Closest BPM Match</option>
                  <option value="cap_savings">Sort: Most Cap Saved</option>
                  <option value="cap_addition">Sort: Highest Incoming Cap</option>
                </select>

                <div className="flex items-center gap-1.5">
                  <input
                    type="search"
                    value={tradeQuery}
                    onChange={(e) => {
                      setTradeQuery(e.target.value);
                      setPage(1);
                    }}
                    placeholder="Search player..."
                    aria-label="Search proposed trades"
                    className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-blue-700"
                  />
                  {hasActiveTradeFilters && (
                    <button
                      type="button"
                      onClick={resetTradeFilters}
                      title="Reset filters"
                      className="p-1.5 text-slate-500 hover:text-slate-900 border border-slate-300 rounded-md cursor-pointer shrink-0"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Paginated Compact Trade Cards (5 per page) */}
          {visibleTrades.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500 space-y-2">
              <div>
                No proposed trades match the current filters for{' '}
                {selectedProfile.teamName}.
              </div>
              {hasActiveTradeFilters && (
                <button
                  type="button"
                  onClick={resetTradeFilters}
                  className="text-blue-700 font-medium hover:underline cursor-pointer"
                >
                  Clear all trade filters
                </button>
              )}
            </div>
          ) : (
            <div className="divide-y divide-slate-200">
              {visibleTrades.map((item) => {
                const {
                  trade,
                  isSelectedTeamA,
                  outgoingAssets,
                  incomingAssets,
                  partnerTeamName,
                  capDeltaForSelected,
                  bpmGap,
                  screenStatus,
                } = item;
                const out = state.nonLlmOutputs[trade.id];
                const isPinned = pinnedTradeId === trade.id;

                const screenColor =
                  screenStatus === 'PASS'
                    ? 'text-emerald-700 border-emerald-200 bg-emerald-50/70'
                    : screenStatus === 'FAIL'
                    ? 'text-rose-700 border-rose-200 bg-rose-50/70'
                    : 'text-amber-700 border-amber-200 bg-amber-50/70';

                const selectedWinDelta = isSelectedTeamA
                  ? out?.projectedWinDeltaTeamA
                  : out?.projectedWinDeltaTeamB;

                return (
                  <div
                    key={trade.id}
                    onMouseEnter={() => setHoveredTradeId(trade.id)}
                    onMouseLeave={() => setHoveredTradeId(null)}
                    className={`px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition-colors ${
                      isPinned
                        ? 'bg-blue-50/50'
                        : 'hover:bg-slate-50/70'
                    }`}
                  >
                    <div className="space-y-1.5 min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-slate-900">
                          {trade.title || trade.id}
                        </span>
                        <span
                          className={`px-1.5 py-0.5 text-[10px] font-mono font-semibold border rounded ${screenColor}`}
                        >
                          Salary Screen: {screenStatus}
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                        <div className="border border-slate-200 rounded px-2.5 py-1.5 bg-slate-50/50">
                          <div className="text-[11px] font-medium text-slate-500">
                            {selectedProfile.abbreviation} Sends
                          </div>
                          {outgoingAssets.length > 0 ? (
                            outgoingAssets.map((a) => (
                              <div key={a.id} className="mt-0.5">
                                <span className="font-semibold text-slate-900">
                                  {a.name}
                                </span>
                                <span className="text-slate-600 font-mono text-[11px]">
                                  {a.position ? ` · ${a.position}` : ''}
                                  {a.salaryMillions !== null &&
                                  a.salaryMillions !== undefined
                                    ? ` · $${a.salaryMillions.toFixed(2)}M`
                                    : ''}
                                </span>
                                {a.notes && (
                                  <div className="text-[11px] font-mono text-slate-500">
                                    {a.notes}
                                  </div>
                                )}
                              </div>
                            ))
                          ) : (
                            <div className="text-slate-400">No outgoing assets</div>
                          )}
                        </div>

                        <div className="border border-slate-200 rounded px-2.5 py-1.5 bg-slate-50/50">
                          <div className="text-[11px] font-medium text-slate-500">
                            Receives from {partnerTeamName || 'Partner'}
                          </div>
                          {incomingAssets.length > 0 ? (
                            incomingAssets.map((a) => (
                              <div key={a.id} className="mt-0.5">
                                <span className="font-semibold text-slate-900">
                                  {a.name}
                                </span>
                                <span className="text-slate-600 font-mono text-[11px]">
                                  {a.position ? ` · ${a.position}` : ''}
                                  {a.salaryMillions !== null &&
                                  a.salaryMillions !== undefined
                                    ? ` · $${a.salaryMillions.toFixed(2)}M`
                                    : ''}
                                </span>
                                {a.notes && (
                                  <div className="text-[11px] font-mono text-slate-500">
                                    {a.notes}
                                  </div>
                                )}
                              </div>
                            ))
                          ) : (
                            <div className="text-slate-400">No incoming assets</div>
                          )}
                        </div>
                      </div>

                      {(item.qualityImpact.improves.length > 0 ||
                        item.qualityImpact.worsens.length > 0) && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] pt-0.5">
                          <div className="border border-emerald-200/80 bg-emerald-50/40 rounded px-2.5 py-1.5">
                            <span className="font-semibold text-emerald-800">
                              Improves:{' '}
                            </span>
                            {item.qualityImpact.improves.length > 0 ? (
                              <span className="text-slate-700">
                                {item.qualityImpact.improves
                                  .map(
                                    (c) =>
                                      `${c.label} (${c.deltaDisplay}${
                                        c.addressesTeamDeficiency
                                          ? ' · Team Need'
                                          : ''
                                      })`
                                  )
                                  .join(' · ')}
                              </span>
                            ) : (
                              <span className="text-slate-400">
                                None across tracked metrics
                              </span>
                            )}
                          </div>

                          <div className="border border-rose-200/80 bg-rose-50/40 rounded px-2.5 py-1.5">
                            <span className="font-semibold text-rose-800">
                              Worsens:{' '}
                            </span>
                            {item.qualityImpact.worsens.length > 0 ? (
                              <span className="text-slate-700">
                                {item.qualityImpact.worsens
                                  .map((c) => `${c.label} (${c.deltaDisplay})`)
                                  .join(' · ')}
                              </span>
                            ) : (
                              <span className="text-slate-400">
                                None across tracked metrics
                              </span>
                            )}
                          </div>
                        </div>
                      )}

                      {item.llmRanking && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1 text-xs">
                          <div className="border border-slate-200 rounded px-2.5 py-1.5 bg-white">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[11px] font-semibold text-slate-700">
                                Naive LLM
                              </span>
                              <span className="font-mono tabular-nums text-[11px] font-semibold text-slate-900">
                                {item.naiveRank !== null
                                  ? `#${item.naiveRank} · `
                                  : ''}
                                {item.llmRanking.naiveScore !== null
                                  ? `${item.llmRanking.naiveScore}/100`
                                  : '—'}
                              </span>
                            </div>
                            {item.llmRanking.naiveRationale && (
                              <p className="text-[11px] text-slate-600 mt-1">
                                {item.llmRanking.naiveRationale}
                              </p>
                            )}
                          </div>

                          <div className="border border-blue-200 rounded px-2.5 py-1.5 bg-blue-50/40">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[11px] font-semibold text-blue-900">
                                Context-Conditioned LLM
                              </span>
                              <span className="font-mono tabular-nums text-[11px] font-semibold text-blue-800">
                                {item.contextRank !== null
                                  ? `#${item.contextRank} · `
                                  : ''}
                                {item.llmRanking.contextScore !== null
                                  ? `${item.llmRanking.contextScore}/100`
                                  : '—'}
                                {item.rankShift !== null && item.rankShift !== 0
                                  ? ` (${item.rankShift > 0 ? '↑' : '↓'}${Math.abs(item.rankShift)})`
                                  : ''}
                              </span>
                            </div>
                            {item.llmRanking.contextRationale && (
                              <p className="text-[11px] text-slate-700 mt-1">
                                {item.llmRanking.contextRationale}
                              </p>
                            )}
                          </div>
                        </div>
                      )}
                    </div>

                    <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2 shrink-0">
                      <div className="text-left sm:text-right font-mono tabular-nums text-xs space-y-0.5">
                        <div className="text-slate-800">
                          Cap Δ:{' '}
                          {capDeltaForSelected !== null
                            ? `${capDeltaForSelected > 0 ? '+' : ''}$${capDeltaForSelected.toFixed(2)}M`
                            : '—'}
                        </div>
                        {item.model1BpmDelta !== null && (
                          <div
                            className={
                              item.model1BpmGate
                                ? 'text-emerald-700'
                                : 'text-rose-700'
                            }
                          >
                            Model 1 BPM Δ:{' '}
                            {formatSignedNumber(item.model1BpmDelta)}{' '}
                            · {item.model1BpmGate ? 'Gate Pass' : 'Gate Fail'}
                          </div>
                        )}
                        <div className="text-slate-500">
                          |ΔBPM|:{' '}
                          {bpmGap !== null ? bpmGap.toFixed(2) : '—'}
                          {item.model2EstImpact !== null
                            ? ` · M2 Rot Δ ${formatSignedNumber(item.model2EstImpact)}`
                            : item.model1BpmDelta !== null
                            ? ' · M2: Filtered (≤ 0 lineup Δ)'
                            : ''}
                          {selectedWinDelta !== null &&
                          selectedWinDelta !== undefined
                            ? ` · Win Δ ${formatSignedNumber(selectedWinDelta)}`
                            : ''}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => onInspectTradeInLab(trade.id)}
                        className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md cursor-pointer whitespace-nowrap"
                      >
                        Open in Trade Lab
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Pagination Footer */}
          {filteredSortedTrades.length > PAGE_SIZE && (
            <div className="px-6 py-3 border-t border-slate-200 bg-slate-50/50 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600">
              <span className="font-mono tabular-nums">
                Showing {(safePage - 1) * PAGE_SIZE + 1}–
                {Math.min(safePage * PAGE_SIZE, filteredSortedTrades.length)} of{' '}
                {filteredSortedTrades.length} trades
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="inline-flex items-center gap-1 px-2.5 py-1 bg-white border border-slate-300 rounded text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  Prev
                </button>
                <span className="font-mono tabular-nums px-1">
                  Page {safePage} / {totalPages}
                </span>
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="inline-flex items-center gap-1 px-2.5 py-1 bg-white border border-slate-300 rounded text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                >
                  Next
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}
        </section>
      )}
    </div>
  );
}

function TradeLandscapeScatter({
  trades,
  hoveredTradeId,
  pinnedTradeId,
  onHoverTrade,
  onSelectTrade,
}: {
  trades: OrientedTrade[];
  hoveredTradeId: string | null;
  pinnedTradeId: string | null;
  onHoverTrade: (id: string | null) => void;
  onSelectTrade: (id: string) => void;
}) {
  const width = 680;
  const height = 185;
  const padL = 52;
  const padR = 20;
  const padT = 14;
  const padB = 30;
  const innerW = width - padL - padR;
  const innerH = height - padT - padB;

  const capValues = trades
    .map((t) => t.capDeltaForSelected)
    .filter((v): v is number => v !== null && Number.isFinite(v));
  const maxAbsCap = Math.max(
    5,
    ...capValues.map((v) => Math.ceil(Math.abs(v) + 1))
  );

  function xAt(capDelta: number | null): number {
    const v = capDelta ?? 0;
    const clamped = Math.max(-maxAbsCap, Math.min(maxAbsCap, v));
    return padL + ((clamped + maxAbsCap) / (2 * maxAbsCap)) * innerW;
  }

  function yAt(simScore: number): number {
    // Similarity 0.40 .. 1.00 mapped cleanly bottom -> top
    const minSim = 0.25;
    const maxSim = 1.0;
    const clamped = Math.max(minSim, Math.min(maxSim, simScore));
    return padT + innerH - ((clamped - minSim) / (maxSim - minSim)) * innerH;
  }

  const zeroX = xAt(0);

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="w-full h-44 bg-white border border-slate-200 rounded-lg"
      role="img"
      aria-label="Scatter chart of all matching proposed trades by cap impact and talent match"
    >
      {/* Horizontal similarity gridlines */}
      {[0.4, 0.7, 1.0].map((sim) => {
        const y = yAt(sim);
        return (
          <g key={sim}>
            <line
              x1={padL}
              y1={y}
              x2={width - padR}
              y2={y}
              stroke="#E2E8F0"
              strokeWidth="1"
            />
            <text
              x={padL - 6}
              y={y + 3}
              textAnchor="end"
              className="fill-slate-400 text-[9px] font-mono"
            >
              {Math.round(sim * 100)}%
            </text>
          </g>
        );
      })}

      {/* $0M cap delta center axis */}
      <line
        x1={zeroX}
        y1={padT}
        x2={zeroX}
        y2={padT + innerH}
        stroke="#CBD5E1"
        strokeWidth="1"
        strokeDasharray="3 3"
      />

      {/* X-axis ticks */}
      {[-maxAbsCap, 0, maxAbsCap].map((val) => (
        <text
          key={val}
          x={xAt(val)}
          y={height - 10}
          textAnchor="middle"
          className="fill-slate-500 text-[9px] font-mono"
        >
          {val > 0 ? `+$${val}M` : val < 0 ? `-$${Math.abs(val)}M` : '$0M'}
        </text>
      ))}
      <text
        x={padL + 4}
        y={padT + 10}
        className="fill-slate-400 text-[9px]"
      >
        ← Cap Savings
      </text>
      <text
        x={width - padR - 4}
        y={padT + 10}
        textAnchor="end"
        className="fill-slate-400 text-[9px]"
      >
        Cap Added →
      </text>

      {/* Trade points */}
      {trades.map((item) => {
        const cx = xAt(item.capDeltaForSelected);
        const cy = yAt(item.similarityScore);
        const isActive =
          hoveredTradeId === item.trade.id || pinnedTradeId === item.trade.id;
        const fill =
          item.screenStatus === 'PASS'
            ? '#059669'
            : item.screenStatus === 'FAIL'
            ? '#E11D48'
            : '#D97706';

        return (
          <circle
            key={item.trade.id}
            cx={cx}
            cy={cy}
            r={isActive ? 6 : 3.7}
            fill={fill}
            fillOpacity={isActive ? 1 : 0.72}
            stroke={isActive ? '#0F172A' : '#FFFFFF'}
            strokeWidth={isActive ? 1.8 : 0.8}
            className="cursor-pointer transition-all duration-100"
            onMouseEnter={() => onHoverTrade(item.trade.id)}
            onMouseLeave={() => onHoverTrade(null)}
            onClick={() => onSelectTrade(item.trade.id)}
          />
        );
      })}
    </svg>
  );
}

function TrendSvgChart({
  points,
}: {
  points: TeamMetricsProfile['trendSeries'];
}) {
  const width = 640;
  const height = 190;
  const padL = 36;
  const padR = 16;
  const padT = 16;
  const padB = 28;
  const innerW = width - padL - padR;
  const innerH = height - padT - padB;

  const vals = points
    .flatMap((p) => [p.offensiveRating, p.defensiveRating])
    .filter((v): v is number => v !== null && Number.isFinite(v));
  const minVal = vals.length > 0 ? Math.floor(Math.min(...vals) - 4) : 95;
  const maxVal = vals.length > 0 ? Math.ceil(Math.max(...vals) + 4) : 130;
  const span = Math.max(maxVal - minVal, 1);

  function xAt(idx: number) {
    if (points.length <= 1) return padL + innerW / 2;
    return padL + (idx / (points.length - 1)) * innerW;
  }

  function yAt(val: number) {
    return padT + innerH - ((val - minVal) / span) * innerH;
  }

  const ortgCoords = points
    .map((p, idx) =>
      p.offensiveRating !== null
        ? `${xAt(idx)},${yAt(p.offensiveRating)}`
        : null
    )
    .filter(Boolean)
    .join(' ');

  const drtgCoords = points
    .map((p, idx) =>
      p.defensiveRating !== null
        ? `${xAt(idx)},${yAt(p.defensiveRating)}`
        : null
    )
    .filter(Boolean)
    .join(' ');

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="w-full h-48 overflow-visible"
      role="img"
      aria-label="Team offensive and defensive rating trend chart"
    >
      {[0, 0.5, 1].map((frac) => {
        const y = padT + innerH * frac;
        const labelVal = Math.round(maxVal - span * frac);
        return (
          <g key={frac}>
            <line
              x1={padL}
              y1={y}
              x2={width - padR}
              y2={y}
              stroke="#E2E8F0"
              strokeWidth="1"
            />
            <text
              x={padL - 6}
              y={y + 3}
              textAnchor="end"
              className="fill-slate-400 text-[10px] font-mono"
            >
              {labelVal}
            </text>
          </g>
        );
      })}

      {ortgCoords && (
        <polyline
          fill="none"
          stroke="#1D4ED8"
          strokeWidth="2"
          points={ortgCoords}
        />
      )}
      {drtgCoords && (
        <polyline
          fill="none"
          stroke="#D97706"
          strokeWidth="2"
          strokeDasharray="4 2"
          points={drtgCoords}
        />
      )}

      {points.map((p, idx) => (
        <g key={`${p.label}-${idx}`}>
          {p.offensiveRating !== null && (
            <circle
              cx={xAt(idx)}
              cy={yAt(p.offensiveRating)}
              r="3"
              fill="#1D4ED8"
            />
          )}
          {p.defensiveRating !== null && (
            <circle
              cx={xAt(idx)}
              cy={yAt(p.defensiveRating)}
              r="3"
              fill="#D97706"
            />
          )}
          <text
            x={xAt(idx)}
            y={height - 6}
            textAnchor="middle"
            className="fill-slate-500 text-[9px] font-mono"
          >
            {p.label.slice(-5)}
          </text>
        </g>
      ))}
    </svg>
  );
}
