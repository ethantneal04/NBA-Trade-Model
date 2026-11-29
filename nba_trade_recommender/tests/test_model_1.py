"""Model 1 criteria, passive imports, historical identities, and simulator handoff."""
import inspect
import os
import subprocess
import sys
import unittest

import numpy as np
import pandas as pd

from nba_trade_recommender.model_1 import (
    Model1, apply_criteria, initialize_model_1, generate_recommendations,
    assess_trade, prepare_model_2_handoff, run_historical_validation,
    elo_history, REFERENCE_IDENTITY,
)


class Model1Tests(unittest.TestCase):
    def test_boundaries_and_abstentions(self):
        cases = [(-1.5, 0., True), (-1.5-5e-11, -5e-11, True),
                 (-1.50001, 1., False), (2., -0.001, False),
                 (2., np.nan, False), (np.nan, 1., False)]
        rows = [dict(incoming_bpm=bpm, outgoing_bpm=0., bpm_difference=bpm,
                     needs_alignment=alignment) for bpm, alignment, _ in cases]
        result = apply_criteria(pd.DataFrame(rows))
        self.assertEqual(result.favorable.tolist(), [x[2] for x in cases])
        self.assertEqual(result.abstain.tolist(), [False]*4+[True, True])

    def test_import_has_no_workflow_side_effects(self):
        code = (
            "import nba_trade_recommender.trade_assessment as t; "
            "t.SnapshotData.__init__=lambda *a,**k: (_ for _ in ()).throw(AssertionError('data load')); "
            "import nba_trade_recommender.model_1; print('passive')"
        )
        result = subprocess.run([sys.executable, "-B", "-c", code], text=True,
                                capture_output=True, check=True)
        self.assertEqual(result.stdout.strip(), "passive")

    def test_default_search_is_unlimited(self):
        self.assertIsNone(inspect.signature(Model1.generate_trades).parameters["top_n"].default)
        self.assertIsNone(inspect.signature(generate_recommendations).parameters["limit"].default)

    def test_elo_ordering_zero_sum_and_neutral_venue(self):
        games = pd.DataFrame([
            dict(game_id="b", game_date=pd.Timestamp("2020-01-02"), season=2020,
                 home_team_id=1, away_team_id=2, neutral=True, pts=100, opp_pts=105),
            dict(game_id="a", game_date=pd.Timestamp("2020-01-01"), season=2020,
                 home_team_id=1, away_team_id=2, neutral=False, pts=110, opp_pts=100),
        ])
        result = elo_history(games, 60.)
        self.assertEqual(result.game_id.tolist(), ["a", "b"])
        self.assertGreater(result.probability.iloc[0], .5)
        self.assertEqual(result.venue.iloc[1], 0.)
        np.testing.assert_allclose(result.home_after+result.away_after, 3000.)
        self.assertEqual(result.home_before.iloc[1], result.home_after.iloc[0])
        with self.assertRaises(ValueError):
            elo_history(pd.concat([games, games.iloc[:1]]), 60.)

    def test_handoff_rejects_wrong_snapshot_date(self):
        class Snapshot:
            as_of_date = pd.Timestamp("2017-02-13")
        with self.assertRaises(ValueError):
            prepare_model_2_handoff(Snapshot(), {"as_of_date": "2017-02-14"})


@unittest.skipUnless(os.environ.get("NBA_INTEGRATION") == "1", "Requires retained historical caches")
class Model1HistoricalTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.model = initialize_model_1("2017-02-13", root=os.environ.get("NBA_DATA_ROOT"))

    def test_generation_assessment_and_handoff(self):
        m = self.model
        self.assertIsInstance(m.at("2017-02-14"), Model1)
        result = generate_recommendations(m, "DEN", outgoing_player="Jusuf Nurkic")
        self.assertEqual(len(result["candidates"]), result["search_counts"]["favorable"])
        self.assertGreater(len(result["candidates"]), 0)
        for row in result["candidates"].itertuples():
            side = assess_trade(m, row.team_id, row.outgoing_id, row.other_team_id, row.incoming_id)["sides"][0]
            self.assertTrue(side["favorable"])
            self.assertAlmostEqual(side["needs_alignment"], row.needs_alignment)
        selected = result["candidates"].iloc[0]
        handoff = prepare_model_2_handoff(m, selected)
        self.assertIs(handoff["context"], m)
        for side in handoff["assessment"]["sides"]:
            for field in ("incoming_profile", "outgoing_profile", "team_needs", "warnings", "recommendation_status"):
                self.assertIn(field, side)
        from nba_trade_recommender.lineup_simulator import LineupSimulator
        simulation = LineupSimulator(engine=handoff["context"]).simulate_trade(
            *handoff["simulation_args"], **handoff["simulation_kwargs"])
        self.assertEqual(simulation["simulation_method"], "S2_role")
        for side in simulation["sides"]:
            self.assertEqual(side["status"], "supported")
            self.assertAlmostEqual(side["allocated_minutes"].sum(), 240.)
            self.assertTrue(side["allocated_minutes"].between(0, 48+1e-8).all())

    def test_historical_identities_and_original_elo_endpoints(self):
        result = run_historical_validation(self.model)
        self.assertEqual(result["recommendation_identity_digest"], REFERENCE_IDENTITY)
        self.assertEqual(result["transaction_date_sides"], 48)
        summary = result["elo_validation"]
        self.assertEqual(summary.N.tolist(), [130, 99])
        self.assertEqual(summary.recommendations.tolist(), [61, 50])
        self.assertEqual(summary.actual_successes.tolist(), [62, 47])
        self.assertEqual(summary.correct.tolist(), [37, 32])
        self.assertTrue(result["observations"].elo_games.eq(20).all())
        self.assertTrue(result["observations"].elo_start_date.lt(result["observations"].trade_date).all())
        self.assertEqual(result["elo"]["home_advantage"], 100.)
        history = result["elo"]["team_games"]
        counts = []
        for row in result["observations"].itertuples():
            path = history.loc[history.team_id.eq(row.team_id)
                               & history.game_date.gt(row.elo_start_date)
                               & history.game_date.le(row.elo_end_date)]
            np.testing.assert_allclose(path.delta.sum(), row.elo_change, atol=1e-9, rtol=0)
            self.assertEqual(int(path.game_date.gt(row.trade_date).sum()), 20)
            counts.append(len(path))
        self.assertEqual(counts.count(21), 48)
        self.assertEqual(counts.count(20), 82)


if __name__ == "__main__":
    unittest.main()
