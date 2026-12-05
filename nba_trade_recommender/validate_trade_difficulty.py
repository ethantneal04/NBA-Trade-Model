"""Validate difficulty strata: python -B -m nba_trade_recommender.validate_trade_difficulty."""

import argparse
from pathlib import Path
import sys

import numpy as np
import pandas as pd

if __package__:
    from .model_2 import run_historical_validation
else:
    from model_2 import run_historical_validation


def difficulty_report(root=None):
    results = run_historical_validation(root=root)
    # This is exactly the supported-side selection in run_combined_validation.
    sides = results["observations"].loc[lambda f: f.status.eq("supported")].copy()
    keys = ["group_id", "team_id"]
    bpm = results["model1_validation"]["observations"][keys + ["bpm_difference"]]
    sides = sides.merge(bpm, on=keys, how="left", validate="one_to_one", indicator=True)
    unmatched = sides.loc[sides._merge.ne("both"), keys]
    if not unmatched.empty:
        raise ValueError(f"Missing Model 1 BPM matches: {unmatched.to_dict('records')}")
    numeric = ["bpm_difference", "actual_elo_change", "predicted_change"]
    if not np.isfinite(sides[numeric].to_numpy(dtype=float)).all():
        raise ValueError(f"Missing or nonfinite required values in {numeric}")
    if not sides.model1_recommended.map(lambda v: isinstance(v, (bool, np.bool_))).all():
        raise ValueError("model1_recommended must contain only boolean values")
    if len(sides) != 66:
        raise ValueError(f"Expected 66 supported team sides, found {len(sides)}")

    # Derive strata solely from pre-trade gaps, before scoring predictions.
    gaps = sides.bpm_difference.abs()
    lower, upper = gaps.quantile([1 / 3, 2 / 3], interpolation="linear")
    sides["difficulty"] = np.select(
        [gaps.le(lower), gaps.le(upper)], ["Hard", "Medium"], default="Easy"
    )
    sides["actual_improvement"] = sides.actual_elo_change.gt(0)
    sides["model1_correct"] = sides.model1_recommended.eq(sides.actual_improvement)
    sides["model2_correct"] = sides.predicted_change.gt(0).eq(sides.actual_improvement)
    counts = sides.groupby("difficulty").agg(
        team_sides=("team_id", "size"),
        actually_improved=("actual_improvement", "sum"),
        model1_correct=("model1_correct", "sum"),
        model2_correct=("model2_correct", "sum"),
    ).reindex(["Easy", "Medium", "Hard"], fill_value=0)
    totals = counts.sum().astype(int)
    expected = dict(team_sides=66, actually_improved=37, model1_correct=40, model2_correct=44)
    for name, value in expected.items():
        if totals[name] != value:
            raise ValueError(f"Expected {name}={value}, found {totals[name]}")
    counts.loc["Overall"] = totals

    # repr preserves the actual float cutoffs used in the comparisons.
    sentence = (
        "Difficulty uses the 1/3 and 2/3 quantiles of absolute pre-trade Model 1 BPM "
        f"difference across the 66 supported team sides: Hard <= {float(lower)!r}, "
        f"Medium > {float(lower)!r} and <= {float(upper)!r}, and Easy > {float(upper)!r}, "
        "keeping equal gaps together."
    )
    lines = [sentence, "",
             "| Difficulty | Team sides | Actually improved | Model 1 correct, n/N (%) | Model 2 correct, n/N (%) |",
             "|---|---:|---:|---:|---:|"]
    for label, row in counts.iterrows():
        n, improved, m1, m2 = (int(row[col]) for col in expected)
        if n == 0:
            raise ValueError(f"Difficulty group {label} has no team sides")
        lines.append(f"| {label} | {n} | {improved} | {m1}/{n} ({100*m1/n:.1f}%) | {m2}/{n} ({100*m2/n:.1f}%) |")
    return "\n".join(lines) + "\n"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root", type=Path, help="Existing local project data root")
    args = parser.parse_args()
    try:
        report = difficulty_report(root=args.root)
    except Exception as exc:
        print(f"Validation blocked ({type(exc).__name__}): {exc}", file=sys.stderr)
        return 1
    output = Path(__file__).with_name("trade_difficulty_results.md")
    output.write_text(report, encoding="utf-8")
    print(report, end="")
    return 0


if __name__ == "__main__":
    sys.exit(main())
