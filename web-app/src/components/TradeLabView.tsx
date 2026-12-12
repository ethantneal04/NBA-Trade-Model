import { Plus, Search, Trash2, Upload } from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  createEmptyNonLlmOutput,
  EXPECTED_TABLE_SCHEMAS,
} from '../placeholders/dataPlaceholders';
import type {
  CourtLabWorkspaceState,
  DatasetTableKey,
  NonLlmModelOutput,
  TradeAssetItem,
  TradeProposal,
} from '../types/courtlab';
import {
  downloadEmptyCsvTemplate,
  downloadNonLlmOutputTemplate,
} from '../utils/csvJsonEngine';
import { analyzeTradeQualityImpact } from '../utils/tradeQualityComponents';

interface TradeLabViewProps {
  state: CourtLabWorkspaceState;
  onSelectTrade: (tradeId: string) => void;
  onUpsertTrade: (trade: TradeProposal) => void;
  onUpdateNonLlmOutput: (output: NonLlmModelOutput) => void;
  onOpenImport: () => void;
}

function formatMetric(value: number | null, suffix = ''): string {
  if (value === null || !Number.isFinite(value)) return '—';
  const sign = value > 0 && suffix === 'Δ' ? '+' : '';
  return `${sign}${value}${suffix === 'Δ' ? '' : suffix}`;
}

export function TradeLabView({
  state,
  onSelectTrade,
  onUpsertTrade,
  onUpdateNonLlmOutput,
  onOpenImport,
}: TradeLabViewProps) {
  const activeTrade =
    state.trades.find((t) => t.id === state.activeTradeId) ?? state.trades[0];
  const activeOutput =
    state.nonLlmOutputs[activeTrade.id] ?? createEmptyNonLlmOutput(activeTrade.id);

  const [activeDatasetTab, setActiveDatasetTab] =
    useState<DatasetTableKey>('player_games');
  const [tableSearch, setTableSearch] = useState('');
  const [showOutputEditor, setShowOutputEditor] = useState(false);
  const [showAssetEditor, setShowAssetEditor] = useState(false);
  const [activeFigureKey, setActiveFigureKey] = useState('model_1_methodology');

  const [newAssetSide, setNewAssetSide] = useState<'A' | 'B'>('A');
  const [newAssetName, setNewAssetName] = useState('');
  const [newAssetType, setNewAssetType] =
    useState<TradeAssetItem['assetType']>('player');
  const [newAssetPos, setNewAssetPos] = useState('');
  const [newAssetSalary, setNewAssetSalary] = useState('');

  const uploadedPlayerNames = useMemo(() => {
    const names = new Set<string>();
    const sources = [
      state.datasets.player_team_seasons.rows,
      state.datasets.player_games.rows,
    ];
    for (const rows of sources) {
      for (const row of rows) {
        const candidate =
          row.player_name ?? row.player ?? row.athlete_display_name;
        if (typeof candidate === 'string' && candidate.trim() !== '') {
          names.add(candidate.trim());
        }
        if (names.size >= 150) break;
      }
    }
    return Array.from(names).sort();
  }, [state.datasets.player_games.rows, state.datasets.player_team_seasons.rows]);

  function handleAddTradeSlot() {
    const nextNum = state.trades.length + 1;
    const id = `trade-slot-${Date.now()}`;
    const newTrade: TradeProposal = {
      id,
      title: `Trade Slot 0${nextNum} (Awaiting Inputs)`,
      season: '',
      teamAName: '',
      teamBName: '',
      teamAOutgoing: [],
      teamBOutgoing: [],
      tradeContext: '',
    };
    onUpsertTrade(newTrade);
    onSelectTrade(id);
  }

  function handleAddAsset(e: React.FormEvent) {
    e.preventDefault();
    if (!newAssetName.trim()) return;
    const item: TradeAssetItem = {
      id: `asset-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: newAssetName.trim(),
      assetType: newAssetType,
      position: newAssetPos.trim() || undefined,
      salaryMillions:
        newAssetSalary.trim() !== '' && Number.isFinite(Number(newAssetSalary))
          ? Number(newAssetSalary)
          : null,
    };
    const updated: TradeProposal = {
      ...activeTrade,
      teamAOutgoing:
        newAssetSide === 'A'
          ? [...activeTrade.teamAOutgoing, item]
          : activeTrade.teamAOutgoing,
      teamBOutgoing:
        newAssetSide === 'B'
          ? [...activeTrade.teamBOutgoing, item]
          : activeTrade.teamBOutgoing,
    };
    onUpsertTrade(updated);
    setNewAssetName('');
    setNewAssetPos('');
    setNewAssetSalary('');
  }

  function handleRemoveAsset(side: 'A' | 'B', assetId: string) {
    onUpsertTrade({
      ...activeTrade,
      teamAOutgoing:
        side === 'A'
          ? activeTrade.teamAOutgoing.filter((a) => a.id !== assetId)
          : activeTrade.teamAOutgoing,
      teamBOutgoing:
        side === 'B'
          ? activeTrade.teamBOutgoing.filter((a) => a.id !== assetId)
          : activeTrade.teamBOutgoing,
    });
  }

  const currentDataset = state.datasets[activeDatasetTab];
  const currentSchema = EXPECTED_TABLE_SCHEMAS[activeDatasetTab];

  const filteredDatasetRows = useMemo(() => {
    if (!tableSearch.trim()) return currentDataset.rows.slice(0, 50);
    const q = tableSearch.toLowerCase();
    return currentDataset.rows
      .filter((row) =>
        Object.values(row).some((val) =>
          val !== null && String(val).toLowerCase().includes(q)
        )
      )
      .slice(0, 50);
  }, [currentDataset.rows, tableSearch]);

  const isOutputPopulated =
    activeOutput.status === 'populated' ||
    activeOutput.projectedWinDeltaTeamA !== null ||
    activeOutput.top1ConfidencePct !== null;

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Trade Lab &amp; Non-LLM Model Workbench
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Inspect candidate trade structures, Model 1 &amp; Model 2 quantitative
            scores, per-component impacts, and upstream validation charts.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Select active trade slot"
            value={activeTrade.id}
            onChange={(e) => onSelectTrade(e.target.value)}
            className="px-3 py-2 text-xs font-medium bg-white border border-slate-300 rounded-md focus:outline-none focus:border-blue-700"
          >
            {state.trades.map((t) => (
              <option key={t.id} value={t.id}>
                {t.title || t.id}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => handleAddTradeSlot()}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 rounded-md cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            New Trade Slot
          </button>
        </div>
      </div>

      {/* Trade Constructor + Non-LLM Output Workbench */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Trade Proposal Constructor */}
        <section className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <div className="flex items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-semibold text-slate-900">
                Selected Trade Scenario
              </h2>
              {activeTrade.salaryScreen && (
                <span
                  className={`px-1.5 py-0.5 text-[10px] font-mono font-semibold border rounded ${
                    activeTrade.salaryScreen === 'PASS'
                      ? 'text-emerald-700 border-emerald-200 bg-emerald-50/70'
                      : activeTrade.salaryScreen === 'FAIL'
                      ? 'text-rose-700 border-rose-200 bg-rose-50/70'
                      : 'text-amber-700 border-amber-200 bg-amber-50/70'
                  }`}
                >
                  Salary Screen: {activeTrade.salaryScreen}
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={() => setShowAssetEditor((prev) => !prev)}
              className="px-2.5 py-1 text-xs font-medium text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded cursor-pointer whitespace-nowrap"
            >
              {showAssetEditor ? 'Done Editing' : 'Edit Assets'}
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Trade Label
              </label>
              <input
                type="text"
                value={activeTrade.title}
                onChange={(e) =>
                  onUpsertTrade({ ...activeTrade, title: e.target.value })
                }
                placeholder="e.g., Deadline Deal Case 01"
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:border-blue-700"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Season
              </label>
              <input
                type="text"
                value={activeTrade.season}
                onChange={(e) =>
                  onUpsertTrade({ ...activeTrade, season: e.target.value })
                }
                placeholder="e.g., 2025-26"
                className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-md focus:outline-none focus:border-blue-700"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="border border-slate-200 rounded-lg p-4 space-y-3 bg-slate-50/50">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Team A Name
                </label>
                <input
                  type="text"
                  value={activeTrade.teamAName}
                  onChange={(e) =>
                    onUpsertTrade({ ...activeTrade, teamAName: e.target.value })
                  }
                  placeholder="Awaiting Team A"
                  className="w-full px-2.5 py-1.5 text-sm bg-white border border-slate-300 rounded focus:outline-none focus:border-blue-700"
                />
              </div>
              <div className="text-xs font-medium text-slate-500">
                Outgoing from Team A
              </div>
              {activeTrade.teamAOutgoing.length === 0 ? (
                <div className="py-4 text-center text-xs text-slate-400 border border-dashed border-slate-300 rounded bg-white">
                  No outgoing assets added yet
                </div>
              ) : (
                <ul className="space-y-1.5">
                  {activeTrade.teamAOutgoing.map((asset) => (
                    <li
                      key={asset.id}
                      className="flex items-center justify-between gap-2 px-2.5 py-1.5 bg-white border border-slate-200 rounded text-xs"
                    >
                      <span className="truncate font-medium text-slate-800">
                        {asset.name}
                        {asset.position ? ` · ${asset.position}` : ''}
                        {asset.salaryMillions !== null &&
                        asset.salaryMillions !== undefined
                          ? ` · $${asset.salaryMillions}M`
                          : ''}
                      </span>
                      <button
                        type="button"
                        aria-label={`Remove ${asset.name}`}
                        onClick={() => handleRemoveAsset('A', asset.id)}
                        className="text-slate-400 hover:text-red-600 cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="border border-slate-200 rounded-lg p-4 space-y-3 bg-slate-50/50">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Team B Name
                </label>
                <input
                  type="text"
                  value={activeTrade.teamBName}
                  onChange={(e) =>
                    onUpsertTrade({ ...activeTrade, teamBName: e.target.value })
                  }
                  placeholder="Awaiting Team B"
                  className="w-full px-2.5 py-1.5 text-sm bg-white border border-slate-300 rounded focus:outline-none focus:border-blue-700"
                />
              </div>
              <div className="text-xs font-medium text-slate-500">
                Outgoing from Team B
              </div>
              {activeTrade.teamBOutgoing.length === 0 ? (
                <div className="py-4 text-center text-xs text-slate-400 border border-dashed border-slate-300 rounded bg-white">
                  No outgoing assets added yet
                </div>
              ) : (
                <ul className="space-y-1.5">
                  {activeTrade.teamBOutgoing.map((asset) => (
                    <li
                      key={asset.id}
                      className="flex items-center justify-between gap-2 px-2.5 py-1.5 bg-white border border-slate-200 rounded text-xs"
                    >
                      <span className="truncate font-medium text-slate-800">
                        {asset.name}
                        {asset.position ? ` · ${asset.position}` : ''}
                        {asset.salaryMillions !== null &&
                        asset.salaryMillions !== undefined
                          ? ` · $${asset.salaryMillions}M`
                          : ''}
                      </span>
                      <button
                        type="button"
                        aria-label={`Remove ${asset.name}`}
                        onClick={() => handleRemoveAsset('B', asset.id)}
                        className="text-slate-400 hover:text-red-600 cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          {/* Add Asset Form (collapsible so synced trades stay clean) */}
          {(showAssetEditor ||
            (activeTrade.teamAOutgoing.length === 0 &&
              activeTrade.teamBOutgoing.length === 0)) && (
            <form
              onSubmit={handleAddAsset}
              className="border-t border-slate-200 pt-4 space-y-3"
            >
              <div className="text-xs font-semibold text-slate-800">
                Add Trade Asset
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-6 gap-2">
                <select
                  aria-label="Asset side"
                  value={newAssetSide}
                  onChange={(e) => setNewAssetSide(e.target.value as 'A' | 'B')}
                  className="px-2.5 py-2 text-xs bg-white border border-slate-300 rounded focus:outline-none focus:border-blue-700"
                >
                  <option value="A">Team A Out</option>
                  <option value="B">Team B Out</option>
                </select>
                <select
                  aria-label="Asset type"
                  value={newAssetType}
                  onChange={(e) =>
                    setNewAssetType(e.target.value as TradeAssetItem['assetType'])
                  }
                  className="px-2.5 py-2 text-xs bg-white border border-slate-300 rounded focus:outline-none focus:border-blue-700"
                >
                  <option value="player">Player</option>
                  <option value="pick">Draft Pick</option>
                  <option value="cash_exception">Exception</option>
                </select>
                <input
                  type="text"
                  list="uploaded-players-datalist"
                  value={newAssetName}
                  onChange={(e) => setNewAssetName(e.target.value)}
                  placeholder="Player or pick name"
                  className="col-span-2 px-2.5 py-2 text-xs bg-white border border-slate-300 rounded focus:outline-none focus:border-blue-700"
                />
                <datalist id="uploaded-players-datalist">
                  {uploadedPlayerNames.map((name) => (
                    <option key={name} value={name} />
                  ))}
                </datalist>
                <input
                  type="text"
                  value={newAssetSalary}
                  onChange={(e) => setNewAssetSalary(e.target.value)}
                  placeholder="Cap $M"
                  className="px-2.5 py-2 text-xs font-mono bg-white border border-slate-300 rounded focus:outline-none focus:border-blue-700"
                />
                <button
                  type="submit"
                  className="px-3 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded cursor-pointer whitespace-nowrap"
                >
                  Add
                </button>
              </div>
            </form>
          )}
        </section>

        {/* Right: Non-LLM Quantitative Output Matrix */}
        <section className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Model 1 &amp; Model 2 Quantitative Outputs
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {isOutputPopulated
                  ? activeOutput.modelName || 'Model 1 + Model 2 Recommender'
                  : 'Evaluating selected trade structure'}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => downloadNonLlmOutputTemplate(activeTrade.id)}
                className="px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded cursor-pointer"
              >
                Export JSON
              </button>
              <button
                type="button"
                onClick={() => setShowOutputEditor((prev) => !prev)}
                className="px-2.5 py-1.5 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded cursor-pointer"
              >
                {showOutputEditor ? 'Close Editor' : 'Override'}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <div className="p-3.5 border border-slate-200 rounded-lg">
              <div className="text-xs text-slate-500">
                {activeOutput.projectedWinDeltaTeamA !== null
                  ? 'Team A Win Delta'
                  : 'Team A BPM Δ (M1)'}
              </div>
              <div
                className={`text-lg font-semibold font-mono tabular-nums mt-1 ${
                  activeOutput.projectedWinDeltaTeamA === null &&
                  activeTrade.model1BpmGateTeamA === true
                    ? 'text-emerald-700'
                    : activeOutput.projectedWinDeltaTeamA === null &&
                      activeTrade.model1BpmGateTeamA === false
                    ? 'text-rose-700'
                    : 'text-slate-900'
                }`}
              >
                {activeOutput.projectedWinDeltaTeamA !== null
                  ? formatMetric(activeOutput.projectedWinDeltaTeamA, 'Δ')
                  : activeTrade.model1BpmDeltaTeamA !== null &&
                    activeTrade.model1BpmDeltaTeamA !== undefined
                  ? `${activeTrade.model1BpmDeltaTeamA > 0 ? '+' : ''}${activeTrade.model1BpmDeltaTeamA}`
                  : formatMetric(activeOutput.stintEfficiencyShift, 'Δ')}
              </div>
            </div>
            <div className="p-3.5 border border-slate-200 rounded-lg">
              <div className="text-xs text-slate-500">
                {activeOutput.projectedWinDeltaTeamB !== null
                  ? 'Team B Win Delta'
                  : 'Team B BPM Δ (M1)'}
              </div>
              <div
                className={`text-lg font-semibold font-mono tabular-nums mt-1 ${
                  activeOutput.projectedWinDeltaTeamB === null &&
                  activeTrade.model1BpmGateTeamB === true
                    ? 'text-emerald-700'
                    : activeOutput.projectedWinDeltaTeamB === null &&
                      activeTrade.model1BpmGateTeamB === false
                    ? 'text-rose-700'
                    : 'text-slate-900'
                }`}
              >
                {activeOutput.projectedWinDeltaTeamB !== null
                  ? formatMetric(activeOutput.projectedWinDeltaTeamB, 'Δ')
                  : activeTrade.model1BpmDeltaTeamB !== null &&
                    activeTrade.model1BpmDeltaTeamB !== undefined
                  ? `${activeTrade.model1BpmDeltaTeamB > 0 ? '+' : ''}${activeTrade.model1BpmDeltaTeamB}`
                  : '—'}
              </div>
            </div>
            <div className="p-3.5 border border-slate-200 rounded-lg">
              <div className="text-xs text-slate-500">Cap Delta ($M)</div>
              <div className="text-lg font-semibold font-mono tabular-nums text-slate-900 mt-1">
                {activeOutput.salaryCapDeltaMillions !== null
                  ? `${activeOutput.salaryCapDeltaMillions > 0 ? '+' : ''}$${activeOutput.salaryCapDeltaMillions.toFixed(2)}M`
                  : '—'}
              </div>
            </div>
            <div className="p-3.5 border border-slate-200 rounded-lg">
              <div className="text-xs text-slate-500">Team A Model 2 Rot. Δ</div>
              <div
                className={`text-lg font-semibold font-mono tabular-nums mt-1 ${
                  (activeTrade.model2EstimatedImpactTeamA ??
                    activeOutput.netRatingDeltaTeamA ??
                    0) > 0
                    ? 'text-emerald-700'
                    : 'text-slate-500'
                }`}
              >
                {activeTrade.model2EstimatedImpactTeamA !== null &&
                activeTrade.model2EstimatedImpactTeamA !== undefined &&
                activeTrade.model2EstimatedImpactTeamA > 0
                  ? `+${activeTrade.model2EstimatedImpactTeamA}`
                  : activeOutput.netRatingDeltaTeamA !== null
                  ? formatMetric(activeOutput.netRatingDeltaTeamA, 'Δ')
                  : 'Filtered'}
              </div>
            </div>
            <div className="p-3.5 border border-slate-200 rounded-lg">
              <div className="text-xs text-slate-500">Team B Model 2 Rot. Δ</div>
              <div
                className={`text-lg font-semibold font-mono tabular-nums mt-1 ${
                  (activeTrade.model2EstimatedImpactTeamB ??
                    activeOutput.netRatingDeltaTeamB ??
                    0) > 0
                    ? 'text-emerald-700'
                    : 'text-slate-500'
                }`}
              >
                {activeTrade.model2EstimatedImpactTeamB !== null &&
                activeTrade.model2EstimatedImpactTeamB !== undefined &&
                activeTrade.model2EstimatedImpactTeamB > 0
                  ? `+${activeTrade.model2EstimatedImpactTeamB}`
                  : activeOutput.netRatingDeltaTeamB !== null
                  ? formatMetric(activeOutput.netRatingDeltaTeamB, 'Δ')
                  : 'Filtered'}
              </div>
            </div>
            <div className="p-3.5 border border-slate-200 rounded-lg">
              <div className="text-xs text-slate-500">|ΔBPM| Gap</div>
              <div className="text-lg font-semibold font-mono tabular-nums text-slate-900 mt-1">
                {activeTrade.bpmGap !== null && activeTrade.bpmGap !== undefined
                  ? activeTrade.bpmGap.toFixed(2)
                  : formatMetric(activeOutput.stintEfficiencyShift, 'Δ')}
              </div>
            </div>
          </div>

          {/* Demo Rubric Outputs: Top-1 + Remaining Classes + Latency/Throughput */}
          <div className="border border-slate-200 rounded-lg divide-y divide-slate-200">
            <div className="px-4 py-3 bg-slate-50 flex items-center justify-between text-xs font-medium text-slate-700">
              <span>Classification Confidence &amp; Runtime Telemetry</span>
              <span className="font-mono text-slate-500">
                Latency:{' '}
                {activeOutput.latencyMs !== null
                  ? `${activeOutput.latencyMs} ms`
                  : '—'}{' '}
                · Throughput:{' '}
                {activeOutput.throughputPerSec !== null
                  ? `${activeOutput.throughputPerSec}/s`
                  : '—'}
              </span>
            </div>

            <div className="p-4 space-y-2.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-medium text-slate-900">
                  Top-1 Predicted Class:{' '}
                  <span className="font-mono text-blue-700">
                    {activeOutput.top1PredictedClass || 'Awaiting prediction'}
                  </span>
                </span>
                <span className="font-mono tabular-nums font-semibold text-slate-900">
                  {activeOutput.top1ConfidencePct !== null
                    ? `${activeOutput.top1ConfidencePct}%`
                    : '—'}
                </span>
              </div>
              <div className="space-y-1.5 pt-1">
                <div className="text-slate-500">Remaining Class Confidences</div>
                {activeOutput.remainingClasses.map((cls, idx) => (
                  <div
                    key={`${cls.label}-${idx}`}
                    className="flex items-center justify-between text-slate-700"
                  >
                    <span>{cls.label}</span>
                    <span className="font-mono tabular-nums">
                      {cls.confidencePct !== null ? `${cls.confidencePct}%` : '—'}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {showOutputEditor && (
            <div className="border border-blue-200 bg-blue-50/40 rounded-lg p-4 space-y-3 text-xs">
              <div className="font-semibold text-slate-900">
                Manual / Demo Entry for Non-LLM Output Slot
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                <input
                  type="text"
                  placeholder="Model name"
                  value={activeOutput.modelName}
                  onChange={(e) =>
                    onUpdateNonLlmOutput({
                      ...activeOutput,
                      modelName: e.target.value,
                      status: 'populated',
                    })
                  }
                  className="px-2.5 py-1.5 bg-white border border-slate-300 rounded"
                />
                <input
                  type="number"
                  step="0.1"
                  placeholder="Team A Win Δ"
                  value={activeOutput.projectedWinDeltaTeamA ?? ''}
                  onChange={(e) =>
                    onUpdateNonLlmOutput({
                      ...activeOutput,
                      projectedWinDeltaTeamA:
                        e.target.value === '' ? null : Number(e.target.value),
                      status: 'populated',
                    })
                  }
                  className="px-2.5 py-1.5 bg-white border border-slate-300 rounded font-mono"
                />
                <input
                  type="number"
                  step="0.1"
                  placeholder="Team B Win Δ"
                  value={activeOutput.projectedWinDeltaTeamB ?? ''}
                  onChange={(e) =>
                    onUpdateNonLlmOutput({
                      ...activeOutput,
                      projectedWinDeltaTeamB:
                        e.target.value === '' ? null : Number(e.target.value),
                      status: 'populated',
                    })
                  }
                  className="px-2.5 py-1.5 bg-white border border-slate-300 rounded font-mono"
                />
                <input
                  type="text"
                  placeholder="Top-1 Class"
                  value={activeOutput.top1PredictedClass}
                  onChange={(e) =>
                    onUpdateNonLlmOutput({
                      ...activeOutput,
                      top1PredictedClass: e.target.value,
                      status: 'populated',
                    })
                  }
                  className="px-2.5 py-1.5 bg-white border border-slate-300 rounded"
                />
                <input
                  type="number"
                  step="0.1"
                  placeholder="Top-1 Conf %"
                  value={activeOutput.top1ConfidencePct ?? ''}
                  onChange={(e) =>
                    onUpdateNonLlmOutput({
                      ...activeOutput,
                      top1ConfidencePct:
                        e.target.value === '' ? null : Number(e.target.value),
                      status: 'populated',
                    })
                  }
                  className="px-2.5 py-1.5 bg-white border border-slate-300 rounded font-mono"
                />
                <input
                  type="number"
                  step="0.1"
                  placeholder="Latency (ms)"
                  value={activeOutput.latencyMs ?? ''}
                  onChange={(e) =>
                    onUpdateNonLlmOutput({
                      ...activeOutput,
                      latencyMs:
                        e.target.value === '' ? null : Number(e.target.value),
                      status: 'populated',
                    })
                  }
                  className="px-2.5 py-1.5 bg-white border border-slate-300 rounded font-mono"
                />
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Model 1 & Model 2 Recommender System Integration */}
      {state.recommenderModels && (
        <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-6">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-4">
            <div className="space-y-1">
              <div className="text-[11px] font-mono text-slate-500">
                Upstream `nba_trade_recommender` · Snapshot through{' '}
                {state.recommenderModels.snapshotEndDate}
              </div>
              <h2 className="text-lg font-bold text-slate-900">
                Model 1 &amp; Model 2 Trade Recommender Architecture &amp;
                Validation
              </h2>
              <p className="text-xs text-slate-600 max-w-3xl">
                {state.recommenderModels.dataAvailabilityNote}
              </p>
            </div>
            <div className="text-right font-mono tabular-nums text-xs text-slate-600 space-y-0.5 shrink-0">
              <div>
                Synced Trades:{' '}
                <strong className="text-slate-900">
                  {state.recommenderModels.syncedTradeCoverage.totalTrades.toLocaleString()}
                </strong>
              </div>
              <div>
                Model 1 BPM Gate Pass (≥1 side):{' '}
                <strong className="text-emerald-700">
                  {state.recommenderModels.syncedTradeCoverage.eitherSidePassesModel1BpmGate.toLocaleString()}
                </strong>
              </div>
            </div>
          </div>

          {/* Active Trade Evaluation under Model 1 & Model 2 */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="border border-slate-200 rounded-lg p-4 space-y-3 bg-slate-50/40">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-900">
                  Model 1: Frozen Basketball Candidate Screen
                </span>
                <span className="text-[11px] font-mono text-slate-500">
                  ΔBPM ≥ {state.recommenderModels.model1.bpmDeltaThreshold} ·
                  Alignment ≥ {state.recommenderModels.model1.needsAlignmentMin}
                </span>
              </div>
              <p className="text-xs text-slate-600">
                {state.recommenderModels.model1.role} Flags team deficiencies
                below the 50th favorable percentile across 7 metrics (20-game
                pre-window), without checking salaries/CBA rules.
              </p>

              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <div className="bg-white border border-slate-200 rounded p-3 space-y-1">
                  <div className="font-semibold text-slate-800 truncate">
                    {activeTrade.teamAName || 'Team A'}
                  </div>
                  <div className="font-mono tabular-nums">
                    BPM Δ:{' '}
                    <span
                      className={
                        activeTrade.model1BpmGateTeamA === true
                          ? 'text-emerald-700 font-semibold'
                          : activeTrade.model1BpmGateTeamA === false
                          ? 'text-rose-700 font-semibold'
                          : 'text-slate-600'
                      }
                    >
                      {activeTrade.model1BpmDeltaTeamA !== null &&
                      activeTrade.model1BpmDeltaTeamA !== undefined
                        ? `${
                            activeTrade.model1BpmDeltaTeamA > 0 ? '+' : ''
                          }${activeTrade.model1BpmDeltaTeamA}`
                        : '—'}
                    </span>
                    {activeTrade.model1BpmGateTeamA !== null &&
                      activeTrade.model1BpmGateTeamA !== undefined && (
                        <span className="text-slate-500">
                          {' '}
                          · {activeTrade.model1BpmGateTeamA ? 'PASS' : 'FAIL'}
                        </span>
                      )}
                  </div>
                  {(() => {
                    const needs = Object.values(
                      state.recommenderModels.teamNeedsByAbbr
                    ).find((n) => n.teamName === activeTrade.teamAName);
                    return (
                      <div className="text-[11px] text-slate-500">
                        {needs
                          ? `${needs.deficiencyCount}/7 team deficiencies: ${
                              needs.deficiencies.slice(0, 3).join(', ') ||
                              'None'
                            }${needs.deficiencies.length > 3 ? '…' : ''}`
                          : 'Select synced team trade for 7-metric deficiencies'}
                      </div>
                    );
                  })()}
                </div>

                <div className="bg-white border border-slate-200 rounded p-3 space-y-1">
                  <div className="font-semibold text-slate-800 truncate">
                    {activeTrade.teamBName || 'Team B'}
                  </div>
                  <div className="font-mono tabular-nums">
                    BPM Δ:{' '}
                    <span
                      className={
                        activeTrade.model1BpmGateTeamB === true
                          ? 'text-emerald-700 font-semibold'
                          : activeTrade.model1BpmGateTeamB === false
                          ? 'text-rose-700 font-semibold'
                          : 'text-slate-600'
                      }
                    >
                      {activeTrade.model1BpmDeltaTeamB !== null &&
                      activeTrade.model1BpmDeltaTeamB !== undefined
                        ? `${
                            activeTrade.model1BpmDeltaTeamB > 0 ? '+' : ''
                          }${activeTrade.model1BpmDeltaTeamB}`
                        : '—'}
                    </span>
                    {activeTrade.model1BpmGateTeamB !== null &&
                      activeTrade.model1BpmGateTeamB !== undefined && (
                        <span className="text-slate-500">
                          {' '}
                          · {activeTrade.model1BpmGateTeamB ? 'PASS' : 'FAIL'}
                        </span>
                      )}
                  </div>
                  {(() => {
                    const needs = Object.values(
                      state.recommenderModels.teamNeedsByAbbr
                    ).find((n) => n.teamName === activeTrade.teamBName);
                    return (
                      <div className="text-[11px] text-slate-500">
                        {needs
                          ? `${needs.deficiencyCount}/7 team deficiencies: ${
                              needs.deficiencies.slice(0, 3).join(', ') ||
                              'None'
                            }${needs.deficiencies.length > 3 ? '…' : ''}`
                          : 'Select synced team trade for 7-metric deficiencies'}
                      </div>
                    );
                  })()}
                </div>
              </div>
            </div>

            <div className="border border-slate-200 rounded-lg p-4 space-y-3 bg-slate-50/40">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-900">
                  Model 2: 240-Min Prior-BPM Rotation Quality Ranker
                </span>
                <span className="text-[11px] font-mono text-slate-500">
                  Coverage ≥ {state.recommenderModels.model2.minBpmCoveragePct}%
                </span>
              </div>
              <p className="text-xs text-slate-600">
                {state.recommenderModels.model2.role} Reconstructs a 240-minute
                rotation from the prior 20 games and redistributes minutes across
                role-compatible teammates (IQR-scaled Euclidean distance on{' '}
                <code className="font-mono">fg3a36, ast36, oreb36, dreb36</code>
                ).
              </p>

              <div className="bg-white border border-slate-200 rounded p-3 space-y-1.5 text-xs">
                <div className="text-[11px] font-mono text-slate-500">
                  Formula: {state.recommenderModels.model2.qualityFormula}
                </div>
                <div className="grid grid-cols-2 gap-2 pt-1 font-mono tabular-nums">
                  <div>
                    Team A Rot. Share:{' '}
                    <strong
                      className={
                        activeTrade.model2EstimatedImpactTeamA !== null &&
                        activeTrade.model2EstimatedImpactTeamA !== undefined &&
                        activeTrade.model2EstimatedImpactTeamA > 0
                          ? 'text-emerald-700'
                          : 'text-slate-500'
                      }
                    >
                      {activeTrade.model2EstimatedImpactTeamA !== null &&
                      activeTrade.model2EstimatedImpactTeamA !== undefined &&
                      activeTrade.model2EstimatedImpactTeamA > 0
                        ? `+${activeTrade.model2EstimatedImpactTeamA}`
                        : 'Filtered out (≤ 0 lineup Δ)'}
                    </strong>
                  </div>
                  <div>
                    Team B Rot. Share:{' '}
                    <strong
                      className={
                        activeTrade.model2EstimatedImpactTeamB !== null &&
                        activeTrade.model2EstimatedImpactTeamB !== undefined &&
                        activeTrade.model2EstimatedImpactTeamB > 0
                          ? 'text-emerald-700'
                          : 'text-slate-500'
                      }
                    >
                      {activeTrade.model2EstimatedImpactTeamB !== null &&
                      activeTrade.model2EstimatedImpactTeamB !== undefined &&
                      activeTrade.model2EstimatedImpactTeamB > 0
                        ? `+${activeTrade.model2EstimatedImpactTeamB}`
                        : 'Filtered out (≤ 0 lineup Δ)'}
                    </strong>
                  </div>
                </div>
                <div className="text-[11px] text-slate-500">
                  Model 2 returns only team sides yielding a positive projected
                  240-min lineup change (&gt; 0); non-positive swaps are
                  filtered out.
                </div>
              </div>
            </div>
          </div>

          {/* Per-Component Quality Breakdown: Improves vs. Worsens */}
          {(() => {
            const teamANeeds = Object.values(
              state.recommenderModels.teamNeedsByAbbr
            ).find((n) => n.teamName === activeTrade.teamAName);
            const teamBNeeds = Object.values(
              state.recommenderModels.teamNeedsByAbbr
            ).find((n) => n.teamName === activeTrade.teamBName);

            const teamADefKeys = new Set(
              teamANeeds
                ? Object.entries(teamANeeds.metrics)
                    .filter(([, m]) => m.isDeficiency)
                    .map(([k]) => k)
                : []
            );
            const teamBDefKeys = new Set(
              teamBNeeds
                ? Object.entries(teamBNeeds.metrics)
                    .filter(([, m]) => m.isDeficiency)
                    .map(([k]) => k)
                : []
            );

            const teamAImpact = analyzeTradeQualityImpact({
              outgoingAssets: activeTrade.teamAOutgoing,
              incomingAssets: activeTrade.teamBOutgoing,
              teamDeficiencyKeys: teamADefKeys,
              playerGamesTable: state.datasets.player_games,
            });
            const teamBImpact = analyzeTradeQualityImpact({
              outgoingAssets: activeTrade.teamBOutgoing,
              incomingAssets: activeTrade.teamAOutgoing,
              teamDeficiencyKeys: teamBDefKeys,
              playerGamesTable: state.datasets.player_games,
            });

            const renderSideCard = (
              teamLabel: string,
              impact: ReturnType<typeof analyzeTradeQualityImpact>
            ) => {
              const allRows = [
                ...impact.improves,
                ...impact.worsens,
                ...impact.neutral,
              ];
              return (
                <div className="border border-slate-200 rounded-lg overflow-hidden">
                  <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-slate-900">
                      {teamLabel || 'Team'} — Components Improved vs. Worsened
                    </span>
                    <span className="font-mono text-[11px] text-slate-500">
                      {impact.improves.length} improves · {impact.worsens.length}{' '}
                      worsens
                    </span>
                  </div>
                  {allRows.length === 0 ? (
                    <div className="p-4 text-xs text-slate-500">
                      Awaiting player BPM/PER/salary notes on this trade.
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="border-b border-slate-200 text-[11px] text-slate-500 bg-white">
                            <th className="py-2 px-3">Component</th>
                            <th className="py-2 px-2 text-right">Out</th>
                            <th className="py-2 px-2 text-right">In</th>
                            <th className="py-2 px-2 text-right">Delta</th>
                            <th className="py-2 px-3 text-right">Impact</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200 font-mono tabular-nums">
                          {allRows.map((row) => (
                            <tr key={row.key}>
                              <td className="py-2 px-3 font-sans text-slate-800">
                                {row.label}
                                {row.addressesTeamDeficiency && (
                                  <span className="ml-1.5 text-[10px] font-medium text-amber-700">
                                    (Team Need)
                                  </span>
                                )}
                              </td>
                              <td className="py-2 px-2 text-right text-slate-500">
                                {row.outgoingDisplay}
                              </td>
                              <td className="py-2 px-2 text-right text-slate-700">
                                {row.incomingDisplay}
                              </td>
                              <td className="py-2 px-2 text-right text-slate-900 font-medium">
                                {row.deltaDisplay}
                              </td>
                              <td
                                className={`py-2 px-3 text-right font-sans font-semibold ${
                                  row.direction === 'improves'
                                    ? 'text-emerald-700'
                                    : row.direction === 'worsens'
                                    ? 'text-rose-700'
                                    : 'text-slate-500'
                                }`}
                              >
                                {row.direction === 'improves'
                                  ? 'Improves'
                                  : row.direction === 'worsens'
                                  ? 'Worsens'
                                  : 'Neutral'}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              );
            };

            return (
              <div className="space-y-2">
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  {renderSideCard(activeTrade.teamAName || 'Team A', teamAImpact)}
                  {renderSideCard(activeTrade.teamBName || 'Team B', teamBImpact)}
                </div>
                <p className="text-[11px] text-slate-500">
                  Tracked trade quality components: player BPM, PER, Model 2
                  rotation share, cap flexibility, and games played.
                </p>
              </div>
            );
          })()}

          {/* Historical Validation Benchmark Tables (from nba_trade_recommender/README.md) */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="border border-slate-200 rounded-lg overflow-hidden">
              <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-900">
                  Model 1 Historical Validation (65 Trades · Elo Outcome)
                </span>
                <span className="font-mono text-slate-500">
                  Elo Acc: {state.recommenderModels.model1.eloBenchmark.eloAccuracyPct}% vs{' '}
                  {state.recommenderModels.model1.eloBenchmark.homeBaselineAccuracyPct}%
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-[11px] text-slate-500 bg-white">
                      <th className="py-2 px-3">Population</th>
                      <th className="py-2 px-2 text-right">Sides</th>
                      <th className="py-2 px-2 text-right">Prec.</th>
                      <th className="py-2 px-2 text-right">Recall</th>
                      <th className="py-2 px-2 text-right">F1</th>
                      <th className="py-2 px-3 text-right">Lift</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 font-mono tabular-nums">
                    {state.recommenderModels.model1.validationRows.map((row) => (
                      <tr key={row.population}>
                        <td className="py-2 px-3 font-sans text-slate-800">
                          {row.population}
                        </td>
                        <td className="py-2 px-2 text-right text-slate-600">
                          {row.sides}
                        </td>
                        <td className="py-2 px-2 text-right font-semibold text-slate-900">
                          {row.precisionPct}%
                        </td>
                        <td className="py-2 px-2 text-right text-slate-700">
                          {row.recallPct}%
                        </td>
                        <td className="py-2 px-2 text-right text-slate-700">
                          {row.f1.toFixed(3)}
                        </td>
                        <td className="py-2 px-3 text-right text-emerald-700 font-semibold">
                          +{row.precisionLiftPp.toFixed(1)} pp
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="border border-slate-200 rounded-lg overflow-hidden">
              <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-900">
                  Model 2 &amp; Combined Comparison (N=66 Scorable Sides)
                </span>
                <span className="font-mono text-slate-500">
                  Spearman r={state.recommenderModels.model2.validationMetrics.spearmanR.toFixed(3)} (p=
                  {state.recommenderModels.model2.validationMetrics.spearmanP})
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-[11px] text-slate-500 bg-white">
                      <th className="py-2 px-3">Approach</th>
                      <th className="py-2 px-2 text-right">Rec</th>
                      <th className="py-2 px-2 text-right">Acc.</th>
                      <th className="py-2 px-2 text-right">Prec.</th>
                      <th className="py-2 px-2 text-right">Recall</th>
                      <th className="py-2 px-3 text-right">Lift</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 font-mono tabular-nums">
                    {state.recommenderModels.combinedValidation.scorableComparison.map(
                      (row) => (
                        <tr key={row.approach}>
                          <td className="py-2 px-3 font-sans text-slate-800">
                            {row.approach}
                          </td>
                          <td className="py-2 px-2 text-right text-slate-600">
                            {row.recommended}
                          </td>
                          <td className="py-2 px-2 text-right text-slate-700">
                            {row.accuracyPct}%
                          </td>
                          <td className="py-2 px-2 text-right font-semibold text-slate-900">
                            {row.precisionPct}%
                          </td>
                          <td className="py-2 px-2 text-right text-slate-700">
                            {row.recallPct}%
                          </td>
                          <td className="py-2 px-3 text-right text-emerald-700 font-semibold">
                            +{row.precisionLiftPp.toFixed(1)} pp
                          </td>
                        </tr>
                      )
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          <p className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-lg px-4 py-2.5">
            <strong className="text-slate-900">Production Policy: </strong>
            {state.recommenderModels.combinedValidation.productionPolicy}
          </p>

          {/* Official Upstream Figures Gallery */}
          {state.recommenderModels.figures.length > 0 && (
            <div className="space-y-3 pt-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-xs font-semibold text-slate-900">
                  Upstream Validation &amp; Methodology Figures (
                  {state.recommenderModels.figures.length} Synced Charts)
                </h3>
                <div className="flex flex-wrap gap-1.5">
                  {state.recommenderModels.figures.map((fig) => (
                    <button
                      key={fig.key}
                      type="button"
                      onClick={() => setActiveFigureKey(fig.key)}
                      className={`px-2.5 py-1 text-[11px] font-medium rounded border cursor-pointer transition-colors ${
                        activeFigureKey === fig.key
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      {fig.title.replace('Model ', 'M')}
                    </button>
                  ))}
                </div>
              </div>

              {(() => {
                const fig =
                  state.recommenderModels.figures.find(
                    (f) => f.key === activeFigureKey
                  ) ?? state.recommenderModels.figures[0];
                return (
                  <div className="border border-slate-200 rounded-lg p-4 bg-slate-50/40 space-y-2.5">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-900">
                        {fig.title}
                      </span>
                      <span className="text-[11px] text-slate-500">
                        {fig.caption}
                      </span>
                    </div>
                    <img
                      src={fig.src}
                      alt={fig.title}
                      referrerPolicy="no-referrer"
                      className="w-full max-h-[460px] object-contain bg-white border border-slate-200 rounded"
                    />
                  </div>
                );
              })()}
            </div>
          )}
        </section>
      )}

      {/* Uploaded CSV Dataset Explorer (shown only when a CSV table is loaded) */}
      {Object.values(state.datasets).some((d) => d.fileName !== null) && (
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {(
              [
                ['player_games', 'Player Games'],
                ['team_games', 'Team Games'],
                ['player_stints', 'Player Stints'],
                ['player_team_seasons', 'Player-Team Seasons'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setActiveDatasetTab(key)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  activeDatasetTab === key
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            {currentDataset.fileName && (
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={tableSearch}
                  onChange={(e) => setTableSearch(e.target.value)}
                  placeholder="Filter rows..."
                  className="pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-blue-700"
                />
              </div>
            )}
            <button
              type="button"
              onClick={() => downloadEmptyCsvTemplate(activeDatasetTab)}
              className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md cursor-pointer whitespace-nowrap"
            >
              Empty CSV Template
            </button>
            <button
              type="button"
              onClick={onOpenImport}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-md cursor-pointer whitespace-nowrap"
            >
              <Upload className="w-3.5 h-3.5" />
              Upload CSV
            </button>
          </div>
        </div>

        {currentDataset.fileName === null ? (
          <div className="p-8 text-center space-y-4">
            <div className="text-sm font-semibold text-slate-900">
              {currentSchema.label} — Awaiting CSV Input
            </div>
            <p className="text-xs text-slate-600 max-w-xl mx-auto">
              {currentSchema.description}
            </p>
            <div className="text-xs text-slate-500 font-mono">
              Expected keys: {currentSchema.requiredKeyColumns.join(' · ')}
            </div>
            <div className="flex flex-wrap justify-center gap-1.5 max-w-2xl mx-auto pt-1">
              {currentSchema.exampleColumns.map((col) => (
                <code
                  key={col}
                  className="px-2 py-0.5 text-[11px] font-mono bg-slate-100 text-slate-700 rounded border border-slate-200"
                >
                  {col}
                </code>
              ))}
            </div>
          </div>
        ) : (
          <div>
            <div className="px-6 py-2.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
              <span>
                Loaded <strong className="text-slate-900">{currentDataset.fileName}</strong>{' '}
                · <span className="font-mono tabular-nums">{currentDataset.totalRowsInFile.toLocaleString()}</span>{' '}
                total rows · <span className="font-mono tabular-nums">{currentDataset.headers.length}</span>{' '}
                attributes
              </span>
              {currentDataset.truncatedForPreview && (
                <span className="font-mono text-slate-500">
                  Showing first 50 of 250 cached preview rows
                </span>
              )}
            </div>
            <div className="overflow-x-auto max-h-96">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="sticky top-0 bg-slate-50 border-b border-slate-200">
                  <tr>
                    {currentDataset.headers.slice(0, 12).map((h) => (
                      <th
                        key={h}
                        className="py-2.5 px-4 font-mono font-medium text-slate-600 whitespace-nowrap"
                      >
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 font-mono tabular-nums">
                  {filteredDatasetRows.map((row, rIdx) => (
                    <tr key={rIdx} className="hover:bg-slate-50">
                      {currentDataset.headers.slice(0, 12).map((h) => (
                        <td
                          key={h}
                          className="py-2 px-4 text-slate-800 whitespace-nowrap"
                        >
                          {row[h] !== null && row[h] !== undefined
                            ? String(row[h])
                            : '—'}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>
      )}
    </div>
  );
}
