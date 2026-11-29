"""Small arithmetic tests plus opt-in local historical integration checks.
Run: python -m unittest discover -s nba_trade_recommender/tests -v
Set NBA_INTEGRATION=1 to run cached-data regressions.
"""
import os
import sys
import unittest
from pathlib import Path

sys.dont_write_bytecode = True
import numpy as np
import pandas as pd
from nba_trade_recommender.preprocessing import trades as rules
from nba_trade_recommender.preprocessing.core import root_path


class ArithmeticTests(unittest.TestCase):
    def test_missing_root_is_actionable(self):
        with self.assertRaises(FileNotFoundError):
            root_path(Path("/nonexistent_nba_project"))

    def test_signs_missingness_and_abstention(self):
        pairs = pd.DataFrame(
            [
                dict(
                    group_id="x",
                    team_id=1,
                    trade_date="2017-02-13",
                    season=2017,
                    incoming_id=2,
                    outgoing_id=3,
                    incoming_bpm=1.0,
                    outgoing_bpm=-1.0,
                )
            ]
        )
        fields = [v[0] for v in rules.FROZEN_NEEDS_SPEC.values()]
        profiles = pd.DataFrame(
            [
                dict(group_id="x", team_id=1, player_id=pid, **dict.fromkeys(fields, value))
                for pid, value in [(2, 2.0), (3, 1.0)]
            ]
        )
        ranks = pd.DataFrame(
            [
                dict(
                    team_id=1, trade_date="2017-02-13", metric=v[2], percentile=20.0, benchmark_n=30
                )
                for v in rules.FROZEN_NEEDS_SPEC.values()
            ]
        )
        result, categories = rules.frozen_individual_rule(pairs, profiles, ranks)
        self.assertAlmostEqual(result.needs_alignment.iloc[0], 5 / 7)
        self.assertTrue(result.favorable.iloc[0])
        self.assertEqual(result.bpm_difference.iloc[0], 2.0)
        self.assertEqual(
            categories.loc[categories.statistic.eq("tov36"), "signed_direction"].iloc[0], -1
        )
        ranks.percentile = 50
        result, _ = rules.frozen_individual_rule(pairs, profiles, ranks)
        self.assertTrue(result.abstain_no_eligible_need.iloc[0])
        self.assertFalse(result.favorable.iloc[0])
        ranks.percentile = 20
        profiles[fields] = np.nan
        result, _ = rules.frozen_individual_rule(pairs, profiles, ranks)
        self.assertTrue(result.abstain_no_eligible_need.iloc[0])

    def test_league_percentiles_preserve_ties_and_turnover_direction(self):
        columns = ["pts", "opp_pts", "possessions_est", "opponent_possessions", "fg3a", "fga", "fg3m", "ast", "tov", "oreb", "opp_dreb", "dreb", "opp_oreb", "fgm", "opp_fgm", "opp_fg3m", "opp_tov", "fta", "opp_fga", "opp_fg3a"]
        rows = []
        for team, points in [(1, 100), (2, 110), (3, 110), (4, 120)]:
            for game in range(20):
                row = dict.fromkeys(columns, 10.)
                row.update(team_id=team, season=2017, game_id=f"{team}-{game}", game_date=pd.Timestamp("2017-01-01")+pd.Timedelta(days=game), pts=points, possessions_est=100., opponent_possessions=100., fga=80., tov=float(5-team))
                rows.append(row)
        _, ranks, _, _, _ = rules.team_performance_benchmarks(pd.DataFrame([dict(trade_date=pd.Timestamp("2017-02-01"), season=2017)]), pd.DataFrame(rows))
        offensive = ranks.loc[ranks.metric.eq("ortg")].set_index("team_id").percentile
        self.assertEqual(offensive.to_dict(), {1: 12.5, 2: 50., 3: 50., 4: 87.5})
        turnovers = ranks.loc[ranks.metric.eq("turnovers_per100")].set_index("team_id").percentile
        self.assertGreater(turnovers.loc[4], turnovers.loc[1])

    def test_prior_exposure_boundary_does_not_impute_quality(self):
        from types import SimpleNamespace
        from nba_trade_recommender.trade_assessment import TradeAssessmentEngine
        annual = pd.DataFrame({"min": [49.]}, index=[1])
        impact = pd.DataFrame({"BPM": [1.5]}, index=[1])
        empty = pd.DataFrame(columns=["minutes", "game_date"])
        engine = object.__new__(TradeAssessmentEngine)
        engine.data = SimpleNamespace(player_ids={1}, names={1: "Fixture"},
            player_games=empty, prior=lambda year: (annual, impact))
        engine.current = {}
        engine.season = 2017
        engine._profiles = {}
        self.assertTrue(np.isnan(engine.player_profile(1)["BPM"]))
        annual.loc[1, "min"] = 50.
        engine._profiles.clear()
        self.assertEqual(engine.player_profile(1)["BPM"], 1.5)
        current = pd.DataFrame([dict.fromkeys(["pts","fga","fg3a","fg3m","fta","oreb","dreb","ast","tov","stl","blk"], 0.)])
        current["minutes"] = 99.
        current["game_date"] = pd.Timestamp("2017-01-01")
        engine.current = {1: current}
        engine._profiles.clear()
        self.assertEqual(engine.player_profile(1)["source"], "prior")
        current["minutes"] = 100.
        engine._profiles.clear()
        self.assertEqual(engine.player_profile(1)["source"], "current")
        annual.loc[1, "min"] = 49.
        engine._profiles.clear()
        self.assertTrue(np.isnan(engine.player_profile(1)["BPM"]))


    def test_pooled_and_ordered_lineup_statistics(self):
        fields = set(
            rules.LINEAR_ATTRIBUTES
            + ["FG3_PCT", "source_minutes", "TS_DENOMINATOR", "FGA", "FG3_ATTEMPTS"]
        )
        f = pd.DataFrame(1.0, index=range(5), columns=sorted(fields))
        f["fg3a36"] = [1, 2, 3, 4, 5]
        f["FG3_PCT"] = [0.1, 0.2, 0.3, 0.4, 0.5]
        f["THREE_PAR"] = [0.1, 0.2, 0.3, 0.4, 0.5]
        f["ast36"] = [5, 4, 3, 2, 1]
        r = pd.DataFrame(
            [
                dict(
                    group_id="x",
                    team_id=1,
                    players=tuple(range(5)),
                    minutes=48,
                    possessions=100,
                    minute_share=1,
                    possession_share=1,
                    contains_outgoing=True,
                )
            ]
        )
        a, _ = rules.lineup_attributes(r, f)
        self.assertAlmostEqual(a.lineup_three_point_pct.iloc[0], 5.5 / 15)
        self.assertEqual(a.ast36_rank1.iloc[0], 1)
        self.assertEqual(a.ast36_rank5.iloc[0], 5)
        f.loc[0, "ast36"] = np.nan
        a, _ = rules.lineup_attributes(r, f)
        self.assertTrue(np.isnan(a.ast36_rank1.iloc[0]))


@unittest.skipUnless(
    os.environ.get("NBA_INTEGRATION") == "1", "Set NBA_INTEGRATION=1; requires retained caches"
)
class HistoricalTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        from nba_trade_recommender.trade_assessment import TradeAssessmentEngine

        cls.engine = TradeAssessmentEngine("2017-02-13")

    def test_assessment_and_invalid_inputs(self):
        e = self.engine
        a = e.assess_trade("DEN", "Jusuf Nurkic", "POR", "Mason Plumlee")
        self.assertEqual(
            [(x["bpm_difference"], x["needs_alignment"], x["favorable"]) for x in a["sides"]],
            [(4.4, 1.0, True), (-4.4, -1.0, False)],
        )
        for args in [
            ("XXX", "Jusuf Nurkic", "POR", "Mason Plumlee"),
            ("DEN", "Jusuf Nurkic", "DEN", "Mason Plumlee"),
            ("DEN", "Jusuf Nurkic", "POR", "Jusuf Nurkic"),
        ]:
            with self.assertRaises(ValueError):
                e.assess_trade(*args)
        with self.assertRaises(ValueError):
            e.player_profile("not_a_player")
        with self.assertRaises(ValueError):
            e.generate_trades("DEN", top_n=True)

    def test_unlimited_order_and_end_to_end(self):
        e = self.engine
        all_trades = e.generate_trades("DEN", top_n=None)
        limited = e.generate_trades("DEN", top_n=20)
        self.assertEqual(all_trades["search_counts"]["favorable"], len(all_trades["candidates"]))
        pd.testing.assert_frame_equal(all_trades["candidates"].head(20), limited["candidates"])
        selected = all_trades["candidates"].iloc[0]
        from nba_trade_recommender.lineup_simulator import LineupSimulator

        sim = LineupSimulator(engine=e)
        for method in ["S0", "S2_role", "S1_role"]:
            result = sim.simulate_trade(
                selected.team_id,
                selected.outgoing_id,
                selected.other_team_id,
                selected.incoming_id,
                method=method,
            )
            for side in result["sides"]:
                self.assertEqual(side["status"], "supported")
                self.assertAlmostEqual(side["allocated_minutes"].sum(), 240)
                self.assertTrue(side["allocated_minutes"].between(0, 48 + 1e-8).all())
                self.assertTrue(
                    side["after_lineups"]
                    .players.map(lambda x: len(set(x)) == 5 and side["outgoing_id"] not in x)
                    .all()
                )
        integrated = e.assess_trade(
            "DEN", "Jusuf Nurkic", "POR", "Mason Plumlee", include_lineups=True
        )
        self.assertEqual(integrated["lineups"]["simulation_method"], "S2_role")


if __name__ == "__main__":
    unittest.main()
