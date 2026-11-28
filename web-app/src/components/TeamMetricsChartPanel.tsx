import { BarChart3, Plus, Upload } from 'lucide-react';
import { useMemo, useState } from 'react';
import { createEmptyTeamMetricsProfile } from '../placeholders/dataPlaceholders';
import type {
  CourtLabWorkspaceState,
  TeamMetricsProfile,
  TradeProposal,
} from '../types/courtlab';
import { downloadTeamMetricsTemplate } from '../utils/csvJsonEngine';

interface TeamMetricsChartPanelProps {
  state: CourtLabWorkspaceState;
  onSelectTeam: (teamId: string) => void;
  onUpdateTeamMetrics: (profile: TeamMetricsProfile) => void;
  onSelectTrade: (tradeId: string) => void;
  onProposeTradeForTeam: (teamName: string) => void;
  onOpenImport: () => void;
}

type ChartViewMode = 'profile' | 'trend';

function computeBarPercent(
  value: number | null,
  min: number,
  max: number
): number {
  if (value === null || !Number.isFinite(value)) return 0;
  const clamped = Math.max(min, Math.min(max, value));
  return Math.round(((clamped - min) / (max - min)) * 100);
}

export function TeamMetricsChartPanel({
  state,
  onSelectTeam,
  onUpdateTeamMetrics,
  onSelectTrade,
  onProposeTradeForTeam,
  onOpenImport,
}: TeamMetricsChartPanelProps) {
  const [chartMode, setChartMode] = useState<ChartViewMode>('profile');
  const [showMetricEditor, setShowMetricEditor] = useState(false);
  const [tradeFilterMode, setTradeFilterMode] = useState<'team' | 'all'>('team');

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

  const matchingTrades: TradeProposal[] = useMemo(() => {
    if (!selectedProfile || tradeFilterMode === 'all') {
      return state.trades;
    }
    const nameLower = selectedProfile.teamName.toLowerCase();
    const abbrLower = selectedProfile.abbreviation.toLowerCase();
    return state.trades.filter((t) => {
      const a = t.teamAName.trim().toLowerCase();
      const b = t.teamBName.trim().toLowerCase();
      return (
        (a !== '' && (a.includes(nameLower) || a === abbrLower || nameLower.includes(a))) ||
        (b !== '' && (b.includes(nameLower) || b === abbrLower || nameLower.includes(b)))
      );
    });
  }, [selectedProfile, state.trades, tradeFilterMode]);

  const metricBars = selectedProfile
    ? [
        {
          key: 'offensiveRating' as const,
          label: 'Offensive Rating (est_ortg)',
          value: selectedProfile.offensiveRating,
          min: 95,
          max: 130,
          unit: '',
          colorClass: 'bg-blue-700',
        },
        {
          key: 'defensiveRating' as const,
          label: 'Defensive Rating (est_drtg)',
          value: selectedProfile.defensiveRating,
          min: 95,
          max: 130,
          unit: '',
          colorClass: 'bg-slate-700',
        },
        {
          key: 'netRating' as const,
          label: 'Net Rating (prior40_net_rtg)',
          value: selectedProfile.netRating,
          min: -15,
          max: 15,
          unit: '',
          colorClass:
            selectedProfile.netRating !== null && selectedProfile.netRating >= 0
              ? 'bg-green-600'
              : 'bg-amber-600',
        },
        {
          key: 'pace' as const,
          label: 'Pace (est_pace)',
          value: selectedProfile.pace,
          min: 88,
          max: 108,
          unit: '',
          colorClass: 'bg-blue-500',
        },
        {
          key: 'pointsPerGame' as const,
          label: 'Points Per Game (pts)',
          value: selectedProfile.pointsPerGame,
          min: 95,
          max: 132,
          unit: '',
          colorClass: 'bg-slate-800',
        },
        {
          key: 'oppPointsPerGame' as const,
          label: 'Opponent PPG (opp_pts)',
          value: selectedProfile.oppPointsPerGame,
          min: 95,
          max: 132,
          unit: '',
          colorClass: 'bg-slate-500',
        },
      ]
    : [];

  const trendPoints = selectedProfile?.trendSeries ?? [];
  const hasTrendData = trendPoints.some(
    (p) => p.offensiveRating !== null || p.defensiveRating !== null
  );

  return (
    <div className="space-y-6">
      {/* Team Selector Card */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-base font-semibold text-slate-900">
              Team Selection &amp; Current Team Metrics
            </h2>
            <p className="text-xs text-slate-500">
              Select a team from the dropdown to inspect its current metrics
              chart and proposed trades below.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto">
            <label htmlFor="team-select-dropdown" className="sr-only">
              Select NBA Team
            </label>
            <select
              id="team-select-dropdown"
              value={state.selectedTeamId}
              onChange={(e) => {
                onSelectTeam(e.target.value);
                setShowMetricEditor(false);
              }}
              className="w-full sm:w-72 px-3 py-2 text-sm font-medium bg-white border border-slate-300 rounded-md focus:outline-none focus:border-blue-700"
            >
              <option value="">Select an NBA team...</option>
              {teamOptions.map((team) => (
                <option key={team.teamId} value={team.teamId}>
                  {team.teamName} ({team.abbreviation})
                  {team.status === 'populated' ? ' · Data Loaded' : ''}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Unselected Prompt */}
        {!selectedProfile ? (
          <div className="border border-dashed border-slate-300 rounded-lg p-8 text-center space-y-2 bg-slate-50/60">
            <BarChart3 className="w-6 h-6 text-slate-400 mx-auto" />
            <div className="text-sm font-medium text-slate-800">
              No Team Selected
            </div>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              Choose any franchise from the dropdown menu above to reveal its
              current metrics chart and proposed trades.
            </p>
          </div>
        ) : (
          <div className="space-y-5 pt-2 border-t border-slate-200">
            {/* Selected Team Summary Header */}
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2 text-xs text-slate-500">
                  <span className="font-mono font-semibold text-slate-800">
                    {selectedProfile.abbreviation}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    Season: {selectedProfile.season || 'Awaiting season'}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">
                    Record:{' '}
                    {selectedProfile.wins !== null &&
                    selectedProfile.losses !== null
                      ? `${selectedProfile.wins}–${selectedProfile.losses}`
                      : '—'}
                  </span>
                </div>
                <h3 className="text-lg font-bold text-slate-900 mt-0.5">
                  {selectedProfile.teamName} — Current Metrics Chart
                </h3>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                  <button
                    type="button"
                    onClick={() => setChartMode('profile')}
                    className={`px-3 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                      chartMode === 'profile'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Metric Profile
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
                    Rolling Trend
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    downloadTeamMetricsTemplate(selectedProfile.teamId)
                  }
                  className="px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md cursor-pointer whitespace-nowrap"
                >
                  Template JSON
                </button>
                <button
                  type="button"
                  onClick={() => setShowMetricEditor((prev) => !prev)}
                  className="px-2.5 py-1.5 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-md cursor-pointer whitespace-nowrap"
                >
                  {showMetricEditor ? 'Close Editor' : 'Enter Metrics'}
                </button>
              </div>
            </div>

            {/* Chart Area */}
            {chartMode === 'profile' ? (
              <div className="border border-slate-200 rounded-lg p-5 bg-slate-50/40 space-y-4">
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span>
                    Team Performance Profile (mapped to{' '}
                    <code className="font-mono text-slate-700">
                      nba_team_games_2010_2026.csv
                    </code>{' '}
                    fields)
                  </span>
                  <span className="font-mono">
                    {selectedProfile.status === 'populated'
                      ? 'Populated'
                      : 'Blank / Awaiting Input'}
                  </span>
                </div>

                <div className="space-y-3.5">
                  {metricBars.map((bar) => {
                    const pct = computeBarPercent(bar.value, bar.min, bar.max);
                    const hasVal =
                      bar.value !== null && Number.isFinite(bar.value);
                    return (
                      <div key={bar.key} className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-medium text-slate-700">
                            {bar.label}
                          </span>
                          <span className="font-mono tabular-nums font-semibold text-slate-900">
                            {hasVal ? bar.value : '—'}
                          </span>
                        </div>
                        <div className="h-3 w-full bg-white border border-slate-200 rounded-sm overflow-hidden flex items-center">
                          {hasVal ? (
                            <div
                              className={`h-full ${bar.colorClass} transition-all duration-200`}
                              style={{ width: `${Math.max(pct, 3)}%` }}
                            />
                          ) : (
                            <div className="w-full h-full border-t border-dashed border-slate-300" />
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {selectedProfile.status === 'awaiting_input' && (
                  <div className="pt-2 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 text-xs text-slate-500">
                    <span>
                      Upload <code className="font-mono">team_games.csv</code>{' '}
                      or a Team Metrics JSON to populate this chart
                      automatically.
                    </span>
                    <button
                      type="button"
                      onClick={onOpenImport}
                      className="inline-flex items-center gap-1.5 font-semibold text-blue-700 hover:underline cursor-pointer"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      Upload Data
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div className="border border-slate-200 rounded-lg p-5 bg-slate-50/40 space-y-3">
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span>
                    Recent Game / Window Trend (Offensive vs. Defensive Rating)
                  </span>
                  <div className="flex items-center gap-4 font-mono">
                    <span className="text-blue-700">ORtg</span>
                    <span className="text-amber-700">DRtg</span>
                  </div>
                </div>

                {!hasTrendData ? (
                  <div className="h-52 border border-dashed border-slate-300 rounded-md bg-white flex flex-col items-center justify-center text-center p-4 space-y-2">
                    <div className="text-xs font-medium text-slate-700">
                      Trend Chart Awaiting Series Data
                    </div>
                    <p className="text-xs text-slate-500 max-w-md">
                      Upload <code className="font-mono">team_games.csv</code>{' '}
                      or Team Metrics JSON containing{' '}
                      <code className="font-mono">trendSeries</code> points to
                      render the rolling rating curve.
                    </p>
                  </div>
                ) : (
                  <div className="bg-white border border-slate-200 rounded-md p-4">
                    <TrendSvgChart points={trendPoints} />
                  </div>
                )}
              </div>
            )}

            {/* Inline Team Metrics Editor */}
            {showMetricEditor && (
              <div className="border border-blue-200 bg-blue-50/40 rounded-lg p-4 space-y-3 text-xs">
                <div className="font-semibold text-slate-900">
                  Enter / Update Metrics for {selectedProfile.teamName}
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <input
                    type="text"
                    placeholder="Season (e.g. 2025-26)"
                    value={selectedProfile.season}
                    onChange={(e) =>
                      onUpdateTeamMetrics({
                        ...selectedProfile,
                        season: e.target.value,
                      })
                    }
                    className="px-2.5 py-1.5 bg-white border border-slate-300 rounded font-mono"
                  />
                  <input
                    type="number"
                    step="0.1"
                    placeholder="ORtg (est_ortg)"
                    value={selectedProfile.offensiveRating ?? ''}
                    onChange={(e) =>
                      onUpdateTeamMetrics({
                        ...selectedProfile,
                        offensiveRating:
                          e.target.value === '' ? null : Number(e.target.value),
                        status: 'populated',
                      })
                    }
                    className="px-2.5 py-1.5 bg-white border border-slate-300 rounded font-mono"
                  />
                  <input
                    type="number"
                    step="0.1"
                    placeholder="DRtg (est_drtg)"
                    value={selectedProfile.defensiveRating ?? ''}
                    onChange={(e) =>
                      onUpdateTeamMetrics({
                        ...selectedProfile,
                        defensiveRating:
                          e.target.value === '' ? null : Number(e.target.value),
                        status: 'populated',
                      })
                    }
                    className="px-2.5 py-1.5 bg-white border border-slate-300 rounded font-mono"
                  />
                  <input
                    type="number"
                    step="0.1"
                    placeholder="Net Rtg"
                    value={selectedProfile.netRating ?? ''}
                    onChange={(e) =>
                      onUpdateTeamMetrics({
                        ...selectedProfile,
                        netRating:
                          e.target.value === '' ? null : Number(e.target.value),
                        status: 'populated',
                      })
                    }
                    className="px-2.5 py-1.5 bg-white border border-slate-300 rounded font-mono"
                  />
                  <input
                    type="number"
                    step="0.1"
                    placeholder="Pace (est_pace)"
                    value={selectedProfile.pace ?? ''}
                    onChange={(e) =>
                      onUpdateTeamMetrics({
                        ...selectedProfile,
                        pace:
                          e.target.value === '' ? null : Number(e.target.value),
                        status: 'populated',
                      })
                    }
                    className="px-2.5 py-1.5 bg-white border border-slate-300 rounded font-mono"
                  />
                  <input
                    type="number"
                    step="0.1"
                    placeholder="PPG (pts)"
                    value={selectedProfile.pointsPerGame ?? ''}
                    onChange={(e) =>
                      onUpdateTeamMetrics({
                        ...selectedProfile,
                        pointsPerGame:
                          e.target.value === '' ? null : Number(e.target.value),
                        status: 'populated',
                      })
                    }
                    className="px-2.5 py-1.5 bg-white border border-slate-300 rounded font-mono"
                  />
                  <input
                    type="number"
                    step="0.1"
                    placeholder="Opp PPG (opp_pts)"
                    value={selectedProfile.oppPointsPerGame ?? ''}
                    onChange={(e) =>
                      onUpdateTeamMetrics({
                        ...selectedProfile,
                        oppPointsPerGame:
                          e.target.value === '' ? null : Number(e.target.value),
                        status: 'populated',
                      })
                    }
                    className="px-2.5 py-1.5 bg-white border border-slate-300 rounded font-mono"
                  />
                  <div className="flex gap-1.5">
                    <input
                      type="number"
                      placeholder="Wins"
                      value={selectedProfile.wins ?? ''}
                      onChange={(e) =>
                        onUpdateTeamMetrics({
                          ...selectedProfile,
                          wins:
                            e.target.value === ''
                              ? null
                              : Number(e.target.value),
                          status: 'populated',
                        })
                      }
                      className="w-1/2 px-2 py-1.5 bg-white border border-slate-300 rounded font-mono"
                    />
                    <input
                      type="number"
                      placeholder="Losses"
                      value={selectedProfile.losses ?? ''}
                      onChange={(e) =>
                        onUpdateTeamMetrics({
                          ...selectedProfile,
                          losses:
                            e.target.value === ''
                              ? null
                              : Number(e.target.value),
                          status: 'populated',
                        })
                      }
                      className="w-1/2 px-2 py-1.5 bg-white border border-slate-300 rounded font-mono"
                    />
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Proposed Trades Directly Below the Team Metrics Chart */}
      {selectedProfile && (
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4">
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                Proposed Trades — {selectedProfile.teamName}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Select a proposed trade below to inspect or edit it in the
                Trade Workbench and Non-LLM Output Matrix.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                <button
                  type="button"
                  onClick={() => setTradeFilterMode('team')}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md cursor-pointer whitespace-nowrap ${
                    tradeFilterMode === 'team'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {selectedProfile.abbreviation} Only
                </button>
                <button
                  type="button"
                  onClick={() => setTradeFilterMode('all')}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md cursor-pointer whitespace-nowrap ${
                    tradeFilterMode === 'all'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  All Trades ({state.trades.length})
                </button>
              </div>

              <button
                type="button"
                onClick={() => onProposeTradeForTeam(selectedProfile.teamName)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-md cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                Propose Trade for {selectedProfile.abbreviation}
              </button>
            </div>
          </div>

          {matchingTrades.length === 0 ? (
            <div className="p-8 text-center space-y-3">
              <div className="text-sm font-medium text-slate-800">
                No Proposed Trades Found for {selectedProfile.teamName}
              </div>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                Click &ldquo;Propose Trade for {selectedProfile.abbreviation}
                &rdquo; above to create a trade slot pre-linked to{' '}
                {selectedProfile.teamName}, or switch to &ldquo;All
                Trades&rdquo;.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-200">
              {matchingTrades.map((trade) => {
                const out = state.nonLlmOutputs[trade.id];
                const isSelected = trade.id === state.activeTradeId;
                return (
                  <div
                    key={trade.id}
                    className={`px-6 py-4 flex flex-wrap items-center justify-between gap-4 transition-colors ${
                      isSelected ? 'bg-blue-50/40' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-slate-900">
                          {trade.title || trade.id}
                        </span>
                        <span className="text-xs font-mono text-slate-500">
                          {trade.season || 'Season unassigned'}
                        </span>
                      </div>
                      <div className="text-xs text-slate-600">
                        <span className="font-medium text-slate-800">
                          {trade.teamAName || 'Team A'}
                        </span>{' '}
                        (
                        {trade.teamAOutgoing.length > 0
                          ? trade.teamAOutgoing.map((a) => a.name).join(', ')
                          : 'No assets'}
                        ){' '}
                        <span className="mx-1 text-slate-400">↔</span>{' '}
                        <span className="font-medium text-slate-800">
                          {trade.teamBName || 'Team B'}
                        </span>{' '}
                        (
                        {trade.teamBOutgoing.length > 0
                          ? trade.teamBOutgoing.map((a) => a.name).join(', ')
                          : 'No assets'}
                        )
                      </div>
                    </div>

                    <div className="flex items-center gap-4 shrink-0">
                      <div className="text-right font-mono tabular-nums text-xs">
                        <div className="text-slate-700">
                          Win Δ:{' '}
                          {out?.projectedWinDeltaTeamA !== null &&
                          out?.projectedWinDeltaTeamA !== undefined
                            ? `${out.projectedWinDeltaTeamA > 0 ? '+' : ''}${out.projectedWinDeltaTeamA}`
                            : '—'}{' '}
                          /{' '}
                          {out?.projectedWinDeltaTeamB !== null &&
                          out?.projectedWinDeltaTeamB !== undefined
                            ? `${out.projectedWinDeltaTeamB > 0 ? '+' : ''}${out.projectedWinDeltaTeamB}`
                            : '—'}
                        </div>
                        <div className="text-slate-500">
                          {out?.top1PredictedClass || 'Awaiting model output'}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => onSelectTrade(trade.id)}
                        className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer whitespace-nowrap ${
                          isSelected
                            ? 'bg-slate-900 text-white'
                            : 'bg-white text-blue-700 border border-slate-300 hover:bg-slate-50'
                        }`}
                      >
                        {isSelected ? 'Active in Workbench' : 'Inspect Trade'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}
    </div>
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
