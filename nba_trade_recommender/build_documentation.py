"""Rebuild figures/README using real local outputs and relevant retained validation only.
No collection, fitting, model search or notebook modification. Run from any cwd.
"""
import sys, os, time, json, hashlib
from pathlib import Path

sys.dont_write_bytecode = True
PROJECT = Path(__file__).resolve().parent
ROOT = PROJECT.parent
sys.path.insert(0, str(ROOT))
import numpy as np, pandas as pd, nbformat
import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
from IPython.utils.capture import capture_output
from nba_trade_recommender.trade_assessment import TradeAssessmentEngine
from nba_trade_recommender.lineup_simulator import LineupSimulator

B = "#2468a0"
G = "#777777"
O = "#bc5b32"
GREEN = "#238563"


def md(f):
    return f.to_markdown(index=False, floatfmt=".3f")



def consolidated_validation(doc=None):
    """Render final validation from saved outputs only; never execute research cells."""
    from io import StringIO

    doc = doc or nbformat.read(PROJECT / "historical_trade_evaluation.ipynb", 4)

    def saved(tag):
        matches = [
            line.split(tag, 1)[1]
            for cell in doc.cells
            for output in cell.get("outputs", [])
            if output.output_type == "stream"
            for line in output.text.splitlines()
            if line.startswith(tag)
        ]
        if len(matches) != 1:
            raise ValueError(f"Expected one retained validation record: {tag}")
        return json.loads(matches[0])

    corrected = saved("BACKEND_VALIDATION_CORRECTED_RESULTS_JSON ")
    screen = {r["outcome"]: r for r in corrected["screening"]}
    screening = saved("BACKEND_COMPARISON_PART_A_JSON ")["screening"]
    recent = next(r for r in screening if r["method"] == "N0_Q0" and r.get("scope") == "More recent" and r["policy"] == "Natural")
    prior = saved("INCOMING_MINUTES_FINAL_JSON ")
    result = saved("ROLE_ALLOCATION_RESULT_JSON ")
    accuracy = {(r["panel"], r["method"]): r for r in result["accuracy"]}
    config = {r["method"]: r for r in result["config"]}
    composition = {r["attribute"]: r for r in result["composition"]}
    team = saved("TEAM_FORECASTING_RESULTS_JSON ")
    forecast = {(r["scale"], r["model"]): r for r in team["accuracy"] if r["panel"] == "context"}
    union_mae = {r["scenario"]: r["roster_player_MAE"] for r in prior["table3"]}
    # The alternative's union-player MAE was retained in the printed four-decimal table.
    tables = [
        f for output in doc.cells[123].get("outputs", [])
        if "text/html" in output.get("data", {})
        for f in pd.read_html(StringIO(output.data["text/html"]))
        if {"scenario", "roster_player_MAE", "incoming_MAE"}.issubset(f.columns)
    ]
    if len(tables) != 1:
        raise ValueError("Cannot identify the retained common-population allocation table")
    printed = tables[0].set_index("scenario")
    assert set(printed.index) == {"S0", "S2_role", "S1_role"} and printed.N.eq(98).all()
    union_mae["S1_role"] = float(printed.loc["S1_role", "roster_player_MAE"])
    for method in printed.index:
        r = accuracy[("Full", method)]
        assert r["N"] == 98 and r["events"] == 49
        assert abs(float(printed.loc[method, "incoming_MAE"]) - r["incoming_MAE"]) < 0.000051
    for r in prior["table3"]:
        assert abs(r["incoming_MAE"] - accuracy[("Full", r["scenario"])]["incoming_MAE"]) < 1e-10
    assert screen["Y0"]["events"] == 65 and screen["Y0"]["team_sides"] == 130
    assert screen["Y0"]["favorable_assessments"] == 36

    rows = []
    last_group = None

    def row(group, objective, metric, baseline, preferred, alternative, improvement, sample, interpretation):
        nonlocal last_group
        label = f"**{group}**" if group != last_group else ""
        last_group = group
        rows.append([label, objective, metric, baseline, preferred, alternative, improvement, sample, interpretation])

    def reduction(baseline, preferred):
        return f"{100 * (baseline - preferred) / baseline:+.2f}%"

    def ci(r, key, percent=False):
        factor = 100 if percent else 1
        digits = 1 if percent else 3
        return f"[{factor*r[key+'_component_lo']:.{digits}f}, {factor*r[key+'_component_hi']:.{digits}f}]"

    group = "Model 1: Trade recommendation"
    for scale, label in [("Y0", "Raw"), ("Y2", "Opponent/venue-adjusted")]:
        r = screen[scale]
        row(group, f"{label} post-trade improvement", "Positive NetRtg change rate \u2191",
            f"All: {100*r['unconditional_improvement_rate']:.1f}%",
            f"M0: {100*r['favorable_improvement_rate']:.1f}% ({r['positive_favorable_assessments']}/36); CI {ci(r, 'favorable_improvement_rate', True)}%",
            f"Nonfavorable: {100*r['nonfavorable_improvement_rate']:.1f}%",
            f"{100*r['improvement_advantage_unconditional']:+.1f} pp; CI {ci(r, 'improvement_advantage_unconditional', True)} pp",
            "65 trades / 130 sides; 36 favorable", "Association; advantage interval includes zero")
    for scale, label in [("Y0", "Raw"), ("Y2", "Adjusted")]:
        r = screen[scale]
        row(group, f"{label} observed team change", "Mean NetRtg change \u2191 (points/100 possessions)",
            f"All: {r['mean_all_net_change']:+.3f}",
            f"M0: {r['mean_favorable_net_change']:+.3f}; CI {ci(r, 'mean_favorable_net_change')}",
            f"Nonfavorable: {r['mean_nonfavorable_net_change']:+.3f}",
            f"{r['mean_favorable_net_change']-r['mean_all_net_change']:+.3f} vs all; {r['mean_net_advantage_nonfavorable']:+.3f} vs nonfavorable (CI {ci(r, 'mean_net_advantage_nonfavorable')})",
            "36 favorable / 94 nonfavorable", "Mean differences are not causal trade effects")
    r = screen["Y0"]
    row(group, "How often M0 favors a side", "Recommendation coverage (descriptive)", "130 eligible sides",
        f"36/130 = {100*r['recommendation_coverage']:.1f}%; CI {ci(r, 'recommendation_coverage', True)}%",
        "94 not favorable; includes 4 abstentions", "Not an accuracy gain", "65 trades / 130 sides", "Coverage is selectivity, not probability of success")
    for scale, label in [("Y0", "Raw"), ("Y2", "Adjusted")]:
        row(group, f"{label} improvement after chronological cutoff", "Positive NetRtg change rate \u2191",
            f"All test sides: {100*recent[scale+'_unconditional_improvement_rate']:.1f}%",
            f"M0: {100*recent[scale+'_favorable_improvement_rate']:.1f}% ({int(recent[scale+'_successful'])}/11)",
            f"Nonfavorable: {100*recent[scale+'_nonfavorable_improvement_rate']:.1f}%",
            f"{100*recent[scale+'_improvement_advantage_unconditional']:+.1f} pp",
            "18 trades / 36 sides; 11 favorable", "Weaker result; CI unavailable with only 4 components")

    group = "Model 2: Player playing-time prediction"
    full = {m: accuracy[("Full", m)] for m in ["S0", "S2_role", "S1_role"]}
    paired = next(r for r in result["paired"] if r["panel"] == "Full" and r["metric"] == "incoming_abs_error")
    for key, label in [("incoming_MAE", "MAE \u2193"), ("incoming_RMSE", "RMSE \u2193"), ("MedAE", "Median absolute error \u2193"), ("bias", "Prediction bias (zero best)")]:
        diagnostic = ("S1 gain vs preferred: " + f"{paired['gain']:.3f}; 95% CI [{paired['lo']:.3f}, {paired['hi']:.3f}] MPG") if key == "incoming_MAE" else "Positive bias means overestimated minutes" if key == "bias" else "Lower incoming-player error"
        row(group, "Incoming player's next-20-game MPG", f"{label} (MPG)", f"S0: {full['S0'][key]:.4f}",
            f"S2_role: {full['S2_role'][key]:.4f}", f"S1_role: {full['S1_role'][key]:.4f}",
            reduction(full['S0'][key], full['S2_role'][key]) if key != "bias" else "Signed diagnostic; no error reduction claimed",
            "98 matched sides / 49 trades", diagnostic)
    for panel, short in [("Earlier validation", "Earlier validation"), ("Chronological test", "Chronological test")]:
        f = {m: accuracy[(panel, m)] for m in full}
        for key, metric in [("incoming_MAE", "MAE"), ("incoming_RMSE", "RMSE")]:
            row(group, f"Incoming MPG: {short.lower()}", f"{metric} \u2193 (MPG)", f"S0: {f['S0'][key]:.4f}",
                f"S2_role: {f['S2_role'][key]:.4f}", f"S1_role: {f['S1_role'][key]:.4f}", reduction(f['S0'][key], f['S2_role'][key]),
                f"{f['S0']['N']} sides / {f['S0']['events']} trades / {f['S0']['components']} components",
                "S1 misses the 5% MAE adoption gate" if panel == "Earlier validation" else "Test uncertainty unavailable with 4 components")

    group = "Model 2: Overall rotation prediction"
    for key, label, unit in [("retained_MAE", "Retained-player MPG", "MPG"), ("total_error", "Union of predicted and actual players", "sum absolute MPG errors")]:
        row(group, label, f"{'MAE' if key=='retained_MAE' else 'Total allocation error'} \u2193 ({unit})",
            f"S0: {full['S0'][key]:.4f}", f"S2_role: {full['S2_role'][key]:.4f}", f"S1_role: {full['S1_role'][key]:.4f}",
            reduction(full['S0'][key], full['S2_role'][key]), "98 matched sides / 49 trades",
            "Slight deterioration" if key == "retained_MAE" else "Modest overall gain; S1 worsens versus preferred")
    row(group, "Average per-player allocation error within each side", "Mean player allocation MAE \u2193 (MPG)",
        f"S0: {union_mae['S0']:.4f}", f"S2_role: {union_mae['S2_role']:.4f}", f"S1_role: {union_mae['S1_role']:.4f}",
        reduction(union_mae['S0'], union_mae['S2_role']), "98 matched sides / 49 trades", "Union-player MAE, then averaged over sides")
    row(group, "All player-minute allocations", "Pooled player Pearson correlation \u2191", f"S0: {full['S0']['player_correlation']:.4f}",
        f"S2_role: {full['S2_role']['player_correlation']:.4f}", f"S1_role: {full['S1_role']['player_correlation']:.4f}",
        f"{full['S2_role']['player_correlation']-full['S0']['player_correlation']:+.4f}", "98 sides; pooled player records", "Association, not lineup identity accuracy")
    for key, label in [("overlap", "Actual lineup identity coverage \u2191"), ("exact_core", "Exact four-teammate replacement coverage \u2191")]:
        row(group, "Predict actual five-player combinations", label,
            f"S0: {100*config['S0'][key]:.2f}%", f"S2_role: {100*config['S2_role'][key]:.2f}%", f"S1_role: {100*config['S1_role'][key]:.2f}%",
            f"{100*(config['S2_role'][key]-config['S0'][key]):+.2f} pp", "98 matched sides / 49 trades", "Coverage worsens; exact-core restricts original affected identities" if key == "exact_core" else "Actual minutes on simulated identities; coverage worsens")
    row(group, "Distribution of exposure across lineup identities", "Lineup total-variation distance \u2193 (0-1)",
        f"S0: {config['S0']['TV']:.5f}", f"S2_role: {config['S2_role']['TV']:.5f}", f"S1_role: {config['S1_role']['TV']:.5f}",
        reduction(config['S0']['TV'], config['S2_role']['TV']), "98 matched sides / 49 trades", "Half the summed absolute lineup-share difference; worsens")
    for panel in ["Earlier validation", "Chronological test"]:
        f = {m: accuracy[(panel, m)] for m in full}
        row(group, f"Total allocation: {panel.lower()}", "Total allocation error \u2193 (sum absolute MPG errors)",
            f"S0: {f['S0']['total_error']:.4f}", f"S2_role: {f['S2_role']['total_error']:.4f}", f"S1_role: {f['S1_role']['total_error']:.4f}",
            reduction(f['S0']['total_error'], f['S2_role']['total_error']), f"{f['S0']['N']} matched sides",
            "S1 worsens 2.09% vs preferred; fails 2% loss limit" if panel == "Earlier validation" else "S1 worsens vs preferred; only 4 components")

    group = "Model 2: Lineup composition prediction"
    definitions = [
        ("mean_fg3a36", "Mean player three-point attempts/36", "3PA/36"),
        ("lineup_three_point_pct", "Attempt-weighted pooled three-point accuracy", "pp"),
        ("lineup_ts", "Pooled points / pooled true-shooting denominator", "pp"),
        ("mean_ast36", "Mean player assists/36", "assists/36"),
        ("mean_tov36", "Mean player turnovers/36", "turnovers/36"),
        ("mean_oreb36", "Mean player offensive rebounds/36", "rebounds/36"),
        ("mean_dreb36", "Mean player defensive rebounds/36", "rebounds/36"),
        ("scoring_hhi", "sum(PTS36 squared) / squared sum(PTS36)", "HHI, unitless"),
        ("THREE_PAR_rank1", "Lowest player 3PA/FGA among five players", "pp"),
        ("THREE_PAR_rank5", "Highest player 3PA/FGA among five players", "pp"),
        ("ast36_rank1", "Lowest player assists/36 among five players", "assists/36"),
        ("ast36_rank5", "Highest player assists/36 among five players", "assists/36"),
        ("mean_BPM", "Mean player BPM (separate sparse comparison)", "BPM points"),
    ]
    for name, definition, unit in definitions:
        r = composition[name]
        assert r["N"] == (3 if name == "mean_BPM" else 59)
        digits = 6 if name == "scoring_hhi" else 5
        row(group, definition, f"`{name}` MAE \u2193 ({unit})", f"S0: {r['S0_MAE']:.{digits}f}",
            f"S2_role: {r['S2_role_MAE']:.{digits}f}", f"S1_role: {r['S1_role_MAE']:.{digits}f}",
            reduction(r['S0_MAE'], r['S2_role_MAE']), f"{r['N']} matched sides; >=90% coverage",
            f"No-change MAE: {r['no_change_MAE']:.{digits}f}" + ("; too sparse to generalize" if name == "mean_BPM" else "; S2 worse than no change" if r['S2_role_MAE'] > r['no_change_MAE'] else ""))

    group = "Separate team forecasting reference"
    for scale in ["adjusted", "raw"]:
        for metric in ["MAE", "RMSE", "R2"]:
            b, m = forecast[(scale, "B0")], forecast[(scale, "B2")]
            assert b["N"] == m["N"] == 27
            row(group, f"Next-20-game {scale} team NetRtg", f"{metric} {'(higher)' if metric=='R2' else '(lower)'}" + (" (NetRtg points)" if metric != "R2" else ""),
                f"Persistence: {b[metric]:.4f}", f"B2: {m[metric]:.4f}", "Not applicable",
                f"{m[metric]-b[metric]:+.4f} R-squared" if metric == "R2" else reduction(b[metric], m[metric]),
                "103 training / 27 test windows", "Supplementary stable-window research; not a trade score")

    header = ["Model", "Evaluation objective", "Metric", "Baseline", "Preferred model", "Alternative model", "Improvement over baseline", "Sample size", "Interpretation"]
    table = "| " + " | ".join(header) + " |\n|" + "|".join(["---"]*len(header)) + "|\n"
    table += "\n".join("| " + " | ".join(c.replace("|", "&#124;") for c in r) + " |" for r in rows)
    introduction = """## Validation: capability and limits

One table consolidates the final M0 screening rule, preferred `S2_role` simulator, optional `S1_role` simulator and separate B2 research reference. `S0` is the original fixed-rotation simulator. All values below come from retained evaluation outputs; no models were refitted.

**Populations and timing.** The recommender uses **65 completed in-season one-for-one trades / 130 team sides / 36 favorable assessments**, excluding the rescinded Bol-McGruder exchange. Simulator comparisons use the same **49 trades / 98 sides / 17 dependency components** for all three methods. Primary composition rows use **59 identical evaluable sides per attribute**, with finite levels and changes and at least 90% exposure coverage; sparse BPM has only three. Player profiles freeze before each trade. Outcomes use strict same-season 20-game before/after windows. The chronological cutoff is **July 1, 2023**, with earlier training labels required to mature before it. Earlier-validation and test subsets are reported separately, not pooled as independent tests.

**Reading the table.** Lower error is better; higher coverage, correlation and R-squared is better. MAE is the average absolute mistake; RMSE penalizes large mistakes more heavily. Bias is mean(predicted - actual), so positive values indicate overestimation. R-squared is 1 minus squared prediction error divided by squared deviations from the observed test mean; negative values are worse than that constant-mean reference. Pearson correlation measures linear association, not error magnitude. Total allocation error sums absolute MPG errors across the union of predicted and observed players, then averages over sides; it is not unique minutes reassigned. Composition MAE compares predicted and observed *changes* in personnel attributes using the same frozen player profiles, not realized future shooting. Attributes are calculated within five-player lineups, then exposure-weighted over the rotation. The no-change comparison predicts zero change in composition. Their incompatible units are never averaged.

**Comparisons and uncertainty.** Error reduction is `100 * (baseline - preferred) / baseline`; negative values indicate deterioration. Rate/coverage differences use percentage points (pp), and R-squared/correlation differences use their native scale. M0's baseline and nonfavorable columns describe subsets of the same eligible historical population, not alternative fitted models; the alternative column elsewhere is `S1_role`. M0 intervals are retained 95% component-bootstrap intervals (2,000 resamples), accounting for shared team-window outcomes. Chronological intervals are **unavailable**, not zero: only four broad components remain. Full-cohort simulator intervals are conditional historical comparisons.

"""
    interpretation = """

**Interpretation.** M0 has a modest positive historical association: favorable assessments outperform unconditional and nonfavorable averages, but the uncertainty intervals include no advantage. The weaker chronological results do not establish reliable future or causal trade improvement. `S2_role` substantially reduces incoming-player MAE/RMSE versus `S0` (29.8%/30.7%); overall allocation improvements are modest (1.95% total error, 2.06% mean player MAE), while retained-player error and exact lineup coverage worsen slightly. All 12 primary composition errors fall versus `S0`, but offensive-rebounding error remains worse than predicting no change.

`S1_role` improves incoming-player errors further, but its earlier-validation MAE gain over `S2_role` is only 2.2%, below the frozen 5% adoption gate, and its earlier total allocation error worsens 2.09%, exceeding the 2% loss limit. It also worsens retained-player accuracy and lineup identity coverage. Therefore **retain `S2_role`; keep `S1_role` optional**. The incoming-player gain's full-cohort paired interval includes zero. No side in the common cohort required a material target constraint or fallback; the maximum target/achieved discrepancy is numerical precision (2.14e-14 MPG), so historical material-constraint behavior is unverified.

B2 is a separately selected fixed-ridge team-history forecast (recent, season-to-date and trajectory information), evaluated on recorded-stable windows: 103 training and 27 test observations. Its 22 nominal test components collapse to only three broader shared-game components; broader shared-game and season intervals were withheld, while conditional component intervals remain in the notebook. It is **not part of M0 or a causal trade-impact predictor**, and selecting windows with no recorded personnel moves does not establish transport to trade teams. Nonrandom transactions, shared games, other roster changes, source vintages and repeated examination mean none of these results provides independent prospective or causal validation.

**Evidence and recoverability.** Values are read from the saved corrected screening, simulator and team-forecast records in [the historical evaluation notebook](historical_trade_evaluation.ipynb), cross-checked against the prior final simulator output and [research summary](research_summary.md). The alternative's mean player-allocation MAE, **7.0949 MPG**, is recovered from its saved four-decimal display; greater precision is unavailable. No requested point estimate is missing. Chronological uncertainty intervals and independent prospective/causal validation remain unavailable; no new intervals or experiments were calculated.

![Retained prediction diagnostics: signed errors and observed outcomes](assets/figures/predictions.png)
"""
    return introduction + table + interpretation


def main():
    os.chdir(ROOT)
    start = time.perf_counter()
    e = TradeAssessmentEngine("2017-02-13", root=ROOT)
    cold = time.perf_counter() - start
    start = time.perf_counter()
    gen = e.generate_trades("DEN", top_n=None)
    generation = time.perf_counter() - start
    c = gen["candidates"]
    limited = e.generate_trades("DEN", top_n=20)
    pd.testing.assert_frame_equal(c.head(20), limited["candidates"])
    legacy = limited["candidates"].drop(
        columns=["rank", "addressed_weaknesses", "worsened_weaknesses", "data_coverage"]
    )
    assert (
        hashlib.sha256(legacy.to_json(orient="split", double_precision=12).encode()).hexdigest()
        == "c4c6ba2046f553356d3faf958feb0eea6733c022636e99b62b9c0bc75b2ff927"
    )
    narrow = e.generate_trades("DEN", outgoing_player="Jusuf Nurkic", top_n=None)
    sim = LineupSimulator(engine=e)
    selected = c.iloc[0]
    args = (selected.team_id, selected.outgoing_id, selected.other_team_id, selected.incoming_id)
    ex = e.assess_trade(*args)
    selected_sim = sim.simulate_trade(*args, method="preferred")
    assert all(s["status"] == "supported" for s in selected_sim["sides"])
    assess = e.assess_trade("DEN", "Jusuf Nurkic", "POR", "Mason Plumlee", include_lineups=True)
    sc = {
        m: sim.simulate_trade("DEN", "Jusuf Nurkic", "POR", "Mason Plumlee", method=m)["sides"][0]
        for m in ["S0", "S2_role", "S1_role"]
    }
    side = sc["S2_role"]
    needs = e.team_needs("DEN")
    cat = assess["category_comparisons"].loc[lambda f: f.team_id.eq(1610612743)]
    assert [
        (s["bpm_difference"], s["needs_alignment"], s["favorable"]) for s in assess["sides"]
    ] == [(4.4, 1.0, True), (-4.4, -1.0, False)]
    start = time.perf_counter()
    sim.simulate_trade(*args, method="preferred")
    warm = time.perf_counter() - start
    print(
        "Executed unlimited-generation quick start, old ordering hash and worked example; replaying relevant validation...",
        flush=True,
    )
    doc = nbformat.read(PROJECT / "historical_trade_evaluation.ipynb", 4)
    digest = hashlib.sha256(
        (PROJECT / "historical_trade_evaluation.ipynb").read_bytes()
    ).hexdigest()
    ns = {}
    with capture_output():
        exec(doc.cells[123].source, ns)
        exec(doc.cells[124].source, ns)
    assert (
        hashlib.sha256((PROJECT / "historical_trade_evaluation.ipynb").read_bytes()).hexdigest()
        == digest
    )
    full = ns["accuracy12b"].loc[lambda f: f.panel.eq("Full")]
    comp = ns["primary12b"]
    alloc = ns["allocation12a"]
    rules = ns["tp11a"]
    data = ns["data11a"]
    from threadpoolctl import threadpool_limits

    with threadpool_limits(limits=1):
        v, _ = rules.historical_game_venues(ROOT, data.team_games)
        ratings, _ = rules.chronological_adjusted_efficiency(v)
    outcomes = rules.adjusted_trade_windows(
        data.team_games,
        ratings,
        ns["windows11a"].loc[lambda f: f.group_id.isin(ns["original_ids11a"])],
    ).merge(pd.DataFrame(ns["screenrows12a"]), on=["group_id", "team_id"], validate="one_to_one")
    assert (
        len(outcomes) == 130
        and outcomes.favorable.sum() == 36
        and outcomes.loc[outcomes.favorable, "Y0_change"].gt(0).sum() == 21
        and outcomes.loc[outcomes.favorable, "Y2_change"].gt(0).sum() == 19
    )
    figs = PROJECT / "assets/figures"
    figs.mkdir(parents=True, exist_ok=True)

    def save(fig, name):
        fig.tight_layout()
        fig.savefig(figs / (name + ".png"), dpi=145, bbox_inches="tight")
        plt.close(fig)

    fig, axes = plt.subplots(2, 2, figsize=(12, 8))
    a = axes.ravel()
    a[0].barh(needs.metric, needs.percentile, color=[O if x else G for x in needs.weakness])
    a[0].axvline(50, color="black", ls="--")
    a[0].set(
        xlim=(0, 100),
        title="Denver pre2017-02-13: higher percentile=stronger",
        xlabel="Favorable-direction league percentile",
    )
    a[1].bar(
        ["Nurkic", "Plumlee"],
        [assess["sides"][0]["outgoing_bpm"], assess["sides"][0]["incoming_bpm"]],
        color=[G, B],
    )
    a[1].axhline(0, color="black")
    a[1].set(title="Prior BPM difference +4.4", ylabel="Points/100 possessions")
    a[2].barh(
        cat.attribute,
        np.where(cat.used_in_alignment, cat.signed_direction, 0),
        color=[GREEN if x else G for x in cat.used_in_alignment],
    )
    a[2].set(
        title="Weakness signs; excluded categories shown as zero",
        xlabel="Signed contribution; turnovers reversed",
    )
    counts = gen["search_counts"]
    a[3].barh(list(counts), list(counts.values()), color=B)
    a[3].set(
        title="Actual team-wide candidate funnel",
        xlabel="Player combinations / returned candidates",
    )
    save(fig, "screening")
    fig, axes = plt.subplots(2, 4, figsize=(13, 6))
    a = axes.ravel()
    for ax, r in zip(a, cat.itertuples()):
        ax.bar(["Outgoing", "Incoming"], [r.outgoing, r.incoming], color=[G, B])
        ax.set(title=r.statistic, ylabel="Native units")
    a[-1].axis("off")
    save(fig, "skills")
    rot = side["rotation_allocation_changes"].copy()
    rot["name"] = rot.player_id.map(e.data.names)
    fig, axes = plt.subplots(2, 2, figsize=(14, 10))
    a = axes.ravel()
    idx = np.arange(len(rot))
    a[0].barh(idx - 0.2, rot.original_minutes, 0.4, color=G, label="Before")
    a[0].barh(idx + 0.2, rot.simulated_minutes, 0.4, color=B, label="After")
    a[0].set_yticks(idx, rot.name)
    a[0].legend()
    a[0].set(title="Complete rotation:240 minutes before/after", xlabel="Regulation-equivalent MPG")
    a[1].barh(rot.name, rot.change, color=[GREEN if x > 0 else O for x in rot.change])
    a[1].set(title="Minute changes sum to zero", xlabel="Change in MPG")
    dist = side.get("role_distances", {})
    a[2].barh([e.data.names[x] for x in dist], list(dist.values()), color=B)
    a[2].set(title="Role distance: lower means closer", xlabel="IQR-scaled Euclidean distance")
    a[3].bar(list(sc), [s["target_minutes"] for s in sc.values()], color=[G, B, O])
    a[3].set(title="Incoming targets; all achieved here", ylabel="MPG")
    save(fig, "rotation")
    top = side["before_lineups"].nlargest(5, "minute_share")
    fig, ax = plt.subplots(figsize=(12, 5))
    ax.barh(
        [" / ".join(e.data.names[p] for p in line) for line in top.players],
        100 * top.minute_share,
        color=G,
    )
    ax.set(title="Five most-used lineups, not the entire rotation", xlabel="Exposure (%)")
    save(fig, "lineups")
    keys = [
        "mean_fg3a36",
        "lineup_three_point_pct",
        "lineup_ts",
        "mean_ast36",
        "mean_tov36",
        "mean_oreb36",
        "mean_dreb36",
        "scoring_hhi",
    ]
    attrs = side["attributes"].set_index("attribute")
    fig, axes = plt.subplots(2, 4, figsize=(13, 6))
    for ax, k in zip(axes.ravel(), keys):
        r = attrs.loc[k]
        ax.bar(["Before", "After"], [r.before_paired_mean, r.after_paired_mean], color=[G, B])
        ax.set(title=k, ylabel="Native units")
        ax.text(
            0.02,
            0.98,
            f"Coverage {r.absolute_paired_coverage:.1%}",
            transform=ax.transAxes,
            va="top",
            fontsize=8,
        )
    save(fig, "composition")
    fig, axes = plt.subplots(2, 2, figsize=(11, 7))
    a = axes.ravel()
    actual = [30, 20, 10]
    pred = [26, 24, 12]
    a[0].scatter(actual, range(3), color=G, label="Actual")
    a[0].scatter(pred, range(3), color=B, label="Predicted")
    for i in range(3):
        a[0].plot([actual[i], pred[i]], [i, i], color=O)
    a[0].legend()
    a[0].set(title="Illustrative MAE=(4+4+2)/3=3.33MPG", xlabel="MPG")
    a[1].bar(["Errors[2,2,2]", "Errors[0,0,6]"], [2, np.sqrt(12)], color=[G, B])
    a[1].set(title="Illustrative equal MAE=2, unequal RMSE", ylabel="RMSE")
    a[2].plot(range(1, 6), [0, 0, 0, 0, 10], "o-", label="Concentrated")
    a[2].plot(range(1, 6), [2] * 5, "o-", label="Distributed")
    a[2].legend()
    a[2].set(
        title="Illustrative equal mean=2, unequal ranks", xlabel="Player rank", ylabel="Assists/36"
    )
    a[3].bar(["Mean accuracy", "Pooled accuracy"], [0.5, 0.26], color=[G, B])
    a[3].set(title="Illustrative:1 attempt at80%,9 at20%", ylabel="Three-point fraction")
    save(fig, "education")
    fig, axes = plt.subplots(2, 2, figsize=(11, 7))
    a = axes.ravel()
    x = np.arange(2)
    a[0].bar(x - 0.15, [65 / 130, 59 / 130], 0.3, color=G, label="All130")
    a[0].bar(x + 0.15, [21 / 36, 19 / 36], 0.3, color=B, label="Favorable36")
    a[0].set_xticks(x, ["Raw", "Adjusted"])
    a[0].legend()
    a[0].set(ylim=(0, 1), title="Observed associations, not probabilities")
    a[1].bar(full.method, full.incoming_MAE, color=[G, O, B])
    a[1].set(title="Incoming MAE; lower is better", ylabel="MPG")
    a[2].bar(full.method, full.total_error, color=[G, O, B])
    a[2].set(title="Total allocation error; lower is better", ylabel="Sum of player-MPG errors")
    cfg = ns["config12b"]
    a[3].bar(cfg.index, 100 * cfg.overlap, color=[G, O, B])
    a[3].set(title="Exact lineup overlap remains low", ylabel="% actual exposure")
    save(fig, "validation")
    fig, axes = plt.subplots(2, 2, figsize=(11, 8))
    a = axes.ravel()
    for ax, m in zip(a, ["S2_role", "S1_role"]):
        g = alloc.loc[alloc.scenario.eq(m)]
        ax.scatter(g.achieved - g.incoming_error, g.achieved, s=14, alpha=0.6, color=B)
        ax.plot([0, 48], [0, 48], "k--")
        ax.set(title=m + ":N98", xlabel="Actual incoming MPG", ylabel="Simulated MPG")
    g = alloc.loc[alloc.scenario.eq("S2_role")]
    a[2].hist(g.incoming_error, bins=18, color=B)
    a[2].axvline(0, color="black")
    a[2].axvline(g.incoming_error.mean(), color=O, ls="--")
    a[2].set(title=f"Prediction - actual: bias {g.incoming_error.mean():+.3f}", xlabel="Error in MPG")
    for flag, label in [(True, "Favorable"), (False, "Nonfavorable")]:
        a[3].hist(
            outcomes.loc[outcomes.favorable.eq(flag), "Y2_change"], bins=14, alpha=0.5, label=label
        )
    a[3].legend()
    a[3].set(
        title="Observed adjusted changes overlap", xlabel="Post minus pre points/100possessions"
    )
    save(fig, "predictions")
    ccomp = comp.loc[comp.attribute.ne("mean_BPM")]
    gain = 100 * (1 - ccomp.S2_role_MAE / ccomp.S0_MAE)
    fig, ax = plt.subplots(figsize=(10, 6))
    ax.barh(ccomp.attribute, gain, color=[GREEN if x > 0 else O for x in gain])
    ax.axvline(0, color="black")
    ax.set(
        title="Preferred composition MAE improvement vs S0; same59 sides",
        xlabel="Relative reduction (%)",
    )
    save(fig, "composition_errors")
    write(
        e, gen, narrow, assess, side, sc, needs, cat, full, comp, outcomes, cold, generation, warm
    )
    print(
        "DOCUMENTATION13",
        json.dumps(
            dict(
                status="PASS",
                figures=10,
                counts=counts,
                cold_seconds=cold,
                generation_seconds=generation,
                warm_seconds=warm,
                original_M0_sides=130,
                simulator_sides=98,
            )
        ),
        flush=True,
    )


def write(
    e, gen, narrow, assessment, side, sc, needs, cat, full, comp, outcomes, cold, generation, warm
):
    c = gen["candidates"]
    parts = []

    def add(x):
        parts.append(x)

    add(
        "# NBA one-for-one trade screening and rotation simulation\n\nTeams need different skills. Acquiring talent need not address a weakness, and a trade redistributes playing time. Model1 identifies pairs worth investigating;Model2 describes their personnel rotation. M0 is an empirically evaluated screening heuristic, not a causal or probabilistic trade-impact model. S2_role stays preferred;S0 andS1_role remain alternatives. Financial/legal and CBA feasibility are unassessed."
    )
    add(
        "## Quick start: input a team, then select a recommendation\n\nHistorical snapshot: **Denver, February13,2017**. Run from the existing data root, or pass its absolute root and make the package importable. Neither backend needs notebook state.\n\n```python\nimport sys\nif hasattr(sys.stdout, \"reconfigure\"):\n    sys.stdout.reconfigure(encoding=\"utf-8\")\nfrom pathlib import Path\nfrom nba_trade_recommender.trade_assessment import TradeAssessmentEngine\nfrom nba_trade_recommender.lineup_simulator import LineupSimulator\nengine = TradeAssessmentEngine(as_of_date='2017-02-13', root=Path.cwd())\nneeds = engine.team_needs('DEN')\nprofile = engine.player_profile('Jusuf Nurkic')\nrecommendations = engine.generate_trades('DEN', top_n=None)\nprint(recommendations['search_counts'])\nprint(recommendations['candidates'].head())\nrestricted = engine.generate_trades('DEN', outgoing_player='Jusuf Nurkic', top_n=None)\nif recommendations['candidates'].empty:\n    raise RuntimeError('No supported favorable pairs')\nselected = recommendations['candidates'].iloc[0]\nargs = (selected.team_id, selected.outgoing_id, selected.other_team_id, selected.incoming_id)\nassessment = engine.assess_trade(*args)\nprint(assessment['category_comparisons'])\nsimulator = LineupSimulator(engine=engine)\nsimulation = simulator.simulate_trade(*args, method='preferred')\nfor side in simulation['sides']:\n    if side['status'] == 'supported':\n        print(side['rotation_allocation_changes'])\n        print(side['expected_incoming_minutes'], side['achieved_incoming_minutes'])\n        print(side['before_lineups'], side['after_lineups'])\n        print(side['attributes'])\n    print(side['warnings'])\nalternatives = {m: simulator.simulate_trade(*args, method=m) for m in ['S0','S2_role','S1_role']}\n```"
    )
    cols = [
        "rank",
        "outgoing_player",
        "incoming_player",
        "other_team_id",
        "outgoing_bpm",
        "incoming_bpm",
        "bpm_difference",
        "needs_alignment",
        "addressed_weaknesses",
        "worsened_weaknesses",
        "counterparty_favorable",
        "data_coverage",
    ]
    add(
        f'Executed preview: **{len(c)} favorable pairs**; outgoing-specific search returns{len(narrow["candidates"])}. Top_n defaults20;None returns every favorable pair. Quality availability counts both known priorBPMs, not complete skills. Defined-weak-category coverage is not a probability. Counterparty favorability is separate.\n\n'
        + md(c[cols].head(5))
    )
    add(
        "The generated selected pair is hypothetical. The continuous historical walkthrough below uses the real Nurkic-Plumlee exchange. Both illustrate basketball analysis, not legally executable deals."
    )
    add(
        "## Data flow and time\n\n```mermaid\nflowchart LR\n A[Historical NBA caches] --> B[Pre-date profiles]\n B --> C[One-for-one M0 screening]\n C --> D[Choose candidate]\n D --> E[Role-compatible minutes]\n E --> F[Feasible lineup composition]\n```\n\n```mermaid\nflowchart LR\n A[Prior completed season: BPM] --> B[Previous20 games: needs and roles]\n B --> C[Assessment date: exclude same-day games]\n C --> D[Next20 games: evaluation only]\n```\n\nGame logs supply performance/exposure,player-team tables map identities,movements support observed rosters, Basketball Reference supplies priorBPM,and validated stints supply lineup identities. Future outcomes are evaluation only. The cache endsApril12,2026;defaultApril13 is historical,not live."
    )
    add(
        "## Model1: the Denver historical exchange\n\nORtg=100 * points/estimated possessions;DRtg uses opponent totals;NetRtg=ORtg - DRtg. Aggregate20 games before forming rates. TS=PTS/[2(FGA+.44FTA)]. Favorable-direction percentile=100 * (average rank - 0.5)/eligible teams;ties share ranks. Higher is stronger;turnovers reverse direction. Weakness is strictly percentile<50.\n\n"
        + md(needs[["metric", "raw", "percentile", "weakness", "benchmark_n"]])
    )
    add("![Team profile, quality, signs and actual search funnel](assets/figures/screening.png)")
    add(
        "Player box profiles use current strictly pre-date totals after100 minutes;otherwise prior completed season requires50. BPM always uses the immediately prior completed season with>=50minutes. Missing values stay unknown. Denver receives Mason Plumlee for Jusuf Nurkic:quality difference+4.4,alignment+1,favorable. Portland: -4.4, -1,unfavorable. Quality is a gate,not predicted teamNetRtg.\n\n"
        + md(
            cat[
                [
                    "attribute",
                    "statistic",
                    "outgoing",
                    "incoming",
                    "difference",
                    "pretrade_percentile",
                    "weakness",
                    "signed_direction",
                    "used_in_alignment",
                ]
            ]
        )
    )
    add(
        "![Native-unit comparisons on separate scales](assets/figures/skills.png)\n\nFor defined weak categories,contribution=sign(direction * (incoming - outgoing)). The seven mappings cover3PA volume,3P accuracy,TS,assists,turnovers,offensive anddefensive rebounds. Turnovers have direction -1. Ties within1e-10 contribute0;nonweak/missing categories are excluded. Alignment=mean included signs;none defined means abstention. Favorable requires BPM difference>=-1e-10 andalignment>1e-10. This measures direction,not magnitude."
    )
    add(
        md(
            pd.DataFrame(
                [
                    {
                        k: s[k]
                        for k in [
                            "team_id",
                            "incoming_bpm",
                            "outgoing_bpm",
                            "bpm_difference",
                            "needs_alignment",
                            "defined_weak_categories",
                            "favorable",
                            "reason",
                        ]
                    }
                    for s in assessment["sides"]
                ]
            )
        )
    )
    add(
        "### Team-wide search\n\nObserved pre20 players are filtered by latest earlier team appearance and known movements,not verified contracts. Enumerate own/opponent pairs,require availableBPM,apply quality then defined-needs gates,rank by alignment/BPMdifference/nativeIDs. No finance or bilateral-benefit filter. Counts reconcile availability and filtering; needs missingness is assessed after quality.\n\n"
        + md(pd.DataFrame([gen["search_counts"]]))
        + "\n\n```mermaid\nflowchart LR\n A[Team/date] --> B[Observed outgoing/incoming players]\n B --> C[All pairs]\n C --> D[Available priorBPM]\n D --> E[Nonnegative quality difference]\n E --> F[Positive defined alignment]\n F --> G[Rank all favorable pairs]\n G --> H[Select and simulate]\n```"
    )
    add(
        "## Model2: a240-minute rotation budget\n\nFive players * 48 minutes=240. SourceMPG=48 * player minutes/summed20-game court minutes,including DNPzeros andovertime normalization. First replace outgoing in affected lineups. S0 requests outgoing exposure;S2_role requests mean incoming/outgoing previousMPG;S1_role requests incoming previousMPG. These are deterministic scenarios,not fitted models.\n\n"
        + md(
            pd.DataFrame(
                [
                    dict(
                        method=m,
                        requested=s["target_minutes"],
                        achieved=s["achieved_minutes"],
                        source_MPG=s["source_role"].get("regulation_minutes", np.nan),
                    )
                    for m, s in sc.items()
                ]
            )
        )
    )
    add(
        "![All minutes, changes, distances and role assumptions](assets/figures/rotation.png)\n\n![Most-used lineups are only part of the rotation](assets/figures/lineups.png)"
    )
    add(
        "Compatibility=Euclidean distance in3PA,assists,offensive/defensive rebounds per36,divided by pre-date observed-playerIQRs. Smaller is closer. Reference incoming when adding its minutes,outgoing when reducing. Retain nearest half of known candidates,minimum2;ties prefer more existing minutes thenID. Iterate preserved lineup pieces,split exposure through valid substitutions until target or feasible limit. This is not chemistry clustering or optimization. Five distinct players,nonnegative durations,each<=48,total240,outgoing absent. Unattainable targets return closest feasible allocations and warnings;missing history/reference/scales fall back toS0. No98-side historical case had a material constraint;none is fabricated."
    )
    add(
        "### Distributions and40 composition attributes\n\nOrder-statistic ideas come from Martonosi,Gonzalez,Oshiro's [Predicting Elite NBA Lineups Using Individual Player Order Statistics](https://arxiv.org/html/2303.04963v1). Our personnel scenarios do not claim successful future-lineup classification. Equal means can hide concentrated responsibility.\n\n![Clearly hypothetical educational examples](assets/figures/education.png)\n\nPooled3P%=sum(3PA36 * 3P%)/sum(3PA36); pooledTS=sum(PTS36)/sum(36 * TSdenominator/source minutes). Weight attempts,not percentages equally. ScoringHHI=sum(PTS36**2)/sum(PTS36)**2 is scoring concentration,not true usage. Rotation attribute=sum(exposure * attribute)/finite exposure. Coverage is original exposure with known values;absolute/identified-change coverage differ. Unknown unchanged terms can cancel in some changes without supplying missing absolute levels. Keep90% flags.\n\n![Worked composition, separate native scales](assets/figures/composition.png)"
    )
    add(
        "All40:17means(points,3PA,assists,turnovers,offensive/defensive rebounds,steals,blocks per36;3PA/FGA;TS;PMM;RAPM;offensive/defensiveRAPM;BPM;offensive/defensiveBPM);10 ascending ranks(3PA/FGA,assists36 ranks1-5);3 pooled rates(3P%,3PA/FGA,TS);2concentrations(scoring/assistHHI);2populationSDs(3PA36,assists36);2scoringextrema(min/maxPTS36);1populationcovariance(assists36,3PA36);3attemptflags(knownzero count,1-49attempt count,>=2zero indicator). Units follow native rates/fractions,rate-products,counters/boolean. Undefined inputs propagate except identified zero-volume contributions."
    )
    add(consolidated_validation())
    add(
        "## Interfaces, data and regeneration\n\n`generate_trades(team,outgoing_player=None,top_n=20)` returns candidates/search_counts;None=all. `team_needs` returnsDataFrame;`player_profile` dictionary. `assess_trade` returns reciprocal sides,category comparisons,reasons,warnings and optional preferredlineups. Simulator supportsS0/fixed_rotation,S2_role/preferred,S1_role;legacyS1/S2 remain research. Omittingmethod preservesS0. Named outputs includeoriginal_minutes,simulated_minutes,rotation_allocation_changes,before_lineups,after_lineups,profiles,attributes,missingness,target/achieved values andactual fallback method. No fitted artifact is required. Unknown/ambiguous IDs,same-team/duplicate-player pairs,invalidlimits/methods raiseValueError. Unsupported dates/history useSnapshotUnavailable;missingfiles actionableFileNotFoundError. Manual assignments do not verify contracts;generation uses conservative observed rosters."
    )
    add(
        "Dependencies:Python3.10+,NumPy,pandas,pyreadr,pyarrow;SciPy for retained adjustment/scouting. Documentation:Matplotlib,IPython,nbformat,tabulate;research fitting:scikit-learn only. Existing paths:`data collection/datasets/` game/player-team/mapping/tradeCSVs;`data collection/NBA_Player_Movement.json`;`.nba_preprocessing_cache/sources/` player_profiles,player_impact,bref_advanced,scheduleRDSs;`preprocessing/sources/` lineup/auxiliaryparquets. Roots resolve fromexplicitroot orpackage ancestors,not personal Windows paths. No missing source is collected automatically."
    )
    add(
        f"Measured:cold initialization{cold:.2f}s,all favorable teamgeneration{generation:.2f}s,warm preferred two-side simulation{warm:.2f}s. These are observations,not guarantees. Reuseengine/engine.at(date) shared data. Regenerate10figures/tables:`python nba_trade_recommender/build_documentation.py` fromanycwd usingabsolute scriptpath;several minutes of relevant deterministic validation,no fitted experiments. Unit tests:`python -m unittest discover -s nba_trade_recommender/tests -v`;NBA_INTEGRATION=1 enables cached historical tests. Production never executes the research notebook or documentation builder."
    )
    add(
        "Limitations:small/nonrandom samples,shared outcomes,repeated examination,injuries,other transactions/coaching,publication vintages andincomplete contractual rosters. Personnel composition does not forecast realized shooting,NetRtg orchemistry. No financial/CBA legality,frontend,APIserver,multi-player finalproduct,new fittedmodel orparametersearch. Production-quality implementation is distinct from predictive validation. Detailed history remains inresearch_summary.md andthe preserved notebook. Final workflow:team -> ranked pairs -> reciprocal explanation -> rotation scenarios -> coverage-aware interpretation."
    )
    history = PROJECT / "research_summary.md"
    text = history.read_text(encoding="utf-8")
    marker = "## Previous README preserved"
    if marker not in text:
        history.write_text(
            text + "\n\n" + marker + "\n\n" + (PROJECT / "README.md").read_text(encoding="utf-8"),
            encoding="utf-8",
        )
    previous = (PROJECT / "README.md").read_text(encoding="utf-8")
    publication = previous.partition("## Publication and local data")[2]
    if publication:
        parts.append("## Publication and local data" + publication)
    (PROJECT / "README.md").write_text("\n\n".join(parts) + "\n", encoding="utf-8")



def polish_readme(text):
    """Normalize prose spacing while leaving executable and inline code intact."""
    import re
    pieces = re.split(r"(```.*?```|`[^`]*`)", text, flags=re.S)
    for index in range(0, len(pieces), 2):
        prose = pieces[index].replace("Model1", "Model 1").replace("Model2", "Model 2")
        prose = re.sub(r"([,;])(?=\S)", r"\1 ", prose)
        prose = re.sub(r"(\d)([A-Za-z]{3,})", r"\1 \2", prose)
        prose = re.sub(r"([a-z]{4,})(\d)", r"\1 \2", prose)
        prose = re.sub(r"([a-z])([A-Z]{2,})", r"\1 \2", prose)
        pieces[index] = prose
    return "".join(pieces)


def complete_walkthrough(engine=None):
    """Add failure examples, a baseline summary and an educational identity figure."""
    engine = engine or TradeAssessmentEngine('2017-02-13', root=ROOT)
    source = (PROJECT/'README.md').read_text(encoding='utf-8')
    if '## Additional worked checks' in source:
        return
    verified,_ = engine.data.registry()
    examples = []
    found = set()
    for event in verified.sort_values('trade_date').itertuples():
        if event.completion_status == 'rescinded':
            continue
        try:
            snapshot = engine.at(event.trade_date)
            result = snapshot.assess_trade(event.team_a_id,event.player_a_id,event.team_b_id,event.player_b_id)
        except ValueError:
            continue
        for side in result['sides']:
            if not np.isfinite([side['bpm_difference'],side['needs_alignment']]).all():
                continue
            kind = 'Both gates pass' if side['favorable'] else 'Quality passes; needs fails' if side['bpm_condition'] and not side['needs_condition'] else 'Needs passes; quality fails' if side['needs_condition'] and not side['bpm_condition'] else None
            if kind and kind not in found:
                examples.append(dict(case=kind,date=str(event.trade_date.date()),team_id=side['team_id'],outgoing=side['outgoing_profile']['player_name'],incoming=side['incoming_profile']['player_name'],BPM_difference=side['bpm_difference'],alignment=side['needs_alignment']))
                found.add(kind)
        if len(found)==3:
            break
    fig,axes=plt.subplots(1,2,figsize=(11,3))
    lineups=[['A B C D E','A B F G H'],['A B C F G','A B D E H']]
    for ax,values,title in zip(axes,lineups,['Illustrative rotation X','Illustrative rotation Y']):
        ax.axis('off');ax.table(cellText=[[x,24] for x in values],colLabels=['Five-player identity','Court minutes'],loc='center');ax.set_title(title+'\nSame individual minutes; no shared identities')
    fig.tight_layout();fig.savefig(PROJECT/'assets/figures/lineup_identity.png',dpi=140,bbox_inches='tight');plt.close(fig)
    extension = '\n\n## Additional worked checks\n\nThese three actual recorded historical exchanges demonstrate different M0 gate outcomes; they are explanatory examples, not newly selected models.\n\n'+md(pd.DataFrame(examples))
    extension += '\n\n### Errors in basketball units\n\nIllustrative MAE example (not historical):\n\n| Player | ActualMPG | PredictedMPG | Absolute error |\n|---|---:|---:|---:|\n| A |30|26|4|\n| B |20|24|4|\n| C |10|12|2|\n\nMean absolute error=(4+4+2)/3=3.33MPG. RMSE weights large misses:errors[2,2,2] and[0,0,6] both have MAE2 but RMSE2 versus3.464. A prediction of25 for a zero-appearance player contributes25MPG error. PMM is observed plus/minus divided by player minutes, not a possession-based on/off estimate.\n\n![Clearly hypothetical same-minute, different-lineup example](assets/figures/lineup_identity.png)\n\nIn both illustrative rotations A andB play48 minutes,C-H each24. All lineups differ. This explains why accurate player totals alone cannot guarantee accurate five-player identities.'
    extension += '\n\n### Developer integration\n\nProduction entrypoints are trade_assessment.py andlineup_simulator.py. Shared production helpers are root_path/read_rds/validated_lineup_source inpreprocessing/core.py and load_logs/player_information/box_skill_rates/annual_box_skill_rates/team_performance_benchmarks/frozen_individual_rule/lineup_attributes inpreprocessing/trades.py. Other helpers and experimental interfaces remain for research compatibility; they are not used to choose the default score or preferred method. Structured dictionaries contain pandas tables and timestamps:use DataFrame.to_dict(orient="records") and Timestamp.isoformat() at a frontend boundary. No server or custom serialization framework is included.\n'
    extension += "\n\n### Project map\n\n```text\ntrade_assessment.py              M0 snapshots, explanation and generation\nlineup_simulator.py              standalone rotation/composition scenarios\npreprocessing/core.py           cache paths and validated lineup extraction\npreprocessing/trades.py         frozen statistics plus retained research helpers\nbuild_documentation.py          reproducible figures and numerical README\ntests/test_backends.py          arithmetic and cached historical regression\nassets/figures/                 ten generated PNG figures\nhistorical_trade_evaluation.ipynb / research_summary.md  preserved research\n```\n"
    (PROJECT/'README.md').write_text(polish_readme(source+extension),encoding='utf-8')

if __name__ == "__main__":
    main()
    complete_walkthrough()
