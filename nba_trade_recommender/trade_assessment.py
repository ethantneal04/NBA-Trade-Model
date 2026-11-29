"""Model 1: frozen basketball screening, not an improvement forecast.

No notebook state, network calls, salaries, contract-roster assertions or fitted
scores. Source CSVs remain immutable; completion corrections are an overlay.
"""
from pathlib import Path
import time
import unicodedata
import numpy as np
import pandas as pd

if __package__:
    from .preprocessing import trades as rules
    from .preprocessing.core import root_path, read_rds
else:
    from preprocessing import trades as rules
    from preprocessing.core import root_path, read_rds


COMPLETION_REVIEWS = {
    "2022-01-10:Trade 2021083": dict(
        completion_status="rescinded",
        status_date="2022-01-13",
        reason="Medical clearance not received; transaction rescinded. Preserve original source rows.",
        sources=[
            "https://www.nba.com/news/pistons-rescind-trade-nuggets-bol-bol",
            "https://www.basketball-reference.com/teams/DEN/2022_transactions.html",
        ],
    ),
    "2024-02-01:Trade 2023029": dict(
        completion_status="completed",
        status_date="2024-02-01",
        reason="Completed exchange confirmed; receiving-team appearances are not required.",
        sources=[
            "https://www.nba.com/rockets/news/rockets-complete-trade-with-memphis",
            "https://www.nba.com/grizzlies/news/memphis-grizzlies-complete-trade-with-houston-rockets",
        ],
    ),
    "2026-02-04:Trade 2025025": dict(
        completion_status="completed",
        status_date="2026-02-04",
        reason="Completed exchange; Plumlee waived and Dieng moved onward. Retain both sides.",
        sources=[
            "https://www.nba.com/thunder/news/release-mccain-260204",
            "https://www.nba.com/bulls/news/chicago-bulls-acquire-collin-sexton-ousmane-dieng-and-three-second-round-picks",
        ],
    ),
}


def completion_overlay(frame):
    """Non-destructive final eligibility annotation; historical research is intact."""
    result = frame.copy()
    result["completion_status"] = result.group_id.map(
        lambda gid: COMPLETION_REVIEWS.get(gid, {}).get(
            "completion_status", "inherited_completed_record"
        )
    )
    result["completion_reason"] = result.group_id.map(
        lambda gid: COMPLETION_REVIEWS.get(gid, {}).get(
            "reason", "No cancellation identified in focused audit"
        )
    )
    result["completion_sources"] = result.group_id.map(
        lambda gid: list(COMPLETION_REVIEWS.get(gid, {}).get("sources", []))
    )
    result["completed_validation_eligible"] = result.completion_status.ne("rescinded")
    return result


# Frozen exposure assumptions: changes require historical regression review.
HISTORY_GAMES = 20
CURRENT_PROFILE_MINUTES = 100
PRIOR_PROFILE_MINUTES = 50
WEAKNESS_PERCENTILE = 50


class SnapshotUnavailable(ValueError):
    """Requested date, history or source is not supported by the retained cache."""


def _name(value):
    return "".join(c for c in unicodedata.normalize("NFKD", str(value)).casefold() if c.isalnum())


class SnapshotData:
    """Shared immutable source tables and lazy per-season/profile caches."""

    def __init__(self, root=None):
        start = time.perf_counter()
        self.root = root_path(root or __file__)
        _, self.team_games = rules.load_logs(self.root)
        fields = [
            "player_id",
            "team_id",
            "season",
            "game_id",
            "game_date",
            "team_abbreviation",
            "minutes",
            "pts",
            "fga",
            "fg3a",
            "fg3m",
            "fta",
            "oreb",
            "dreb",
            "ast",
            "tov",
            "stl",
            "blk",
        ]
        self.player_games = pd.read_csv(
            self.root / "data collection/datasets/nba_player_games_2010_2026.csv",
            usecols=fields,
            dtype={"game_id": str},
        )
        self.player_games.game_date = pd.to_datetime(self.player_games.game_date)
        self.ranges = self.team_games.groupby("season").game_date.agg(["min", "max"])
        mapping = pd.read_csv(
            self.root / "data collection/datasets/nba_player_team_seasons_2010_2026.csv",
            usecols=["player_id", "season", "bref_name", "bref_team_season_valid"],
        )
        mapping = mapping.loc[
            mapping.bref_team_season_valid.eq(True) & mapping.bref_name.notna(),
            ["player_id", "season", "bref_name"],
        ].drop_duplicates()
        bad = (mapping.groupby(["season", "bref_name"]).player_id.transform("nunique") > 1) | (
            mapping.groupby(["season", "player_id"]).bref_name.transform("nunique") > 1
        )
        self.prepared = dict(
            ROOT=self.root,
            CACHE=self.root / "nba_trade_recommender/preprocessing/sources",
            mapping=mapping.loc[~bad],
            advanced={},
            hustle_map={},
        )
        self.annual = {}
        self.impacts = {}
        self.lineup_sources = {}
        self.pm = {}
        self._registry = None
        self.names = {}
        self.aliases = {}
        self.team_aliases = {}
        for year in self.ranges.index:
            p = read_rds(
                self.root
                / f".nba_preprocessing_cache/sources/player_profiles/player_master_{year}.rds"
            )
            p = p.loc[p.season_type.eq("Regular Season") & p.per_mode.eq("Totals")].set_index(
                "player_id"
            )
            self.annual[int(year)] = p
            self.names.update(p.player_name.to_dict())
        for pid, name in self.names.items():
            self.aliases.setdefault(_name(name), set()).add(int(pid))
        for r in self.prepared["mapping"].itertuples():
            self.aliases.setdefault(_name(r.bref_name), set()).add(int(r.player_id))
        for r in self.player_games[["team_id", "team_abbreviation"]].drop_duplicates().itertuples():
            self.team_aliases[_name(r.team_abbreviation)] = int(r.team_id)
        schedule = read_rds(
            self.root
            / f".nba_preprocessing_cache/sources/schedule/schedule_{self.ranges.index.max()}.rds"
        )
        for r in schedule.itertuples():
            for prefix in ["home", "away"]:
                self.team_aliases[_name(getattr(r, prefix + "_team_name"))] = int(
                    getattr(r, prefix + "_team_id")
                )
        self.player_ids = set(self.names)
        self.team_ids = set(self.team_games.team_id)
        self.initialization_seconds = time.perf_counter() - start

    def prior(self, year):
        if year not in self.annual:
            raise SnapshotUnavailable(f"No completed-season player cache for {year}")
        if year not in self.impacts:
            self.impacts[year] = rules.player_information(self.prepared, year)
        return self.annual[year], self.impacts[year]

    def registry(self):
        """Original registry plus a separate sourced status overlay; raw rows intact."""
        if self._registry is None:
            events, raw = rules.consolidated_trade_registry(
                self.prepared, (self.player_games, self.team_games)
            )
            self._registry = completion_overlay(events), raw
        return self._registry


class TradeAssessmentEngine:
    """Strict pre-date snapshot. Instantiate once, use .at(date) to share sources.

    Both screening and candidate generation are heuristic basketball diagnostics.
    Date granularity excludes *all* games on the assessment date.
    """

    # Overridden by the standalone Model 1 entry point; retained research callers
    # keep their original screening behavior.
    minimum_bpm_difference = 0.0

    def __init__(self, as_of_date=None, root=None, data=None):
        start = time.perf_counter()
        self.data = data if data is not None else SnapshotData(root)
        self.as_of_date = pd.Timestamp(
            as_of_date
            if as_of_date is not None
            else self.data.ranges["max"].max() + pd.Timedelta(days=1)
        )
        if pd.isna(self.as_of_date):
            raise ValueError("Invalid assessment date")
        if self.as_of_date.tzinfo is not None:
            self.as_of_date = self.as_of_date.tz_convert("America/New_York").tz_localize(None)
        self.as_of_date = self.as_of_date.normalize()
        past = self.data.ranges.loc[self.data.ranges["min"].le(self.as_of_date)]
        if past.empty:
            raise SnapshotUnavailable("No earlier cached regular season")
        self.season = int(past.index[-1])
        if self.as_of_date > self.data.ranges.loc[self.season, "max"] + pd.Timedelta(days=1):
            raise SnapshotUnavailable(
                "Offseason/future snapshot unsupported; use a retained regular-season date"
            )
        if self.season - 1 not in self.data.annual:
            raise SnapshotUnavailable("Immediate prior-season player cache unavailable")
        pg = self.data.player_games
        self.current = {
            int(pid): g
            for pid, g in pg.loc[
                pg.season.eq(self.season) & pg.game_date.lt(self.as_of_date) & pg.minutes.gt(0)
            ].groupby("player_id")
        }
        self._profiles = {}
        self._rankings = None
        self._simulator = None
        self.initialization_seconds = time.perf_counter() - start

    def at(self, as_of_date):
        return TradeAssessmentEngine(as_of_date=as_of_date, data=self.data)

    def resolve_team(self, team):
        if isinstance(team, str) and team.isdigit():
            team = int(team)
        if isinstance(team, (int, np.integer)) and int(team) in self.data.team_ids:
            return int(team)
        value = self.data.team_aliases.get(_name(team))
        if value is None:
            raise ValueError(f"Unknown team {team!r}; use native NBA ID, abbreviation or full name")
        return value

    def resolve_player(self, player):
        if isinstance(player, str) and player.isdigit():
            player = int(player)
        if isinstance(player, (int, np.integer)) and int(player) in self.data.player_ids:
            return int(player)
        ids = self.data.aliases.get(_name(player), set())
        if len(ids) != 1:
            raise ValueError(f"Unknown or ambiguous player {player!r}; use native NBA player ID")
        return next(iter(ids))

    def player_profile(self, player: str | int) -> dict:
        pid = self.resolve_player(player)
        if pid not in self._profiles:
            annual, impacts = self.data.prior(self.season - 1)
            row = annual.loc[pid] if pid in annual.index else pd.Series(dtype=float)
            previous = float(row.get("min", 0))
            q = self.current.get(pid, self.data.player_games.iloc[:0])
            minutes = float(q.minutes.sum())
            current = minutes >= CURRENT_PROFILE_MINUTES
            values = rules.box_skill_rates(q) if current else rules.annual_box_skill_rates(row)
            if not current and previous < PRIOR_PROFILE_MINUTES:
                values = {k: np.nan for k in values}
            impact = impacts.loc[pid] if pid in impacts.index else pd.Series(dtype=float)
            values.update(
                {
                    k: impact.get(k, np.nan) if previous >= PRIOR_PROFILE_MINUTES else np.nan
                    for k in ["RAPM", "O_RAPM", "D_RAPM", "BPM", "OBPM", "DBPM", "USG", "AST_PCT"]
                }
            )
            self._profiles[pid] = dict(
                player_id=pid,
                player_name=self.data.names[pid],
                source="current" if current else "prior",
                source_season=self.season if current else self.season - 1,
                source_minutes=minutes if current else previous,
                current_minutes=minutes,
                current_games=len(q),
                current_last_date=q.game_date.max(),
                prior_minutes=previous,
                impact_source_season=self.season - 1,
                **values,
            )
        return self._profiles[pid].copy()

    def _league_rankings(self):
        if self._rankings is None:
            history = self.data.team_games.loc[
                self.data.team_games.season.eq(self.season)
                & self.data.team_games.game_date.lt(self.as_of_date)
            ]
            if history.empty or history.groupby("team_id").size().max() < 20:
                raise SnapshotUnavailable("No complete preceding-20-game league benchmark yet")
            request = pd.DataFrame([dict(trade_date=self.as_of_date, season=self.season)])
            _, self._rankings, _, _, _ = rules.team_performance_benchmarks(
                request, self.data.team_games
            )
        return self._rankings

    def team_needs(self, team: str | int) -> pd.DataFrame:
        tid = self.resolve_team(team)
        ranks = self._league_rankings()
        result = ranks.loc[
            ranks.team_id.eq(tid)
            & ranks.metric.isin([x[2] for x in rules.FROZEN_NEEDS_SPEC.values()])
        ].copy()
        if len(result) != 7:
            raise SnapshotUnavailable(f"Team {tid} lacks a complete preceding-20-game needs window")
        result["weakness"] = result.percentile.lt(WEAKNESS_PERCENTILE)
        result["strength"] = ~result.weakness
        return result.reset_index(drop=True)

    def _screen_batch(self, requests):
        pairs = []
        profiles = []
        for gid, team_id, incoming, outgoing in requests:
            a = self.player_profile(incoming)
            baseline = self.player_profile(outgoing)
            pairs.append(
                dict(
                    group_id=gid,
                    team_id=team_id,
                    trade_date=self.as_of_date,
                    season=self.season,
                    incoming_id=incoming,
                    outgoing_id=outgoing,
                    incoming_bpm=a["BPM"],
                    outgoing_bpm=baseline["BPM"],
                )
            )
            profiles.extend(
                [
                    dict(group_id=gid, team_id=team_id, **a),
                    dict(group_id=gid, team_id=team_id, **baseline),
                ]
            )
        if not pairs:
            return pd.DataFrame(), pd.DataFrame()
        return rules.frozen_individual_rule(
            pd.DataFrame(pairs), pd.DataFrame(profiles), self._league_rankings()
        )

    def _trade_ids(self, team_a, player_a, team_b, player_b):
        ta, tb = self.resolve_team(team_a), self.resolve_team(team_b)
        pa, pb = self.resolve_player(player_a), self.resolve_player(player_b)
        if ta == tb or pa == pb:
            raise ValueError("A one-for-one exchange needs two distinct teams and players")
        return ta, pa, tb, pb

    def assess_trade(
        self,
        team_a: str | int,
        player_a: str | int,
        team_b: str | int,
        player_b: str | int,
        include_lineups: bool = False,
    ) -> dict:
        """Explain both teams' assessments using strictly pre-date data.

        Category comparisons expose signs and missingness; optional lineups
        use the same preferred method as direct simulator calls.
        """
        ta, pa, tb, pb = self._trade_ids(team_a, player_a, team_b, player_b)
        self.team_needs(ta)
        self.team_needs(tb)
        assessment, categories = self._screen_batch(
            [("specified_trade", ta, pb, pa), ("specified_trade", tb, pa, pb)]
        )
        sides = []
        for r in assessment.to_dict("records"):
            incoming = self.player_profile(r["incoming_id"])
            outgoing = self.player_profile(r["outgoing_id"])
            warnings = []
            available = np.isfinite([incoming["BPM"], outgoing["BPM"]]).all()
            history = self.current.get(r["outgoing_id"])
            if history is None or history.empty or not history.team_id.eq(r["team_id"]).any():
                warnings.append("No current-season appearance for the specified source team; contractual association is not verified")
            if not available:
                warnings.append(
                    "Immediate prior-season BPM / >=50-minute gate unavailable; no quality imputation"
                )
            if r["abstain_no_eligible_need"]:
                warnings.append("Abstention: no defined weak-category comparison")
            r.update(
                status="assessed" if available else "unavailable",
                favorable=bool(r["favorable"]) if available else None,
                incoming_profile=incoming,
                outgoing_profile=outgoing,
                team_needs=self.team_needs(r["team_id"]),
                warnings=warnings,
                reason=(
                    "Missing prior-season BPM"
                    if not available
                    else "No defined weak-category comparison"
                    if r["abstain_no_eligible_need"]
                    else "Both quality and needs gates pass"
                    if r["favorable"]
                    else "Quality gate fails"
                    if not r["bpm_condition"]
                    else "Needs alignment criterion fails"
                ),
            )
            sides.append(r)
        result = dict(
            as_of_date=self.as_of_date,
            season=self.season,
            model=getattr(self, "model_name", "Basketball screening"),
            sides=sides,
            category_comparisons=categories,
            financial_and_legal_feasibility="not_assessed",
            interpretation="Preliminary basketball screening; no predicted probability or NetRtg gain",
            roster_basis="Observed history; manual team/player assignments do not verify contracts",
        )
        if include_lineups:
            result["lineups"] = self.simulate_trade(ta, pa, tb, pb)
        return result

    def simulate_trade(self, team_a, player_a, team_b, player_b):
        if self._simulator is None:
            if __package__:
                from .lineup_simulator import LineupSimulator
            else:
                from lineup_simulator import LineupSimulator
            self._simulator = LineupSimulator(engine=self)
        return self._simulator.simulate_trade(
            team_a, player_a, team_b, player_b, method="preferred"
        )

    def observed_rosters(self):
        """Conservative rotation/last-appearance proxy, never contract membership."""
        p = self.data.player_games
        past = p.loc[p.game_date.lt(self.as_of_date) & p.minutes.gt(0)].sort_values(
            ["game_date", "game_id"]
        )
        latest = past.drop_duplicates("player_id", keep="last").set_index("player_id")
        last = latest.team_id
        _, raw = self.data.registry()
        moves = (
            raw["movements"]
            .loc[lambda f: f.date.lt(self.as_of_date) & f.PLAYER_ID.notna() & f.PLAYER_ID.gt(0)]
            .copy()
        )
        moves["group_id"] = moves.date.dt.strftime("%Y-%m-%d") + ":" + moves.GroupSort.astype(str)
        # Completion corrections are retrospective for validation. Snapshot roster
        # filtering applies a rescission only once its status date is strictly past.
        void = {
            gid
            for gid, r in COMPLETION_REVIEWS.items()
            if r["completion_status"] == "rescinded"
            and pd.Timestamp(r["status_date"]) < self.as_of_date
        }
        moves = moves.loc[~moves.group_id.isin(void)]
        recent = {int(pid): g.loc[g.date.eq(g.date.max())] for pid, g in moves.groupby("PLAYER_ID")}
        rows = []
        for tid, g in self.data.team_games.loc[
            self.data.team_games.season.eq(self.season)
            & self.data.team_games.game_date.lt(self.as_of_date)
        ].groupby("team_id"):
            ids = g.sort_values(["game_date", "game_id"]).tail(HISTORY_GAMES).game_id
            if len(ids) != 20:
                continue
            players = p.loc[
                p.team_id.eq(tid) & p.game_id.isin(ids) & p.minutes.gt(0)
            ].player_id.unique()
            for pid in players:
                if last.get(pid) != tid:
                    continue
                change = recent.get(int(pid))
                if change is not None and change.date.iloc[0] >= latest.loc[pid, "game_date"]:
                    if change.Transaction_Type.eq("Waive").any():
                        continue
                    destinations = set(
                        change.loc[
                            change.Transaction_Type.isin(
                                ["Trade", "Signing", "AwardOnWaivers", "ContractConverted"]
                            ),
                            "TEAM_ID",
                        ].dropna()
                    )
                    if destinations and destinations != {tid}:
                        continue
                rows.append(dict(team_id=int(tid), player_id=int(pid)))
        return pd.DataFrame(rows, columns=["team_id", "player_id"])

    def generate_trades(
        self, team: str | int, outgoing_player: str | int | None = None, top_n: int | None = 20
    ) -> dict:
        """Rank one-for-one candidates; None returns every favorable pair.

        search_counts distinguishes the full observed-roster search from the
        returned page. Quality availability refers to prior-season BPM; needs
        missingness is evaluated after the unchanged quality gate.
        """
        if top_n is not None and (
            isinstance(top_n, bool) or not isinstance(top_n, int) or top_n < 1
        ):
            raise ValueError(
                "top_n must be a positive integer or None for all favorable candidates"
            )
        team_id = self.resolve_team(team)
        self.team_needs(team_id)
        rosters = self.observed_rosters()
        own = rosters.loc[rosters.team_id.eq(team_id), "player_id"].tolist()
        if outgoing_player is not None:
            player_id = self.resolve_player(outgoing_player)
            if player_id not in own:
                raise ValueError(
                    "Specified outgoing player is not in the observed snapshot rotation proxy"
                )
            own = [player_id]
        others = rosters.loc[rosters.team_id.ne(team_id)]
        requests = []
        metadata = []
        quality_available = 0
        potential_pairs = len(own) * len(others)
        for outgoing in sorted(own):
            quality = self.player_profile(outgoing)["BPM"]
            if not np.isfinite(quality):
                continue
            for rotation in others.sort_values(["team_id", "player_id"]).itertuples():
                incoming = int(rotation.player_id)
                bpm = self.player_profile(incoming)["BPM"]
                if np.isfinite(bpm):
                    quality_available += 1
                if not np.isfinite(bpm) or bpm - quality < self.minimum_bpm_difference - 1e-10:
                    continue
                gid = f"candidate_{len(metadata)}"
                requests.append((gid, team_id, incoming, outgoing))
                metadata.append(dict(group_id=gid, other_team_id=int(rotation.team_id)))
        scored, comparisons = self._screen_batch(requests)
        if len(scored):
            candidates = (
                scored.merge(pd.DataFrame(metadata), on="group_id")
                .loc[lambda profiles: profiles.favorable]
                .sort_values(
                    ["needs_alignment", "bpm_difference", "outgoing_id", "incoming_id"],
                    ascending=[False, False, True, True],
                )
                .copy()
            )
            if top_n is not None:
                candidates = candidates.head(top_n).copy()
            candidates["rank"] = np.arange(1, len(candidates) + 1)
            for label, sign in [("addressed_weaknesses", 1), ("worsened_weaknesses", -1)]:
                selected = comparisons.loc[
                    comparisons.used_in_alignment & comparisons.signed_direction.eq(sign)
                ]
                lookup = selected.groupby("group_id").attribute.agg(tuple)
                candidates[label] = candidates.group_id.map(lookup).map(
                    lambda x: x if isinstance(x, tuple) else ()
                )
            candidates["data_coverage"] = (
                candidates.defined_weak_categories.astype(str)
                + "/7 defined weak-category comparisons"
            )
            candidates["incoming_player"] = candidates.incoming_id.map(self.data.names)
            candidates["outgoing_player"] = candidates.outgoing_id.map(self.data.names)
            candidates["counterparty_favorable"] = [
                self.assess_trade(
                    team_id, rotation.outgoing_id, rotation.other_team_id, rotation.incoming_id
                )["sides"][1]["favorable"]
                for rotation in candidates.itertuples()
            ]
        else:
            candidates = pd.DataFrame(
                columns=["team_id", "incoming_id", "outgoing_id", "other_team_id", "favorable", "rank", "incoming_player", "outgoing_player", "incoming_bpm", "outgoing_bpm", "bpm_difference", "needs_alignment", "addressed_weaknesses", "worsened_weaknesses", "data_coverage", "counterparty_favorable"]
            )
        return dict(
            as_of_date=self.as_of_date,
            team_id=team_id,
            candidates=candidates.reset_index(drop=True),
            search_counts=dict(
                potential_pairs=potential_pairs,
                quality_available=quality_available,
                quality_gate_pass=len(requests),
                needs_defined=int((~scored.abstain_no_eligible_need).sum()) if len(scored) else 0,
                favorable=int(scored.favorable.sum()) if len(scored) else 0,
                returned=len(candidates),
            ),
            ordering="Needs alignment then BPM difference, deterministic IDs; descriptive, not calibrated benefit",
            roster_basis="Previous 20-game players, latest pre-date appearance and known movement filters; not an exhaustive contract roster",
            warnings=[
                "Preliminary basketball candidates only; financial/legal feasibility not assessed",
                "Injured/newly acquired non-appearing players may be omitted; roster membership must be verified before use",
            ],
        )

    def pre_date_player_scales(self):
        """Cached eligible observed-player IQRs; never estimated from trade outcomes."""
        if not hasattr(self, "_needs_scale_cache"):
            ids = sorted(set(self.observed_rosters().player_id))
            rows = [self.player_profile(pid) for pid in ids]
            pool = pd.DataFrame(
                [r for r in rows if np.isfinite(r["BPM"]) and r["prior_minutes"] >= 50]
            )
            fields = list(dict.fromkeys(x[0] for x in rules.FROZEN_NEEDS_SPEC.values()))
            summaries = []
            for field in fields:
                values = pool[field].dropna() if len(pool) else pd.Series(dtype=float)
                lo, hi = values.quantile([0.25, 0.75]) if len(values) else (np.nan, np.nan)
                scale = float(hi - lo) if len(values) and hi - lo > 1e-10 else np.nan
                summaries.append(dict(statistic=field, N=len(values), q25=lo, q75=hi, IQR=scale))
            self._needs_scale_cache = pd.DataFrame(summaries).set_index("statistic")
        return self._needs_scale_cache.copy()

    def alignment_variants(self, team, outgoing_player, incoming_player):
        """N0-N3 diagnostic scores on the exact existing weak-category definitions."""
        tid = self.resolve_team(team)
        outgoing = self.resolve_player(outgoing_player)
        incoming = self.resolve_player(incoming_player)
        if outgoing == incoming:
            raise ValueError("Incoming and outgoing players must differ")
        self.team_needs(tid)
        baseline, categories = self._screen_batch([("alignment_variant", tid, incoming, outgoing)])
        scales = self.pre_date_player_scales()
        c = categories.copy()
        c["severity"] = (50 - c.pretrade_percentile).clip(lower=0)
        directions = {name: spec[4] for name, spec in rules.FROZEN_NEEDS_SPEC.items()}
        c["oriented_difference"] = c.difference * c.attribute.map(directions)
        c["IQR"] = c.statistic.map(scales.IQR)
        c["standardized_difference"] = c.oriented_difference / c.IQR
        defined = c.weakness & c.signed_direction.notna()
        magnitude = defined & np.isfinite(c.standardized_difference)
        scores = {}
        counts = {}
        for name, mask, value, weighted in [
            ("N0", defined, "signed_direction", False),
            ("N1", defined, "signed_direction", True),
            ("N2", magnitude, "standardized_difference", False),
            ("N3", magnitude, "standardized_difference", True),
        ]:
            z = c.loc[mask]
            counts[name] = len(z)
            scores[name] = (
                float(np.average(z[value], weights=z.severity))
                if weighted and len(z)
                else float(z[value].mean())
                if len(z)
                else np.nan
            )
        np.testing.assert_allclose(
            scores["N0"], baseline.iloc[0].needs_alignment, equal_nan=True, atol=1e-12
        )
        return dict(
            scores=scores,
            defined_weak_categories=counts,
            categories=c,
            player_scales=scales,
            warnings=["Degenerate/undefined IQR categories remain undefined"]
            if (defined & ~magnitude).any()
            else [],
            source="Pre-date observed-roster profiles; >=50 prior minutes/BPM; current >=100 or prior >=50 box fallback",
        )

    def assess_trade_variant(
        self, team_a, player_a, team_b, player_b, needs_method="N3", quality_method="Q0"
    ):
        """Explicit exploratory method; original assess_trade output/default is unchanged."""
        if needs_method not in ["N0", "N1", "N2", "N3"] or quality_method not in ["Q0", "Q1", "Q2"]:
            raise ValueError("Use N0-N3 and Q0-Q2")
        if quality_method != "Q0" and needs_method not in ["N0", "N3"]:
            raise ValueError("Only N0/N3 relaxed-quality combinations were prespecified")
        result = self.assess_trade(team_a, player_a, team_b, player_b)
        cutoff = {"Q0": 0.0, "Q1": -0.5, "Q2": -1.0}[quality_method]
        for side in result["sides"]:
            variants = self.alignment_variants(
                side["team_id"], side["outgoing_id"], side["incoming_id"]
            )
            score = variants["scores"][needs_method]
            available = side["status"] == "assessed"
            side.update(
                baseline_favorable=side["favorable"],
                baseline_needs_alignment=side["needs_alignment"],
                needs_alignment=score,
                needs_method=needs_method,
                quality_method=quality_method,
                quality_cutoff=cutoff,
                favorable=bool(
                    side["bpm_difference"] >= cutoff - 1e-10
                    and np.isfinite(score)
                    and score > 1e-10
                )
                if available
                else None,
                abstain_no_eligible_need=not variants["defined_weak_categories"][needs_method],
                alignment_details=variants,
            )
            side["warnings"].extend(variants["warnings"])
        result["model"] = needs_method + "_" + quality_method
        result[
            "interpretation"
        ] = "Exploratory named screening variant; no calibrated benefit or probability"
        return result


def focused_completion_audit(events, player_games, team_games, movement_rows=None):
    """Retrospective audit signals; receiving nonappearance alone is never exclusion."""
    rows = []
    for e in events.itertuples():
        seasons = team_games.loc[team_games.game_date.le(e.trade_date)].season
        year = int(seasons.max())
        absent = 0
        origin_after = 0
        legs = []
        route_matches = 0
        route_conflicts = 0
        for pid, origin, destination in [
            (e.player_a_id, e.team_a_id, e.team_b_id),
            (e.player_b_id, e.team_b_id, e.team_a_id),
        ]:
            games = (
                team_games.loc[
                    team_games.season.eq(year)
                    & team_games.team_id.eq(destination)
                    & team_games.game_date.gt(e.trade_date)
                ]
                .sort_values(["game_date", "game_id"])
                .head(20)
            )
            until = games.game_date.max()
            after = player_games.loc[
                player_games.player_id.eq(pid)
                & player_games.game_date.gt(e.trade_date)
                & player_games.game_date.le(until)
                & player_games.minutes.gt(0)
            ]
            received = int(after.team_id.eq(destination).sum())
            stayed = int(after.team_id.eq(origin).sum())
            absent += received == 0
            origin_after += stayed
            if movement_rows is not None:
                recorded = movement_rows.loc[
                    movement_rows.player_id.eq(pid) & movement_rows.date.eq(e.trade_date)
                ]
                matches = recorded.origin.eq(origin) & recorded.destination.eq(destination)
                route_matches += int(matches.any())
                route_conflicts += int(len(recorded) > 0 and not matches.any())
            legs.append(
                dict(
                    player_id=pid,
                    origin_id=origin,
                    destination_id=destination,
                    receiving_appearances=received,
                    origin_after_appearances=stayed,
                )
            )
        review = COMPLETION_REVIEWS.get(e.group_id, {})
        rows.append(
            dict(
                group_id=e.group_id,
                absent_receiving_legs=absent,
                origin_after_appearances=origin_after,
                recorded_route_matches=route_matches,
                recorded_route_conflicts=route_conflicts,
                targeted_signal=origin_after > 0 or absent == 2 or route_conflicts > 0,
                completion_status=review.get("completion_status", "retained_after_focused_audit"),
                sources=review.get("sources", []),
                legs=legs,
                excluded=review.get("completion_status") == "rescinded",
            )
        )
    return pd.DataFrame(rows)
