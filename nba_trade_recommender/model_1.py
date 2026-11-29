"""Model 1: historical one-for-one basketball recommendations and validation.

Importing this module performs no data loading, demonstration, or validation.
Run from the repository root: python -B -m nba_trade_recommender.model_1
External inputs stay local. All validation tables and intermediate data are
returned in memory; figures are written only when explicitly requested.
"""
from pathlib import Path
import hashlib

import numpy as np
import pandas as pd

if __package__:
    from .trade_assessment import TradeAssessmentEngine, SnapshotUnavailable
    from .preprocessing import trades as data_tools
else:
    from trade_assessment import TradeAssessmentEngine, SnapshotUnavailable
    from preprocessing import trades as data_tools


EPS = 1e-10
HOME_BASELINE_END = pd.Timestamp("2023-07-01")
INITIAL_ELO = 1500.0
ELO_K = 20.0
HOME_ADVANTAGE = 100.0
OFFSEASON_RETAIN = 0.75
# Keyed recommendations from the retained 130-side historical snapshot.
REFERENCE_IDENTITY = "086d944c4225fa45f91512198f594e91675743a5aa2913aac8c7afc8abc9efc9"
NEEDS = data_tools.FROZEN_NEEDS_SPEC


def apply_criteria(assessments):
    """The two Model 1 criteria; unknown quality/alignment always abstains."""
    f = assessments.copy()
    f["abstain_missing_bpm"] = ~np.isfinite(f[["incoming_bpm", "outgoing_bpm"]]).all(axis=1)
    f["bpm_condition"] = ~f.abstain_missing_bpm & f.bpm_difference.ge(-1.5 - EPS)
    f["needs_condition"] = np.isfinite(f.needs_alignment) & f.needs_alignment.ge(-EPS)
    f["abstain"] = f.abstain_missing_bpm | ~np.isfinite(f.needs_alignment)
    f["favorable"] = ~f.abstain & f.bpm_condition & f.needs_condition
    f["recommendation_status"] = np.where(f.abstain, "abstained", np.where(f.favorable, "recommended", "not recommended"))
    return f


class Model1(TradeAssessmentEngine):
    """Model 1 using the existing strict pre-date profiles and needs helpers."""

    model_name = "Model 1"
    minimum_bpm_difference = -1.5

    def at(self, as_of_date):
        return type(self)(as_of_date=as_of_date, data=self.data)

    def _screen_batch(self, requests):
        assessment, comparisons = super()._screen_batch(requests)
        return (apply_criteria(assessment) if len(assessment) else assessment), comparisons

    def assess_trade(self, team_a, player_a, team_b, player_b, include_lineups=False):
        result = super().assess_trade(team_a, player_a, team_b, player_b, include_lineups)
        for side in result["sides"]:
            if side["abstain"]:
                side["status"] = "abstained"
                side["favorable"] = None
            side["bpm_criterion_passes"] = side["bpm_condition"]
            side["alignment_criterion_passes"] = side["needs_condition"]
        return result

    def generate_trades(self, team, outgoing_player=None, top_n=None):
        """Return all qualifying pairs by default; a positive top_n limits display."""
        result = super().generate_trades(team, outgoing_player, top_n)
        result["model"] = self.model_name
        result["candidates"]["as_of_date"] = self.as_of_date
        return result


def initialize_model_1(as_of_date=None, root=None):
    return Model1(as_of_date=as_of_date, root=root)


def generate_recommendations(model, team, outgoing_player=None, limit=None):
    return model.generate_trades(team, outgoing_player=outgoing_player, top_n=limit)


def assess_trade(model, team, outgoing_player, trading_partner, incoming_player):
    return model.assess_trade(team, outgoing_player, trading_partner, incoming_player)


def prepare_model_2_handoff(model, selected):
    """Accept one generated candidate row or a complete bilateral assessment.

    The returned context is an in-process Model 1 snapshot, not a serialized
    fitted artifact. Stable IDs can also be used to reconstruct that snapshot.
    """
    if pd.Timestamp(selected["as_of_date"]) != model.as_of_date:
        raise ValueError("Recommendation and Model 1 snapshot dates must agree")
    if "sides" in selected:
        side = selected["sides"][0]
        other = selected["sides"][1]
        args = (side["team_id"], side["outgoing_id"], other["team_id"], side["incoming_id"])
    else:
        args = tuple(int(selected[k]) for k in ("team_id", "outgoing_id", "other_team_id", "incoming_id"))
    assessment = model.assess_trade(*args)
    return dict(model="Model 1", as_of_date=model.as_of_date,
                simulation_args=args, simulation_kwargs={"method": "preferred"},
                assessment=assessment, context=model,
                roster_basis="Observed pre-date rotation proxy; contracts unverified",
                warnings=assessment["sides"][0]["warnings"] + assessment["sides"][1]["warnings"])


def win_probability(own, opponent, venue):
    return 1.0 / (1.0 + 10.0 ** ((opponent - own - venue) / 400.0))


def elo_history(games, home_advantage):
    """Regular-season chronological Elo. Each game updates both teams once.

    Accepts only game information, never trade outcomes or recommendations.
    Whole dates are ordered first; no team plays twice on a retained date.
    """
    if games.game_id.duplicated().any():
        raise ValueError("Duplicate games in Elo input")
    games = games.sort_values(["game_date", "game_id"])
    appearances = pd.concat([
        games[["game_date", "home_team_id"]].rename(columns={"home_team_id": "team_id"}),
        games[["game_date", "away_team_id"]].rename(columns={"away_team_id": "team_id"})])
    if appearances.duplicated().any():
        raise ValueError("Multiple games per team-date require actual tipoff ordering")
    teams = set(games.home_team_id) | set(games.away_team_id)
    ratings = dict.fromkeys(teams, INITIAL_ELO)
    season = None
    rows = []
    for r in games.itertuples():
        if r.season != season:
            if season is not None:
                ratings = {t: INITIAL_ELO + OFFSEASON_RETAIN * (v - INITIAL_ELO) for t, v in ratings.items()}
            season = r.season
        h, a = int(r.home_team_id), int(r.away_team_id)
        rh, ra = ratings[h], ratings[a]
        venue = 0.0 if r.neutral else float(home_advantage)
        p = win_probability(rh, ra, venue)
        if r.pts == r.opp_pts:
            raise ValueError("Tied final NBA score")
        win = float(r.pts > r.opp_pts)
        winner_advantage = rh + venue - ra if win else ra - rh - venue
        denominator = 7.5 + 0.006 * winner_advantage
        if denominator <= 0:
            raise ValueError("Invalid margin-of-victory denominator")
        multiplier = (abs(r.pts - r.opp_pts) + 3) ** 0.8 / denominator
        delta = ELO_K * multiplier * (win - p)
        ratings[h], ratings[a] = rh + delta, ra - delta
        rows.append(dict(game_id=r.game_id, game_date=r.game_date, season=int(season),
                         home_team_id=h, away_team_id=a, neutral=bool(r.neutral),
                         home_before=rh, away_before=ra, home_after=ratings[h], away_after=ratings[a],
                         probability=p, win=win, delta=delta, venue=venue))
    return pd.DataFrame(rows)


def game_prediction_metrics(games, probabilities):
    y = games.win.to_numpy()
    p = np.asarray(probabilities)
    clipped = np.clip(p, 1e-12, 1 - 1e-12)
    return dict(games=len(y), accuracy=float(np.mean((p >= 0.5) == y)),
                Brier=float(np.mean((p - y) ** 2)),
                log_loss=float(-np.mean(y * np.log(clipped) + (1 - y) * np.log(1 - clipped))),
                predicted_home_win_rate=float(p.mean()), actual_home_win_rate=float(y.mean()),
                calibration_gap_pp=float(100 * (p.mean() - y.mean())))


def historical_elo(venue_logs):
    """Replay fixed-parameter historical Elo and its game-prediction checks."""
    games = venue_logs.loc[venue_logs.team_id.eq(venue_logs.home_team_id)].copy()
    warmup = int(games.season.min())
    home = HOME_ADVANTAGE
    history = elo_history(games, home)
    baseline_games = history.loc[history.game_date.lt(HOME_BASELINE_END) & history.season.gt(warmup)]
    home_only = float(baseline_games.loc[~baseline_games.neutral, "win"].mean())
    metrics, calibration = [], []
    for label, f in [("Full historical post-warmup", history.loc[history.season.gt(warmup)])]:
        for name, probabilities in [("Elo", f.probability),
                                    ("Home-only baseline", np.where(f.neutral, 0.5, home_only))]:
            metrics.append(dict(period=label, method=name, **game_prediction_metrics(f, probabilities)))
        binned = f.assign(bin=pd.cut(f.probability, np.linspace(0, 1, 11), include_lowest=True))
        for interval, g in binned.groupby("bin", observed=True):
            calibration.append(dict(period=label, bin=str(interval), games=len(g),
                                    predicted=g.probability.mean(), observed=g.win.mean()))
    team_rows = []
    for r in history.itertuples():
        for is_home in (True, False):
            team_rows.append(dict(game_id=r.game_id, game_date=r.game_date, season=r.season,
                team_id=r.home_team_id if is_home else r.away_team_id,
                before=r.home_before if is_home else r.away_before,
                after=r.home_after if is_home else r.away_after,
                opponent_before=r.away_before if is_home else r.home_before,
                venue=r.venue if is_home else -r.venue,
                probability=r.probability if is_home else 1 - r.probability,
                win=r.win if is_home else 1 - r.win,
                delta=r.delta if is_home else -r.delta))
    return dict(home_advantage=home, games=history, team_games=pd.DataFrame(team_rows),
                metrics=pd.DataFrame(metrics), calibration=pd.DataFrame(calibration),
                warmup_season=warmup, home_baseline=home_only)


def historical_observations(model):
    """Reconstruct eligible completed trades directly from shared source data.

    Both sides need complete strictly pre/post-date 20-game windows, prior BPM
    and >=50 prior minutes, some supported skills, and seven team benchmarks.
    Recommendations never use the post-window eligibility or participation.
    """
    events, _ = model.data.registry()
    tg, pg = model.data.team_games, model.data.player_games
    games = {k: g.sort_values(["game_date", "game_id"]) for k, g in tg.groupby(["season", "team_id"])}
    rows, windows, exclusions = [], [], []
    skills = [v[0] for v in NEEDS.values()]
    for event in events.sort_values(["trade_date", "group_id"]).itertuples():
        reason = None
        if not event.completed_validation_eligible:
            reason = "Rescinded transaction"
        elif not event.in_season:
            reason = "Offseason"
        if reason:
            exclusions.append(dict(group_id=event.group_id, reason=reason))
            continue
        season = int(model.data.ranges.loc[model.data.ranges["min"].le(event.trade_date)].index[-1])
        staged = []
        for tid, outgoing, incoming in [(event.team_a_id, event.player_a_id, event.player_b_id),
                                         (event.team_b_id, event.player_b_id, event.player_a_id)]:
            g = games[(season, tid)]
            pre = g.loc[g.game_date.lt(event.trade_date)].tail(20)
            post = g.loc[g.game_date.gt(event.trade_date)].head(20)
            staged.append((tid, outgoing, incoming, pre, post))
        if not all(len(a) == len(b) == 20 for _, _, _, a, b in staged):
            exclusions.append(dict(group_id=event.group_id, reason="Incomplete 20-game windows"))
            continue
        try:
            snapshot = model.at(event.trade_date)
            profiles = [snapshot.player_profile(pid) for pid in (event.player_a_id, event.player_b_id)]
            if not all(np.isfinite(p["BPM"]) for p in profiles):
                reason = "Unavailable prior-season BPM / 50-minute exposure"
            elif not all(np.isfinite([p[k] for k in skills]).any() for p in profiles):
                reason = "Unsupported skill profile"
            else:
                for tid, _, _, _, _ in staged:
                    snapshot.team_needs(tid)
        except SnapshotUnavailable:
            reason = "Unavailable prior-season cache / team benchmark"
        if reason:
            exclusions.append(dict(group_id=event.group_id, reason=reason))
            continue
        requests = [(event.group_id, tid, inc, out) for tid, out, inc, _, _ in staged]
        assessments, _ = snapshot._screen_batch(requests)
        for tid, outgoing, incoming, pre, post in staged:
            side = assessments.loc[assessments.team_id.eq(tid)].iloc[0].to_dict()
            minutes = pg.loc[pg.team_id.eq(tid) & pg.player_id.eq(incoming) & pg.game_id.isin(post.game_id), "minutes"].sum()
            side.update(incoming_player=model.data.names[incoming], outgoing_player=model.data.names[outgoing],
                        incoming_MPG=float(minutes / 20),
                        raw_net=data_tools.aggregate_team(post)["net_rating"] - data_tools.aggregate_team(pre)["net_rating"])
            rows.append(side)
            windows.append(dict(group_id=event.group_id, team_id=tid, trade_date=event.trade_date,
                                pre_game_ids=tuple(pre.game_id), post_game_ids=tuple(post.game_id)))
    return pd.DataFrame(rows), pd.DataFrame(windows), pd.DataFrame(exclusions)


def validation_table(observations):
    rows = []
    safe = lambda a, b: float(a / b) if b else np.nan
    for period, mask in [("Full historical", pd.Series(True, index=observations.index))]:
        for population, eligible in [("All eligible trade sides", pd.Series(True, index=observations.index)),
                                     ("Incoming player played", observations.incoming_MPG.gt(0))]:
            f = observations.loc[mask & eligible]
            for outcome in ["elo_change", "raw_net", "adjusted_net", "win_pp", "wae_pp"]:
                success = f[outcome].gt(0)
                recommended = f.favorable
                n, positives, count = len(f), int(success.sum()), int(recommended.sum())
                correct = int((success & recommended).sum())
                rows.append(dict(model="Model 1", period=period, population=population, outcome=outcome,
                    trades=int(f.group_id.nunique()), N=n, actual_successes=positives, recommendations=count,
                    correct=correct, incorrect=count-correct, missed_successes=positives-correct,
                    precision=safe(correct, count), recall=safe(correct, positives),
                    F1=safe(2*correct, count+positives), coverage=safe(count, n),
                    unconditional_success_rate=safe(positives, n),
                    precision_lift_pp=100*(safe(correct, count)-safe(positives, n)),
                    mean_recommended_change=f.loc[recommended, outcome].mean(),
                    median_recommended_change=f.loc[recommended, outcome].median()))
    return pd.DataFrame(rows)


def run_historical_validation(model=None, root=None, verify_reference=True):
    """Reproduce Model 1 validation without executing any research notebook."""
    if model is None:
        model = initialize_model_1(root=root)
    observations, windows, exclusions = historical_observations(model)
    keys = "\n".join(sorted(f"{r.group_id}|{r.team_id}" for r in observations.loc[observations.favorable].itertuples()))
    digest = hashlib.sha256(keys.encode()).hexdigest()
    if verify_reference and (len(observations) != 130 or observations.group_id.nunique() != 65 or digest != REFERENCE_IDENTITY):
        raise AssertionError("Model 1 recommendation identities differ from the retained historical snapshot")
    if observations.duplicated(["group_id", "team_id"]).any():
        raise AssertionError("Duplicate trade sides")
    venues, _ = data_tools.historical_game_venues(model.data.root, model.data.team_games)
    elo = historical_elo(venues)
    lookup = elo["team_games"].set_index(["team_id", "game_id"])
    extras = []
    for window in windows.itertuples():
        pre = lookup.loc[[(window.team_id, gid) for gid in window.pre_game_ids]]
        post = lookup.loc[[(window.team_id, gid) for gid in window.post_game_ids]]
        if len(post) != 20 or not post.game_date.gt(window.trade_date).all() or not pre.game_date.lt(window.trade_date).all():
            raise AssertionError("Invalid strictly pre/post-date windows")
        # The last strictly pre-date rating is also the rating after the final
        # pre-window game. Transaction-date updates remain in this rating path.
        start, end = float(pre.after.iloc[-1]), float(post.after.iloc[-1])
        expected_wins = win_probability(start, post.opponent_before.to_numpy(), post.venue.to_numpy()).sum()
        extras.append(dict(group_id=window.group_id, team_id=window.team_id,
            elo_change=end-start, elo_start=start, elo_end=end,
            elo_start_date=pre.game_date.iloc[-1], elo_end_date=post.game_date.iloc[-1],
            elo_games=len(post), win_pp=5*(post.win.sum()-pre.win.sum()),
            wae_pp=100*(post.win.sum()-expected_wins)/20))
    observations = observations.merge(pd.DataFrame(extras), on=["group_id", "team_id"], validate="one_to_one")
    adjusted_games, _ = data_tools.chronological_adjusted_efficiency(venues)
    adjusted = data_tools.adjusted_trade_windows(model.data.team_games, adjusted_games, windows)
    observations = observations.merge(adjusted[["group_id", "team_id", "Y2_change"]].rename(columns={"Y2_change": "adjusted_net"}),
                                      on=["group_id", "team_id"], validate="one_to_one")
    if not np.isfinite(observations[["elo_change", "raw_net", "adjusted_net", "win_pp", "wae_pp"]]).all().all():
        raise AssertionError("Missing historical outcomes")
    summary = validation_table(observations)
    same_day = sum(bool(((model.data.team_games.team_id == r.team_id) &
                        (model.data.team_games.game_date == r.trade_date)).any()) for r in windows.itertuples())
    return dict(model="Model 1", observations=observations, windows=windows, exclusions=exclusions,
                summary=summary, elo_validation=summary.loc[summary.outcome.eq("elo_change")].reset_index(drop=True),
                supplementary_validation=summary.loc[summary.outcome.ne("elo_change")].reset_index(drop=True),
                elo=elo, recommendation_identity_digest=digest, transaction_date_sides=same_day,
                cutoff=None, data_cutoff=model.data.team_games.game_date.max())


def create_validation_figures(results, directory):
    """Three compact Model 1 figures for the final README; no data exports."""
    import matplotlib
    matplotlib.use("Agg", force=True)
    import matplotlib.pyplot as plt
    from matplotlib.patches import FancyBboxPatch

    directory = Path(directory)
    directory.mkdir(parents=True, exist_ok=True)
    paths = []

    def save(fig, name):
        fig.tight_layout()
        path = directory / name
        fig.savefig(path, dpi=165, bbox_inches="tight", facecolor="white")
        plt.close(fig)
        paths.append(path)

    fig, ax = plt.subplots(figsize=(11, 4.8))
    ax.set(xlim=(-0.2, 10.1), ylim=(0, 5))
    ax.axis("off")
    boxes = [(0.1, 3.2, "Prior completed season\nIncoming BPM - outgoing BPM >= -1.5"),
             (5.2, 3.2, "Strictly pre-date player profiles\nCurrent >=100 min; otherwise prior >=50"),
             (0.1, 1.1, "Previous 20 team games\nSeven league percentiles; below 50 = deficient"),
             (5.2, 1.1, "Defined deficient-category comparisons\nMean of +1 / 0 / -1 contributions >= 0")]
    for x, y, label in boxes:
        ax.add_patch(FancyBboxPatch((x, y), 4.6, 1.1, boxstyle="round,pad=0.15", facecolor="#eef4fb", edgecolor="#34597a"))
        ax.text(x+2.3, y+0.55, label, ha="center", va="center", fontsize=10)
    ax.annotate("", xy=(7.5, 2.35), xytext=(7.5, 3.05), arrowprops={"arrowstyle": "->"})
    ax.annotate("", xy=(5.0, 1.65), xytext=(4.85, 1.65), arrowprops={"arrowstyle": "->"})
    ax.text(5, 0.25, "Model 1: both criteria pass; missing required information = abstention", ha="center", fontsize=12, fontweight="bold")
    ax.set_title("Model 1: two recommendation criteria", fontsize=15)
    save(fig, "model_1_methodology.png")

    fig, ax = plt.subplots(figsize=(8, 5))
    for period in ["Full historical"]:
        f = results["elo_validation"].loc[lambda x: x.period.eq(period)]
        x = np.arange(len(f))
        ax.bar(x-0.18, f.correct, width=0.34, label="Correct recommendations", color="#287d70")
        ax.bar(x-0.18, f.incorrect, width=0.34, bottom=f.correct, label="Incorrect recommendations", color="#cf7965")
        ax.bar(x+0.18, f.missed_successes, width=0.34, label="Successful sides missed", color="#b7b9c3")
        labels = [r.population.replace(" trade sides", "\ntrade sides").replace("player played", "player\nplayed")
                  + f"\nN={r.N}; {r.trades} trades" for r in f.itertuples()]
        ax.set_xticks(x, labels)
        ax.set_title(period)
        ax.set_ylabel("Team-side observations")
        ax.spines[["top", "right"]].set_visible(False)
    ax.legend(fontsize=8)
    fig.suptitle("Model 1: positive post-trade Elo change", fontsize=14)
    save(fig, "model_1_validation.png")

    fig, axes = plt.subplots(1, 2, figsize=(12, 4.6))
    for period, g in results["elo"]["calibration"].groupby("period"):
        axes[0].plot(g.predicted, g.observed, "o-", label=period)
    axes[0].plot([0, 1], [0, 1], "k--", linewidth=1)
    axes[0].set(xlabel="Predicted home win probability", ylabel="Observed home win fraction", title="Fixed Elo: probability reliability", xlim=(0, 1), ylim=(0, 1))
    axes[0].legend(fontsize=8)
    example = results["observations"].sort_values(["trade_date", "group_id", "team_id"]).iloc[0]
    history = results["elo"]["team_games"]
    path = history.loc[history.team_id.eq(example.team_id)
                       & history.game_date.gt(example.elo_start_date)
                       & history.game_date.le(example.elo_end_date)].sort_values(["game_date", "game_id"])
    values = np.r_[example.elo_start, path.after.to_numpy()]
    axes[1].plot(np.arange(len(values)), values, "o-", markersize=3, color="#34597a")
    axes[1].axhline(values[0], color="gray", linestyle="--", linewidth=1)
    for i, date in enumerate(path.game_date, start=1):
        if date == example.trade_date:
            axes[1].axvline(i, color="#cf7965", linestyle=":", label="Transaction-date game")
            axes[1].legend(fontsize=8)
    exchange = example.incoming_player.split()[-1] + " for " + example.outgoing_player.split()[-1]
    axes[1].set(xlabel="Game updates since strictly pre-trade rating", ylabel="Team Elo", title=f"{exchange}: {example.trade_date.date()}\nThrough 20th post-date game; change {values[-1]-values[0]:+.1f}")
    axes[1].set_xticks(sorted(set([0, 5, 10, 15, len(path)])))
    save(fig, "model_1_elo.png")
    return paths


def main():
    import argparse
    import sys
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    parser = argparse.ArgumentParser(description="Model 1 recommendation demonstration and historical validation")
    parser.add_argument("--root", type=Path, help="Existing local data root")
    parser.add_argument("--figures", type=Path, help="Optionally write the three documentation figures")
    args = parser.parse_args()
    model = initialize_model_1("2017-02-13", root=args.root)
    recommendations = generate_recommendations(model, "DEN")
    print("Model 1: Denver, 2017-02-13")
    print(recommendations["search_counts"])
    columns = ["outgoing_player", "incoming_player", "bpm_difference", "needs_alignment", "counterparty_favorable"]
    print(recommendations["candidates"][columns].head().to_string(index=False))
    print("Reproducing Model 1 historical validation...", flush=True)
    results = run_historical_validation(model)
    print("Elo home advantage:", results["elo"]["home_advantage"])
    print(results["elo"]["metrics"].to_string(index=False, float_format=lambda x: f"{x:.4f}"))
    counts = ["period", "population", "N", "actual_successes", "recommendations", "correct", "incorrect", "missed_successes"]
    rates = ["period", "population", "precision", "recall", "F1", "coverage", "unconditional_success_rate", "precision_lift_pp"]
    print("Model 1: Elo validation counts")
    print(results["elo_validation"][counts].to_string(index=False))
    print("Model 1: Elo validation rates (fractions; lift in percentage points)")
    print(results["elo_validation"][rates].to_string(index=False, float_format=lambda x: f"{x:.3f}"))
    print(results["elo_validation"][["period", "population", "mean_recommended_change", "median_recommended_change"]].to_string(index=False, float_format=lambda x: f"{x:.2f}"))
    print("Supplementary outcomes:")
    columns = ["period", "population", "outcome", "N", "recommendations", "correct", "precision", "recall"]
    print(results["supplementary_validation"][columns].to_string(index=False, float_format=lambda x: f"{x:.3f}"))
    if args.figures:
        print(create_validation_figures(results, args.figures))


if __name__ == "__main__":
    main()
