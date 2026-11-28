import { Plus, Search, Trash2, Upload } from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  createEmptyNonLlmOutput,
  EXPECTED_TABLE_SCHEMAS,
} from '../placeholders/dataPlaceholders';
import { TeamMetricsChartPanel } from './TeamMetricsChartPanel';
import type {
  CourtLabWorkspaceState,
  DatasetTableKey,
  NonLlmModelOutput,
  TeamMetricsProfile,
  TradeAssetItem,
  TradeProposal,
} from '../types/courtlab';
import {
  downloadEmptyCsvTemplate,
  downloadNonLlmOutputTemplate,
} from '../utils/csvJsonEngine';

interface TradeLabViewProps {
  state: CourtLabWorkspaceState;
  onSelectTeam: (teamId: string) => void;
  onUpdateTeamMetrics: (profile: TeamMetricsProfile) => void;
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
  onSelectTeam,
  onUpdateTeamMetrics,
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

  function handleAddTradeSlot(prefillTeamA = '') {
    const nextNum = state.trades.length + 1;
    const id = `trade-slot-${Date.now()}`;
    const newTrade: TradeProposal = {
      id,
      title: prefillTeamA
        ? `${prefillTeamA} Proposed Trade 0${nextNum}`
        : `Trade Slot 0${nextNum} (Awaiting Inputs)`,
      season: '',
      teamAName: prefillTeamA,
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
            01. Trade Simulator &amp; Non-LLM Model Workbench
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Construct trade scenarios, inspect uploaded NBA datasets, and bind
            quantitative outputs from your non-LLM model.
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

      {/* Team Dropdown -> Current Team Metrics Chart -> Proposed Trades */}
      <TeamMetricsChartPanel
        state={state}
        onSelectTeam={onSelectTeam}
        onUpdateTeamMetrics={onUpdateTeamMetrics}
        onSelectTrade={onSelectTrade}
        onProposeTradeForTeam={(teamName) => handleAddTradeSlot(teamName)}
        onOpenImport={onOpenImport}
      />

      {/* Trade Constructor + Non-LLM Output Workbench */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Trade Proposal Constructor */}
        <section className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <div className="flex items-center justify-between gap-4">
            <h2 className="text-base font-semibold text-slate-900">
              Trade Proposal Input Slot
            </h2>
            <span className="text-xs font-mono text-slate-500">
              {activeTrade.teamAOutgoing.length + activeTrade.teamBOutgoing.length}{' '}
              assets attached
            </span>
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

          {/* Add Asset Form */}
          <form
            onSubmit={handleAddAsset}
            className="border-t border-slate-200 pt-4 space-y-3"
          >
            <div className="text-xs font-semibold text-slate-800">
              Add Trade Asset (or pick from uploaded CSV players)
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
        </section>

        {/* Right: Non-LLM Quantitative Output Matrix */}
        <section className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Non-LLM Quantitative Output Slot
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {isOutputPopulated
                  ? `Model: ${activeOutput.modelName || 'External Non-LLM Model'}`
                  : 'Blank awaiting-input state · Bind via JSON upload or code hook'}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => downloadNonLlmOutputTemplate(activeTrade.id)}
                className="px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded cursor-pointer"
              >
                Template JSON
              </button>
              <button
                type="button"
                onClick={() => setShowOutputEditor((prev) => !prev)}
                className="px-2.5 py-1.5 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded cursor-pointer"
              >
                {showOutputEditor ? 'Close Editor' : 'Enter Output'}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <div className="p-3.5 border border-slate-200 rounded-lg">
              <div className="text-xs text-slate-500">Team A Win Delta</div>
              <div className="text-lg font-semibold font-mono tabular-nums text-slate-900 mt-1">
                {formatMetric(activeOutput.projectedWinDeltaTeamA, 'Δ')}
              </div>
            </div>
            <div className="p-3.5 border border-slate-200 rounded-lg">
              <div className="text-xs text-slate-500">Team B Win Delta</div>
              <div className="text-lg font-semibold font-mono tabular-nums text-slate-900 mt-1">
                {formatMetric(activeOutput.projectedWinDeltaTeamB, 'Δ')}
              </div>
            </div>
            <div className="p-3.5 border border-slate-200 rounded-lg">
              <div className="text-xs text-slate-500">Cap Delta ($M)</div>
              <div className="text-lg font-semibold font-mono tabular-nums text-slate-900 mt-1">
                {formatMetric(activeOutput.salaryCapDeltaMillions, 'M')}
              </div>
            </div>
            <div className="p-3.5 border border-slate-200 rounded-lg">
              <div className="text-xs text-slate-500">Team A Net Rtg Δ</div>
              <div className="text-lg font-semibold font-mono tabular-nums text-slate-900 mt-1">
                {formatMetric(activeOutput.netRatingDeltaTeamA, 'Δ')}
              </div>
            </div>
            <div className="p-3.5 border border-slate-200 rounded-lg">
              <div className="text-xs text-slate-500">Team B Net Rtg Δ</div>
              <div className="text-lg font-semibold font-mono tabular-nums text-slate-900 mt-1">
                {formatMetric(activeOutput.netRatingDeltaTeamB, 'Δ')}
              </div>
            </div>
            <div className="p-3.5 border border-slate-200 rounded-lg">
              <div className="text-xs text-slate-500">Stint Efficiency Δ</div>
              <div className="text-lg font-semibold font-mono tabular-nums text-slate-900 mt-1">
                {formatMetric(activeOutput.stintEfficiencyShift, 'Δ')}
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

      {/* Uploaded CSV Dataset Explorer */}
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
    </div>
  );
}
