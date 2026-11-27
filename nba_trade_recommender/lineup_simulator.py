"""Model 2: fixed and historical-role personnel scenarios, not performance forecasts."""
import time
import numpy as np
import pandas as pd

if __package__:
    from .trade_assessment import TradeAssessmentEngine, SnapshotUnavailable, rules
    from .preprocessing.core import validated_lineup_source
else:
    from trade_assessment import TradeAssessmentEngine, SnapshotUnavailable, rules
    from preprocessing.core import validated_lineup_source


PREFERRED_METHOD = "S2_role"


class LineupSimulator:
    """May run independently of screening; optionally share an existing engine."""

    def __init__(self, as_of_date=None, root=None, engine=None):
        self.engine = engine if engine is not None else TradeAssessmentEngine(as_of_date, root)

    def _source(self):
        data = self.engine.data
        year = self.engine.season
        if year not in data.lineup_sources:
            path = (
                data.root
                / f"nba_trade_recommender/preprocessing/sources/lineup_stats_regular_{year}.parquet"
            )
            if not path.exists():
                raise SnapshotUnavailable(
                    f"No retained lineup source for {year}; screening is still available"
                )
            s, check, good, parsed, _, _ = validated_lineup_source(
                path, year, data.team_games, data.player_games
            )
            valid = good.index[good["all"] & good["count"].eq(2)]
            s = s.loc[s.game_id.isin(valid)].copy()
            s["players"] = s.lineup_team.map({key: tuple(value) for key, value in parsed.items()})
            data.lineup_sources[year] = s[
                [
                    "game_id",
                    "team_id",
                    "players",
                    "secs_played",
                    "poss_team",
                    "poss_opp",
                    "pts_team",
                    "pts_opp",
                ]
            ]
            # Preserve the original  measured per-game PMM source.
            z = s[["game_id", "players", "pts_team", "pts_opp"]].copy()
            z["observed_pm"] = z.pts_team - z.pts_opp
            data.pm[year] = (
                z[["game_id", "players", "observed_pm"]]
                .explode("players")
                .rename(columns={"players": "player_id"})
                .groupby(["game_id", "player_id"])
                .observed_pm.sum()
            )
        return data.lineup_sources[year]

    def _profiles(self, ids):
        profiles = []
        engine = self.engine
        for player_id in sorted(ids):
            p = engine.player_profile(player_id)
            if p["source"] == "current":
                q = engine.current[player_id]
                pm = engine.data.pm[engine.season]
                keys = pd.MultiIndex.from_arrays(
                    [q.game_id, np.full(len(q), player_id)], names=["game_id", "player_id"]
                )
                measured = pm.reindex(keys)
                p["PMM"] = (
                    float(measured.sum() / q.minutes.sum()) if measured.notna().all() else np.nan
                )
            profiles.append(p)
        return pd.DataFrame(profiles).set_index("player_id")

    def simulate_side(self, team, outgoing_player, incoming_player):
        start = time.perf_counter()
        engine = self.engine
        team_id = engine.resolve_team(team)
        outgoing = engine.resolve_player(outgoing_player)
        incoming = engine.resolve_player(incoming_player)
        if outgoing == incoming:
            raise ValueError("Incoming and outgoing players must differ")
        warning = []
        try:
            source = self._source()
        except SnapshotUnavailable as exc:
            return dict(
                status="unavailable",
                team_id=team_id,
                warnings=[str(exc)],
                as_of_date=engine.as_of_date,
            )
        games = (
            engine.data.team_games.loc[
                engine.data.team_games.team_id.eq(team_id)
                & engine.data.team_games.season.eq(engine.season)
                & engine.data.team_games.game_date.lt(engine.as_of_date)
            ]
            .sort_values(["game_date", "game_id"])
            .tail(20)
        )
        s = source.loc[source.team_id.eq(team_id) & source.game_id.isin(games.game_id)]
        if len(games) != 20 or set(s.game_id) != set(games.game_id):
            return dict(
                status="unavailable",
                team_id=team_id,
                warnings=[f"Only {s.game_id.nunique()}/20 validated pretrade lineup games"],
                as_of_date=engine.as_of_date,
            )
        assert s.pts_team.sum() == games.pts.sum() and s.pts_opp.sum() == games.opp_pts.sum()
        rotation = (
            s.groupby("players")
            .agg(
                seconds=("secs_played", "sum"),
                off_poss=("poss_team", "sum"),
                def_poss=("poss_opp", "sum"),
            )
            .reset_index()
        )
        rotation = rotation.loc[rotation.seconds.gt(0)].copy()
        rotation["minutes"] = rotation.seconds / 60
        rotation["possessions"] = (rotation.off_poss + rotation.def_poss) / 2
        rotation["minute_share"] = rotation.seconds / s.secs_played.sum()
        rotation["possession_share"] = rotation.possessions / (
            (s.poss_team.sum() + s.poss_opp.sum()) / 2
        )
        rotation["group_id"] = "specified_trade"
        rotation["team_id"] = team_id
        rotation["contains_outgoing"] = rotation.players.map(lambda players: outgoing in players)
        affected = rotation.contains_outgoing.to_numpy()
        weight = rotation.minute_share.to_numpy()
        share = float(weight[affected].sum())
        if any(incoming in players for players in rotation.loc[affected, "players"]):
            return dict(
                status="unavailable",
                team_id=team_id,
                warnings=[
                    "Incoming player already present in an affected lineup; substitution would duplicate an ID"
                ],
            )
        ids = set(player_id for players in rotation.players for player_id in players) | {
            outgoing,
            incoming,
        }
        profiles = self._profiles(ids)
        substituted = rotation.copy()
        substituted["players"] = [
            tuple(sorted(incoming if player_id == outgoing else player_id for player_id in players))
            if hit
            else players
            for players, hit in zip(rotation.players, affected)
        ]
        with np.errstate(invalid="ignore", divide="ignore"):
            before, _ = rules.lineup_attributes(rotation, profiles)
            after, _ = rules.lineup_attributes(substituted, profiles)
        features = [c for c in after if c not in rotation.columns]
        summary = []
        for feature in features:
            baseline = before[feature].to_numpy(float)
            a = after[feature].to_numpy(float)
            paired = np.isfinite(baseline) & np.isfinite(a)
            delta = np.where(~affected, 0, np.where(paired, a - baseline, np.nan))
            if feature.startswith("mean_"):
                stat = feature[5:]
                incoming_player_id = profiles.loc[incoming, stat]
                outgoing_player_id = profiles.loc[outgoing, stat]
                if np.isfinite([incoming_player_id, outgoing_player_id]).all():
                    delta[affected] = (incoming_player_id - outgoing_player_id) / 5
            if feature in ["known_zero_attempt_players", "limited_attempt_players"]:
                incoming_player_id = profiles.loc[incoming, "FG3_ATTEMPTS"]
                outgoing_player_id = profiles.loc[outgoing, "FG3_ATTEMPTS"]
                if np.isfinite([incoming_player_id, outgoing_player_id]).all():
                    indicator = (
                        (lambda x: float(x == 0))
                        if feature == "known_zero_attempt_players"
                        else (lambda x: float(0 < x < 50))
                    )
                    delta[affected] = indicator(incoming_player_id) - indicator(outgoing_player_id)
            known = np.isfinite(delta)
            coverage = float(weight[paired].sum())
            change_coverage = float(weight[known].sum())
            bmean = (
                float(np.dot(weight[paired], baseline[paired]) / coverage)
                if coverage > 0
                else np.nan
            )
            amean = float(np.dot(weight[paired], a[paired]) / coverage) if coverage > 0 else np.nan
            summary.append(
                dict(
                    attribute=feature,
                    before_paired_mean=bmean,
                    after_paired_mean=amean,
                    paired_absolute_change=amean - bmean,
                    absolute_paired_coverage=coverage,
                    missing_absolute_share=1 - coverage,
                    identified_change_contribution=float(np.dot(weight[known], delta[known]))
                    if known.any()
                    else np.nan,
                    change_coverage=change_coverage,
                    unknown_change_share=1 - change_coverage,
                    levels_meet_90pct=coverage >= 0.9 - 1e-10,
                    change_meets_90pct=change_coverage >= 0.9 - 1e-10,
                )
            )
            after[feature + "_change"] = delta
        if share == 0:
            warning.append(
                "Zero outgoing-player rotation exposure; fixed-rotation change is zero, not a future-minutes prediction"
            )
        summary = pd.DataFrame(summary)
        if not summary.absolute_paired_coverage.ge(0.9 - 1e-10).all():
            warning.append(
                "Some absolute attributes have <90% paired coverage; use their coverage flags and retain missingness"
            )
        if not summary.change_coverage.ge(0.9 - 1e-10).all():
            warning.append("Some attribute changes are only partially identified")
        warning.extend(
            [
                "Scoring HHI is scoring concentration, not actual usage concentration",
                "Original rotation and other teammates are fixed; no future rotation, chemistry or NetRtg is predicted",
            ]
        )
        groups = {
            "quality": ["mean_BPM", "mean_RAPM", "mean_OBPM", "mean_DBPM"],
            "shooting": [
                "mean_fg3a36",
                "lineup_three_point_pct",
                "lineup_ts",
                "lineup_three_point_attempt_rate",
            ],
            "playmaking": ["mean_ast36", "mean_tov36"],
            "rebounding": ["mean_oreb36", "mean_dreb36"],
            "concentration": ["scoring_hhi", "assist_hhi"],
            "order_statistics": [x for x in features if "_rank" in x],
        }
        missing = profiles[
            [
                "source",
                "source_season",
                "source_minutes",
                "current_last_date",
                "impact_source_season",
            ]
        ].copy()
        fields = list(
            dict.fromkeys(
                rules.LINEAR_ATTRIBUTES + ["FG3_PCT", "FGA", "FG3_ATTEMPTS", "TS_DENOMINATOR"]
            )
        )
        missing["missing_attributes"] = [
            ",".join(c for c in fields if not np.isfinite(row[c])) for _, row in profiles.iterrows()
        ]
        return dict(
            status="supported",
            team_id=team_id,
            outgoing_id=outgoing,
            incoming_id=incoming,
            as_of_date=engine.as_of_date,
            pre_start=games.game_date.min(),
            pre_end=games.game_date.max(),
            pre_game_ids=tuple(games.game_id),
            affected_lineups=before.loc[affected].copy(),
            affected_simulated_lineups=after.loc[affected].copy(),
            affected_minutes=float(rotation.loc[affected, "minutes"].sum()),
            total_rotation_minutes=float(s.secs_played.sum() / 60),
            affected_rotation_share=share,
            affected_possession_share=float(rotation.loc[affected, "possession_share"].sum()),
            before_lineups=before,
            after_lineups=after,
            attributes=summary,
            profiles=profiles,
            components={
                label: summary.loc[summary.attribute.isin(names)].copy()
                for label, names in groups.items()
            },
            missingness=missing.reset_index(),
            warnings=warning,
            seconds=time.perf_counter() - start,
        )

    def simulate_trade(
        self,
        team_a: str | int,
        player_a: str | int,
        team_b: str | int,
        player_b: str | int,
        method: str | None = None,
    ) -> dict:
        """Simulate one player per team; use method="preferred" for the handoff API.

        Omitting method preserves the original S0 response. Explicit S0 and
        S2_role are benchmarks; preferred follows the validated PREFERRED_METHOD constant.
        This is personnel composition, not a forecast of NetRtg or chemistry.
        """
        if method is not None:
            allowed = {
                "preferred": PREFERRED_METHOD,
                "S0": "S0",
                "fixed_rotation": "S0",
                "S1": "S1",
                "S2": "S2",
                "S2_role": "S2_role",
                "S1_role": "S1_role",
            }
            if method not in allowed:
                raise ValueError("Use preferred, S0, fixed_rotation, S1, S2, S2_role or S1_role")
            resolved = allowed[method]
            result = self.simulate_trade_scenario(team_a, player_a, team_b, player_b, resolved)
            result.update(
                requested_method=method, simulation_method=resolved, model_training_vintage=None
            )
            for side in result["sides"]:
                side["simulation_method"] = resolved
                side["model_training_vintage"] = None
                side["actual_simulation_method"] = "S0" if side.get("fallback") else resolved
                if side.get("status") != "supported":
                    side.update(
                        fallback=True,
                        actual_simulation_method=None,
                        original_minutes=None,
                        simulated_minutes=None,
                        rotation_allocation_changes=None,
                        expected_incoming_minutes=None,
                        achieved_incoming_minutes=None,
                        unconstrained_incoming_minutes=None,
                    )
                    continue
                before = self.player_minutes(side["before_lineups"])
                after = self.player_minutes(side["after_lineups"])
                ids = sorted(set(before.index) | set(after.index))
                allocation = pd.DataFrame(
                    {
                        "player_id": ids,
                        "original_minutes": before.reindex(ids, fill_value=0).to_numpy(),
                        "simulated_minutes": after.reindex(ids, fill_value=0).to_numpy(),
                    }
                )
                allocation["change"] = allocation.simulated_minutes - allocation.original_minutes
                side.update(
                    original_minutes=before,
                    simulated_minutes=after,
                    rotation_allocation_changes=allocation,
                    expected_incoming_minutes=side["target_minutes"],
                    achieved_incoming_minutes=side["achieved_minutes"],
                    unconstrained_incoming_minutes=side["target_minutes"],
                )
            return result
        ta, pa, tb, pb = self.engine._trade_ids(team_a, player_a, team_b, player_b)
        return dict(
            as_of_date=self.engine.as_of_date,
            model="fixed_rotation_personnel_scenario",
            sides=[self.simulate_side(ta, pa, pb), self.simulate_side(tb, pb, pa)],
            interpretation="Descriptive substitution under fixed historical exposure; no team-performance forecast",
            financial_and_legal_feasibility="not_assessed",
        )

    def _peer_pool(self):
        """Actual pre-date >=25-minute configurations; never an ideal average."""
        if hasattr(self, "_peer_pool_cache"):
            return self._peer_pool_cache
        engine = self.engine
        data = engine.data
        source = self._source()
        if not hasattr(data, "_adjusted_game_ratings"):
            venue, _ = rules.historical_game_venues(data.root, data.team_games)
            data._adjusted_game_ratings, _ = rules.chronological_adjusted_efficiency(venue)
        ratings = data._adjusted_game_ratings.set_index(["team_id", "game_id"])
        rotations = []
        strengths = []
        ids = set()
        history = data.team_games.loc[
            data.team_games.season.eq(engine.season)
            & data.team_games.game_date.lt(engine.as_of_date)
        ]
        for tid, g in history.groupby("team_id"):
            g = g.sort_values(["game_date", "game_id"]).tail(20)
            if len(g) != 20:
                continue
            s = source.loc[source.team_id.eq(tid) & source.game_id.isin(g.game_id)]
            if set(s.game_id) != set(g.game_id):
                continue
            rg = ratings.loc[[(tid, gid) for gid in g.game_id]]
            strength = float(
                np.average(rg.opponent_venue_adjusted_net_rating, weights=rg.possessions)
            )
            strengths.append(dict(team_id=int(tid), adjusted_strength=strength))
            r = (
                s.groupby("players")
                .agg(
                    seconds=("secs_played", "sum"),
                    off_poss=("poss_team", "sum"),
                    def_poss=("poss_opp", "sum"),
                )
                .reset_index()
            )
            r["minutes"] = r.seconds / 60
            r = r.loc[r.minutes.ge(25)].copy()
            r["possessions"] = (r.off_poss + r.def_poss) / 2
            r["minute_share"] = r.seconds / s.secs_played.sum()
            r["possession_share"] = r.possessions / ((s.poss_team.sum() + s.poss_opp.sum()) / 2)
            r["group_id"] = "pre_date_peer"
            r["team_id"] = int(tid)
            r["contains_outgoing"] = False
            rotations.append(r)
            ids.update(pid for players in r.players for pid in players)
        strengths = pd.DataFrame(strengths)
        if strengths.empty or not ids:
            raise SnapshotUnavailable("No complete pre-date peer rotation benchmark")
        strengths = strengths.sort_values(["adjusted_strength", "team_id"], ascending=[False, True])
        top = set(strengths.head(int(np.ceil(0.25 * len(strengths)))).team_id)
        profiles = self._profiles(ids)
        r = pd.concat(rotations, ignore_index=True)
        with np.errstate(invalid="ignore", divide="ignore"):
            pool, _ = rules.lineup_attributes(r, profiles)
        pool["successful"] = pool.team_id.isin(top)
        self._peer_pool_cache = dict(
            pool=pool, strengths=strengths, top_teams=top, profiles=profiles
        )
        return self._peer_pool_cache

    def configuration_alignment_side(self, baseline):
        """Bounded successful/ordinary nearest-configuration diagnostic, not a score."""
        if baseline.get("status") != "supported":
            return dict(status="unavailable", warnings=["No supported focal rotation"])
        features = [
            "mean_fg3a36",
            "lineup_three_point_pct",
            "mean_ast36",
            "mean_oreb36",
            "mean_dreb36",
            "scoring_hhi",
            "THREE_PAR_rank1",
            "ast36_rank5",
        ]
        try:
            cache = self._peer_pool()
        except SnapshotUnavailable as exc:
            return dict(status="unavailable", warnings=[str(exc)])
        tid = baseline["team_id"]
        pool = cache["pool"].loc[cache["pool"].team_id.ne(tid)].copy()
        scale_pool = pool.loc[np.isfinite(pool[features]).all(axis=1)]
        scale = scale_pool[features].std(ddof=0)
        if len(scale_pool) < 10 or not np.isfinite(scale).all() or scale.le(1e-10).any():
            return dict(
                status="unavailable",
                warnings=["Insufficient/degenerate pre-date composition scales"],
            )
        pool = scale_pool.loc[np.isfinite(scale_pool.mean_BPM)].copy()
        b = baseline["before_lineups"]
        a = baseline["after_lineups"]
        records = []
        for i, row in b.iterrows():
            after = a.loc[i]
            if (
                row.minutes < 25
                or not np.isfinite(
                    np.r_[
                        row[features].to_numpy(float),
                        after[features].to_numpy(float),
                        row.mean_BPM,
                        after.mean_BPM,
                    ]
                ).all()
            ):
                continue
            similar = pool.loc[
                pool.mean_BPM.sub(row.mean_BPM).abs().le(1)
                & pool.mean_BPM.sub(after.mean_BPM).abs().le(1)
            ]
            groups = {
                label: similar.loc[similar.successful.eq(flag)]
                for label, flag in [("successful", True), ("ordinary", False)]
            }
            if any(len(g) < 5 or g.team_id.nunique() < 3 for g in groups.values()):
                continue
            record = dict(
                lineup_index=int(i),
                players=row.players,
                minute_share=float(row.minute_share),
                minutes=float(row.minutes),
            )
            for label, g in groups.items():
                values = g[features].to_numpy(float)
                before_distance = np.linalg.norm(
                    (values - row[features].to_numpy(float)) / scale.to_numpy(), axis=1
                ).min()
                after_distance = np.linalg.norm(
                    (values - after[features].to_numpy(float)) / scale.to_numpy(), axis=1
                ).min()
                record.update(
                    {
                        label + "_before_distance": float(before_distance),
                        label + "_after_distance": float(after_distance),
                        label + "_improvement": float(before_distance - after_distance),
                        label + "_lineups": len(g),
                        label + "_teams": g.team_id.nunique(),
                    }
                )
            records.append(record)
        matches = pd.DataFrame(records)
        if matches.empty:
            return dict(
                status="unavailable",
                warnings=[
                    "No focal >=25-minute lineup with adequate same-quality successful AND ordinary peers"
                ],
                eligible_teams=len(cache["strengths"]),
                peer_lineups=len(pool),
            )
        weights = matches.minute_share.to_numpy()
        coverage = float(weights.sum())
        return dict(
            status="supported",
            team_id=tid,
            successful_alignment=float(np.average(matches.successful_improvement, weights=weights)),
            ordinary_alignment=float(np.average(matches.ordinary_improvement, weights=weights)),
            covered_rotation_share=coverage,
            focal_25min_rotation_share=float(b.loc[b.minutes.ge(25), "minute_share"].sum()),
            matched_focal_lineups=len(matches),
            eligible_teams=len(cache["strengths"]),
            successful_teams=len(cache["top_teams"] - {tid}),
            successful_peer_lineups=int(pool.successful.sum()),
            ordinary_peer_lineups=int((~pool.successful).sum()),
            defensive_quality_coverage=float(pool.mean_DBPM.notna().mean()),
            matches=matches,
            scales=scale,
            configurations=pool,
            team_strengths=cache["strengths"],
            warnings=[
                "Partial represented rotation; quality matching and exposures are pre-date only",
                "Functional skill distributions, not verified historical positions or causal winning configurations",
            ],
        )

    def configuration_alignment(self, team_a, player_a, team_b, player_b):
        baseline = self.simulate_trade(team_a, player_a, team_b, player_b)
        return dict(
            as_of_date=self.engine.as_of_date,
            sides=[self.configuration_alignment_side(side) for side in baseline["sides"]],
            interpretation="Optional successful/ordinary configuration scouting diagnostic; not a blended recommendation score",
        )

    def source_role(self, player: str | int, source_team: str | int) -> dict:
        """Twenty source-team games; DNPs are zero, not missing appearances."""
        e = self.engine
        player_id = e.resolve_player(player)
        team_id = e.resolve_team(source_team)
        g = (
            e.data.team_games.loc[
                e.data.team_games.team_id.eq(team_id)
                & e.data.team_games.season.eq(e.season)
                & e.data.team_games.game_date.lt(e.as_of_date)
            ]
            .sort_values(["game_date", "game_id"])
            .tail(20)
        )
        if len(g) != 20:
            return dict(
                available=False,
                source_team=team_id,
                team_games=len(g),
                reliable=False,
                warnings=["Fewer than 20 source-team games"],
            )
        q = e.data.player_games.loc[
            e.data.player_games.player_id.eq(player_id)
            & e.data.player_games.team_id.eq(team_id)
            & e.data.player_games.game_id.isin(g.game_id)
        ]
        minutes = float(q.minutes.sum())
        elapsed = float(g.game_elapsed_minutes.sum())
        appearances = int(q.loc[q.minutes.gt(0), "game_id"].nunique())
        return dict(
            available=True,
            source_team=team_id,
            game_ids=tuple(g.game_id),
            last_date=g.game_date.max(),
            team_games=20,
            appearances=appearances,
            reliable=appearances >= 10,
            minutes_per_team_game=minutes / 20,
            minutes_per_appearance=minutes / appearances if appearances else np.nan,
            regulation_minutes=48 * minutes / elapsed,
            warnings=["Fewer than 10 appearances: availability-sensitive source role"]
            if appearances < 10
            else [],
        )

    @staticmethod
    def player_minutes(lineups: pd.DataFrame) -> pd.Series:
        allocation = {}
        for row in lineups.itertuples():
            for pid in row.players:
                allocation[pid] = allocation.get(pid, 0.0) + 48 * row.minute_share
        return pd.Series(allocation, dtype=float).sort_index()

    def rotation_scenarios(self, baseline, source_team):
        """S0 plus fixed S1/S2 and role-compatible S2; original API is unchanged.

        Redistribution splits historical lineup exposure into feasible five-player
        combinations. Source minutes and all returned minutes are regulation-equivalent.
        """
        if baseline.get("status") != "supported":
            return {"S0": baseline}
        start = time.perf_counter()
        b = baseline
        incoming_player_id = b["incoming_id"]
        outgoing_player_id = b["outgoing_id"]
        history = self.source_role(incoming_player_id, source_team)
        outrole = 48 * b["affected_rotation_share"]
        result = {
            "S0": dict(
                b,
                scenario="S0",
                allocated_minutes=self.player_minutes(b["after_lineups"]),
                target_minutes=outrole,
                achieved_minutes=float(
                    self.player_minutes(b["after_lineups"]).get(incoming_player_id, 0)
                ),
                source_role=history,
                fallback=False,
                closest_feasible=False,
            )
        }
        for name in ["S1", "S2", "S2_role", "S1_role"]:
            warnings = list(history.get("warnings", []))
            fallback = not history["available"]
            target = history["regulation_minutes"] if history["available"] else outrole
            if name not in ["S1", "S1_role"]:
                target = (target + outrole) / 2
            if not 0 <= target <= 48:
                fallback = True
                warnings.append("Invalid source minutes; S0 fallback")
            initial = self.player_minutes(b["after_lineups"])
            gap = target - float(initial.get(incoming_player_id, 0))
            candidates = [
                int(player_id)
                for player_id in initial.index
                if player_id not in {outgoing_player_id, incoming_player_id}
            ]
            candidates.sort(key=lambda player_id: (-initial[player_id], player_id))
            profiles = b["profiles"]
            role_distances = {}
            if name in ["S2_role", "S1_role"] and abs(gap) > 1e-10 and not fallback:
                fields = ["fg3a36", "ast36", "oreb36", "dreb36"]
                scales = self.engine.pre_date_player_scales().loc[fields, "IQR"].to_numpy(float)
                reference = incoming_player_id if gap > 0 else outgoing_player_id
                if (
                    not np.isfinite(scales).all()
                    or not np.isfinite(profiles.loc[reference, fields].to_numpy(float)).all()
                ):
                    fallback = True
                    warnings.append("Missing functional-role reference/scales; S0 fallback")
                else:
                    for player_id in candidates:
                        v = profiles.loc[player_id, fields].to_numpy(float)
                        if np.isfinite(v).all():
                            role_distances[player_id] = float(
                                np.linalg.norm(
                                    (v - profiles.loc[reference, fields].to_numpy(float)) / scales
                                )
                            )
                    if len(role_distances) < 2:
                        fallback = True
                        warnings.append(
                            "Fewer than two known role-compatible rotation candidates; S0 fallback"
                        )
                    else:
                        candidates = sorted(
                            role_distances,
                            key=lambda player_id: (
                                role_distances[player_id],
                                -initial[player_id],
                                player_id,
                            ),
                        )[: max(2, int(np.ceil(len(role_distances) / 2)))]
            if fallback:
                result[name] = dict(
                    result["S0"],
                    scenario=name,
                    fallback=True,
                    warnings=b["warnings"] + warnings,
                    target_minutes=target,
                )
                continue
            pieces = [
                dict(origin=i, players=tuple(row.players), share=float(row.minute_share))
                for i, row in b["after_lineups"].iterrows()
            ]
            remaining = abs(gap) / 48
            for player_id in candidates:
                for piece in list(pieces):
                    if remaining <= 1e-12:
                        break
                    players = piece["players"]
                    eligible = (
                        (incoming_player_id not in players and player_id in players)
                        if gap > 0
                        else (incoming_player_id in players and player_id not in players)
                    )
                    if not eligible or piece["share"] <= 1e-12:
                        continue
                    amount = min(piece["share"], remaining)
                    piece["share"] -= amount
                    remaining -= amount
                    new = (
                        tuple(sorted(incoming_player_id if x == player_id else x for x in players))
                        if gap > 0
                        else tuple(
                            sorted(player_id if x == incoming_player_id else x for x in players)
                        )
                    )
                    assert len(set(new)) == 5 and outgoing_player_id not in new
                    pieces.append(dict(origin=piece["origin"], players=new, share=amount))
                if remaining <= 1e-12:
                    break
            pieces = [x for x in pieces if x["share"] > 1e-12]
            before_rows = []
            after_rows = []
            for piece in pieces:
                origin = b["before_lineups"].loc[piece["origin"]]
                ratio = piece["share"] / origin.minute_share
                row = {
                    k: origin[k]
                    for k in [
                        "group_id",
                        "team_id",
                        "minutes",
                        "possessions",
                        "minute_share",
                        "possession_share",
                        "players",
                        "contains_outgoing",
                    ]
                }
                for k in ["minutes", "possessions", "possession_share"]:
                    row[k] *= ratio
                row["minute_share"] = piece["share"]
                before_rows.append(row)
                after_rows.append(dict(row, players=piece["players"]))
            rotation = pd.DataFrame(before_rows)
            a = pd.DataFrame(after_rows)
            with np.errstate(invalid="ignore", divide="ignore"):
                before, _ = rules.lineup_attributes(rotation, profiles)
                after, _ = rules.lineup_attributes(a, profiles)
            summary = []
            weight = a.minute_share.to_numpy(float)
            change_groups = {}
            for j, (old, new) in enumerate(zip(rotation.players, a.players)):
                key = (tuple(sorted(set(old) - set(new))), tuple(sorted(set(new) - set(old))))
                change_groups.setdefault(key, []).append(j)
            for feature in b["attributes"].attribute:
                bv = before[feature].to_numpy(float)
                av = after[feature].to_numpy(float)
                paired = np.isfinite(bv) & np.isfinite(av)
                delta = np.where(paired, av - bv, np.nan)
                for (removed_ids, added_ids), indices in change_groups.items():
                    missing = np.asarray(indices, dtype=int)[~paired[indices]]
                    if not len(missing):
                        continue
                    removed = set(removed_ids)
                    added = set(added_ids)
                    if not removed:
                        delta[missing] = 0
                    elif feature.startswith("mean_"):
                        stat = feature[5:]
                        values = profiles.loc[list(removed | added), stat]
                        if np.isfinite(values).all():
                            delta[missing] = (
                                profiles.loc[list(added), stat].sum()
                                - profiles.loc[list(removed), stat].sum()
                            ) / 5
                    elif feature in ["known_zero_attempt_players", "limited_attempt_players"]:
                        values = profiles.loc[list(removed | added), "FG3_ATTEMPTS"]
                        if np.isfinite(values).all():
                            indicator = (
                                (lambda x: float(x == 0))
                                if feature == "known_zero_attempt_players"
                                else (lambda x: float(0 < x < 50))
                            )
                            delta[missing] = sum(
                                indicator(profiles.loc[x, "FG3_ATTEMPTS"]) for x in added
                            ) - sum(indicator(profiles.loc[x, "FG3_ATTEMPTS"]) for x in removed)
                known = np.isfinite(delta)
                coverage = float(weight[paired].sum())
                cc = float(weight[known].sum())
                bm = float(np.dot(weight[paired], bv[paired]) / coverage) if coverage else np.nan
                am = float(np.dot(weight[paired], av[paired]) / coverage) if coverage else np.nan
                summary.append(
                    dict(
                        attribute=feature,
                        before_paired_mean=bm,
                        after_paired_mean=am,
                        paired_absolute_change=am - bm,
                        absolute_paired_coverage=coverage,
                        missing_absolute_share=1 - coverage,
                        identified_change_contribution=float(np.dot(weight[known], delta[known]))
                        if known.any()
                        else np.nan,
                        change_coverage=cc,
                        unknown_change_share=1 - cc,
                        levels_meet_90pct=coverage >= 0.9 - 1e-10,
                        change_meets_90pct=cc >= 0.9 - 1e-10,
                    )
                )
                after[feature + "_change"] = delta
            allocation = self.player_minutes(after)
            assert (
                np.isclose(weight.sum(), 1)
                and np.isclose(allocation.sum(), 240)
                and allocation.max() <= 48 + 1e-8
            )
            assert (
                after.players.map(lambda x: len(x) == len(set(x)) == 5).all()
                and after.minute_share.ge(0).all()
            )
            achieved = float(allocation.get(incoming_player_id, 0))
            closest = not np.isclose(achieved, target, atol=1e-7)
            if closest:
                warnings.append(
                    "Target unattainable under supported rotation substitutions; closest feasible allocation returned"
                )
            warnings += [
                "Deterministic historical-role sensitivity, not a fitted future-rotation forecast",
                "All minutes normalized to 48 court / 240 player minutes; overtime is normalized consistently",
            ]
            attributes = pd.DataFrame(summary)
            if not attributes.absolute_paired_coverage.ge(0.9 - 1e-10).all():
                warnings.append(
                    "Some absolute attributes have <90% paired coverage; retain their missingness flags"
                )
            if not attributes.change_coverage.ge(0.9 - 1e-10).all():
                warnings.append(
                    "Some changes remain partially identified; unknown teammate attributes are not imputed"
                )
            result[name] = dict(
                b,
                scenario=name,
                before_lineups=before,
                after_lineups=after,
                attributes=attributes,
                affected_simulated_lineups=after.loc[
                    after.players.map(lambda x: incoming_player_id in x)
                ],
                allocated_minutes=allocation,
                components={
                    k: attributes.loc[attributes.attribute.isin(v.attribute)]
                    for k, v in b["components"].items()
                },
                target_minutes=target,
                achieved_minutes=achieved,
                source_role=history,
                fallback=False,
                closest_feasible=closest,
                role_candidate_ids=tuple(candidates),
                role_distances=role_distances,
                warnings=warnings,
                seconds=time.perf_counter() - start,
            )
        return result

    def simulate_scenarios(self, team_a, player_a, team_b, player_b):
        """Explicit optional scenarios; simulate_trade continues to return original S0."""
        ta, pa, tb, pb = self.engine._trade_ids(team_a, player_a, team_b, player_b)
        baseline = self.simulate_trade(ta, pa, tb, pb)
        return dict(
            as_of_date=self.engine.as_of_date,
            sides=[
                self.rotation_scenarios(baseline["sides"][0], tb),
                self.rotation_scenarios(baseline["sides"][1], ta),
            ],
            interpretation="Historical rotation scenarios; no outcome-based scenario selection",
            financial_and_legal_feasibility="not_assessed",
        )

    def simulate_trade_scenario(self, team_a, player_a, team_b, player_b, scenario):
        """Choose one explicitly named scenario; legacy simulate_trade stays S0.

        S2_role is the the earlier analysis preferred rotation sensitivity. This is not a
        forecast of chemistry, team performance or exact coaching decisions.
        """
        if scenario not in ["S0", "S1", "S2", "S2_role", "S1_role"]:
            raise ValueError("Use S0, S1, S2, S2_role or S1_role")
        result = self.simulate_scenarios(team_a, player_a, team_b, player_b)
        return dict(
            as_of_date=self.engine.as_of_date,
            model="named_personnel_rotation_scenario",
            scenario=scenario,
            sides=[side.get(scenario, side["S0"]) for side in result["sides"]],
            interpretation="Descriptive historical-role scenario, with explicit S0 fallback where unsupported; no NetRtg or chemistry prediction",
            financial_and_legal_feasibility="not_assessed",
        )
