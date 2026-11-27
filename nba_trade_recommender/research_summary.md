# Consolidated completed research

Historical findings only. These experiments are retired, not validated components of the earlier analysis framework. Their original code, executed notebooks and all outputs are recoverable in the verified external [workspace recovery snapshot](../../6404_project_recovery/stage6a_20261126.zip). Archived paths below are historical references, not active imports.

## Decision overview

Published lineup identification produced selective precision with low recall, but stricter chronological evaluation and dependence-aware comparisons did not establish chemistry or reliable acquisition value. Prior player quality had modest signal. Threshold relaxation increased recall; complex models and composition did not reliably beat additive quality. Two-window residual persistence failed the practical screen. Continuous valuation improved primary RMSE only 1.54%; matched-lineup difference regression improved at most about 0.31%, with no dependable gain over absolute-model differences. The pivot retains data/identity/window/feature infrastructure and investigates historical feasibility without a new scoring or optimization objective.

The principal replication was **Predicting Elite NBA Lineups Using Individual Player Order Statistics**, Susan E. Martonosi, Martin Gonzalez and Nicolas Oshiro (2023), [paper v1](https://arxiv.org/html/2303.04963v1). We retained its 28 player metrics and five order statistics per metric, tested unanimous-consent classification, then replaced optimistic selection with chronological/dependence-aware evaluation. Cached stint-derived lineups, expanded seasons, source limitations and Python estimator translations differ from exact numerical reproduction. These differences and tables are detailed below.

Other methodological foundations were **Algorithmic NBA Player Acquisition**, Brill, Hughes and Waldbaum, [paper](https://wsb.wharton.upenn.edu/wp-content/uploads/2023/12/Brill_2023_Q.pdf), and **NBA Chemistry: Positive and Negative Synergies in Basketball**, Maymin, Maymin and Shen, [paper](https://papers.ssrn.com/sol3/Papers.cfm?abstract_id=1935972). They motivated quality-versus-synergy and replacement distinctions; our diagnostics do not reproduce or validate their full acquisition/chemistry models.

Original research references and full quantitative tables follow in the chronological records. Earlier projects outside nba_trade_recommender remain untouched and are not active dependencies.



---

## Archived research record: nba_trade_recommender/README.md

# NBA trade recommender

## Objective and decision

Identify hypothetical one-for-one player trades projected to improve a team's
net rating. Begin with an additive, minutes-weighted rotation forecast using
existing player-impact estimates. Test team forecasting before treating its
trade rankings as useful. This is a fresh approach; previous projects are read-only.

The earlier analysis audit record (2026-11-25): no forecasts, model fits, rankings, new data
downloads or dataset exports were produced during that audit. Coverage was
calculated in memory; this README was its only new file. The authorized the earlier analysis
implementation and results follow at the end of this document.

## Research components to reproduce

- [Brill, Hughes and Waldbaum](https://wsb.wharton.upenn.edu/wp-content/uploads/2023/12/Brill_2023_Q.pdf)
  model lineup effectiveness using skill and interactions. Reproduce the simpler
  skill-only benchmark and replacement experiment first; do not claim to reproduce
  their interacting model or acquisition algorithm.
- [Maymin, Maymin and Shen: NBA Chemistry](https://papers.ssrn.com/sol3/Delivery.cfm/SSRN_ID2348036_code938524.pdf?abstractid=1935972&mirid=1)
  contrast lineup performance with the sum of individual contributions. Use that
  distinction to state our additive baseline's limitations; defer synergies and simulations.
- [hoopR methodology](https://hoopr.sportsdataverse.org/articles/nba-player-impact-model.html)
  supplies existing impact estimates rather than requiring us to estimate player effects.
- [Courtside Lab](https://courtside.higgsfield.app/lab?tab=lineup) demonstrates
  rotation scoring and rescoring after replacement. Reproduce that structure,
  not its published 1.22 calibration, minutes allocator, or wins conversion.
- [OpenRAPM](https://github.com/bbstats/openrapm) is a transparent reference for
  prior-informed ratings. Its current description uses other finished seasons
  in historical labels. Historical output is therefore not automatically an
  as-of forecast. Do not import it as a leakage-safe historical predictor.

## Reusable local resources

Paths below are relative to the project root, one level above this folder.

| Resource | Reuse and coverage |
| --- | --- |
| `data collection/datasets/nba_player_games_2010_2026.csv` | 429,172 rows; 429,168 positive-minute records. NBA player/team/game IDs, dates and minutes support pre-date rotations. |
| `data collection/datasets/nba_team_games_2010_2026.csv` | 40,696 team rows / 20,348 regular-season games, 2010–2026; points and estimated possessions support the existing 20-game outcome. |
| `.nba_preprocessing_cache/sources/player_impact/impact_YYYY.rds` | 17 annual files; 8,784 regular-season player-seasons. Finite raw and adjusted RAPM throughout; 8,782 match observed player-seasons. |
| Existing player-team-season/stint CSVs and BRef caches | Validated NBA-ID/name mapping and completed-season BPM fallback; stint endpoints are appearances, not contract dates. |
| `trade_net_rating_impact/trade_data_audit.R` | Verified registry, actual player routes, completeness flags and nearby-trade flags. 503 total events; 116 verified one-for-one events across analyses. |
| `trade_net_rating_impact/observed_net_rating_changes.R` | Existing possession-weighted pre/post windows and date/ID checks; reuse outcomes without recomputing impact estimates. |
| `trade_net_rating_impact/team_net_rating_baseline.R` | Existing observation dates, chronological partitions, carry-forward and fixed regression benchmark. Do not rerun fitting during this audit. |
| `trade_net_rating_impact/bpm_trade_comparison.R` | Validated completed-season BPM lookup and source dates; no new name matching. |

Reuse retained objects where available. Do not source the executable base-data
collection pipeline. Older roster-context helpers are optional references only;
the new baseline does not require their roster reconstruction or feature pipeline.

## Impact-source choice and historical availability

**First candidate: cached hoopR regular-season raw `rapm`, lagged one season.**
It requires no downloads, maps directly through NBA Stats player IDs, and has
the simplest dependency chain. Positive offensive and defensive components mean
points added/saved per 100 possessions; total impact adds the components.
Adjusted RAPM adds a previous-season SPM prior. SPM is box-score-derived;
WAR is a wins conversion, not a per-possession impact input. The cached
`darko_*` columns are hoopR's annual Kalman-style estimates, not official DARKO;
current documentation calls analogous fields `boban_*`. Do not rename or mix
these sources silently. [Producer documentation](https://hoopr.sportsdataverse.org/articles/nba-player-impact-model.html)

For a prediction in season s, use only regular-season ratings from s-1, after
that league regular season has ended. Exclude playoffs and all current-season
annual estimates. Retain source year and endpoint with each join. This prevents
future-game inputs but **does not certify historical release/model vintages**:
local RDS files have no per-prediction publication snapshot. Producer descriptions
are not proof that the cached version used only historically fitted hyperparameters.
[Model card](https://github.com/sportsdataverse/hoopR-nba-stats-data/blob/main/docs/models/player_impact.md)

[Official DARKO](https://www.darko.app/about) is a daily forecast with historical
views, distinct from hoopR. No corresponding dated DPM snapshot series was found
in the audited caches. A retrospective time-machine view does not itself establish
as-published vintage. It is not the fastest locally reproducible choice; endpoint
schema, NBA-ID mapping and historical export availability remain unverified.

If strict historical-vintage verification is mandatory, **no audited external
impact series is yet certified for that claim**. Existing completed-season BRef
BPM is the practical fallback for an input-date-safe retrospective benchmark,
also with its revision-vintage caveat. Choose one source before testing; do not
select between metrics using the test results.

## Exact proposed baseline (design only)

For team T at prediction date d, aggregate each player's minutes M_i in the
previous 20 team games, using only game dates strictly before d. Define:

    m_i = 240 * M_i / sum_j M_j
    S(T,d) = sum_i (m_i / 48) * r_i
    Predicted next-20-game NetRtg = S(T,d)

Here r_i is the chosen lagged impact; m_i sums to 240 regulation player-minutes.
Normalization accommodates overtime. Divide by 48, not 240: five players share
the court, so this is five times the ordinary minutes-weighted average impact.
Minutes approximate possession shares. The initial intercept is zero and scale
is one; there are no fitted parameters or borrowed calibration constants.

For a one-for-one replacement, keep every other player's minutes fixed:

    m_in = m_out
    Projected change = S_after - S_before
                     = (m_out / 48) * (r_in - r_out)

This is a conditional equal-role scenario, not a learned minutes forecast.
An outgoing player absent throughout the history has zero allocated minutes,
so this baseline projects zero immediate change; flag these cases explicitly.
It ignores the incoming player's availability and role feasibility.

Require historical ratings for both exchanged players. For other rotation
players without a prior-season rating, the minimal broad-coverage specification
uses a fixed zero (league-average assumption), flags the missing minutes and
reports their share. This is an explicit assumption, not an observed rating.
Also report the subset with complete measured rotation ratings. Never fill a
missing prior rating with that player's eventual current-season value.

The previous-20 rotation is observed playing history, not a certified active
roster: recent departures, injuries and waived players can remain in it. This
limitation is especially relevant around clustered transactions. Offseason
rotation reconstruction is deferred.

## Historical evaluation design

Reuse the earlier analysis in-season dates: 20-game histories followed by nonoverlapping
20-game outcomes within each team-season. Its 401 registry-covered observations
have no recorded team trade in either window: 299 train and 102 test. The broader
pool has 1,440 complete pairs, including 930 within transaction coverage.
Future trade absence is retrospective sample selection, never a predictor.
It restricts the population; it does not prove a future roster was knowable.

Keep the existing 2023-07-01 cutoff: all training labels must mature before it;
test dates must be on/after it. Freeze rotations, source ratings and missingness
handling before each forecast. Do not inspect future participation to choose
players, weights or availability. Outcomes remain aggregate points per estimated
possession, not averaged game ratings. Compare the proposed S against both
carry-forward and the existing fixed regression on identical eligible rows using
MAE, RMSE and prediction-minus-actual bias. Any uncertainty analysis must respect
team/event dependence and overlapping calendar periods. No fit or comparison is
performed in the earlier analysis. Previously examined 2024–2026 periods are exploratory,
not an untouched final holdout.

## Coverage audit results

Coverage counts below concern joinable historical inputs, not certified
historical publication vintages. The audit joined the immediately preceding
regular-season impact file by NBA player ID to positive-minute appearances in
each existing history interval. It checked unique impact keys and verified that
every source season ended before its prediction date. No strength scores or
trade deltas were calculated.

| Evaluation population | Total | Train | Test |
| --- | ---: | ---: | ---: |
| Existing trade-free team forecasting windows | 401 | 299 | 102 |
| Those windows with measured lagged RAPM for every rotation player | 15 | 10 | 5 |
| Verified in-season swaps with complete team windows | 56 trades / 112 sides | 41 / 82 | 15 / 30 |
| Swaps with immediately preceding-season RAPM for both exchanged players | 51 trades / 102 sides | 37 / 74 | 14 / 28 |
| Those trade sides also having measured ratings for the full rotation | 2 sides, from 2 events | 2 sides | 0 |

The fixed-zero assumption for unrated nontraded rotation players makes all 401
team windows and 51 swaps / 102 sides numerically scoreable. Without that
assumption, complete-rotation coverage is too small to evaluate swaps: neither
of the two fully rated sides has a fully rated counterpart. Do not describe the
broad sample as fully measured. Measured rating coverage represents median
94.34% of historical minutes in team windows (minimum 62.16%) and median 89.38%
in the 112 candidate trade sides (minimum 60.41%). Rookies and recent NBA entrants
make missing prior-year rotation ratings common.

Five swaps / ten sides lack immediately preceding-season ratings for at least
one exchanged player and are excluded from this specification. The older BPM
analysis retained 54 swaps / 108 sides by allowing an older last-available season;
that different policy explains why its count cannot be reused. Within the 102
RAPM-covered sides, 15 outgoing players have no minutes in the history (12 train,
three test); these remain computable zero-change scenarios, not informative
examples of replacing an active rotation player.

The registry has 116 verified swaps across analyses; the earlier analysis supplies complete
windows for 111. Only the 56 in-season events were audited for the proposed
rotation approach. Offseason feasibility is not established. Nearby transactions
remain flags, not exclusions. All event sides share the chronological partition;
there are no boundary cases in this in-season swap cohort.

Strict as-published impact-snapshot coverage remains **unverified for every row**.
The tables support a retrospective test with inputs restricted by game date,
conditional on accepting the historical-metric vintage limitation. They do not
establish a fully archived real-time backtest.

## Interpretation and smallest next step

After review, add one small R script here that reads the existing tables and
joins lagged raw RAPM to the frozen rotations, evaluates S on the existing team
forecast dates, and reports errors beside the two fixed historical benchmarks.
Retain everything in memory. Verify unique IDs, source endpoints, minutes sums,
missing-minute shares and identical evaluation rows before reporting results.
Do not first implement trade generation, salary rules, optimization, interactions,
comparables, player scoring projections or new player-impact estimation.

Only if team forecasting is competitive should the same frozen arithmetic be
applied to verified swaps. Compare post-trade forecasts with actual next-20 net
rating; neither observed improvement nor forecast error is a causal trade effect.
Schedule, health, coaching, subsequent moves and selection into trades remain
confounded. The equal-role additive model cannot make both teams gain from an
impact-ordered swap and does not model chemistry. These are baseline limitations,
not reasons to add complexity before measuring out-of-sample performance.

The earlier analysis ended with the baseline specified. the earlier analysis was subsequently authorized.

## Additive RAPM team-strength evaluation

Implemented `team_strength_baseline.R`; generated one three-panel plot,
`team_strength_scatter.png`. Use the existing the earlier analysis result in the R session:


The script deliberately requires that retained result (or an explicitly supplied
equivalent the earlier analysis result). It never silently refits B1. A fresh session must
first recreate the original the earlier analysis result using its existing script. B1's full
precision coefficients are frozen and checked against that result.
All tables, per-player rotations, missing-rating indicators, source dates,
training/test predictions, fitted M2/M3 models and paired comparisons remain
in the returned object. No CSV, RDS or model exports are written.

### Method and checks

Reuse exactly **299 training / 102 testing** observations and their original
possession-weighted future net-rating labels. History membership uses exactly
20 team-game IDs; player dates and season must match those games. Aggregate only
positive minutes, normalize to 240, join raw regular-season RAPM from season s-1
by NBA ID, and use zero for an unavailable rating. Preserve `rating_measured`,
original minutes, normalized minutes, raw rating and source year/endpoint.
Training outcomes mature strictly before 2023-07-01; test predictions start on
or after it. No current-season annual RAPM, playoff ratings, later-season player
appearances or future rotation minutes enter predictors.

- B0: carry forward the preceding 20-game net rating.
- B1: fixed forecast `0.0943334248932815 + 0.652988223065014 * Previous NetRtg`.
- M1: `sum((player_minutes / 48) * player_RAPM)` with no calibration.
- M2: intercept plus RAPM strength, fitted on all 299 training observations.
- M3: intercept plus preceding net rating and RAPM strength, also training only.

Unique game/player and impact keys, 20-game history completeness, strict source
endpoints, 240-minute sums, mature training labels, finite/common predictions,
and exact agreement with original B1 predictions passed checks. Mutating test
outcomes leaves every model prediction unchanged. Earlier analysis script hashes
remain unchanged; no prior-folder files were written.

### Primary chronological test results

Bias is predicted minus actual. R-squared is `1 - SSE / SST` using the test
outcome mean, not squared correlation; negative values are possible. Errors
are in net-rating points per 100 estimated possessions.

| Model | Test N | MAE | RMSE | Bias | R-squared | Pearson | Spearman |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| B0 carry-forward | 102 | 4.306 | 5.305 | -0.254 | 0.151 | 0.600 | 0.532 |
| B1 fixed team regression | 102 | 3.783 | 4.648 | -0.383 | 0.348 | 0.600 | 0.532 |
| M1 raw RAPM sum | 102 | 4.021 | 5.054 | +0.864 | 0.229 | 0.507 | 0.460 |
| M2 calibrated RAPM | 102 | 3.861 | 5.025 | -0.793 | 0.238 | 0.507 | 0.460 |
| M3 team history + RAPM | 102 | **3.601** | **4.476** | -0.657 | **0.396** | **0.639** | **0.578** |

Training-only coefficients (rounded):

    M2 = -1.4453768 + 0.8796018 * RAPM strength
    M3 = -0.8867701 + 0.4229556 * Previous NetRtg + 0.4852247 * RAPM strength

Training metrics are retained in `training_metrics`; they do not determine the
reported ranking. The positive M3 RAPM coefficient alone is not proof of added
out-of-sample usefulness.

### Paired test-error improvements

Positive differences mean lower error than the benchmark on the exact same
observations. MAE intervals use 2,000 paired bootstrap resamples of the 30 test
teams, retaining all observations of a sampled team, with seed 20230701.
These percentile intervals condition on the trained models and do not account
for common calendar shocks, cross-team dependence or training uncertainty.

| Benchmark | Model | MAE improvement | MAE reduction | RMSE improvement | 95% team-cluster interval for MAE improvement |
| --- | --- | ---: | ---: | ---: | --- |
| B0 | M1 | +0.285 | 6.62% | +0.251 | [-0.429, +0.964] |
| B0 | M2 | +0.446 | 10.35% | +0.280 | [-0.382, +1.205] |
| B0 | M3 | +0.705 | 16.38% | +0.830 | [+0.209, +1.176] |
| B1 | M1 | -0.238 | -6.28% | -0.406 | [-0.891, +0.345] |
| B1 | M2 | -0.077 | -2.04% | -0.377 | [-0.777, +0.539] |
| B1 | M3 | +0.182 | 4.82% | +0.173 | [-0.139, +0.497] |

### Rating coverage and fixed 90% sensitivity check

| Partition | N | N with at least 90% coverage | Mean coverage | Median | Minimum | Pooled observed-minute coverage |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Train | 299 | 204 | 92.07% | 94.06% | 67.42% | 92.08% |
| Test | 102 | 72 | 92.59% | 94.53% | 62.16% | 92.59% |

Coverage counts measured ratings, including genuine measured zeros, rather than
testing whether a rating is nonzero. Remaining minutes receive the fixed zero
assumption. The sensitivity restriction was specified before seeing results;
**the original M2/M3 fits are kept fixed**, not refitted on the qualifying 204
training observations. All models below use the same 72 qualifying test rows.

| Model | Test N | MAE | RMSE | Bias | R-squared | Pearson | Spearman |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| B0 | 72 | 4.155 | 5.340 | +0.462 | -0.347 | 0.412 | 0.314 |
| B1 | 72 | 3.617 | 4.447 | -0.148 | 0.066 | 0.412 | 0.314 |
| M1 | 72 | 3.524 | 4.302 | +1.051 | 0.126 | 0.465 | 0.422 |
| M2 | 72 | 3.328 | 4.169 | -0.710 | 0.179 | 0.465 | 0.422 |
| M3 | 72 | **3.275** | **4.038** | -0.325 | **0.230** | **0.511** | **0.443** |

M3 improves MAE by 0.880 (21.18%) versus B0 and 0.342 (9.46%) versus B1 in
this subset. Corresponding paired team-cluster intervals are [0.288, 1.457]
and [-0.002, 0.666]. Full sensitivity paired comparisons remain in
`sensitivity_improvements`. The restricted population differs in team strength
and outcome variance, so its metrics are not directly comparable to the full
sample as evidence that coverage itself caused improvement.

### Scatterplots and interpretation

![Test predicted versus actual net rating for M1, M2 and M3; dashed line is equality](team_strength_scatter.png)

M3 has the best point estimates on the primary and sensitivity samples. Adding
RAPM to recent team performance gives a modest, promising gain over the stronger
B1 benchmark, but its paired interval includes zero. RAPM alone does not beat
B1 on the primary sample. The results support retaining this as a candidate
baseline; they do not establish a reliable incremental improvement or validate
trade recommendations. M3 also underpredicts more on average than B1.

Historical RAPM publication dates, revisions and model-training vintages remain
unverified. Lagging excludes future-season game inputs but cannot certify an
as-published historical backtest. These test years were examined in earlier
project work and remain exploratory. Retrospective trade-free selection, injuries,
unobserved roster changes, missing-rating assumptions and a rotation's imperfect
relationship to future availability all limit interpretation.

**Stop after the earlier analysis. No trade simulation, historical trade evaluation, new
impact model or further model development was performed.**

## Frozen forecasts on historical one-for-one trades

The earlier analysis was subsequently authorized. Added `historical_trade_evaluation.R` and
one scatterplot. Reuse the retained the earlier analysis, original registry and the earlier analysis window
objects; no model is fitted or refitted:


The 51 verified in-season swaps have immediately preceding-season regular RAPM
for both exchanged players: 37 events / 74 sides before the cutoff and 14 events /
28 sides on/after 2023-07-01. Earlier outcomes mature before the cutoff; both
sides share their event's partition. Earlier and pooled results are descriptive
because the frozen models were trained using information from those years.
The later sample is chronologically eligible but remains exploratory because
these years have been examined in preceding project experiments.

Rotation construction is identical to the earlier analysis: exactly 20 prior team-game IDs,
positive player minutes normalized to 240, raw RAPM from the immediately prior
completed regular season, and zero for unmeasured rotation-player ratings.
The incoming player receives exactly the outgoing player's allocated minutes;
every other entry stays fixed. Both traded players must have measured ratings.
Post-trade player usage is never a predictor. Actual team outcomes are recomputed
from aggregate points and team/opponent estimated possessions and checked against
the unchanged original the earlier analysis outcomes. No averages of game ratings are used.

M1 after-minus-before equals `minutes_out / 48 * (RAPM_in - RAPM_out)`.
M3 uses its frozen, full-precision coefficients from the earlier analysis, so its projected
impact is that quantity times 0.485224702498705. B0 and B1 remain unchanged.
`relative = actual - M3_before`; `raw_change = actual - previous_net_rating`.
Neither observed quantity is a causal trade effect; M3 before is a forecast
ignoring the exchange, not an identified no-trade counterfactual.

Bias below is predicted minus actual. R-squared is `1 - SSE / SST`, using each
evaluation sample's actual mean. Only the testing-period value is chronologically
out of sample. All six methods share identical rows within each comparison.

Direction metrics score positive/negative impact against the sign of `relative`,
then separately against `raw_change`. Impacts within 1e-12 of zero abstain;
actual ties within that tolerance are excluded from direction scoring and counted
separately. Accuracy, balanced accuracy, precision and recall are conditional on
decided, nontied rows. Positive is the class of interest. Majority benchmarks
are provided for both those rows and the full nontied population; recommendation
coverage counts any nonzero directional call, including predicted declines.

Paired percentile bootstrap intervals use 2,000 resamples of whole trade events,
seed 20230702. Both sides remain together; in sensitivity samples, only sides
meeting the stated restriction are retained. Intervals condition on the fixed
models and do not account for shared teams, overlapping windows, common calendar
shocks or historical rating-vintage uncertainty. Direction intervals are conditional
on nonabstaining predictions and use bootstrap draws with a defined score.
Intervals are withheld for fewer than two events. Sensitivities are separate
restrictions, not a joint filter or a model-selection exercise. The nearby flag
is the existing recorded same-team trade flag within plus/minus 30 calendar days;
its future portion is retrospective eligibility, not a predictor.

### Forecast accuracy by period

| sample | model | events | N | MAE | RMSE | bias | R squared |
| --- | --- | --- | --- | --- | --- | --- | --- |
| earlier | B0 | 37 | 74 | 3.489 | 4.506 | 0.047 | 0.491 |
| earlier | B1 | 37 | 74 | 3.622 | 4.683 | 0.726 | 0.450 |
| earlier | M1_before | 37 | 74 | 4.458 | 5.764 | 2.939 | 0.166 |
| earlier | M1_after | 37 | 74 | 4.489 | 5.716 | 2.943 | 0.180 |
| earlier | M3_before | 37 | 74 | 3.419 | 4.458 | 0.718 | 0.501 |
| earlier | M3_after | 37 | 74 | 3.428 | 4.434 | 0.720 | 0.507 |
| test | B0 | 14 | 28 | 4.712 | 5.736 | -0.093 | 0.441 |
| test | B1 | 14 | 28 | 4.855 | 5.933 | 0.708 | 0.402 |
| test | M1_before | 14 | 28 | 5.836 | 6.892 | 3.323 | 0.193 |
| test | M1_after | 14 | 28 | 5.950 | 7.035 | 3.408 | 0.159 |
| test | M3_before | 14 | 28 | 4.871 | 5.739 | 0.865 | 0.440 |
| test | M3_after | 14 | 28 | 4.938 | 5.808 | 0.906 | 0.427 |
| pooled | B0 | 51 | 102 | 3.825 | 4.875 | 0.009 | 0.473 |
| pooled | B1 | 51 | 102 | 3.960 | 5.057 | 0.721 | 0.432 |
| pooled | M1_before | 51 | 102 | 4.836 | 6.095 | 3.045 | 0.176 |
| pooled | M1_after | 51 | 102 | 4.890 | 6.106 | 3.071 | 0.173 |
| pooled | M3_before | 51 | 102 | 3.818 | 4.844 | 0.759 | 0.479 |
| pooled | M3_after | 51 | 102 | 3.843 | 4.850 | 0.771 | 0.478 |

### Direction accuracy and class balance

All rates below are proportions. Relative targets use actual minus M3 before; raw targets use actual minus previous net rating. Majority decided is the comparable majority benchmark on scored rows; majority all uses every nontied target. There were no observed ties. Precision and recall refer to positive improvement.

| sample | target | N | scored | coverage | accuracy | balanced accuracy | precision | recall | majority decided | majority all |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| earlier | relative | 74 | 62 | 0.838 | 0.581 | 0.583 | 0.531 | 0.607 | 0.548 | 0.581 |
| earlier | raw_change | 74 | 62 | 0.838 | 0.532 | 0.530 | 0.625 | 0.541 | 0.597 | 0.541 |
| test | relative | 28 | 25 | 0.893 | 0.400 | 0.396 | 0.333 | 0.364 | 0.560 | 0.571 |
| test | raw_change | 28 | 25 | 0.893 | 0.400 | 0.396 | 0.333 | 0.364 | 0.560 | 0.536 |
| pooled | relative | 102 | 87 | 0.853 | 0.529 | 0.530 | 0.477 | 0.538 | 0.552 | 0.578 |
| pooled | raw_change | 102 | 87 | 0.853 | 0.494 | 0.494 | 0.545 | 0.500 | 0.552 | 0.520 |

| sample | target | actual positive | actual negative | actual zero | predicted positive | predicted negative | TP | TN | FP | FN |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| earlier | relative | 31 | 43 | 0 | 32 | 30 | 17 | 19 | 15 | 11 |
| earlier | raw_change | 40 | 34 | 0 | 32 | 30 | 20 | 13 | 12 | 17 |
| test | relative | 12 | 16 | 0 | 12 | 13 | 4 | 6 | 8 | 7 |
| test | raw_change | 13 | 15 | 0 | 12 | 13 | 4 | 6 | 8 | 7 |
| pooled | relative | 43 | 59 | 0 | 44 | 43 | 21 | 25 | 23 | 18 |
| pooled | raw_change | 53 | 49 | 0 | 44 | 43 | 24 | 19 | 20 | 24 |

The remainder of N after subtracting predicted positives and negatives is the abstention count: 12 earlier, three test, 15 pooled. Test predicted positives/negatives are 12/13; the scored relative target has 11 positives and 14 negatives. Full test relative classes are 12 positive and 16 negative. On the scored raw-change target the classes also happen to be 11/14, so its aggregate direction metrics match; the row-level target is conceptually different.

### Magnitude and uncertainty

| sample | events | N | Pearson | Spearman | mean | median | sd | min | max |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| earlier | 37 | 74 | 0.126 | 0.120 | 0.002 | 0.000 | 0.254 | -0.664 | 0.844 |
| test | 14 | 28 | -0.195 | -0.055 | 0.041 | 0.000 | 0.295 | -0.424 | 1.067 |
| pooled | 51 | 102 | 0.010 | 0.042 | 0.013 | 0.000 | 0.265 | -0.664 | 1.067 |

Impact distributions and correlations include abstentions. Mean, median, SD and range are net-rating points; correlation targets actual minus M3 before. In the testing period, projected impacts are much smaller than actual forecast deviations.

Positive MAE gain means before error minus after error, so a negative value means the trade adjustment worsens forecasts. Direction and raw direction intervals are accuracy intervals on nonabstaining observations.

| sample | quantity | events | N | estimate | low | high | valid draws |
| --- | --- | --- | --- | --- | --- | --- | --- |
| earlier | M1_MAE_gain | 37 | 74 | -0.031 | -0.137 | 0.069 | 2000.000 |
| earlier | M3_MAE_gain | 37 | 74 | -0.009 | -0.072 | 0.054 | 2000.000 |
| earlier | direction | 37 | 74 | 0.581 | 0.459 | 0.691 | 2000.000 |
| earlier | raw_direction | 37 | 74 | 0.532 | 0.419 | 0.635 | 2000.000 |
| test | M1_MAE_gain | 14 | 28 | -0.114 | -0.324 | 0.088 | 2000.000 |
| test | M3_MAE_gain | 14 | 28 | -0.067 | -0.167 | 0.031 | 2000.000 |
| test | direction | 14 | 28 | 0.400 | 0.214 | 0.577 | 2000.000 |
| test | raw_direction | 14 | 28 | 0.400 | 0.250 | 0.538 | 2000.000 |
| pooled | M1_MAE_gain | 51 | 102 | -0.054 | -0.148 | 0.033 | 2000.000 |
| pooled | M3_MAE_gain | 51 | 102 | -0.025 | -0.078 | 0.031 | 2000.000 |
| pooled | direction | 51 | 102 | 0.529 | 0.430 | 0.633 | 2000.000 |
| pooled | raw_direction | 51 | 102 | 0.494 | 0.404 | 0.588 | 2000.000 |

### Prespecified sensitivity results

Each restriction is applied separately within each period. Event counts below include events with only one qualifying side. Main M3 comparisons and relative-direction accuracy follow; all six forecast metrics, both direction targets, impact distributions and paired intervals for every restriction remain in the returned object.

| sample | events | N | M3 before MAE | M3 before RMSE | M3 after MAE | M3 after RMSE | MAE gain | CI low | CI high | direction N | direction accuracy |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| earlier_positive_minutes | 36 | 62 | 3.352 | 4.371 | 3.362 | 4.341 | -0.011 | -0.081 | 0.067 | 62 | 0.581 |
| earlier_coverage90 | 24 | 29 | 3.071 | 3.951 | 3.047 | 3.907 | 0.024 | -0.047 | 0.116 | 24 | 0.542 |
| earlier_no_nearby | 17 | 19 | 3.386 | 4.607 | 3.329 | 4.534 | 0.057 | -0.022 | 0.157 | 16 | 0.625 |
| test_positive_minutes | 13 | 25 | 4.963 | 5.797 | 5.038 | 5.873 | -0.076 | -0.185 | 0.034 | 25 | 0.400 |
| test_coverage90 | 11 | 15 | 5.814 | 6.584 | 5.910 | 6.711 | -0.097 | -0.257 | 0.080 | 13 | 0.308 |
| test_no_nearby | 5 | 5 | 3.505 | 4.027 | 3.521 | 4.004 | -0.016 | -0.151 | 0.082 | 4 | 0.750 |
| pooled_positive_minutes | 49 | 87 | 3.815 | 4.824 | 3.844 | 4.831 | -0.029 | -0.089 | 0.036 | 87 | 0.529 |
| pooled_coverage90 | 35 | 44 | 4.006 | 5.007 | 4.023 | 5.041 | -0.017 | -0.098 | 0.071 | 37 | 0.459 |
| pooled_no_nearby | 22 | 24 | 3.411 | 4.492 | 3.369 | 4.429 | 0.042 | -0.027 | 0.126 | 20 | 0.650 |

On the test sample, positive-minute coverage is 25/25, the >=90% rating-coverage sample makes 13/15 directional calls, and the no-nearby sample makes 4/5. The latter has only five events, one eligible side each, and its 75% accuracy merely equals the 75% majority benchmark on those four scored rows. It is not evidence for selecting this subset as the preferred result. None of these test restrictions improves M3 MAE after accounting for the exchange.

### All held-out player inputs and predictions

The two tables below contain the same 28 team sides in the same order, keyed by date and team. Each pair of rows sharing a date/event represents opposite sides of a verified swap. Full event IDs, NBA IDs, source endpoints, all forecast values and rotation entries are retained in historical_trade_evaluation$heldout and $rotations. RAPM is from the listed immediately preceding season; minutes are normalized allocated minutes per game, not realized post-trade minutes.

| date | team | incoming | outgoing | source season | incoming rapm | outgoing rapm | allocated minutes | rating coverage |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 2024-01-23 | CHA | Kyle Lowry | Terry Rozier | 2023 | 0.540 | -0.873 | 30.935 | 0.626 |
| 2024-01-23 | MIA | Terry Rozier | Kyle Lowry | 2023 | -0.873 | 0.540 | 19.148 | 0.885 |
| 2024-02-01 | HOU | Steven Adams | Victor Oladipo | 2023 | 1.691 | -0.124 | 0.000 | 0.855 |
| 2024-02-01 | MEM | Victor Oladipo | Steven Adams | 2023 | -0.124 | 1.691 | 0.000 | 0.951 |
| 2024-02-07 | BOS | Xavier Tillman | Lamar Stevens | 2023 | -0.986 | -0.980 | 3.440 | 0.997 |
| 2024-02-07 | MEM | Lamar Stevens | Xavier Tillman | 2023 | -0.980 | -0.986 | 15.404 | 0.894 |
| 2024-02-08 | DET | Simone Fontecchio | Kevin Knox Ii | 2023 | -2.886 | -1.699 | 18.542 | 0.850 |
| 2024-02-08 | UTA | Kevin Knox Ii | Simone Fontecchio | 2023 | -1.699 | -2.886 | 26.434 | 0.905 |
| 2024-02-08 | DAL | Daniel Gafford | Richaun Holmes | 2023 | -0.520 | -1.325 | 3.727 | 0.893 |
| 2024-02-08 | WAS | Richaun Holmes | Daniel Gafford | 2023 | -1.325 | -0.520 | 24.603 | 0.885 |
| 2024-02-08 | MIL | Patrick Beverley | Cameron Payne | 2023 | -0.793 | 0.436 | 9.772 | 0.952 |
| 2024-02-08 | PHI | Cameron Payne | Patrick Beverley | 2023 | 0.436 | -0.793 | 21.114 | 0.978 |
| 2024-12-15 | BKN | Deanthony Melton | Dennis Schroder | 2024 | 2.272 | -1.293 | 29.608 | 0.971 |
| 2024-12-15 | GSW | Dennis Schroder | Deanthony Melton | 2024 | -1.293 | 2.272 | 3.532 | 1.000 |
| 2025-01-15 | CHA | Josh Okogie | Nick Richards | 2024 | 0.221 | -2.113 | 15.077 | 0.888 |
| 2025-01-15 | PHX | Nick Richards | Josh Okogie | 2024 | -2.113 | 0.221 | 9.628 | 0.855 |
| 2025-02-04 | DAL | Caleb Martin | Quentin Grimes | 2024 | 0.491 | -0.906 | 24.406 | 0.985 |
| 2025-02-04 | PHI | Quentin Grimes | Caleb Martin | 2024 | -0.906 | 0.491 | 13.306 | 0.742 |
| 2025-02-05 | SAC | Jonas Valanciunas | Sidy Cissoko | 2024 | 1.194 | 0.499 | 0.000 | 0.962 |
| 2025-02-05 | WAS | Sidy Cissoko | Jonas Valanciunas | 2024 | 0.499 | 1.194 | 20.255 | 0.702 |
| 2026-02-01 | ATL | Duop Reath | Vit Krejci | 2025 | -0.816 | -0.062 | 19.506 | 0.967 |
| 2026-02-01 | POR | Vit Krejci | Duop Reath | 2025 | -0.062 | -0.816 | 3.761 | 0.847 |
| 2026-02-04 | CLE | James Harden | Darius Garland | 2025 | 1.148 | 1.539 | 16.994 | 0.975 |
| 2026-02-04 | LAC | Darius Garland | James Harden | 2025 | 1.539 | 1.148 | 29.793 | 0.867 |
| 2026-02-05 | BOS | Nikola Vucevic | Anfernee Simons | 2025 | -0.054 | -1.497 | 23.371 | 0.917 |
| 2026-02-05 | CHI | Anfernee Simons | Nikola Vucevic | 2025 | -1.497 | -0.054 | 29.086 | 0.985 |
| 2026-02-05 | ATL | Gabe Vincent | Luke Kennard | 2025 | 0.189 | 0.476 | 18.949 | 0.966 |
| 2026-02-05 | LAL | Luke Kennard | Gabe Vincent | 2025 | 0.476 | 0.189 | 12.902 | 0.998 |

| date | team | B0 | B1 | M1 before | M1 after | M3 before | M3 after | impact | actual | relative | raw change |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 2024-01-23 | CHA | -14.944 | -9.664 | -2.530 | -1.619 | -8.435 | -7.993 | 0.442 | -9.036 | -0.601 | 5.908 |
| 2024-01-23 | MIA | -0.660 | -0.337 | 1.270 | 0.706 | -0.550 | -0.823 | -0.274 | 1.540 | 2.089 | 2.200 |
| 2024-02-01 | HOU | -2.800 | -1.734 | -1.673 | -1.673 | -2.883 | -2.883 | 0.000 | 0.295 | 3.177 | 3.095 |
| 2024-02-01 | MEM | -4.213 | -2.656 | 2.476 | 2.476 | -1.467 | -1.467 | 0.000 | -9.939 | -8.472 | -5.727 |
| 2024-02-07 | BOS | 8.962 | 5.946 | 7.583 | 7.583 | 6.583 | 6.583 | -0.000 | 17.692 | 11.109 | 8.730 |
| 2024-02-07 | MEM | -6.065 | -3.866 | 2.038 | 2.040 | -2.463 | -2.462 | 0.001 | -7.812 | -5.349 | -1.747 |
| 2024-02-08 | DET | -5.699 | -3.627 | -5.076 | -5.535 | -5.760 | -5.983 | -0.222 | -8.424 | -2.663 | -2.725 |
| 2024-02-08 | UTA | 4.367 | 2.946 | 0.555 | 1.208 | 1.230 | 1.547 | 0.317 | -9.745 | -10.974 | -14.112 |
| 2024-02-08 | DAL | -2.268 | -1.387 | 4.080 | 4.142 | 0.133 | 0.164 | 0.030 | 7.145 | 7.012 | 9.413 |
| 2024-02-08 | WAS | -7.817 | -5.010 | -0.141 | -0.554 | -4.262 | -4.462 | -0.200 | -11.507 | -7.245 | -3.690 |
| 2024-02-08 | MIL | -0.337 | -0.126 | 3.594 | 3.344 | 0.715 | 0.593 | -0.121 | 5.221 | 4.506 | 5.557 |
| 2024-02-08 | PHI | -4.534 | -2.866 | 1.660 | 2.201 | -1.999 | -1.737 | 0.262 | -4.601 | -2.602 | -0.067 |
| 2024-12-15 | BKN | -5.499 | -3.497 | -3.225 | -1.025 | -4.777 | -3.710 | 1.067 | -12.219 | -7.442 | -6.720 |
| 2024-12-15 | GSW | 1.279 | 0.929 | 3.214 | 2.952 | 1.214 | 1.086 | -0.127 | -5.587 | -6.800 | -6.865 |
| 2025-01-15 | CHA | -7.501 | -4.804 | -4.412 | -3.678 | -6.200 | -5.844 | 0.356 | -10.609 | -4.409 | -3.108 |
| 2025-01-15 | PHX | -2.221 | -1.356 | 2.672 | 2.203 | -0.530 | -0.757 | -0.227 | -3.639 | -3.109 | -1.418 |
| 2025-02-04 | DAL | -4.504 | -2.846 | 1.915 | 2.625 | -1.863 | -1.518 | 0.345 | -6.179 | -4.317 | -1.676 |
| 2025-02-04 | PHI | -2.835 | -1.757 | 2.738 | 2.350 | -0.758 | -0.946 | -0.188 | -9.921 | -9.163 | -7.085 |
| 2025-02-05 | SAC | -0.194 | -0.033 | 3.962 | 3.962 | 0.953 | 0.953 | 0.000 | 0.301 | -0.652 | 0.495 |
| 2025-02-05 | WAS | -14.818 | -9.582 | -4.669 | -4.962 | -9.420 | -9.562 | -0.142 | -7.375 | 2.045 | 7.443 |
| 2026-02-01 | ATL | -1.491 | -0.879 | 2.392 | 2.085 | -0.357 | -0.506 | -0.149 | 7.325 | 7.682 | 8.817 |
| 2026-02-01 | POR | -1.180 | -0.676 | 0.434 | 0.493 | -1.175 | -1.146 | 0.029 | -0.097 | 1.078 | 1.082 |
| 2026-02-04 | CLE | 3.916 | 2.651 | 6.068 | 5.929 | 3.714 | 3.646 | -0.067 | 5.955 | 2.241 | 2.040 |
| 2026-02-04 | LAC | 6.274 | 4.191 | 6.472 | 6.715 | 4.907 | 5.025 | 0.118 | 3.675 | -1.232 | -2.599 |
| 2026-02-05 | BOS | 9.616 | 6.373 | 3.091 | 3.793 | 4.680 | 5.021 | 0.341 | 7.060 | 2.380 | -2.556 |
| 2026-02-05 | CHI | -2.653 | -1.638 | 0.088 | -0.786 | -1.966 | -2.390 | -0.424 | -7.233 | -5.267 | -4.580 |
| 2026-02-05 | ATL | -0.193 | -0.031 | 2.330 | 2.217 | 0.163 | 0.107 | -0.055 | 8.539 | 8.376 | 8.731 |
| 2026-02-05 | LAL | 1.050 | 0.780 | 1.779 | 1.856 | 0.421 | 0.458 | 0.037 | 4.802 | 4.381 | 3.752 |

### Plot and interpretation

![Projected M3 trade impact versus actual net rating relative to the unchanged forecast](historical_trade_scatter.png)

Accounting for the exchange does not improve the primary held-out forecast: M3 MAE rises from 4.871 to 4.938 (gain -0.067; 95% event-bootstrap interval [-0.167, 0.031]), and RMSE rises from 5.739 to 5.808. Test direction accuracy is 40.0% with a wide interval [21.4%, 57.7%], below the comparable 56.0% majority benchmark. Test Pearson correlation is -0.195 and Spearman correlation -0.055. M1 also worsens after replacement. Earlier and pooled M3 MAE gains are negative as well. This provides no evidence that this equal-minutes additive trade adjustment adds useful predictive information in the available sample; it does not prove that all player-impact methods are unhelpful.

Only 14 held-out events underpin 28 related observations, and only 25 sides receive nonzero predictions. A same-role replacement assumption cannot account for health, actual participation, waived players, coaching, schedule changes, other roster moves or fit. Historical RAPM publication/model vintages remain unverified; season lagging restricts game inputs but does not certify as-published information. Neither forecast residuals nor raw pre/post changes identify causal trade effects.

All models remained frozen (serialized the earlier analysis model objects checked unchanged). Earlier files were preserved. Unique player/game and impact keys, correct IDs, complete strict-date windows, source-season cutoffs, aggregate outcome identities, replacement arithmetic and event-level chronological partitions passed checks. No data collection, CSV/RDS/model exports, model fitting, hypothetical trade generation or further modeling.

**Stop after the earlier analysis.**


---

## Archived research record: nba_trade_recommender/lineup_model_replication/README.md

# Five-player lineup model replication
**Current implementation:** additive_lineup_valuation.ipynb is the earlier analysis additive continuous diagnostic. Previous lineup classifiers and persistence diagnostics are preserved and no longer being developed. Earlier R sections below are historical records; the preserved
`reproduce_anc.R` is legacy work, not the current modeling entry point. R now
serves source access and necessary extraction only.

Reconstruct the data needed to reproduce the seven-classifier unanimous-consent
ANC in [Martonosi, Gonzalez and Oshiro (2023), v1](https://arxiv.org/html/2303.04963v1).
The complete paper, including Appendices A/B/C, was reviewed. This analysis prepares
data only: no classifiers, scaling, splits, tuning, RAPM or trade simulations.
Previous the earlier analysis files are unchanged.

## Rebuild and in-memory objects

From the project root:


Dependencies: `data.table`, `arrow`, and `curl` (only for missing source downloads).
Set `allow_download=TRUE` to retrieve the three required source assets if absent.
Existing project datasets are read in place. Source files are cached; modeling
datasets are not exported. `cohorts` contains five named datasets, each with
separate `metadata` and `predictors` frames and `predictor_season=2018`.
`players`, `raw_lineups`, `mapping`, `checks`, `missing_players`, `examples`,
`official_overlap` and source MD5 hashes remain available for inspection.

## Sources and completeness

- Reuse `.nba_preprocessing_cache/sources/player_profiles/player_master_2018.rds`
  for full-season traditional totals. The 2019 file supplies names and a separate
  reported-team roster proxy, never individual performance predictors.
- Reuse the existing player-game CSV for validated NBA IDs and season/team
  memberships, and team-game CSV for independent final-score checks.
- Direct NBA Stats requests timed out. The hoopR `load_nba_stats_lineups()`
  release files for both seasons have only **2,000 regular-season rows per
  measure/mode**, so they cannot establish league-wide lineup coverage. A separate
  league-dashboard cube check also did not supply complete five-player coverage.
  These diagnostic source downloads remain cached to avoid repeating requests.
- Fallback: [nbadatar's published lineup-stint tables](https://github.com/ramirobentes/nba_data)
  (`lineup_stats_regular_2018.parquet`, `...2019.parquet`). Download directly from
  the same URLs used by [its R loader](https://github.com/ramirobentes/nbadatar/blob/main/R/load.R);
  no package installation or play-by-play reconstruction is needed. Each row is
  one team side of a stint. Aggregate by season, NBA team ID and sorted player IDs.
- Obtain only missing 2018 hustle totals from the
  [hoopR NBA hustle release](https://hoopr.sportsdataverse.org/reference/load_nba_stats_hustle.html):
  `leaguehustlestatsplayer_regular-season_totals_2018.parquet` (536 players).
  Every minutes-eligible player has all eight metrics. No 2019 hustle download.

Fallback coverage: **74,018 / 75,468 stint sides**, respectively, cover **1,230
games and all 30 teams in each season**. All 2,460 team-game scores per season
agree exactly with the existing team-game file. Summed stint seconds equal
regulation plus overtime duration for every team-game. Zero-duration stints
retain their scoring when aggregating; lineups with zero total duration have
undefined PMM and are excluded (three in 2018, nine in 2019).

Optional offensive/defensive possession counts and ratings are retained in
metadata using the fallback's possession definitions. They are not predictors
and are not represented as identical to NBA Stats ratings.

## All 28 source mappings and units

Traditional fields below refer to regular-season `Totals` rows in the existing
2018 profile; hustle fields refer to the new 2018 totals source. Full-season
player IDs are unique, including traded players: no team-stint duplication or
averaging of percentages. All counting fields use the traditional full-season
minutes denominator; hustle minutes in the source are rounded and are not used
as a separate denominator.

| Predictor | Source field | Conversion |
| --- | --- | --- |
| FGM | `fgm` | / minutes |
| FGA | `fga` | / minutes |
| FGPCT | `fgm`, `fga` | makes / attempts |
| FG3M | `fg3_m` | / minutes |
| FG3A | `fg3_a` | / minutes |
| FG3PCT | `fg3_m`, `fg3_a` | makes / attempts |
| FTM | `ftm` | / minutes |
| FTA | `fta` | / minutes |
| FTPCT | `ftm`, `fta` | makes / attempts |
| OREB | `oreb` | / minutes |
| DREB | `dreb` | / minutes |
| AST | `ast` | / minutes |
| TOV | `tov` | / minutes |
| STL | `stl` | / minutes |
| BLK | `blk` | / minutes |
| BLKA | `blka` | / minutes; blocks against |
| PF | `pf` | / minutes |
| PTS | `pts` | / minutes |
| PFD | `pfd` | / minutes |
| PMM | `plus_minus` | / minutes |
| CONTESTEDSHOTS | `contested_shots` | / minutes |
| CONTESTEDSHOTS2PT | `contested_shots_2_pt` | / minutes |
| CONTESTEDSHOTS3PT | `contested_shots_3_pt` | / minutes |
| CHARGESDRAWN | `charges_drawn` | / minutes |
| DEFLECTIONS | `deflections` | / minutes |
| LOOSEBALLSRECOVERED | `loose_balls_recovered` | / minutes |
| SCREENASSISTS | `screen_assists` | / minutes |
| BOXOUTS | `box_outs` | / minutes |

Shooting percentages retain NBA's 0-1 proportion convention and are never divided
by minutes. Recompute ratios from totals rather than averaging percentages;
for zero attempts retain the source percentage (zero). Check agreement with the
source's three-decimal published percentages within 0.00051. The paper does not
explicitly distinguish proportion versus 0-100 encoding; this convention is
recorded rather than claiming its undocumented scale is known.

**BLKA ambiguity:** Appendix A says "blocks attempted." The actual NBA field
counts the player's shots blocked by defenders, not unsuccessful defensive
block attempts. Use the field matching the acronym; no substitute is introduced.
[NBA glossary](https://www.nba.com/stats/help/glossary#blka)

## Eligibility and feature construction

Require five distinct numeric NBA player IDs, known names and valid season/team
membership. A player must have **at least 50 minutes in 2017-18** and finite
values for all 28 metrics. No missing metrics are imputed. All 483 players meeting
the minutes threshold also have complete metrics. Regular-season-only filtering
handles playoff-only players without a manual Ty Lawson exception.

Development lineups require **at least 25 minutes together** in 2017-18.
Minutes are exact stint seconds / 60; thresholds are applied before rounding.
Lineup PMM = summed plus-minus / summed minutes; elite = PMM > 0, with zero
labeled not elite. Independently sort the five values for each metric ascending,
producing `FGM_1` through `BOXOUTS_5`, exactly **140 finite predictors**. Names,
IDs, team, season, minutes, PMM and target stay in metadata. Nothing is standardized.

Both 2019 observed cohorts use only 2018 individual predictors. The second
restricts to >=25 minutes of realized 2019 play: retrospective eligibility, not
information available when forecasting. Dataset membership and outcomes depend
on 2019; the predictor values do not. The same-season 2018 experiment intentionally
uses full-season player statistics, as requested for replication; it is not a
prospective within-season forecast.

## Sizes and comparison

Paper future counts below sum Table 9 cells; cohort player counts are not supplied
there. Published development positives total 470 across the reported split.

| Quantity | Published | Reconstructed |
| --- | ---: | ---: |
| 2017-18 raw players | 540 | 540 |
| Players with >=50 minutes | 483 | 483 |
| Positive-duration lineups after player eligibility | >14,000 | 13,572 |
| Development lineups >=25 minutes | 888 | 813 |
| Development elite / not elite | 470 / 418 | 430 / 383 |
| 2018-19 reported-roster players | 530 | 530 |
| Those with eligible prior-year statistics | 392 | 394 |
| Future observed eligible lineups, unrestricted | 737 | 6,406 |
| Future observed eligible lineups, >=25 minutes | 356 | 485 |

| Prepared cohort | Lineups | Distinct players | Teams | Elite | Not elite | Elite % |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Development | 813 | 408 | 30 | 430 | 383 | 52.89 |
| Future observed, unrestricted | 6,406 | 385 | 30 | 2,709 | 3,697 | 42.29 |
| Future observed, >=25 minutes | 485 | 310 | 28 | 297 | 188 | 61.24 |
| Future reported-roster proxy, unrestricted | 3,948 | 373 | 30 | 1,764 | 2,184 | 44.68 |
| Future reported-roster proxy, >=25 minutes | 365 | 268 | 27 | 231 | 134 | 63.29 |

There are 13,899 raw 2018 lineup keys and 14,830 raw 2019 keys before duration
and eligibility restrictions. ATL and PHX have no eligible >=25-minute future
lineup; this is eligibility loss, not missing team data. Do not discard additional
observations to match the paper.

## Roster and numerical-replication limitations

The paper's roster discussion includes midseason arrivals and explicitly places
Zubac with LAC rather than his earlier LAL team. It is not a preseason snapshot.
Its exact historical NBA roster extract is unavailable here. The existing 2019
profile has one reported team per player; apply that as a **separate roster proxy**,
not as a claim to recover the authors' extract. Full-season observed memberships
can include multiple teams per player and do not establish simultaneous roster
membership. The unrestricted observed cohort uses no single-team snapshot filter.
The proxy removes earlier-team lineups and reduces the >=25-minute cohort to
365, near but unequal to 356; its unrestricted count remains far larger than 737.
The two-player eligibility discrepancy is unresolved without the original roster.

Original BigDataBall lineup data and its stint/scoring conventions are unavailable.
Our 813 development lineups also match the number >=25 minutes in the capped
NBA release, despite that release's insufficient low-minute coverage. All 2,000
NBA lineup keys match fallback keys; 1,963 plus-minus totals agree exactly.
The other 37 differ by one to three points; two change the target sign. Small
scoring-attribution and timing differences remain, so exact numerical
reproduction is not asserted. Known endpoint capping, differing roster extracts,
rounding and source conventions must not be hidden by forcing published counts.

Manual paper checks: the Boston example's five FGM/minute values round to
0.17, 0.28, 0.18, 0.15 and 0.16, matching Table 1. For 2019, the Horford/Irving/
Smart/Brown/Tatum lineup has 56.438 minutes, +17 and PMM 0.3012; the Curry/Durant/
Thompson/Green/Looney lineup has 312.585 minutes, +121 and PMM 0.3871. These
agree with the paper's rounded 56/0.30 and 313/0.39 examples.

## Validation and readiness

An offline rebuild passed: source seasons and regular-season stamps; all games
and 30 teams per season; exact final scores and durations; unique stint and
lineup-team-season keys; five distinct identified players; historical team
membership; unique full-season player rows; correct inclusive thresholds;
exact targets; 140 finite inputs; ascending order statistics; and 2018-only
future predictor construction. The >=25-minute future frame is checked as a
literal row subset of the unrestricted 2018-feature frame.

**Sufficient data exist for a methodological ANC reproduction**, with 813
development rows and all 28 named metrics. **Exact numerical reproduction is not
established**, given unavailable BigDataBall data/roster snapshot, source differences
and the BLKA wording ambiguity. Appendix B's minima-only variant is not constructed.
No random train/test allocation or model training occurs in the earlier analysis. Shared
players across lineups and same-season predictor/outcome dependence should be
acknowledged when interpreting the paper's later random-split experiment.

**Stop after data preparation and validation. Do not begin the earlier analysis.**

## ANC methodological reproduction

The earlier analysis was subsequently authorized. `reproduce_anc.R` uses the retained
`lineup_replication` object, without source recollection. Packages are rpart,
randomForest, adabag, e1071, class, MASS and base stats. No source or model exports.

The fixed stratified split uses seed **20230309**: 650 training observations
(344 elite, 306 not elite), 163 test observations (86 elite, 77 not elite).
Exact original split recovery is impossible with a different development cohort.
Ten stratified folds use only those 650 training rows. Every fold fits its own
means/SDs; test scaling uses only training rows.
The same split is used for full-feature and minima-only comparisons.

### Published parameters and implementation decisions

| Component | Main Table 5 | Appendix B |
| --- | --- | --- |
| Decision tree | cp 0.05; loss 1 | cp -1; loss 1 |
| Random forest | cutoff 0.7; 500 trees | cutoff 0.7; 100 trees |
| Boosting | 500 trees; depth 3; cp 0.01 | same |
| Radial SVM | cost 1; gamma 1 | cost 0.1; gamma 0.01 |
| KNN | k 7 | k 5 |
| Logistic | thresh 0.25, i.e. probability >0.75 | same |
| LDA | default moment/SVD | same |
| ANC | seven positive votes | seven positive votes |

Factor levels are `not_elite`, then `elite`; logistic probability is for elite.
Tree loss rows are true class and columns predicted class, with false-positive
cost in [not_elite, elite]. Trees use lineup-minute weights, grow at cp=-1 and
are pruned at the specified cp. Forest cutoffs are named by class; cutoff 0.7
requires more evidence for elite. SVM receives externally standardized predictors
with its internal scaling disabled. KNN uses the same standardized space.
Logistic classification uses full-predictor `stats::glm` and the requested
thresholds, following Section 2.3.6. Section 4.3 reports backward selection for
interpretation but gives no criterion or reproducible procedure. An initial
training-only implementation assumed backward AIC selection; that assumption
was removed and its unfinished pilot fits discarded **before any test evaluation**.
No Table 7 interpretive variable-selection results are claimed as reproduced.

**Weighting deviations:** unmodified `adabag::boosting()` initializes uniform
case weights and ignores case weights supplied through `...`; no supported
initial minute-weight argument exists. `MASS::lda()` likewise has no observation
weights. Both are explicitly unweighted here, rather than silently introducing
custom replacements. These prevent an exact reproduction of the paper's stated
weighting. Trees' unused internal cross-validation is disabled (`xval=0`); fixed
cp pruning does not use those internal error estimates. Boosting's supported
`newmfinal` prediction obtains the 100-tree prefix from a 500-tree fit. Cutoffs,
thresholds and tree pruning reuse the same fitted objects where appropriate.

### Training-only local selection rule (fixed before evaluation)

Use the complete Table 4 grid: 41 cached subclassifier prediction configurations
per fold, 34,992 combinations of subclassifier settings, and vote thresholds 1-7
for **244,944 ensemble configurations**. Fit each distinct model only once per
fold; retain OOF predictions and reuse them. Undefined precision in any fold
makes a combination ineligible, never perfect. Retain mean/minimum/SD of fold
precision, mean accuracy and positive coverage. The deterministic rule maximizes
worst-fold precision, then mean precision, then minimizes SD, then maximizes
accuracy, coverage and required votes, with row index as final tie-breaker.
This is a declared replacement for the authors' subjective efficient-frontier
choice, not a recovered original selection algorithm. No held-out outcome enters it.

Boosting uses the original adabag function body with a private cache for caret's
repeated rpart-importance metadata lookup. No package namespace is modified.
A verification case matched the unmodified function's tree weights, importance,
classes and predictions exactly. This changes computational overhead, not the
classifier. Independent fold jobs use explicit per-fit seeds; parallel worker
count is not a tuning parameter. All unique fitting paths and OOF predictions
are retained in memory; ensembles only reuse those cached predictions.

### Evaluation protocol and uncertainty

Same-season test fits use only the 650 training lineups. For future evaluation,
Section 4.4 is followed by refitting at frozen settings on all 813 development
lineups, including a scaler fit on those 813 rows. Future predictors remain
2017-18-only. Predict all 6,406 future observed lineups once, then take literal
row subsets for the other three cohorts, preserving identical predictions on
shared rows. No future outcome is passed to fitting or selection.

Metrics retain TP/FP/TN/FN counts; precision is TP/(TP+FP), coverage is positive
calls/N, and precision lift is precision minus the cohort's elite prevalence.
Precision with no positive calls is undefined, not perfect. Team-cluster
percentile intervals use 2,000 bootstrap resamples conditional on fitted models,
with undefined draws omitted and their valid count reported. Shared players
across teams, model fitting/selection uncertainty and other dependence remain
unaccounted for. Sparse calls can make this bootstrap degenerate; Wilson
intervals are also retained as **independent-binomial references only**, not as
dependence-adjusted uncertainty estimates.

Same-season full-season player predictors and lineup outcomes are contemporaneous;
the held-out experiment is not prospective forecasting. Future cohorts are
conditional on realized lineup use, prior-player eligibility, and in the proxy
case the reported roster. Their source differences and class prevalences prevent
an exact comparison with the published samples. Appendix B also changes several
hyperparameters, so comparing it to the full ANC does not isolate a causal effect
of adding order-statistic ranks.

<!-- PYTHON_FIXED_ANC -->
## Fixed-parameter Python ANC reproduction

Python now owns preprocessing, feature engineering, analysis, fitting, evaluation and visualization in `reproduce_anc.ipynb`. R is reserved for existing collection infrastructure and `extract_python_inputs.R`, which serializes raw RDS-only player totals and the completed the earlier analysis reference. Two consolidated bridge files are in cache: `python_player_statistics.parquet` and `python_lineup_reference.parquet`. Existing hustle/stint Parquets are read directly; no NBA data was recollected. Prior R code, image and its background-completed result are preserved, not used for Python setting selection.

Run notebook cells sequentially from a fresh Python kernel. Requirements: numpy, pandas, scipy, scikit-learn, matplotlib, pyarrow, IPython and threadpoolctl. Executed versions:

| package | version |
| --- | --- |
| Python | 3.10.9 |
| numpy | 1.23.5 |
| pandas | 1.5.3 |
| scikit-learn | 1.2.1 |
| threadpoolctl | 3.8.0 |

The notebook outputs are checkpointed during execution. No joint search, minima-only experiment, extra seasons, model exports or trade simulations run in Python.

### Data and split validation

Python reconstructs rates, lineups and all 140 features and checks every eligible value against R the earlier analysis at 1e-12 tolerance before training. It also checks game scores/durations, IDs, eligibility, targets and season restrictions.

| cohort | N | players | teams | elite | not_elite | max_feature_difference |
| --- | --- | --- | --- | --- | --- | --- |
| development | 813 | 408 | 30 | 430 | 383 | 0.0000 |
| observed | 6406 | 385 | 30 | 2709 | 3697 | 0.0000 |
| observed_25 | 485 | 310 | 28 | 297 | 188 | 0.0000 |
| roster_proxy | 3948 | 373 | 30 | 1764 | 2184 | 0.0000 |
| roster_proxy_25 | 365 | 268 | 27 | 231 | 134 | 0.0000 |

One stratified split is fixed with seed 20230309. Scaling uses training means and sample SD only.

| partition | N | elite | not_elite | prevalence |
| --- | --- | --- | --- | --- |
| train | 650 | 344 | 306 | 0.5292 |
| test | 163 | 86 | 77 | 0.5276 |

### Classifier translations

All seven published Table 5 settings are translated in notebook section 6. Main weighted CART uses cp 0.05/loss 1; forest uses 500 trees, floor(sqrt(140)) sampled features and elite probability >0.7; weighted discrete SAMME uses 500 depth-3 trees/cp 0.01 proxy/learning rate 0.5; radial SVM C=gamma=1; KNN k=7; unregularized logistic uses probability >0.75; LDA uses default unweighted SVD. ANC requires all seven elite votes.

R cp is not equated to sklearn ccp_alpha: the proxy is cp times weighted root misclassification risk, but sklearn prunes a different Gini objective. rpart node defaults 20/7/depth 30 are matched, with boosting depth 3. Boosting uses weighted full-data fits instead of adabag weighted bootstrap resampling and differs in early stopping. Binary learning_rate=0.5 matches the Breiman half-log update, not SAMME.R. Logistic explicitly has no L2 penalty; its solver differs from R IRLS. Section 4.3 backward selection has no reproducible criterion and is not inserted into classification. LDA has no case-weight interface and is explicitly unweighted, with SVD handling rank deficiency without shrinkage. These are documented approximations, not identical R classifiers.

Models fitted on the 650 training rows remain frozen for all future cohorts, following the current freeze instruction. The paper instead refits on all development rows before future evaluation: this is an explicit protocol difference. Future predictions are computed once and reused for subsets; no future outcomes enter fitting.

### Fit diagnostics

| model | status | converged | warnings | error | seconds |
| --- | --- | --- | --- | --- | --- |
| Decision tree | ok | True |  |  | 0.1061 |
| Random forest | ok | True |  |  | 3.5604 |
| Boosting | ok | True |  |  | 18.5763 |
| SVM | ok | True |  |  | 0.0533 |
| KNN | ok | True |  |  | 0.0118 |
| Logistic | ok | True |  |  | 0.0498 |
| LDA | ok | True |  |  | 0.0522 |

Failure or nonconvergence prevents reporting a complete ANC; individual results remain. No automatic substitute or favorable-seed retry is used.

### Same-season and closest future comparison

TP/positive_N is every precision numerator/denominator. Precision lift is an absolute proportion difference from prevalence. Published samples differ from ours.

| cohort | model | N | TP | positive_N | precision | prevalence | precision_lift | recall | specificity | accuracy | balanced_accuracy | F1 | coverage |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| development_test | Published ANC | 176 | 13 | 15 | 0.8667 | 0.5398 | 0.3269 | 0.1368 | 0.9753 | 0.5227 | 0.5561 | 0.2364 | 0.0852 |
| roster_proxy_25 | Published ANC | 356 | 20 | 26 | 0.7692 | 0.6208 | 0.1484 | 0.0905 | 0.9556 | 0.4185 | 0.5230 | 0.1619 | 0.0730 |
| development_test | Decision tree | 163 | 40 | 59 | 0.6780 | 0.5276 | 0.1504 | 0.4651 | 0.7532 | 0.6012 | 0.6092 | 0.5517 | 0.3620 |
| development_test | Random forest | 163 | 25 | 37 | 0.6757 | 0.5276 | 0.1481 | 0.2907 | 0.8442 | 0.5521 | 0.5674 | 0.4065 | 0.2270 |
| development_test | Boosting | 163 | 58 | 95 | 0.6105 | 0.5276 | 0.0829 | 0.6744 | 0.5195 | 0.6012 | 0.5969 | 0.6409 | 0.5828 |
| development_test | SVM | 163 | 86 | 163 | 0.5276 | 0.5276 | 0.0000 | 1.0000 | 0.0000 | 0.5276 | 0.5000 | 0.6908 | 1.0000 |
| development_test | KNN | 163 | 50 | 93 | 0.5376 | 0.5276 | 0.0100 | 0.5814 | 0.4416 | 0.5153 | 0.5115 | 0.5587 | 0.5706 |
| development_test | Logistic | 163 | 35 | 56 | 0.6250 | 0.5276 | 0.0974 | 0.4070 | 0.7273 | 0.5583 | 0.5671 | 0.4930 | 0.3436 |
| development_test | LDA | 163 | 52 | 88 | 0.5909 | 0.5276 | 0.0633 | 0.6047 | 0.5325 | 0.5706 | 0.5686 | 0.5977 | 0.5399 |
| development_test | ANC | 163 | 16 | 20 | 0.8000 | 0.5276 | 0.2724 | 0.1860 | 0.9481 | 0.5460 | 0.5670 | 0.3019 | 0.1227 |
| development_test | All-positive prevalence | 163 | 86 | 163 | 0.5276 | 0.5276 | 0.0000 | 1.0000 | 0.0000 | 0.5276 | 0.5000 | 0.6908 | 1.0000 |
| roster_proxy_25 | Decision tree | 365 | 98 | 142 | 0.6901 | 0.6329 | 0.0573 | 0.4242 | 0.6716 | 0.5151 | 0.5479 | 0.5255 | 0.3890 |
| roster_proxy_25 | Random forest | 365 | 55 | 71 | 0.7746 | 0.6329 | 0.1418 | 0.2381 | 0.8806 | 0.4740 | 0.5593 | 0.3642 | 0.1945 |
| roster_proxy_25 | Boosting | 365 | 162 | 245 | 0.6612 | 0.6329 | 0.0283 | 0.7013 | 0.3806 | 0.5836 | 0.5409 | 0.6807 | 0.6712 |
| roster_proxy_25 | SVM | 365 | 225 | 357 | 0.6303 | 0.6329 | -0.0026 | 0.9740 | 0.0149 | 0.6219 | 0.4945 | 0.7653 | 0.9781 |
| roster_proxy_25 | KNN | 365 | 155 | 238 | 0.6513 | 0.6329 | 0.0184 | 0.6710 | 0.3806 | 0.5644 | 0.5258 | 0.6610 | 0.6521 |
| roster_proxy_25 | Logistic | 365 | 83 | 133 | 0.6241 | 0.6329 | -0.0088 | 0.3593 | 0.6269 | 0.4575 | 0.4931 | 0.4560 | 0.3644 |
| roster_proxy_25 | LDA | 365 | 130 | 204 | 0.6373 | 0.6329 | 0.0044 | 0.5628 | 0.4478 | 0.5205 | 0.5053 | 0.5977 | 0.5589 |
| roster_proxy_25 | ANC | 365 | 32 | 45 | 0.7111 | 0.6329 | 0.0782 | 0.1385 | 0.9030 | 0.4192 | 0.5208 | 0.2319 | 0.1233 |
| roster_proxy_25 | All-positive prevalence | 365 | 231 | 365 | 0.6329 | 0.6329 | 0.0000 | 1.0000 | 0.0000 | 0.6329 | 0.5000 | 0.7752 | 1.0000 |

### ANC in every evaluation cohort

| cohort | model | N | prevalence | TP | FP | TN | FN | precision | recall | specificity | accuracy | balanced_accuracy | F1 | positive_N | coverage | precision_lift | precision_low | precision_high | valid_bootstrap | wilson_low | wilson_high | positive_teams |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| development_test | ANC | 163 | 0.5276 | 16 | 4 | 73 | 70 | 0.8000 | 0.1860 | 0.9481 | 0.5460 | 0.5670 | 0.3019 | 20 | 0.1227 | 0.2724 | 0.6667 | 0.9231 | 2000 | 0.5840 | 0.9193 | 11 |
| observed | ANC | 6406 | 0.4229 | 146 | 133 | 3564 | 2563 | 0.5233 | 0.0539 | 0.9640 | 0.5791 | 0.5090 | 0.0977 | 279 | 0.0436 | 0.1004 | 0.4554 | 0.5760 | 2000 | 0.4648 | 0.5812 | 15 |
| observed_25 | ANC | 485 | 0.6124 | 39 | 16 | 172 | 258 | 0.7091 | 0.1313 | 0.9149 | 0.4351 | 0.5231 | 0.2216 | 55 | 0.1134 | 0.0967 | 0.6207 | 0.7903 | 2000 | 0.5786 | 0.8123 | 13 |
| roster_proxy | ANC | 3948 | 0.4468 | 108 | 80 | 2104 | 1656 | 0.5745 | 0.0612 | 0.9634 | 0.5603 | 0.5123 | 0.1107 | 188 | 0.0476 | 0.1277 | 0.5170 | 0.6107 | 2000 | 0.5030 | 0.6430 | 13 |
| roster_proxy_25 | ANC | 365 | 0.6329 | 32 | 13 | 121 | 199 | 0.7111 | 0.1385 | 0.9030 | 0.4192 | 0.5208 | 0.2319 | 45 | 0.1233 | 0.0782 | 0.6316 | 0.7895 | 2000 | 0.5663 | 0.8227 | 9 |

Complete individual results for every cohort remain in result_table; confusion matrices are in confusions and their entries are TP/FP/TN/FN. The executed notebook includes all requested comparison figures.

### Interpretation and limits

development_test: precision 16/20 = 80.0%; prevalence 52.8%; coverage 12.3%; recall 18.6%.
observed: precision 146/279 = 52.3%; prevalence 42.3%; coverage 4.4%; recall 5.4%.
observed_25: precision 39/55 = 70.9%; prevalence 61.2%; coverage 11.3%; recall 13.1%.
roster_proxy: precision 108/188 = 57.4%; prevalence 44.7%; coverage 4.8%; recall 6.1%.
roster_proxy_25: precision 32/45 = 71.1%; prevalence 63.3%; coverage 12.3%; recall 13.9%.

Precision intervals resample teams 2,000 times conditional on fixed models. Shared players across teams, fitting/selection uncertainty and source uncertainty remain; intervals are descriptive. Sparse calls can make cluster intervals degenerate. Wilson intervals are independent-binomial references only, not a correction for lineup dependence. No calls means undefined precision.

Same-season player and lineup statistics are contemporaneous, not prospective. Future features are prior-year-only, but realized lineup use, >=25-minute filtering and reported-roster matching are retrospective. Exact BigDataBall data, original roster snapshot, authors' seed/split and original R implementations are unavailable. These results do not establish causal trade improvement or successful prospective acquisition decisions. Review the fixed benchmark and implementation differences before any tuning, full-development refit, extra seasons or continuous-outcome extensions.

**Stopped after the fixed-parameter Python replication.**

### Interpretation of the completed Python results

All seven classifiers fitted successfully with no convergence warnings. Same-season precision is **16/20 (80.0%)**, versus 52.8% prevalence and the paper's 13/15 (86.7%). The future restricted-roster result is **32/45 (71.1%)**, versus 63.3% prevalence and the paper's 20/26 (76.9%). Coverage is about 12.3% in both; recall is only 18.6% and 13.9%. The selective high-precision/low-recall pattern is present descriptively, but the published precision values are not recovered. In the >=25-minute future cohorts, accuracy is below the all-positive baseline despite higher precision. Same-season accuracy is 54.6%, slightly above its 52.8% all-positive baseline. This is a precision-focused screen.

Team-cluster precision intervals are 66.7?92.3% and 63.2?79.0%, respectively. They are conditional/descriptive and do not prove reliable incremental performance. The future lift is modest and cohort-dependent. This is not a successful prospective acquisition or causal trade-impact demonstration.

KNN distance-boundary tie handling also differs from R: sklearn selects exactly k neighbors; class::knn can include tied neighbors. An initial threadpoolctl 2.2.0/OpenBLAS inspection failure occurred before any model fitted. Updating threadpoolctl to 3.8.0 resolved it, without changing seeds or model settings. The executed notebook completed after that environment repair.


An important unfavorable component comparison: on the restricted future roster proxy, the random forest has **55/71 correct positive calls (77.5% precision; 23.8% recall)**, versus the ANC's **32/45 (71.1%; 13.9% recall)**. Unanimous consent does not improve on that component in this cohort. This is a diagnostic finding, not a reason to retune or choose a new preferred model using future outcomes.

<!-- END_PYTHON_FIXED_ANC -->

<!-- HISTORICAL_LINEUP_VALIDATION -->
## Prior-season historical validation

Run `historical_lineup_validation.ipynb` sequentially in Python, with the same
environment listed above. It reuses the frozen the earlier analysis estimator definitions
through an AST whitelist without executing or changing the replication notebook.
Raw RDS-only traditional totals for 2016–2025 are serialized once in
`cache/player_totals_2016_2025.parquet`; R performs source extraction only.
Additional raw hustle and lineup-stint Parquets use the existing SportsDataverse
and nbadatar sources, with one bounded attempt per missing file and cache reuse.
There are no new model/data exports or trade simulations.

### Coverage audit, completed before fitting

All 28 player metrics, including eight hustle measures, are usable from **2017–18**.
Box-out tracking is unavailable/all zero in the earlier candidate sources;
2015–16 also has 71 missing hustle records among minute-eligible players. Those
years are excluded rather than silently zero-filled. This supports target seasons
**2018–19 through 2025–26**, always using the immediately preceding completed
regular season. All eligible prior players have at least 50 minutes and finite
values for all 28 metrics. The 140 sorted features match the existing 2018–19
reference at 1e-12 tolerance.

| Target season | Prior players raw / eligible | Distinct source lineups | Eligible observed | Eligible >=25 min | Positive observed / >=25 min | Eligible minute coverage |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 2018–19 | 540 / 483 | 14,830 | 6,406 | 485 | 42.29% / 61.24% | 56.06% |
| 2019–20 | 530 / 482 | 13,791 | 6,182 | 435 | 41.77% / 60.00% | 55.67% |
| 2020–21 | 529 / 476 | 14,826 | 6,914 | 424 | 42.58% / 60.38% | 58.15% |
| 2021–22 | 540 / 505 | 17,372 | 8,087 | 502 | 41.94% / 56.77% | 57.16% |
| 2022–23 | 605 / 526 | 16,769 | 8,083 | 480 | 42.10% / 59.17% | 57.76% |
| 2023–24 | 539 / 497 | 15,884 | 8,114 | 546 | 41.64% / 58.24% | 63.82% |
| 2024–25 | 572 / 518 | 17,966 | 7,926 | 487 | 42.33% / 61.81% | 57.04% |
| 2025–26 | 569 / 523 | 19,495 | 9,739 | 468 | 41.64% / 61.75% | 58.64% |

All eight target cohorts represent all 30 teams. Missing predictors among prior
players with >=50 minutes: zero in these seasons. Eligibility loss therefore
also reflects target players without a sufficient prior NBA season, including
rookies; prior-player completeness is not complete target-rotation coverage.
Source lineup counts include zero-duration combinations; evaluation requires
positive total lineup minutes. Minute coverage uses validated source games.

Every game score and player identity matches existing independent team/player
records. Exact stint duration is checked against 2880 + 300 × (max period − 4)
seconds. The box-score elapsed-minute field is independently checked within one
second because it sums rounded player minutes; applying exact equality to that
field initially produced false failures, corrected before any fit. One game,
LAL–MEM `0022301177` in 2023–24, has 2,946 stint seconds despite four periods
(expected 2,880); both sides are excluded without changing scores. Validated game
coverage is 99.919% that season and 100% otherwise. Non-counting Cup championship
games are excluded. Duplicate game/team/period/stint and lineup-season keys,
five distinct player IDs, team membership and prior-before-target dates are checked.

### Frozen evaluation design

Historical training observations also use strictly prior-season player predictors;
the original same-season experiment remains a separate frozen benchmark. Train on
>=25-minute historical lineups and evaluate both unrestricted observed lineups
and >=25-minute subsets, reusing identical predictions on shared observations.
Realized minutes are retrospective eligibility/weighting information, never a
target-season predictor.

The first two target cohorts supply history; main walk-forward evaluation covers
**2020–21 through 2025–26**. Recent training uses the last completed target cohort;
expanding training uses every completed qualifying target cohort. All training
outcomes mature before the target season starts, including COVID schedule changes.
The latest season is executed after an earlier-year checkpoint with all settings
frozen. It is reserved within this analysis, not an untouched project-wide
holdout: earlier project work inspected recent seasons, and the source audit
necessarily exposed outcome prevalence.

All seven classifiers and published thresholds remain fixed. Sample-SD scaling
uses training data only. Constant training columns, if any, retain their positions
with scale one and are recorded. The additive benchmark is an unweighted,
training-only one-variable logistic calibration of the mean of five players'
prior PMM values, using probability >0.50. Forest and logistic thresholds remain
>0.70 and >0.75; other classifiers use native decisions. Tree/boosting retain
historical-minute fitting weights; native LDA is unweighted, as in the earlier analysis.
No new parameters or models are selected using held-out performance. ANC requires
all seven successful, converged classifiers; empty calls have undefined precision.

### Completed results

Eight historical target cohorts contain **61,451 eligible observed lineups**,
including **3,827 with >=25 minutes**. Six forward test seasons, 2020–21 through
2025–26, contain **48,863 observed lineups** and **2,907 with >=25 minutes**.
The corresponding positive prevalences are 42.01% and 59.61%. Recent training
contains 435, 424, 502, 480, 546 and 487 lineups, respectively; expanding training
contains 920, 1,344, 1,846, 2,326, 2,872 and 3,359. All **84 seven-classifier fits
and 12 additive fits** succeeded without convergence warnings; no constant-column
fallback was needed. The complete seven-vote ANC was available throughout.

Pooled **>=25-minute** results, using one genuinely forward prediction per lineup:

| Training | Model | TP / calls | Precision | Recall | Accuracy | Balanced accuracy | F1 | Coverage |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Recent | Decision tree | 1363/2252 | 60.52% | 78.65% | 56.69% | 51.46% | 0.6841 | 77.47% |
| Recent | Random forest | 40/51 | 78.43% | 2.31% | 41.38% | 50.69% | 0.0448 | 1.75% |
| Recent | Boosting | 1225/1987 | 61.65% | 70.69% | 56.31% | 52.89% | 0.6586 | 68.35% |
| Recent | SVM | 1733/2907 | 59.61% | 100.00% | 59.61% | 50.00% | 0.7470 | 100.00% |
| Recent | KNN | 1201/1948 | 61.65% | 69.30% | 56.00% | 52.84% | 0.6525 | 67.01% |
| Recent | Logistic | 645/1025 | 62.93% | 37.22% | 49.50% | 52.43% | 0.4677 | 35.26% |
| Recent | LDA | 921/1458 | 63.17% | 53.14% | 53.59% | 53.70% | 0.5772 | 50.15% |
| Recent | Additive PMM | 1616/2642 | 61.17% | 93.25% | 60.68% | 52.93% | 0.7387 | 90.88% |
| Recent | ANC | 20/26 | 76.92% | 1.15% | 40.87% | 50.32% | 0.0227 | 0.89% |
| Recent | All-positive | 1733/2907 | 59.61% | 100.00% | 59.61% | 50.00% | 0.7470 | 100.00% |
| Expanding | Decision tree | 1661/2773 | 59.90% | 95.85% | 59.27% | 50.56% | 0.7372 | 95.39% |
| Expanding | Random forest | 32/41 | 78.05% | 1.85% | 41.18% | 50.54% | 0.0361 | 1.41% |
| Expanding | Boosting | 1437/2336 | 61.52% | 82.92% | 58.89% | 53.17% | 0.7063 | 80.36% |
| Expanding | SVM | 1733/2907 | 59.61% | 100.00% | 59.61% | 50.00% | 0.7470 | 100.00% |
| Expanding | KNN | 1182/1954 | 60.49% | 68.21% | 54.49% | 51.22% | 0.6412 | 67.22% |
| Expanding | Logistic | 366/543 | 67.40% | 21.12% | 46.89% | 53.02% | 0.3216 | 18.68% |
| Expanding | LDA | 1241/1991 | 62.33% | 71.61% | 57.28% | 53.86% | 0.6665 | 68.49% |
| Expanding | Additive PMM | 1656/2714 | 61.02% | 95.56% | 60.96% | 52.72% | 0.7448 | 93.36% |
| Expanding | ANC | 18/24 | 75.00% | 1.04% | 40.80% | 50.26% | 0.0205 | 0.83% |
| Expanding | All-positive | 1733/2907 | 59.61% | 100.00% | 59.61% | 50.00% | 0.7470 | 100.00% |

Precision lift is precision minus 59.61% prevalence, an absolute percentage-point
difference. ANC lifts are +17.31 points (recent) and +15.39 (expanding), with
season-block descriptive 95% precision intervals **60.00–95.45%** and
**50.00–100.00%**. Forest intervals are 73.97–91.30% and 52.17–92.31%.
These intervals condition on fitted models and do not establish comparative
significance. Seasonal intervals resample teams; some are degenerate because
all calls occur in very few clusters. A 100% interval based on 1–4 calls is not
credible evidence of certain future success.

Across **all observed lineups**, ANC records 116/218 = 53.21% precision with
0.45% coverage and 0.57% recall (recent), and 74/142 = 52.11% with 0.29% coverage
and 0.36% recall (expanding), against 42.01% prevalence. Forest records 198/388
= 51.03% and 137/261 = 52.49%, with 0.79% and 0.53% coverage. Full confusion
counts, all requested metrics and uncertainty for every model/season/cohort are
in the executed notebook, along with precision/recall, coverage and
precision-versus-coverage plots. Main >=25-minute ANC accuracy is about 41%,
below the 59.61% all-positive benchmark; balanced accuracy is about 50%.

### Seasonal stability and the reserved final season

| Ending year | Training | ANC TP / calls | Precision | Prevalence | Recall | Coverage |
| --- | --- | --- | --- | --- | --- | --- |
| 2021 | Recent | 3/3 | 100.00% | 60.38% | 1.17% | 0.71% |
| 2021 | Expanding | 9/11 | 81.82% | 60.38% | 3.52% | 2.59% |
| 2022 | Recent | 0/0 | undefined | 56.77% | 0.00% | 0.00% |
| 2022 | Expanding | 0/0 | undefined | 56.77% | 0.00% | 0.00% |
| 2023 | Recent | 5/5 | 100.00% | 59.17% | 1.76% | 1.04% |
| 2023 | Expanding | 2/2 | 100.00% | 59.17% | 0.70% | 0.42% |
| 2024 | Recent | 0/1 | 0.00% | 58.24% | 0.00% | 0.18% |
| 2024 | Expanding | 0/0 | undefined | 58.24% | 0.00% | 0.00% |
| 2025 | Recent | 6/7 | 85.71% | 61.81% | 1.99% | 1.44% |
| 2025 | Expanding | 3/7 | 42.86% | 61.81% | 1.00% | 1.44% |
| 2026 | Recent | 6/10 | 60.00% | 61.75% | 2.08% | 2.14% |
| 2026 | Expanding | 4/4 | 100.00% | 61.75% | 1.38% | 0.85% |

With >=25-minute outcomes, ANC exceeds prevalence in only **3/6 seasons** for
each strategy. Precision is defined in five recent and four expanding seasons;
the others have no calls. Among seasons where both methods have defined
precision, forest beats ANC in 2/5 (recent) and 1/4 (expanding), with ties and
losses in the others. It does not consistently dominate ANC. On unrestricted
observed lineups, ANC exceeds prevalence in 5/6 recent and 4/6 expanding seasons,
but recommendation coverage remains extremely small.

The reserved **2025–26** >=25-minute evaluation contains 468 lineups, with
61.75% prevalence. Recent ANC achieves 6/10 = 60.00%, below prevalence; expanding
ANC achieves 4/4, an insufficient sample for a reliable claim. Forest achieves
22/30 = 73.33% and 11/13 = 84.62%, respectively. These final results did not
change any model, threshold or training choice.

Expanding history does **not** consistently improve results: pooled >=25-minute
forest precision changes from 78.43% to 78.05%, and ANC from 76.92% to 75.00%,
while both cover fewer lineups. Paired season-block 95% intervals for expanding
minus recent precision span zero: forest −29.80 to +15.40 percentage points,
ANC −33.25 to +36.11. These broad descriptive intervals reflect the six-season
sample and sparse calls, not independent-lineup evidence.

### Comparison at the same recommendation count

Rank every classifier's available score and the additive score at **each
season's ANC call count**, then pool. Labels never select the count or threshold.
This is descriptive ranking, not a deployable threshold. Score ties are resolved
by stable canonical lineup order; their counts are retained in
`all_score_matched_results`. Discrete/near-constant scores can make such rankings
largely a tie-breaking exercise.

| Training | Score / method | TP / matched calls | Precision |
| --- | --- | --- | --- |
| Recent | ANC | 20/26 | 76.92% |
| Recent | Decision tree | 14/26 | 53.85% |
| Recent | Random forest | 19/26 | 73.08% |
| Recent | Boosting | 17/26 | 65.38% |
| Recent | SVM | 12/26 | 46.15% |
| Recent | KNN | 18/26 | 69.23% |
| Recent | Logistic | 20/26 | 76.92% |
| Recent | LDA | 21/26 | 80.77% |
| Recent | Additive PMM | 19/26 | 73.08% |
| Expanding | ANC | 18/24 | 75.00% |
| Expanding | Decision tree | 16/24 | 66.67% |
| Expanding | Random forest | 16/24 | 66.67% |
| Expanding | Boosting | 19/24 | 79.17% |
| Expanding | SVM | 15/24 | 62.50% |
| Expanding | KNN | 17/24 | 70.83% |
| Expanding | Logistic | 18/24 | 75.00% |
| Expanding | LDA | 18/24 | 75.00% |
| Expanding | Additive PMM | 18/24 | 75.00% |

The additive player-quality benchmark gets **19/26** correct versus recent ANC's
**20/26**—a one-call difference—and **18/24**, exactly tying expanding ANC.
Forest is not superior at these counts (19/26 and 16/24). LDA or boosting has
slightly higher matched precision in some pooled comparisons, but those tiny
differences do not justify selecting a winner using the reserved season.
There is **no demonstrated reliable advantage beyond aggregate player quality**.
At its operational >0.50 threshold the additive benchmark recommends 91–93% of
>=25-minute lineups and modestly improves accuracy/balanced accuracy over the
all-positive rule, illustrating a very different precision/coverage tradeoff.

### Interpretation and remaining limits

The general selective-precision pattern survives in pooled results, but it is
not consistent across seasons and coverage is prohibitive: ANC recommends
**less than 1%** of >=25-minute lineups, with roughly 1% recall. The earlier
12% coverage replication used contemporaneous development predictors and a
different roster-restricted evaluation cohort; it is not directly comparable
to this stricter prior-season training design. No result here establishes
player chemistry or incremental value from specific combinations.

Observed lineup use and >=25-minute filtering are retrospective selection;
rookies/insufficient prior players are excluded, covering only 56–64% of team
minutes. PMM signs are noisy and reflect opponents, schedule, coaching and
garbage time. Sorted marginal statistics discard player identities and joint
structure. COVID schedules differ. Prior-season statistics are chronologically
valid but their later source revisions are not publication-date vintages.
Team/season block intervals do not remove all dependence from shared players,
opponents and overlapping training histories or fitting uncertainty. There are
only six test seasons; no strong significance or causal acquisition claim is
warranted. Existing Python/R approximation limitations remain unchanged.

Run the notebook sequentially from a fresh kernel to retain `cohorts`,
`X_by_year`, `models_by_key`, `predictions_by_key`, `scores_by_key`,
`training_audit`, `fit_diagnostics`, `season_results`, `pooled_results`,
`all_score_matched_results` and `all_score_matched_pooled` in that kernel.
Executed notebook outputs are checkpointed after major sections. All protected
replication/source-file SHA256 hashes and chronological label-maturity checks
passed. No CSVs, fitted-model exports, trade simulations or continuous-target
models were created.

**Stopped after the earlier analysis historical validation.**
<!-- END_HISTORICAL_LINEUP_VALIDATION -->


<!-- LINEUP_SELECTION -->
## lineup selection, continued use and classification thresholds

Run the appended the earlier analysis cells in `historical_lineup_validation.ipynb`. All source data are reused without network requests. Python owns the full analysis. The original 28 the earlier analysis cells/outputs and previous replication/source files are preserved and checked. In a fresh kernel, raw cohorts and fixed definitions are reconstructed from their existing cells; absent expanding-history scores are deterministically replayed and their saved per-season N/TP/call counts verified. Recent-season the earlier analysis results remain references. No alternative-training ensemble is fitted.

Development/selection uses 2020-21 through 2024-25 only; 2025-26 applies frozen choices and is explicitly **previously exposed**, not a pristine holdout. The first two historical target cohorts remain training history. All lineup/player features, 500-tree forest settings and seeds remain fixed; only alternative forest CPU thread count increased from two to six for speed. No score features, new impact metric, complex predictor, source collection, model export or trade simulation was introduced.

### Findings

1. **Minutes selection is substantial, but not causal proof.** Across the six chronological seasons, positive prevalence rises from 42.01% (N=48,863) to 59.61% at 25 minutes (N=2,907) and 71.82% at 100 minutes (N=433). Exactly tied margins fall from 13.65% to 2.06%; positive share among non-tied outcomes changes from 48.65% to 60.87%. Noise, ties and selective continued use all matter.
2. **Early success weakly predicts later use.** Development Spearman correlations of early PMM with subsequent minutes are 0.0442 (five-minute landmark) and 0.0354 (ten). Adjusted positive-versus-negative differences in reaching 25 minutes are 1.74 percentage points (team-season 95% CI 0.52 to 2.96) and 1.98 points (-0.24 to 4.21). Whole-stint overshoot and at-risk denominators are recorded. These are descriptive associations, not evidence that coaching decisions caused the differences.
3. **Training eligibility and discrimination are separate from fixed-cutoff recall.** The best mean seasonal development AP uses a 25-minute training minimum; the gate-selected operational minimum is 25. The paired-AP gate did not pass; operational threshold experiments retained 25-minute training and no combined eligibility/threshold policy was selected. Low-minute training changes class prevalence and score calibration, so sample expansion need not raise recall at 0.70. All seven candidates use identical test lineups and fixed model settings.
4. **Evaluation eligibility materially changes the reported population.** Frozen predictions are evaluated over all cumulative minima and disjoint buckets, always against the corresponding prevalence. High-minute retrospective accuracy/precision cannot be treated as prospective performance on all hypothetical lineups.
5. **Decision thresholds trade precision for recall.** The tables distinguish fitted-score AP, development-selected frontiers, earlier-only prequential estimates and actual 2025-26 performance. Development targets are not future precision guarantees; infeasible and sparse rules remain visible.
6. **Complexity must beat additive quality at comparable coverage.** Paired AP comparisons and matched-call final rankings are reported below. Tiny precision differences, post-selection intervals and vote-score tie breaking do not establish chemistry or a reliably superior model.
7. **Promising policy:** The development-selected 70% reference is **Additive PMM**, threshold **0.6511**, with 329/470 correct development calls and 22.78% development recall. This is a development choice, not a claim of a proven winner. No final-season result changes this selection.

The 2025-26 season was previously exposed in the earlier analysis. Five development seasons, dependent lineups, class-prior shifts, retrospective observed-lineup selection, unobserved availability/opponents/coaching factors and source revisions limit generalization. Controls for remaining games use realized descriptive opportunity, not newly introduced forecasting inputs. No continuous-outcome lineup model or trade simulation was implemented.


### Experiment 1: retrospective population change

Retention is relative to eligible positive-duration lineups. Minute shares are reported both relative to eligible lineups and all validated source lineups. Net rating is 100*(aggregate points for / offensive possessions - aggregate points against / defensive possessions), never inferred from player plus-minus. Zero-possession net ratings remain undefined; their valid count is recorded. The notebook contains season and pooled means, medians, SD, IQR, p10/p90, team/player coverage, minute coverage and mutually exclusive bucket distributions. No trimming enters statistics; boxplots hide outlier markers only.

| minimum | N | retained | prevalence | PMM_mean | PMM_median | NetRtg_mean | NetRtg_median | minute_share_eligible |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 0 | 48,863 | 100.00% | 42.01% | -0.2432 | 0.0000 | -5.9590 | 0.0000 | 100.00% |
| 5 | 16,392 | 33.55% | 52.23% | 0.0628 | 0.0802 | 2.8985 | 3.2258 | 84.16% |
| 10 | 8,588 | 17.58% | 54.84% | 0.0787 | 0.0853 | 3.5744 | 3.7804 | 70.81% |
| 15 | 5,458 | 11.17% | 56.93% | 0.0854 | 0.0950 | 3.8842 | 4.2447 | 61.55% |
| 25 | 2,907 | 5.95% | 59.61% | 0.0954 | 0.0994 | 4.3194 | 4.3813 | 49.56% |
| 50 | 1,123 | 2.30% | 65.81% | 0.1055 | 0.1163 | 4.6208 | 4.8611 | 34.74% |
| 100 | 433 | 0.89% | 71.82% | 0.1183 | 0.1260 | 5.2990 | 5.7536 | 23.07% |

Tie decomposition helps distinguish binary-label arithmetic from selection:

| minimum | N | positive | negative | tied | positive_among_non_tied | NetRtg_SD |
| --- | --- | --- | --- | --- | --- | --- |
| 0 | 48,863 | 42.01% | 44.34% | 13.65% | 48.65% | 84.6676 |
| 5 | 16,392 | 52.23% | 43.00% | 4.77% | 54.85% | 38.0679 |
| 10 | 8,588 | 54.84% | 41.55% | 3.61% | 56.90% | 28.4637 |
| 15 | 5,458 | 56.93% | 40.12% | 2.95% | 58.66% | 23.4513 |
| 25 | 2,907 | 59.61% | 38.32% | 2.06% | 60.87% | 18.8161 |
| 50 | 1,123 | 65.81% | 32.86% | 1.34% | 66.70% | 13.6993 |
| 100 | 433 | 71.82% | 27.02% | 1.15% | 72.66% | 10.2284 |

### Experiment 2: strictly chronological whole-stint landmarks

Initial performance ends at the first complete stint that reaches 5 minutes, repeated at 10. Points are never allocated within a stint. Subsequent minutes use later stints only, including later stints in the same game. Lineups already reaching a continuation target at the landmark are reported separately and excluded from its at-risk denominator. Exactly tied initial performance is its own group. Every trajectory touching the invalid 2023-24 game is excluded from this analysis so missing initial history cannot masquerade as a true landmark. The remaining data retain exact game/date/period/stint chronology.

Development positive/negative continuation summaries (all four continuation targets, ties, overshoot and seasonal breakdowns are in the notebook):

| exposure | initial_group | N | median_landmark | mean_additional | median_additional | reach_10 | reach_25 | reach_50 | reach_100 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 5 | Positive | 6,987 | 5.8283 | 16.1569 | 4.6283 | 53.53% | 18.98% | 7.74% | 3.02% |
| 5 | Negative | 5,500 | 5.8167 | 14.9763 | 4.1500 | 51.21% | 17.69% | 6.42% | 2.56% |
| 10 | Positive | 3,837 | 10.9333 | 23.8715 | 7.7117 | undefined | 35.24% | 14.05% | 5.42% |
| 10 | Negative | 2,828 | 10.9283 | 22.3911 | 6.9000 | undefined | 33.59% | 12.52% | 5.13% |

Descriptive controls include season/team indicators, first-appearance game, remaining regular-season games, remaining regulation time, landmark exposure and strictly earlier up-to-20-game team net rating. Missing opening-game history has an indicator. OLS log(1+additional minutes) and continuation linear-probability fits cluster by team-season, using development seasons only. These controls do not observe injuries, transactions, availability, opponent quality or preferences and do not identify a causal coaching effect.

| exposure | outcome | term | N | coefficient | low | high |
| --- | --- | --- | --- | --- | --- | --- |
| 5 | log(1+additional minutes) | early_PMM | 13,350 | 0.0670 | 0.0472 | 0.0868 |
| 5 | reach 25 minutes (LPM) | early_positive | 12,487 | 0.0174 | 0.0052 | 0.0296 |
| 10 | log(1+additional minutes) | early_PMM | 7,039 | 0.0877 | 0.0439 | 0.1314 |
| 10 | reach 25 minutes (LPM) | early_positive | 6,665 | 0.0198 | -0.0024 | 0.0421 |

### Experiment 3: fixed thresholds, changed training population

Forest retains probability >0.70; additive retains >0.50. Train all positive-duration, >=5/10/15/25/50/100-minute lineups, with prior-year predictors in every training cohort. Every candidate is evaluated on the **same 2,439 development and 468 final >=25-minute lineups**. AP/ROC-AUC use scores. Exact training N is retained for every year; the pooled range is not the sum of repeated historical data. Alternative forests are discarded after prediction to save memory; scores/diagnostics remain in RAM.

Development forest comparison:

| training_minimum | training_N_range | TP | FP | calls | precision | recall | F1 | balanced_accuracy | AP | ROC_AUC | coverage | precision_lift |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 0 | 12588-43786 | 0 | 0 | 0 | undefined | 0.00% | 0.0000 | 50.00% | 0.6406 | 0.5584 | 0.00% | undefined |
| 5 | 4518-15222 | 0 | 0 | 0 | undefined | 0.00% | 0.0000 | 50.00% | 0.6326 | 0.5579 | 0.00% | undefined |
| 10 | 2500-8185 | 2 | 1 | 3 | 66.67% | 0.14% | 0.0028 | 50.02% | 0.6490 | 0.5730 | 0.12% | 7.46% |
| 15 | 1643-5297 | 3 | 2 | 5 | 60.00% | 0.21% | 0.0041 | 50.00% | 0.6519 | 0.5757 | 0.21% | 0.80% |
| 25 | 920-2872 | 21 | 7 | 28 | 75.00% | 1.45% | 0.0285 | 50.38% | 0.6578 | 0.5737 | 1.15% | 15.80% |
| 50 | 380-1144 | 197 | 94 | 291 | 67.70% | 13.64% | 0.2271 | 52.10% | 0.6445 | 0.5724 | 11.93% | 8.49% |
| 100 | 158-448 | 516 | 271 | 787 | 65.57% | 35.73% | 0.4626 | 54.25% | 0.6414 | 0.5721 | 32.27% | 6.36% |

Training eligibility selection uses mean seasonal AP, with ties preferring 25 minutes then a larger minimum. The combination gate requires a positive paired season-block lower bound for pooled AP improvement. During development after the first two fixed-threshold comparisons, the gate was clarified to assess AP without also requiring higher fixed-0.70 recall: class-prior shifts can suppress calls despite better ranking. This is a disclosed development choice, not full preregistration; no 2025-26 scores informed it. Post-selection intervals are exploratory and not multiplicity-adjusted confirmation.

| best_mean_season_AP_minimum | candidate_mean_AP | baseline_mean_AP | candidate_fixed_recall | baseline_fixed_recall | paired_AP_low | paired_AP_high | combined_justified | operational_training_minimum |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 25 | 0.6593 | 0.6593 | 0.0145 | 0.0145 | 0.0000 | 0.0000 | False | 25 |

All seven final training variants and pooled six-season results are retained in the notebook; final results do not reselect a training population.

### Experiment 4: frozen predictions, changed evaluation eligibility

The original 25-minute-training predictions are reused without refitting at each evaluation minimum and each disjoint bucket. No classifier is adapted to a bucket. The notebook reports every model/season plus pooled tables and own-population prevalence. This isolates retrospective evaluation selection from training and threshold changes. >=25-minute eligibility is unavailable before a hypothetical lineup plays.

| evaluation_minimum | model | N | prevalence | TP | calls | precision | recall | AP | coverage |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 0 | Random forest | 48,863 | 42.01% | 137 | 261 | 52.49% | 0.67% | 0.4526 | 0.53% |
| 0 | Additive PMM | 48,863 | 42.01% | 18,610 | 43,838 | 42.45% | 90.66% | 0.4444 | 89.72% |
| 0 | ANC | 48,863 | 42.01% | 74 | 142 | 52.11% | 0.36% | 0.4360 | 0.29% |
| 5 | Random forest | 16,392 | 52.23% | 76 | 123 | 61.79% | 0.89% | 0.5585 | 0.75% |
| 5 | Additive PMM | 16,392 | 52.23% | 7,892 | 14,948 | 52.80% | 92.17% | 0.5588 | 91.19% |
| 5 | ANC | 16,392 | 52.23% | 39 | 64 | 60.94% | 0.46% | 0.5410 | 0.39% |
| 10 | Random forest | 8,588 | 54.84% | 54 | 77 | 70.13% | 1.15% | 0.5954 | 0.90% |
| 10 | Additive PMM | 8,588 | 54.84% | 4,396 | 7,912 | 55.56% | 93.33% | 0.5957 | 92.13% |
| 10 | ANC | 8,588 | 54.84% | 32 | 45 | 71.11% | 0.68% | 0.5750 | 0.52% |
| 15 | Random forest | 5,458 | 56.93% | 41 | 55 | 74.55% | 1.32% | 0.6269 | 1.01% |
| 15 | Additive PMM | 5,458 | 56.93% | 2,929 | 5,051 | 57.99% | 94.27% | 0.6288 | 92.54% |
| 15 | ANC | 5,458 | 56.93% | 21 | 29 | 72.41% | 0.68% | 0.6031 | 0.53% |
| 25 | Random forest | 2,907 | 59.61% | 32 | 41 | 78.05% | 1.85% | 0.6609 | 1.41% |
| 25 | Additive PMM | 2,907 | 59.61% | 1,656 | 2,714 | 61.02% | 95.56% | 0.6704 | 93.36% |
| 25 | ANC | 2,907 | 59.61% | 18 | 24 | 75.00% | 1.04% | 0.6354 | 0.83% |
| 50 | Random forest | 1,123 | 65.81% | 20 | 22 | 90.91% | 2.71% | 0.7420 | 1.96% |
| 50 | Additive PMM | 1,123 | 65.81% | 715 | 1,069 | 66.88% | 96.75% | 0.7723 | 95.19% |
| 50 | ANC | 1,123 | 65.81% | 13 | 15 | 86.67% | 1.76% | 0.7099 | 1.34% |
| 100 | Random forest | 433 | 71.82% | 10 | 11 | 90.91% | 3.22% | 0.8159 | 2.54% |
| 100 | Additive PMM | 433 | 71.82% | 303 | 418 | 72.49% | 97.43% | 0.8196 | 96.54% |
| 100 | ANC | 433 | 71.82% | 7 | 8 | 87.50% | 2.25% | 0.7610 | 1.85% |

### Experiment 5: earlier-selected thresholds and final evaluation

Forest grid: 0.30 to 0.90 by 0.025, using >. ANC variants require >=1 through >=7 fixed classifier votes; the individual settings are unchanged. Additive uses distinct earlier-validation score boundaries. For each requested target, maximize empirical development recall subject to precision >=65/70/75/80%, breaking ties by higher precision then stricter threshold. No-call/undefined rules remain visible when infeasible. Call counts below 50 are explicitly flagged as sparse, not excluded or credited as certain success. The maximum is over these declared candidate sets, not an unrestricted guarantee.

Development-selected frontier (selection estimates, not unbiased test performance):

| method | precision_target | threshold | feasible | TP | calls | precision | recall | coverage | sparse |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Random forest | 65.00% | 0.5750 | True | 601 | 917 | 65.54% | 41.62% | 37.60% | False |
| Random forest | 70.00% | 0.6250 | True | 223 | 308 | 72.40% | 15.44% | 12.63% | False |
| Random forest | 75.00% | 0.6500 | True | 120 | 158 | 75.95% | 8.31% | 6.48% | False |
| Random forest | 80.00% | 0.7500 | True | 1 | 1 | 100.00% | 0.07% | 0.04% | True |
| ANC votes | 65.00% | 6.0000 | True | 208 | 315 | 66.03% | 14.40% | 12.92% | False |
| ANC votes | 70.00% | 7.0000 | True | 14 | 20 | 70.00% | 0.97% | 0.82% | True |
| ANC votes | 75.00% | inf | False | 0 | 0 | undefined | 0.00% | 0.00% | True |
| ANC votes | 80.00% | inf | False | 0 | 0 | undefined | 0.00% | 0.00% | True |
| Additive PMM | 65.00% | 0.6037 | True | 821 | 1,263 | 65.00% | 56.86% | 51.78% | False |
| Additive PMM | 70.00% | 0.6511 | True | 329 | 470 | 70.00% | 22.78% | 19.27% | False |
| Additive PMM | 75.00% | 0.6900 | True | 99 | 132 | 75.00% | 6.86% | 5.41% | False |
| Additive PMM | 80.00% | 0.7570 | True | 8 | 10 | 80.00% | 0.55% | 0.41% | True |

Earlier-only prequential development checks, using 2021 to choose 2022 policies and expanding earlier validation thereafter; the reference target is 70%:

| method | N | TP | FP | calls | precision | recall | AP | coverage |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Random forest | 2,015 | 202 | 104 | 306 | 66.01% | 17.00% | 0.6469 | 15.19% |
| ANC votes | 2,015 | 5 | 4 | 9 | 55.56% | 0.42% | 0.6221 | 0.45% |
| Additive PMM | 2,015 | 179 | 72 | 251 | 71.31% | 15.07% | 0.6589 | 12.46% |

All frozen development-selected policies applied to 2025-26 (own prevalence 61.75%). The final achieved precision can miss its development target:

| method | precision_target | threshold | TP | FP | calls | precision | precision_low | precision_high | recall | AP | coverage |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Random forest | 65.00% | 0.5750 | 168 | 78 | 246 | 68.29% | 61.98% | 74.89% | 58.13% | 0.6736 | 52.56% |
| Random forest | 70.00% | 0.6250 | 94 | 42 | 136 | 69.12% | 62.50% | 77.08% | 32.53% | 0.6736 | 29.06% |
| Random forest | 75.00% | 0.6500 | 46 | 27 | 73 | 63.01% | 56.25% | 70.91% | 15.92% | 0.6736 | 15.60% |
| Random forest | 80.00% | 0.7500 | 0 | 0 | 0 | undefined | undefined | undefined | 0.00% | 0.6736 | 0.00% |
| ANC votes | 65.00% | 6.0000 | 66 | 23 | 89 | 74.16% | 66.67% | 84.62% | 22.84% | 0.6773 | 19.02% |
| ANC votes | 70.00% | 7.0000 | 4 | 0 | 4 | 100.00% | 100.00% | 100.00% | 1.38% | 0.6773 | 0.85% |
| ANC votes | 75.00% | inf | 0 | 0 | 0 | undefined | undefined | undefined | 0.00% | 0.6773 | 0.00% |
| ANC votes | 80.00% | inf | 0 | 0 | 0 | undefined | undefined | undefined | 0.00% | 0.6773 | 0.00% |
| Additive PMM | 65.00% | 0.6037 | 153 | 67 | 220 | 69.55% | 63.08% | 76.25% | 52.94% | 0.7087 | 47.01% |
| Additive PMM | 70.00% | 0.6511 | 98 | 32 | 130 | 75.38% | 68.87% | 83.17% | 33.91% | 0.7087 | 27.78% |
| Additive PMM | 75.00% | 0.6900 | 45 | 13 | 58 | 77.59% | 68.61% | 100.00% | 15.57% | 0.7087 | 12.39% |
| Additive PMM | 80.00% | 0.7570 | 16 | 8 | 24 | 66.67% | 66.67% | 66.67% | 5.54% | 0.7087 | 5.13% |

The notebook also reports RF/ANC/additive rankings at the final RF policy's call counts. These matched ranks are descriptive, never test-selected operational thresholds. Discrete vote ties use stable canonical order and their counts are reported; large cutoff ties limit interpretation.

Paired score-discrimination differences versus the additive baseline (whole-season development blocks; whole-team final blocks):

| scope | model | cluster | AP | additive_AP | AP_difference | low | high |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Development | RF 25 | season | 0.6578 | 0.6619 | -0.0040 | -0.0284 | 0.0175 |
| Development | ANC votes | season | 0.6268 | 0.6619 | -0.0351 | -0.0552 | -0.0173 |
| Final 2026 | RF 25 | team_id | 0.6736 | 0.7087 | -0.0351 | -0.0787 | -0.0002 |
| Final 2026 | ANC votes | team_id | 0.6773 | 0.7087 | -0.0314 | -0.0727 | -0.0078 |

Conditional bootstrap intervals do not account for every shared-player/opponent dependency, fitting uncertainty or development selection. Five development seasons and one previously exposed final season are insufficient for strong generalization claims. The potential survivorship mechanism is plausible but neither the minutes association nor the controlled early-use association proves it. Prospective predictions, retrospective eligibility and causal consequences remain distinct.

All intermediates and results are notebook objects (`d_population`, `d_landmarks`, `d_controls`, `d_frozen`, `d_variants`, `d_training_season`, `d_training_pool`, `d_retro_season`, `d_retro_all`, `d_grids`, `d_policies`, `d_prequential_pool`, `d_final_policies`, `d_final_matched`, `d_incremental_AP`). Outputs were checkpointed after each experiment and model batch. No new dataset or model files were exported.

**Stopped after the earlier analysis. No continuous net-rating model or trade simulation was begun.**
<!-- END_LINEUP_SELECTION -->


<!-- IMPROVED_IDENTIFIER -->
## advanced quality and lineup composition

The entry point is improved_lineup_identifier.ipynb. It executes only validated data-preparation cells and selected definitions from the historical notebook; it does not run source downloads, old model-fitting, ANC ensembles or old document-writing cells. Previous notebooks, replication scripts and cached sources pass SHA256 integrity checks.

All analysis is Python. pyreadr reads existing RDS files directly, so no new extraction bridge, R script, CSV or fitted-model export is needed. XGBoost 2.1.4 was installed as a software dependency; no external NBA data was collected. Notebook outputs are checkpointed after the audit, each target-year fit and each evaluation experiment.

### Findings

All 13 advanced metrics are available for the originally eligible 2018-2025 prior player-seasons. Coverage loss is zero: eight target cohorts retain all 61,451 observed lineups; six chronological test years contain 48,863 observed lineups, including 2,439 development and 468 final >=25-minute lineups. The annual BRef BPM join matches 3,491 existing prior-season lookup records exactly. No missing metric is imputed and hoopR BPM is not substituted for BRef BPM.

1. **RAPM/BPM help development ranking, not consistently the final year.** Development pooled AP is 0.6619 for PMM, 0.6763 for RAPM, 0.6802 for BPM and 0.6801 for the three-mean mix. The mix has the best mean seasonal AP (0.6877), so it is the prespecified strongest additive comparator. Final AP is 0.7087 for PMM versus 0.6910, 0.6939 and 0.6862, respectively. No reliable across-season replacement for PMM is established.
2. **Advanced order statistics give modest, uneven gains.** F1 improves development RF/XGBoost AP slightly, but hurts the tested L2 logistic model. Gains do not consistently exceed additive player quality.
3. **Composition is not a demonstrated increment.** Every F3-minus-F1 paired AP interval includes zero in development and final evaluation. Development seasonal wins are only 2/5 for L2 logistic, 2/5 for RF and 3/5 for XGBoost. The basketball-motivated features preserve within-player skill relationships, but these data do not establish incremental composition signal or chemistry.
4. **Modern classifiers do not consistently dominate.** Development selects XGBoost/F1 among feature models (mean seasonal AP 0.6654), below additive mix at 0.6877. XGBoost modestly improves on original RF in some comparisons; tested L2 settings are unstable across seasons. This is a fixed-configuration experiment, not an exhaustive claim about these model families.
5. **Higher recall does not guarantee the requested precision.** At the development-selected 70% target, final PMM gets 98/130 correct (75.38% precision, 33.91% recall); the selected additive mix gets 106/154 (68.83%, 36.68%); selected XGBoost/F1 gets 83/121 (68.60%, 28.72%). Both new selections miss 70%. RF/F1 gets 99/140 (70.71%, 34.26%): one extra correct call and nine extra false positives relative to PMM. At the same 140 calls the additive mix also gets 99 correct.
6. **Results depend on season and retrospective eligibility.** Earlier-only thresholds are less favorable than development selection estimates. For all final observed lineups, selected-policy precision is about 46-47%, versus 41.64% prevalence. >=25-minute precision cannot be promised for hypothetical lineups before their realized usage is known.

No final result reselects a method, feature set or threshold. The final year was already examined in the earlier analysis/D and is not a pristine holdout. Multiple comparisons, five development seasons, shared players/opponents, prior source/model vintage uncertainty, shooting/defensive-impact noise and unobserved coaching/availability limit generalization. Paired intervals are conditional on fitted predictions, not causal tests. No validated composition gain or dependable improvement over the established PMM benchmark emerges. No continuous-outcome model or trade simulation was begun.


### Advanced metrics and coverage

Raw annual profile, impact and BRef caches exist for 2010-2026. Actual field completeness is audited for 2018-2025, the prior seasons required for the existing 2019-2026 lineup cohorts; presence alone does not certify earlier metric completeness. Earlier lineup coverage remains constrained by the original hustle features. All 13 requested fields have zero missingness among originally eligible prior players; each requires >=50 prior minutes.

| Metrics | Source, definition and compatibility |
| --- | --- |
| Raw total/offensive/defensive RAPM | Existing hoopR impact files, native NBA IDs; per-100-possession contribution, positive defense means points saved; total equals offensive plus defensive components. |
| BPM/OBPM/DBPM | BRef annual TOT/2TM...9TM or unique single-team row, joined through the existing validated NBA-ID/name crosswalk. Ambiguous mappings are excluded, never guessed. These are distinct from hoopR's BPM columns. |
| Usage, TS, assist, offensive/defensive rebound percentages | NBA profile advanced fields, retained as fractions. |
| Three-point attempt rate | Prior 3PA/FGA, not share of team attempts; undefined zero-attempt rates remain missing. |
| Age | Prior-season NBA profile age, never current/target-season age. |

Adjusted RAPM, SPM and DARKO-style fields are deliberately not used. Raw sources are strictly prior regular seasons, completed before target start; later source revisions and historical publication/model-training vintages are not certified. See the [hoopR source definitions](https://hoopr.sportsdataverse.org/articles/nba-player-impact-model.html), [NBA glossary](https://www.nba.com/stats/help/glossary), and [BRef BPM methodology](https://www.basketball-reference.com/about/bpm2.html). The latter returned 403 during this audit; cached metrics and validated mappings were used without recollection.

| target | prior | common_observed | observed_loss | common_25 | common_minutes_fraction |
| --- | --- | --- | --- | --- | --- |
| 2,019 | 2,018 | 6,406 | 0 | 485 | 100.00% |
| 2,020 | 2,019 | 6,182 | 0 | 435 | 100.00% |
| 2,021 | 2,020 | 6,914 | 0 | 424 | 100.00% |
| 2,022 | 2,021 | 8,087 | 0 | 502 | 100.00% |
| 2,023 | 2,022 | 8,083 | 0 | 480 | 100.00% |
| 2,024 | 2,023 | 8,114 | 0 | 546 | 100.00% |
| 2,025 | 2,024 | 7,926 | 0 | 487 | 100.00% |
| 2,026 | 2,025 | 9,739 | 0 | 468 | 100.00% |

### Features and controlled comparisons

F0 is the original 140 sorted features. F1 adds five ranks of 13 advanced fields (205 total). F2 adds 13 composition summaries (153 total). F3 combines them (218 total). Every direct comparison uses identical complete training/test observations. Full-original PMM and RF reference fits reproduce the saved per-season N, TP and recommendation counts, providing an independent reuse check. There is no coverage-induced population difference.

The composition features are:

* Usage HHI and SD: concentration/dispersion of prior possession demand.
* Assist HHI: concentration of prior creation.
* Shooter, high-usage scorer, playmaker and two-way shooter counts: joint shooting volume/accuracy and same-player shooting/defense.
* Usage/TS covariance and offensive/defensive RAPM covariance: which players combine those skills.
* Offensive and defensive RAPM SD, defensive RAPM minimum: contribution dispersion and defensive floor.
* Assist/three-point-volume covariance: whether creators also provide spacing volume.

Every cutoff uses unique player-seasons represented in historical >=25-minute common training lineups only: shooting volume >=60th percentile, accuracy >=median among volume-qualified players, high usage/playmaking >=75th percentile and defense >=median. No target-cohort distribution or outcome selects cutoffs. Zero-assist histories have concentration zero by declared definition, not missing-metric imputation. Prior usage shares are descriptive proxies, not future role-allocation forecasts.

Whole-player permutation leaves features invariant. Independently reassigning TS preserves sorted marginals but changes usage/efficiency covariance, validating the intended within-player information. F3-F1 is the composition increment conditional on advanced marginals. Some summaries also encode nonlinear talent; even a predictive gain would not establish chemistry.

### Fixed models and chronology

Training expands through completed historical >=25-minute target cohorts. Development evaluation is 2021-2025; 2026 is evaluated only after new choices are frozen and is explicitly previously exposed. Scaling is training-only sample SD, retaining constant columns with scale one. Every individual predictor is from target season minus one.

| Classifier | Settings |
| --- | --- |
| Regularized logistic | L2, C=1, lbfgs, max_iter=3000, tol=1e-6, fixed seed. |
| Original RF reference | 500 trees, 11 candidate features per split in all feature sets, min leaf 1, bootstrap, fixed seed, four CPU threads. |
| XGBoost | 250 depth-2 trees, learning rate .03, child weight 10, row/column subsampling .8, L2=10, L1=.1, histogram method, binary logistic/logloss, fixed seed, four CPU threads. |

There is no hyperparameter search, random split, test-label early stopping or ANC refit. All 108 fixed fits converge. CPU scheduling does not change statistical specifications. These configurations do not exhaust the regularization/tree options. [XGBoost parameter reference](https://xgboost.readthedocs.io/en/release_2.1.0/parameter.html).

Additive PMM/RAPM/BPM use a one-variable unregularized training-only logistic calibration of the five-player mean. Additive mix uses all three means in L2 C=1 logistic without interactions. Strongest additive/ranking methods are selected by mean seasonal development AP; pooled AP is separately reported and can order methods differently.

Operating policies maximize recall at empirical development precision >=65/70/75/80%, with ties preferring precision then a stricter cutoff. Every method uses all distinct score boundaries, keeping tied scores together; strict score > threshold is implemented via one-float-below boundaries. This full-boundary search differs from the earlier analysis's coarse RF grid, so changes versus that analysis can reflect threshold search rather than model improvement. Sparse calls <50 and infeasible no-call policies are explicit. Development estimates are selection results, not unbiased subsequent precision; earlier-only prequential tables/plots select each year's thresholds using earlier validation years.

### Compact common-population comparison

Development N=2,439; final N=468. Final prevalence=61.75%. Final precision/recall/calls below use each method's earlier-selected 70%-target cutoff. AP is independent of the cutoff.

| method | development_AP | mean_season_AP | final_AP | precision | recall | TP | FP | coverage |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| L2 logistic / F0 | 0.6384 | 0.6403 | 0.7117 | 83.33% | 3.46% | 10 | 2 | 2.56% |
| L2 logistic / F1 | 0.6263 | 0.6325 | 0.6738 | undefined | 0.00% | 0 | 0 | 0.00% |
| L2 logistic / F2 | 0.6377 | 0.6396 | 0.6986 | undefined | 0.00% | 0 | 0 | 0.00% |
| L2 logistic / F3 | 0.6274 | 0.6324 | 0.6698 | undefined | 0.00% | 0 | 0 | 0.00% |
| Random forest / F0 | 0.6578 | 0.6593 | 0.6736 | 68.99% | 37.72% | 109 | 49 | 33.76% |
| Random forest / F1 | 0.6610 | 0.6649 | 0.6754 | 70.71% | 34.26% | 99 | 41 | 29.91% |
| Random forest / F2 | 0.6591 | 0.6607 | 0.6846 | 69.93% | 37.02% | 107 | 46 | 32.69% |
| Random forest / F3 | 0.6625 | 0.6631 | 0.6766 | 68.04% | 22.84% | 66 | 31 | 20.73% |
| XGBoost / F0 | 0.6601 | 0.6639 | 0.6990 | 71.30% | 28.37% | 82 | 33 | 24.57% |
| XGBoost / F1 | 0.6660 | 0.6654 | 0.6907 | 68.60% | 28.72% | 83 | 38 | 25.85% |
| XGBoost / F2 | 0.6616 | 0.6654 | 0.6980 | 78.48% | 21.45% | 62 | 17 | 16.88% |
| XGBoost / F3 | 0.6648 | 0.6651 | 0.6903 | 70.09% | 25.95% | 75 | 32 | 22.86% |
| Additive PMM | 0.6619 | 0.6652 | 0.7087 | 75.38% | 33.91% | 98 | 32 | 27.78% |
| Additive RAPM | 0.6763 | 0.6837 | 0.6910 | 70.34% | 35.29% | 102 | 43 | 30.98% |
| Additive BPM | 0.6802 | 0.6844 | 0.6939 | 73.58% | 26.99% | 78 | 28 | 22.65% |
| Additive mix | 0.6801 | 0.6877 | 0.6862 | 68.83% | 36.68% | 106 | 48 | 32.91% |

The mix is selected by mean seasonal AP (0.6877), not pooled AP alone; BRef BPM has a marginally higher pooled AP. XGBoost/F1 is the preselected feature model. Neither is replaced retrospectively using the final ranking. PMM remains an established benchmark, not a newly selected final-year winner.

Paired AP increments versus PMM (development season blocks, final team blocks; conditional/exploratory 95% intervals):

| scope | method | AP | PMM_AP | difference | low | high |
| --- | --- | --- | --- | --- | --- | --- |
| Development | Additive RAPM | 0.6763 | 0.6619 | 0.0144 | -0.0052 | 0.0426 |
| Development | Additive BPM | 0.6802 | 0.6619 | 0.0183 | -0.0008 | 0.0359 |
| Development | Additive mix | 0.6801 | 0.6619 | 0.0182 | -0.0056 | 0.0426 |
| Final 2026 | Additive RAPM | 0.6910 | 0.7087 | -0.0177 | -0.0559 | -0.0009 |
| Final 2026 | Additive BPM | 0.6939 | 0.7087 | -0.0148 | -0.0649 | 0.0177 |
| Final 2026 | Additive mix | 0.6862 | 0.7087 | -0.0225 | -0.0805 | 0.0124 |

### Composition and algorithm ablations

Composition increment conditional on advanced marginals, F3-F1:

| scope | first | AP_difference | low | high | season_wins | seasons |
| --- | --- | --- | --- | --- | --- | --- |
| Development | L2 logistic / F3 | 0.0012 | -0.0021 | 0.0037 | 2 | 5 |
| Development | Random forest / F3 | 0.0015 | -0.0092 | 0.0095 | 2 | 5 |
| Development | XGBoost / F3 | -0.0012 | -0.0076 | 0.0055 | 3 | 5 |
| Final 2026 | L2 logistic / F3 | -0.0040 | -0.0138 | 0.0069 | 0 | 1 |
| Final 2026 | Random forest / F3 | 0.0013 | -0.0203 | 0.0199 | 1 | 1 |
| Final 2026 | XGBoost / F3 | -0.0004 | -0.0080 | 0.0123 | 0 | 1 |

Every interval includes zero. The notebook also prints F1-F0, F2-F0 and F3-F2 comparisons, all incremental comparisons against the development-selected additive mix, and same-feature L2/XGBoost versus RF comparisons. These are paired on identical observations, not independent-lineup tests; multiple comparisons are exploratory rather than multiplicity-adjusted confirmation.

At matched final coverage, RF/F1 gets 99/140 correct, exactly the same as the additive mix ranking. XGBoost/F1 gets 83/121 versus 86/121 for the mix. Paired precision-difference intervals include zero. Matching uses each method's frozen-policy count within season without target labels; canonical order breaks ties and tie counts are recorded. It is descriptive ranking, not a new deployable test-selected cutoff.

### Precision targets, subsequent performance and stability

Earlier-only prequential development, at the 70% target:

| method | TP | FP | calls | precision | recall | AP | coverage |
| --- | --- | --- | --- | --- | --- | --- | --- |
| L2 logistic / F0 | 32 | 16 | 48 | 66.67% | 2.69% | 0.6362 | 2.38% |
| L2 logistic / F1 | 3 | 0 | 3 | 100.00% | 0.25% | 0.6272 | 0.15% |
| L2 logistic / F2 | 66 | 35 | 101 | 65.35% | 5.56% | 0.6362 | 5.01% |
| L2 logistic / F3 | 5 | 1 | 6 | 83.33% | 0.42% | 0.6268 | 0.30% |
| Random forest / F0 | 250 | 133 | 383 | 65.27% | 21.04% | 0.6469 | 19.01% |
| Random forest / F1 | 329 | 166 | 495 | 66.46% | 27.69% | 0.6496 | 24.57% |
| Random forest / F2 | 269 | 136 | 405 | 66.42% | 22.64% | 0.6520 | 20.10% |
| Random forest / F3 | 359 | 178 | 537 | 66.85% | 30.22% | 0.6510 | 26.65% |
| XGBoost / F0 | 268 | 143 | 411 | 65.21% | 22.56% | 0.6462 | 20.40% |
| XGBoost / F1 | 281 | 136 | 417 | 67.39% | 23.65% | 0.6504 | 20.69% |
| XGBoost / F2 | 246 | 113 | 359 | 68.52% | 20.71% | 0.6517 | 17.82% |
| XGBoost / F3 | 208 | 110 | 318 | 65.41% | 17.51% | 0.6488 | 15.78% |
| Additive PMM | 179 | 72 | 251 | 71.31% | 15.07% | 0.6589 | 12.46% |
| Additive RAPM | 439 | 215 | 654 | 67.13% | 36.95% | 0.6729 | 32.46% |
| Additive BPM | 426 | 203 | 629 | 67.73% | 35.86% | 0.6757 | 31.22% |
| Additive mix | 544 | 250 | 794 | 68.51% | 45.79% | 0.6744 | 39.40% |

Final frontiers for selected candidates and the original PMM reference. Targets refer to earlier development estimates, not guaranteed final precision:

| method | precision_target | cutoff | TP | FP | calls | precision | recall | F1 | balanced_accuracy | coverage |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Random forest / F1 | 65.00% | 0.5580 | 185 | 87 | 272 | 68.01% | 64.01% | 0.6595 | 57.71% | 58.12% |
| Random forest / F1 | 70.00% | 0.6280 | 99 | 41 | 140 | 70.71% | 34.26% | 0.4615 | 55.68% | 29.91% |
| Random forest / F1 | 75.00% | 0.6640 | 58 | 25 | 83 | 69.88% | 20.07% | 0.3118 | 53.05% | 17.74% |
| Random forest / F1 | 80.00% | 0.8180 | 0 | 0 | 0 | undefined | 0.00% | 0.0000 | 50.00% | 0.00% |
| XGBoost / F1 | 65.00% | 0.5616 | 204 | 96 | 300 | 68.00% | 70.59% | 0.6927 | 58.48% | 64.10% |
| XGBoost / F1 | 70.00% | 0.7048 | 83 | 38 | 121 | 68.60% | 28.72% | 0.4049 | 53.75% | 25.85% |
| XGBoost / F1 | 75.00% | 0.7671 | 24 | 10 | 34 | 70.59% | 8.30% | 0.1486 | 51.36% | 7.26% |
| XGBoost / F1 | 80.00% | 0.8161 | 0 | 0 | 0 | undefined | 0.00% | 0.0000 | 50.00% | 0.00% |
| Additive PMM | 65.00% | 0.6037 | 153 | 67 | 220 | 69.55% | 52.94% | 0.6012 | 57.76% | 47.01% |
| Additive PMM | 70.00% | 0.6511 | 98 | 32 | 130 | 75.38% | 33.91% | 0.4678 | 58.02% | 27.78% |
| Additive PMM | 75.00% | 0.6900 | 45 | 13 | 58 | 77.59% | 15.57% | 0.2594 | 54.15% | 12.39% |
| Additive PMM | 80.00% | 0.7570 | 16 | 8 | 24 | 66.67% | 5.54% | 0.1022 | 50.53% | 5.13% |
| Additive RAPM | 65.00% | 0.5837 | 177 | 87 | 264 | 67.05% | 61.25% | 0.6401 | 56.32% | 56.41% |
| Additive RAPM | 70.00% | 0.6378 | 102 | 43 | 145 | 70.34% | 35.29% | 0.4700 | 55.64% | 30.98% |
| Additive RAPM | 75.00% | 0.6621 | 77 | 30 | 107 | 71.96% | 26.64% | 0.3889 | 54.94% | 22.86% |
| Additive RAPM | 80.00% | 0.7892 | 2 | 0 | 2 | 100.00% | 0.69% | 0.0137 | 50.35% | 0.43% |
| Additive BPM | 65.00% | 0.5893 | 165 | 75 | 240 | 68.75% | 57.09% | 0.6238 | 57.60% | 51.28% |
| Additive BPM | 70.00% | 0.6630 | 78 | 28 | 106 | 73.58% | 26.99% | 0.3949 | 55.67% | 22.65% |
| Additive BPM | 75.00% | 0.7098 | 32 | 13 | 45 | 71.11% | 11.07% | 0.1916 | 51.91% | 9.62% |
| Additive BPM | 80.00% | 0.7575 | 13 | 7 | 20 | 65.00% | 4.50% | 0.0841 | 50.29% | 4.27% |
| Additive mix | 65.00% | 0.5677 | 175 | 87 | 262 | 66.79% | 60.55% | 0.6352 | 55.98% | 55.98% |
| Additive mix | 70.00% | 0.6342 | 106 | 48 | 154 | 68.83% | 36.68% | 0.4786 | 54.93% | 32.91% |
| Additive mix | 75.00% | 0.7394 | 22 | 11 | 33 | 66.67% | 7.61% | 0.1366 | 50.73% | 7.05% |
| Additive mix | 80.00% | 0.8038 | 1 | 0 | 1 | 100.00% | 0.35% | 0.0069 | 50.17% | 0.21% |

The complete notebook tables retain all methods, per-season and pooled results, all requested metrics including ROC-AUC and precision lift, and conditional team precision intervals. Unfavorable outcomes remain visible: mix/XGBoost-F1 miss 70%, several L2 policies make no final calls, and sparse high-precision development rules can fail later.

### Evaluation-population sensitivities and limits

Reuse the same fitted scores and the same >=25-minute-development-selected 70% cutoffs for all positive-duration, >=5/10/15/25/50/100-minute populations. No cutoff is adapted to a sensitivity population. Full notebook tables include their own prevalence and metrics. Selected final examples:

| evaluation_minimum | method | N | prevalence | precision | recall | AP | coverage |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 0 | XGBoost / F1 | 9,739 | 41.64% | 46.04% | 19.09% | 0.4489 | 17.26% |
| 0 | Additive PMM | 9,739 | 41.64% | 46.44% | 21.90% | 0.4484 | 19.63% |
| 0 | Additive mix | 9,739 | 41.64% | 46.99% | 19.46% | 0.4589 | 17.24% |
| 5 | XGBoost / F1 | 3,032 | 52.21% | 58.61% | 21.92% | 0.5722 | 19.53% |
| 5 | Additive PMM | 3,032 | 52.21% | 58.81% | 24.89% | 0.5660 | 22.10% |
| 5 | Additive mix | 3,032 | 52.21% | 58.65% | 23.12% | 0.5743 | 20.58% |
| 25 | XGBoost / F1 | 468 | 61.75% | 68.60% | 28.72% | 0.6907 | 25.85% |
| 25 | Additive PMM | 468 | 61.75% | 75.38% | 33.91% | 0.7087 | 27.78% |
| 25 | Additive mix | 468 | 61.75% | 68.83% | 36.68% | 0.6862 | 32.91% |
| 100 | XGBoost / F1 | 59 | 76.27% | 81.25% | 28.89% | 0.8439 | 27.12% |
| 100 | Additive PMM | 59 | 76.27% | 85.00% | 37.78% | 0.8382 | 33.90% |
| 100 | Additive mix | 59 | 76.27% | 77.78% | 46.67% | 0.8355 | 45.76% |

Observed lineup use and >=25-minute restrictions are retrospective; they cannot select hypothetical lineups before realized play. Prior-player eligibility excludes rookies and insufficient participation under existing rules. Team/schedule persistence, shooting/defensive-impact noise, injuries, coaching and availability remain potential explanations. Only five development seasons and one previously exposed final year are available. Block intervals do not remove all shared-player/opponent effects, fitting uncertainty, source revisions or selection uncertainty.

No reliable lineup-composition increment or dependable improvement over the existing PMM benchmark is established. Keep simple quality benchmarks as explicit controls. The new notebook retains cohorts, advanced inputs, thresholds, features, models, scores, policies, ablations, uncertainty and matched-coverage results as in-memory objects during execution; no data/model exports were created.

**Stopped after the earlier analysis. No continuous-outcome model or trade simulation was begun.**
<!-- END_IMPROVED_IDENTIFIER -->


<!-- ADDITIVE_VALUATION -->
## additive continuous lineup valuation

The entry point is additive_lineup_valuation.ipynb. All analysis uses Python and existing caches. Only validated data-preparation cells are reused; prior classifiers, composition features and persistence regressions are not fitted. Previous notebooks and source files pass integrity checks. No CSVs, datasets or fitted models are exported.

### Recommendation: do not advance to historical player replacements on this evidence

Aggregate prior quality has a modest, reasonably consistent continuous forecasting signal, but primary practical improvement is weak. M4 reduces pooled >=25-minute RMSE from 18.8177 to 18.5284 (1.54%, paired season-block 95% interval 1.31-1.71%), improves MAE from 14.6902 to 14.4255 (1.80%), and improves RMSE in all six seasons. Out-of-sample R2 is only 0.0300; Pearson/Spearman are 0.1746/0.1799. Possession-weighted RMSE improves from 15.1322 to 14.7721 (2.38%).

The 2021-2025-only primary gain is 1.49% (1.23-1.69% interval); annual M4 gains range from about 1.01% to 1.79%. No primary model/year reaches the ~5% screen. Thus the signal is consistent but too small to establish a practically strong lineup valuation baseline. This is not a claim that aggregate quality has no predictive information.

| model | N | MAE | RMSE | R2 | Pearson | Spearman | bias | weighted_MAE | weighted_RMSE | RMSE_gain | RMSE_gain_low | RMSE_gain_high |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| B0 | 2,907 | 14.6902 | 18.8177 | -0.0005 | -0.0173 | -0.0195 | -0.0721 | 11.2775 | 15.1322 | 0.00% | undefined | undefined |
| M1 | 2,907 | 14.5063 | 18.5990 | 0.0226 | 0.1514 | 0.1471 | 0.0938 | 11.0218 | 14.8647 | 1.16% | 0.47% | 1.80% |
| M2 | 2,907 | 14.4701 | 18.5565 | 0.0271 | 0.1681 | 0.1664 | -0.3222 | 10.9751 | 14.8302 | 1.39% | 1.00% | 1.76% |
| M3 | 2,907 | 14.4325 | 18.5605 | 0.0267 | 0.1638 | 0.1705 | 0.1641 | 10.8503 | 14.7866 | 1.37% | 1.00% | 1.66% |
| M4 | 2,907 | 14.4255 | 18.5284 | 0.0300 | 0.1746 | 0.1799 | -0.2163 | 10.8678 | 14.7721 | 1.54% | 1.31% | 1.71% |

Sensitivity is important: M4 gains are 0.34% over all 46,017 defined observed lineups, 2.82% for >=50 minutes (N=1,123), and 5.60% for >=100 minutes (N=433). The last result reaches the exploratory screen only in a small, retrospectively selected population. Its conditional season-bootstrap interval is 3.53-7.62%; it does not justify claiming comparable accuracy for hypothetical replacements with unknown future usage. The primary gain and its upper interval remain far below 5%; this is a practical judgment, not mechanical significance testing.

**No-go for advancing to replacement testing as a supported trade-valuation approach on the present evidence.** Retain these additive regressions as descriptive benchmarks, without claiming reliable trade effects. All five specifications were fixed before evaluation; the previously exposed final season does not select a new model. No additional model, data collection or automatic follow-on experiment is introduced.



### Definition, sample and chronology

Predict the full future regular-season rating of each observed five-player lineup from immediately preceding completed-season individual quality. Unlike the earlier analysis, this is not a two-window residual/persistence forecast. Net rating remains 100*(aggregate points for/offensive possessions - aggregate points against/defensive possessions).

Player quality is the equal-player mean of prior PMM, raw hoopR RAPM and validated BRef BPM; using sums is equivalent under fitted coefficients. Historical BRef total-season mappings and raw NBA IDs are reused. No current-season annual ratings, player interactions or other predictors enter any regression.

| Model | Specification |
| --- | --- |
| B0 | Historical >=25-minute training-set mean net rating. |
| M1 | OLS intercept + mean prior PMM. |
| M2 | OLS intercept + mean prior RAPM. |
| M3 | OLS intercept + mean prior BPM. |
| M4 | OLS intercept + all three means. |

All fitting is unweighted ordinary least squares, without regularization or hyperparameter selection. Fit on expanding completed target-season >=25-minute cohorts, initially 2019/2020, and test 2021-2026. Training sample sizes grow from 920 to 3,359. Every source season is target minus one; all historical outcome labels finish before target start. The 2026 season is previously exposed, not a pristine holdout, and never chooses specifications.

Primary evaluation contains 2,439 earlier and 468 final >=25-minute lineups, with no undefined ratings. Of 48,863 eligible observed test lineups, 2,846 lack positive possessions on both sides and have undefined net rating: exclude them explicitly rather than fill or infer ratings from plus-minus. The all-observed sensitivity therefore has N=46,017. Every model is compared on the identical observations. >=50/100-minute sensitivities reuse the same trained scores, without refitting to those populations.

### Metrics and uncertainty

MAE/RMSE give each lineup equal weight. Possession-weighted metrics use the mean of offensive and defensive possession counts, changing the estimand toward frequently used lineups. Bias is predicted minus observed. Standard test R2 is 1-SSE/SST centered on the test outcome mean; this mean is used only for metric calculation, never for forecasting. A separate predictive R2_vs_B0 uses historical B0's test SSE as denominator. B0's within-season correlations are undefined; pooled B0 correlations can be defined because its historical mean varies by fold.

Gains are 1-model_error/B0_error; positive means better. Paired 2,000-draw intervals resample whole test seasons with the same weights for each model and B0. They condition on fitted forecasts, and do not account for fitting uncertainty, all shared-player/opponent dependence or multiple comparisons. There are only five/six season blocks.

### Primary season-by-season results

The notebook reports every model's MAE/RMSE/R2, Pearson/Spearman, bias, weighted errors, improvement and coefficients by season and pooled. M4's primary seasonal results are:

| season | N | MAE | RMSE | R2 | Pearson | Spearman | bias | weighted_MAE | weighted_RMSE | RMSE_gain |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 2,021 | 424 | 13.9464 | 17.6373 | 0.0299 | 0.1759 | 0.1587 | 0.4734 | 10.4728 | 14.0299 | 1.61% |
| 2,022 | 502 | 14.5596 | 18.6280 | 0.0258 | 0.1641 | 0.1721 | 0.3674 | 11.1773 | 15.0732 | 1.40% |
| 2,023 | 480 | 13.5890 | 17.7573 | 0.0192 | 0.1438 | 0.1541 | 0.6732 | 10.2683 | 14.3486 | 1.01% |
| 2,024 | 546 | 14.4761 | 18.7970 | 0.0318 | 0.1822 | 0.1819 | 0.0513 | 10.4937 | 14.6382 | 1.60% |
| 2,025 | 487 | 14.7051 | 18.9364 | 0.0287 | 0.1907 | 0.2285 | -1.6392 | 11.0959 | 14.8825 | 1.79% |
| 2,026 | 468 | 15.2236 | 19.2256 | 0.0323 | 0.1904 | 0.1712 | -1.2109 | 11.8555 | 15.6790 | 1.75% |

### Sensitivity results

All five specifications remain fixed. The full notebook includes all model/season sensitivities; pooled six-season results are:

| minimum | model | N | MAE | RMSE | R2 | weighted_MAE | weighted_RMSE | RMSE_gain | weighted_RMSE_gain |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 0 | B0 | 46,017 | 59.8506 | 85.2802 | -0.0145 | 25.6241 | 40.9046 | 0.00% | 0.00% |
| 0 | M1 | 46,017 | 59.7182 | 85.1741 | -0.0120 | 25.4532 | 40.7977 | 0.12% | 0.26% |
| 0 | M2 | 46,017 | 59.6185 | 85.0844 | -0.0099 | 25.4043 | 40.7467 | 0.23% | 0.39% |
| 0 | M3 | 46,017 | 59.5689 | 85.0240 | -0.0085 | 25.3226 | 40.7087 | 0.30% | 0.48% |
| 0 | M4 | 46,017 | 59.5265 | 84.9860 | -0.0076 | 25.3214 | 40.6877 | 0.34% | 0.53% |
| 50 | B0 | 1,123 | 10.7038 | 13.6963 | -0.0005 | 8.8332 | 11.5903 | 0.00% | 0.00% |
| 50 | M1 | 1,123 | 10.4644 | 13.3536 | 0.0490 | 8.5317 | 11.2246 | 2.50% | 3.16% |
| 50 | M2 | 1,123 | 10.4100 | 13.3212 | 0.0536 | 8.4733 | 11.1973 | 2.74% | 3.39% |
| 50 | M3 | 1,123 | 10.3325 | 13.3346 | 0.0517 | 8.3048 | 11.1249 | 2.64% | 4.02% |
| 50 | M4 | 1,123 | 10.3416 | 13.3103 | 0.0551 | 8.3345 | 11.1243 | 2.82% | 4.02% |
| 100 | B0 | 433 | 8.1113 | 10.2582 | -0.0082 | 7.1623 | 9.1886 | 0.00% | 0.00% |
| 100 | M1 | 433 | 7.7630 | 9.7964 | 0.0806 | 6.7881 | 8.7257 | 4.50% | 5.04% |
| 100 | M2 | 433 | 7.7094 | 9.7727 | 0.0850 | 6.7256 | 8.7036 | 4.73% | 5.28% |
| 100 | M3 | 433 | 7.6048 | 9.6943 | 0.0996 | 6.5020 | 8.5135 | 5.50% | 7.35% |
| 100 | M4 | 433 | 7.5942 | 9.6834 | 0.1016 | 6.5330 | 8.5372 | 5.60% | 7.09% |

The >=100-minute M3/M4 results cross 5% only after stronger retrospective selection. This does not validate forecasting for arbitrary new combinations. Observed-versus-predicted scatterplots and within-season prediction quintiles are embedded in the notebook; quintiles use forecast scores only, never outcomes.

### Limitations and stopping point

Observed use and duration restrictions create survivorship/selection bias; future >=25/50/100-minute membership is unavailable for hypothetical lineups. Prior-player eligibility excludes rookies and insufficient histories. Low-exposure net rating is extremely noisy. Aggregate metrics may encode team/coaching/schedule quality rather than transferable individual effects. Annual input lagging prevents future-game inputs but cannot certify historical publication/model vintages or eliminate later revisions. Forecasting realized lineup outcomes is not causal identification of replacing a player.

The regressions, predictions, audit, coefficients, season_results, summary_table and quantile_results are notebook objects during execution. Outputs were checkpointed after each main section. No new data, Bayesian model, complex ML, chemistry feature, tuning or trade simulation was introduced.

**Stopped after the earlier analysis. Do not automatically proceed to historical replacement experiments.**
<!-- END_ADDITIVE_VALUATION -->


<!-- MATCHED_PREDICTION -->
## matched-lineup difference prediction

Appended to additive_lineup_valuation.ipynb. Existing data only; Python only. the earlier analysis pair construction and the earlier analysis data preparation are reused without executing old prediction-model cells. Previous notebook sections and cached source files are preserved. No dataset or model exports are created.

### Recommendation: NO-GO for further matched-lineup model optimization

The sample is sufficient for this test, but the predictive results are weak. Across 5,977 >=25-minute test pairs in 2021-2026, M2 has the lowest matched-model RMSE (24.3311), only 0.31% better than predicting zero (24.4060). Its directional accuracy is 53.24% and Pearson correlation 0.0748. The historical the earlier analysis difference B1 already achieves RMSE 24.3371, so M2's incremental gain is only about 0.02%, with a season-block interval of -0.19% to +0.23%. Joint M4 is slightly worse than B1.

| model | N | MAE | RMSE | R2 | Pearson | Spearman | directional_accuracy | bias | RMSE_gain_B0 | RMSE_gain_B1 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| B0 | 5,977 | 19.1564 | 24.4060 | -0.0010 | undefined | undefined | undefined | 0.7533 | 0.00% | -0.28% |
| B1 | 5,977 | 19.1136 | 24.3371 | 0.0047 | 0.0698 | 0.0660 | 52.92% | 0.3287 | 0.28% | 0.00% |
| M1 | 5,977 | 19.1121 | 24.3545 | 0.0033 | 0.0712 | 0.0716 | 53.22% | 0.6054 | 0.21% | -0.07% |
| M2 | 5,977 | 19.1062 | 24.3311 | 0.0052 | 0.0748 | 0.0700 | 53.24% | 0.4699 | 0.31% | 0.02% |
| M3 | 5,977 | 19.1245 | 24.3572 | 0.0030 | 0.0573 | 0.0577 | 52.29% | 0.2904 | 0.20% | -0.08% |
| M4 | 5,977 | 19.1307 | 24.3450 | 0.0040 | 0.0670 | 0.0631 | 52.69% | 0.3430 | 0.25% | -0.03% |

None approaches the practical 60% direction / 5% RMSE / 0.20 correlation screens. Equal-core weighting leaves matched-model directional accuracy around 53% and RMSE gains about 0.22-0.32%; every matched model is slightly worse than B1 on that weighting. Joint M4 improves on B1 in only 3/6 seasons under equal-pair weighting and 2/6 under core weighting. This is not a consistent incremental improvement over the absolute-lineup method.

Magnitude ranking has a weak positive tendency, not reliable discrimination: M4 direction success is 51.84%, 51.97%, 51.46%, 53.06%, 55.09% from smallest to largest quintile; mean recommended-direction realized gains are 0.68, 0.82, 1.97, 1.60, 3.26 points. The RAPM model's largest 10% has 601 calls, 58.40% success and 4.10 points mean observed gain, but its season interval is 54.61-61.84% and team interval 53.56-63.24%. It does not establish 60% precision or a deployable cutoff. B1's largest 10% is 56.74%; M4's is 57.07%.

All sensitivity populations are evaluated with the same >=25-minute-trained coefficients. No pooled six-season sensitivity achieves 5% RMSE improvement; even the small >=100-minute M2 population gains only 0.86% (N=349). Do not select it as a preferred population. Earlier-year and final-year results remain separately reported; the previously exposed final season never selects a model or cutoff.

Recommend against further optimization of this approach on the present evidence. Weak positive ranking information does not justify a reliable replacement model or causal trade claims. All six specifications and declared rankings were evaluated; no follow-on model or trade simulation is begun.



### Specifications and validation

All targets and predictors are B minus A, with A the lower alternative NBA player ID, independent of outcomes. The four other NBA IDs are identical, and both lineups belong to the same team-season. Predictors are the alternative players' immediately preceding-season PMM/RAPM/BPM differences. Model M1/M2/M3 uses one difference; M4 uses all three, with no intercept. B0 always predicts zero.

B1 is specifically the earlier analysis's prespecified joint M4 absolute-lineup regression. Its coefficient vector is reconstructed on the original historical >=25-minute lineup observations and verified against the saved original coefficients; it is never fitted on matched pairs. Because the original features are five-player means, B1 equals the original coefficient vector dot the three alternative differences divided by five; shared teammates and intercept cancel. Direct prediction subtraction agrees to numerical tolerance. Exact sign reversal is validated for all linear forecasts. No reversed pairs are duplicated for training.

Training expands from completed 2019/2020 seasons, always using >=25-minute pairs. Testing covers 2021-2026. Thus 1,849 initial pairs are training history, and 5,977 of the original 7,826 pairs are chronological test observations, supported by 2,769 unique lineup-season-team observations and 3,091 core-season-team observations. All team-season pairs stay together and no random pair split is used. Annual training samples, coefficients, all seasonal metrics and prediction distributions are printed in the notebook.

The earlier analysis was already exposed and never selects methods, populations or thresholds. All 5/10/15/50/100-minute sensitivities subset the same forecasts; no sensitivity retraining or retrospective choice of the best population occurs.

### Metrics, zero handling and directional controls

R2 uses test-mean SST; R2_vs_zero separately uses B0 SSE. Bias is forecast minus observed. Direction accuracy excludes both zero predictions and zero outcomes; zero predictions abstain. Strict recommendation success retains observed ties as failures. Counts and coverage are reported alongside all comparisons. At primary exposure there are no observed ties. B0 abstains on all pairs and has undefined directional accuracy. M3 abstains on 66 of 5,977 primary pairs.

The majority direction is estimated on earlier training pairs only (negative wins exact count ties). Higher-quality heuristics recommend the sign of the corresponding prior metric difference, abstaining on equal ratings. They are directional benchmarks, not additional fitted change models.

| weighting | rule | directional_accuracy | recommendations | zero_predictions | zero_observed | recommendation_coverage |
| --- | --- | --- | --- | --- | --- | --- |
| Equal pair | majority_direction | 52.40% | 5,977 | 0 | 0 | 100.00% |
| Equal pair | higher_PMM | 53.22% | 5,977 | 0 | 0 | 100.00% |
| Equal pair | higher_RAPM | 53.24% | 5,977 | 0 | 0 | 100.00% |
| Equal pair | higher_BPM | 52.29% | 5,911 | 66 | 0 | 98.90% |
| Equal core | majority_direction | 51.56% | 5,977 | 0 | 0 | 100.00% |
| Equal core | higher_PMM | 53.58% | 5,977 | 0 | 0 | 100.00% |
| Equal core | higher_RAPM | 53.16% | 5,977 | 0 | 0 | 100.00% |
| Equal core | higher_BPM | 52.93% | 5,911 | 66 | 0 | 98.83% |

Matched directional accuracy barely exceeds the simple controls: majority direction is 52.40% under equal pairs, and the unfitted higher-RAPM rule already achieves 53.24%. The simple PMM/RAPM models largely reproduce those sign rules rather than add reliable magnitude information.

### Core dependence and paired uncertainty

Equal-core weights are 1 divided by eligible pair count for each core-team-season, recalculated after each sensitivity filter. Weighted errors, direction, Pearson and correlation of ordinary tied ranks are reported; every core has equal total weight, but lineups still overlap across cores. Correlations under equal-core weighting use weighted covariance, not duplicated independent observations.

| model | MAE | RMSE | Pearson | Spearman | directional_accuracy | RMSE_gain_B0 | RMSE_gain_B1 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| B0 | 19.7125 | 25.0344 | undefined | undefined | undefined | 0.00% | -0.34% |
| B1 | 19.6731 | 24.9500 | 0.0811 | 0.0827 | 53.17% | 0.34% | 0.00% |
| M1 | 19.6690 | 24.9805 | 0.0771 | 0.0806 | 53.58% | 0.22% | -0.12% |
| M2 | 19.6726 | 24.9570 | 0.0774 | 0.0775 | 53.16% | 0.31% | -0.03% |
| M3 | 19.6796 | 24.9643 | 0.0728 | 0.0758 | 52.93% | 0.28% | -0.06% |
| M4 | 19.6893 | 24.9532 | 0.0787 | 0.0796 | 53.16% | 0.32% | -0.01% |

Separate paired bootstraps resample complete test seasons and complete NBA teams across all seasons (2,000 draws each). Each method and its B0/B1 comparator use the same block weights. These are conditional-on-fit intervals, not complete two-way dependence or fitting/selection uncertainty corrections. There are only five/six season blocks; shared players across teams remain dependent.

Primary paired season-block intervals:

| weighting | model | RMSE_gain_B0_season_low | RMSE_gain_B0_season_high | RMSE_gain_B1_season_low | RMSE_gain_B1_season_high | direction_season_low | direction_season_high |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Equal pair | B0 | 0.00% | 0.00% | -0.43% | -0.14% | undefined | undefined |
| Equal pair | B1 | 0.14% | 0.43% | 0.00% | 0.00% | 51.44% | 54.49% |
| Equal pair | M1 | 0.06% | 0.37% | -0.33% | 0.15% | 51.51% | 54.77% |
| Equal pair | M2 | 0.03% | 0.54% | -0.19% | 0.23% | 51.24% | 55.05% |
| Equal pair | M3 | 0.06% | 0.36% | -0.25% | 0.08% | 51.75% | 52.87% |
| Equal pair | M4 | 0.02% | 0.48% | -0.13% | 0.06% | 51.18% | 54.38% |
| Equal core | B0 | 0.00% | 0.00% | -0.55% | -0.12% | undefined | undefined |
| Equal core | B1 | 0.12% | 0.54% | 0.00% | 0.00% | 51.33% | 55.21% |
| Equal core | M1 | 0.06% | 0.38% | -0.43% | 0.17% | 51.49% | 55.41% |
| Equal core | M2 | 0.06% | 0.50% | -0.20% | 0.16% | 51.19% | 54.84% |
| Equal core | M3 | 0.09% | 0.46% | -0.19% | 0.07% | 51.95% | 54.13% |
| Equal core | M4 | 0.00% | 0.64% | -0.13% | 0.10% | 51.36% | 55.12% |

All matched-model incremental intervals versus B1 include zero. The notebook additionally reports paired team-aware intervals and full 2021-2025-only comparisons, so conclusions do not rest solely on 2026.

### Chronological and sensitivity results

Joint M4 by season at the primary requirement:

| season | weighting | N | MAE | RMSE | Pearson | directional_accuracy | RMSE_gain_B0 | RMSE_gain_B1 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 2021 | Equal pair | 783 | 18.3692 | 23.2853 | 0.1250 | 54.28% | 0.64% | 0.08% |
| 2022 | Equal pair | 1,003 | 18.7622 | 23.9170 | 0.1177 | 56.03% | 0.65% | 0.12% |
| 2023 | Equal pair | 989 | 18.0999 | 23.5928 | 0.0149 | 50.35% | -0.24% | -0.24% |
| 2024 | Equal pair | 1,152 | 20.0085 | 25.1713 | 0.0430 | 50.43% | 0.16% | -0.11% |
| 2025 | Equal pair | 1,103 | 18.5340 | 23.6171 | 0.0497 | 52.58% | 0.11% | -0.04% |
| 2026 | Equal pair | 947 | 20.8542 | 26.1693 | 0.0806 | 53.12% | 0.29% | 0.03% |
| 2021 | Equal core | 783 | 18.8718 | 23.8069 | 0.1162 | 53.63% | 0.60% | 0.12% |
| 2022 | Equal core | 1,003 | 19.0685 | 24.1445 | 0.1657 | 57.74% | 1.03% | 0.24% |
| 2023 | Equal core | 989 | 18.5191 | 23.9983 | 0.0081 | 50.02% | -0.32% | -0.26% |
| 2024 | Equal core | 1,152 | 20.5388 | 25.9720 | 0.0809 | 51.91% | 0.42% | -0.06% |
| 2025 | Equal core | 1,103 | 19.6290 | 24.7544 | 0.0534 | 52.37% | 0.10% | -0.04% |
| 2026 | Equal core | 947 | 21.3882 | 26.7198 | 0.0723 | 53.78% | 0.19% | -0.02% |

Sensitivity results (joint M4 shown here; notebook includes every model):

| minimum | weighting | N | MAE | RMSE | Pearson | directional_accuracy | RMSE_gain_B0 | RMSE_gain_B1 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 5 | Equal pair | 70,369 | 38.1479 | 49.4951 | 0.0405 | 51.32% | 0.08% | 0.00% |
| 5 | Equal core | 70,369 | 40.4202 | 52.1066 | 0.0373 | 51.12% | 0.07% | -0.00% |
| 10 | Equal pair | 28,881 | 28.6866 | 37.0344 | 0.0429 | 51.37% | 0.08% | -0.01% |
| 10 | Equal core | 28,881 | 29.9874 | 38.3855 | 0.0512 | 51.72% | 0.13% | -0.01% |
| 15 | Equal pair | 15,245 | 24.0484 | 30.9371 | 0.0563 | 51.75% | 0.14% | -0.01% |
| 15 | Equal core | 15,245 | 24.7520 | 31.5809 | 0.0598 | 52.05% | 0.17% | -0.03% |
| 50 | Equal pair | 1,491 | 13.7145 | 17.5661 | 0.0805 | 53.25% | 0.29% | -0.09% |
| 50 | Equal core | 1,491 | 13.6838 | 17.5948 | 0.0472 | 51.81% | -0.17% | -0.22% |
| 100 | Equal pair | 349 | 10.6157 | 13.4104 | 0.0778 | 53.30% | 0.47% | -0.13% |
| 100 | Equal core | 349 | 10.9147 | 13.6777 | 0.0791 | 53.73% | 0.63% | -0.08% |

### Recommendation ranking

Orient nonzero forecasts toward their predicted replacement direction only. Realized recommended-direction change is observed difference times prediction sign. Magnitude quintiles and largest 10/25/50% are computed within each season using forecast magnitudes alone. Stable canonical pair order resolves equal scores, and boundary ties are reported. These are descriptive ranks of an observed retrospective population, not deployed thresholds selected on future outcomes.

Joint M4 quintiles:

| group | N | accuracy | mean_realized_improvement | mean_predicted_improvement | accuracy_season_low | accuracy_season_high |
| --- | --- | --- | --- | --- | --- | --- |
| Quintile 1 | 1,198 | 51.84% | 0.6810 | 0.2521 | 50.67% | 53.40% |
| Quintile 2 | 1,193 | 51.97% | 0.8193 | 0.7343 | 49.87% | 54.32% |
| Quintile 3 | 1,195 | 51.46% | 1.9736 | 1.2473 | 47.65% | 55.53% |
| Quintile 4 | 1,193 | 53.06% | 1.5983 | 1.9666 | 51.92% | 54.23% |
| Quintile 5 | 1,198 | 55.09% | 3.2600 | 3.6459 | 51.11% | 59.14% |

All methods' upper-tail ranking, with both season/team uncertainty in the notebook:

| model | group | N | accuracy | mean_realized_improvement | accuracy_season_low | accuracy_season_high |
| --- | --- | --- | --- | --- | --- | --- |
| B1 | Top 10% | 601 | 56.74% | 2.4459 | 52.14% | 61.82% |
| B1 | Top 25% | 1,496 | 54.75% | 2.8778 | 51.60% | 57.91% |
| B1 | Top 50% | 2,991 | 53.73% | 2.5765 | 51.76% | 56.07% |
| M1 | Top 10% | 601 | 54.91% | 2.4444 | 49.92% | 59.80% |
| M1 | Top 25% | 1,496 | 54.61% | 2.0247 | 52.44% | 56.93% |
| M1 | Top 50% | 2,991 | 55.37% | 2.5811 | 53.15% | 57.36% |
| M2 | Top 10% | 601 | 58.40% | 4.0995 | 54.61% | 61.84% |
| M2 | Top 25% | 1,496 | 55.82% | 3.0448 | 51.26% | 60.39% |
| M2 | Top 50% | 2,991 | 54.36% | 2.5133 | 51.05% | 57.65% |
| M3 | Top 10% | 594 | 57.41% | 3.1683 | 54.24% | 60.19% |
| M3 | Top 25% | 1,481 | 55.23% | 2.5936 | 52.53% | 58.31% |
| M3 | Top 50% | 2,957 | 53.20% | 1.9192 | 51.96% | 54.63% |
| M4 | Top 10% | 601 | 57.07% | 2.9069 | 52.85% | 61.65% |
| M4 | Top 25% | 1,496 | 53.34% | 2.4576 | 50.91% | 56.36% |
| M4 | Top 50% | 2,991 | 53.59% | 2.4435 | 50.95% | 56.25% |

The notebook contains predicted-versus-observed plots, directional success by forecast quintile and realized improvement by quintile. No observed outcome chooses recommendation direction or ranking cutoff. No deployable rule is claimed.

### Limitations and stopping decision

Full-season matched contrasts need not be contemporaneous. Opponent strength, game state, timing, substitution context, coaching, injuries and availability are uncontrolled. Requiring sufficiently used lineups produces survivorship selection, and prior-player eligibility excludes rookies and insufficient histories. Matching four players within a team-season removes some differences, not all confounding. Historical metric publication/model vintages remain unverified. Results for observed combinations do not establish predictable chemistry or causal effects for hypothetical replacements or trades.

Raw pair count is not independent sample size; neither core weighting nor separate block intervals remove all dependence. Practical screens are exploratory rather than formal significance thresholds. Consistent incremental value beyond B1 is absent, so the recommendation is **NO-GO for further optimization of this matched-lineup methodology**. Retain the descriptive benchmarks without treating them as a validated recommendation engine.

**Stopped after the earlier analysis. No follow-on modeling, data collection or trade simulation was begun.**
<!-- END_MATCHED_PREDICTION -->


---

## Archived research record: player_evaluation_comparables/README.md

# Model 1: player talent baseline

Predict aggregate points per 36 minutes over the first **20 positive-minute
regular-season destination appearances**, using the last **40 pre-transition
appearances**. Both windows may cross seasons. The target is
`36 * sum(pts) / sum(minutes)`, not an average of game-level scoring rates.

The primary cohort contains **1,345 usable transitions: 676 verified trades and
669 confirmed team-changing signings**. Training has **993** transitions; testing
has **332** (189 trades, 143 signings). Another **20** cross the train/test boundary
and are purged. Training outcomes finish before July 1, 2023; test prediction dates
start on that date. Game coverage ends April 12, 2026.

| Approach | Test N | MAE | RMSE | Mean bias | MAE improvement | RMSE improvement |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Historical scoring rate | 332 | 2.897 | 3.718 | +0.537 | 0% | 0% |
| Ridge regression | 332 | 2.625 | 3.416 | -0.293 | 9.37% | 8.11% |

Errors are points/36; bias is prediction minus actual. Both approaches use exactly
the same test observations, without weighting by post-transition minutes.

Ridge uses exactly eight features: previous points/36, TS, assists/36, rebounds/36,
turnovers/36, minutes per appearance, age, and previous-season BPM. BPM describes
the latest completed regular season, aligned using actual season ends, including
2020. Age uses the most recent pre-transition profile. TS uses a 0–1 scale.
Training medians impute missing values; glmnet learns scaling on fitting rows.
The final lambda is **0.01**, selected using 739 inner fitting observations and
241 later validation observations, all before the test boundary; the final fit
uses all 993 mature training transitions. Cross-boundary inner labels are purged.

Existing loaders, trade validation and trade-to-game matching are reused. Signing
events require a dated destination signing, an observed team change and confirmed
prior origin, without an unresolved intervening trade. Signings are not all
unrestricted free-agent moves. Subsequent trades, different-team signings, or
different-team appearances stop follow-up. No season totals reconstruct windows.

Of 2,171 primary candidates, 307 lack 40 prior appearances and 737 lack 20 follow-up
appearances (218 fail both). There are 1,389 uncertain observed changes, kept
separate. Source-trade matching exclusions are returned separately, including
321 records without a destination appearance before another trade/data end and
62 beyond game coverage. Among usable transitions, 42 lack BPM; the other seven
features are complete. All source counts and exclusion flags are printed by the
evaluation and retained in memory.

The archived talent-baseline implementation used `evaluation.R`. `result$model` and `predict_talent_baseline()` provide the reusable ridge.
`result$transitions` contains IDs, dates, features, outcome dates, predictions,
actual-minus-predicted residuals, splits/folds and availability flags.
`result$data_audit` retains excluded/uncertain candidates and source fingerprints.
No data or model exports are written.

For Model 2, **880 training transitions have genuinely out-of-time residuals** from
annual forward folds with past-only inner tuning. The earliest 113 training
observations remain warmup with missing predictions/residuals; they are not
replaced with fitted values. The first two folds use a predetermined lambda of 1
because inner history is insufficient. `eligible_talent_residuals(result, date)`
returns only training-pool residuals whose entire outcomes finished strictly before
that date; held-out test residuals never enter this pool. Predictions reject models
trained through the requested prediction date. the historical player comparables matching is described below.

Predictions are conditional on completing 20 appearances, not availability or total
player value. Ninety-four targets cross seasons, and per-36 rates can be noisy in
small minute totals. The largest test miss is Eugene Omoruyi: 15.19 predicted versus
27.37 actual over 132.85 minutes; expanded scoring roles such as Michael Porter Jr.
also produce large underpredictions. Roster/injury histories and publication-time
snapshots are incomplete. These seasons were examined in existing project reports,
so this is a chronological backtest, not untouched final evidence. A future unseen
period is needed for that claim.

Validation checked feature/label chronology, the six-lambda prediction path,
invariance to held-out and later outcome changes, prediction-date guards, and
comparable-pool isolation and outcome maturity. The Model 1 functions remain unchanged.

## historical player comparables

Model 2 adds a distance-weighted mean of earlier **out-of-time Model 1 residuals**
to the unchanged ridge prediction. Euclidean distance uses the same eight player
features; imputation medians, means and standard deviations are fitted separately
at each prediction date on the eligible historical residual pool. No test features
fit the geometry. The target player, including their other transitions, is excluded.
`eligible_talent_residuals()` requires the full historical outcome strictly before
the query date. The 113 warmup rows and all test residuals remain outside the pool.

Weights are normalized `1 / (1 + distance)`. With effective support
`n_eff = 1 / sum(weight^2)`, the adjustment is shrunk by
`n_eff / (n_eff + shrinkage)`. Fewer than 10 eligible transitions or effective
support below 5 produces zero adjustment. The fixed candidate grid was
`k = {10, 25, 50}` and `shrinkage = {10, 30}`. Chronological validation on 241
training transitions (July 2021 onward, outcomes complete before July 2023)
selected **k = 25, shrinkage = 10**: validation MAE 2.610 versus ridge 2.652.
Candidate validation calculations use only then-eligible residuals and geometry;
the selected settings are available starting July 1, 2023, not retroactively.
An all-history mean-residual benchmark separately selected shrinkage 30 using
the same validation observations. No ridge fit, target, split or test cohort changed.

| Model | Test N | MAE | RMSE | Mean bias |
| --- | ---: | ---: | ---: | ---: |
| Historical scoring rate | 332 | 2.897 | 3.718 | +0.537 |
| Model 1: ridge | 332 | 2.625 | 3.416 | -0.293 |
| Model 2: player comparables | 332 | 2.698 | 3.486 | -0.147 |
| Historical mean-residual correction | 332 | 2.623 | 3.404 | +0.016 |

Model 2 **increases MAE by 0.073 (2.77%) and RMSE by 0.070 (2.06%)** versus
ridge. It still beats the original historical-rate baseline by 6.86% MAE and
6.22% RMSE. The mean-residual correction improves ridge MAE by just 0.002 (0.09%);
player similarity provides no incremental benefit over that benchmark here.

There are 880 historical residuals; per-target eligible pools contain 874–880
other-player transitions (median 879). All test predictions use 25 neighbors;
effective support is 24.24–24.97 (median 24.81), with **0/332 fallbacks** and no
short pools. Support measures transitions, not independent players.

Predictions improve for 148 test observations and worsen for 184. Median paired
MAE gain is -0.058; removing the five largest absolute error changes leaves a gain
of -0.079. MAE rises for both trades (2.615 to 2.660; N=189) and signings (2.639 to
2.748; N=143), and in 2023–2025; 2026 improves but has only 31 observations.
A 1,000-draw paired bootstrap preserves connected groups of repeated players and
shared source trade packages: 150 clusters, largest 22 transitions. The 95% interval
for **ridge minus Model 2 error** is [-0.127, -0.013] MAE and [-0.122, -0.018] RMSE.
These intervals condition on the fitted models/pool and do not cover tuning or
training uncertainty, temporal dependence across unrelated clusters, or future drift.

Two illustrative extremes, selected after evaluation and never for tuning:

| Target transition | Model 1 | Adjustment | Model 2 | Actual points/36 |
| --- | ---: | ---: | ---: | ---: |
| Luka Dončić, DAL to LAL, 2025-02-02 (improves) | 25.222 | +2.362 | 27.584 | 28.384 |
| Damian Lillard, POR to MIL, 2023-09-27 (worsens) | 26.357 | +2.566 | 28.923 | 26.061 |

Closest three transitions for each example (the full adjustment uses all 25):

| Target | Comparable transition date | Comparable | Distance | Weight | Historical residual |
| --- | --- | --- | ---: | ---: | ---: |
| Dončić | 2016-07-07 | Kevin Durant | 1.725 | 0.0621 | +9.248 |
| Dončić | 2018-07-09 | LeBron James | 2.048 | 0.0556 | +7.833 |
| Dončić | 2019-07-06 | Kyrie Irving | 2.466 | 0.0489 | +8.286 |
| Lillard | 2019-07-06 | Kyrie Irving | 2.382 | 0.0491 | +8.286 |
| Lillard | 2016-07-07 | Kevin Durant | 2.623 | 0.0458 | +9.248 |
| Lillard | 2018-07-09 | LeBron James | 2.738 | 0.0444 | +7.833 |

These large positive residuals arose under older, smaller training folds. Residual
patterns may not transport to the stronger final ridge, even for similar players.
Role changes, era drift and the existing conditional-on-playing/previously-inspected
holdout limitations remain. Results are predictive associations, not causal effects.
**Keep Model 1 as the preferred predictor.** Model 3 is defensible only as a
prespecified exploratory test, not as an established improvement; residual-vintage
and future unseen evaluation concerns must remain explicit. Model 3 is not implemented.

The archived comparable-player implementation extended the talent baseline.
`result$comparables_model` stores selection and timing; `result$player_comparables`
stores predictions, dated neighbors, residuals, distances, weights and fitted
geometry by transition ID. `result$comparables_evaluation` stores metrics, support,
paired intervals and examples. `predict_player_comparables()` supports reuse and
rejects dates before settings were selected. All outputs stay in memory.

## revision: residual reliability and bias separation

**Diagnosis before changes.** On the 241 chronological validation observations,
player-distance versus absolute residual-difference Spearman correlation is only
0.043 (median within-query correlation 0.056). The nearest 25 have mean absolute
residual difference 3.565 versus 3.729 for the available pool; residual prediction
correlation is 0.181. This is weak descriptive evidence, not 171,556 independent
pair observations. Vintage mean residuals range from -0.146 to +1.090 points/36;
2017 is biased upward, but the newest 2022 vintage also has large errors
(RMSE 3.572, versus 3.418 in 2016). Old residuals are not uniformly unreliable.

Durant's 2016 residual is +9.248 while his actual scoring-rate change is -1.712;
James's 2018 residual is +7.833 versus a +1.435 change. Irving's 2019 residual
is +8.286 versus a +3.883 change. These include substantial baseline
underprediction, not just performance improvement; fold quality cannot be causally
separated from changing player composition here. The most extreme 1% of available
residuals contribute 3.53% of absolute validation corrections and 2.48% of test
corrections. They matter for particular stars, but do not dominate overall.

**Limited revision.** Retained all 880 residuals and all eight features. Tested
only one reliability correction: centering by the available mean of each baseline
vintage, shrunk toward the available global mean with a fixed 20-observation prior.
No age cutoff, recency window or residual exclusion was introduced. Compared the
old kernel with `1 / (distance^2 + 1e-6)`. Twelve fixed validation candidates use
the existing k={10,25,50}, two kernels and centering on/off; inherited player
shrinkage 10 and general-bias shrinkage 30 are not retuned.

The revised formula is `ridge + shrunken historical mean + shrunken local deviation`.
Local deviations subtract the global mean, or the vintage expectation when that
candidate is enabled. Thus general bias is counted once. Means, vintage corrections,
scaling and imputation use only mature other-player residuals available at the query
date. Weak similarity support falls back to the bias-only correction; no historical
evidence falls back to ridge.

Validation selected **k=25, original kernel, no vintage centering**, MAE 2.620.
At k=25, stronger weights lower median effective support from 24.80 to 22.36 but
give MAE 2.621; vintage centering gives 2.625 with either kernel. The best revision
also fails to improve the original Model 2 validation MAE of 2.610, so it is not
promoted as a replacement. No further search was added.

**Exploratory re-evaluation on the same previously examined 332 transitions:**

| Approach | MAE | RMSE | Mean bias |
| --- | ---: | ---: | ---: |
| Original ridge | 2.6253 | 3.4160 | -0.2929 |
| Historical mean-residual correction | 2.6230 | 3.4041 | +0.0162 |
| Original Model 2 | 2.6979 | 3.4864 | -0.1466 |
| Revised Model 2 | 2.6975 | 3.4840 | -0.0652 |

The revision worsens ridge MAE by 0.0722 (2.75%) and RMSE by 0.0680 (1.99%);
versus bias-only, MAE rises 0.0745 (2.84%) and RMSE 0.0800 (2.35%). Selected
effective support remains 24.24–24.97, median 24.81, with 0/332 fallbacks and
874–880 eligible residuals per target. There are 154 improvements and 178
deteriorations versus ridge; removing the five largest error changes still gives
MAE deterioration 0.0785. The same 150-cluster paired bootstrap gives 95% intervals
for MAE deterioration of [0.0115, 0.1262] versus ridge and [0.0133, 0.1286] versus
bias-only. These conditional intervals inherit the limitations described above.

An unselected sensitivity diagnostic clips historical residuals to their available
1st/99th percentiles, recomputing the general and local corrections. MAE stays
2.6980 and RMSE 3.4842; mean absolute prediction change is 0.0064, maximum 0.0839.
The poor result is therefore not explained by a few extreme residuals alone.

| Illustrative target | Ridge | General bias | Player adjustment | Revised | Actual |
| --- | ---: | ---: | ---: | ---: | ---: |
| Dončić, DAL to LAL, 2025-02-02 (improves) | 25.222 | +0.310 | +2.135 | 27.667 | 28.384 |
| Lillard, POR to MIL, 2023-09-27 (worsens) | 26.357 | +0.310 | +2.338 | 29.004 | 26.061 |

The same Durant/James/Irving neighbors remain influential; separating general bias
does not resolve their limited transportability. **Player similarity does not add
useful predictive value beyond general bias correction in this experiment. Retain
ridge as the preferred baseline.** No stronger claim about residual vintage or
causal team effects is warranted. Future destination-context work would be a
separate prespecified hypothesis, requiring unseen confirmation; Model 3 is not begun.

The original talent and comparable-player results remain preserved alongside the residual-reliability revision.
New in-memory objects are `residual_diagnostics`, `revised_comparables_model`,
`revised_player_comparables`, `revised_extreme_sensitivity`, and `revision_evaluation`.
The existing predictor accepts the revision model and returns separate bias/player
terms plus dated neighbor expectations, centered residuals, weights and contributions.
Checks passed for preserved benchmarks/cohort, future/test-label invariance,
point-in-time vintage means, both kernels, bias accounting, exclusions and fallbacks.

## player and destination-team comparables

**Validation selects alpha=0: destination-team similarity adds no supported value.**
The selected Model 3 exactly reproduces original Model 2; ridge remains preferred.
All previous models, residuals, player features, cohorts and splits are preserved.

Four team features aggregate the destination's **40 regular-season games strictly
before the transition date**: pace = `48*possessions/elapsed_minutes`, offensive
rating = `100*points/possessions`, three-point attempt share = `3PA/FGA`, and
assist-rate proxy = `AST/FGM`. Rates use summed totals, not averages of game rates.
No destination games from the transition date onward enter the profile. No roster
reconstruction, extra player features or new data are used.

Each query's mature, other-player historical pool supplies player imputation/scaling
and team scaling. Squared Euclidean distances are normalized by block size (eight
player versus four team features):
`D^2 = (1-alpha)*mean(player_z_difference^2) + alpha*mean(team_z_difference^2)`.
The common distance multiplier `sqrt(8)` retains the original weighting units,
making alpha=0 an exact Model 2 control. We retain `1/(1+distance)`, k=25 and
shrinkage 10. The original out-of-time residual adjustment is added once to ridge;
bias-only correction remains a separate benchmark, not an additional correction.

Every historical candidate must have valid team context at its own transition.
Fewer than 20 prior team games or undefined rates excludes a candidate; no team
values are imputed. Missing target context falls back to player-only matching among
context-valid candidates. Insufficient comparable evidence falls back to ridge.
All 1,345 transitions have valid context; all 332 test targets have 40 prior games.
None requires fallback. There are 880 historical residuals, 874–880 eligible per
test target; selected effective support is 24.24–24.97 (median 24.81).

The same 241 chronological validation transitions select alpha from the fixed grid
below. Test results are **exploratory on the previously examined 332 observations**;
they never select alpha. Nonzero-alpha rows are prespecified ablations only.

| Alpha | Validation MAE | Test MAE | Test RMSE | Median retained neighbors versus alpha=0 |
| --- | ---: | ---: | ---: | ---: |
| **0 (selected)** | **2.6096** | 2.6979 | 3.4864 | 25/25 |
| 0.25 | 2.6253 | 2.6535 | 3.4477 | 12/25 |
| 0.50 | 2.6401 | 2.6367 | 3.4239 | 6/25 |
| 0.75 | 2.6678 | 2.6542 | 3.4356 | 3/25 |

| Approach | Test N | MAE | RMSE | Mean bias |
| --- | ---: | ---: | ---: | ---: |
| Model 1: ridge | 332 | 2.6253 | 3.4160 | -0.2929 |
| Historical mean-residual correction | 332 | 2.6230 | 3.4041 | +0.0162 |
| Model 2: player comparables | 332 | 2.6979 | 3.4864 | -0.1466 |
| Model 3: selected alpha=0 | 332 | 2.6979 | 3.4864 | -0.1466 |

Selected Model 3 has zero improvement over Model 2. It worsens ridge MAE by
0.0726 (2.77%) and RMSE by 0.0704 (2.06%); versus bias-only it worsens MAE by
0.0749 (2.86%) and RMSE by 0.0823 (2.42%). The same 1,000-draw, 150-connected-cluster
paired bootstrap gives MAE deterioration intervals [0.0135, 0.1275] versus ridge
and [0.0110, 0.1299] versus bias-only; differences from Model 2 are identically zero.
These intervals condition on the fitted models and historical pool.

Alpha=.5 replaces 18.55 neighbors on average and improves 189 test predictions
versus Model 2 while worsening 143. On the 34 largest ridge errors, its MAE is
7.332 versus ridge 7.426 and Model 2 7.460. Despite these exploratory changes,
its overall MAE/RMSE still trail ridge and bias-only, and validation rejects it.
It is not substituted for the selected zero-alpha model.

Actual examples below illustrate the **unselected alpha=.5 ablation**; selected
Model 3 stays identical to Model 2 in both cases:

| Target transition | Ridge | Model 2 | Selected Model 3 | Alpha=.5 illustration | Actual |
| --- | ---: | ---: | ---: | ---: | ---: |
| Jordan Nwora, IND to TOR, 2024-01-17 | 17.585 | 16.509 | 16.509 | 18.419 | 18.474 |
| Jock Landale, HOU to MEM, 2025-07-15 | 13.753 | 14.758 | 14.758 | 13.092 | 18.234 |

For Nwora, only 2/25 player-only neighbors remain. Mike Muscala (2018 PHI), Omri
Casspi (2017 GSW), and Landale (2022 PHX) move from player-only ranks 61, 193 and
28 into the closest three; their team RMS distances are 0.369, 0.155 and 0.635.
For Landale, 8/25 remain, with Torrey Craig (2021 IND), Alex Len (2021 SAC) and
Dario Saric (2023 OKC) among the closest; the full adjustment moves away from the
actual outcome. Dated features, distances, weights, ranks and residual contributions
for each example remain available in memory.

**Limitations and next analysis.** Team profiles are lagged historical environment
proxies: 205/332 test cases use a completed-season profile, and the last contributing
game is 1–198 days before the move (median 84). Offseason roster changes, individual
roles and lineup fit are not represented. Era drift and poor residual transportability
remain; points/36 is scoring production, not total player value. The result does not
establish that team fit is unimportant or identify causal team effects. Retain ridge
and seek genuinely unseen evaluation for frozen methods rather than retuning this
examined cohort. No further models or trade-system components are introduced.

The archived destination-team comparable experiment retained in-memory objects
are `destination_context`, `team_transitions`, `team_comparable_pool`,
`player_team_model`, `player_team_comparables`, `team_alpha_ablations`, and
`player_team_evaluation`. The existing predictor accepts `player_team_model` with
context-bearing target rows. Outputs retain player/team/combined distances, weights,
dates and adjustments. Checks passed for benchmark preservation, exact alpha=0
equivalence, normalized blocks, team-rate formulas, maturity, future/test invariance,
date guards and missing-context/evidence fallbacks. the destination-team comparables is complete.


---

## Archived research record: roster_aware_player_valuation/README.md

# Roster-aware player valuation: target evaluation

The research question is whether player skills and destination-roster context help
forecast broader performance. **No available statistic measures complete player
value or marginal value to a particular roster.** Recommend Game Score per 36 as
a transparent **box-score production** target, not a causal impact or trade-value
score. This analysis performs descriptive target evaluation only; no prediction model,
roster features, interactions or integration system is implemented.

## Verified local data and candidate targets

There are 429,172 player-game rows, 40,696 team-game rows, 10,034 player stints,
10,025 player-team seasons and 8,783 player-seasons, covering October 27, 2009 to
April 12, 2026 (17 regular seasons). Of 429,168 positive-minute appearances,
none lacks Game Score inputs after matching the existing source cache. Four
anomalous zero-minute production rows are excluded from rate calculations.

Existing transition preprocessing identifies 3,560 observed changes: 2,171 primary
verified-trade/confirmed team-changing-signing candidates and 1,389 uncertain
changes kept separate. Dated primary transactions begin in 2015; earlier games
support histories and season diagnostics without certifying earlier move types.
The analysis reuses these event/censoring rules, not the previous scoring model or
its 1,345-row feature-complete cohort.

| Candidate | Local availability | Short-window suitability and main limitation |
| --- | --- | --- |
| **Game Score/36** | Exact inputs for all 429,168 positive-minute games after cache join | Directly calculable for 15/20/30 appearances; broader production, but scoring-heavy and weak on non-box-score defense |
| **Basketball-Reference BPM / OBPM / DBPM** | 10,014/10,034 validated stint rows; 10,023/10,025 combined team-season rows | Saved values describe completed team-seasons, not arbitrary windows; role/team adjustments complicate independent roster-fit interpretation |
| **WS/48 and PER** | 10,023 combined team-season rows each; 10,014 stint rows each | Published season-based rates, not saved 20-game labels; WS/48 apportions team success, PER is another box-score efficiency measure |
| **VORP** | 10,025 team-seasons; 10,016 stint rows | Cumulative, minutes-dependent contribution estimate; not interchangeable with a per-minute production rate |
| **Cached RAPM / adjusted RAPM / SPM / independent BPM / WAR** | 8,782 matched player-seasons, 2010–2026 | Annual estimates can mix origin/destination teams; no cached short-window estimates. Different producer/definitions from BRef metrics |
| **Raw on-court plus/minus/36** | All 429,168 positive-minute games in the local cache | Directly measurable but noisy and confounded by teammates/opponents; not adjusted impact or true on/off rating |

Game Score uses the established formula:

`PTS + .4*FGM - .7*FGA - .4*(FTA-FTM) + .7*OREB + .3*DREB + STL + .7*AST + .7*BLK - .4*PF - TOV`.

Aggregate as **`36 * sum(Game Score) / sum(minutes)`**, never the mean of per-game
rates. It includes shooting efficiency penalties and non-scoring production, but
misses spacing, screens, defensive positioning, deterrence and lineup effects.
[Formula: Basketball-Reference glossary](https://www.basketball-reference.com/about/glossary.html).

BPM's season-based role and team adjustments mean that prorating a saved season
value does not produce valid post-move BPM. Game-level BPM exists, but no such
labels are stored here; independently recreating and validating that algorithm is
outside this analysis. A published team-season BPM may not mature until the season
ends, even when the player's last appearance was earlier.
[BPM methodology](https://www.basketball-reference.com/about/bpm2.html).
Stint-level joins validate games/minutes against team-season records; they do not
create independent window estimates. Repeated same-team visits are combined in
the team-season table and must not be assigned to either visit individually.

WS/48 allocates estimated team wins; its team dependence differs from individual
box-score production. [Win Shares methodology](https://www.basketball-reference.com/about/ws.html).
Cached impact ratings are model-derived annual estimates; DARKO-style projections
are forecasts, not realized outcome labels. Their version/provenance requires care:
the cached BPM and BRef BPM correlate only 0.751 among 5,280 comparable records
with at least 500 minutes. Do not substitute one for the other.
[Producer methodology](https://hoopr.sportsdataverse.org/articles/nba-player-impact-model.html).
True on/off possession rates and lineup-adjusted short-window labels are not
available in the inspected files; raw plus/minus cannot substitute for them.

## Reliability and evaluation period

These are descriptive repeatability checks, not predictive accuracy or causal
validation. Primary moves with complete outcomes are counted without requiring
the earlier project's 40-game feature history.

| First N appearances | Complete labels, seasons may cross | Initial destination-team-season labels | Median initial-season calendar days | Adjacent-block GS/36 correlation on common same-season sample |
| --- | ---: | ---: | ---: | ---: |
| 15 | 1,579 | 1,488 | 35 | 0.685 |
| **20** | **1,434** | **1,300** | **46** | **0.755** |
| 30 | 1,162 | 911 | 70 | 0.802 |

The last column compares nonoverlapping first/second N-appearance blocks on the
same 413 moves with 60 same-season appearances. These are selected long-staying
survivors, not independent observations or representative of short stints. The
broader same-season 20+20 sample has 735 moves and correlation 0.719. On the common
413 moves, plus/minus/36 correlation at 20 appearances is only 0.361.
These repeatability samples describe season-contained play; initial-arrival-season
eligibility is separately counted in the table. Fifteen 20-appearance windows are
contained in one season but follow a debut deferred beyond the initial team season.

Across all 1,434 complete 20-appearance windows, GS/36 has mean 11.56, SD 3.71,
median 11.33 and 1st–99th percentiles 4.06–21.78; median exposure is 403 minutes.
There are 139 windows below 200 total minutes: SD 4.42 versus 3.54 above 400,
with different role/case mix as well as different precision. Individual-game
per-36 extremes are -1,728 to 4,320 at tiny minute totals, illustrating why ratios
must be aggregated before normalization. Negative scores remain valid.

GS/36 remains scoring-led: its correlation with points/36 is 0.821, versus 0.242
with assists/36, 0.399 with rebounds/36 and 0.295 with steals+blocks/36. Scoring
and shooting terms average 8.15 of the mean 11.56 score. It is not a balanced
measure of every basketball contribution.

On 3,533 matched consecutive-season pairs (single-team seasons, at least 500
minutes in each), year-to-year correlations are GS/36 0.849, BRef BPM 0.767,
WS/48 0.706 and plus/minus/36 0.522. Same-season GS/36 and BPM correlate 0.881,
partly reflecting shared box-score inputs. BRef BPM below 100 minutes has SD
11.31 and range -81.4 to 242.2; at 500+ minutes SD is 2.69. Broad coverage does
not imply reliable tiny-sample estimates. Cached annual RAPM, adjusted RAPM and
SPM year-to-year correlations are 0.378, 0.301 and 0.654 on 4,530 500+-minute
pairs. These assess different constructs, not an interchangeable accuracy contest.

## Recommendation and unresolved limits

- **Primary:** aggregate GS/36 over the first **20 positive-minute regular-season
  destination appearances within the initial post-transition team season**,
  defined by the destination team's first regular-season game on/after the move.
  Censor at a subsequent known team change or season end; never pad incomplete
  windows or defer them into a later player-debut season. This provides 1,300
  measurable labels under current event rules; 1,237 have 40 earlier appearances.
  Mean GS/36 is 11.48, SD 3.64; median exposure is 410 minutes. Median time from
  transaction to label maturity is 137.5 days, versus 46 days from debut to game 20.
- **Why 20:** a reasonable repeatability/coverage compromise with a shorter roster
  horizon. Moving to 30 improves common-sample correlation by 0.047 but loses about
  30% of same-season labels and lengthens median elapsed time from 46 to 70 days.
  Keep 15 and 30 as descriptive robustness horizons, not additional primary targets.
- **Secondary:** report minutes/appearance and total minutes alongside production.
  Validated full destination-team-season BPM is useful as a separate long-horizon
  robustness benchmark for single uninterrupted spells with adequate exposure;
  it is not a 20-appearance outcome or independent proof of impact.
- **Avoid full-stint primary targets:** stint length depends on retention, injury
  and role, yields unequal horizons and can combine repeated visits in team-season
  summaries. Season summaries must not be treated as contract dates or
  fixed-window outcomes.
- **Selection and leakage:** completion conditions on playing and staying. Preserve
  noncompletion/exclusion flags and thin-minute strata; do not silently remove
  low-minute players after observing their outcomes. Lag predictors before the
  transaction; GS labels mature after the Nth game's box score, while annual
  advanced labels require completed source seasons. Purge immature labels at any
  future chronological split. Team-adjusted targets can mechanically favor models
  that include team context, without demonstrating complementary roster effects.
- **Resolve before modeling:** personal fouls/plus-minus are absent from tracked
  player-game CSVs and currently require the existing ignored local RDS cache. A
  clean clone cannot reproduce exact GS without that cache; decide shared access
  before modeling. Same-season windows can still span 287 days (COVID/injury gaps),
  so freeze a long-gap/roster-timing policy. Observed appearance spells and existing
  transaction censoring are not a complete contract/waiver history.
- **Hypothetical destinations:** a future model could estimate conditional expected
  production for a specified roster. There is no observed label for an unrealized
  move, and individual production does not identify marginal wins, replacement
  value, availability or causal fit. If those are required as ground truth, the
  available targets are insufficient; do not rename GS as complete player value.

Only `README.md` and one analysis script are new. Run
`Rscript roster_aware_player_valuation/target_evaluation.R`, or source it and call
`audit <- run_target_evaluation()`. Everything remains in memory; the script reads
existing CSVs/caches, reuses event preprocessing, and never downloads or loads a
prediction model. Prior comparable-player files are unchanged. the performance target evaluation stops here;
roster features and predictive modeling are not authorized or implemented.

## historical roster-context features

**Result:** nine descriptive features are constructible, but these are primarily
**rotation-history proxies, not verified contractual rosters**. In-season evidence
is substantially stronger than offseason membership evidence. the performance target evaluation target
and its 1,300-outcome cohort are unchanged; no predictive model is fitted.

### Reconstruction and point-in-time rules

`roster_features.R` reuses the existing CSV loader, validated trade routes and
transition/censoring logic. A daily association ledger combines positive-minute
appearances, signings, waivers, waiver claims and contract conversions. It also
uses **89,450 existing regular-season nonparticipant box-score listings** from
the local RDS cache, including DNP/rest/injury comments. These establish dated
association evidence without becoming performance observations or injury forecasts.
Explicit departures supersede older rotation appearances; inconsistent routes or
unorderable same-day records are flagged rather than resolved using future games.

Membership labels describe evidence, not calibrated probabilities:

- **`confirmed_record`:** a documented positive association in the current
  regular-season cycle without a later observed departure. This confirms the
  record, not the completeness of the contract/transaction history.
- **`likely`:** an association reaffirmed by a current-cycle appearance or
  nonparticipant listing, without sufficiently recent acquisition evidence.
- **`uncertain`:** prior-season carryovers or conflicting/ambiguous associations.
  Expiration, retirement and all absences cannot be resolved from these sources.

Inactive and unresolved legacy associations remain identifiable instead of being
declared departed because they stopped playing. Only positive historical minute
loads enter the rotation summaries. Consequently, the returned inventory has
**17–64 candidate associations**, while **8–24** have positive historical load;
neither number is an audited active-roster count. Old unresolved associations
accumulate over time, so the full inventory is unsuitable as a roster-size feature.

All game statistics and ordinary membership evidence precede the evaluation date.
The incoming player is always excluded. For an actual focal trade, its documented
same-day package supplies known departures/co-arrivals as **announced scenario
conditions**; their statistics still precede the date. Other same-day transactions
are not pooled. Optional departing IDs are explicitly caller-supplied assumptions.
Partial packages are flagged. Hypothetical combinations use the same historical
filters and do not borrow their eventual outcomes or subsequent roster changes.

### Nine candidate summaries

Individual skill profiles aggregate the last 40 positive-minute appearances;
at least 20 are required for skill summaries/gaps. Weights use actual minutes per
game over the previous 40 destination-team games, including nonappearances in the
denominator. A documented/recently listed new arrival with no destination minutes
can carry its historical source-team load, with a flag. This is **historical load,
not a forecast of future minutes**. Skill weights normalize over adequately profiled
members; coverage and unknown-member counts are returned, without inventing skills.

| Feature | Calculation and intended interpretation |
| --- | --- |
| `roster_ast36` | Minute-weighted historical assists/36; represented playmaking production |
| `roster_3pm36` | Weighted made threes/36; represented shooting production, not pure accuracy |
| `roster_reb36` | Weighted offensive plus defensive rebounds/36; represented rebounding |
| `assist_gap` | Incoming assists/36 minus roster mean; relative playmaking profile |
| `three_point_gap` | Incoming made threes/36 minus roster mean; relative shooting profile |
| `rebound_gap` | Incoming rebounds/36 minus roster mean; relative rebounding profile |
| `effective_rotation_depth` | `1 / sum(minute_share^2)` across positive historical loads; concentration/depth proxy |
| `similar_activity_minutes_share` | Weighted overlap between incoming/member assist, 3PA and rebound count shares; continuous activity-mix overlap |
| `documented_departure_minutes_share` | Historical destination minutes of named/known package departures divided by observed team minutes; known vacated load |

Activity overlap sums the minimum of the two players' shares in each of the three
event categories. It uses no learned archetypes, positional labels or value weights;
similar activity mixes need not imply identical roles. Departure share is zero when
no departure is specified/known, not proof of zero opportunity. No feature assumes
that a larger skill gap or less overlap improves performance. Overall quality/BPM,
future injury availability and predicted free minutes are deliberately not added.

The three gaps are **algebraically redundant** when corresponding incoming rates
and roster means are also model inputs. Keep them as descriptive comparisons or
an alternative parameterization; do not fit all three terms together. The remaining
six summaries form a nonredundant starting context set. No pair of the nine returned
summaries has absolute empirical correlation above 0.90, which does not remove
this algebraic issue.

### Coverage and reliability

| Transition timing | the performance target evaluation outcomes | All nine summaries numeric | Median uncertain historical load | Median positive-load members |
| --- | ---: | ---: | ---: | ---: |
| In-season | 378 | 361 | 0% | 16 |
| Offseason | 922 | 905 | 87.0% | 15 |
| Total | 1,300 | 1,266 | — | — |

The 34 incomplete rows lack 20 prior incoming-player appearances; their gaps and
activity overlap remain missing. Roster skill means and historical depth are
numerically available for all 1,300. Numeric availability is not roster certainty.
There are 285 lower-uncertainty in-season proxies, **277 with all nine summaries**;
93 in-season cases still carry uncertain positive minute weight. Every offseason
case has some uncertain historical load. Median confirmed-record/likely/uncertain
association counts are 10/6/23 in-season and 3/0/33 offseason.

Feature-bearing members have a median 40 prior appearances. Median adequately
profiled load coverage is 99.3% in-season and 99.6% offseason; overall coverage
ranges 88.0–100%. Unknown zero-load arrivals are separately flagged, so that ratio
must not be read as coverage of the full future roster. Median active-profile age
is 2 days in-season versus 89 days offseason. Historical source loads are carried
in 229 in-season and 605 offseason snapshots, exposing turnover rather than hiding it.

Across initial destination seasons 2016–2026, numeric coverage is 95.2–99.2%, with
2024 and 2026 near the lower end. There is no wholesale feature-availability failure
in one season, but unresolved association inventories grow from a median 29 in
2016 to 49 in 2026. The returned `by_season` table exposes this confidence problem.

Changing the team-minute lookback from 40 to 20 games gives correlations of
0.962/0.985/0.948 for roster assists/threes/rebounds; median absolute changes are
0.079/0.041/0.100 per 36. Effective depth is less stable (correlation 0.891, median
change 0.42); activity overlap correlation is 0.995. These are lookback-sensitivity
checks with fixed skill profiles, not proof of correct membership or future rotations.

The ledger removes **5,108 stale recent-rotation-member occurrences** across
snapshots, in addition to focal/package exclusions; these are not distinct players.
There are 429 source-wide reactivation/chronology conflicts requiring review, often
consistent with missing intervening records rather than proven source errors.
Carried/retained historical loads range 121–312 minutes per game and exceed the
observed team total in **185 snapshots** (29 in-season, 156 offseason). They are
flagged, not forced into a feasible allocation. Normalized skill means remain
descriptive; opportunity interpretations need particular caution.

Only **three** cases pass the deliberately stringent `conservative_screen`: all
nine values, in-season, no uncertain load, complete 20-game skill support for all
weighted members, no ambiguous inventory members or unprofiled documented arrivals,
no overbooked load, complete focal package and transaction coverage. This stress
screen is **not a viable modeling cohort or proof of contractual completeness**;
it illustrates why claiming fully reconstructed rosters would be unjustified.

### Reuse and recommended interaction experiment

Source the script, call `inputs <- prepare_roster_inputs()`, then
`snapshot <- roster_features(inputs, player_id, destination_team_id, evaluation_date,
departing_player_id=integer())`. It returns named features, members/confidence,
dated inactivity evidence, source/profile dates and availability/uncertainty flags.
`audit <- run_roster_feature_audit(inputs)` returns the in-memory historical table
in `audit$features`, member snapshots, sensitivity results and seasonal diagnostics.
The CLI entry point runs the same audit. Label dates/arrival-season fields in the
table are cohort metadata, **not predictors**; select inputs by `roster_feature_names()`.

The infrastructure is suitable for an explicitly **rotation-proxy** experiment,
not unqualified full-roster valuation. If the player-roster interaction experiment is authorized, first predeclare
a common in-season cohort, inspect partial packages/overbooked loads/thin histories,
and compare baseline/context models on identical observations. Do not use the
three-case stress screen as a modeling sample, or treat all 1,266 numeric rows as
equally trustworthy. Gaps require the parameterization choice described above.

Additional data is not essential for that restricted proxy experiment. **Dated
roster/contract-status coverage is essential for dependable offseason reconstruction
across the full cohort**; continuous injury/availability histories would also be
needed for actual opportunity claims. Existing DNP comments are only dated snapshots.
The ignored local source cache must remain accessible for reproducibility. No new
data was collected. the performance target evaluation code and all previous comparable-player files passed
unchanged-hash checks. Synthetic and full-cohort checks passed for incoming/duplicate
exclusion, actual waivers/nonparticipants, package/scenario isolation, date guards,
feature bounds and invariance to future records/statistics. No models were loaded,
trained or evaluated. the historical roster-context audit stops here.

## extension: on/off context audit

**Conclusion:** the local data does not support reconstructing the full set of
player-off-court offensive, defensive and net ratings before each transaction.
A much narrower **whole-game absence-only proxy** is measurable, but is sparse,
selective and not a substitute for all off-court possessions. No model or new
feature pipeline is implemented; all calculations were in memory and only this
README was updated. the performance target evaluation/1B code and prior research are unchanged.

### What is actually available

All six cache families were inspected across 17 seasons (2010–2026), alongside
the five CSV datasets and saved-model schemas. There are no cached substitution
logs, lineup stints, possession-by-lineup records or date-filterable player-on/off
tables. Thus no season has a verified local **full off-court possession panel**.

The player-master cache has annual `adv_off_rating`, `adv_def_rating`,
`adv_net_rating` and `adv_poss`. Here "off" denotes offense, not off the court.
These are completed-season player-associated statistics, sometimes pooled across
teams; they cannot supply a pre-transaction prefix during that season. Prior-season
values may be temporally eligible offseason, but still do not supply the missing
player-off split. The impact cache's `off_poss`/`def_poss` are offensive/defensive
exposures, not off-court samples; annual RAPM coefficients do not reconstruct
their underlying lineups or possessions.

Raw game minutes and plus/minus identify neither the team/off-opponent points nor
the offensive/defensive possessions during the player's bench intervals. Subtracting
minutes or allocating estimated team possessions proportionally to minutes would
not establish valid off-court ratings. For the 254 clean single-outgoing observations
below, identifiable off-time **within games the outgoing player played** has median
570 minutes, but its possession/outcome allocation remains unavailable.

Twenty-five of those observations have no positive-minute destination appearances
in the prior 40 games. Ordinary team history already occurred without that player;
it is not additional evidence about removing an established on-court contribution.

### Outgoing-player linkage and measurable coverage

The audit retains the unchanged 1,300 incoming-player transition observations.
Outgoing candidates come only from validated focal-package records leaving the
destination. Signings are not artificially paired with nearby departures. A known
counterparty is not necessarily a role-equivalent replacement.

| Linkage in the target cohort | Incoming-player observations |
| --- | ---: |
| At least one known outgoing player | 508 |
| Exactly one known outgoing | 277 |
| Exactly one, package not flagged partial | 254 |
| Multiple known outgoing players | 231 |
| No linked NBA-player outgoing | 792 |

The last row includes all 687 signings and 105 trades with no linked outgoing
NBA player. The 508 linked observations span 254 distinct transaction groups and
413 destination-team/group routes; these units must not be confused. Among the
254 single-outgoing, nonpartial observations, there are 221 distinct outgoing-player/
team/date panels. Only 145 also have exactly one incoming player on that team's
side of the deal; co-arrivals further limit the replacement interpretation.

For the absence proxy, use the destination's last 40 regular-season games **strictly
before** the move. Retain only games in which the outgoing player is explicitly
listed as a nonparticipant, with no recorded minutes or scoring/shot production. The inspected
89,450 listings meet these checks. This avoids treating unlisted pre-acquisition
games as evidence of on-roster absence. No future appearances/transactions or
completed-season ratings enter the calculation.

Proxy ORtg is `100*sum(team_points)/sum(possessions_est)` over those games; DRtg
uses opponent points and NetRtg is their difference. These use the existing
**estimated full-game possessions**, not measured bench-interval possessions.
No qualifying game means missing, not zero. For multiple departures, use games
where **all** known outgoing players were nonparticipants; individual off estimates
cannot be averaged into joint-off context.

| Nonpartial-package observations | Eligible observations | Any joint absence game | At least 5 | At least 10 |
| --- | ---: | ---: | ---: | ---: |
| Single known outgoing | 254 | 162 | 64 | 36 |
| Multiple known outgoing | 193 | 41 | 11 | 4 |
| Total | 447 | 203 | 75 | 40 |

The five-game threshold is a descriptive exposure band, not proof of reliability.
Its 75 observations represent **70 distinct destination-team/package contexts**,
only 5.8% of the cohort. Single-outgoing cases contribute 59 distinct panels at
five games and 34 at ten. In genuinely one-in/one-out destination-side deals,
only 45 observations have five absence games and 29 have ten.

### Reliability versus existing roster proxies

Single-outgoing observations have median **one** documented absence game in the
40-game lookback; the upper quartile is 4.75 games. Of the 64 with at least five,
median estimated exposure is 1,016 possessions (range 481–3,752). Median proxy
ORtg/DRtg are 109.00/110.19; NetRtg ranges -20.95 to +12.20. Small samples, differing
opponents and rest/injury selection are substantial limitations.

Splitting the pre-transaction lookback into adjacent 20-team-game blocks leaves
only 33 unique single-outgoing panels with at least three absence games in each.
Their net-rating correlation is **0.327**, with median absolute change **4.30**
points/100 estimated possessions. Only 17 incoming observations have five absence
games in each block. These are descriptive, dependent samples, not predictive
validation. Five-game single-outgoing coverage is only 2–9 observations per initial
destination season from 2016–2026.

The historical roster-context audit has 1,266 complete numeric roster summaries and 277 complete lower-uncertainty
in-season proxies, versus just 64 single-outgoing five-game absence observations
(all 64 also have numeric roster features). Adding multi-outgoing intersections
raises possible absence coverage only to 75 before further quality filters. This
does **not** establish a better-supported broad alternative. The roster lookback
sensitivity correlations and the absence split-window correlation measure different
things and are not an interchangeable reliability ranking.

Historical lineups without X are selected by substitutions, injuries, rest,
opponents and game state. Whole-game absences are an even more selective subset.
Other teammates may subsequently depart, and offseason roster turnover remains
unresolved. Permanently replacing X changes minutes, usage and combinations;
observed off-X performance is **not** the expected effect of that replacement.

### Recommendation before the next modeling analysis

Do not add synthetic on/off columns to the full historical table. A minimal
currently supported context set is the three roster skill means (assists, made
threes, rebounds per 36) plus documented departing-minute share, with the existing
membership/history flags. If overall team strength is needed as a control, ordinary
pre-transition team ORtg and DRtg can be added explicitly as **whole-team** measures,
not relabelled as player-off ratings. Retain the historical roster-context audit's restrictions and common-cohort
comparison requirements; uncertainty is not repaired by calling a summary on/off.

Genuine off-context outcomes and roster skills are conceptually complementary,
but predictive usefulness cannot be established without a later authorized model
comparison. If proper dated off-court data becomes available, a small candidate
hybrid would be **off ORtg, off DRtg, and the three roster skill means**, with
off possessions/minutes, sample age and membership quality as reliability metadata.
Report NetRtg rather than adding it as a third independent rating predictor.

**An adequately supported full off-court-based model is not feasible with the
current local inputs alone.** It requires dated on/off splits or lineup/possession
stints with player IDs, timestamps, points and possessions, aggregatable before
each cutoff and jointly for multi-player departures. New full-season snapshots
containing post-move games would not solve that requirement. The absence-only proxy
is feasible without collecting data, but is suitable only for a clearly labelled,
small descriptive/exploratory subset—not a replacement for that missing dataset.
No data was collected, scripts or exports created, or models trained/evaluated.

## player and roster interaction models

**Result:** retain player-only ridge baseline A. Roster main effects (B) and
interactions (C) did not improve the primary comparison. The reused historical
test period is exploratory.

### Cohort and chronological evaluation

The unchanged target is `36 * sum(Game Score) / sum(minutes)` over the first
20 positive-minute regular-season appearances in the initial destination-team
season, with the existing transaction censoring. Of 2,171 verified-trade/signing
candidates, 737 lack 20 censored appearances; 1,434 complete a window, and 1,300
complete it in the initial destination season. Incomplete outcomes are excluded,
never assigned zero. Game-level rates are not averaged.

Quality rules were fixed before inspecting model errors. Starting with 378
in-season observations, eligibility falls to 285 lower-uncertainty proxies,
273 with 40 prior player appearances and finite required player inputs, 264 with
at least 95% of positive roster load covered by skill profiles, 235 without
partial packages, 215 without overbooked loads, and **212** after excluding
unprofiled package co-arrivals. All remaining observations have measured roster
skill means and no active membership conflicts. This uses neither all-nine-feature
completeness nor the three-observation stress screen. There are 173 trades and
39 signings in the final primary cohort.

| Partition | Primary observations | Rule |
| --- | ---: | --- |
| Inner training | 83 | Outcome fully observed before 2020-07-01 |
| Validation | 66 | Prediction on/after 2020-07-01; outcome before 2023-07-01 |
| Purged from inner comparison | 3 | Pre-July-2020 moves with August-2020 target completion |
| Test | 60 | Prediction on/after 2023-07-01 |
| Final development refit | 152 | All primary labels mature before 2023-07-01 |

The three boundary cases enter only the final refit, after maturity. No target
crosses the final training/test boundary. Test moves run from 2023-12-30 to
2026-02-23; outcomes end 2026-04-05. All models share fitting/validation/test rows.
The fixed ridge grid is `0.01, 0.1, 1, 10, 100`; validation MAE selects **0.1
for A, B and C** (MAE 2.214/2.140/2.142). Final models are frozen before test
prediction. History through April 2026 was examined in previous analyses.

### Exact model inputs

- **A, eight player inputs:** previous GS/36, points/36, true shooting
  (`sum(PTS)/(2*sum(FGA + 0.44*FTA))`), assists/36, made threes/36,
  rebounds/36, minutes per appearance, and last observed season-profile age.
  Statistics use the last 40 positive-minute appearances strictly before the
  prediction date; age is coarse annual bio metadata, not exact birthday age.
- **B:** A plus `roster_ast36`, `roster_3pm36`, `roster_reb36`, and
  `documented_departure_minutes_share` from the existing roster function.
  Unlinked/partial departure information is missing, with a `departure_unknown`
  handling indicator: 13 design columns total. There are 158 known positive
  package loads, 15 known zero observed
  package loads, and 39 unknown cases in the primary cohort; test counts are
  48, 5 and 7. Zero means zero *documented historical package load*, not proof
  of no other departures or no future role change.
- **C:** B plus exactly player AST/36 x roster AST/36, player 3PM/36 x roster
  3PM/36, and player REB/36 x roster REB/36: 16 design columns total.

Medians, means, standard deviations and coefficients are learned only from the
relevant fitting rows, then frozen. Unknown departure shares receive the fitting
median and retain the indicator. C constructs products **after** centering/scaling
their inputs, then scales the products on fitting rows as well. No gap variables,
on/off metrics, additional interactions or clipping of negative GS predictions
are used. Player statistics and roster role weights precede each prediction;
only the focal announced package supplies same-day membership facts.

### Primary test results

Bias is prediction minus actual; all metrics are in GS/36 units.

| Model | Test N | MAE | RMSE | Bias |
| --- | ---: | ---: | ---: | ---: |
| Historical GS/36 carry-forward | 60 | 2.267 | 2.777 | +0.075 |
| A: player baseline | 60 | **2.101** | **2.508** | +0.026 |
| B: player + roster | 60 | 2.230 | 2.669 | -0.404 |
| C: player x roster | 60 | 2.217 | 2.673 | -0.461 |

A reduces MAE by 0.166 (7.31%) and RMSE by 0.270 (9.72%) versus carry-forward.
B increases MAE/RMSE by 6.14%/6.45% versus A; C increases them by 5.53%/6.58%.
Relative to B, C reduces MAE by only 0.0128 (0.58%) and increases RMSE by 0.0032
(0.12%). This is no demonstrated predictive improvement from interactions.

Paired intervals use 1,000 bootstrap draws of components connected by shared
players **or** packages: 37 components, largest size four, across 58 players.
Positive gain means lower error. Intervals condition on fitted models and omit
training-sample and feature-reconstruction uncertainty.

| Comparison | MAE gain [95% interval] | RMSE gain [95% interval] |
| --- | ---: | ---: |
| A versus carry-forward | 0.166 [-0.240, 0.609] | 0.270 [-0.194, 0.721] |
| B versus A | -0.129 [-0.326, 0.054] | -0.162 [-0.352, 0.032] |
| C versus A | -0.116 [-0.334, 0.115] | -0.165 [-0.387, 0.080] |
| C versus B | 0.013 [-0.106, 0.133] | -0.003 [-0.123, 0.119] |

B improves absolute error on 26/60 cases versus A; C improves on 25/60 versus
A and 27/60 versus B. C-versus-B median MAE gain is -0.018; deleting the five
largest absolute paired changes changes its mean gain to -0.0035. The small
average improvement is not consistent across observations. Descriptively, the
27 C-versus-B improvements have median player AST/3PM/REB rates of
3.03/1.60/5.57 versus 3.72/2.37/4.48 for the other 33. These are post hoc
descriptions, not a validated profile rule or subgroup test.

### Interpretation and actual examples

| Interaction | Coefficient per standardized product | Mean absolute test contribution |
| --- | ---: | ---: |
| Player assists x roster assists | -0.268 | 0.272 |
| Player made threes x roster made threes | +0.127 | 0.132 |
| Player rebounds x roster rebounds | -0.127 | 0.055 |

Assists dominate C's interaction component. Coefficients are conditional
associations, not causal skill effects or instructions to fill roster weaknesses.
Term contributions do not equal C-minus-B predictions because main effects are
also refit. Moving one roster mean from its development 10th to 90th percentile,
holding other test inputs fixed, changes C predictions by median -1.443 GS/36
for assists, +0.950 for threes and +0.026 for rebounds. These artificial contrasts
can break observed feature correlations and demonstrate sensitivity, not benefit.

| Illustrative move | A | B | C | Actual GS/36 |
| --- | ---: | ---: | ---: | ---: |
| Walter Clayton Jr., Utah to Memphis, 2026-02-03 | 12.260 | 11.030 | 10.215 | 9.627 |
| Caris LeVert, Cleveland to Atlanta, 2025-02-06 | 12.664 | 11.309 | 10.702 | 14.767 |

- **Clayton, improved:** prior GS/PTS/AST/3PM/REB per 36 were
  10.77/13.56/6.41/1.94/3.63, TS 0.541, minutes/appearance 18.12, age 23.
  Roster AST/3PM/REB per 36 were 4.38/2.00/6.50, with documented departure
  share 0.315. The lower roster-model predictions move toward the actual rate.
- **LeVert, worsened:** prior rates were 13.78/15.85/5.52/2.37/4.32,
  TS 0.581, minutes/appearance 23.96, age 30. Roster rates were
  4.48/1.88/6.88, departure share 0.104. Lower B/C predictions move away from
  the actual rate. Both examples were selected after evaluation as the largest
  improvement/deterioration of C versus A, not as representative success cases.

### Exploratory sensitivity and limitations

The frozen primary models and transforms were applied to other test-period
observations with 40 player appearances and measured roster skill means, without
refitting or retuning. Of 59 broader in-season test labels, 49 are predictable;
of 213 offseason labels, 201 are predictable.

| Sensitivity cohort | Model | N | MAE | RMSE | Bias |
| --- | --- | ---: | ---: | ---: | ---: |
| Broader in-season | Carry-forward | 49 | 2.308 | 3.075 | -0.537 |
| Broader in-season | A | 49 | 2.311 | 2.864 | -0.474 |
| Broader in-season | B | 49 | 2.326 | 2.935 | -0.686 |
| Broader in-season | C | 49 | 2.307 | 2.922 | -0.664 |
| Offseason | Carry-forward | 201 | 2.586 | 3.337 | +0.762 |
| Offseason | A | 201 | 2.373 | 3.113 | +0.464 |
| Offseason | B | 201 | 2.433 | 3.191 | +0.359 |
| Offseason | C | 201 | 2.492 | 3.241 | +0.429 |

Roster membership/weights remain proxies; departure share does not guarantee
future minutes. Completion selection means conditional performance predictions,
not availability forecasts. The small, selective primary test has varying
exposure (152.6-727.6 minutes; median 438.2). Players can recur across periods,
so this tests future moves rather than entirely unseen players. Packages and
opponents introduce dependence; retrospective transition validation is not a
live feed. Box-score production is not causal impact or marginal team value.

**Next experiment recommendation:** preserve A as the simple reference and retain the
negative B/C result. Seek genuinely later evaluation data before claiming a
generalizable improvement; do not add interactions in response to this test.

Implementation adds only `model_evaluation.R`. `target_evaluation.R` gains
optional `include_games` and `transition_inputs` arguments to reuse its exact
Game Score processing; its default audit behavior remains unchanged.
`roster_features.R` and all earlier comparable-player files passed unchanged-hash
checks. Shared-row/maturity checks, all 1,300 target aggregates, missing-versus-zero
handling, future-outcome/predictor perturbations and prediction-date guards passed.
No new data, exports, saved fits or trade-system components were created.

The archived `model_evaluation.R` implementation returned in-memory fitted
`models`, `predictions`, `metrics`, feature specifications, preprocessing, tuning,
uncertainty, interpretations and sensitivities. Its prediction helper checked dates;
untuned `inner_models` require explicit predeclared lambdas. the player-roster interaction experiment stops here.

## full historical player-context windows

**Finding:** expanding training to 11,663 mature windows reveals a modest
roster-context signal for general player forecasts. Acquisition improvements are
smaller and uncertain. Interactions add essentially no general accuracy beyond
roster main effects; their acquisition benefit is not established. the player-roster interaction experiment's
negative result and all earlier code/results above remain unchanged.

### Observation construction and audit

Every uninterrupted player-team-season is divided into consecutive 20-appearance
blocks. Known trades (including questionable trade dates), releases and
team-changing signings split episodes, including moves without an intervening
appearance. Prediction is at the start of the first game's date, using no
same-day statistics. The target remains `36*sum(Game Score)/sum(minutes)`;
negative scores are valid. Labels cannot cross a team-season or movement
boundary, and a player's appearance belongs to only one scheduled outcome block.
Past features may cross seasons; 40 strictly earlier positive-minute appearances
are required. Partial blocks have missing outcomes, not zero performance.

| Audit item | Count |
| --- | ---: |
| Scheduled blocks across 429,168 positive-minute appearances | 26,608 |
| Incomplete blocks | 9,582 |
| Complete 20-appearance blocks | 17,026 |
| Complete blocks lacking 40 earlier appearances | 2,698 |
| Eligible player-context observations | **14,328** |
| Unique players / player-team seasons | **1,201 / 6,481** |
| Windows following a previous appearance on the same team | 12,336 |
| First blocks after documented moves | 1,246 |
| Windows in segments initiated by documented moves | 2,440 |
| Eligible the performance target evaluation acquisition labels | 1,237 of 1,300 |

Coverage spans all 17 seasons, 2009-10 through 2025-26; eligible prediction dates
are 2010-01-14 through 2026-03-08. Players contribute median nine windows
(IQR 3-18, maximum 53); the largest player share is 0.37%. Player-team seasons
contribute median two and at most four windows. The straightforward comparison
uses equal observation weights: no individual or player-season dominates, though
86.1% of windows follow a same-team appearance. This does not make the sample
acquisition-balanced; acquisition evaluation remains separate.

Material change is defined before model evaluation as an absolute change of at
least 0.5 roster AST/36, 0.3 made threes/36, 0.75 REB/36, one effective rotation
player, or 20% total-variation turnover in normalized historical minute weights.
The reference is the earlier eligible window in the same player-team season;
change summaries are diagnostics, not extra fitted features. There are **4,931
material**, 2,916 stable and 6,481 unclassified windows: **34.4% of all windows,
62.8% of the 7,847 comparable windows**. First windows are not called stable.
Median absolute changes are 0.179 AST/36, 0.101 threes/36, 0.219 REB/36,
0.745 rotation players and 19.4% rotation turnover. The data contains substantial
within-team variation rather than duplicate contexts.

### Efficient context construction and reliability

The unchanged the historical roster-context audit roster function supplies membership/scenario rules.
Private indexed helpers use precomputed player rolling totals and team-minute
prefix sums; a shared team-date snapshot is then adjusted by removing the focal
player's weighted contributions. Focal announced packages retain the original
same-day exception; other statistics/events precede prediction. Explicit outgoing
players remain scenario assumptions in the existing roster API.

Twenty-four representative checks matched the original roster function before
the full calculation. The combined general/acquisition pass required **8,122
shared base snapshots** plus focal-package overrides, about 728 seconds in this
execution. It does not reconstruct
the roster separately for each player-window or repeatedly scan the full player
panel. Only one new script is used; all calculations stay in memory.

All four context inputs are numerically available in both eligible datasets,
but this does not imply reliable contractual rosters. General snapshots include
5,435 in-season proxies, 8,152 uncertain in-season proxies and 741 offseason-style
snapshots (including opening-day snapshots with only prior-season evidence).
Only **5,199/14,328 (36.3%)** pass the higher-confidence proxy screen: in-season,
no uncertain/ambiguous positive load, at least 95% profiled load, no partial package,
overbooking, active conflicts or unprofiled package co-arrivals. None are dropped
from the expanded experiment for failing this screen.

Median profiled load coverage is 99.37% (minimum 78.97%). Median active profile
age is three days, but its upper quartile is 189 days; 443 loads are overbooked
and four packages partial. Only 9,613 general windows fall within transaction-feed
coverage beginning in 2015; earlier affiliation relies on dated appearances/DNP
records. Uncovered move counts remain unknown. Same-team renewals/conversions
are not counted as arrivals. Comparable covered windows contain 1,877 cases with
documented teammate arrivals and 2,134 with departures. Rotation histories are
proxies for changing roles/absences, not observed injury shocks or future minutes.

### Models and chronological design

- **A:** the same eight player inputs as the player-roster interaction experiment: previous GS/36, points/36,
  TS, AST/36, made threes/36, REB/36, minutes/appearance and last observed annual
  profile age, from the last 40 strictly earlier appearances.
- **B:** A plus roster AST/36, made threes/36, REB/36 and effective rotation
  depth. This fourth context input differs from the player-roster interaction experiment's departure share.
- **C:** B plus the three matched player x roster AST, three-point and rebound
  products. Inputs are standardized before multiplication; products are also
  standardized on fitting rows. There are 8/12/15 varying design columns.

All imputations/scales use fitting rows only. Missing context is retained and
median-imputed; missingness indicators are created only for inputs missing in
fitting data (none in this run). Uncertainty, recency, load coverage and documented
changes remain diagnostics. No extra quality controls, weights, interactions or
test-driven specification searches were added.

| Dataset | Inner train | Validation | Boundary-purged | Test |
| --- | ---: | ---: | ---: | ---: |
| General windows | 9,080 | 2,511 | 72 | 2,665 |
| Acquisition ledger | 581 | 330 | 16 | 310 |

Only general windows fit models. Inner training labels mature before 2020-07-01;
validation predictions are on/after that date with labels mature before
2023-07-01. General validation MAE selects lambda from the fixed
`0.01, 0.1, 1, 10, 100` grid: **0.01 for A/B/C**. Acquisition validation metrics
are reported but do not select specifications. Final refitting uses all **11,663**
general labels mature before 2023-07-01, including the now-mature inner boundary
cases: 76.7 times the player-roster interaction experiment's 152 development rows. Coefficients/transforms are
frozen for predictions on/after July 2023. No random row split is used.

Interval joins verify **zero** training-label overlap with acquisition validation
or test outcomes. The two held-out evaluations share 310 overlapping label pairs;
their results are separate, not independent studies or pooled observations.
The extensively examined 2023-26 period remains exploratory.

### General and acquisition results

Bias is prediction minus actual, in GS/36 units.

| Model | Evaluation | N | MAE | RMSE | Bias |
| --- | --- | ---: | ---: | ---: | ---: |
| Carry-forward | General | 2,665 | 2.014 | 2.569 | +0.005 |
| A | General | 2,665 | 1.970 | 2.507 | -0.524 |
| B | General | 2,665 | 1.932 | **2.461** | -0.259 |
| C | General | 2,665 | **1.932** | 2.470 | -0.325 |
| Carry-forward | Acquisitions | 310 | 2.480 | 3.195 | +0.424 |
| A | Acquisitions | 310 | 2.245 | 2.935 | -0.052 |
| B | Acquisitions | 310 | 2.229 | 2.917 | +0.210 |
| C | Acquisitions | 310 | **2.196** | **2.887** | +0.128 |

General B-versus-A MAE/RMSE reductions are **1.95%/1.84%**; C-versus-A reductions
are 1.96%/1.49%. C improves MAE over B by just 0.00032 and worsens RMSE by
0.00899. Acquisition B-versus-A reductions are **0.72%/0.59%**; C-versus-A
reductions are **2.19%/1.63%**. C-versus-B acquisition gains are 0.0330 MAE
(1.48%) and 0.0307 RMSE (1.05%).

Approximate paired 95% intervals use 1,000 multiway cluster-weight bootstrap
draws, independently resampling players and team-seasons, plus packages for
acquisitions. General test has 531 players/90 team-seasons; acquisition test has
230 players/86 team-seasons and 230 package-or-individual groups. Unlinked
signings receive individual groups; they are not assigned a fictitious shared
package. Intervals condition on fitted models and omit training/reconstruction
uncertainty.

| Comparison | General MAE gain [interval] | Acquisition MAE gain [interval] |
| --- | ---: | ---: |
| B versus A | 0.0384 [0.0174, 0.0588] | 0.0161 [-0.0796, 0.1063] |
| C versus A | 0.0387 [0.0133, 0.0634] | 0.0492 [-0.0567, 0.1530] |
| C versus B | 0.0003 [-0.0163, 0.0156] | 0.0330 [-0.0352, 0.1046] |

General B-versus-A RMSE gain is 0.0462 [0.0241, 0.0668]. Every contextual
acquisition RMSE interval includes zero as well. Thus general context signal is
better supported than transfer to incoming players; interactions have no reliable
incremental evidence. Standardized-product C coefficients are -0.144 assists,
-0.086 threes and -0.056 rebounds. These are conditional associations, not causal
complementarity rules, player fit scores or effects on wins.

| Descriptive test stratum | N | A MAE | B MAE | C MAE |
| --- | ---: | ---: | ---: | ---: |
| General stable context | 578 | 1.825 | 1.751 | 1.753 |
| General materially changed | 840 | 1.898 | 1.832 | 1.835 |
| General unclassified | 1,247 | 2.086 | 2.083 | 2.080 |
| General higher confidence | 904 | 1.929 | 1.857 | 1.856 |
| General lower confidence | 1,761 | 1.991 | 1.970 | 1.971 |
| Acquisition in-season | 109 | 2.122 | 2.046 | 2.036 |
| Acquisition offseason | 201 | 2.311 | 2.328 | 2.282 |
| Acquisition higher confidence | 60 | 2.055 | 2.035 | 2.026 |
| Acquisition lower confidence | 250 | 2.290 | 2.275 | 2.236 |
| Verified trades | 172 | 2.135 | 2.100 | 2.059 |
| Confirmed signings | 138 | 2.381 | 2.389 | 2.366 |

Main-effect gains occur in stable and changed contexts; materially changed
contexts do not show a special interaction advantage. General context gains are
larger with higher-confidence proxies. Acquisition B deteriorates offseason and
for signings, while C's apparent improvements occur in both confidence strata.
Uncertainty can weaken signal but does not alone explain these differences;
quality, timing and player populations are confounded. Subgroups are descriptive,
without additional tuning or claims from multiple subgroup tests. Full RMSE,
bias and carry-forward metrics for each stratum are retained in R.

### Comparison with the interaction experiment and conclusion

On the **identical 60-case the player-roster interaction experiment test cohort**, with unchanged carry-forward
MAE/RMSE 2.267/2.777:

| Model | the player-roster interaction experiment MAE / RMSE | the full player-context experiment MAE / RMSE |
| --- | ---: | ---: |
| A | 2.101 / 2.508 | 2.055 / 2.604 |
| B | 2.230 / 2.669 | 2.035 / 2.589 |
| C | 2.217 / 2.673 | 2.026 / 2.553 |

A's MAE improves 2.2%, but RMSE worsens 3.8%: more data does not uniformly improve
player-only forecasting. B/C improve on this common cohort, but their context
specification also changes (rotation depth replaces departure share); this is
not an isolated training-size effect. The 310-case acquisition average must not
be directly compared with the player-roster interaction experiment's 60-case primary average.

The expanded dataset supports learning modest contextual associations, not yet
reliable acquisition-specific or causal player-team fit. Targets remain conditional
on completing 20 appearances; future injuries/roles are not known. Chronological
player recurrence, shared contexts, annual bio age, early missing movement coverage,
stale/offseason rotation weights and retrospective appearance-based scheduling
limit generalization. League-era drift, pace, opponents and endogenous role
selection can also explain contextual associations. Nonoverlapping outcomes
reduce duplication, not dependence.

**Recommendation:** retain A as the acquisition reference and B as the simplest
general context candidate; keep C experimental. Freeze these specifications and
seek genuinely later acquisition evaluation before increasing complexity or
claiming that estimated production changes measure marginal team value.

Only `player_context_model.R` was added and this README appended. the performance target evaluation/B/C
and earlier comparable files passed unchanged-hash checks. Aggregate labels,
team/season boundaries, unique outcome-game membership, shared fitting rows,
future-statistic/movement perturbations, train-only transforms/tuning, date guards
and acquisition overlap checks passed. No new data or exports were created.
`result <- run_player_context_model()` returns counts/audit, scheduled and eligible
windows, game membership, models/preprocessing, general/acquisition predictions,
metrics, subgroup metrics, tuning, uncertainty and feature metadata in memory.
The full player-context experiment stops here.

## opportunity and statistical role transitions

**Conclusion:** opportunity forecasts and statistical roles are useful research
components, but acquisition uncertainty remains poorly calibrated and destination
context does not reliably improve role probabilities. The combined performance
component was **not fitted**, because its pre-test advancement gates failed.
No improvement in GS/36 from predicted opportunity/roles has been established.

### Data, definitions and chronology

Reuses **14,328 nonoverlapping windows**, **1,201 players**, 6,481 player-team
seasons, all **17 seasons (2009-10 to 2025-26)** and 1,237 acquisition labels.
The full player-context experiment's GS/36 target and censoring are unchanged. Outcomes condition on
completing 20 positive-minute appearances; availability is not predicted.

Game minutes, FGA, FTA, turnovers, assists and three-point attempts are complete.
Annual NBA usage/assist percentages cover all seasons; touches/possession time
start in 2013-14. These annual snapshots cannot supply current-season prefixes.
Game position coverage is only 37-77%; finer shot locations and defensive
assignments are unavailable as consistent dated features.

The consistent usage approximation, in percentage points, is:

`100 * sum(FGA + 0.44*FTA + TOV) / sum((minutes / team_elapsed) * (team_FGA + 0.44*team_FTA + team_TOV))`

Assumes similar pace while on court. Annual NBA-usage correlation is 0.958-0.997,
MAE 0.52-0.79 points. Player minutes sum to five elapsed durations and finishing
shares to 0.991-1.000 of team totals. This checks box-score accounting, not exact
on-court possession conservation.

For a historical role load `m`, elapsed game duration `E` and usage fraction `u`,
minute share is `m/(5*E)` and finishing responsibility is `u*m/E`. Thus 25% usage
at 30/48 minutes implies about **15.6%** of team finishing responsibility. Raw
usage percentages are never summed across the roster.

Context excludes the focal player: remaining minutes/finishing demand,
activity-similar demand, rotation depth, roster skills and quality indicators.
Similarity uses assists, three-point attempts and rebounds. Fitting-only imputation
and missingness indicators retain uncertain cases; fields need 50 observed values.

A focal-only departing-load field had five general examples. The corrected common
measure uses documented pre-departure load since the previous 20 team games:
5,803 known general and 836 acquisition contexts. Returned players are excluded;
same-day facts require the focal package; uncovered/ambiguous histories stay
unknown. Zero means no documented load, not no vacancy. No load is automatically
inherited. This was a data-support correction; horizons were not test-searched.

Parallel Gaussian ridges use the full player-context experiment's eight player inputs plus historical usage
and three-point attempt share, with/without context. No realized future opportunity
is an input. Inner train/tune sizes are 9,080/1,590. The fixed lambda grid
`0.01, 0.1, 1, 10` selects **0.01** throughout. Final opportunity fits use
**10,742** labels mature before July 2022; **921** held-out 2022-23 windows
calibrate residual ranges/gates. Test starts July 2023; crossing labels are purged.
The previously inspected 2023-26 period remains exploratory.

### Opportunity results

Bias is prediction minus actual. Minutes are per positive-minute appearance;
usage errors are percentage points. Historical means carry forward the last
40 appearances. Comparisons within each cohort use identical observations.

| Minutes model | Cohort | N | MAE | RMSE | Bias | 80% coverage |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Carry-forward | General | 2,665 | 3.561 | 4.858 | +0.188 | 80.3% |
| Player only | General | 2,665 | 3.507 | 4.695 | +0.758 | 80.9% |
| Player + context | General | 2,665 | 3.491 | 4.648 | +0.505 | 80.9% |
| Carry-forward | Acquisitions | 310 | 5.071 | 6.535 | +0.220 | 66.8% |
| Player only | Acquisitions | 310 | 4.704 | 5.975 | +0.997 | 68.1% |
| Player + context | Acquisitions | 310 | 4.628 | 5.859 | +0.242 | 67.7% |

| Usage model | Cohort | N | MAE | RMSE | Bias | 80% coverage |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Carry-forward | General | 2,665 | 2.090 | 2.703 | +0.112 | 79.3% |
| Player only | General | 2,665 | 2.068 | 2.655 | +0.279 | 79.4% |
| Player + context | General | 2,665 | 2.016 | 2.593 | +0.119 | 78.8% |
| Carry-forward | Acquisitions | 310 | 2.905 | 3.727 | +0.647 | 68.4% |
| Player only | Acquisitions | 310 | 2.785 | 3.563 | +0.631 | 68.4% |
| Player + context | Acquisitions | 310 | 2.693 | 3.447 | +0.297 | 68.7% |

Context-versus-player MAE gains [95% intervals]: general minutes 0.016
[-0.030, 0.063], usage 0.052 [0.016, 0.090]; acquisition minutes 0.076
[-0.186, 0.353], usage 0.092 [-0.096, 0.264]. Only general usage is clearly positive.
Uses 1,000 player/team-season cluster-weight draws, adding acquisition packages;
training and reconstruction uncertainty are omitted.

Material-change context MAE is 3.090 minutes/1.936 usage points (N=840).
Acquisition MAE is 4.887/2.656 in-season (N=109), 4.487/2.713 offseason (N=201).
Ranges average 11.6 minutes/6.2 usage points wide but under-cover acquisitions.
Remaining demands exceed one team total in 795 contexts: flagged proxies,
not a jointly conserving allocation.

### Discovered roles and transition evidence

A diagonal Gaussian mixture uses usage, AST/36, 3PA/FGA, FTA/FGA, REB/36,
BLK/36 and STL/36; no points, GS, TS or minutes. Definitions/scaling use
**3,466 pre-July-2020 player-seasons**, each >=500 minutes, and freeze thereafter.
Of 4-8 candidates, four/six pass 5% minimum share, 0.70 stability and 0.60 maximum
normalized-entropy gates; six wins BIC. Stability is 0.761, entropy 0.175.

| Role | Descriptive profile | Annual hard N | Usage | AST/36 | 3PA/FGA | REB/36 | BLK/36 |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | Rebounding / possession finishing | 423 | 20.9 | 2.80 | 17.8% | 8.94 | 1.22 |
| 2 | Higher-usage playmaking | 598 | 22.8 | 5.61 | 29.4% | 4.77 | 0.40 |
| 3 | Perimeter playmaking | 687 | 19.9 | 4.50 | 38.5% | 3.44 | 0.20 |
| 4 | Mixed shooting / rebounding | 561 | 18.6 | 2.06 | 33.0% | 6.17 | 0.55 |
| 5 | Lower-usage perimeter shooting | 467 | 15.5 | 1.98 | 56.0% | 4.87 | 0.53 |
| 6 | Low-three rebounding / block-rate | 730 | 17.6 | 1.64 | 0.6% | 10.20 | 1.53 |

Names summarize fitted centroids, not permanent positions or defensive quality.
Role windows require >=400 prior and >=200 future minutes: 13,535 general/1,116
acquisition cases. Probabilities retain overlapping memberships and condition on
sufficient rotation exposure; they do not predict reaching that exposure.

Baseline: **10,207** mature pairs. Posterior-weighted, smoothed
`P(next-20 role | past-40 role)` follows (%). Effective N sums memberships;
integer hard counts are retained in R.

| Current role | Effective N | Next 1 | Next 2 | Next 3 | Next 4 | Next 5 | Next 6 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 1,518.7 | 68.6 | 6.4 | 0.3 | 12.4 | 2.2 | 10.2 |
| 2 | 2,042.0 | 5.4 | 69.6 | 15.7 | 6.8 | 2.4 | 0.1 |
| 3 | 1,792.4 | 0.4 | 22.1 | 61.5 | 5.6 | 10.5 | 0.0 |
| 4 | 1,607.9 | 14.3 | 10.4 | 6.4 | 50.1 | 17.4 | 1.4 |
| 5 | 1,390.7 | 2.9 | 3.3 | 10.1 | 16.3 | 67.4 | 0.0 |
| 6 | 1,855.2 | 11.5 | 0.1 | 0.0 | 1.7 | 0.0 | 86.6 |

Rounded zeros remain positive after smoothing. Persistence is 74.0% across
3,370 consecutive-season pairs and 76.0% within-season (N=3,329). Resampling
100 windows 50 times retains labels median 88.0%, mean 81.5%, range 40-100%:
apparent changes include measurement noise.

R1 uses the matrix; multinomial ridge R2 adds player characteristics; R3 adds
context. Fits use posterior responses; primary metrics use future MAP classes.
Soft-label scores and calibration bins remain in R. Brier sums classes; ECE is
top-label calibration error.

| Model | Cohort | N | Log loss | Brier | Accuracy | ECE |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| R1 | General | 2,461 | 0.890 | 0.448 | 70.0% | 0.102 |
| R2 | General | 2,461 | 0.787 | 0.416 | 70.7% | 0.034 |
| R3 | General | 2,461 | 0.783 | 0.415 | 70.3% | 0.020 |
| R1 | Acquisitions | 264 | 1.113 | 0.575 | 56.4% | 0.044 |
| R2 | Acquisitions | 264 | 1.026 | 0.563 | 59.5% | 0.137 |
| R3 | Acquisitions | 264 | 1.036 | 0.565 | 60.6% | 0.138 |

R3-versus-R2 gain: general 0.0042 [-0.0059, 0.0141], acquisitions -0.0105
[-0.0756, 0.0501]. Higher acquisition accuracy masks worse probability scores.
R2/R3 loss is 0.759/0.753 same-team (N=2,169), 0.996/1.003 team-changing
(N=292), 0.781/0.774 material-change (N=793). Acquisitions: 1.004/1.003
in-season (N=95), 1.038/1.055 offseason (N=169). Subgroups are descriptive;
context has not reliably improved acquisition probabilities.

### Performance benchmark and feasibility decision

Reconstructed unchanged references below use identical evaluation labels.

| GS/36 model | General N=2,665 MAE / RMSE / bias | Acquisition N=310 MAE / RMSE / bias |
| --- | ---: | ---: |
| Historical carry-forward | 2.014 / 2.569 / +0.005 | 2.480 / 3.195 / +0.424 |
| the player-roster interaction experiment player baseline | 2.239 / 2.869 / -0.381 | 2.310 / 2.966 / +0.231 |
| the full player-context experiment broad player baseline | 1.970 / 2.507 / -0.524 | 2.245 / 2.935 / -0.052 |
| Opportunity-informed performance | Not fitted: opportunity gate failed | Not fitted |
| Opportunity + role performance | Not fitted: component gates failed | Not fitted |

Advancement required >=2% calibration MAE improvement for both opportunity
targets. Minutes worsened 3.486 to 3.536; usage improved 2.051 to 1.983.
Role context required >=1% acquisition-calibration gain, a positive interval
and ECE <=0.15. Its 83 cases give only 0.85% gain [-0.084, 0.097]. Both gates
fail: integration stops, with no realized future opportunity/role predictors.

On the identical 60-case prior primary cohort, broad-versus-player-roster interaction A MAE gain
is 0.046 [-0.691, 0.769], also inconclusive. This answers the earlier significance
question without treating two aggregate averages as a paired test.

**Recommendation:** retain broad player-only GS/36 and player-aware roles.
Validate acquisition uncertainty/probabilities on later unseen moves before
integration. Offseason proxies, role lags, incomplete departures, endogenous
coaching, estimated usage and exposure selection prevent causal trade-value claims.

Added only `opportunity_role_model.R`; earlier files passed unchanged-hash checks.
Pass `prepared=prepared` to reuse the full player-context experiment context; reconstruction was the bottleneck
(1,628 seconds in recovery). An ineffective extra cache adapter was removed; the
default reuses canonical preprocessing. New features use indexed joins/event
caches. Target, shared-row, source-date, same-day/future-mutation and probability
checks passed. No new data, exports, saved fits, plots or trade components.

`result <- run_opportunity_role_model(prepared=prepared)` returns in-memory audits,
forecasts, roles, transitions, models, metrics/calibration, acquisition predictions
and stop reasons. Omit the argument to prepare context. the opportunity and role-transition experiment stops here.

## opportunity redistribution and adaptability

**Superseded experiment:** the user stopped this framework and replaced it with
the simple feature/target ablations below. Its prior results remain archived;
the allocation framework is no longer being developed.

**Conclusion:** joint allocations over identified players plus an explicit
residual are feasible. They improve ordinary-window minute/share errors, but
do not improve acquisition opportunity forecasts. Frozen role features add no
supported gain. Keep this experiment separate from the performance model.

Added `opportunity_redistribution.R`; earlier code and results are preserved.
Reuse the retained the opportunity and role-transition experiment object (including its six-role fit and frozen R2):


With the opportunity and role-transition results already in memory, the argument could be omitted. No earlier
experiments or clustering run automatically. The returned object contains the
audit, observed allocations, fitted models, incoming and team predictions,
individual/allocation metrics, paired intervals, role diagnostics, calibration
and quality flags. No datasets, plots or fitted-model files are exported.

### Feasibility and measurement

The cached games cover 2009-10-27 through 2026-04-12: 30 teams, 17 seasons,
1,954 observed players and 1,348 players with sufficient prediction history.
There are 1,950 complete, season-contained, nonoverlapping 20-team-game blocks;
1,866 have at least 20 prior team games and five members with 40 prior personal
appearances. The same 20 games define every player's outcome, including zero
observed minutes for known nonparticipants. Zero minutes do not establish
health, availability or a coach's willingness to use a player.

All blocks have complete observed minute accounting. Only 558/1,950 (28.6%)
have identified, history-eligible players covering at least 95% of both realized
minutes and finishing events. This is an outcome diagnostic, never a sample
eligibility rule or input. Median identified coverage is 89.4% of minutes and
90.9% of finishes. There are 912 blocks passing the pre-cutoff quality screen,
922 with uncertain historical loads and 133 with overbooked loads. These flags
remain visible; historical proxy loads are never silently repaired.

There are 440 ordinary blocks with measured documented departures, 791 with
known incoming players, and 793 with a known personnel/opportunity change.
Realized minute or finishing-distribution turnover >=0.20 identifies 1,132
changed blocks, 1,116 of them supported. That outcome-defined subgroup is
diagnostic, not a deployable change detector. Inferred rotation changes are
not classified as injuries or documented transactions. Across ordinary and
acquisition contexts there are 6,856 history-eligible zero-appearance rows.

The broader transaction cache supplies 2,207 player-arrival events with 40 prior
appearances and a complete same-season 20-team-game outcome; 263 additional
events lack that full horizon. Trades and signings are included, independently
of the curated one-for-one list. Since July 2022 these give 682 team/date/package
evaluation contexts: 147 calibration, 530 exploratory test, five boundary-purged.
Package coarrivals share a context. No future appearance is required for an
incoming player's inclusion. Test acquisition metrics contain 627 incoming
player-context rows, including nonparticipants, rather than all destination
teammates. Ordinary test metrics cover 5,453 players/windows in 360 blocks.

Observed minute share is minutes divided by five times actual elapsed team
time, including overtime. Finish share divides `FGA + 0.44*FTA + TOV` by the
team's finishing events in those same games. On-court usage separately divides
player finishes by `sum(player_minutes/game_elapsed * game_team_finishes)`.
These are distinct targets, and estimated finishing events are not measured
possessions. Residual outcomes include unmodeled players and unassigned team
finishing events.

Vacated opportunity is the **actual preceding-20-team-game share** of dated
trade/waiver departures, excluding documented returnees. Only the focal
announced transaction package admits same-date outgoing/incoming facts.
Uncertain or uncovered departure histories remain missing. This is a gross
historical load, not guaranteed future capacity or a one-for-one inheritance.
O1 retains E's original pre-departure load definitions for its frozen inputs;
405 matched acquisition inputs agree with retained E features to numerical
precision, including missingness.

In 440 supported ordinary departure contexts, positive minute-share gains are
47.0% continuing players, 46.4% incoming, 5.2% newly active known players and
1.4% unidentified/cold-start players. Finish gains split 50.1%, 43.2%, 5.2%
and 1.5%. These categories use later information for description only. Gross
gains also reflect losses by continuing players. Vacated versus incoming shares
correlate 0.706 for minutes and 0.692 for finishes; correlations with continuing
players' gross gains are 0.002 and 0.049. These are associations, not causal
replacement effects.

### Methods and chronological evaluation

O1 applies the frozen E player/context minute-per-appearance and usage models
independently. A pre-cutoff source/local participation fraction converts minutes
to minutes per team game. This is a historical participation proxy, not a new
availability forecast. Raw O1 allocations are not normalized.

O2 uses two small ridge conditional-logit allocation regressions, with historical
minute/finish shares as offsets. Minimal player inputs are minutes, usage,
production/efficiency, assists, three-point activity and rebounding. Remaining
roster loads, activity competition, depth/departure interactions, incoming status,
profile age and membership/coverage indicators describe competition. Every
team-window contributes equal allocation loss. O3 adds five frozen role
probabilities, role overlap, departure-role similarity and a missing-role flag.
The sixth role is implicit. Unknown-role players use the frozen mixture prior.

Both learn identified-player and residual scores jointly. Predicted shares are
explicitly normalized model outputs, not normalized claims about historical
membership. A deterministic proportional cap limits an individual's minute
share to 0.20 and finish share to five times minute share; the multi-person
residual is exempt from individual caps. No held-out context needed that cap.
Predicted usage is `20 * finish_share / minute_share`, with zero at zero minutes.
Minute forecasts use prior team elapsed time, not future overtime. O2/O3 sums
equal one within 3e-16. This proves resource accounting, not a realistic or
available complete rotation.

Training uses ordinary blocks, including supported rotation/personnel changes.
Tune on 2020-22 after fitting labels mature before July 2020; refit labels mature
before July 2022. Both targets and variants select lambda=1 from {0.01,0.1,1}.
There are 1,386 development blocks (1,176 early, 210 tuning), 120 ordinary
calibration blocks in 2022-23, and 360 ordinary exploratory blocks from July
2023 onward. Acquisition anchors are evaluation-only, avoiding overlapping
transaction training labels. Purge horizons crossing boundaries. The already
examined 2023-26 period remains exploratory; no tuning used its outcomes.

Entries below are **MAE / RMSE / prediction-minus-observed bias**. Usage and
finish share use percentage points. Usage is evaluated only with >=100 observed
minutes: 3,727 ordinary rows and 357 acquisition rows, shared across models.

| Cohort | Model | Minutes per team game | On-court usage | Finishing share (pp) |
| --- | --- | ---: | ---: | ---: |
| General | O1 | 5.925 / 8.164 / +0.802 | 2.064 / 2.652 / +0.050 | 2.506 / 3.710 / +0.314 |
| General | O2 | 5.636 / 8.011 / -0.264 | 2.346 / 3.155 / +0.221 | 2.398 / 3.644 / -0.099 |
| General | O3 | 5.636 / 8.015 / -0.263 | 2.345 / 3.153 / +0.211 | 2.398 / 3.647 / -0.098 |
| Acquisition | O1 | 6.741 / 8.979 / +1.117 | 2.680 / 3.410 / +0.296 | 2.536 / 3.579 / +0.433 |
| Acquisition | O2 | 6.857 / 9.288 / +1.394 | 3.062 / 3.925 / +0.442 | 2.607 / 3.715 / +0.527 |
| Acquisition | O3 | 6.859 / 9.303 / +1.397 | 3.057 / 3.920 / +0.423 | 2.611 / 3.724 / +0.526 |

The prior E acquisition MAEs 4.628/2.693 concern 20 positive appearances and a
different selected cohort; they are historical references, not direct baselines.

| Diagnostic cohort | Player rows / usage rows | Minutes MAE O1 / O2 / O3 | Usage MAE O1 / O2 / O3 |
| --- | ---: | ---: | ---: |
| Known changes | 3,677 / 2,479 | 6.229 / 6.191 / 6.193 | 2.130 / 2.507 / 2.506 |
| Realized changes | 3,390 / 2,280 | 6.632 / 6.727 / 6.728 | 2.180 / 2.607 / 2.606 |
| In-season acquisitions | 321 / 163 | 5.947 / 5.980 / 5.993 | 2.664 / 3.088 / 3.092 |
| Offseason acquisitions | 306 / 194 | 7.575 / 7.777 / 7.767 | 2.693 / 3.040 / 3.028 |

Finish-share MAEs are 2.635/2.619/2.619 pp for known changes and
2.829/2.885/2.884 pp for realized changes. Full RMSE/bias/subgroup metrics
remain in memory. The 1,000-draw paired bootstrap clusters player and team-season,
plus transaction package for acquisitions. General O2 minute MAE gain is 0.289
[0.087, 0.473]; acquisition gain is -0.116 [-0.563, 0.290]. General usage
deterioration is supported: gain -0.282 [-0.386, -0.181]. Acquisition usage
gain -0.382 [-0.832, 0.017] is inconclusive. All O3-versus-O2 gain intervals
span zero. These are exploratory intervals without multiplicity adjustment.

Including residual, equal-window minute-share MAE is 2.793/2.646/2.646 pp for
general blocks and 3.317/3.289/3.289 pp for acquisition contexts. Finish-share
MAE is 2.825/2.687/2.686 and 3.286/3.269/3.269 pp. Mean raw O1 minute/finish
sums are 1.065/1.062 for ordinary and 1.125/1.114 for acquisition contexts;
O2/O3 sums are one. Allocation-loss intervals use franchise/team-season clusters
so the global residual ID does not create a fictitious shared-player cluster.
Acquisition allocation improvements are inconclusive. The 172 general and 107
acquisition contexts passing the pre-cutoff quality screen show lower allocation
errors; that screen still does not certify a complete roster.

Grouped acquisition minute-share MAEs (O1/O2/O3) are 4.356/4.406/4.412 pp for
known incoming players, 13.061/10.131/10.135 pp for continuing/other identified
players collectively, and 11.420/10.325/10.331 pp for residual. Aggregated
continuing-player improvements do not establish incoming-player improvements.

### Calibration, roles and stop decision

Signed empirical 10th/90th residual quantiles use only 2022-23 outcomes. Ordinary
and acquisition calibration are separate: 182 incoming observations/147 contexts
for minutes and finishes; 107/94 for usage. A predeclared minimum of 40 distinct
contexts is met. Repeated/overlapping windows reduce effective information;
these are empirical marginal intervals, not guaranteed or simultaneous team
probabilities. Usage calibration applies to the >=100-minute outcome subgroup.

| Incoming 80% intervals | O1 coverage / width | O2 coverage / width | O3 coverage / width |
| --- | ---: | ---: | ---: |
| Minutes | 76.7% / 17.04 min | 78.0% / 17.05 min | 77.0% / 16.86 min |
| Usage | 82.4% / 8.91 pp | 80.4% / 9.67 pp | 81.2% / 9.90 pp |
| Finish share | 79.1% / 6.41 pp | 80.1% / 6.62 pp | 79.9% / 6.68 pp |

General calibration transferred to acquisitions covers usage only
66.4%/66.1%/66.9%; separate calibration improves it for **all** methods, including
O1. This is evidence for acquisition-specific recalibration, not superior O2/O3
point prediction. Minute coverage remains below 80%. Ordinary O2 interval
coverage is 80.0% minutes, 78.7% usage and 80.7% finishes. Subgroup coverage and
widths remain available in the returned object.

Reuse the frozen six statistical roles: among sufficiently exposed test players
(source >=40 appearances/400 minutes, outcome >=200 minutes), 68.5% of 3,065
ordinary observations and 58.8% of 255 incoming observations retain their hard
role. Of the incoming observations, 78 retain role while gaining >=3 minutes per
team game and 19 retain role while gaining >=3 usage points; 105 change role.
About 18% have source or outcome maximum role posterior <0.60. Retention rises
to 64.4% among the 208 higher-confidence incoming profiles. Posterior confidence
does not remove finite-minute sampling noise or establish a real causal role
transition.

R2's target is 20 positive appearances. Its fair predictive comparison therefore
uses only players appearing in **all 20** target team games: 916 ordinary and
67 incoming observations. R2 log loss is 0.805/0.899 versus current-role
probability persistence 1.180/1.533; acquisition accuracy is 64.2%, ECE 0.133.
These small, participation-selected subsets are not general acquisition
guarantees. The descriptive departed-role/absorber-role gain matrices are
retained: higher-usage playmaking Role 2 absorbs 25-30% of finishing gains across
departing role mixtures. Base rates and confounding prevent a replacement rule.
O3 fails to add chronological validation value, so no new role classifier is built.

Prefix queries and a single outcome aggregation reuse existing caches. Twelve
sample contexts passed canonical roster-load and accounting checks before the
full preprocessing run (~161 seconds). Checks also passed for E-feature agreement,
strict feature dates, announced-package-only same-date membership, nonoverlapping
ordinary targets, mature training labels, evaluation exclusion from fitting,
nonnegative/conserved allocations, individual caps, rejected premature predictions
and unchanged forecasts after future-outcome mutation. Earlier scripts passed
unchanged-hash checks. All intermediate results stay in memory.

Missing definitive daily contract/availability histories, injury status, coaching
plans, possession-level attribution and complete offseason roster evidence
prevent realistic-rotation or causal replacement claims. Future transactions
inside a target window and cold-start players create substantial residual risk.
The residual aggregates heterogeneous players, and usage errors amplify when
predicted minute shares are small. Availability selection, estimated usage,
overlapping acquisition horizons and already-examined test seasons limit
generalization. Preserve the negative O3 and acquisition findings. **Stop at
The opportunity redistribution experiment: opportunity redistribution is not ready for automatic performance-model
integration.** No Game Score model or trade component was modified.

## replacement: simple feature and target experiments

**Result:** four opportunity predictors do not improve acquisition GS/36;
three historical role-transition predictors give a negligible, unsupported gain;
combining them does not help. Team offensive rating is the most promising
alternative relative to its historical benchmark, but mainly describes existing
team strength. No individual causal acquisition value is identified.

Added only `feature_ablation.R`; previous scripts/results are unchanged. All
fits, predictions, subgroup metrics and paired intervals remain in memory as
`feature_ablation_result`. Reproduce with retained inputs:


Arguments default to these retained objects where available. Only cached
team-window roster summaries are consumed from the stopped experiment; no
allocation models are loaded, fitted, predicted or extended. If the team cache is
absent, that experiment reports unavailability rather than rebuilding rosters.
No data collection, exports, new clusters, role classifiers or extra interactions.

### Fixed features and chronology

Player A uses the existing eight individual features. B adds exactly four:
documented recent departure minute share, departure finishing share, activity-
similar teammates' historical minutes, and own usage minus the surrounding
players' minutes-weighted usage. Finishing loads already weight usage by playing
time; raw usage rates are never added. Missing departure evidence stays missing.
Cached destination contexts already exclude the focal announced outgoing package;
ordinary contexts do not invent an outgoing player. Hypothetical use must supply
the existing roster function's context with the specified outgoing player removed.
The usage-gap predictor also adds individual usage information, so a gain could
not be attributed solely to roster context.

C adds three posterior-averaged historical probabilities: retaining the source
role, shifting to a role whose frozen usage centroid is >2 points higher, and
shifting >2 points lower. Change probability is not included separately because
it is redundant with retention. D adds both sets. These use the opportunity and role-transition experiment's six frozen
archetypes and R1 transition frequencies, without another classifier. They do
not test every possible R2-based feature specification.

Transition snapshots use only general-player pairs with mature outcomes before
July 2020/2021/2022/2023: 8,605/9,371/10,207/11,074 pairs. The July 2022 matrix
is reused directly from the opportunity and role-transition experiment; other snapshots recount the existing posterior
pairs with its existing smoothing. Test probabilities freeze in July 2023.
Role definitions freeze in July 2020, so **all competing ridge models share a
training start of July 2020**. This differs from the earlier full-history baseline.
Low-exposure source profiles have missing role features; no future-role/minute
eligibility filter removes observations from the four-model comparison.

Player fitting uses 1,590 general training windows with outcomes mature before
July 2022, 921 validation windows in 2022-23, then 2,511 mature general windows
for the July 2023 refit. All A-D select lambda=0.01 using the existing ridge grid
{0.01, 0.1, 1, 10, 100}. Test remains the previously examined, exploratory
2023-26 period: 2,665 general windows and 310 acquisitions. Acquisitions do not
fit the performance regressions. Targets remain next-20-qualifying-appearance
GS/36, with the existing outcome-selection limitations. No test results tune
features, thresholds or regularization.

### Table 1: individual performance

Improvement percentages are relative to A; negative values mean worse MAE.
Bias is prediction minus observed. All models use identical evaluation rows.

| Model | General MAE | Acquisition MAE | Acquisition RMSE | Acquisition bias | Acquisition improvement |
| --- | ---: | ---: | ---: | ---: | ---: |
| A: baseline | 1.936 | 2.226 | 2.918 | +0.147 | 0.00% |
| B: opportunity | 1.941 | 2.282 | 2.960 | +0.170 | -2.50% |
| C: role | 1.936 | 2.222 | 2.909 | +0.163 | +0.16% |
| D: combined | 1.942 | 2.274 | 2.950 | +0.198 | -2.18% |

General RMSE A/B/C/D: 2.472/2.484/2.473/2.486; bias:
-0.328/-0.371/-0.323/-0.364; MAE improvement: 0/-0.21/+0.03/-0.28%.
In-season acquisitions N=109 have MAE 2.096/2.181/2.088/2.173; offseason
N=201: 2.296/2.336/2.295/2.329. Full subgroup RMSE/bias remain in the result.

Paired 95% acquisition MAE-gain intervals versus A: B -0.0557
[-0.1566, 0.0360], C +0.0037 [-0.0309, 0.0369], D -0.0486
[-0.1503, 0.0533]. General gains are also unsupported. The 1,000-draw
bootstrap clusters players/team-seasons and additionally acquisition packages;
it omits refitting uncertainty and is exploratory without multiplicity adjustment.

### Team targets and Table 2

Use one row per cached, nonoverlapping team window, with **20 regular-season
games from a single team-season**. Offensive/defensive ratings divide aggregate
points/opponent points by aggregate estimated possessions and multiply by 100;
net rating divides their point difference by the same denominator. No unweighted
averaging of game ratings or duplicated player-level team outcomes. Possessions
reuse the existing average of both teams' shot/rebound/turnover/free-throw estimates.

T0 carries forward the previous 20 team games' rating. T1 uses past offensive and
defensive ratings plus four simple cached roster characteristics: weighted GS/36,
weighted TS, effective depth and uncertain-load share. T2 adds four summaries:
documented vacated minute/finish shares, weighted role-retention probability and
weighted higher-minus-lower usage-role transition probability. Role summaries
are missing if <95% of historical load has sufficiently exposed role profiles.
Weighted roster averages are descriptive proxies, not verified rotation allocations.

There are 210 early training windows, 120 validation windows and 330 final
development windows; all three targets share 360 test windows. Ridge settings,
date rules and imputation/scaling are unchanged. The selected ridge in the table
is chosen by **validation**, among T1/T2, not by minimum test error. T0 remains
the better observed net-rating benchmark.

| Target | T0 benchmark MAE | Selected ridge MAE | Improvement vs T0 | Test R-squared |
| --- | ---: | ---: | ---: | ---: |
| Net rating | 4.355 | 4.497 (T2) | -3.28% | 0.308 |
| Offensive rating | 3.309 | 2.902 (T1) | +12.29% | 0.316 |
| Defensive rating | 3.356 | 3.215 (T1) | +4.18% | 0.067 |

| Target | T0 RMSE / bias | T1 MAE / RMSE / bias | T2 MAE / RMSE / bias | T2 MAE improvement vs T1 |
| --- | ---: | ---: | ---: | ---: |
| Net | 5.518 / -0.000 | 4.524 / 5.569 / +0.723 | 4.497 / 5.535 / +0.687 | +0.60% |
| Offense | 4.059 / -0.078 | 2.902 / 3.659 / -0.585 | 3.004 / 3.806 / -1.018 | -3.50% |
| Defense | 4.223 / -0.078 | 3.215 / 3.977 / -1.271 | 3.227 / 4.020 / -1.341 | -0.36% |

Team paired intervals cluster franchise/team-season, not player rows. T2-minus-T1
MAE gains: net +0.027 [-0.075, 0.144], offense -0.101 [-0.331, 0.074],
defense -0.012 [-0.087, 0.080]. No opportunity/role increment is supported.
T1 versus T0 offense gain +0.407 [0.064, 0.781] is supported; defense
+0.140 [-0.375, 0.660] is inconclusive. Few training/test seasons, league-wide
shifts and common opponents limit these exploratory uncertainty estimates.

Flag subsequent documented substantial personnel changes inside each target
window: a departure with >=5% historical minute load or an arrival with >=12
prior minutes/appearance. There are 129 flagged test windows and 231 without
a detected flag. These are outcome-period diagnostics only; absence of a flag
does not certify roster stability. Both subsets' metrics remain accessible.
Window inclusion does not depend on future roster stability.

Across targets, compare normalized skill rather than raw MAE: individual A beats
GS/36 carry-forward by 3.83% generally and 10.26% for acquisitions, with test
R-squared 0.670/0.338. Team offense beats its own naive MAE by 12.29%, with
MSE skill 0.187 relative to T0; defense MSE skill is 0.113, net T2 skill -0.006.
These different populations/horizons do not establish that team metrics are
inherently better player-value targets. Standard test R-squared uses the held-out
target mean; benchmark skill separately compares errors against T0.

Offensive rating is promising as **team-environment context**. Net rating is
conceptually relevant to team success but does not isolate the value of replacing
one player, and its added features fail here. Remaining-roster uncertainty,
selection into 20 qualifying appearances, future moves, coaching and opponent
effects prevent causal trade-impact interpretation. Retain the individual baseline;
the small role result is insufficient to justify added complexity. No automatic
integration or further modeling follows these experiments.

Checks passed for identical cohorts/training IDs, mature-label cutoffs, source
dates, nonoverlapping team targets, acquisition train/test overlap exclusion,
possession-weighted rating identity, frozen role definitions, and unchanged
features/predictions after mutating post-cutoff role labels and future outcomes.
Earlier code passed unchanged-hash checks. Stop after this simple the opportunity redistribution experiment.

## team performance after one-for-one player trades

**Finding:** adding six incoming-minus-outgoing player differences does not
improve this exploratory trade-only comparison. T2 is worse than T1 on ORtg,
NetRtg and DRtg; all paired gain intervals include zero. Retain T1 as an
offense/net forecasting reference and T0 for defense. These are team forecasts,
not validated models for ranking hypothetical swaps or causal trade effects.

Only `trade_team_impact_test.R` was added. Reuse retained inputs:


Arguments can be omitted when those objects remain in memory. The result retains
candidate exclusions, eligible observations, counts, specifications, fits,
predictions, tuning, comparison/subgroup metrics, paired intervals and examples.
No data collection, roster reconstruction, role/opportunity models, player-model
training, exports or trade-generation work. Previous analyses remain unchanged.

### Sample and timing

The verified transaction cache contains **116 complete reciprocal one-for-one
player packages / 232 team sides**, including swaps with draft consideration.
Require exactly two distinct, reciprocally routed valid player legs and a
complete package. Explicit non-player draft/cash consideration and duplicate
rows do not count as extra players; ambiguous or unidentified player legs are
excluded. Counting raw two-row packages alone would incorrectly omit swaps with
separate pick rows. No multi-player deals or signings expand this sample.

Requiring 40 prior NBA appearances for both players and valid pre-trade team
history leaves **96 eligible packages / 192 sides**. Seventeen packages lack
sufficient player history/features and three lack a complete same-season
20-team-game outcome. Participation after the trade is not required.

Package-grouped chronological counts, printed before fitting:

- Training: **40 packages / 80 sides**, all outcomes mature before July 2020.
- Validation: **25 / 50**, trades from July 2020 with outcomes mature before July 2023.
- Exploratory test: **29 / 58**, trades from July 2023 onward.
- Boundary-purged: **2 / 4**. Final refitting uses **65 packages / 130 team sides**,
  excluding the two purged deals.

Both eligible sides always share a partition, using the later package outcome
date for maturity. Counts are 94 packages in the actual train/validation/test
comparison; the other two eligible packages are purged. Trade-specific feasibility
requires >=60 training sides/30 packages and >=30 validation/test sides with
>=10 packages each. This supports a small exploratory ridge fit, not a formal
power or generalization claim. It reuses the underlying ridge functions rather
than the previous general-window wrapper's 100-row gate.

Targets aggregate points, opponent points and estimated possessions over the
receiving team's **next 20 regular-season games**, confined to one team-season.
Historical ratings carry forward the previous 20 team games. Offseason trades
can use the preceding season's history and the next season's 20-game outcome.
Same-date games are excluded from predictors. Player future appearances never
define inclusion. The previously inspected 2023-26 test remains exploratory.

### Fixed predictors and fits

T1 retains the prior six-feature specification: historical ORtg/DRtg, weighted
roster GS/36, weighted roster TS, effective depth and uncertain historical load.
It is refitted on the same eligible trade observations as T2. The four roster
summaries come from the latest strictly earlier cached team snapshot; no roster
is rebuilt. **Snapshot lag is median 41 days, maximum 320 days** across eligible
sides. These are dated historical proxies, not verified transaction-day rosters.
Team ratings and player profiles are queried directly before each trade.

T2 adds exactly six differences, each **incoming minus outgoing**:

1. Historical Game Score/36.
2. Historical true shooting percentage.
3. Historical assists/36.
4. Historical three-pointers made/36.
5. Historical estimated on-court usage percentage.
6. Prior-season Basketball Reference DBPM.

The first five reuse existing last-40-appearance summaries. DBPM is the existing
prior-season field attached to the last pre-trade appearance, with the relevant
season complete before that appearance and the transaction. It can be older
than the immediately preceding season, especially for inactive players. DBPM
differences exist for 176/192 sides; missing values use training-only imputation
and missingness flags. DBPM is a box-score defensive proxy, not proof of defensive
impact. Prior-profile age has median 55.5 days and maximum 707 days for the older
player in each swap; availability/health is not inferred from that history.

No extra interactions or feature tuning. The existing ridge grid is
{0.01, 0.1, 1, 10, 100}; preprocessing uses training data only. Selected lambdas
T1/T2: offense 0.1/1, net 0.01/1, defense 0.1/1. All six trade differences and
all six T1 inputs have fitting support; none is silently removed. Each model
gets one chronological tuning pass, followed by the mature pre-July-2023 refit.

### Results

All metrics use the same **58 sides from 29 test packages**. Bias is predicted
minus observed; ratings are points per 100 estimated possessions. Improvement
is MAE reduction relative to T1; negative values mean worse.

| Target | Model | Test N | MAE | RMSE | Bias | Improvement vs T1 | Test R-squared |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| ORtg | T0 | 58 | 3.791 | 4.547 | -0.153 | -7.92% | 0.179 |
| ORtg | T1 | 58 | 3.512 | 4.294 | -1.381 | 0.00% | 0.267 |
| ORtg | T2 | 58 | 3.857 | 4.599 | -1.983 | -9.80% | 0.159 |
| NetRtg | T0 | 58 | 4.853 | 6.060 | -1.047 | -5.56% | 0.348 |
| NetRtg | T1 | 58 | 4.597 | 5.540 | +0.535 | 0.00% | 0.455 |
| NetRtg | T2 | 58 | 5.060 | 6.165 | +1.203 | -10.07% | 0.325 |
| DRtg | T0 | 58 | 3.320 | 4.028 | +0.894 | +3.21% | 0.095 |
| DRtg | T1 | 58 | 3.430 | 4.259 | -2.146 | 0.00% | -0.011 |
| DRtg | T2 | 58 | 4.194 | 5.143 | -3.186 | -22.27% | -0.475 |

Paired 95% MAE-gain intervals (T1 minus T2), using 1,000 draws with transaction
package, repeated player and team-season clusters: offense **-0.344
[-1.030, 0.357]**, net **-0.463 [-1.861, 1.316]**, defense **-0.764
[-1.695, 0.218]**. Neither an improvement nor a reliable general advantage is
established. The 58 sides are not 58 independent trades; refitting uncertainty
and multiplicity are not addressed.

In-season N=28 sides/14 packages: T1/T2 MAE is 3.256/3.764 offense,
4.625/5.508 net, 2.791/3.298 defense. Offseason N=30/15:
3.751/3.944 offense, 4.571/4.641 net, 4.027/5.031 defense. T2 improves
neither subgroup; small samples prevent strong subgroup conclusions.

The first three chronological held-out packages illustrate forecasts below;
they were not selected for favorable errors. Each triple is **T1 / T2 / observed**,
and dates are the existing cache's recorded transaction dates. The returned
examples retain both sides, T0 and the complete forecast values.

| Recorded date | Receiving team and swap | ORtg triple | NetRtg triple |
| --- | --- | ---: | ---: |
| 2023-07-07 | UTA: John Collins for Rudy Gay | 111.45 / 111.30 / 109.51 | -0.12 / +1.72 / -6.25 |
| 2024-01-23 | MIA: Terry Rozier for Kyle Lowry | 111.03 / 110.22 / 112.76 | +0.56 / +1.59 / +1.54 |
| 2024-02-01 | HOU: Steven Adams for Victor Oladipo | 109.51 / 109.50 / 110.77 | -1.73 / -0.94 / +0.29 |

These are subsequent team outcomes, not player participation forecasts or causal
trade effects. Injuries, waived/nonplaying arrivals, subsequent moves, coaching,
opponents and league scoring changes remain unmodeled. The limited training
packages, old roster proxies/player profiles and stale/missing DBPM constrain
interpretation. The simple differences could be insufficient even if player
identity contains useful information; this experiment does not disprove that idea.

Checks passed for verified asset handling, antisymmetric player differences,
strict pre-trade feature dates, same-season target construction, rating identity,
package-consistent partitions, mature outcomes, shared fitting/test rows and
unchanged forecasts after future-outcome mutation. Prior scripts passed unchanged
hash checks. **Stop after the team-performance experiment; no further models or trade components.**


---

## Archived research record: trade_net_rating_impact/README.md

# Trade net-rating impact

The data inventory inventory and the observed trade-window analysis observed changes are preserved below. the team forecasting baseline cover baseline forecasting; the historical BPM comparison adds only a descriptive completed-season BPM comparison. No player-based predictive model or causal counterfactual estimation has been implemented. Previous projects and datasets are unchanged; further experiments require user approval.

    source('trade_net_rating_impact/trade_data_audit.R')
    trade_inventory_result <- run_trade_data_audit()

Optionally pass inputs=prepared$engine$inputs to reuse transaction validation. The default reads existing local files and reuses the existing validator; it never runs the downloading/exporting base-data script. Results, schemas and diagnostic tables stay in memory.

## A. Dataset inventory

Game coverage is **2009-10-27–2026-04-12**, across 30 teams and seasons ending **2010–2026**. Working CSVs are in ../data collection/datasets/; annual/source caches are in ../.nba_preprocessing_cache/sources/.

| Existing dataset/source | Rows | Identifiers, fields and limitations |
| --- | ---: | --- |
| Player-game CSV | 429,172 | NBA player/team IDs, game/date/season; minutes, shots, PTS/REB/AST, prior metrics. Four zero-minute production anomalies; 429,168 positive-minute games. |
| Team-game CSV | 40,696 | Team/opponent IDs, game/date; points, opponent points, estimated possessions and ratings. Represents 20,348 regular-season games. |
| Player-stint CSV | 10,034 | Player/team/season/stint index; observed first/last game, totals and rates. Playing spells are not contract dates. |
| Player-team-season CSV | 10,025 | Player/team/season; combines repeated visits. BPM/OBPM/DBPM/WS48 valid for 10,023 rows; corresponding stint coverage is 10,014. |
| Cached regular player-season profiles | 8,783 | NBA player ID/season; annual totals and advanced usage. Not historical within-season snapshots. |
| Cached BRef advanced source tables | 11,201 | Name/team/season; includes team and all-team rows. Requires existing NBA-ID crosswalk and GP/minute validation. |
| Cached regular player-impact tables | 8,784 | Player ID/season; RAPM, adjusted RAPM, SPM, independent BPM, WAR and DARKO fields. 8,782 match observed player-seasons; two unmatched 2018 IDs and one missing 2010 player-season. |
| Trade CSV | 1,812 | Player/asset records, date, group and route IDs; 2015-07-09–2026-09-27. Filename years are approximate. |
| Movement JSON / schedule caches | 10,131 / 23,257 | Movement types through 2026-11-05; schedule includes nonregular games requiring filtering. |

Provenance: existing load_base_data_final.R uses hoopR NBA Stats schedule/box-score/leaguedash loaders, Basketball Reference advanced tables, hoopR player-impact data, and the local official NBA_Player_Movement.json. CSV and JSON trade groups/counts agree.

Minutes, PTS/REB/AST per 36 and TS can use strictly earlier game totals. Usage requires a playing-time-weighted team box-score approximation; exact on-court possession attribution is unavailable. No final features are selected.

Current-season completed BPM/OBPM/DBPM/WS48 must not enter earlier trade predictors. Existing prior-season fields are missing in 2010 and cover roughly 83–88% of later game rows. Conservative prior-season values exist at the last pre-trade appearance for 1,171/1,272 valid player legs. Annual impact metrics are not short-window measures. Historical publication/model vintages, especially for DARKO forecasts, remain unverified; season lagging alone does not establish point-in-time availability.

## B. Trade inventory

The 1,812 rows contain **1,272 valid player legs, 20 ambiguous same-day player legs and 520 nonplayer-asset rows**. They represent **503 events**, not 1,812 independent trades.

| Check/classification | Events |
| --- | ---: |
| Observed exactly two teams, before completeness checks | 430 |
| Pass local checks and involve two teams | 340 |
| Registry-verified reciprocal one-for-one swaps | 116 |
| Verified two-team multi-player packages | 131 |
| Verified two-team player-for-assets packages | 93 |
| Verified multi-team packages | 48 |
| Require completeness/ambiguity review | 115 |

The final five classes sum to 503. Across two- and multi-team packages, 177 involve multiple players; that count overlaps multi-team events. There are 73 observed multi-team events before checks. Nonplayer assets appear in 381 events, often only as “draft consideration”; pick protections/years and cash values are not adequately specified. Twenty-one events occur after the last cached game.

A one-for-one swap requires two distinct reciprocal player legs, two teams, explicit asset handling and no ambiguous/incomplete source package. A lone player record is not a swap.

**Important:** “verified” means passing local registry checks, not independent corroboration. All 115 review flags inherit a conservative requirement that every team appear as both sender and recipient; 17 also have ambiguous player legs. A legitimate facilitator receiving assets without sending a recorded asset can fail this heuristic. The flags do not prove 115 actual trades were incomplete.

Registry seasons below are July–June; June offseason moves can lead to the next playing season.

| Season end | Events | One-for-one | Needs review |
| --- | ---: | ---: | ---: |
| 2016 | 37 | 6 | 5 |
| 2017 | 50 | 11 | 19 |
| 2018 | 32 | 13 | 4 |
| 2019 | 50 | 14 | 10 |
| 2020 | 42 | 9 | 10 |
| 2021 | 53 | 14 | 9 |
| 2022 | 50 | 8 | 10 |
| 2023 | 32 | 7 | 5 |
| 2024 | 49 | 8 | 13 |
| 2025 | 42 | 13 | 9 |
| 2026 | 48 | 10 | 19 |
| 2027 | 18 | 3 | 2 |

## C. Net-rating feasibility

Points, opponent points, IDs, dates and possession estimates have no missing required values. Checks find zero duplicate keys, unmatched opponents, score/date mismatches or player-to-team score discrepancies. Every game has two team rows; all player rows link to eligible team games.

Possessions are estimated as FGA − OREB + TOV + 0.44×FTA, averaged across opponents. Both rows consequently share the same positive estimate. Separate team/opponent denominators can be aggregated for the intended net-rating formula, but are numerically equal here. Existing ORtg/DRtg/NetRtg are **estimated**, not measured-possession ratings; aggregated windows require possession weighting.

Schedule membership is exact after the existing unplayed 2013 Celtics–Pacers exception. Counted regular-season Cup games remain included. Playoffs, play-in, preseason, all-star games and Cup finals 0062300001/0062400001/0062500001 are excluded.

## D. Before/after availability

Counts require **all participating teams** to have season-contained blocks. In-season blocks use the active season; offseason blocks use the preceding and initial subsequent seasons. No shortfall is silently deferred. No post-trade player appearances are required.

Cells show **team-history eligible / additionally every player has at least one earlier positive-minute NBA appearance**. They are availability counts, not feature-complete cohorts; review-flagged packages are excluded.

| Type / timing | 15 + 15 games | 20 + 20 games | 30 + 30 games |
| --- | ---: | ---: | ---: |
| One-for-one, in-season | 56 / 55 | 56 / 55 | 19 / 19 |
| One-for-one, offseason | 55 / 55 | 55 / 55 | 55 / 55 |
| Other verified player trades, in-season | 128 / 128 | 122 / 122 | 52 / 52 |
| Other verified player trades, offseason | 121 / 118 | 121 / 118 | 121 / 118 |
| Total | 360 / 356 | 354 / 350 | 247 / 244 |

Requiring 40 prior appearances would leave 301/297/207 events, including 94/94/62 one-for-one events. This is a descriptive sensitivity count, not a selected rule.

There are 109 verified in-season player events with fewer than 30 remaining games for a participant. Of 354 twenty-game-eligible events, 314 have another participant-team trade within ±30 calendar days; 353 have other recorded signing/waiver/waiver-award activity. These flags do not identify injuries or independent shocks. All 503 events' participants link to earlier team histories; future-season coverage is the limiting case.

The 243 other verified player events with 20-game team coverage could eventually support full incoming/outgoing bundle analysis. Their effects must not be assigned to artificial one-for-one exchanges. No expansion is implemented.

## E. Five linked examples

History numbers are minima across involved players/teams, not performance outcomes. Dates come from the registry.

| Date | Teams and player portion | Classification | Prior player games | Pre / post team games |
| --- | --- | --- | ---: | ---: |
| 2024-06-21 | CHI–OKC: Caruso / Giddey | One-for-one | 210 | 82 / 82 |
| 2024-01-23 | MIA–CHA: Lowry / Rozier | One-for-one plus assets | 570 | 41 / 39 |
| 2025-07-07 | BOS–POR: Holiday / Simons | One-for-one | 389 | 82 / 82 |
| 2019-07-10 | LAC–OKC: George / Gallinari + Gilgeous-Alexander | Multi-player | 82 | 82 / 72 |
| 2025-02-02 | DAL–LAL–UTA: Davis, Doncic, Christie, Kleber, Morris, Hood-Schifino | Needs package review | 23 | 47 / 33 |

All have mechanical 20-game coverage. The last fails the route-set heuristic because UTA appears only as a recipient; game coverage does not prove package completeness.

Full player IDs, route IDs and pre-trade dates are in trade_inventory_result$examples$routes. Example: Caruso 1627936 moves CHI 1610612741 → OKC 1610612760; Giddey 1630581 takes the reverse route on the same date.

## F. Recommendation / stop

The data is sufficient to begin an **estimated team-net-rating window dataset after review**. The clean in-season one-for-one pool is modest: 55 twenty-game events with prior history for both players. Package completeness, nearby transactions and separate offseason handling are the immediate design issues.

Expected net rating **with a trade minus without it** requires a later no-trade counterfactual. Actual post-minus-pre changes cannot identify it by themselves. No outcomes, baseline or models were built here.

The data inventory added this README and trade_data_audit.R. Its checks and tables remain in trade_inventory_result. the data inventory audit ends here.

## Observed 20-game net-rating changes

Added only `observed_net_rating_changes.R`. Run:

    source('trade_net_rating_impact/observed_net_rating_changes.R')
    trade_net_rating_changes <- run_observed_net_rating_changes()

The function reuses the data inventory registry audit and existing regular-season team
games. Results, summary, examples and excluded-window counts remain in memory.
No player-history threshold or new features are imposed.

For each team, take the last 20 games strictly before the recorded trade date
and first 20 strictly after it. Same-day games are excluded because intraday
transaction timing is unavailable; this conservatively refines the data inventory's
on-or-after availability convention. Each block stays within one season.
In-season blocks use the active season; offseason blocks use the previous and
initial subsequent seasons. Incomplete team observations are excluded.

Each rating is `100 * (sum(team points)/sum(team estimated possessions) -
sum(opponent points)/sum(opponent estimated possessions))`. Opponent denominators
come from the matching opponent rows; the existing symmetric estimates are equal.
Observed change is post minus pre. Game ratings are not averaged.

| Scope | Timing | Trades | Team observations | Mean change | Median change | Improved |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| All verified player trades | All | 362 | 766 | +0.18 | +0.16 | 51.2% |
| All verified player trades | In-season | 186 | 395 | +0.33 | +0.41 | 54.2% |
| All verified player trades | Offseason | 176 | 371 | +0.02 | -0.06 | 48.0% |
| One-for-one swaps | All | 111 | 222 | +0.46 | +0.48 | 54.1% |
| One-for-one swaps | In-season | 56 | 112 | +0.13 | +0.33 | 53.6% |
| One-for-one swaps | Offseason | 55 | 110 | +0.79 | +0.79 | 54.5% |

Rates are points per 100 estimated possessions. Summary statistics weight each
team-trade observation equally; “improved” means an unrounded change >0. Teams
can recur across trades. The one-for-one subset is included in the broader total.

Of 388 candidate verified player-trade events / 840 team sides, 74 sides lack
complete windows and are excluded. There are 354 events with all sides covered
and eight additional events with partial participant coverage. All 111 usable
one-for-one events have both sides. Review-flagged packages remain excluded.

Three prespecified the data inventory swap examples, showing both sides:

| Date | Team: incoming / outgoing | Before | After | Observed change |
| --- | --- | ---: | ---: | ---: |
| 2024-01-23 | MIA: Rozier / Lowry | -0.66 | +1.54 | +2.20 |
| 2024-01-23 | CHA: Lowry / Rozier | -14.94 | -9.04 | +5.91 |
| 2024-06-21 | CHI: Giddey / Caruso | -1.77 | -5.27 | -3.51 |
| 2024-06-21 | OKC: Caruso / Giddey | +6.73 | +9.82 | +3.09 |
| 2025-07-07 | BOS: Simons / Holiday | +11.29 | +4.07 | -7.22 |
| 2025-07-07 | POR: Holiday / Simons | -1.08 | -2.76 | -1.67 |

Checks passed for valid team/opponent IDs, matching game dates/scores, positive
denominators, zero duplicate team-game or trade-team keys, exactly 20 games per
block, strict pre/post dates, no game shared between an observation's two blocks,
and timing-summary reconciliation. Different trades may have overlapping windows;
these are descriptive observations, not independent causal estimates.

**Observed improvement does not establish that the trade caused it.** Offseason
roster turnover, other moves, injuries, schedules and normal variation remain.
No models, counterfactuals or exported datasets were created. Prior scripts are
unchanged. **the observed trade-window analysis stops here; the historical evaluation has not begun.**

## Simple team net-rating baseline

Added only `team_net_rating_baseline.R`:

    source('trade_net_rating_impact/team_net_rating_baseline.R')
    team_net_rating_baseline <- run_team_net_rating_baseline()

Within each team-season, outcomes are games 21–40, 41–60 and 61–80 where complete,
each preceded by exactly 20 games. Outcomes do not overlap; a previous outcome
may legitimately become a later observation's history. Ratings use aggregate
points and team/opponent estimated possessions, as in the observed trade-window analysis. All predictor
games occur strictly before the first outcome game's date.

Exclude any recorded team trade from the first history game through the last
outcome game, including off-days and the gap between blocks. The filter includes
asset records and uncertain packages with known team routes, not just verified
one-for-one deals. Both windows must fall within the registry's recorded date
range; seasons before transaction coverage are not assumed trade-free.

Of 1,440 complete historical pairs, 930 lie within registry coverage. Excluding
529 pairs with a recorded trade leaves **401 observations** from seasons ending
2016–2026: **299 training** and **102 test**, with no boundary-purged rows.
Training outcomes mature before **2023-07-01**; test prediction dates are on/after
that cutoff (seasons ending 2024–2026). The test period remains exploratory
because earlier project analyses examined these years. No tuning or validation
search is needed for the single ordinary least-squares specification.

| Model | Test N | MAE | RMSE | Bias |
| --- | ---: | ---: | ---: | ---: |
| A: carry-forward | 102 | 4.306 | 5.305 | -0.254 |
| B: linear regression | 102 | 3.783 | 4.648 | -0.383 |

Bias is predicted minus observed; units are points per 100 estimated possessions.
The training-only coefficients are **intercept 0.094333** and **slope 0.652988**:

    Future NetRtg = 0.094333 + 0.652988 * Previous NetRtg

Linear regression reduces MAE by **12.14%** and has lower RMSE, although its mean
underprediction is slightly larger. It is a reasonable starting forecast baseline
for these selected in-season periods, not evidence about trade-period accuracy
or marginal trade value.

Trade absence during the future window is **retrospective sample eligibility**,
not a predictor or information available at the prediction date. “No recorded
trade” does not establish no other roster changes, injuries or unrecorded moves.
The comparison does not estimate a causal no-trade counterfactual.

Unique game keys, opponent/date/score links, season containment, strict feature
dates, nonoverlapping outcomes, mature training labels, common test rows and a
future-label mutation check passed. Earlier scripts are unchanged. Observations,
the fitted OLS object, predictions and metrics remain in `team_net_rating_baseline`.
No datasets or models were exported. **Stop after the team forecasting baseline; no further modeling.**

## Fixed baseline applied to historical trades

Added only `trade_baseline_evaluation.R`. With the retained the observed trade-window analysis observations,
The team forecasting baseline fit and registry audit in memory:

    source('trade_net_rating_impact/trade_baseline_evaluation.R')
    trade_baseline_evaluation <- evaluate_trade_baseline()

The function requires the existing objects and never refits or tunes a model.
Predictions retain the full-precision the team forecasting baseline coefficients:
`Predicted NetRtg = 0.094333 + 0.652988 * Previous NetRtg` (display rounded).

Use only the observed trade-window analysis **in-season** observations with trade/prediction dates on or
after **2023-07-01**, complete 20-game blocks, and strictly pre-trade input games.
All the team forecasting baseline training labels matured before that cutoff. Earlier trades and
offseason trades are excluded; both baselines use identical observations.
No player-history threshold or player statistics enter the evaluation.

Bias below is **predicted minus actual**. Mean/median error are **actual minus
predicted**; positive error means the team outperformed its forecast, not that
the trade benefited it causally. Units are points per 100 estimated possessions.

| Sample | Baseline | Events / team observations | MAE | RMSE | Bias | Mean error | Median error |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| All in-season trades | Carry-forward | 54 / 116 | 4.322 | 5.428 | +0.251 | -0.251 | -0.067 |
| All in-season trades | Fixed regression | 54 / 116 | 4.484 | 5.538 | +0.852 | -0.852 | -0.766 |
| Verified one-for-one | Carry-forward | 15 / 30 | 4.529 | 5.565 | -0.217 | +0.217 | +0.214 |
| Verified one-for-one | Fixed regression | 15 / 30 | 4.721 | 5.781 | +0.471 | -0.471 | +0.456 |
| Other verified trades | Carry-forward | 39 / 86 | 4.249 | 5.379 | +0.414 | -0.414 | -0.067 |
| Other verified trades | Fixed regression | 39 / 86 | 4.401 | 5.451 | +0.985 | -0.985 | -1.300 |

Carry-forward has lower MAE and RMSE in every reported group. The regression's
advantage on the team forecasting baseline's retrospectively trade-free sample did not transfer to
these trade observations. These are descriptive results on an already-examined,
exploratory period; 30 one-for-one team observations represent only 15 events.
Related teams and overlapping trade windows are not independent evidence.

Examples are the first three chronological eligible one-for-one packages,
selected without looking at errors. Names identify transactions only.

| Date | Team: incoming / outgoing | Previous / carry-forward | Fixed regression | Actual next 20 | Actual minus regression |
| --- | --- | ---: | ---: | ---: | ---: |
| 2024-01-23 | MIA: Rozier / Lowry | -0.660 | -0.337 | +1.540 | +1.876 |
| 2024-01-23 | CHA: Lowry / Rozier | -14.944 | -9.664 | -9.036 | +0.628 |
| 2024-02-01 | HOU: Adams / Oladipo | -2.800 | -1.734 | +0.295 | +2.029 |
| 2024-02-01 | MEM: Oladipo / Adams | -4.213 | -2.656 | -9.939 | -7.283 |
| 2024-02-07 | BOS: Tillman / Stevens | +8.962 | +5.946 | +17.692 | +11.746 |
| 2024-02-07 | MEM: Stevens / Tillman | -6.065 | -3.866 | -7.812 | -3.946 |

Prediction-date, mature-training-label, complete-window, shared-row and duplicate
trade-team checks passed. Fixed coefficients agree with direct prediction, and
The original the team forecasting baseline coefficients and all earlier scripts are unchanged.
Predictions, metrics, examples and the retained model reference remain in
`trade_baseline_evaluation`. No new model, feature, data collection or export.
**Forecast errors are not causal trade effects. Stop after the historical trade forecast evaluation; no player
or further trade-impact modeling has begun.**

## Incoming minus outgoing historical BPM

Added only `bpm_trade_comparison.R`. Reuse the retained the observed trade-window analysis observations and
registry audit:

    source('trade_net_rating_impact/bpm_trade_comparison.R')
    bpm_trade_comparison <- compare_trade_bpm()

Select existing **in-season, verified one-for-one** observations with complete
20-game team windows. This descriptive analysis uses all available historical
dates, 2016-02-18–2026-02-05, rather than claiming an untouched holdout.

BPM comes from the existing Basketball Reference advanced caches. Reuse the
validated NBA-ID/BRef-name mapping; select the published all-team total for a
multi-team player-season, or the unique single-team record. Use each player's
latest finite, validated season value whose league regular season ended strictly
before the trade. Never use the current unfinished season or a player's early
last appearance as evidence that current-season BPM had matured. Retain source
years/dates; no roster reconstruction, additional player statistics or model fit.

UTF-8 name handling preserves accented names. Published annual values matched
6,569 corresponding existing prior-BPM records exactly. Six team observations
use an older last-available season for at least one player. The cache does not
verify as-published historical methodology/revision vintages, and even valid
completed-season BPM can be stale or noisy.

Of **56 candidate trades / 112 team observations**, **54 trades / 108 observations**
have BPM for both players. Two trades / four sides are excluded: Svi Mykhailiuk
in February 2019 and Isaiah Roby in January 2020 had no completed NBA season.
Missing BPM is not imputed or replaced by full current-season values.

**Pearson correlation between BPM difference and observed net-rating change:
+0.0969**, a very weak positive association. BPM difference is incoming minus
outgoing; the outcome is the observed trade-window analysis's actual post-minus-pre net rating, not a
forecast residual or a causal trade effect.

| Incoming player relative to outgoing | Team observations | Mean observed net-rating change |
| --- | ---: | ---: |
| Higher BPM | 53 | +0.72 |
| Lower BPM | 53 | -0.68 |
| Equal BPM | 2 | +2.75 |

The higher/lower groups contain opposite sides of the same 53 trades; the equal
group is one trade. The two sides are not independent observations. Correlation
uses all 108 complete observations. Group means are descriptive; no significance,
predictive-accuracy or causal-improvement claim follows.

The same three in-season examples as the historical trade forecast evaluation were fixed before examining this
association. All BPM figures below are from the completed **2022-23** season.

| Date | Team: incoming / outgoing | Incoming BPM | Outgoing BPM | BPM difference | Observed net-rating change |
| --- | --- | ---: | ---: | ---: | ---: |
| 2024-01-23 | MIA: Rozier / Lowry | -0.6 | +0.2 | -0.8 | +2.20 |
| 2024-01-23 | CHA: Lowry / Rozier | +0.2 | -0.6 | +0.8 | +5.91 |
| 2024-02-01 | HOU: Adams / Oladipo | +0.6 | -2.1 | +2.7 | +3.09 |
| 2024-02-01 | MEM: Oladipo / Adams | -2.1 | +0.6 | -2.7 | -5.73 |
| 2024-02-07 | BOS: Tillman / Stevens | +1.9 | -2.8 | +4.7 | +8.73 |
| 2024-02-07 | MEM: Stevens / Tillman | -2.8 | +1.9 | -4.7 | -1.75 |

There is a favorable difference in group averages but little linear association
overall. BPM difference is not an expected team net-rating change: playing time,
availability, other personnel moves and schedules remain relevant and unmodeled.
This is insufficient evidence to treat BPM difference as a trade-value forecast.

Completed-season cutoffs, player/side IDs, antisymmetric swap differences and
existing observed-change identities passed checks. Earlier scripts are unchanged.
Lookups, source dates, missing cases, comparisons and examples remain in
`bpm_trade_comparison`. No models, additional features, data collection or exports.
**Stop after the historical BPM comparison; no subsequent modeling has begun.**

## Expanded training sample feasibility

Added only `expanded_trade_coverage.R`. Reuse the retained registry, the observed trade-window analysis
windows and the historical BPM comparison completed-season BPM lookup:

    source('trade_net_rating_impact/expanded_trade_coverage.R', encoding='UTF-8')
    expanded_trade_coverage <- audit_expanded_trade_coverage()

This audit covers verified **in-season, two-team** trades. Preserve the data inventory's
mutually exclusive categories: multi-player includes bundles sent for assets;
player-for-assets denotes its single-player category. Offseason and verified
multi-team events are outside this comparison. Each team retains its complete
incoming/outgoing player records, NBA IDs, BPM and source-season dates in memory.
A known empty side is valid, not missing data or zero BPM. No package BPM feature
is calculated. Every exchanged NBA player must have the historical BPM comparison-valid historical BPM.

Train events have all available team outcome windows completed strictly before
2023-07-01; test events occur on or after that date. All sides of an event share
a partition. No cutoff-boundary or invalid-date/identifier cases remain.

| Trade category | Unique trades | Team observations | Train trades | Train team observations | Test trades | Test team observations |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| One-for-one | 54 | 108 | 39 | 78 | 15 | 30 |
| Multi-player | 60 | 118 | 43 | 84 | 17 | 34 |
| Player-for-assets | 36 | 69 | 24 | 45 | 12 | 24 |
| **Total** | **150** | **295** | **106** | **207** | **44** | **88** |

Coverage starts with 167 verified events / 334 team sides: one-for-one 58/116,
multi-player 72/144, and player-for-assets 37/74. Incomplete 20-game windows
exclude **19 sides across 12 events**, leaving 160 events / 315 sides. Missing
historical BPM then excludes **20 sides across 10 events**: two one-for-one
events / four sides and eight multi-player events / 16 sides. Missing BPM is
not imputed. The registry additionally flags **42 in-season incomplete/ambiguous
events**, excluded before these counts; **28 verified in-season multi-team
events** are outside the requested categories. These are not assumed nonexistent.

Following the observed trade-window analysis's per-team window policy, five retained training events have
only one usable side (two multi-player, three player-for-assets). All test events
have both sides. Exclusion event counts can overlap retained event counts.

Among the eligible 295 observations:

- **118 sides / 60 events** involve multiple incoming or outgoing players.
- **72 sides / 38 events** have a known empty incoming or outgoing player group;
  this includes two multi-player-for-assets bundles, with three retained sides.
- **208 sides / 135 events** have the existing recorded-trade flag within
  plus/minus 30 calendar days for the same team. They are retained. This flag
  does not measure all roster changes or imply stable personnel elsewhere.

Training grows from 39 to **106 events** (2.72 times) and from 78 to **207 team
observations** (2.65 times, +129). Testing grows to **44 events / 88 sides**.
This supports an initial, simple player-package predictor experiment, with
limited precision: team sides and overlapping windows are dependent, broader
packages differ from swaps, nonplayer assets are not measured by BPM, and the
one-for-one test subset still contains only **15 events / 30 sides**. Added
coverage may help study package changes; it does not establish better accuracy
or transfer to hypothetical one-for-one swaps. Previously examined test periods
are exploratory rather than an untouched final holdout.

Complete player-group retention, historical availability, unique team/event keys,
event-level partitions and exact agreement with the historical BPM comparison's one-for-one BPM records
passed checks. Earlier result objects and scripts are preserved. No model,
package aggregation, new impact calculation, data collection or export.
**Stop after the expanded trade-coverage audit; no training or feature engineering has begun.**

---

## Additional preserved diagnostic: improved_lineup_identifier.ipynb

## Decision: NO-GO for further investment in this lineup-fit methodology

Residual persistence is weak, inconsistent and not useful for out-of-sample prediction. None of the pooled residual correlations approaches 0.15, no exposure achieves anything near a 3-5% RMSE reduction, and the best reduction is only about 0.04%. No exposure improves RMSE in more than three of six seasons. The player-only 2021-2025 gains are approximately -0.01%, +0.09%, -0.33%, -0.27%, so this finding does not depend exclusively on 2026. All season-block RMSE-gain intervals include zero; even their upper bounds are below 1%. Team-quality control does not rescue the result.

| Possessions/window | Control | N | Raw r | Residual r | MAE: additive / +residual | RMSE: additive / +residual | RMSE gain | RMSE wins |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| 25 | Player quality only | 2,868 | 0.021 | 0.013 | 26.23 / 26.22 | 32.93 / 32.93 | -0.01% | 3/6 |
| 25 | Prior team quality | 2,868 | 0.021 | 0.013 | 26.22 / 26.22 | 32.92 / 32.92 | -0.01% | 3/6 |
| 50 | Player quality only | 1,122 | 0.025 | 0.014 | 18.68 / 18.66 | 23.29 / 23.28 | +0.04% | 3/6 |
| 50 | Prior team quality | 1,122 | 0.025 | 0.015 | 18.67 / 18.66 | 23.32 / 23.31 | +0.04% | 2/6 |
| 100 | Player quality only | 445 | 0.114 | 0.083 | 13.19 / 13.21 | 16.57 / 16.62 | -0.29% | 2/6 |
| 100 | Prior team quality | 445 | 0.114 | 0.085 | 13.23 / 13.26 | 16.62 / 16.67 | -0.33% | 2/6 |
| 200 | Player quality only | 161 | 0.098 | 0.054 | 11.35 / 11.35 | 14.21 / 14.25 | -0.30% | 3/6 |
| 200 | Prior team quality | 161 | 0.098 | 0.055 | 11.32 / 11.35 | 14.17 / 14.22 | -0.32% | 3/6 |

Positive RMSE gain means lower error after adding initial residual performance. Sample sizes are distinct lineup-seasons within each exposure, not disjoint samples across exposures. Actual mean exposure ranges by season are about 27.6-27.9 / 27.6-27.9 possessions for first/second 25-possession windows, 53.0-53.6 / 52.9-53.8 for 50, 103.3-104.2 / 103.1-104.2 for 100, and 202.5-204.5 / 202.0-205.3 for 200. Full offensive/defensive exposure and minute summaries are above. The 200-possession sample has as few as 18 lineups in an evaluated season and cannot support a favorable chemistry claim.

Recommend against further investment in this lineup-fit methodology on the present evidence. This is a practical screening decision, not proof that chemistry never exists. Retain aggregate player-quality controls; do not infer predictable fit for hypothetical lineups from these results. No follow-on experiment is started.

## Interpretation and limitations
The decision follows the summary and seasonal results; no additional optimization follows. Requiring two windows creates survivorship bias, including selection on coaches' continued use. A shared additive forecast error is subtracted from both windows and can mechanically induce residual correlation; correlation by itself is not proof of persistence. Historical team control and within-team-season centering help diagnose this but cannot remove all omitted team/player quality, schedule, opponents, coaching or availability. Initial possessions are unavailable for hypothetical lineups that have never played together. Even positive persistence would justify investigation only, not establish predictable chemistry for new combinations. Whole-stint overshoot means requested exposure is not exact; actual exposure and sample sizes are reported. Season-block intervals condition on fitted coefficients and do not capture all shared-player dependence or model-fitting uncertainty. The 2026 season was previously examined, so the 2021-2025 summary is reported separately.

---

## Additional preserved diagnostic: additive_lineup_valuation.ipynb

## Recommendation: sufficient coverage for a small, separately approved predictive experiment

**Go on data feasibility only**, using the >=25-minute population as a practical reference. There are 7,826 pairs from 3,663 underlying lineup-season-team observations and 3,987 core-season-team observations, with 3,773 distinct alternative-player ID pairs. Annual >=25-minute counts range from 783 to 1,152 pairs, spanning 26-29 teams per season; this is not an isolated-season or tiny-sample opportunity. There are 6,879 pairs before 2026 and 947 in 2026 (436 lineups, 490 cores). The latest year is already exposed and is not a pristine holdout. This is a different feasibility question from the earlier analysis's weak absolute-rating prediction results; those results are preserved, not reversed or reinterpreted as a validated trade model.

| Minimum minutes, both | Pairs | Unique lineups* | Unique cores* | Alternative-player pairs | Teams | Seasons |
|---|---:|---:|---:|---:|---:|---:|
| 5 | 89,120 | 20,656 | 26,449 | 12,655 | 30 | 8 |
| 10 | 36,844 | 10,857 | 13,346 | 8,733 | 30 | 8 |
| 15 | 19,613 | 6,913 | 8,112 | 6,407 | 30 | 8 |
| 25 | 7,826 | 3,663 | 3,987 | 3,773 | 30 | 8 |
| 50 | 1,972 | 1,360 | 1,243 | 1,434 | 30 | 8 |
| 100 | 486 | 489 | 348 | 423 | 30 | 8 |

*Lineups and cores in this table are team-season observations, not globally distinct player-ID sets. The full audit separately reports cross-season ID-set uniqueness. Global alternative-player pairs count each unordered NBA-ID pair once across all cores and seasons. Samples are nested across playing-time thresholds and must not be added together.

At >=25 minutes, the median lineup appears in four pairs (90th percentile seven, maximum 15), and 90.25% appear more than once. Thus 7,826 pairs are not 7,826 independent observations. Core repetition and repeated alternative-player contrasts introduce additional dependence. A future experiment must split chronologically and keep all edges from a team-season together; splitting only by core is insufficient because one lineup participates in multiple cores. Dependence-aware uncertainty and underlying-lineup/core counts must accompany pair metrics.

The >=25-minute net-rating difference has mean -0.63, median -0.99, SD 24.13, interquartile range -16.14 to +14.88 and 5th-95th percentiles -40.39 to +39.92. The sign follows deterministic NBA-ID ordering, not a quality/performance ranking. Median absolute difference is 15.52 points per 100 possessions. At >=100 minutes, only 486 pairs remain, from 489 lineup-season observations and 348 cores (46-90 pairs per year). Use that as a smaller reliability sensitivity, not the only basis for broad claims. At >=5 minutes, 89,120 pairs come with much greater reuse and outcome noise (SD 49.12), so their large count is not equivalent to strong evidence.

These counts justify testing whether prior alternative-player quality differences predict within-core contrasts in a small subsequent experiment, **not a claim that they will succeed, identify chemistry or estimate causal replacement/trade effects**. No predictor-outcome associations or predictive models were fitted in this audit. No subsequent experiment is begun without a new instruction.

## Recommendation and limitations
The numerical feasibility recommendation follows the audit. A large edge count is not a large independent sample: one lineup can appear in many pairs and the same team-season core can generate multiple related contrasts. The same four-player identities can also recur across years; alternative-player pairs recur across cores. Any future chronological test must keep each team-season together, prevent shared-lineup leakage and account for team/core dependencies rather than randomly split edges.

These are full-season observational contrasts, not controlled or necessarily contemporaneous replacements. Opponent strength, injuries, availability, game state, coaching and timing can differ between the lineups. Requiring both lineups to accumulate minutes creates survivorship bias; prior-player eligibility excludes rookies and insufficient histories. Historical metric/model vintages are unverified. Quality differences are descriptors, not fitted predictions, and observed net-rating differences are not causal trade effects. Counts do not establish that replacement outcomes can be predicted. No modeling or trade simulation follows automatically.

## Documentation gap

No standalone README was found in player performance translation. Its source implementation and validated transaction logic are preserved in the full recovery archive and the untouched external project; unsupported historical performance numbers are not invented or marked verified. No old predictive experiment was rerun for consolidation.


## Offseason outcome validation (2026-11-26)

The exact frozen BPM >=0 / individual needs >0 rule was evaluated using the 161-event registry, keeping both sides and existing sources unchanged. Of 78 outside-regular-season events, 75 have complete final-20/next-first-20 regular-season windows and 69 retain completed-season BRef BPM, >=50 minutes and supported skill/league benchmarks. Three lack 2026-27 windows; six fail BPM/exposure. Actual schedules handle lockout, COVID, postseason and preseason dates. Rubio/Prince uses the retained officially confirmed August 3, 2021 effective date in memory, preserving the August 2 source record. Offseason skills use the completed season; in-season profiles retain their original recent/fallback rules.

Eligibility, profiles, categories and 43 offseason favorable identities were frozen before outcomes, with digest `43b066cb424de6ef046b5248ac1a9985f8f155bbdd52cc5e7afe5e8181d1574c`. Full methodology, all exclusions, condition tables, secondary outcomes and the embedded figure are in [the notebook](historical_trade_evaluation.ipynb) and [README](README.md).

| Population | Events / sides | Improved / favorable | Favorable rate | Favorable mean / median NetRtg change | Unconditional / non-favorable rate | Mean advantage over non-favorable |
| --- | --- | --- | ---: | --- | --- | ---: |
| In-season | 66 / 132 | 22 / 37 | 59.5% | +1.394 / +1.082 | 50.0% / 46.3% | +1.812 |
| Offseason | 69 / 138 | 25 / 43 | 58.1% | +1.776 / +1.075 | 50.0% / 46.3% | +1.896 |

The 95% event/shared-window-component interval for the offseason-minus-in-season favorable-rate difference (-1.3 percentage points) is [-24.5, +21.9] pp. The difference in favorable/non-favorable rate contrasts is also -1.3 pp, interval [-26.0, +23.6]; the corresponding mean-change contrast difference is +0.084 [-2.483, +2.483]. These do not demonstrate a meaningful population difference or equivalence.

The original the earlier analysis 17/24 (70.8%), +1.979 and [+0.356, +3.659] favorable-subgroup event-bootstrap result reproduce exactly. At the earlier analysis entry, the potentially unexamined in-season cohort had 14 events / 28 sides: only 5/10 favorable sides improved (50.0%; CI 14.3%-83.3%). The potentially unexamined offseason cohort had 20 events / 40 sides: 5/13 improved (38.5%; CI 15.4%-63.6%), mean +0.501, median -0.384. The latter is below its 42.5% unconditional and 44.4% non-favorable point rates. Previous offseason observations performed better (20/30 favorable sides improved across 49 events). Sample sizes and broad uncertainty limit inference. **All 135 evaluated events are now outcome-examined in the earlier analysis; these historical entry classifications must not be reused as current unexamined/independent holdouts.**

Primary uncertainty uses 2,000 multinomial resamples, seed 20261126, joining events linked by either team's identical pre/post windows and preserving both sides. There are 62 in-season / 54 offseason connected components and 127 / 123 unique team windows. Event-only reference intervals, inverse window-frequency weighting and shared outcome-season block draws are retained. Unique-window favorable rates are 60.3% / 54.6%, with rate-advantage intervals still including zero. Component mean-advantage intervals are [+0.028,+3.685] / [+0.330,+3.451]; season intervals are [-0.142,+3.962] / [+0.647,+3.338]. Positive aggregate mean associations do not establish causality or prospective usefulness, especially given weaker less-examined cohorts and prior publication-vintage uncertainty.

Retrospective continuity uses full prior-season team minutes of players positively appearing in the next first 20 games, with the outgoing player removed from numerator and denominator for adjusted groups. Adjusted median continuity is 64.5%, IQR 53.5%-75.2%. The <60%, 60%-<80%, >=80% groups contain 54, 63, 21 sides; favorable results are 13/20, 11/22, 1/1, against unconditional rates 51.9%, 44.4%, 61.9%. One high-continuity favorable case cannot support inference. No reliable monotonic continuity benefit appears. On thirteen team sides, the outgoing player had no prior-season minutes on the focal team. Transaction-calendar coverage is available for 92/138 sides; incomplete older records yield lower-bound turnover counts. Appearance absence is not a verified departure, signing/re-signing is distinguished, and none of this retrospective information enters recommendation inputs or eligibility.

Executed integrity: 17 PASS, 0 FAIL, 3 NOT VERIFIED. Original event/favorable identities, ratings, bootstrap, frozen inputs, source checksums, all prior notebook cells, preserved lineup/skill function ASTs and all 40 canonical references pass. Historical publication vintages, exhaustive contractual membership/transaction coverage and independent/causal validation remain unverified. No new data, predictive model, regression, threshold optimization, lineup model, export or simulation was introduced.

**Conclusion/stopping decision:** offseason observations provide useful additional descriptive and cautionary evidence, not independent confirmation of the original 70.8% finding. Keep in-season and offseason populations separate. Do not promote the rule as validated, infer a continuity mechanism, or automatically begin another analysis.

## Opponent/venue adjustment (2026-11-27)

The unchanged 66 in-season events / 132 sides / 37 favorable identities reproduce before adjustment (22 successes; raw favorable mean +1.394). No offseason event, window, BPM/skill source, eligibility decision or recommendation threshold changed.

One prespecified regularized SRS-style system uses current-season possession margins strictly before each game date, with 20-game team priors at 0.5 times preceding completed-season strength and a 200-game home-advantage prior from the preceding season. Initialize the first available season with zero team strength and home advantage 3 points/100. Center all team strengths, update only after each date, and possession-weight both corrections over the original 20/20 windows. Y2 = raw + opponent strength - signed home advantage remains primary; Y1 omits the direct venue subtraction.

All 20,348 cached regular-season games (2009-10 through 2025-26) receive pregame ratings; all 132 evaluation sides have complete coverage. An essential neutral-site field was absent in the retained schedules: after reporting the blocker, a limited external venue-calendar lookup supplied 30 international, 88 bubble and six Cup-semifinal overrides. No statistical data, player ratings, trades or scores were collected. The exact inline calendar and sources are retained in `trades.py` and the notebook; designated home applies to other relocated domestic venues.

| Outcome | Favorable improved | Unconditional / non-favorable improved | Mean favorable / non-favorable change | Mean advantage (95% component CI) |
| --- | --- | --- | --- | --- |
| Y0 raw | 22/37 (59.5%) | 50.0% / 46.3% | +1.394 / -0.418 | +1.812 [+0.028,+3.685] |
| Y1 opponent | 21/37 (56.8%) | 46.2% / 42.1% | +1.213 / -0.554 | +1.767 [-0.021,+3.610] |
| Y2 opponent + venue | 20/37 (54.1%) | 45.5% / 42.1% | +1.070 / -0.689 | +1.759 [-0.026,+3.539] |

Y2's favorable-rate interval is 36.8%-71.4%. Its rate advantage over non-favorable is +11.9 pp [-9.0,+33.7]. Paired Y2-minus-Y0 changes: favorable rate -5.4 pp [-18.8,+6.7], rate advantage -1.2 pp [-15.1,+11.5], mean advantage -0.053 [-0.486,+0.392]. Thus the adjustment neither strengthens validation nor establishes a reliable deterioration. Conditional component intervals use 2,000 fixed-seed shared draws preserving paired sides and exact shared windows (62 components / 127 unique team windows). Inverse-window-weighted favorable rates are 60.3%, 57.5%, 54.8%; Y2 season-block mean-advantage interval [-0.057,+3.703] includes zero. Rating-estimation uncertainty is not bootstrapped.

The original 46-event population moves from 17/24 raw to 15/24 Y2 successes. The 14 previously potentially unexamined events remain 5/10; the other six events remain 0/3. These are historical exposure labels, not current unexamined/independent holdouts. Season summaries span 2010-11 through 2025-26; the latest two seasons yield 0/3 and 1/5 Y2 favorable successes. Four mutually exclusive condition groups plus four no-need abstentions are fully reported. Joint conditions have better point outcomes than the alternatives but do not isolate an incremental causal needs effect.

Y1 flips nine total improvement labels; Y2 flips ten (two decline-to-improvement, eight improvement-to-decline). Six Y2 flips are favorable (two gains, four losses); four are non-favorable (all losses). All six favorable cases, including both directions, are displayed with player identities, BPM/needs scores, schedule/venue changes and adjusted outcomes. No selective reporting or new eligibility exclusions.

Integrity: 14 PASS, 0 FAIL, 3 NOT VERIFIED. Exact identities/raw aggregates, all 36 previous notebook cells, all 30 inherited helper ASTs, source hashes, 40 canonical lineup checks, units/weights/date provenance/signs and paired/shared-window resampling pass. Reversing every score from 2023-01-02 onward leaves all 31,976 earlier/same-date pregame estimates bitwise unchanged. Historical BPM publication vintages/independence, exhaustive special-venue completeness and causal/prospective effectiveness remain unverified.

**Decision:** schedule-aware Y2 is methodologically preferable as an adjusted diagnostic, but it does not validate the frozen rule or improve the historical evidence. Retain it alongside unchanged Y0 without selecting for success rate. At most one final prespecified ridge-logistic comparison using only existing BPM difference and needs alignment is reasonable for prototype feasibility, with fixed event-grouped chronology/mature training labels and explicit prior-exposure limitations; it has not been implemented. No extended rule optimization, lineup work, data expansion, trade simulation or subsequent experiment. Results, uncertainty, all condition/cohort/season tables and one compact three-panel figure are appended to the existing notebook. Stop after the earlier analysis.

## Final simple comparison (2026-11-27)

Prior-season PER coverage is 132/132 sides / 66/66 trades. Exactly M0-M8 were evaluated with fixed penalties, training-only scaling, four retained rule abstentions and explicit fitted needs missingness. Grouped leave-one-trade-out holds out 62 complete shared-window components. At the retrospective fixed 37-side coverage, raw precision is M0 22/37, M1 20/37, best fitted M2 19/37; adjusted precision is M0 20/37, M1 19/37, best fitted M7 14/37. Adjusted recommended means are +1.070, +0.783, -0.840 respectively. Natural thresholds, all requested metrics, bilateral counts and descriptive two-feature coefficients are in the notebook.

Expanding chronology covers 56 trades / 112 sides after ten-event warm-up, using 10-59 mature training events and excluding held-out shared-window components. At 31 recommendations, adjusted M0 is 17/31 versus M2/M7 13/31 and M1 14/31; raw M0 is 20/31. PER slightly reduces chronological ridge RMSE but worsens recommendation quality. No fitted model meaningfully outperforms the existing rule. Pooled LOTO AUC/ranks are particularly unstable with weak predictors and fold-varying prevalence/intercepts; no alternative experiment, score reversal, tuning or additional feature was tried.

**Prototype decision:** retain the transparent BPM-plus-needs M0 heuristic; PER substitution or a fitted probability/effect model is unsupported. All results are exploratory CV on previously examined outcomes, not independent/causal validation; fixed-coverage rankings are retrospective. Integrity: 13 PASS, 0 FAIL, 2 NOT VERIFIED. All earlier notebook cells, source data, preprocessing and lineup work are preserved. No collection, exports, extra plots or new files. Stop after the earlier analysis.

## Historical fixed-rotation backend validation (2026-11-27)

The checkout contains the earlier analysis backend and frozen rule, but no separate the earlier analysis simulator app. All 66/132 records and exact 37 favorable identities reproduce: 22/37 raw, 20/37 adjusted improvements. Validated pre/post lineup windows support 50 events / 100 sides, with 27 favorable (17 raw / 15 adjusted successes), and 15 zero-outgoing-exposure sides. The original 40 the earlier analysis attribute summaries reproduce on the original 92 sides without rerunning the earlier analysis resampling or the earlier analysis model comparisons.

Primary composition comparisons freeze pretrade player profiles for both simulated and actual post lineups, using the inherited 90% exposure-coverage convention: 60 sides / 44 events for box/composition attributes, only three for absolute mean BPM. Missing profiles remain explicit; additive simulated changes can be known by cancellation without recovering actual full-rotation levels. Of 1,648 repeated post team-trade-player slots, 385 lack prior BPM and 161 lack a qualifying box profile, representing average missing player-minute shares 15.8% / 2.4%. No profile recovery/imputation or new usage concentration feature was introduced.

On common observations, pooled 3P% MAE is 0.682 versus 0.781 pp (12.7% reduction), TS 0.660 versus 0.733 pp (9.9%). Eight of twelve box/composition summaries improve point MAE, while several fail; mean-BPM N=3 is not evidence of reliable accuracy. Exact four-teammate replacements cover only 5.0% of actual post minutes on average; all simulated identities including unchanged lineups cover 28.9%. There are 494 matched records across 50 sides; only 50 of 100 sides have any exact-core match. Individual simulation/adjusted-NetRtg correlations are weak (-0.086 to +0.119); small supportive-favorable subgroups are inconsistent and do not establish incremental value. No combined lineup recommendation was invented.

Actual bilateral improvement counts are raw 18/30/18 and adjusted 14/32/20 (both/one/neither), distinct from one bilateral favorable screen caused by a BPM tie. The notebook contains all 66 bilateral summaries and representative successful/unsuccessful examples, with low-coverage observed composition masked. One inherited transaction needs completion-status review: 2022-01-10 DEN/DET Bol-McGruder has the outgoing McGruder still playing for Detroit afterward and no Bol appearances. The local source contains no cancellation record; completion/rescission was not independently verified, and the required population was not changed.

**Conclusion:** the available backend reproduces the method and can support clearly labeled fixed-rotation prototype illustrations. It does not adequately forecast full future rotations, validate a player-fit score or demonstrate causal/predictive NetRtg gains. A separate the earlier analysis app was not available to test. Integrity: 14 PASS, 0 FAIL, 3 NOT VERIFIED. Prior 47 cells, source data and lineup functions are preserved; no model, threshold optimization, generator, external collection, exports or new files. Stop after the earlier analysis.


## Corrected final validation and standalone backend handoff (2026-11-27)

Research is complete. Source transaction rows are preserved; a separate sourced overlay marks the Jan 10, 2022 DEN/DET Bol?McGruder record rescinded effective Jan 13. NBA/AP and BRef transaction records confirm the correction. Both sides are excluded from final completed-trade validation only; earlier 66/132 research outputs remain unchanged. A focused route/appearance audit flags that event plus Adams/Oladipo and Dieng/Plumlee, whose completed status is confirmed by transaction-specific team releases. Absence from a receiving team's games is not exclusion. No further persistent-origin or recorded-route-conflict signal was found; no exhaustive collection project was undertaken.

| Corrected final result | Raw NetRtg | Opponent + venue adjusted NetRtg |
| --- | ---: | ---: |
| Completed trades | 65 | 65 |
| Team observations | 130 | 130 |
| Favorable assessments | 36 | 36 |
| Favorable assessments improved | 21 | 19 |
| Recommendation coverage (%) | 27.7 [21.2, 34.3] | 27.7 [21.2, 34.3] |
| Favorable improvement (%) | 58.3 [41.9, 74.4] | 52.8 [35.3, 69.7] |
| Unconditional improvement (%) | 50.0 [41.3, 59.0] | 45.4 [37.1, 53.2] |
| Non-favorable improvement (%) | 46.8 [35.3, 57.3] | 42.6 [32.1, 52.7] |
| Mean favorable change | 1.267 [-0.268, 2.827] | 0.932 [-0.459, 2.326] |
| Median favorable change | 0.985 [-0.863, 3.452] | 0.987 [-0.999, 2.878] |
| Mean non-favorable change | -0.406 [-1.402, 0.587] | -0.692 [-1.669, 0.255] |
| Rate advantage over unconditional (pp) | 8.3 [-6.0, 23.4] | 7.4 [-7.9, 23.1] |
| Rate advantage over non-favorable (pp) | 11.5 [-8.7, 32.3] | 10.2 [-11.1, 31.5] |
| Mean advantage over non-favorable | 1.673 [-0.214, 3.583] | 1.623 [-0.125, 3.417] |

These corrected results use the original assessments, outcomes and frozen source periods, with updated 2,000-draw event/shared-window-component intervals (61 components / 125 unique team windows) and retained season sensitivity. The adjusted favorable rate is 19/36 (52.8%) and its mean advantage remains inconclusive. No the earlier analysis fitted model or additional research experiment was run.

Corrected lineup coverage is 49 events / 98 sides, 26 favorable (16 raw / 14 adjusted improvements), 15 zero-exposure sides and 494 exact-core matched records. Absolute BPM comparisons remain N=3; box/composition comparisons are N=59. Pooled 3P% MAE is 0.693 versus 0.793 pp for no change; TS is 0.668 versus 0.741 pp. All attribute errors are in the notebook and handoff README. Bilateral improvement counts are raw 18/29/18 and adjusted 14/31/20 (both/one/neither), not causal trade gains.

Two standalone modules consolidate the existing methodology: `trade_assessment.py` exposes snapshot loading, team needs, player profiles, reciprocal frozen screening, preliminary selected-team/outgoing candidate generation and the immutable-source correction overlay; `lineup_simulator.py` exposes independent fixed-rotation scenarios with all 40 existing attributes, native units, exposure and missingness. They share existing rate/rule/lineup functions. The unchanged score/clock/identity validation block was extracted from core preparation into `validated_lineup_source` for lazy reuse rather than duplicated. No separate frontend or deployment was built.

Fresh-process tests reproduce all 130 corrected screening sides and 98 supported sides / 3,920 attribute summaries, plus invalid-input, reciprocal, missing-source, zero-exposure, generation and shortlisted-candidate scenarios. Runtime measurements and final integrity checks are appended in the earlier analysis; historical outputs remain preserved. The README is now a developer handoff with dependencies, paths, supported dates, examples, structured outputs and corrected results, followed by archived prior README notes. Source datasets remain external and unchanged; there are no new datasets, model exports, notebooks or unnecessary scripts.

**Final use:** Model 1 is a historically evaluated screening heuristic; Model 2 is a descriptive fixed-rotation personnel scenario. Neither establishes independent prediction, causality, future rotations, fair value or financial/legal feasibility. Generated candidates satisfy only the selected team's preliminary rule and may be implausible for the counterparty. Stop after consolidation, functional testing and handoff; no further research or implementation analysis is begun.

Final the earlier analysis integrity: 22 PASS, zero FAIL, one NOT VERIFIED (independent/causal validity and historical vintages), one NOT ASSESSED (contract/financial/legal feasibility). The original the earlier analysis scenario digest and composition-error summaries reproduce under the shared validation extraction. Fresh-process timings: construction 8.14 s, warm bilateral screening 0.045 s, warm bilateral lineup scenario 0.216 s, selected-team generation 30.85 s, specified-outgoing generation 4.83 s. A separate fresh process also initializes Model 2 directly. The backend handoff is complete; stop after the earlier analysis.


## Backend improvements completed

Keep N0/Q0 screening: fixed needs/BPM variants and successful-team peer ranking do not convincingly improve it at comparable coverage. Adopt explicitly named S2_role for descriptive rotation scenarios, preserving legacy S0. On identical 98 sides, incoming MPG MAE improves 10.129 to 7.111, total allocation error 138.327 to 135.633, and all 12 primary composition MAEs improve at N=59. Exact lineup overlap does not improve; BPM composition remains N=3. S1/S2 and successful-peer comparisons remain optional. The five primary tables, reproducibility checks and named APIs are now documented in the README and existing notebook.

## Exposure-adjusted screening completed

Exactly M0-M4 were evaluated with fixed pre-date allocations and prior BPM, without fitting or threshold search. Q2 is fully identified on 82/98 supported sides (47 events); 16 partial cases remain unavailable. Unknown unchanged teammate terms cancel. F1 reuses seven weak-category directions and >=90% change coverage. Realized utilization/rotation/context is retrospective diagnosis only.

On identical 82 sides, adjusted successes are M0/M1 14/26 (53.8%), M2 11/22 (50.0%), M3 12/24 (50.0%), M4 10/21 (47.6%); mean adjusted changes are +0.875,+0.875,+0.001,+0.504,+0.100. Paired differences are inconclusive with unfavorable point estimates for M2-M4. Matched 21-recommendation comparisons offer no useful advantage. Recent M3/M4 results are especially weak. None of the formerly less-examined 14 events has lineup support. Common bilateral counts are M0 one versus M2/M4 zero among 35 fully supported events.

Q1 ranking changes no natural decisions. Top nine full-pool favorable recommendations improve 3 to 5 adjusted successes and top 18 improve 8 to 10, but paired intervals include zero, common-pool success counts are unchanged and recent ranking results are mixed. Keep only as optional exploratory ranking. Failure diagnoses suggest more realized roster disruption among failures, but common-sample expected/realized incoming-MPG correlations with adjusted improvement are only +0.070/-0.009. Including displaced teammates does not improve the quality association.

Decision: retain original screener and independently preserve S2_role. Reject Q2/F1 screening as replacements; keep them descriptive. No generator integration or combined score. Warm bilateral screen/simulation costs are 0.068/1.210 s; cached Q2 arithmetic is 0.00034 s per side excluding allocations. Principal checks: 18 PASS, zero FAIL, two NOT VERIFIED. Retained 61-component and conservative 51-component any-shared-game intervals agree. Original data, APIs and inherited notebook cells are unchanged. Four primary tables and all detailed objects remain in the existing notebook. No new data, models or exports; stop after the earlier analysis.


## Expanded population feasibility

The combined existing sources contain 543 unique packages (503 original groups plus 40 new groups; five additions repair existing groups). Complete NBA-player directions cover 529 packages, including 97 whose asset routing fails the legacy reciprocity test; 14 ambiguous groups remain unresolved. Preserve Bol Bol/McGruder exclusion. Two additional local completion-review signals (2016 Motiejunas/Anthony/Thornton and 2025 Williams/Knecht/Reddish packages) remain outside the primary population without new independent status claims. Conley's return is explained by a recorded re-signing. Nonappearance alone never excludes a trade.

Locally completed, in-season player packages number 245 / 532 team sides. Complete 20/20 windows yield 234 / 498 (226 fully covered events). Profiles plus prior BPM yield 209 / 439 (197 fully covered), adding 144 events / 309 sides to the original 65 / 130. This includes 89 additional multi-player/multi-team events / 201 sides. Chronological potential train/test samples expand from 47/94 and 18/36 to 146/305 and 63/134. No model was fitted.

Validated lineups support 203 events / 434 sides; adding profile/BPM gates gives 182 / 383. Adding >=90% coverage of the seven frozen composition attributes gives 166 / 255, but only 64 events pass on all teams. Absolute full-lineup BPM remains sparse and is not a required change-identification gate. All source-team 20-game calendars are available, but 196 sides lack uniformly >=10 incoming appearances; 137 sides contain an acquired player absent in post20 and remain retained. Four player legs in the earliest season lack the prior annual cache.

Dependence is substantial: 344/498 sides have other trades in their windows, 185 share exact windows, and 349 overlap team games. The feature-ready population has 353 unique windows, 121 exact-window components and 45 broader overlap components. Cleaner no-other-trade data are 105 events / 136 sides (24 whole events); the covered-calendar/no-other-personnel subset is only 13 events / 13 sides. Original and new central quality/strength are similar, while outgoing exposure is more dispersed and package structures differ. Observed outcomes do not establish causal trade improvement.

Qualified recommendation: larger data justify a bounded future Model 1 development study with one-for-one-specific evaluation; Model 2 multi-player extension is data-feasible but not implemented or validated. More observations do not imply improved accuracy, and asset-value/rebuilding/overlap differences limit generalization. Five descriptive tables and full package/coverage/dependence objects remain in the existing notebook. Integrity: 23 PASS, zero FAIL, three NOT VERIFIED. Original backends/source data and all 68 inherited cells are unchanged. No new data, model, rule, export or simulator extension; stop after the earlier analysis.


## Generalized trade recommendation modeling

The exact 439-side / 209-event feature-ready population was reconstructed without lineups, preserving all source/completion exclusions. Package means, MPG-weighted means/contributions, seven signed needs and the single IQR magnitude feature are pre-date only; empty quality means remain undefined and zero exposure explicit. All 130 singleton mean BPM/needs/rule outputs reproduce, plus weighted differences for 102 positive-exposure sides. Train-only median/indicator/scaling pipelines fit only fixed C=1 logistic and alpha=1 ridge, F1-F3, T1/T2/T3, primary Y2 and secondary Y0, plus three fixed expanding seasons (144 fits total; no search).

T1/T2/T3 train on 94/305/211 sides (47/146/99 events); identical application testing has 36 sides / 18 events, only four broader components. No cross-partition shared games/components or immature labels required purging. Expanded F2 logistic AUC improves 0.443 to 0.536, Brier 0.321 to 0.304, but T2 context Brier is better at 0.272. Ridge F2 RMSE worsens 5.775 to 5.887; T2 context is 5.545. F3 does not show useful incremental package value either. Constant T2 application baselines are Brier 0.254 and RMSE 5.408.

At K=11, M0 gives 4/11 adjusted successes and mean -0.470, T2 F1 6/11 and +0.065, T2 logistic/ridge F2 6/11 and +1.023/+1.020. Primary F2 raw selections are 6/11 versus M0 5/11, but there is no precision gain over context, losses worsen, and mean advantages can reverse under two-event removal. T3 F3 reaches 7/11 but has poor calibration/continuous errors and is not selected by its highest rate. Expanding T2 F2 logistic AUC is 1.000/0.125/0.396 on 12/10/14 sides (1/2/1 components); top-K adjusted counts are 3/3,0/3,2/5.

All-trade context AUC/Brier 0.630/0.247 beats package F2 0.591/0.274 and F3 0.552/0.295; ridge context RMSE 4.909 beats 5.276/5.501. The generalized rule supports 90/134 test sides and recommends 23 with adjusted precision 43.5%, mean -0.798; on singleton trades it exactly equals M0. No asset values or rule probabilities were invented. Two thousand paired component draws were computed, but reliable primary intervals are withheld under the predeclared >=5-component rule. Historical outcomes are not untouched validation.

Decision: retain M0 and S2_role unchanged. F1 is a context diagnostic, F2 an unadopted research comparison, and neither F3 nor transfer rates establish adoption. No more optimization on the same examined outcomes is justified. Five tables, all raw/adjusted/structure/period metrics, examples and preprocessing/uncertainty objects remain in the existing notebook. Integrity: 23 PASS, zero FAIL, three NOT VERIFIED; all 77 inherited cells, backends and shared source files are unchanged. No new data, files, model exports, generator or simulator changes. Stop after the earlier analysis.


## Expected team performance baseline

**Decision: qualified go for a limited the earlier analysis comparison, not adoption of a replacement trade target. the earlier analysis has not begun.** B2 forecasts recorded-stable team windows better than persistence, but transport to trade teams and incremental recommendation usefulness remain unvalidated. M0 and S2_role are unchanged. Full five-table analysis, chronological predictions, target comparisons, examples, plots and integrity checks are appended to `historical_trade_evaluation.ipynb`; objects are retained as `team_forecasting_results` when executed.

Reuse the earlier analysis fixed same-season outcome blocks games21?40,41?60,61?80. Assessment is the day after the last pre-game, skipping back-to-back boundaries so both20-game windows are strictly before/after. Starting1,440 blocks, sequentially exclude272 without an off-day boundary,397 outside broad-ledger calendar coverage,438 with recorded trades and203 with other personnel transactions. Exclusions include every broader trade group, Signing, Waive, AwardOnWaivers and ContractConverted. Primary no-recorded-personnel population: **130 windows,30 teams,11 seasons;103 train/27 test**. No-trade-only population:333(248/85). Strict windows cover4,780 unique team-games,420 pre/post reuses and109 same-team components; outcomes never reuse the same team's games. Test has22 same-team components but only3 opponent-game/season components.

Select using only pre-July-2023 expanding control validation, then freeze before test/trade diagnostics. Require>=40 mature training windows,>=10 components,>=2 seasons; learned selection needs>=20 validation rows across>=2 seasons. Choose simplest context model within2% of best validation RMSE, no worse MAE than persistence and consistent seasonal improvement. B3 needs an additional2% common-population gain and seasonal consistency. **B2 was selected on55 earlier-validation rows**, adjusted RMSE4.026 versus4.546 for B0. B3 failed the fixed adoption gate; favorable test results cannot change this choice.

B0 persists matching-scale pre20 NetRtg; B1 uses matching-scale season-to-date performance. B2 is training-standardized ridge(alpha=1) on pre20, season-to-date, latest completed game's strictly pregame own strength, and last10-minus-previous10 trajectory. ORtg/DRtg are audited but omitted to avoid the NetRtg identity. B3 adds own pre20 rotation's minutes-weighted immediately prior completed-season BPM, requiring>=90% measured minutes; missing ratings are not zero. Primary outcome is the unchanged possession-weighted opponent/venue-adjusted NetRtg, secondary raw aggregate NetRtg. No trade-player characteristics enter these forecasts.

| Test panel | Target | Method | N | MAE | RMSE | Bias* | R? | Pearson |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Context | Adjusted | B0 |27|3.315|4.116|+1.475|.391|.740|
| Context | Adjusted | B1 |27|3.307|4.043|+1.514|.413|.748|
| Context | Adjusted | **B2** |27|**2.534**|**3.058**|+.303|.664|.829|
| Context | Raw | B0 |27|3.995|4.740|+1.586|.283|.706|
| Context | Raw | B1 |27|3.890|4.542|+1.606|.341|.725|
| Context | Raw | **B2** |27|**2.984**|**3.457**|+.544|.618|.802|
| Common BPM>=90% | Adjusted | B2 |21|2.978|3.480|+.662|.448|.690|
| Common BPM>=90% | Adjusted | B3 |21|2.709|3.270|+.059|.513|.718|
| Common BPM>=90% | Raw | B2 |21|3.480|3.927|+.769|.367|.625|
| Common BPM>=90% | Raw | B3 |21|3.101|3.628|+.045|.460|.679|

*Bias=prediction minus actual; residual=actual minus prediction. Common-quality B2/B3 share training/evaluation rows and are not compared directly with the full-context panel. Notebook includes all B0?B3 metrics, Spearman, strength bins and seasonal tables. B2 improves adjusted test RMSE25.7%, raw27.1%; expanding adjusted gains hold in all8 supported seasons2019?2026(2022 N=3). Conditional same-team-component paired95% gain intervals: adjusted MAE[.085,1.462],RMSE[.410,1.650]. Broader opponent/season intervals are withheld with only3 units; historical outcomes have prior exposure.

Control adjusted residual mean/median/SD/positive rate is-.303/-.320/3.101/40.7%, versus direct-change-1.475/-.798/3.916/37.0%. Recent-performance correlation decreases in magnitude(-.382 to+.141), but strength dependence remains(-.207 to+.247). Never recenter residuals using test outcomes.

Retain all209 feature-ready events/439 sides and65 original swaps/130 sides. Rolling trade-date fits use only earlier mature nontrade labels. **165 events/349 sides(79.5%) are supported**, including43 original swaps/86 sides and all18 original chronological test swaps/36 sides;90 early sides remain explicitly unsupported. Of349 supported sides,321 lie within earlier-training feature ranges. Adjusted original/new target correlation=.817;84 labels flip(raw69). Original/new adjusted mean=.104/-.052,SD4.741/4.660,positive52.4%/49.0%. Unknown roster quality is retained; only163 supported sides meet90% BPM coverage.

Distribution shift is substantial:96/130 controls are assessed after20 games, versus trade median51; supported trade median pre-adjusted NetRtg-1.166 versus training-control+.946. Same-era rolling residual SD is3.116 for27 controls versus5.211 for134 trade sides. Recent-performance correlation in trade targets changes-.210 to+.217, and worsens in magnitude on original supported swaps(-.074 to+.261). Thus improved control forecasts do not establish superior trade labels or exchangeability; min/max range support is not density overlap.

Frozen generalized-rule diagnostic on249 supported defined sides:60 recommendations, adjusted positive rate65.0% under original change and60.0% above expectation; favorable/nonfavorable residual means+.870/-.548. On86 original sides,25 recommendations have52.0% original-adjusted versus60.0% above-expectation positives. **Chronological original test remains weak:4/11 adjusted positives under either target, mean adjusted change-.470 and mean residual-1.961; nonfavorable residual mean+.212 and unconditional positive52.8%.** The new target does not validate M0.

Control eligibility conditions on future absence of recorded transactions, selecting a nonrandom population. Injuries, availability, simultaneous moves, incomplete ledger coverage, annual-stat publication vintages and inherited completion uncertainty remain. Residuals are forecast errors, not causal no-trade potential outcomes. Preserve both targets for any later preregistered comparison; do not force adoption or optimize against these examined trade outcomes. Integrity:24 PASS,zero FAIL,5 NOT VERIFIED; all86 inherited cells, backend files and retained source hashes unchanged. No new collection, files, exports, trade learner or simulator extension. Stop after11C.


## Bounded trade target comparison

**Decision: retain M0 and S2_role. Performance above expectation did not establish reliable incremental trade-specific predictive information.** Keep B2 as a separate team forecasting reference with its transport limitations. No learned trade model, residual-target adoption, backend default or subsequent experiment was introduced. Complete five-table results, all four outcomes, natural/matched-budget policies, seasons, dependence/influence, transport diagnostics and examples are appended to `historical_trade_evaluation.ipynb`; objects are held as `target_comparison_results` when executed.

All209 feature-ready events/439 sides and65 original swaps/130 sides remain intact;165/349 and43/86 are B2-supported,90 sides remain unsupported. The unchanged frozen11C schedule was replayed solely to restore memory-only objects, matching saved target/rule summaries and example forecasts. Its selected specification and mature nontrade training dates were not changed or selected again. New row-level digests verify no forecast changes during11D; independent archived all-row comparison remains unavailable and explicitly NOT VERIFIED.

| Training strategy | Mature train events | Train sides | Train components | Full test sides | Original one-for-one test sides |
| --- | --- | --- | --- | --- | --- |
| T1: original one-for-one |25|50|11|134|36|
| T2: all supported structures |102|215|19|134|36|
| T3: non-one-for-one |77|165|18|134|36|

Every target/feature comparison within strategy shares rows. CutoffJuly1,2023; all available event labels mature before training, all event sides remain together, and no cross-boundary shared team-games/components require purging. The36-side test comprises18 events but only4 broader components. ExistingF1?F3 reproduce the 439-side generalized-model feature digest exactly. F4 is F2 without team context: package BPM difference, signed needs and empty-side flags. Same training-only missingness/median/scaling and logistic C=1/ridge alpha=1;96 primary four-target fits plus144 expanding adjusted-target fits, with no search. D_adj/R_adj denote direct adjusted change/adjusted above expectation, avoiding olderY0/Y2 naming confusion. Raw direct/residual outcomes are secondary and every recommendation is assessed against all four.

The principal same36-side T2 comparison is:

| Features | Direct AUC / Brier | Residual AUC / Brier | Direct ridge MAE / RMSE | Residual ridge MAE / RMSE |
| --- | --- | --- | --- | --- |
| F1: context only |.520 / .275|**.690 / .227**|4.600 / 5.515|**4.660 / 5.549**|
| F2: +quality/needs |.508 / .313|.533 / .258|5.067 / 6.076|5.135 / 6.076|
| F3: expanded package |.498 / .323|.545 / .266|5.063 / 6.160|5.174 / 6.151|
| F4: trade only |.390 / .303|.464 / .280|4.894 / 6.048|5.251 / 6.227|

Residual training-rate Brier=.251; zero/earlier-mean RMSE5.787/5.802. Direct earlier-mean RMSE5.406. Compare errors against references within each target, not absolute RMSE across targets with different variances. All biases, correlations and directional accuracy are in Table2/detailed notebook outputs. F2 loses.158 residual AUC, worsens Brier by.0305 and ridge RMSE by.527 versusF1; F3 does not remedy this. Ridge trade contributions vary substantially but correlate negatively with realized residuals (F2-.108,F3-.131).

For the retrospective11/36 recommendation budget, M0 stays4 direct/4 residual successes, mean outcomes-.470/-1.961. Residual-trainedT2 logistic F1/F2/F3/F4 yields direct successes4/4/4/6 and residual7/6/7/6; ridge6/5/4/4 and9/6/6/5. Context alone can rank expected rebounds without distinguishing alternative incoming players. The trade-only logistic top11 result6/6, mean+1.543/+1.683, is acknowledged, including its positive precision edge overM0 after one/two event deletions. But overall discrimination is weak, residual precision trails context, and its natural threshold recommends21/36 with mean outcomes-.593/-.868. No threshold is tuned to retain only favorable historical cases.

The largest direct precision point result, T3/directF3 logistic, is8/11 direct and6/11 residual, mean+2.303/-.640. Its precision advantage is not automatically a one-event artifact. However, Brier=.373; natural coverage30/36 has residual mean-.853; expanding direct/residual successes are3/3 versus1/3,1/3 versus1/3,2/5 versus3/5. This does not establish a reliable replacement. Expanded training sometimes improves smallT1 point results, but no consistent incremental player-package value or residual-target superiority is demonstrated.

The complete134-side test supports the negative result: residualT2 F1/F2/F3/F4 AUC=.626/.476/.485/.367, ridge RMSE4.997/5.492/5.660/5.674. Within earlier control ranges(31 original test sides), F1/F2 AUC=.629/.579; weakness is not confined to extrapolation. Five original test sides lie outside ranges; early-season application subgroup has only4 sides and is flagged insufficient. Timing, strength and structure subgroups keep global decisions and never drive selection.

Expanding seasons contain12/10/14 application sides and1/2/1 components. ResidualF2 logistic residual successes2/3,0/3,4/5 are mixed, as are other specifications. Primary intervals are withheld with4 components; secondary2000-draw5-component intervals are fragile conditional results, not definitive evidence. Delete-one/two-event checks freeze scores/policies; recommendation denominators may shrink. All historical outcomes were previously examined. Baseline/control selection, availability, simultaneous moves, ledger/publication uncertainty and distribution shift persist; residuals are forecast errors, not causal trade effects.

Integrity:27 PASS,zero FAIL,5 NOT VERIFIED; all98 inherited cells/outputs, backends and retained source hashes unchanged. No new collection, features, files, exports or simulator changes. **Do not further optimize these models on the same examined outcomes. Stop after the earlier analysis.**


## Previous handoff and research chronology

# NBA trade assessment backend ? handoff

The objective is to identify preliminary one-for-one NBA player exchanges that address a selected team's basketball weaknesses. **Model 1 is an evaluated BPM-plus-needs screening heuristic. Model 2 provides descriptive fixed-rotation and historical-role personnel scenarios. Neither predicts a probability of improvement, calibrated NetRtg gain, future rotation or chemistry.** Historical evidence remains exploratory and weak. No frontend, salary/CBA engine, fair-value optimizer or deployment is included.

## Retained screening and improved rotation scenario

The eight predefined needs/BPM alternatives did not convincingly improve trade screening at comparable coverage. Keep N0/Q0 and its original candidate-generation ordering as the default. `assess_trade_variant(..., needs_method="N3", quality_method="Q0")` and `alignment_variants(...)` expose the fixed research comparisons; they are descriptive alternatives. Successful/ordinary configuration comparisons through `LineupSimulator.configuration_alignment(...)` are optional scouting information, not a recommendation input. Their 73-side matched sample represents only 21.9% of rotation exposure on average, has 19 boundary ties, and gives no convincing incremental advantage over ordinary peers.

Across the same 49 trades / 98 sides, the role-compatible intermediate scenario reduces incoming-player regulation-equivalent minutes MAE from **10.129 to 7.111**, all-player allocation MAE from **7.126 to 6.979**, and total absolute rotation allocation error from **138.327 to 135.633**. Shared-component 95% intervals for S0-minus-S2_role improvements are [1.751, 4.410], [0.059, 0.243] and [1.076, 4.566] minutes respectively. Improvements in incoming and total allocation error hold in the earlier and recent periods. All 12 primary composition MAEs improve on identical 59-side cases, versus 11/12 for no change; absolute BPM composition remains N=3. Three-point accuracy MAE is 0.691 pp and TS MAE 0.661 pp, versus S0 0.693 / 0.668 pp. Exact lineup exposure overlap slightly decreases (28.72% to 28.32%); this is not an exact future-lineup predictor.

**Adopt S2_role as the preferred explicitly named rotation scenario.** Preserve `simulate_trade(...)` as the original S0 interface. S1 (source role) and unrestricted S2 remain optional sensitivities; S1 has the lowest incoming-only MAE, 6.058, but worsens overall rotation allocation. Do not select a scenario separately for each trade using realized outcomes.

```python
from nba_trade_recommender.lineup_simulator import LineupSimulator
simulator = LineupSimulator(engine=engine)
preferred = simulator.simulate_trade_scenario(
    "DEN", "Jusuf Nurkic", "POR", "Mason Plumlee", scenario="S2_role"
)
all_scenarios = simulator.simulate_scenarios(
    "DEN", "Jusuf Nurkic", "POR", "Mason Plumlee"
)  # each side maps S0 / S1 / S2 / S2_role to structured results
```

S1 uses the incoming player's preceding 20 source-team games, including DNP zeros. S2 averages that role with the outgoing player's previous role. Minutes are normalized by actual window court time to 48 court / 240 player minutes; minutes per appearance are separately labeled. S2_role redistributes through feasible lineup substitutions among the nearest half (minimum two) of known existing functional-role profiles, using pre-date IQR-scaled 3PA, assists, offensive and defensive rebounds. Position labels lack verified historical publication dates. Missing histories or compatibility inputs explicitly fall back to S0; unattainable targets return closest feasible allocations and warnings. Structured results expose `allocated_minutes`, `target_minutes`, `achieved_minutes`, `source_role`, `fallback`, `closest_feasible`, all 40 attributes and coverage flags. Unknown teammate attributes are not imputed.

## Exposure-adjusted recommendation evaluation

**Decision: retain M0 as the trade-screening rule.** Better rotation/composition estimates did not yield better trade recommendations. Preserve the improved S2_role simulator independently of this negative screening result. No recommendation default, generation interface or backend source was changed during the earlier analysis.

Q0 is incoming-minus-outgoing immediate-prior BPM. Q1 is outgoing regulation-equivalent MPG / 48 times Q0. Q2 sums every simulated minus pre-trade player-minute allocation times frozen prior BPM / 48, including displaced retained teammates. It is an exposure-weighted quality index, not a calibrated NetRtg forecast. Unknown unchanged terms cancel; every nonzero changed exposure needs a measured BPM. Partial known contributions are explicitly incomplete and never enter the primary Q2 masks. Gross affected exposure is sum(abs(minute changes)); transferred player minutes are half that amount.

F0 is the unchanged mean signed individual-skill alignment across weak categories. F1 averages signs of the improved simulator's identified rotation-composition changes over those same seven weak categories, retaining turnover orientation and pooled percentage calculations. Defined categories require >=90% change exposure coverage; partial coverage is flagged. Unknown unchanged contributions cancel; missing changed attributes are not filled. No eligible category is an explicit abstention. Neither severity nor magnitude weights were retested.

The corrected source population remains **65 events / 130 sides**, with **36 original favorable**, 58.3% raw / 52.8% adjusted improvements. Lineups support 49 events / 98 sides. Q2 is fully identified on **47 events / 82 sides**; 16 otherwise lineup-supported sides have missing BPM for changed players. Mean changed-exposure coverage is 96.5%, which does not make the partial cases complete. Missing annual BPM for unchanged teammates does not exclude a case. Both F0 and F1 have two no-need abstentions in the common population, retained in its denominator.

The primary comparison below uses the **same 82 sides** for all methods; its unconditional adjusted improvement rate is 48.8%. M0 is recalculated on this population rather than compared with the full 130-side result.

| Method | Recommendations / 82 | Coverage | Raw improved | Adjusted improved | Mean raw change | Mean adjusted change |
| --- | --- | --- | --- | --- | --- | --- |
| M0 | 26 | 31.7% | 16/26 (61.5%) | 14/26 (53.8%) | +1.121 | +0.875 |
| M1 | 26 | 31.7% | 16/26 (61.5%) | 14/26 (53.8%) | +1.121 | +0.875 |
| M2 | 22 | 26.8% | 12/22 (54.5%) | 11/22 (50.0%) | +0.222 | +0.001 |
| M3 | 24 | 29.3% | 15/24 (62.5%) | 12/24 (50.0%) | +0.864 | +0.504 |
| M4 | 21 | 25.6% | 13/21 (61.9%) | 10/21 (47.6%) | +0.459 | +0.100 |

M0: Q0>=0 and F0>0; M1: same set, Q1 ranking; M2: Q2>=0 and F0>0; M3: Q0>=0 and F1>0; M4: Q2>=0 and F1>0. Natural-threshold adjusted precision differences versus M0 are -3.85 pp for M2, -3.85 pp for M3 and -6.23 pp for M4. Paired 95% shared-component intervals are [-13.64,+6.57], [-18.84,+11.09] and [-22.29,+10.53] pp. Mean adjusted change differences are -0.874 [-2.461,+0.418], -0.371 [-1.321,+0.545] and -0.775 [-1.980,+0.384]. None demonstrates improvement. At a common attainable 21-recommendation budget, M1-M3 have the same adjusted precision as M0 and M4 is worse; no meaningful consistent advantage emerges. The original 26-recommendation common budget is unattainable for M2-M4 without recommending unfavorable cases, and is labeled accordingly.

**Q1 ranking: retain only as optional exploratory analysis.** In the full 36-favorable pool, top 25% means nine recommendations: Q1 gives 5/9 adjusted improvements versus 3/9 under existing needs/BPM ordering. Top 50% means 18: 10/18 versus 8/18. Paired differences are +22.2 pp [-16.4,+57.1] and +11.1 pp [-13.2,+35.9]. On the common 26-favorable pool, both orderings give 3/7 and 6/13 at those fractions. Natural recommendations are identical. Earlier/recent results are mixed, and recent top-half mean adjusted change worsens with Q1. Stable needs/BPM/ID tie breaks and inclusive-boundary sensitivities are reported; no threshold or ordering was optimized.

**Failure diagnosis.** Original favorable successes (19) and failures (17) have median incoming source-role MPG 13.80 versus 8.94, but realized incoming MPG is similar, 18.39 versus 17.31. In the lineup-supported favorable subset (14 successes / 12 failures), median expected incoming MPG is 14.51 versus 10.88. Failures show more realized rotation change (median gross 150.53 versus 119.06 minutes), allocation error (141.37 versus 100.46 on supported sides), and nearby recorded transactions (median one versus zero). These are descriptive diagnostics with variable-specific sample sizes and calendar-coverage flags. Realized quantities never enter screening. Across 80 identical finite sides, adjusted outcome correlations are Q0 +0.098, Q1 -0.037, Q2 +0.021, F0 +0.005, F1 -0.017, expected incoming MPG +0.070 and realized MPG -0.009. Utilization is plausible context but does not explain failures well enough to improve this rule; including displaced teammates does not strengthen the observed quality association.

Earlier common observations are 50 sides; recent are 32. Adjusted favorable rates are M0 66.7% / 36.4%, M2 61.5% / 33.3%, M3 64.7% / 14.3%, M4 64.3% / 14.3%. The 14 formerly less-examined trades (28 sides) have no lineup support: only M0/M1 can be evaluated there, with the same 5/10 favorable successes. Do not present missing rotation-model results as validation on that cohort.

For the 35 common events with both sides fully supported, M0 recommends both sides once (both adjusted improved, neither both raw improved); M2/M4 recommend both sides zero times. Unconditional bilateral improvement is 13/35 raw and 10/35 adjusted on that same scope. Full original context is 18/65 raw and 14/65 adjusted; it is not a comparator for a selected smaller population.

Illustrations selected by changed assessments and pre-date role differences, not outcomes: Sacramento/Valanciunas (2025) changes from favorable to unfavorable after accounting for minutes displaced from teammates, correctly avoiding its -0.755 adjusted result. Atlanta/Ilyasova (2017) and Toronto/Poeltl (2023) gain favorable F1 assessments but subsequently decline -3.365 and -0.743 adjusted. These show why a plausible exposure explanation does not establish better screening; counterpart assessments and missingness remain in the notebook.

**Backend decisions:** retain M0; retain Q1 as optional research ranking only; reject M2, M3 and M4 as replacements, keeping Q2/F1 as descriptive assessment information in the notebook. No combined score or candidate-generation integration was implemented. Preserve the earlier analysis S2_role. Its improved minutes/composition accuracy does not validate the new recommendation rules.

Runtime on one preselected warm bilateral case: original screening 0.068 s versus named S2_role simulation 1.210 s. Cached one-side Q2 arithmetic is 0.00034 s and needs no 40-attribute recalculation once allocations exist; this excludes generating those allocations. Existing rotation code currently also computes detailed attributes. An allocation-only path is feasible but was not added because no recommendation advantage justifies generation-time integration. There was no hypothetical candidate sweep.

All four primary tables, matched budgets, top-quarter/half rankings, diagnostic distributions, natural/period/own-population results, bilateral counts, leave-one/two-event sensitivity and per-assessment missingness remain in `historical_trade_evaluation.ipynb` (the earlier analysis). Main objects: `pre_inputs10c`, `details10c`, `assessments10c`, `diagnostics10c`, `reports10c`, `matched10c`, `ranking10c`, `paired10c`, `checks10c`. No datasets or model files were exported.

**Integrity:** 18 PASS, zero FAIL, two NOT VERIFIED in the executed principal checks. Original assessments, S0/S2_role errors, pre-date periods, changed-player missingness/cancellation, 48/240 constraints, reciprocal orientation, fresh-process APIs, all 62 inherited cells and backend/source hashes reproduce. The retained 61-component bootstrap is primary; a 51-component sensitivity joins any same-team shared game across windows and reaches the same conclusion. Ratings/rotations are held fixed in these intervals. Archived publication vintages, independent prospective/causal validity, exhaustive transaction calendars and contractual/CBA feasibility are not verified. All outcomes were previously examined. Stop after the earlier analysis; no new model, data collection or further experiment.

## Generalized recommendation modeling: no production replacement

**Decision: preserve M0 and S2_role unchanged.** Expanded training improves some weak one-for-one-only classifier point estimates, but does not establish useful incremental package information beyond team context or stable recommendation improvement. No fitted model is adopted, no generator changes are made and Model 2 is not extended. This does not validate M0: its recent chronological one-for-one test result is only 4/11 favorable improvements, below the 17/36 unconditional rate.

### Fixed design and data integrity

The earlier registry/exclusions and 209 feature-ready events / 439 sides reproduce. Primary cutoff remains July 1, 2023, with mature training labels and no cross-partition shared team games or broader overlap components; no purging was needed. Training strategies are **T1 original one-for-one: 47 events / 94 sides / 28 components**, **T2 all structures: 146 / 305 / 40**, **T3 non-one-for-one: 99 / 211 / 25**. All three predict the identical primary one-for-one test population: **18 events / 36 sides / four broader overlap components**. Full test support is 63 events / 134 sides / five components, including 45 non-one-for-one events / 98 sides. Component counts use the complete expanded dependence graph and are not claims of true independence.

Only L2 logistic regression (C=1) and ridge (alpha=1) were tested, with three fixed specifications. F1/B1 uses the existing opponent-adjusted own strength before the last completed game (explicitly one-game stale) and preceding-20-game raw NetRtg. F2 adds arithmetic package BPM difference, signed needs and structural empty indicators. F3 adds a single pre-date-IQR magnitude-alignment feature, incoming/outgoing historical MPG, exposure-weighted quality contribution difference, player counts, multi-team and zero-exposure indicators. Derived weighted means, net MPG and departing rotation share are audited but omitted as redundant predictors. No individual skill grid, new impact metric, lineup predictor, post-trade utilization or future transaction count was fitted.

Package BPM means remain undefined for empty sets; weighted mean quality also remains undefined for all-zero exposure. Empty contribution/exposure sums are known zero without implying zero replacement cost. Multiple-player rate profiles use supported source-team regulation MPG, while shooting percentages pool per-player-minute numerators/denominators before applying those exposure weights. Singleton skill profiles retain actual intrinsic player measurements even with no recent appearances, preserving the original rule; this does not assume transferred future minutes. Zero-attempt players have known zero attempts, not invented shooting percentages. All 130 singleton mean BPM/signed-needs/rule outputs reproduce, as do weighted BPM differences on the 102 positive-exposure singleton sides.

Train-only median imputation with missingness indicators and StandardScaler handles model-specific undefined features; raw feature missingness remains explicit. B3 is supported on 316/439 nonempty packages; 123 empty-sided cases remain unsupported and seven supported cases have no defined need. On the full test set B3 supports 90/134 sides, recommends 23 (10/23 adjusted improvements, mean -0.798); it exactly equals M0 on the one-for-one subset. No calibrated rule probability or invented continuous ranking is assigned.

Primary adjusted and secondary raw targets use the same fixed comparisons. There are 36 primary fits plus 108 fits across the three predefined expanding-season sensitivities (2023-24, 2024-25, 2025-26); this is the required family/specification/strategy/target comparison, not a hyperparameter search. Constants supply training-prevalence/mean baselines. No lineup data were loaded, and no model files were exported.

### Primary one-for-one results

F2 results below illustrate the central expanded-training comparison; all F1-F3/family/strategy combinations are in the notebook's Table 3. Every row uses the same 36 test sides.

| Training | Train sides | Logistic F2 AUC | Brier (lower better) | Ridge F2 RMSE | Logistic top-11 adjusted successes |
| --- | ---: | ---: | ---: | ---: | ---: |
| T1: one-for-one only | 94 | 0.443 | 0.321 | 5.775 | 5/11 |
| T2: all structures | 305 | 0.536 | 0.304 | 5.887 | 6/11 |
| T3: non-one-for-one only | 211 | 0.551 | 0.317 | 6.148 | 6/11 |

Expanded training improves F2 classification relative to T1, but AUC remains near chance and continuous error worsens. Within T2, **context-only F1 Brier is 0.272 versus F2 0.304 and F3 0.306**; ridge RMSE is **5.545 versus 5.887 and 5.965**. Constant T2 baselines have Brier 0.254 and RMSE 5.408, also better than these fitted one-for-one forecast scores. F3 expanded classifiers improve over badly overfitting T1 (AUC 0.396 to 0.533), not over a useful context/calibration benchmark.

At identical **K=11**, fixed primary Y2-model selections yield:

| Method, T2 unless noted | Adjusted successes | Mean adjusted change | Raw successes | Mean raw change |
| --- | ---: | ---: | ---: | ---: |
| Frozen M0 / B3 | 4/11 (36.4%) | -0.470 | 5/11 | -0.449 |
| Context-only logistic or ridge | 6/11 (54.5%) | +0.065 | 5/11 | +0.795 |
| Logistic F2 | 6/11 (54.5%) | +1.023 | 6/11 | +1.458 |
| Ridge F2 | 6/11 (54.5%) | +1.020 | 6/11 | +1.324 |
| Logistic F3 | 6/11 (54.5%) | +0.152 | 5/11 | +0.908 |
| Ridge F3 | 5/11 (45.5%) | -0.391 | 4/11 | +0.091 |

F2 has supportive raw/adjusted point outcomes, but no precision gain over context-only ranking and worse forecast/calibration losses. Its mean advantage over M0 can reverse after removing two test events (-0.197 for logistic, -0.201 for ridge). Its precision advantage survives those fixed-selection omissions, so the result is not dismissed as entirely one observation; it still lacks adequate dependence support and chronological stability. Natural thresholds cover 22/36 sides for F2 (50.0% adjusted precision), versus M0's 11/36. Higher natural coverage is not evidence of a like-for-like recommendation gain.

T3 F3 achieves the highest 7/11 adjusted point precision in both families, but logistic Brier is 0.360 and ridge RMSE 6.238, with mixed transfer across seasons. It is not selected merely for the highest historical rate. Fixed top-K is retrospective ranking across the test pool, not a deployable beneficial-trade threshold. Counts, stable ID ties, inclusive-boundary sensitivities and any below-natural-threshold selections are explicit; constants are not artificially ranked.

### General performance, stability and uncertainty

On all 134 test sides, T2 context-only logistic AUC/Brier is **0.630 / 0.247**; adding packages reduces AUC to **0.591 / 0.552** and worsens Brier to **0.274 / 0.295**. Context-only ridge RMSE **4.909** beats F2 **5.276** and F3 **5.501**. Better all-trade results do not establish player-specific one-for-one recommendation value. A context-only model also cannot distinguish alternative player replacements for a fixed team/date.

The expanding one-for-one evaluation contains 12 sides / one component in 2023-24, 10 / two in 2024-25, and 14 / one in 2025-26. T2 F2 logistic AUC is **1.000, 0.125, 0.396**; its top-K adjusted precisions are **3/3, 0/3, 2/5**. T2 ridge F2 RMSE is **5.404, 7.020, 4.970**, versus context **5.938, 6.572, 4.312**. Package information helps the earliest small cohort and worsens later forecasts. All primary/secondary targets, scopes, natural thresholds and strategies remain reported without choosing whichever is favorable. Regression bias is predicted minus observed change.

Two thousand paired broader-component bootstrap draws were computed, holding fits fixed. The predeclared minimum was five test components (plus selected-component/finite-draw support); the primary sample has only four. **Reliable primary uncertainty intervals are therefore not reported as if 36 sides were independent.** Tables mark them unsupported. Even supported conditional intervals would omit training-estimation and historical-vintage uncertainty. All these outcomes were previously examined; this is exploratory chronological testing, not independent confirmation.

Nearby-trade, realized cleaner and structure sensitivities are descriptive only, with no conditional refitting or re-ranking. Future roster activity is excluded from predictors. The strict 13-side cleaner population is not used for training. Examples are the earliest chronological one-for-one event in each test season, both team perspectives, selected without outcomes. Full model objects, predictions, preprocessing audits, bootstrap comparisons and examples remain in memory through the notebook.

### Final decision and checks

Table 5 retains M0 as the existing heuristic prototype, F1 as a diagnostic team-context baseline, F2 as an unadopted research comparison, and rejects F3/transfer point gains as production justification. **No further feature/threshold/regularization optimization on these same outcomes is justified by this experiment.** Expanded data remain useful infrastructure, but do not by themselves solve the small one-for-one validation bottleneck. Preserve S2_role independently; do not extend Model 2 or change the production recommender in this analysis.

Five primary tables, all metrics (AUC, Brier, log loss, MAE, RMSE, bias, correlations, directional accuracy, natural/matched precision and means), raw/adjusted comparisons, chronological support, examples and checks are appended in `historical_trade_evaluation.ipynb`. Objects include `cohort11b`, `features11b`, `FEATURES11B`, `models11b`, `prediction_sets11b`, `training_table11b`, `performance11b`, `recommendations11b`, `paired_performance11b`, `paired_recommendations11b`, `table1_11b` through `table5_11b`, `checks11b`.

Integrity: **23 PASS, 0 FAIL, 3 NOT VERIFIED**. Registry/cohort exclusions, original 65/130/36, singleton reductions, structural missingness, pre-date inputs, matured labels, event grouping, no cross-partition shared games/components, train-only processing, all stored predictions, fixed hyperparameters, all 77 inherited cells, both backends and shared source hashes reproduce. Untouched/causal validation and publication vintages, reliable four-component primary intervals, and exhaustive inherited completion/roster records remain unverified. No new data, scripts, notebooks, dataset/model exports, production changes or simulator extensions. Stop after the earlier analysis.

## Expanded historical population (audit complete)

**Decision: the existing data support a larger, qualified development study for Model 1 and a future feasibility implementation of multi-player Model 2. No model, new rule or multi-player simulator was implemented.** The eventual tool still supports one-for-one exchanges. Both backends remain byte-identical to the earlier analysis, and the original 65 events / 130 sides / 36 favorable assessments and outcomes reproduce exactly.

### Registry reconstruction and completion confidence

There are **543 unique recorded trade packages**, not 1,812 independent player/asset rows. The original NBA ledger/derived CSV supplies 503 groups; the verified additions contribute 40 new groups and repair five existing groups. The JSON and derived CSV are matching views of the same underlying ledger, not independent confirmation.

Of 543 groups, **529 have reconstructable NBA-player directions**; 14 ambiguous groups remain separate. Existing strict package completeness also required asset directions to balance. Separating that from NBA-player direction completeness recovers 97 groups, including legitimate one-way NBA personnel packages. Every player leg still passes the existing native-ID/direction checks; nonplayer rows must explicitly describe assets with no invented player identity. Asset quantities, values and absent consideration are not inferred. For unresolved groups, validated-leg tuples are partial, not evidence of known empty NBA packages. The confidence label `complete player+asset ledger` refers to retained-row validation, not independently verified asset quantities or valuations. `assets_recorded=False` means unrecorded, not proven asset-free.

Keep the sourced Bol Bol/McGruder rescission excluded. Local route checks flag two additional completion-unresolved groups: **2016-02-18 Trade 2015036** (Houston/Detroit/Philadelphia) and **2025-02-06 Trade 2024038** (Lakers/Hornets). They are excluded from the primary audit pending review; no new independent rescission claim or source collection was made. Mike Conley's 2026 return to Minnesota is explained by an existing recorded re-signing and does not invalidate the earlier multi-team package. Nonappearance alone never excludes a completed transaction. Broader records otherwise retain the local ledger's recorded-completion status; independent completion confirmation for every package remains unverified.

### Population funnel and potential samples

| Requirement | Events with any eligible side | Eligible team sides | Events with every side eligible |
| --- | ---: | ---: | ---: |
| All recorded packages | 543 | 1,186 | 543 |
| Complete NBA-player directions | 529 | 1,153 | 529 |
| Locally completed, unresolved status excluded | 526 | 1,146 | 526 |
| In regular season | 245 | 532 | 245 |
| Complete same-season 20/20 windows | 234 | 498 | 226 |
| Every exchanged player has meaningful pre-date profile | 225 | 478 | 216 |
| Also every exchanged player has prior-season BPM | **209** | **439** | **197** |
| Also validated pre/post lineup windows | **182** | **383** | **170** |

Counts apply independently per participating team. Partial-side events retain explicit all-team flags; no event is assumed to have exactly two participants. The outcome-eligible 234 events comprise 78 one-for-one, 38 one-for-many/many-for-one, 27 many-for-many, 32 multi-team and 59 one-sided NBA-player packages. Team perspectives retain separate acquisition/departure classifications, player counts, full incoming/outgoing ID tuples and asset flags. Overlapping perspective event counts are not additive.

Relative to the original 65/130, the broad outcome population adds **169 events / 368 sides**. Under the comparable profile-plus-prior-BPM gate, it adds **144 events / 309 sides**, giving **3.22 times as many events and 3.38 times as many sides**. Of the additional ready data, 89 events / 201 sides involve multiple players or multiple teams; other added data include one-sided player-for-assets packages and qualified sides of partially covered events. Do not represent them as one-for-one swaps.

Potential chronological partitions retain July 1, 2023 and mature training labels, keeping all retained sides of an event together:

| Profile+BPM-ready population | Train events / sides | Test events / sides |
| --- | ---: | ---: |
| Original benchmark | 47 / 94 | 18 / 36 |
| Expanded | **146 / 305** | **63 / 134** |
| Additional observations | 99 / 211 | 45 / 98 |

There are no boundary cases. These are potential partitions, not an independent untouched holdout or a new model evaluation; historical outcomes have now been described.

### Coverage and simulator feasibility

Across 498 complete-window sides, every exchanged player has a meaningful recent profile on 478 sides; all seven individually finite skills on 443; prior BPM, prior RAPM and prior annual PMM proxies each cover 439; source-matched profile PMM covers 422. PMM is the retained plus/minus-per-minute proxy, not possession-based on/off or an adjusted impact estimate. Missing ratings remain missing. Undefined zero-attempt shooting percentages do not justify blanket exclusion from future pooled composition work.

The earliest season lacks the preceding 2008-09 cache (four exchanged-player legs). Existing pre-date box-rate helpers can still describe adequate current exposure there, but no annual impact substitute is used. This gap does not prevent the larger remaining study.

Validated lineups cover **203 events / 434 sides** before player-feature gates. Combining profiles/BPM gives **182 events / 383 sides**; adding >=90% coverage for all seven frozen pre/post composition attributes gives **166 events / 255 sides**, only **64 events with every participant meeting that stricter criterion**. Absolute lineup BPM >=90% supports only 30 sides and should not be imposed as a blanket requirement: unchanged teammate terms may cancel, as the earlier analysis established. Coverage of future *changed retained teammates* cannot be guaranteed until a multi-player allocation procedure is implemented; none was tested here.

All 498 outcome-eligible sides have available incoming source-team 20-game calendars, including known empty incoming sets. Only 302 satisfy >=10 appearances for every incoming role (again including empty sets), so many role histories remain availability-sensitive. There are 137 sides with an acquired player absent throughout the post20 window and 70 with at least one outgoing player at zero pretrade exposure; both remain in the unrestricted population.

### Overlap and generalizability

Of 498 sides, **344** have another recorded trade inside their windows, **173** another same-day trade, **437** other signing/claim/waiver/release records, **185** share an identical outcome window and **349** reuse some team games with another event. IDs and calendar-coverage flags are retained. Signings are context only, never focal population events; signing records can include re-signings, not necessarily new arrivals.

There are 393 unique team windows, **133 exact-window components** and **48 conservative any-shared-team-game components** in the broad population. The 439 feature-ready sides span 353 windows / 121 exact components / **45 broader overlap components**. Subset component counts reference the full expanded dependence graph, so the original subset's component count differs from its standalone the earlier analysis bootstrap. Hundreds of team sides are not hundreds of independent experiments.

The no-other-recorded-trade, profile+BPM-ready subset is 105 events / 136 sides, only 24 complete all-participant events. Requiring covered calendars and no other personnel records leaves **13 events / 13 sides**, zero fully clean events. Those cleaner subsets are too limited for a strong isolated-trade analysis; they were not used to discard the main population. Overlap and cleaner flags use realized transactions, are not pretrade screening inputs, and conditioning on them can introduce selection bias. Date-range coverage does not prove ledger exhaustiveness, and injuries/coaching changes remain unmeasured.

The new ready observations have similar central player BPM and team strength to the original sample: incoming package median-BPM medians -1.1 versus -1.2, pretrade raw NetRtg medians -0.95 versus -1.34. Outgoing-role exposure is more dispersed (SD 15.75 versus 9.99 regulation-equivalent minutes), with legal empty player sides and more multi-player changes. Mean adjusted observed changes differ (+0.349 for new ready sides versus -0.242 original); no causal or predictive improvement follows from that descriptive difference. Draft assets, rebuilding choices, roster disruption and structure differences limit transport to hypothetical one-for-one exchanges.

**Qualified go for additional Model 1 development:** the feature-ready training sample grows from 94 to 305 sides and test from 36 to 134, enough to justify a bounded package-level study while retaining one-for-one-specific evaluation. More data do not establish improved accuracy or justify complex models. **Model 2 extension is data-feasible:** retained lineups and profiles support a substantially larger per-team experiment, but allocation feasibility, multi-player substitution constraints, and changed-teammate quality identifiability remain to be tested in a separately authorized analysis. Do not train or extend it automatically.

Five primary tables, exclusions, confidence/status review, seasonal/structural panels and generalizability distributions are appended to `historical_trade_evaluation.ipynb`. Objects include `packages11a`, `legs11a`, `team_sides11a`, `coverage11a`, `player_features11a`, `observations11a`, `table1_11a` through `table5_11a`, `generalizability11a`, `exclusions11a`, `checks11a`. No new datasets, scripts, notebooks or exports.

Integrity: **23 PASS, 0 FAIL, 3 NOT VERIFIED**. Original membership/outcomes, known rescission, native IDs/routes, all multi-team directions, strict windows, exposure gates, missingness, event partitions, dependency IDs, all 68 inherited cells and backend/source hashes pass. Independent confirmation of every inherited completion, exhaustive rosters/assets/calendars, historical publication vintages and predictive/causal validity remain unverified. the earlier analysis is complete; no new model, recommendation rule or multi-player simulation.

## Backend decisions and named rotation scenarios

Retain original N0/Q0 screening. The eight fixed needs/BPM variants did not convincingly improve results at comparable coverage. `alignment_variants(...)` and `assess_trade_variant(..., needs_method="N3", quality_method="Q0")` remain explicit descriptive research alternatives. Successful-team configuration alignment is optional scouting information via `LineupSimulator.configuration_alignment(...)`, not a recommendation input: support was 73 sides, represented rotation exposure averaged 21.9%, 19 cases tied at the ranking boundary, and incremental comparisons with ordinary-team configurations were inconclusive.

**Adopt the explicitly named S2_role scenario for minutes/composition estimates while preserving `simulate_trade(...)` as legacy S0.** Across the same 49 trades / 98 sides, incoming-player minutes MAE improves 10.129 to 7.111, roster-player allocation MAE 7.126 to 6.979, total absolute rotation error 138.327 to 135.633. Shared-component 95% intervals for those error reductions are [1.751,4.410], [0.059,0.243] and [1.076,4.566] minutes. Earlier and recent period rotation errors both improve. All 12 primary composition MAEs improve on identical 59-side cases; absolute BPM remains N=3. Three-point accuracy/TS MAEs are 0.691/0.661 pp versus S0 0.693/0.668. Exact lineup exposure overlap slightly decreases (28.72% to 28.32%).

S1 uses preceding-20-source-team-game minutes including DNP zeros; S2 averages this with outgoing previous minutes. S2_role uses feasible lineup substitutions among the nearest half (minimum two) of known rotation players by pre-date IQR-scaled 3PA, assists, offensive/defensive rebounding. Cached position labels lack verified historical publication dates. All minutes normalize overtime to 48 court / 240 player minutes, with <=48 per player. Missing histories or compatibility inputs fall back to S0; unattainable targets return closest feasible allocations and warnings. S1/S2 remain optional sensitivities: S1 has lowest incoming-only MAE, 6.058, but worsens total allocation error.

```python
from nba_trade_recommender.lineup_simulator import LineupSimulator
simulator = LineupSimulator(engine=engine)
preferred = simulator.simulate_trade_scenario(
    "DEN", "Jusuf Nurkic", "POR", "Mason Plumlee", scenario="S2_role"
)
all_scenarios = simulator.simulate_scenarios(
    "DEN", "Jusuf Nurkic", "POR", "Mason Plumlee"
)  # each side maps S0 / S1 / S2 / S2_role to structured results
```

New scenario fields include `allocated_minutes`, `target_minutes`, `achieved_minutes`, `source_role`, `fallback`, `closest_feasible`, role candidate IDs, and the existing 40 attributes/coverage flags. Unknown teammate attributes remain missing. These are descriptive personnel scenarios, not forecasts of exact lineups, chemistry or NetRtg. The five the earlier analysis primary tables and integrity checks are preserved in the notebook.

## Exposure-adjusted screening: retain M0

**Exposure adjustment did not convincingly improve recommendations. Keep original M0 and independently preserve the improved S2_role simulator.** No backend default or source was changed during the earlier analysis.

Q0 is immediate-prior incoming-minus-outgoing BPM. Q1 = outgoing regulation-equivalent MPG * Q0 / 48. Q2 = sum((simulated minus pre-trade player MPG) * frozen prior BPM) / 48, including every displaced retained teammate. Unknown unchanged terms cancel. Every nonzero changed exposure must have known BPM; partial sums are explicitly incomplete. This is a quality index, not calibrated NetRtg. Gross changed minutes are sum(abs(delta MPG)); transferred minutes are half that total.

F0 is the unchanged signed individual-skill alignment. F1 averages signs of identified rotation-composition changes over the same seven weak categories, preserving turnover orientation and pooled shooting/TS calculations. Defined comparisons require >=90% change exposure coverage; partial coverage is flagged. No eligible comparison is an explicit abstention. No severity/magnitude weights or new thresholds were tested.

The source population remains 65 events / 130 sides, with 36 original favorable (58.3% raw / 52.8% adjusted). Lineups support 49 events / 98 sides. **Fully identified Q2 supports 47 events / 82 sides**; 16 otherwise supported sides have missing BPM for changed players. Mean changed-exposure coverage is 96.5%, which does not make partial cases complete. Both F0/F1 have two no-need abstentions in the common population, retained in its denominator.

The comparison below uses identical 82 sides; unconditional adjusted improvement is 48.8%. M0 is recalculated here rather than compared with its full-population result.

| Method | Recommendations / 82 | Coverage | Raw improved | Adjusted improved | Mean raw change | Mean adjusted change |
| --- | --- | --- | --- | --- | --- | --- |
| M0 | 26 | 31.7% | 16/26 (61.5%) | 14/26 (53.8%) | +1.121 | +0.875 |
| M1 | 26 | 31.7% | 16/26 (61.5%) | 14/26 (53.8%) | +1.121 | +0.875 |
| M2 | 22 | 26.8% | 12/22 (54.5%) | 11/22 (50.0%) | +0.222 | +0.001 |
| M3 | 24 | 29.3% | 15/24 (62.5%) | 12/24 (50.0%) | +0.864 | +0.504 |
| M4 | 21 | 25.6% | 13/21 (61.9%) | 10/21 (47.6%) | +0.459 | +0.100 |

M0/M1 require Q0>=0 and F0>0; M1 changes ranking only. M2 uses Q2/F0, M3 Q0/F1, M4 Q2/F1. Natural adjusted precision differences versus M0 are M2 -3.85 pp [-13.64,+6.57], M3 -3.85 pp [-18.84,+11.09], M4 -6.23 pp [-22.29,+10.53]. Mean adjusted change differences are -0.874 [-2.461,+0.418], -0.371 [-1.321,+0.545], -0.775 [-1.980,+0.384]. All intervals are paired 95% shared-component bootstrap intervals. At a common attainable 21-recommendation budget, M1-M3 tie M0 adjusted precision and M4 is worse. M2-M4 cannot attain the original common 26-recommendation budget without unfavorable cases; this is explicitly reported.

**Q1: optional exploratory ranking only.** Top 25% of the full 36-favorable pool selects nine: Q1 gives 5/9 adjusted successes versus existing-order 3/9. Top 50% selects 18: 10/18 versus 8/18. Paired advantages +22.2 pp [-16.4,+57.1] and +11.1 pp [-13.2,+35.9] are inconclusive. In the common 26-favorable pool, both orderings give 3/7 and 6/13. Natural decisions are identical. Earlier/recent results are mixed; recent top-half mean adjusted change worsens with Q1. Stable needs/BPM/ID tie breaks and inclusive-boundary sensitivities are recorded. No generator integration was justified.

**Failure diagnosis:** Original favorable successes/failures number 19/17. Median incoming previous MPG is 13.80/8.94, realized incoming MPG 18.39/17.31. On supported favorable cases (14 successes / 12 failures), expected incoming MPG is 14.51/10.88. Median gross realized rotation change is 119.06/150.53 minutes, allocation error 100.46/141.37, and nearby recorded trade count 0/1. Context counts are lower bounds with calendar flags. Realized quantities are diagnostic only. On 80 identical finite sides, adjusted-outcome correlations are Q0 +0.098, Q1 -0.037, Q2 +0.021, F0 +0.005, F1 -0.017, expected incoming MPG +0.070, realized MPG -0.009. Utilization/disruption are plausible context, not a demonstrated route to better screening; including displaced teammates does not strengthen the quality association.

Earlier/recent common populations contain 50/32 sides. Adjusted favorable rates are M0 66.7%/36.4%, M2 61.5%/33.3%, M3 64.7%/14.3%, M4 64.3%/14.3%. None of the 14 formerly less-examined events (28 sides) has lineup support: only original M0/M1 can be evaluated there (5/10 favorable successes). This is a coverage limitation, not a holdout result.

Among 35 common events with both sides supported, bilateral favorable counts are M0 one, M2 zero, M4 zero. The M0 bilateral case has both adjusted improvements, not both raw improvements. Unconditional bilateral improvement on that same scope is 13/35 raw, 10/35 adjusted. Full original context is 18/65 raw and 14/65 adjusted.

Examples selected by changed assessment and pre-date role difference: Sacramento/Valanciunas (2025) changes from favorable to unfavorable, avoiding an observed -0.755 adjusted change. Atlanta/Ilyasova (2017) and Toronto/Poeltl (2023) become favorable under F1 but decline -3.365 and -0.743 adjusted. Counterpart assessments and missingness remain visible. These are illustrations, not causal estimates.

**Decisions:** retain M0; retain Q1 only as optional research ranking; reject M2/M3/M4 as recommendation replacements and keep Q2/F1 descriptive in the notebook. Preserve S2_role. There is no combined score or candidate-generation integration. Warm preselected bilateral screening/simulation costs are 0.068/1.210 s. Cached Q2 arithmetic is 0.00034 s per side, excluding allocation generation: it needs no 40-attribute recalculation once allocations exist. Existing rotation code computes those attributes; no allocation-only generation path was added without evidence of recommendation benefit.

Four primary tables, per-variable distributions, all own/common/period comparisons, matched budgets, top-quarter/half rankings, bilateral counts, leave-one/two-event checks and per-side missingness are in `historical_trade_evaluation.ipynb`. Main objects: `pre_inputs10c`, `details10c`, `assessments10c`, `diagnostics10c`, `reports10c`, `matched10c`, `ranking10c`, `paired10c`, `checks10c`.

Principal integrity: **18 PASS, 0 FAIL, 2 NOT VERIFIED**. Screens, S0/S2_role errors, pre-date periods, changed-player cancellation/missingness, 48/240 constraints, both orientations, fresh-process APIs, 62 inherited cells and backend/source hashes reproduce. Primary uncertainty retains 61 exact-window components; a conservative 51-component sensitivity joins any same-team reused game and reaches the same conclusion. Intervals hold profiles/rotations fixed. Archived publication vintages, independent prospective/causal validity, exhaustive transaction/contract histories and CBA feasibility remain unverified. All outcomes were already examined. No new data, predictive model, dataset export or subsequent experiment. the earlier analysis is complete.

## Runtime architecture and dependencies

- `trade_assessment.py`: `SnapshotData`, `TradeAssessmentEngine`, `completion_overlay` and `focused_completion_audit`. Shared cached data, strict historical snapshots, player profiles, league needs, bilateral screening and preliminary candidate generation.
- `lineup_simulator.py`: `LineupSimulator`. Lazy validated stint loading, actual preceding-20-game rotations, one-player substitution and the existing 40 the earlier analysis attributes and coverage summaries.
- `preprocessing/core.py`: existing data preparation plus an extracted shared `validated_lineup_source`; score/clock/identity logic is unchanged. `preprocessing/trades.py` remains the source of the frozen rates, needs mappings, screening rule and lineup attributes. The hardcoded original 46-event research wrapper remains a historical reference, not a second application API.
- `historical_trade_evaluation.ipynb`: preserved research and corrected final validation/test outputs. `research_summary.md`: retained successful and unsuccessful research history. Neither backend imports or executes a notebook.

Python 3.10+ with **numpy, pandas, pyreadr and pyarrow** is sufficient for the backend. Research reruns additionally use Jupyter/nbformat, IPython, scipy, matplotlib, threadpoolctl and scikit-learn for the old the earlier analysis experiment. No package installation or network request occurs during backend initialization.

Required existing layout (datasets are shared, not duplicated):

```text
<project>/
  data collection/datasets/
    nba_player_games_2010_2026.csv
    nba_team_games_2010_2026.csv
    nba_player_team_seasons_2010_2026.csv
    nba_traded_players_2016_2026.csv
    nba_additional_verified_one_for_one_trades.csv
  data collection/NBA_Player_Movement.json
  .nba_preprocessing_cache/sources/
    player_profiles/player_master_<year>.rds
    player_impact/impact_<year>.rds
    bref_advanced/bref_advanced_<year>.rds
    schedule/schedule_<year>.rds
  nba_trade_recommender/
    trade_assessment.py
    lineup_simulator.py
    preprocessing/core.py
    preprocessing/trades.py
    preprocessing/sources/lineup_stats_regular_<year>.parquet
```

Keep the existing hustle snapshots in `preprocessing/sources/` for the retained preparation helpers. Missing required source files are not fetched automatically. `root=` may point to the NBA project root; otherwise it is discovered from the module's location, not the caller's notebook state.

## Supported snapshots and exact rules

Regular-season game caches cover 2009-10-27 through 2026-04-12. Screening needs an immediately preceding completed-season player cache and 20 earlier games for each selected team, so usable snapshots are within **2010-11 through 2025-26**, once the selected teams have those 20 games. Dates outside the cached regular-season interval are rejected; the day immediately following a season's last game is supported as its completed snapshot. With no date supplied, the default is **2026-04-13**, the final cached snapshot, not today's roster. All games and movements on the assessment date are excluded; timestamps are interpreted at date granularity.

The unchanged rule is incoming-minus-outgoing **immediate prior-season BRef BPM >=0** and **needs alignment >0**, retaining the original 1e-10 numerical tolerance. BPM requires at least 50 prior-season NBA minutes and the validated BRef-name/NBA-ID mapping; no older-season substitution or imputation. Box skills use current regular-season pre-date observations at >=100 minutes, otherwise the immediate preceding season at >=50 minutes. Undefined percentages stay missing. Needs are below-50th-percentile team categories relative to each league team's own preceding 20 games. The same seven mappings and equally weighted signed directions are used. No defined weak-category comparison produces an explicit `abstain_no_eligible_need` flag and warning.

## Initialize and assess a specified exchange

Run Python from the project root, or add it to `PYTHONPATH`:

```python
from nba_trade_recommender.trade_assessment import TradeAssessmentEngine

engine = TradeAssessmentEngine(as_of_date="2017-02-13", root=r"C:\path\to\6404_project")

# player_a leaves team_a; player_b leaves team_b.
assessment = engine.assess_trade(
    team_a="DEN", player_a="Jusuf Nurkic",
    team_b="POR", player_b="Mason Plumlee",
    include_lineups=False,
)
for side in assessment["sides"]:
    print(side["team_id"], side["bpm_difference"],
          side["needs_alignment"], side["favorable"], side["warnings"])
# DEN: +4.4, +1.0, True; POR: -4.4, -1.0, False.

needs = engine.team_needs("DEN")  # raw metric, percentile, benchmark_n, weakness/strength
player = engine.player_profile("Jusuf Nurkic")  # source periods, exposure, rates and missing values
another_date = engine.at("2024-02-08")  # shares source tables and season caches
```

Native NBA integer IDs and unambiguous normalized names are supported; team abbreviations and retained full names also resolve. Prefer IDs at application boundaries. Unknown/ambiguous inputs and identical teams/players raise `ValueError`. Unsupported dates or insufficient needs history raise `SnapshotUnavailable`, a `ValueError` subclass. Unavailable player quality returns status `unavailable`, `favorable=None` and a missingness warning. Genuine no-need abstentions retain their explicit flag; do not silently count them as negative decisions.

The returned dictionary contains `as_of_date`, `season`, two `sides`, category comparisons and `financial_and_legal_feasibility="not_assessed"`. Each side includes BPM/needs conditions, favorability, incoming/outgoing profile dictionaries, a team-needs DataFrame and warnings. Manual team/player assignments are conditional inputs, not proof of contractual ownership.

## Generate preliminary candidates

```python
candidates = engine.generate_trades(team="DEN", top_n=20)
for_one_player = engine.generate_trades(
    team="DEN", outgoing_player="Jusuf Nurkic", top_n=20
)
shortlist = for_one_player["candidates"]  # pandas DataFrame
print(shortlist[["outgoing_id", "incoming_id", "other_team_id",
                 "bpm_difference", "needs_alignment", "counterparty_favorable"]])
```

Only the **selected team's** favorable candidates are returned. Incoming players come from other teams' observed rotations. The conservative roster proxy uses previous-20-game positive-minute appearances, latest pre-date team appearances and known pre-date movements; same-day/ambiguous movements and non-appearing acquisitions can limit coverage. It is not an exhaustive contract roster. A rescission affects this snapshot filter only after its status date, avoiding future cancellation knowledge in past inputs.

Ordering is needs alignment, then BPM difference, then stable player IDs. This is a deterministic descriptive ordering, not a fitted score, expected benefit or optimizer. Superstars and counterparty-unfavorable exchanges can appear: salary, picks, market value, agreement likelihood, financial/legal feasibility and mutually beneficial trade optimization have **not** been assessed. The returned warnings and `counterparty_favorable` field must remain visible to consuming applications.

## Run detailed lineup simulation independently

```python
from nba_trade_recommender.lineup_simulator import LineupSimulator

simulator = LineupSimulator(engine=engine)  # reuse loaded sources
scenario = simulator.simulate_trade("DEN", "Jusuf Nurkic", "POR", "Mason Plumlee")
# Alternatively: LineupSimulator(as_of_date="2017-02-13", root=...).

side = scenario["sides"][0]
if side["status"] == "supported":
    print(side["affected_minutes"], side["affected_rotation_share"])
    print(side["components"]["shooting"])
    print(side["attributes"][["attribute", "identified_change_contribution",
                              "absolute_paired_coverage", "change_coverage"]])
else:
    print(side["warnings"])

# Or attach both components to the original assessmentassessment_with_lineups = engine.assess_trade(
    "DEN", "Jusuf Nurkic", "POR", "Mason Plumlee", include_lineups=True
)

if not shortlist.empty:
    c = shortlist.iloc[0]
    detailed_candidate = engine.assess_trade(
        "DEN", int(c.outgoing_id), int(c.other_team_id), int(c.incoming_id),
        include_lineups=True,
    )
```

Lineup snapshots are retained for **2016-17 through 2025-26**, subject to complete validated preceding-20-game windows. No lineup cache is loaded by screening alone. The simulator does not require favorable screening; missing lineup sources return status `unavailable` while screening remains usable.

Outputs include affected original/simulated lineups, affected minutes and rotation/possession shares, all before/after lineups, frozen profiles, per-attribute summaries, grouped quality/shooting/playmaking/rebounding/concentration/order-statistic tables, and explicit missingness/warnings. The shared backend computes the original 40 fields, including five ascending THREE_PAR ranks and five AST/36 ranks. `contains_outgoing` in both lineup frames marks **originally affected exposure**, not current membership of the outgoing player after substitution.

`before_paired_mean` and `after_paired_mean` use identical finite pairs. Read `absolute_paired_coverage`, `change_coverage`, `missing_absolute_share`, `unknown_change_share`, `levels_meet_90pct` and `change_meets_90pct`. Identified linear changes can remain known when unchanged teammate terms cancel, even when absolute levels are unavailable. This does not impute those levels. Zero outgoing exposure is flagged and gives zero fixed-rotation change. Current PMM is measured lazily from validated pre-date stint margins, never imputed in the screening profile.

Scoring HHI uses scoring rates and is **not actual usage concentration**; assist HHI is likewise an adapted rate measure. There is no universal favorable direction for concentration or order statistics and no combined lineup recommendation score. Native BPM/RAPM index changes are not calibrated team NetRtg changes.

## Corrected final historical validation

The original 66-event experiments remain unchanged in the notebook and research history. Final completed-trade validation excludes only the **2022-01-10 Denver/Detroit Bol Bol?Rodney McGruder** exchange, rescinded January 13, 2022. See the [NBA/AP transaction report](https://www.nba.com/news/pistons-rescind-trade-nuggets-bol-bol) and [Denver's BRef transaction record](https://www.basketball-reference.com/teams/DEN/2022_transactions.html). `COMPLETION_REVIEWS` and `completion_overlay()` retain the original ID/source record, status date, reason and sources. The original CSV and movement JSON are untouched. Source package `complete` describes record completeness, not final transaction status.

The focused 66-event audit checked recorded routes and subsequent appearances. Three events required targeted status checks. The rescinded event is removed; [Adams/Oladipo](https://www.nba.com/rockets/news/rockets-complete-trade-with-memphis) and [Dieng/Plumlee](https://www.nba.com/thunder/news/release-mccain-260204) remain completed despite no receiving appearances. Nonappearance alone is never exclusion. Among the retained 65 events, 27 have one nonappearing acquisition and two have neither acquisition appear in-window; no further origin-after-trade or route-conflict signal remains. This was a focused audit, not exhaustive external re-verification.

```python
registry, original_records = engine.data.registry()
completed_status = registry.loc[registry.completed_validation_eligible]
# Status filter only: season/window/BPM/profile requirements still apply.
# The corrected evaluation sample meeting all those gates is 65 events / 130 sides.
```

Brackets below are 95% event/shared-window-component bootstrap intervals. Rates are percentages, advantages percentage points and efficiency changes points/100 possessions. The retained methodology uses 2,000 fixed-seed draws, 61 components / 125 unique team windows, paired sides and season-block sensitivity. Original predictions, profiles and outcomes were reused. No old fitted models were rerun.

| Corrected final result | Raw NetRtg | Opponent + venue adjusted NetRtg |
| --- | ---: | ---: |
| Completed trades | 65 | 65 |
| Team observations | 130 | 130 |
| Favorable assessments | 36 | 36 |
| Favorable assessments improved | 21 | 19 |
| Recommendation coverage (%) | 27.7 [21.2, 34.3] | 27.7 [21.2, 34.3] |
| Favorable improvement (%) | 58.3 [41.9, 74.4] | 52.8 [35.3, 69.7] |
| Unconditional improvement (%) | 50.0 [41.3, 59.0] | 45.4 [37.1, 53.2] |
| Non-favorable improvement (%) | 46.8 [35.3, 57.3] | 42.6 [32.1, 52.7] |
| Mean favorable change | 1.267 [-0.268, 2.827] | 0.932 [-0.459, 2.326] |
| Median favorable change | 0.985 [-0.863, 3.452] | 0.987 [-0.999, 2.878] |
| Mean non-favorable change | -0.406 [-1.402, 0.587] | -0.692 [-1.669, 0.255] |
| Rate advantage over unconditional (pp) | 8.3 [-6.0, 23.4] | 7.4 [-7.9, 23.1] |
| Rate advantage over non-favorable (pp) | 11.5 [-8.7, 32.3] | 10.2 [-11.1, 31.5] |
| Mean advantage over non-favorable | 1.673 [-0.214, 3.583] | 1.623 [-0.125, 3.417] |

The primary adjusted result is **19/36 (52.8%)** versus 45.4% unconditional and 42.6% non-favorable. Its mean advantage +1.623 has interval [-0.125,+3.417]. Independent predictive validity and causal effects remain unestablished; these already examined outcomes are exploratory historical evidence. Rating-estimation uncertainty and all unmeasured roster/opponent factors are not captured by the conditional bootstrap.

Corrected lineup coverage is **49 events / 98 sides**, with 26 favorable sides: raw 16/26, adjusted 14/26. Fifteen zero-outgoing-exposure sides remain. Mean-BPM absolute-composition validation still has only N=3. Other primary attributes have N=59; no-change and simulator errors use identical observations and the inherited >=90% profile-coverage convention. Accuracy is descriptive frozen-profile composition accuracy, not future lineup/team-performance prediction.

| Frozen-profile attribute | N | Simulator MAE | No-change MAE | MAE reduction (%) |
| --- | ---: | ---: | ---: | ---: |
| mean_BPM (mean player BPM index) | 3 | 0.3932 | 0.6576 | 40.2 |
| mean_fg3a36 (per 36 player-minutes) | 59 | 0.2704 | 0.2680 | -0.9 |
| lineup_three_point_pct (percentage points) | 59 | 0.6933 | 0.7925 | 12.5 |
| lineup_ts (percentage points) | 59 | 0.6676 | 0.7411 | 9.9 |
| mean_ast36 (per 36 player-minutes) | 59 | 0.2161 | 0.2243 | 3.7 |
| mean_tov36 (per 36 player-minutes) | 59 | 0.0811 | 0.0910 | 10.9 |
| mean_oreb36 (per 36 player-minutes) | 59 | 0.1202 | 0.1142 | -5.2 |
| mean_dreb36 (per 36 player-minutes) | 59 | 0.1858 | 0.1964 | 5.4 |
| scoring_hhi (HHI index) | 59 | 0.0022 | 0.0023 | 1.0 |
| THREE_PAR_rank1 (percentage points) | 59 | 3.0663 | 2.9893 | -2.6 |
| THREE_PAR_rank5 (percentage points) | 59 | 2.5641 | 2.9628 | 13.5 |
| ast36_rank1 (per 36 player-minutes) | 59 | 0.1513 | 0.1510 | -0.1 |
| ast36_rank5 (per 36 player-minutes) | 59 | 0.4886 | 0.5309 | 8.0 |

Corrected bilateral outcomes: raw **18 both / 29 one / 18 neither** improved; adjusted **14 / 31 / 20**. Only one event has both preliminary screens favorable. Reciprocal BPM differences cannot strictly improve both sides; both favorable requires a BPM tie and both needs conditions. Historical outcome improvement is not equivalent to bilateral trade benefit.

## Executed tests, performance and application integration

Fresh-process tests initialize both components without notebook execution. All **130 corrected screening assessments** and **98 supported lineup scenarios / 3,920 attribute summaries** reproduce existing the earlier analysis/9D calculations. Tests cover favorable/unfavorable exchanges, zero exposure, missing source/attribute coverage, invalid inputs/dates, reciprocal orientation, selected-team and selected-outgoing generation, and a detailed generated-candidate simulation. Initialization leaves lineups unloaded; the status overlay preserves all 161 original registry entries while excluding the rescinded event from final validation. Final checks: **22 PASS, zero FAIL**, one predictive/vintage limitation NOT VERIFIED and financial/legal/contract feasibility NOT ASSESSED. A separate fresh process also constructs Model 2 directly. Exact checks and machine timings are saved in the earlier analysis of the notebook.

Final fresh-process measured construction cost is **8.14 seconds**; warm bilateral screening median **0.045 seconds**, warm bilateral lineup simulation **0.216 seconds**, selected-team generation **30.85 seconds** and specified-outgoing generation **4.83 seconds**. These are local measurements, not guarantees; disk cache, active seasons and candidate pool size matter. Initialize data once and reuse `engine.at(date)` rather than reload per request. Lineup validation and measured-PMM caches load lazily once per active season. Specifying an outgoing player reduces generation latency and candidate pool size.

For a future application, call these Python interfaces and render both side assessments, native units, coverage and warnings. DataFrames are deliberate Python outputs: use `.to_dict("records")`, ISO-format timestamps and map NaN to null when creating a JSON response. Keep date views and source tables separate from mutable UI state. Handle `ValueError`/`SnapshotUnavailable` as input/data-support failures. Financial/legal/roster feasibility must be supplied by other developers; it is never implied by a favorable result.

Known limitations: observed-rotation roster proxies omit inactive/non-appearing players; historical statistical publication vintages are not archived; other transactions, health, opportunity and coaching are uncontrolled. Fixed historical minutes and teammates differ substantially from later rotations. The prototype has no independent predictive validity, causal trade effect, exact future rotation or financial/legal guarantee. No new predictive models, thresholds, chemistry, salary/CBA logic, frontend or deployment were added.

## Archived research documentation

The following notes preserve earlier experiment records, including unsuccessful approaches and superseded 66-trade results. **They are not the corrected final validation above.** The complete chronological research record also remains in `research_summary.md` and the original notebook cells.

<details>
<summary>Earlier research README (historical record)</summary>

# NBA historical trade evaluation
The earlier analysis is complete for the available screening/fixed-rotation backend. All 37 favorable identities and 22/37 raw / 20/37 adjusted successes reproduce. Lineups support 50 events / 100 sides; profile coverage permits 60 box-skill composition comparisons and only three mean-BPM comparisons. Some composition errors improve modestly on no change, but subsequent rotation overlap and NetRtg associations remain weak. Use scenarios as descriptive prototype illustrations, not validated forecasts. No separate the earlier analysis app exists here, and one inherited DEN/DET transaction requires completion-status review. Earlier results and source data are preserved; no further analysis has begun.

## Run and layout

Open `historical_trade_evaluation.ipynb`, restart its Python kernel and run cells in order. Preparation and reference checks precede the historical-trade audit. Intermediate tables and result dictionaries remain in memory; see the assignments in each topic section for their exact identifiers. No dataset or model exports are needed.

```text
nba_trade_recommender/
    README.md
    research_summary.md
    historical_trade_evaluation.ipynb
    preprocessing/
        core.py
        trades.py
        sources/  # 20 unique existing lineup/hustle source snapshots
```

Python dependencies: numpy, pandas, pyarrow, pyreadr, matplotlib, scipy (correlation and small rating systems), threadpoolctl, IPython and Jupyter; nbformat/nbclient support headless execution. No R modeling, sklearn or XGBoost dependency remains. Root resolution walks parent directories until it finds `data collection/datasets/nba_team_games_2010_2026.csv`; no machine-specific workspace path is embedded in preparation.

Shared data remains unchanged at `../data collection/datasets/`, `../data collection/NBA_Player_Movement.json` and `../.nba_preprocessing_cache/sources/`. These provide player/team games, trades/movements, completed-season player profiles, impact ratings and validated BRef identity mapping. Only the existing project-specific raw lineup snapshots (2017-2026) and hustle snapshots (2016-2025) remain locally. They were not duplicated from shared sources.

`core.py` retains source access, score/clock/identity validation, historical cohorts, the original 28 player rates and 140 order-statistic features, 13 advanced metrics, 13 composition features and deterministic exact-four-core matching. `trades.py` retains registry/package verification, strict windows, all-positive-duration rotations, prior player information and team outcomes. Neither reads obsolete notebooks, model scripts or recovery-only code. The original feature definitions are retained infrastructure, not validated chemistry predictors.

## Cleanup and recovery

Before changes, all 478 original workspace files, including Git state, untracked notebooks, results and source data, were archived at [the workspace recovery snapshot](../../6404_project_recovery/stage6a_20261126.zip) outside the workspace. Every original entry was read and matched to its SHA256 manifest; archive CRC verification also passed before deletion and after consolidation. The archive additionally contains the frozen pre-cleanup reference audit. Restore into a separate directory to recover the original layout; never overwrite shared working data casually.

Thirty-nine original paths were retired after checksum verification and dependency extraction: 20 unique lineup/hustle snapshots were retained under `preprocessing/sources/`, and 19 superseded implementations, result documents/plots and redundant derived files were removed from active use. The active project has 25 files instead of 40. The former `lineup_model_replication` folder, old fitted-model experiments, plots and duplicate derived caches are retired. Unrelated projects were untouched. `research_summary.md` preserves research references, methodological differences, quantitative tables, negative findings and stopping decisions. Its archived paths identify historical implementations, not active imports. No previous predictive experiment was rerun for verification.

## Verification

The retained pipeline executed from a fresh Python kernel. All 40 canonical output references reproduced, including player features, lineage/membership, exposure/scoring and training-only composition cutoffs. Source and unrelated-file hashes are exact; canonical numerical fingerprints sort identities, normalize numeric dtypes and round to ten decimal places. Direct score/clock checks use 1e-8 tolerance; permutation/composition checks use 1e-12. The complete before/after table is in the notebook.

| Component | Before | After | Difference | Status |
| --- | ---: | ---: | ---: | --- |
| Player-game rows | 429,172 | 429,172 | 0 | PASS |
| Team-game rows | 40,696 | 40,696 | 0 | PASS |
| Trade registry rows | 1,812 | 1,812 | 0 | PASS |
| Trade events / verified one-for-one | 503 / 116 | 503 / 116 | 0 | PASS |
| Eligible historical lineups, eight 2018-19 to 2025-26 cohorts | 61,451 | 61,451 | 0 | PASS |
| Eligible lineups at 25 minutes | 3,827 | 3,827 | 0 | PASS |
| Matched pairs at 25 minutes | 7,826 | 7,826 | 0 | PASS |
| Retained advanced fields in original eligible population | 13, complete | 13, complete | 0 | PASS |
| Order-statistic/composition, metrics and identity fingerprints | Frozen references | Matched | None | PASS |

Executed check totals: **76 PASS, 0 FAIL, 3 NOT VERIFIED**. The three unverified items are historical publication/model vintages, exact contractual rosters between appearances, and undocumented early production-model performance numbers. No unsupported result is presented as verified. An initial notebook serialization error (`nan` in embedded reference metadata) stopped execution before trade reconstruction; it was fixed and the notebook was rerun from a fresh kernel. There were no unresolved source or feature mismatches.

The registry's 520 missing player-ID rows represent nonplayer assets, separately validated; they are not 520 missing NBA-player mappings. Player/team game keys have zero duplicates and no required-field missingness. The 1,812 registry rows include 1,272 valid player legs, 520 nonplayer rows and 20 ambiguous same-day legs. Registry dates, routes and IDs match the frozen fingerprint.

## Historical trade population

Retain verified reciprocal, in-season, two-team one-player-each swaps. Picks/cash may accompany the swap and are flagged. Require both team sides, complete 20-game windows, validated pretrade lineup games, and sufficient preceding-season quality/skill history for both exchanged players. A player needs at least 50 prior-season minutes and finite PMM, RAPM/O-RAPM/D-RAPM, BPM/OBPM/DBPM, usage, TS, assist percentage, three-point attempt rate/accuracy, offensive/defensive rebound percentage and age. This coverage rule is explicit; it does not imply statistical reliability or complete rotation coverage.

| Eligibility filter | Trade events | Team sides |
| --- | ---: | ---: |
| All verified one-for-one | 116 | 232 |
| In-season | 58 | 116 |
| Historical lineup source available | 56 | 112 |
| Complete strict 20-game before/after windows | 54 | 108 |
| Complete validated pretrade rotations | 54 | 108 |
| Both exchanged players have required prior information | **46** | **92** |

Exclusions from all 503 events: 387 not verified two-team one-for-one; 58 offseason/outside regular season; 2 lacking historical lineup source; 2 lacking complete windows; 8 lacking sufficient prior information for exchanged players. Every excluded event and reason remains in the notebook. Both sides are excluded together if either side fails.

| Regular season | Events | Team sides |
| --- | ---: | ---: |
| 2016-17 | 6 | 12 |
| 2017-18 | 5 | 10 |
| 2018-19 | 5 | 10 |
| 2019-20 | 3 | 6 |
| 2020-21 | 7 | 14 |
| 2021-22 | 3 | 6 |
| 2022-23 | 3 | 6 |
| 2023-24 | 6 | 12 |
| 2024-25 | 4 | 8 |
| 2025-26 | 4 | 8 |

## Windows, rotations and player information

Windows are the last 20 regular-season team games strictly before, and first 20 strictly after, the transaction date, within the same season. Same-day games enter neither window. Prior annual metrics always come from the immediately preceding completed regular season, with an asserted season-end date before the transaction. Current-season completed annual statistics never enter pretrade inputs. Historical publication vintages remain unverified, so season lagging alone does not certify a real-time archival forecast.

Lineup source validation covers 11,978 games across 300 team-seasons (2016-17 through 2025-26). One 2023-24 game is absent; all retained pretrade windows still have 20 validated games. The original eight eligible feature cohorts cover 240 team-seasons. Earlier trade seasons use available quality/skill profiles without pretending that early hustle coverage satisfies the original 28-feature cohort rules.

All positive-duration lineups enter, without a 25-minute survival cutoff: **15,375 team-trade-lineup records**, of which **4,416 contain the outgoing player**, across 88,810 team-clock minutes. These are repeated window-specific observations, not independent unique lineups. Whole-rotation denominators include all raw validated stints. One aggregate possession assigned only to zero-duration lineups is reported separately; it is not reassigned or silently renormalized.

| Coverage/share across 92 team sides | Mean | Median | Range |
| --- | ---: | ---: | --- |
| Complete five-player quality/skill minute coverage | 50.35% | 49.54% | 0.04%-99.00% |
| Complete five-player quality/skill possession coverage | 50.25% | 49.82% | 0.07%-99.04% |
| Outgoing player's court-time share | 26.10% | 25.44% | 0%-64.45% |
| Outgoing share of all player-minutes | 5.22% | 5.09% | 0%-12.89% |

These minute and possession coverage figures require all five lineup members to have measured prior features; they are not individual-player weighted coverage. Only 9 team sides reach 90% complete-lineup minute coverage; no event has both sides at that level. Missing prior information affects 323 player/team-trade records: 286 without a preceding-season profile and 37 below 50 prior minutes. Rookies, returning players and low-minute histories are retained in rotation denominators. Optional hustle fields have additional historical missingness and do not determine primary eligibility; missing/all-zero unavailable tracking fields are not imputed as measured zero.

PMM means observed plus/minus per minute, not adjusted impact. Raw hoopR RAPM and BRef BPM remain distinct sources; positive defensive RAPM denotes defensive contribution. Native NBA IDs and validated annual BRef joins are reused. Usage/TS/assist/rebound fields keep cached NBA source fractions. Three-point volume includes 3PA/FGA and attempts per 36; accuracy is makes/attempts with the original zero-attempt convention. Cached NBA turnover percentage is retained separately from the labeled box proxy `TOV/(FGA + .44*FTA + TOV)`. Traditional defensive and hustle totals are available per 36, with their missingness table in the notebook.

`pre_inputs` contains pretrade identifiers, rotation coverage, prior player metrics and pretrade team summaries. Observed outcomes and future/same-day contamination diagnostics are separate. Team ratings use `100 * points / aggregate estimated possessions`, with the matching opponent denominator for defensive rating; net rating is ORtg minus DRtg. Lineup ratings use actual cached offensive/defensive possession counts. Three-point rates use shot denominators, assists/turnovers use possessions and rebounding uses available rebounds. Outcomes do not select favorable trades or define team needs.

## Contamination, examples and decision

Additional trades occur within the combined windows for **75 team sides / 45 events**; other recorded roster movements affect **85 sides / all 46 events**. Four same-day player appearances affect two events. The outgoing player has zero pre-window court time for **13 sides / 11 events**, and appears in post-window logs for one side/event; incoming players have no pre-window team appearances. Forty events include additional nonplayer consideration. These observations remain flagged rather than silently removed. Movement records are records, not distinct verified causal events or exact contract-roster reconstructions.

Examples were selected solely by earliest, median and latest eligible dates: **2017-02-13 Plumlee/Nurkic**, **2021-03-25 Wright/Joseph**, and **2026-02-05 Vincent/Kennard**. The notebook shows both team sides, the largest pretrade lineups and affected four-player cores. For example, Nurkic occupied 22.44% of Denver's pre-window court time and Plumlee 59.97% of Portland's. No example was selected for its posttrade outcome.

**Recommendation: the infrastructure supports a small exploratory historical evaluation, but the data does not yet support full-rotation lineup valuation or a reliable trade recommender.** Forty-six event units, roughly half-rotation complete-feature coverage, zero-minute outgoing cases and pervasive roster churn severely constrain inference. Missing coverage must remain visible. Preserve event-level chronological partitions, avoid treating two sides or overlapping lineups as independent, and distinguish observed team changes from causal trade effects. Injuries, opponents, coaching, schedules, selection and annual metric vintages remain unresolved. No predictive or optimization analysis is authorized here.

## Completed coverage experiment

**Decision:** existing pretrade logs substantially improve descriptive attribute coverage. Use attribute-specific current-season rates with a transparent provisional 100-minute minimum and a preceding-season fallback (at least 50 minutes) when current exposure is insufficient. This is a practical reporting rule, not an optimized or predictively validated threshold. Retain all four exposure sensitivities, source periods, games/minutes and shot denominators. Do not impose joint impact/skill eligibility on every descriptive attribute.

All **323** previously deficient player/team-trade records have positive-minute current-season games before the trade: **248 rookie candidates**, **38 returning/unavailable preceding-season profiles**, and **37 limited prior-minute profiles**. Earlier completed NBA logs exist for all 38 returning cases and 14 of the 37 limited-minute cases. Rookie status is inferred from available NBA logs, not established from a complete career registry; coverage begins in 2009-10. Median current minutes are 242.08, 139.00 and 143.02 respectively. Missing metrics and the attributes they prevent are retained per player.

The following percentages are mean complete-five-player lineup-minute coverage across the original **92 sides / 46 events**. Adequate events require both sides >=90% plus incoming/outgoing attribute availability.

| Attribute | Prior only A | Current B, 100 min | Fallback C, 100 min | C events both sides >=90% |
|---|---:|---:|---:|---:|
| shooting_volume | 50.35% | 95.48% | 97.45% | 41 |
| shooting_accuracy | 41.44% | 78.49% | 80.04% | 15 |
| scoring_efficiency | 50.35% | 95.48% | 97.45% | 41 |
| playmaking | 50.35% | 95.48% | 97.45% | 41 |
| ball_security | 50.35% | 95.48% | 97.45% | 41 |
| rebounding | 50.35% | 95.48% | 97.45% | 41 |
| traditional_defense | 50.35% | 95.48% | 97.45% | 41 |
| individual_plus_minus | 50.35% | 95.48% | 97.45% | 41 |
| RAPM_quality | 50.35% | 50.35% | 50.35% | 0 |
| BPM_quality | 50.35% | 50.35% | 50.35% | 0 |
| advanced_defensive_impact | 50.35% | 50.35% | 50.35% | 0 |
| core_descriptive_skills | 41.44% | 78.49% | 80.04% | 15 |

For C at 100 minutes, basic rate attributes have **92.21% individual coverage**, **99.44% player-minute coverage**, **97.45% complete-lineup minute coverage**, **97.41% possession coverage**, and **92.71% coverage of affected-lineup minutes** (defined outgoing rotations only). All 92 incoming and outgoing slots have these attributes. Joint skills/shooting accuracy have 87.81%, 95.87%, 80.04%, 80.10% and 74.29% respectively; 87 of 92 slots have defined shooting accuracy. Missing accuracy includes zero-attempt histories, not only absent players. Shooting volume remains known for nonshooters; no undefined percentage becomes a measured zero.

| Current minimum minutes | B basic volume/rates | C basic volume/rates | B joint skills | C joint skills |
|---|---:|---:|---:|---:|
| 0 | 99.98% | 99.98% | 81.73% | 81.73% |
| 50 | 98.20% | 99.02% | 80.52% | 81.18% |
| 100 | 95.48% | 97.45% | 78.49% | 80.04% |
| 200 | 86.47% | 93.42% | 71.91% | 76.96% |

Basic volume/rates share the reported coverage for shooting volume, TS, assists, turnovers, rebounding and traditional defense. Joint skills additionally require defined shooting accuracy. The original the earlier analysis complete-quality/skill benchmark was **50.35%**; the directly comparable new strict box-skill A/C comparison is **41.44% versus 80.04%**. These have different feature requirements from the earlier analysis, and the new audit treats zero-attempt accuracy as undefined rather than inheriting its source zero convention.

**Impact limitations:** RAPM/BPM/advanced defensive impact remain at **50.35% lineup minutes**, **50.25% possessions**, **86.70% player-minutes**, and **46.79% affected-lineup minutes**, with no event reaching 90% on both sides. Current PMM is unadjusted observed plus/minus, not a replacement for impact ratings. Most composition inputs depending on annual usage/assist percentage/impact retain the same 50.35% coverage; shooter-count inputs reach 80.04%, while two-way-shooter inputs reach only 39.85%. These are input-availability audits, not new computed composition features; accuracy requirements are conservative and do not infer a shooter's class without established thresholds.

**Eight excluded events:** seven have exchanged-player core skills at any positive current exposure, five at 50 or 100 minutes, and three at 200 minutes (four with fallback). At 100 minutes, one event has >=90% joint-skill rotation coverage on both sides, but it lacks complete alternative-player profiles: **none of the eight simultaneously meets both conditions**. The five recoverable skill-profile cases therefore remain limited by rotation coverage. None of the eight recover complete exchanged-player RAPM/BPM eligibility. These are potential descriptive-skill additions only: the primary population stays **46 events / 92 sides**, with the eight-event audit separate. No posttrade performance determined recovery.

**Integrity:** all 40 canonical references and the earlier analysis's 76 PASS / 0 FAIL / 3 NOT VERIFIED results reproduced. All source/unrelated checksums remained unchanged. New current profiles use only positive-minute games strictly before the transaction; same-day games are excluded. Rates aggregate numerators and denominators, and missing source fields propagate rather than being silently summed as zero. Prior impact and annual usage/assist-percentage fields retain separate prior-season source labels. Stint-derived PMM requires validated scoring and a stint match for every included player game. Existing zero-minute production anomalies are excluded from current skill totals. The 54-event structural audit differs only in the explicit prior-feature eligibility gate; identity, directions, windows and lineup validity remain enforced.

**Remaining limits:** 100 minutes and small shot samples are noisy; availability is not reliability. Fallback mixes source periods without blending and cannot resolve aging, injury or context changes. A sufficient current minute sample with undefined accuracy stays missing rather than falling back opportunistically. Annual publication/model vintages, roster churn and observational confounding remain unresolved. The data supports descriptive roster attributes, with explicit accuracy and impact gaps; it does not establish trade value or predictive performance.

The earlier analysis stops here. No models, roster scores, roster assessment, trade evaluation, simulations or generators were implemented.


Implementation: `preprocessing/trades.py::skill_coverage_audit(prepared, trade)` returns player profiles, missing-player audit, side/attribute coverage, summaries and the separate excluded-event audit in memory. `historical_population` defaults to the original eligibility rule; `require_prior=False` is used only for the separately labeled structural audit. Run the existing notebook sequentially; no additional notebook, source cache, CSV or model export was created.

## Completed pretrade team and personnel needs profiles

**Scope:** the original **46 events / 92 team sides**, across **30 distinct trade dates**, with no population expansion or posttrade analysis. All objects live in `personnel_needs_results` in the existing notebook. No models, objective weights, replacements, trade scores or optimization were implemented. Stop here before the earlier analysis.

### Team benchmarks and candidate needs

Each date uses the last 20 regular-season games strictly before that date, within the same season, for every eligible NBA team. There are **897 eligible team-date windows**. Benchmark N is **28-30**, not assumed to be 30: 2018-11-29 has 28 eligible teams and 2021-02-08 has 29; the other dates have 30. Full per-metric/date N, raw ranges and game IDs/start/end dates remain accessible.

Team metrics are 3PA/FGA, 3PM/3PA, TS = PTS/[2*(FGA+.44*FTA)], offensive rating, assists and turnovers per 100 possessions, offensive/defensive rebound shares using available rebounds, defensive rating and net rating. Ratings aggregate points and estimated possessions with the matching opponent denominator for defense. Additional supported opponent measures are eFG, 3P accuracy and turnovers per 100 opponent possessions. These use actual cached opponent game statistics; no unavailable tracking/defensive measure is invented.

Percentiles are `100*(average_rank-.5)/N` for finite eligible teams, reversing own turnovers, DRtg and opponent shooting so higher ranks have the stronger-oriented direction. Volume/assist rankings are descriptive direction conventions, not claims that more is always better. Raw metrics remain beside percentiles. All continuous ranks are retained; the lowest categories are candidate needs, with no composite weighting. A side's lowest-ranked category need not be below the league median. Related categories such as TS/ORtg/net rating are not independent objectives.

### Personnel attributes and exposure-compatible shooting

The earlier analysis rule C supplies current-season predate skills at >=100 minutes, otherwise preceding-season profiles at >=50 minutes. Preserve profile source, exposure, attempts and missingness. Retained direct attributes are means of PTS/36, 3PA/36, AST/36, TOV/36, offensive/defensive rebounds/36, steals/blocks/36, individual TS, 3PA/FGA and unadjusted PMM. Native-ID prior RAPM/BPM and their offensive/defensive components remain separate quality inputs, with no imputation.

For lineup personnel 3P accuracy, pool `sum(3PA36*3P%)/sum(3PA36)`. A measured zero-attempt player contributes zero attempts and makes while their individual percentage stays undefined. Pooling raw historical shot totals would over-weight longer samples; normalization gives each of the five players the same intended lineup exposure. Lineup personnel TS similarly pools PTS36 over `2*(FGA36+.44*FTA36)`; aggregate 3PA/FGA pools per36 rates. These are personnel reference summaries, **not observed or predicted lineup efficiencies**.

The retained distribution methodology supplies all five ascending order statistics of 3PA/FGA and AST/36; scoring/assist HHI based on per36 rates; shooting/assist dispersion; scoring minima/maxima; and assist-shooting covariance. HHI uses the original concentration formula, with adapted scoring/assist-rate inputs rather than claiming equivalence to prior usage%/AST% features. Continuous measures avoid new volume-shooter/playmaker performance cutoffs. Counts of known zero-attempt and 1-49-attempt profiles describe evidence only; 50 attempts is not a reliable-shooter threshold.

### Rotation aggregation and coverage

Every positive-duration observed lineup remains in its full rotation denominator. For each attribute, retain **observed contribution**, **covered-rotation mean**, **missing share**, possession-weighted equivalents, minute-weighted 10th/50th/90th percentiles and outgoing-lineup coverage. Partial player aggregation is separate and retains its player-minute denominator. Covered averages are never presented as full-rotation estimates.

| Personnel attributes | Mean lineup-minute coverage | Possession coverage | Affected-lineup minute coverage | Team sides >=90% |
|---|---:|---:|---:|---:|
| Basic per36 rates, ranks, HHI, dispersion/covariance | 97.45% | 97.41% | 92.71% | 87/92 |
| Pooled 3P accuracy, pooled TS and 3PA/FGA | 97.45% | 97.41% | 92.71% | 87/92 |
| Full-lineup RAPM/BPM and offensive/defensive components | 50.35% | 50.25% | 46.79% | 9/92 |

The weakest side has **84.43%** descriptive lineup-minute coverage. Individual basic-attribute player-minute coverage remains **99.44%**. The new pooled 3P-accuracy coverage exceeds the earlier analysis's 80.04% strict all-five-individual-accuracy coverage by appropriately retaining known zero-attempt players; it does not fill their percentages.

Across sides, **17.42%** of rotation minutes include a measured zero-attempt player. **62.71%** include at least one player with only 1-49 selected-profile attempts; defined accuracy therefore does not establish precision. Attempt evidence is missing for 2.55% of minutes. Configuration shares are 80.04% with no zero-attempt profiles, 17.33% with exactly one, 0.08% with two or more, and 2.55% unknown. Missing shares are retained. These statuses describe the selected historical profiles, not permanent player types.

**Which composition adds information?** Linear player means equal minutes-weighted player aggregation on the same covered lineup subset (verified to 1e-10). Counts of per-player indicators are also linear after that transformation. Ranks/extrema, dispersion, HHI, covariance and the joint configuration indicator cannot generally be recovered from those means and describe distribution/co-occurrence. Ratios of pooled rates and averages of lineup ratios are likewise distinct summaries. None establishes chemistry, predictive value, or a causal advantage from balance/concentration.

### Descriptive consistency relationships

All-available comparisons use **92 sides / 46 events / 89 unique team-date windows**. The high-coverage sensitivity uses 87 sides / 46 events / 84 unique team-dates. Reported correlations are with raw team statistics; higher turnovers are worse on both raw measures.

| Personnel attribute vs observed team metric | Pearson | Spearman |
|---|---:|---:|
| lineup_three_point_attempt_rate vs three_point_attempt_rate | 0.968 | 0.970 |
| lineup_three_point_pct vs three_point_accuracy | 0.769 | 0.712 |
| lineup_ts vs ts | 0.899 | 0.894 |
| mean_ast36 vs assists_per100 | 0.877 | 0.848 |
| mean_tov36 vs turnovers_per100 | 0.797 | 0.739 |
| mean_oreb36 vs offensive_rebound_pct | 0.868 | 0.852 |
| mean_dreb36 vs defensive_rebound_pct | 0.530 | 0.535 |

The >=90% coverage correlations are similar (Pearson 0.541-0.969). These are descriptive consistency checks only. Player and team histories share box-score numerators, rotation weighting and overlapping time periods; repeated teams/windows and league-era trends also induce association. They are not independent prospective validation, evidence for player-fit effects, or causal explanations of a team weakness.

### Date-selected examples and discrepancies

The notebook includes five figures: the 92-side performance heatmap, weighted lineup-attribute distributions, seven personnel/performance scatterplots, league-relative profiles for three example trades, and rotation profiles with coverage. Detailed examples use earliest/median/latest eligible dates, without inspecting favorable outcomes:

- **2017-02-13 Denver/Portland, Plumlee-Nurkic:** Denver ranks at 95th percentiles in ORtg/assists and 98.3rd in offensive rebounding, but only 1.7th in defensive rating. Portland's lowest ranks include assists (28.3rd), ORtg (35th) and 3P accuracy (38.3rd). These do not show that either exchanged player caused the strengths or weaknesses.
- **2021-03-25 Sacramento/Detroit, Wright-Joseph:** Sacramento's defensive-rating rank is 1.7th and defensive-rebounding rank 15th despite 75th-ranked assist/turnover categories. Detroit's lower-ranked categories include 3P accuracy (21.7th), net rating (25th) and turnovers (28.3rd).
- **2026-02-05 Atlanta/Lakers, Vincent-Kennard:** Atlanta's 3P accuracy ranks 91.7th while TS ranks only 31.7th. Its personnel TS reference is 58.42%, versus actual team TS 56.73%: a **-1.69 percentage-point descriptive gap**, not a forecast error or attribution to personnel. The Lakers' TS ranks 88.3rd, while offensive rebounding ranks 28.3rd and defensive rating 35th.

Each example shows both teams' raw/ranked performance, the largest actual lineups, rotation composition distributions and missing shares, and both incoming/outgoing profiles including all six measured annual impact components. Same-scale personnel/performance differences remain visible rather than being forced into agreement. For a concrete ordering disagreement, 2017 Denver has lower personnel DREB/36 than Portland (4.975 versus 5.039), yet higher observed team defensive-rebound share (78.31% versus 77.52%). Those measures have different opportunity denominators; personnel rate ordering does not determine team performance ordering. No raw-rate subtraction is made across incompatible units (e.g. individual AST/36 versus team AST/100 possessions).

### Retain for subsequent review

Retain source-labeled basic rates, exposure-compatible pooled shooting/TS, explicit coverage, and separate incoming/outgoing RAPM/BPM components. The primary population has all six impact components for both alternative players; a later additive pair comparison does not require filling unchanged teammates' ratings. Keep a small descriptive set of ranks/extrema, dispersion, concentration and joint configurations; their incremental predictive value remains untested. Do not apply speculative chemistry bonuses or require missing impact measures to gate unrelated descriptive attributes.

Remaining limits are low shot exposure, mixed current/prior source periods, role/opponent/schedule differences, noisy 20-game windows, incomplete impact coverage, unverified annual publication/model vintages and concurrent roster changes. A weak observed statistic is not necessarily a personnel deficit. The framework supports transparent descriptive needs profiles; it does not validate trade recommendations.

### Execution and integrity

Run the existing notebook sequentially. `preprocessing/trades.py::needs_profiles(prepared, trade, the earlier analysis)` returns league benchmarks/windows, team percentiles/needs, actual lineup profiles, full-denominator rotation/player summaries, coverage/configuration/evidence tables, exchange-player profiles and relationships in memory. `core.py`, shared datasets and the prior analysis definitions were not changed. No additional notebook, source data, CSV, model file or plot export remains.

The fresh-kernel run reproduced all 40 canonical references and the earlier analysis's **76 PASS / 0 FAIL / 3 NOT VERIFIED** checks, as well as the earlier analysis coverage results. the earlier analysis checks passed for strict same-season predate 20-game benchmarks, agreement with existing pretrade team statistics, preserved 15,375 lineups, native IDs/unique keys, six-component exchange-player quality completeness, rate/exposure consistency, undefined zero-attempt accuracy, linear aggregation identities, concentration bounds, coverage denominators and configuration sums. All **141 shared/unrelated file checksums remain unchanged**. Five embedded figures were produced; visual review confirmed the heatmap and example profiles render correctly.

**the earlier analysis is complete. Do not proceed to the earlier analysis without review.**

## Completed fixed-rotation historical replacement scenarios

**Status:** all **46 historical events / 92 sides** are retained. The scenario replaces each outgoing player in their actual pretrade lineups, freezes the lineup's original minutes/possessions and other four players, and preserves unaffected lineups. There are **15,375 original and simulated lineup records**, including **4,416 affected records**; the remaining **10,959** lineups are unchanged. These are team-trade-lineup records, not independent unique lineups. This is a personnel substitution scenario, not a forecast of actual posttrade roles, availability, rotation or team net rating.

### Informative exposure and profile audit

| Population | Events | Team sides |
|---|---:|---:|
| All retained historical exchanges | 46 | 92 |
| At least one informative side / positive-exposure sides | 44 | 79 |
| Both sides have positive outgoing exposure | 35 | 70 |
| Zero-exposure sides, retained and flagged | 11 | 13 |

Nine events have exactly one informative side; two have neither. Zero outgoing court time produces no changed lineup under this assumption, while unweighted player-quality differences remain measurable. It is an **uninformative rotation scenario**, not evidence of no acquisition value. No incoming minutes are invented.

Incoming profile flags: **10** preceding-season fallbacks, **13** profiles with under 200 source minutes, **35** with 1-49 three-point attempts and **5** with known zero attempts. Flags overlap and cause no extra exclusions. The 200-minute marker reuses the earlier exposure sensitivity as a descriptive caution, not an optimized eligibility threshold. The actual profile rule remains the earlier analysis C/100: current predate >=100 minutes, otherwise prior season >=50 minutes. Source periods, attempts and exposure remain explicit. Additional nonplayer consideration is retained as a flag and is not valued.

### Quality units and additive identities

Retain incoming-minus-outgoing **RAPM, offensive RAPM, defensive RAPM, BPM, OBPM and DBPM** separately. For outgoing court-time share `s` and player difference `d`:

- Rotation-weighted **sum-of-player-quality index** change: `s*d`.
- Rotation-weighted **mean-of-five quality index** change: `s*d/5`.
- Possession-share analogues use the original affected-lineup possession share.

Unchanged teammates' missing ratings cancel in the difference; their absolute ratings remain missing. These are index units, **not calibrated predictions of team net-rating change**. Lineup-derived mean changes agree with direct replacement calculations, and multiplying by five agrees with the separately stored summed index for all six metrics and both weighting methods.

Across all 92 sides, raw RAPM differences range **-5.225 to +5.225**; summed-index changes range **-1.368 to +2.199**. BPM differences range **-8.3 to +8.3**; summed-index changes range **-3.405 to +2.018**. Unweighted means/medians are zero by reciprocal construction, not empirical evidence of zero trade value. Weighted distributions differ because outgoing exposures differ. Complete distributions and separately labeled 79-side / 70-side summaries are in memory and the notebook.

### Paired levels, identifiable changes and nonlinear composition

The earlier analysis and the earlier analysis now share `lineup_attributes`; definitions, ordering, zero-attempt handling and rate denominators were extracted unchanged. Before/after values cover all retained means, pooled shooting/TS, order statistics, HHI, dispersion, extrema, covariance and evidence configurations. No chemistry bonus or favorable direction is assigned to concentration or dispersion.

| Attribute type | Mean paired absolute-level coverage | Mean identifiable change coverage |
|---|---:|---:|
| Linear descriptive player means | 97.45% | 100% |
| Full-lineup impact means | 50.35% | 100% |
| Additive zero-/limited-attempt evidence counts | 97.45% | 100% |
| Pooled shooting/TS and nonlinear composition | 97.45% | 99.54% |

The nonlinear minimum is **94.44% change coverage**, so unknown affected exposure reaches **5.56%** on the weakest side; mean unknown exposure is 0.46%. Among the 79 positive-exposure sides, mean nonlinear change coverage is **99.46%**; it is **99.44%** across the 70 bilateral-informative sides. These are data-availability measures, not statistical confidence.

For every feature, absolute before/after summaries use **the same paired finite lineups**. Store observed full-denominator contributions, conditional paired means, signed level differences, suitable positive-baseline relative changes, before/after availability, paired 10th/50th/90th percentiles and affected coverage. Never subtract separately renormalized populations. Ratios for negative/zero quality baselines or covariance are not reported as meaningful relative changes.

Change coverage has a different meaning: unaffected lineups contribute exactly zero even when their levels are unavailable. Affected additive means and per-player evidence counts can have fully known differences with unknown unchanged teammate levels. Affected nonlinear features remain unknown when needed inputs are missing. `identified_change_contribution` uses the **complete rotation denominator** and is only a partial component when `unknown_change_share` is positive; `covered_change_mean` is explicitly conditional. Do not read partial contributions as complete effect estimates. Possession-weighted versions preserve the full raw denominator, including its previously documented zero-duration-only residual.

Evidence-count changes describe sample information, not player ability. No missing shooting percentage is filled with zero. Known zero attempts contribute zero attempt/make rates to pooled efficiency; positive but limited attempts remain flagged. Frozen historical exposure and historical skill rates do not establish destination-team usage or shooting reliability.

### Pretrade needs and three comparison representations

Supported mappings keep existing the earlier analysis percentiles beside individual statistics and simulated personnel deltas: shooting volume/attempt rate, pooled 3P accuracy, TS, assists, turnovers and offensive/defensive rebounding. Flags report a conventionally favorable direction and whether the original category was below the provisional 50th percentile. Partial directions and zero-exposure cases have explicit status labels. No personnel change is subtracted from an incompatible team metric or converted into a projected percentile. More attempts/assists are not universally beneficial; steals/blocks are descriptive indicators rather than comprehensive defense.

`replacement_scenario_results['representations']` retains separate pretrade information:

- **A:** the six unweighted player-quality differences.
- **B:** individual skill differences and original team needs.
- **C:** exposure-weighted personnel/composition changes, paired distributions and coverage.

Quality indices and skill mappings remain separate; there is no combined trade-benefit score. Linear reweighting and additive evidence counts add no proof of chemistry. Nonlinear changes describe different configurations but have no established predictive benefit.

### Bilateral examples and trade-offs

Examples remain the earliest, median-date and latest eligible events; the median already supplies the requested opposing RAPM/TS directions. **19 events** have opposing raw RAPM and TS directions under the pretrade profiles. This is metric disagreement, not a success/failure classification.

- **2017-02-13, Denver/Portland (Plumlee-Nurkic):** outgoing court-time shares are 22.44% and 59.97%. Denver's raw RAPM difference is +0.2657, giving a summed-index change of +0.0596; Portland's is -0.2657, weighted to -0.1594. Denver's offensive RAPM direction improves while defensive RAPM declines, despite its weak pretrade defensive-rating percentile. Its assist personnel mean rises by 0.1080 AST/36 and turnover rate falls by 0.0683 TOV/36, while rebound rates decline. Portland shows the reverse skill trade-offs at a different exposure. No rating or skill change is a trade verdict.
- **2021-03-25, Sacramento/Detroit (Wright-Joseph):** Sacramento receives +2.84 percentage points of individual TS but **-1.5144 RAPM**, producing a summed RAPM-index change of **-0.7836**. BPM instead changes by **+3.9**, giving a +2.0181 summed BPM-index change. Detroit has the reciprocal raw differences and different exposure weights. Sacramento's DREB personnel mean rises **0.1577 DREB/36** against its 15th-percentile observed team category, while shooting volume falls against its 25th-percentile attempt-rate category. Its identified pooled shooting/TS gains are partial, with about **0.48%** unknown affected rotation minutes. This illustrates skill trade-offs and disagreement between quality measures, not evidence for choosing one metric after seeing outcomes.
- **2026-02-05, Atlanta/Lakers (Vincent-Kennard):** Atlanta's summed RAPM-index change is -0.1134 and the Lakers' is +0.0772. Atlanta adds attempt volume while its pooled personnel TS reference declines about **1.08 percentage points**, against a pretrade TS category below the median. The Lakers' pooled 3P reference rises about **0.79 percentage points**, while its turnover personnel rate increases against a below-median ball-security category. Offensive/defensive impact components have opposing directions. These are frozen-personnel comparisons, not future team percentage changes.

The notebook shows both teams' complete pretrade needs, source-labeled alternative-player profiles, all quality components, the highest-minute affected lineups with before/after values, paired rotation summaries, relative/distribution changes and needs-direction flags. Three additional figures show quality-change distributions, personnel/composition-change distributions and the difference between level coverage and change coverage. No actual posttrade performance was consulted to select examples or judge a trade.

### Execution, integrity and readiness

`historical_replacements(trade, personnel_needs_results)` returns one organized `replacement_scenario_results` dictionary containing side/event eligibility flags; original/simulated full and affected lineups; raw and weighted quality differences; skill differences; rotation changes; needs mappings; coverage/population summaries; conflict markers; and representations A/B/C. Keys preserve event IDs, team IDs and stable within-side lineup indices. `contains_outgoing` in the simulated frame denotes **originally affected**.

A full fresh-kernel run reproduced all 40 canonical references, the earlier analysis **76 PASS / 0 FAIL / 3 NOT VERIFIED** record, and the earlier analysis/C results. The shared-calculator extraction additionally reproduces the previous the earlier analysis coverage and correlation tables to 1e-10. A targeted fresh-kernel repeat validated the final additive evidence-count refinement and factor-of-five identities using the same loaders and thresholds; `profiles_only=True` skips redundant the earlier analysis coverage tabulation without changing profile construction. Default the earlier analysis behavior is unchanged. Reuse live notebook objects when available; restarting and running all cells remains the full reproducibility path.

Executed checks cover reciprocal identities, exactly one valid five-player substitution, exact unaffected attributes, unchanged minute/possession weights, strict source chronology, preserved lineups, reversal to original attributes, paired support, direct additive cancellation (including evidence counts), six quality-unit identities and unchanged source checksums. Numerical equivalence uses 1e-10 tolerance; identities and fixed exposures use exact comparisons. No new datasets, notebooks, source caches or persistent plot exports were created.

**The pretrade inputs are ready for subsequent historical outcome validation, not validated as useful trade predictions.** Only 35 events support an informative bilateral fixed-rotation assessment. Roles/minutes/availability can change, samples and shot denominators are noisy, source periods differ, annual metric publication vintages remain unverified, additional assets are unvalued and concurrent roster changes remain confounders. A later outcome association would not automatically establish causality.

**the earlier analysis stops here. No the earlier analysis, model fitting, rotation prediction, composite score, optimization, outcome analysis or trade generator has begun.**

## Frozen historical validation definitions
Frozen before the earlier analysis outcome joins (2026-11-26). All analyses are historical associations, not causal or independently prospective validation; no coefficients, feature weights or thresholds are fitted.

- Populations: full 46/92, positive-exposure 44/79, bilateral-positive 35/70. Method comparisons use identical finite matched rows; report missingness, events and sides.
- Primary outcome: post20 minus pre20 NetRtg. Secondary: ORtg; pre minus post DRtg; 3PA/FGA, 3PM/3PA, TS, AST/100, pre minus post TOV/100, OREB and DREB shares. Reuse existing windows/aggregates; add TS from aggregate points/FGA/FTA in the SAME established windows.
- H1: raw RAPM/BPM vs NetRtg; O_RAPM/OBPM vs ORtg; D_RAPM/DBPM vs defensive improvement. Compare unweighted and court-time-weighted sum indices without interpreting their values as NetRtg forecasts.
- H2 seven mappings: player 3PA36?team 3PA/FGA; 3P%?3P%; TS?TS; AST36?AST/100; negative TOV36?negative TOV/100; OREB36?OREB share; DREB36?DREB share. Weakness is original percentile <50. Equal-category alignment averages signed skill changes over defined weak categories; abstain with denominator zero. Zero skill changes are not addressed. Related shooting/scoring categories overlap.
- H3 rotation mappings: mean_fg3a36, pooled 3P%, pooled TS, mean_ast36, negative mean_tov36, mean_oreb36, mean_dreb36. Main nonlinear eligibility is >=90% identifiable change coverage, chosen from the established coverage convention, with fully identified sensitivity. Contributions with unknown affected exposure remain explicitly partial. Compare needs alignment on BOTH its own available categories and the identical joint category set. Positive weighting cannot change linear signs on positive-exposure sides.
- Nonlinear set: pooled 3P%, pooled TS, THREE_PAR_rank1/rank2, shooting_volume_sd, scoring_hhi, assist_hhi. Compare on matched rows with corresponding individual/aggregate attributes. Concentration/dispersion have no favorable-direction interpretation. Correlation differences are unconditional diagnostics, not conditional incremental effects.
- Tolerance 1e-10: outcomes/assessments within tolerance are ties/zero. Primary directional accuracy uses nonzero assessments and non-tied outcomes, with its denominator; recommendation coverage is positive assessments/all eligible rows, decision coverage is nonzero assessments/all eligible rows. Report abstentions, ties and three-way accuracy separately. Always-improve/decline/zero baselines use the same observations. Zero's numerical MAE/RMSE is meaningful; quality/skill indices are not calibrated NetRtg forecasts.
- Uncertainty: 2,000 paired event-cluster bootstrap replicates, seed 20261126, percentile 95% intervals. Both sides stay together; paired comparisons use the same draws. Season-block bootstrap sensitivity; leave-one-event-out ranges; per-season results; 2025-26 separated as previously exposed. Repeated teams, shared players and overlapping windows remain unaccounted dependencies.
- Fixed robustness: positive/bilateral populations; omit exposed season 2026; outgoing court share >=0.10; no incoming fallback/under200-minute flag; fully identified nonlinear changes; existing nearby-trade/movement flags described without deleting almost all observations. No best-performing subset or feature will be selected.
- Overall conditions: needs alignment >0 and raw quality >=0, RAPM and BPM separately; four combinations. Bilateral conditions require both sides observable and satisfying the fixed condition. Raw reciprocal strictly positive quality cannot favor both; report zero/tiny counts without relaxing criteria.
- Cases: retain the earlier analysis's exact earliest, median-date, latest examples. Practical 60% accuracy / 0.20 Spearman references are exploratory and interpreted against intervals, baselines and consistency, never optimization targets.

## Historical validation completed: component decisions

**Overall conclusion:** this sample does **not validate a trade recommender**, and it does not justify further lineup-composition modeling. Preserve the verified data and descriptive profiles; do not promote historical directional associations into causal effects or production recommendations. The prespecified BPM-plus-needs subgroup is an exploratory lead, not a validated exception to that conclusion. No additional experiment follows this evaluation.

| Component | Decision | Evidence |
|---|---|---|
| RAPM and BPM | **Retain descriptively only** | Weak overall ranking; uncertainty includes no relationship and no gain over simple direction benchmarks. |
| Team/personnel needs profiles | **Retain descriptively only** | Interpretable descriptions, with some corresponding-attribute associations. |
| Equal-category needs recommendation diagnostic | **Insufficient evidence** | Overall NetRtg associations and matched incremental comparisons are weak. |
| Nonnegative BPM plus positive needs alignment | **Insufficient evidence** | Promising prespecified subgroup; limited sample, mixed contrast/season-block evidence and no independent validation. |
| Rotation exposure weighting | **Retain descriptively only** | Useful scenario/exposure metadata; no demonstrated ranking improvement. Linear signs cannot change with positive exposure. |
| Further nonlinear lineup-fit development | **Discontinue** | No consistent incremental overall-performance evidence beyond simpler comparisons. Preserve calculations as research/descriptive infrastructure. |

### Protocol, populations and uncertainty

The definitions above were frozen before the earlier analysis outcome associations were inspected. No metrics, directions, populations, category weights or thresholds were optimized. The primary outcome is the strict 20-game post-minus-pre possession-weighted NetRtg; secondary outcomes retain the predefined orientation. TS is added using aggregate points, FGA and FTA over the **same existing game IDs**. The original 46/92, informative 44/79 and bilateral-informative 35/70 populations remain separately labeled.

Uncertainty uses **2,000 event-cluster paired bootstrap replicates**, seed **20261126**, with percentile 95% intervals. Eligible sides of the same event receive the same resampling weight. Paired method comparisons use identical finite observations and shared draws. Season-block intervals, per-season points, leave-one-event-out ranges, exposed-2025-26 separation, exposure/profile flags and full nonlinear-change coverage sensitivities are included. Intervals are exploratory and unadjusted for numerous comparisons. Repeated teams, overlapping windows, shared players and only ten seasons limit what either bootstrap captures.

Weighted bootstrap Spearman ranks were checked against explicitly repeated observations using SciPy, including ties/zero weights. Zero outcomes or assessments use 1e-10 tolerance; undefined scores stay missing. Conditional directional agreement excludes zero assessments and outcome ties; its denominator and same-decision always-improve baseline are explicit. Three-way accuracy, abstentions, positive recommendation coverage and all eligible sample sizes are separate. These are historical associations, **not independent prospective or fitted-model test results**.

### Actual outcomes and simple benchmarks

Across 92 sides, **49 improved, 43 declined and none tied**. Mean observed NetRtg change is **+0.203** (event 95% CI **-0.888 to +1.214**), median **+0.254**, range **-14.112 to +11.692**. Across 46 events, **16 had both teams improve, 17 exactly one, and 13 neither**. Changes are observed performance, not causal trade effects.

Always predicting improvement agrees with **53.3%** of full-population outcomes; always decline agrees with **46.7%**. The zero-change numerical benchmark has **MAE 3.881 / RMSE 4.916 NetRtg points**. Zero abstains from directional recommendations; its three-way exact-sign agreement is 0% because there are no tied outcomes. Uncalibrated player indices are not evaluated as numeric NetRtg forecasts.

Pretrade NetRtg versus subsequent change has Pearson **-0.089** (95% CI -0.268 to +0.102) and Spearman **-0.047** (-0.233 to +0.138). Strong NetRtg regression to the mean is **not established in this sample**. Attribute-level weak/strong groups often move toward the middle, however, including unaddressed weaknesses. Change-score coupling and natural variation remain important alternatives to a trade explanation. The rank-based regression-to-mean direction diagnostic reaches only 51.1% agreement and 0.037 Spearman.

### H1 and overall recommendation usefulness

| Assessment | Eligible / directional N | Directional agreement, event 95% CI | Always improve on SAME decisions | Spearman, event 95% CI | Positive recommendations |
|---|---:|---:|---:|---:|---:|
| RAPM difference | 92 / 92 | 48.9% [40.2, 57.6] | 53.3% | 0.091 [-0.111, 0.283] | 46/92 |
| BPM difference | 92 / 90 | 56.7% [47.8, 64.8] | 53.3% | 0.099 [-0.095, 0.279] | 45/92 |
| Individual needs alignment | 92 / 74 | 55.4% [45.4, 64.6] | 56.8% | 0.112 [-0.077, 0.298] | 35/92 |
| Rotation needs alignment | 92 / 63 | 55.6% [46.3, 65.1] | 60.3% | 0.130 [-0.062, 0.315] | 34/92 |


The table uses the same 92 eligible sides, while conditional decision counts differ because methods abstain. These conditional accuracies must not be compared as if their decision samples were identical; the notebook additionally provides strict paired comparisons on joint nonzero decisions and matched ranking observations. RAPM makes no zero assessments; BPM has two, individual needs alignment 18 and rotation needs alignment 29. Positive recommendation coverage is 50.0%, 48.9%, 38.0% and 37.0%, respectively.

Raw RAPM has Pearson 0.136 (-0.105 to +0.361); BPM 0.084 (-0.076 to +0.249). Mean realized NetRtg change after favorable/unfavorable raw RAPM differences is **+0.165 / +0.242** (contrast -0.078, CI -1.949 to +1.807). For BPM it is **+0.697 / -0.403** (contrast +1.100, CI -0.745 to +2.989). Neither supports a reliable recommendation rule. Offensive RAPM/OBPM do not show consistent positive offensive associations; defensive components have modest but uncertain defensive associations. All six components and both weighting methods remain reported, rather than selecting a favorable metric.

Season-block Spearman intervals for the four headline assessments also include zero. On matched quality/needs observations, individual needs minus RAPM Spearman is **+0.021** (CI -0.242 to +0.320); needs minus BPM **+0.013** (-0.199 to +0.244). Thus a numerically higher needs correlation does not establish incremental usefulness. Main point estimates do not reach both exploratory 60%-agreement / 0.20-rank references; wide intervals do not prove that useful effects are impossible.

### H2: addressing weaknesses versus natural improvement

All seven mappings, the original <50th-percentile definition, and the fixed mean signed direction diagnostic were retained. Each side has 1-7 defined weak categories (median 4); there are no zero-denominator abstentions here. Undefined individual 3P comparisons affect **8 sides**; other individual skill differences are complete. Undefined accuracy is excluded rather than replaced with zero. Eighteen needs scores are zero despite having eligible categories. Shooting/scoring categories overlap in the equal-category diagnostic.

A/B are addressed versus unaddressed/worsened weaknesses; C/D are improved versus not-improved existing strengths. All four groups, mean/median actual attribute and NetRtg changes, successes/ties, baseline levels and uncertainty are shown in the notebook. The A-minus-B contrasts are:

| Below-median category | Addressed / unaddressed N | Attribute improvement contrast, 95% CI | NetRtg change contrast, 95% CI |
|---|---:|---:|---:|
| 3PA/FGA (pp) | 25 / 24 | +0.79 [-0.95, +2.51] | +0.34 [-1.59, +2.20] |
| 3P accuracy (pp) | 29 / 26 | +0.99 [+0.01, +2.02] | +0.19 [-2.20, +2.84] |
| TS (pp) | 26 / 35 | -0.35 [-1.18, +0.41] | +0.94 [-1.46, +3.38] |
| Assists /100 | 21 / 26 | +0.52 [-0.43, +1.57] | +1.43 [-1.27, +4.34] |
| Fewer turnovers /100 | 26 / 29 | +0.71 [+0.06, +1.40] | +0.74 [-2.31, +3.58] |
| OREB share (pp) | 24 / 25 | +0.19 [-1.59, +1.95] | +1.25 [-1.65, +4.12] |
| DREB share (pp) | 17 / 26 | +0.07 [-1.14, +1.29] | +0.56 [-2.10, +3.21] |


`pp` means percentage points; assist/turnover changes use per-100-possession units. The shooting-accuracy and ball-security contrasts are suggestive **corresponding-attribute** findings among many exploratory comparisons. No category's NetRtg contrast excludes zero. Both addressed and unaddressed weaknesses often improve, while strong categories often decline; a positive A-group mean alone cannot validate need-addressing.

The individual needs diagnostic has mean NetRtg changes **+0.979** after positive alignment and **-0.208** after negative alignment; contrast **+1.187** (CI -0.680 to +3.063). Its direction accuracy is below the always-improve benchmark on the same decided cases. Positive within-season rank correlations in nine small seasons are suggestive, but pooled uncertainty, weak benchmark performance and the negative 2024-25 result prevent validation.

### H3: exposure and genuinely nonlinear information

On the **79 informative sides**, raw versus exposure-weighted RAPM Spearman is **0.053 versus -0.011**, and BPM **0.092 versus 0.006**. Their directional accuracies are identical on matched decisions, as positive exposure cannot change a linear difference's sign. Pearson associations actually weaken: rotation-minus-individual RAPM **-0.163** (CI -0.285 to -0.001), BPM **-0.176** (-0.267 to -0.081). Weighting is not established as a ranking improvement.

Individual-versus-rotation skill comparisons are paired on identical rows. Among informative sides, pooled shooting accuracy improves Spearman for the corresponding outcome from **0.054 to 0.147**, difference **+0.093** (CI -0.047 to +0.230). Other attribute rank differences are generally small/uncertain. For needs alignment using the **same eligible categories**, full-population rotation-minus-individual Spearman is only **+0.006** (CI -0.063 to +0.086), with **zero paired directional-accuracy difference**. Own-category rotation scores should not be mistaken for this controlled comparison.

The fixed nonlinear set is pooled 3P/TS, the lower two 3PA/FGA order statistics, shooting dispersion, scoring HHI and assist HHI. Lower-tail rank changes have informative-population correlations near **0.04 / 0.06** with actual team shooting-volume changes and no demonstrated gain over aggregate volume. Shooting dispersion reaches **0.224** for shooting-volume change, but its paired rank gain over aggregate volume is **+0.174** (CI -0.124 to +0.471) and its NetRtg rank correlation is only **0.116**. This does not establish a winning-direction interpretation for dispersion.

Pooled TS, scoring concentration and assist concentration likewise show no consistent incremental NetRtg information. Incremental comparisons are **unconditional** correlation/ranking comparisons, not evidence of a conditional contribution after adjusting for other predictors. No unsupported combination or fitted residual model was manufactured. Higher/lower concentration, dispersion or covariance is not labeled beneficial.

There is no retained simple mean-of-individual-3P% feature: the pooled-efficiency comparison therefore reports the valid individual-percentage comparator (71 informative sides / 40 events) and marks the unavailable aggregate comparator as **not comparable**, not as a new zero-valued measure. The individual comparison is present in both H3 tables. Fully identified nonlinear sensitivities use 56 sides / 38 events, with wide intervals and no reliable rescue of the overall conclusion. Main nonlinear contributions with unknown affected exposure remain partial, not filled effects.

### Quality-plus-needs combinations and bilateral assessment

The exact provisional conditions are quality difference >=0 and needs alignment >0; RAPM/BPM remain separate. In the full population:

| Quality metric | Condition group | Sides | Observed improvement rate | Mean NetRtg change |
|---|---|---:|---:|---:|
| RAPM | Both conditions | 21 | 61.9% | +0.989 |
| RAPM | Quality only | 25 | 44.0% | -0.528 |
| RAPM | Needs only | 14 | 64.3% | +0.965 |
| RAPM | Neither | 32 | 50.0% | -0.074 |
| BPM | Both conditions | 24 | 70.8% | +1.979 |
| BPM | Quality only | 23 | 47.8% | -0.463 |
| BPM | Needs only | 11 | 45.5% | -1.203 |
| BPM | Neither | 34 | 47.1% | -0.144 |

The BPM-plus-needs group is the principal **prespecified exploratory lead**: 24 sides / 23 events, mean +1.979 (CI +0.356 to +3.659). Its contrast versus quality-only is +2.443 (event CI -0.332 to +5.355); versus needs-only +3.183 (+0.057 to +6.630). Season-block intervals do not consistently agree with those event-level conclusions. Baseline team levels differ, comparisons are numerous, and this is not an independent holdout. The RAPM version does not outperform needs-only descriptively. Do not select BPM retrospectively as a validated rule or optimize the conditions.

For bilateral selection, strictly positive reciprocal raw quality cannot favor both teams. No event satisfies both-team nonnegative RAPM plus positive needs; **one** satisfies the BPM version, and neither team pair jointly improves in that one case. Needs alignment alone favors both sides in **two** events, with **zero** observed both-improve outcomes. These tiny/zero recommendation counts cannot validate bilateral usefulness, and thresholds were not relaxed.

### Robustness, dependence and selection limitations

- Omitting the previously exposed 2025-26 season leaves 84 sides: raw RAPM agreement/rank **50.0% / 0.100**, BPM **56.1% / 0.116**, individual needs **54.4% / 0.120**, rotation needs **54.4% / 0.143**. The eight exposed-season sides are separately reported, not treated as a fresh holdout.
- At outgoing court share >=10%, raw RAPM/BPM agreement is **39.0% / 49.1%**, and needs/rotation needs **51.0% / 51.0%**. This sensitivity does not improve the case for recommendations.
- The prespecified incoming-profile subset (no fallback, >=200 source minutes) gives rotation needs **60.0% agreement / 0.207 rank**, but the always-improve baseline on those same decisions is **62.0%**. It is not promoted to a new primary population or tuned threshold.
- Leave-one-event-out Spearman ranges remain weak: RAPM **0.032-0.133**, BPM **0.060-0.125**, individual needs **0.079-0.172**, rotation needs **0.103-0.191**. No event is deleted from primary results.
- Nearby additional trades affect **75 sides / 45 events**; recorded movements **85 sides / all 46 events**. Four same-day appearances, 10 incoming fallbacks, 13 low-exposure incoming profiles and 40 events with extra nonplayer consideration remain flagged. The no-nearby-trade sensitivity has only 17 sides; no-other-movement only seven. Their broad/unstable results do not turn them into clean causal controls or replace the primary sample.
- Event bootstrap preserves each event's eligible sides; missingness or positive-exposure restrictions can legitimately leave one eligible side. Repeated teams/windows/players introduce further dependence. Complete-window/known-profile selection, fixed rotations, noisy shots, injuries, opponents, coaching, unvalued assets and unverified annual rating publication vintages remain unresolved.

### The unchanged three case studies

| Historical event / team | Previous NetRtg | Subsequent NetRtg | Observed change | Pretrade assessment versus outcome |
|---|---:|---:|---:|---|
| 2017-02-13 Denver | -0.349 | +2.822 | +3.171 | RAPM/BPM/needs positive; direction agrees. |
| 2017-02-13 Portland | -0.500 | +3.917 | +4.417 | RAPM/BPM/needs negative; direction disagrees. |
| 2021-03-25 Sacramento | -4.327 | -5.190 | -0.863 | Negative RAPM agrees; positive BPM/needs disagree. |
| 2021-03-25 Detroit | -2.048 | -4.018 | -1.971 | Positive RAPM disagrees; negative BPM/needs agree. |
| 2026-02-05 Atlanta | -0.193 | +8.539 | +8.731 | All three negative; directions disagree. |
| 2026-02-05 Lakers | +1.050 | +4.802 | +3.752 | All three positive; directions agree. |

These remain the exact earlier examples; no successful recommendations were substituted. The notebook shows both teams' pretrade needs, player profiles, raw/weighted quality, personnel/nonlinear changes, needs denominators, complete secondary outcomes and agreement flags. Context matters: Denver has two nearby other trades/nine movement records; Portland none. Sacramento has three/16, Detroit one/five. Atlanta has four/16, Lakers zero/two. The latest event is previously exposed. None of these observed gains/declines is attributed causally to the exchange.

### Files, execution and final status

The earlier analysis is appended to the existing notebook; `historical_outcome_validation` extends `preprocessing/trades.py` and returns all outcome, H1/H2/H3, matched, bilateral, bootstrap, sensitivity and case-study inputs in the organized in-memory `outcome_validation_results` object. Five embedded figures cover quality/outcomes, alignment and pre-performance, A/B/C/D attribute changes, matched individual/rotation results and bilateral outcomes. No new notebook, source cache, CSV/model/plot export or predictive model was created.

Source definitions were frozen before the outcome joins. A helper-name collision was repaired without methodological changes. A pooled-percentage join was then repaired to preserve its available individual comparison while leaving the absent aggregate comparator explicitly unavailable. Fingerprints verify that the outcome, H1, H2, overall, rotation and bilateral tables were unchanged by that repair. Bootstrap ranks match an independent duplicated-sample implementation; event resampling preserves side pairs, old strict windows reproduce existing outcome aggregates, linear sign invariance holds on positive exposure, and all shared-file/snapshot integrity checks passed. Previous analysis outputs and canonical reference definitions are preserved; previous predictive experiments were not rerun.

**Stop after the earlier analysis. Retain the descriptive infrastructure, but do not continue nonlinear lineup modeling or present this framework as a validated recommender. No subsequent analysis, new model, fitted weights, optimization or trade generator has begun.**

## Expanded eligibility and validation feasibility

**Decision: independent validation remains infeasible with existing data.** Removing unnecessary gates recovers only two events/four sides, both previously examined, and produces zero additional favorable assessments. Do not proceed to the earlier analysis on this sample. This is an eligibility/pretrade audit; no new outcome associations were calculated or inspected.

The primary recommendation is the exact frozen the earlier analysis **BPM + individual needs** rule. Lineup analysis remains supplementary descriptive infrastructure; its previous negative predictive findings remain unchanged.

| Population | Events | Team sides | Favorable sides | Events with favorable sides |
| --- | ---: | ---: | ---: | ---: |
| Original the earlier analysis | 46 | 92 | 24 | 23 |
| Expanded eligible | 48 | 96 | 24 | 23 |
| Additional only | 2 | 4 | 0 | 0 |

Recommendation coverage is 24/96 (25.0%), versus 24/92 (26.1%) originally. The identities of all original 24 favorable sides reproduce exactly, not merely their count.

### Eligibility and exclusions

| Sequential requirement | Events | Sides | Events excluded at this step |
| --- | ---: | ---: | ---: |
| Registry verified reciprocal two-team one-player-each | 116 | 232 | 387 other/unverified packages out of 503 |
| In-season | 58 | 116 | 58 offseason/outside regular season |
| Complete strict same-season 20/20 date windows | 56 | 112 | 2 |
| Immediate preceding completed-season BPM and >=50 prior NBA minutes for both players | 48 | 96 | 8 |
| Sufficient current/fallback player skills | 48 | 96 | 0 |
| Valid date-specific league-relative needs benchmarks | 48 | 96 | 0 |
| Final structurally eligible population | **48** | **96** | **0 further** |

The two incomplete-window events are `2016-11-01:Trade 2016021` and `2017-11-07:Trade 2017017`. The eight prior-history exclusions and player-specific reasons are in the executed exclusion table above. Missing immediate-prior BPM and/or fewer than 50 prior minutes remain legitimate exclusions. The earlier the earlier analysis 54-event BPM population allowed an older last-available completed season and did not impose the same 50-minute gate; it is not the population of this frozen rule.

Windows use only game IDs/dates to establish completeness, with pre dates strictly before and post dates strictly after the transaction; no realized post-window performance determines eligibility. Both team sides are retained together. The two added packages have additional nonplayer consideration, explicitly flagged.

### Recovered events and frozen assessments

Both trades occurred **2016-02-18**. Player IDs, source periods, all seven pretrade team percentiles, skill differences and each condition flag are available in the executed tables above.

| Registry trade ID | Team | Incoming (BPM) | Outgoing (BPM) | BPM difference | Needs alignment | Defined weak categories | Favorable |
| --- | --- | --- | --- | ---: | ---: | ---: | --- |
| Trade 2015033 | CLE | Channing Frye (-1.5) | Jared Cunningham (-8.1) | +6.6 | Abstain | 0 | No |
| Trade 2015033 | ORL | Jared Cunningham (-8.1) | Channing Frye (-1.5) | -6.6 | -1.000 | 6 | No |
| Trade 2015038 | LAC | Jeff Green (-0.2) | Lance Stephenson (-4.5) | +4.3 | 0.000 | 2 | No |
| Trade 2015038 | MEM | Lance Stephenson (-4.5) | Jeff Green (-0.2) | -4.3 | -0.333 | 3 | No |

CLE has all seven categories above the league median, so there is no eligible weakness. Its alignment is undefined and the frozen rule correctly abstains; this is not missing skill data or a zero alignment. Across the expanded sample 95/96 sides have a defined alignment; 47 events/94 sides have defined alignment on both sides. Retaining the genuine no-need abstention preserves both sides of all 48 structurally eligible events.

Both recovered events fail the old lineup-source and consequently the validated-rotation gates: **two overlapping events, not four distinct recoveries**. Both already have RAPM and all old joint player fields. Removing RAPM or unnecessary joint-feature requirements recovers **zero further events**. Positive outgoing rotation exposure was already not required in the original 46-event population; removing it adds none.

### Historical coverage

Season labels below denote the regular season, rather than transaction calendar year.

| Season | Original events | Expanded events | Expanded sides | Favorable sides |
| --- | ---: | ---: | ---: | ---: |
| 2015-16 | 0 | 2 | 4 | 0 |
| 2016-17 | 6 | 6 | 12 | 1 |
| 2017-18 | 5 | 5 | 10 | 3 |
| 2018-19 | 5 | 5 | 10 | 2 |
| 2019-20 | 3 | 3 | 6 | 2 |
| 2020-21 | 7 | 7 | 14 | 5 |
| 2021-22 | 3 | 3 | 6 | 2 |
| 2022-23 | 3 | 3 | 6 | 1 |
| 2023-24 | 6 | 6 | 12 | 3 |
| 2024-25 | 4 | 4 | 8 | 2 |
| 2025-26 | 4 | 4 | 8 | 3 |

### Prior outcome exposure

| Classification | Events | Sides |
| --- | ---: | ---: |
| Original the earlier analysis development/exploratory observations | 46 | 92 |
| Additional observations with previously examined outcomes | 2 | 4 |
| Potentially unexamined observations | 0 | 0 |
| Overall outcome exposure unknown | 0 | 0 |

For **each** added event, earlier `trade_net_rating_impact` the earlier analysis already examined net-rating outcomes, and the earlier analysis already examined the BPM/outcome association. This is supported by the retained executed reports (56 complete-window in-season swaps; 54 with the legacy BPM definition) and replaying event membership on unchanged transaction/date sources, without rerunning outcome analyses. Neither event was in the earlier analysis. Individual membership in the older player-transition and roster-based team-model experiments is **not individually established**; that uncertainty does not undo confirmed exposure in the net-rating and BPM analyses. See [the earlier project README](../trade_net_rating_impact/README.md), its `observed_net_rating_changes.R` and `bpm_trade_comparison.R`, and [the retained research record](research_summary.md). Newly eligible is not independently validated.

### Supplementary lineup explanations

Validated pretrade stint/rotation infrastructure remains available for **46/48 events and 92/96 sides (95.8%)**. The two new 2015-16 events lack local lineup stints. Only **35/48 events (72.9%)** fall within the original eight paper-cohort seasons (2018-19 through 2025-26); season membership alone does not guarantee full 140/218-field coverage for every rotation player. Eleven original events in 2016-17/2017-18 retain validated rotations but precede the original complete paper/hustle cohort. Existing coverage masks remain applicable. No new lineup inputs determine recommendations.

### Further expansion routes ? coverage only

| Existing-data route | Potential count | Why it does not supply an independent primary test now |
| --- | --- | --- |
| Earlier logs, 2009-10 through 2014-15 | Six seasons; five (2010-11 through 2014-15) also have prior BPM caches | No verified in-season reciprocal registry swaps in these years. 405 within-season and 696 season-boundary player appearance changes before 2015-16 are candidate movements, not verified trades, contractual origins or transaction dates. |
| Other transaction cache | 1,812 raw Trade rows, same as the registry input | Movement JSON and CSV contain the same trade rows; no additional verified source discovered. |
| Offseason reciprocal swaps | 58 verified; 55 have previous-/next-season 20/20 date windows | Separate methodology and changed roster contexts; all 55 were already in earlier the earlier analysis analysis. Not scored or merged here. |
| Team-changing signings | 4,664 raw signing records; 1,727 deduplicated appearance-supported new-team candidates; 500 with destination same-season 20/20 date windows | Origins inferred from prior appearances, not verified contracts; no defined outgoing player. These are not 500 independent trades or confirmed unexamined outcomes. Separate generalization question. |

The current team/player game cache ends 2026-04-12; later movements extend through 2026-11-05, without a mature new post-freeze trade-outcome sample. The cached older appearance changes cannot restore missing transaction verification by themselves. Counts above are source/date coverage, not a newly implemented analysis population.

**Recommendation:** do not spend the earlier analysis evaluating two previously examined, non-favorable recovered events. Independent validation remains infeasible with existing data. If a later analysis is authorized, the narrow route is a prospectively frozen test on genuinely subsequent verified in-season swaps after their 20-game outcomes mature. That requires future observations; none were collected here. Older registry reconstruction could expand exploratory coverage, but independence would still require an exposure audit. Offseason trades and signings are different evaluation populations.

### Integrity and reproducibility

The audit preserves the exact seven mappings, below-median weakness cutoff, equal-category mean signed direction, original numerical tolerance, undefined-category handling and no-need abstention. Skills use strictly pretrade current-season games with >=100 minutes, else immediate preceding-season fallback with >=50 minutes. BPM uses only the immediate preceding completed season; source/model publication vintages remain unverified, so this is reconstructed historical availability, not proof of an archived real-time feed.

Executed assertions reproduce the original 46-event identities and exact 24 favorable `(group_id, team_id)` keys, all 92 original BPM differences/alignment scores, and the raw used skill values for all 184 incoming/outgoing profile slots. Date/source assertions prevent current-season annual leakage; both event sides remain paired. Original seven-category percentiles and benchmark sample sizes match on all **644** original rows. A retained rotation's **40** lineup attributes and the canonical **F3_2021** feature fingerprint also reproduce. These are targeted additional checks; the earlier full 40-reference/76-PASS verification record is preserved, not claimed to have been rerun in its entirety in the earlier analysis. Shared-source and unrelated-file checksums are unchanged.

Results remain in `eligibility_audit_results` (including `pairs`, `profiles`, `assessments`, `categories`, `recovery`, `exposure`, `optional_lineup`, `source_coverage` and `opportunities`). No new predictive model, outcome association, dataset export, source collection, threshold change or the earlier analysis was implemented.

## Historical trade sample expansion

**Result:** the unchanged BPM-plus-needs rule can now be assessed on **66 eligible events / 132 team sides**, versus the earlier analysis's 48/96. The 18 additional events yield **13 favorable sides across 13 events**. Only **14 events / 28 sides / 10 favorable sides** are *potentially unexamined*; three additional events have confirmed earlier outcome exposure and one has unknown exposure. No new post-trade performance values or associations were calculated or inspected.

### Transaction audit and reconciliation

The supplied [`nba_one_for_one_trades_2010_2026_curated (1).csv`](<../data collection/nba_one_for_one_trades_2010_2026_curated (1).csv>) has **133 rows**, dated **2010-01-25 through 2026-09-27**, nine columns, zero literal blanks, zero exact duplicate rows and zero duplicate native directional candidate keys. `trade_date`/`calendar_year` describe the proposed transaction; `team_a`/`team_b` are source-team abbreviations; `player_a_to_team_b`/`player_b_to_team_a` specify reciprocal directions; `non_player_assets_or_notes` describes proposed consideration; `classification` is a candidate label, not a verification decision; `source_url` is the discovery reference. All 133 names resolve uniquely to existing cached NBA IDs after six explicit aliases and accent/punctuation normalization. Historical NOH/NOP, NJN/BKN/BRK and CHA/CHO retain the correct native franchise IDs.

Zero blanks does not imply complete packages: **39 rows say "None stated"**, and 81 rows link only to a general Basketball Insiders history page. These were not accepted as event verification. Row-level source/season/asset-note counts and all date discrepancies are in the executed tables. The candidate season table follows the original registry's date convention: offseason records are attached to the preceding observed regular-season cycle, and are not treated as in-season observations. Eligible regular-season counts are reported separately below.

| Reconciliation item | Events / records |
| --- | ---: |
| Existing verified one-for-one registry | 116 |
| Candidate CSV records | 133 |
| Matches to existing verified events | 89 (79 exact dates; 10 date discrepancies) |
| Additional verified one-for-one events from CSV | 42 |
| Additional verified events from focused source checks | 3 |
| Candidate records excluded from one-for-one additions | 2 |
| Unresolved potentially new candidates admitted | 0 |
| **Consolidated one-for-one registry** | **161** |

This is **45 additions to the 116-event verified subset**, not 45 transactions wholly absent from the original raw data. **40** were absent from the old raw registry; **five** repair or resolve packages already present there: Jackson/Butler, Dieng/Plumlee, Alvarado/Terry, Yabusele/Terry and Boucher/Tonje. Original raw records and the supplied CSV remain unchanged. The sole new shared file is [`nba_additional_verified_one_for_one_trades.csv`](<../data collection/datasets/nba_additional_verified_one_for_one_trades.csv>): 45 event rows with native IDs, directions, canonical date/route keys, asset descriptions, source links, review date and existing raw-group cross-references. It contains transactions only, not player statistics or outcomes; no consolidated copy of existing source datasets was created.

The focused check reviewed the NBA's 2010-2015 deadline history and relevant team announcements/media-guide histories, plus the latest official tracker. It recovered **Carroll/Warrick (2012-11-13)**, **Koufos/Arthur plus Lauvergne rights (official completed announcement 2013-06-28; draft agreement June 27)**, and **Boucher/Tonje (2026-02-05)**. None becomes a new primary eligible observation: insufficient pre games, offseason, and no preceding NBA history respectively. Other apparent two-team components of larger packages were not extracted. This was a focused check, not a claim of exhaustive historical trade coverage; appearance changes were not used as transaction proof.

Two CSV exclusions illustrate why candidate lists cannot establish eligibility:

- **C.J. Miles / Cory Joseph (2017-07-14):** the [official Pacers release](https://www.nba.com/pacers/news/pacers-complete-trade-cory-joseph) exchanges Joseph for Emir Preldzic draft rights. Toronto [separately signed Miles July 18](https://www.nba.com/raptors/press-releases/raptors-sign-cj-miles). The proposed NBA-player swap did not occur as recorded.
- **Isaiah Thomas / Marcus Thornton (2015-02-19):** the [Suns' official 2018-19 media guide](https://sunsdigital.com/mediaguide/2018-19PhoenixSunsMediaGuide.pdf) explicitly identifies a three-team trade involving Detroit, corroborated by [Basketball-Reference's complete package](https://www.basketball-reference.com/teams/BOS/2015_transactions.html). The full transaction also includes Prince, Jerebko and Datome. Simplified contemporary two-team reporting does not authorize extracting a one-for-one component. Excluded before favorable-assessment counts were inspected.

Draft picks, cash, trade exceptions and **unsigned draft rights** remain nonplayer consideration under the original registry convention. Thus Webster/Gomes plus Babbitt rights, Afflalo/Fournier plus Marble rights, and Koufos/Arthur plus Lauvergne rights have exactly one contracted NBA player in each direction. Tonje was a contracted two-way player, not unsigned rights, but fails the frozen preceding-season history requirement. Asset text distinguishes what sources actually reported from "none reported"; it does not invent proof that undisclosed cash was absent.

Official releases establish separate completed transactions for the same-day Terry movements. [Chicago's release](https://www.nba.com/bulls/news/chicago-bulls-acquire-guerschon-yabusele) verifies CHI/NYK; [New York's subsequent release](https://www.nba.com/knicks/news/new-york-knicks-acquire-jose-alvarado) explicitly confirms that earlier acquisition before NYK/NOP and also identifies Latavious Williams rights omitted from the candidate. The [Hornets' Dieng announcement](https://www.nba.com/hornets/news/hornets-acquire-ousmane-dieng-and-2nd-round-pick-from-thunder) separately verifies OKC/CHA. This evidence resolves particular old ambiguity flags without disabling the ambiguity safeguards globally. The [Wizards' Butler release](https://www.nba.com/wizards/news/washington-acquires-first-round-pick-from-philadelphia) supplies the omitted incoming player leg.

Ten matched candidate dates differ from the old registry. They are linked to existing canonical reciprocal NBA-ID routes, not added again or silently overwritten. Official completion announcements support the legacy dates for Budinger/Rudez, Williams/Brewer, Jones/Spellman, Tillman/Stevens, Avdija/Brogdon, Sexton/Nurkic and Vucevic/Simons; the November 2020 draft trades also have local-date/UTC reporting differences. **Rubio/Prince remains a flagged legacy offseason date discrepancy:** registry August 2, candidate July 29, official team releases August 3, 2021. The old source is preserved; it is outside the primary in-season analysis and must be resolved before any offseason evaluation. For the added Deng/Bynum event, the dated Cavaliers completed announcement (January 6, 23:57 EST) and BRef January 6 agree; the Bulls' January 7 ledger is recorded as an alternate reporting date. This event is excluded for missing immediate-prior Bynum history regardless.

### Frozen eligibility

| Requirement | the earlier analysis events | Additional events | Combined events |
| --- | ---: | ---: | ---: |
| Verified one-for-one | 116 | 45 | 161 |
| In-season | 58 | 25 | 83 |
| Complete strict same-season 20/20 date windows | 56 | 23 | 79 |
| Immediate prior-season BRef BPM and >=50 prior NBA minutes for both players | 48 | 18 | 66 |
| Sufficient frozen individual skills | 48 | 18 | 66 |
| Valid date-specific league-relative needs benchmarks | **48** | **18** | **66** |
| Eligible team-side observations | **96** | **36** | **132** |
| Favorable team-side assessments | **24** | **13** | **37** |
| Distinct events with favorable assessments | **23** | **13** | **36** |

Of the 45 additions, **20 are offseason/outside the regular season**, including the December 2011 deals before the lockout season began. They are reported separately without an offseason outcome methodology. The 161-event registry therefore contains 83 in-season and 78 offseason/outside-season events.

The two new incomplete-window exclusions are Williams/Mbah a Moute (2013-11-26: MIN 16 and SAC 13 pre games) and Carroll/Warrick (2012-11-13: both five pre games). Five further events fail immediate-prior BPM/exposure: Gray/Brown and Milicic/Cardinal (2009 annual caches unavailable), Deng/Bynum (Bynum did not play the preceding NBA season), McDaniels/Canaan and Boucher/Tonje (incoming rookies without preceding NBA seasons). No older BPM substitution, imputation, threshold changes or lineup/RAPM gates were introduced. The executed exclusion ledger names every event and failing player.

The seven mappings, numerical tolerance, below-median weakness definition, equally weighted mean signed directions and undefined-category/no-need abstention rules are unchanged. Skills use >=100 strictly pretrade current-season minutes, otherwise immediate-prior-season >=50 minutes. Three added sides correctly abstain because no eligible weakness exists: TOR in Daye/De Colo, and NYK in both February 2026 Terry transactions. These remain in the structural sample with both event sides retained. They are not missing data filled with zero. The combined population has four abstaining sides including the original CLE case.

### Newly eligible events

Both directions, native IDs, incoming/outgoing BPM, differences, condition flags and seven-category team percentiles/skill changes are retained in `verified_expansion_results` and displayed above. This event table summarizes all 18 additions; "favorable" means only the frozen **pretrade** assessment, not realized success.

| Date | Exchanged NBA players | Teams | Favorable team(s) | Prior exposure classification |
| --- | --- | --- | --- | --- |
| 2010-12-18 | Rashard Lewis / Gilbert Arenas | ORL / WAS | WAS | Potentially unexamined |
| 2011-02-23 | Carl Landry / Marcus Thornton | SAC / NOH | SAC | Potentially unexamined |
| 2011-02-24 | Aaron Brooks / Goran Dragic | HOU / PHX | None | Potentially unexamined |
| 2012-03-15 | Derek Fisher / Jordan Hill | LAL / HOU | None | Potentially unexamined |
| 2013-02-21 | Dahntay Jones / Anthony Morrow | DAL / ATL | DAL | Potentially unexamined |
| 2013-02-21 | Hakim Warrick / Josh McRoberts | CHA / ORL | CHA | Potentially unexamined |
| 2013-02-21 | Hamed Haddadi / Sebastian Telfair | TOR / PHX | None | Potentially unexamined |
| 2014-01-21 | Marquis Teague / Tornike Shengelia | CHI / BKN | BKN | Potentially unexamined |
| 2014-02-20 | Aaron Brooks / Jordan Hamilton | HOU / DEN | HOU | Potentially unexamined |
| 2014-02-20 | Nando De Colo / Austin Daye | SAS / TOR | SAS | Potentially unexamined |
| 2015-01-13 | Nate Robinson / Jameer Nelson | DEN / BOS | None | Potentially unexamined |
| 2015-02-19 | Pablo Prigioni / Alexey Shved | NYK / HOU | HOU | Potentially unexamined |
| 2015-02-19 | Andre Miller / Ramon Sessions | WAS / SAC | SAC | Potentially unexamined |
| 2015-02-19 | Kevin Garnett / Thaddeus Young | BKN / MIN | BKN | Potentially unexamined |
| 2025-02-06 | Reggie Jackson / Jared Butler | PHI / WAS | PHI | Previously examined |
| 2026-02-04 | Ousmane Dieng / Mason Plumlee | OKC / CHA | OKC | Unknown |
| 2026-02-05 | Guerschon Yabusele / Dalen Terry | NYK / CHI | CHI | Previously examined |
| 2026-02-05 | Jose Alvarado / Dalen Terry | NOP / NYK | None | Previously examined |

### Season coverage

| Season | the earlier analysis eligible events | Additional eligible events | Combined sides | Additional favorable sides | Combined favorable sides |
| --- | ---: | ---: | ---: | ---: | ---: |
| 2010-11 | 0 | 3 | 6 | 2 | 2 |
| 2011-12 | 0 | 1 | 2 | 0 | 0 |
| 2012-13 | 0 | 3 | 6 | 2 | 2 |
| 2013-14 | 0 | 3 | 6 | 3 | 3 |
| 2014-15 | 0 | 4 | 8 | 3 | 3 |
| 2015-16 | 2 | 0 | 4 | 0 | 0 |
| 2016-17 | 6 | 0 | 12 | 0 | 1 |
| 2017-18 | 5 | 0 | 10 | 0 | 3 |
| 2018-19 | 5 | 0 | 10 | 0 | 2 |
| 2019-20 | 3 | 0 | 6 | 0 | 2 |
| 2020-21 | 7 | 0 | 14 | 0 | 5 |
| 2021-22 | 3 | 0 | 6 | 0 | 2 |
| 2022-23 | 3 | 0 | 6 | 0 | 1 |
| 2023-24 | 6 | 0 | 12 | 0 | 3 |
| 2024-25 | 4 | 1 | 10 | 1 | 3 |
| 2025-26 | 4 | 3 | 14 | 2 | 5 |

### Prior outcome exposure and independence

| Additional population | Events | Team sides | Favorable sides |
| --- | ---: | ---: | ---: |
| Potentially unexamined historical observations | 14 | 28 | 10 |
| Previously examined additional observations | 3 | 6 | 2 |
| Unknown previous exposure | 1 | 2 | 1 |
| **All additional eligible observations** | **18** | **36** | **13** |

The 14 potentially unexamined events fill the **2010-11 through 2014-15** gap. They predate the original raw registry, the dated primary player-transition population and the registry-covered team forecasting baseline. No matching earlier trade-specific evaluation was identified. Earlier broad season/player diagnostics existed, so this is **potentially unexamined**, not proof that no analyst ever saw related performance or a claim of strict independence.

Jackson/Butler was already in the earlier the earlier analysis net-rating analysis under its incomplete player-for-assets representation. Alvarado/Terry and Yabusele/Terry have valid old individual-transition legs: date/ID-only replay matches Alvarado's 268 prior / 28 destination follow-up appearances and Yabusele's 185 / 26, satisfying the retained 40-pre/20-post primary cohort. This establishes earlier individual-performance outcome exposure; it does not imply their newly defined team-window forecast errors were previously analyzed. No obsolete model was rerun and no new outcome values were calculated for this replay. Dieng/Plumlee has no confirmed matching primary outcome population, but earlier descriptive exposure cannot be excluded; classify it **unknown**, not independent. None of these 18 was in the earlier analysis.

The per-event exposure table records evidence and uncertainty. [Earlier net-rating reports](../trade_net_rating_impact/README.md), [individual-transition documentation](../player_evaluation_comparables/README.md), [roster-aware coverage](../roster_aware_player_valuation/README.md), the [retained research summary](research_summary.md), and the archived transition catalog code were inspected. Historical sample expansion supplies **zero genuinely prospective validation observations**.

### Supplementary lineup coverage

**Four of the 18 additions / eight of 36 new sides (22.2%)** have complete validated pretrade stint/rotation support: Jackson/Butler, Dieng/Plumlee, Alvarado/Terry and Yabusele/Terry. All 14 earlier potentially unexamined events lack local lineup stints. Primary recommendations remain available without them. Across all 66 eligible events, **50/66 (75.8%)** retain complete pretrade rotation infrastructure. **39/66 (59.1%)** lie in the original paper-cohort season range; this is not a guarantee of complete 140/218-field coverage for every rotation player. Existing coverage masks and missingness limitations remain in force. Order statistics, composition attributes, rotation summaries and fixed-rotation replacement functions remain intact.

Two new 2026 events share NYK and the exact same date/windows; they are distinct verified transactions, not independent team outcomes. Repeated players, teams and nearby transactions also limit effective sample size. Future uncertainty calculations would need to account for this dependence, without discarding cases based on their outcomes.

### Integrity and decision

The final executed the earlier analysis table reports **10 PASS, 0 FAIL, 3 NOT VERIFIED**. Passed checks cover 141 original external/unrelated SHA256 fingerprints, 20 retained lineup/hustle source fingerprints, the supplied CSV checksum, representation of all 116 inherited events, no new canonical duplicates, native-ID/reversed-orientation consistency, exact original 46/92 and the earlier analysis 48/96 populations, the exact saved 24 favorable identities, 184 original profile slots, 644 original team-category benchmarks, strict input dates, and all **40 canonical lineup references reproduced from fresh preparation**. Retained original experiments/results were preserved; no classifier was trained. The unresolved limitations are historical publication/model vintages, strict independence/complete prior-exposure knowledge, and fresh external verification of every inherited legacy event date. The Rubio offseason discrepancy is explicitly retained rather than mislabeled PASS.

**Recommendation: one small exploratory historical validation is justified after review, limited primarily to the 14 potentially unexamined earlier events and their 10 favorable sides.** Under the user's planning guidelines, 10-19 favorable assessments is a **small exploratory population**, not a statistical power result or convincing independent confirmation. Keep previously examined and unknown-exposure observations separately labeled; report all eligible and non-favorable sides as well, and retain the exact rule and windows. The full expanded 66-event set must not be presented as a fresh test. No outcome validation, model fitting, threshold optimization, lineup modeling or trade simulation was performed in the earlier analysis; stop here pending review.

## Offseason outcomes and in-season comparison

**Conclusion:** offseason trades add useful descriptive evidence, but do not independently validate the frozen rule. The full populations have similar favorable-side improvement rates, with wide uncertainty around their difference. The previously potentially unexamined subsets do not reproduce the original 70.8% result. Higher roster continuity does not show a reliable performance advantage. **Keep in-season and offseason evaluations separate; neither is an independent holdout or a causal trade-effect estimate.**

### Eligibility and temporal adaptation

| Offseason gate | Events | Team sides |
| --- | ---: | ---: |
| All inherited outside-regular-season one-for-one events | 78 | 156 |
| Complete final-20 / following-first-20 windows, both teams | 75 | 150 |
| Completed-season BRef BPM and >=50 minutes, both players | 69 | 138 |
| Sufficient completed-season individual skills | 69 | 138 |
| Valid final-20 league-relative needs / final eligible | **69** | **138** |

All 161 original registry/source identities remain traceable. The Rubio/Prince effective date is **2021-08-03**, using official-release evidence retained from the earlier analysis; the August 2 source record/group ID and original files remain unchanged. This correction does not change its completed/upcoming seasons. Actual cached regular-season boundaries handle the 2011 lockout and the 2020/2021 schedule changes. Among the 75 events with observed following-season boundaries, 74 fall between seasons and one is during the previous postseason (Bairstow/Dinwiddie, 2016-06-17); three dates are also within the upcoming preseason interval. Three excluded 2026 events lack a cached next-season boundary/windows, so their upcoming-period flags are provisional rather than independently verified.

| Excluded event | Reason |
| --- | --- |
| 2018-10-15: Ajinca / Wesley Johnson | Ajinca has no qualifying 2017-18 BPM/minutes |
| 2020-11-23: Tony Bradley / Zhaire Smith | Smith has fewer than 50 minutes in 2019-20 |
| 2020-11-25: Jalen Lecque / T.J. Leaf | Lecque has fewer than 50 minutes in 2019-20 |
| 2020-12-02: Wall / Westbrook | Wall has no qualifying 2019-20 BPM/minutes |
| 2024-07-19: Diakite / Ziaire Williams | Diakite has fewer than 50 minutes in 2023-24 |
| 2024-07-29: Roddy / E.J. Liddell | Liddell has fewer than 50 minutes in 2023-24 |
| 2026-07-06: Brown / George | No cached 2026-27 first-20 windows |
| 2026-07-07: Ayton / Hardy | No cached 2026-27 first-20 windows |
| 2026-09-27: Hield / Dillingham | No cached 2026-27 first-20 windows |

The executed 78-event ledger includes dates, teams, NBA IDs, asset flags, completed/upcoming seasons, coverage, exposure and every exclusion. Gate booleans describe sequential passage; later gates were not assessed after an earlier exclusion. No missing BPM was imputed or replaced with an older season. Lineup/RAPM availability was not required.

Offseason BPM and individual skills use the **most recently completed regular season**, with >=50 minutes, rather than the in-season rule's >=100 strictly pretrade current-season minutes followed by >=50-minute preceding-season fallback. Team needs use each team's final 20 regular-season games versus equivalent league final-20 windows, all before the trade. The seven skill mappings, percentile orientation, below-median weaknesses, equal-category signed directions, numerical tolerance, undefined-category handling and abstentions are unchanged. The input profiles, categories, window IDs and **43 favorable offseason identities** were saved with digest `43b066cb424de6ef046b5248ac1a9985f8f155bbdd52cc5e7afe5e8181d1574c` **before** the new outcome join; that digest still matches afterward.

### Primary comparison

Rates are observed positive NetRtg changes. Means/medians refer to **favorable sides**. Advantages are favorable minus the indicated baseline; rate advantages are **percentage points (pp)**. Brackets show 95% event/shared-window-component bootstrap intervals. Non-favorable includes genuine abstentions.

| Population | Events | Sides | Favorable | Coverage | Improved favorable | Favorable rate [95% CI] | Mean change | Median change | Unconditional rate | Non-favorable rate | Advantage unconditional (pp) | Advantage non-favorable (pp) | Mean advantage non-favorable |
| --- | ---: | ---: | ---: | ---: | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| In-season | 66 | 132 | 37 | 28.0% | 22/37 | 59.5% [42.9, 75.7] | +1.394 | +1.082 | 50.0% | 46.3% | +9.5 | +13.1 | +1.812 |
| Offseason | 69 | 138 | 43 | 31.2% | 25/43 | 58.1% [42.9, 73.3] | +1.776 | +1.075 | 50.0% | 46.3% | +8.1 | +11.8 | +1.896 |

Across **all** sides, mean/median NetRtg changes are **+0.090 / +0.061** in-season and **+0.471 / -0.010** offseason. Non-favorable mean changes are **-0.418** and **-0.120** respectively. Both unconditional improvement rates happen to equal 50.0%; this is an observed result, not an imposed balancing constraint.

The favorable-minus-non-favorable rate contrasts are **+13.1 pp [-6.7, +32.9]** in-season and **+11.8 pp [-2.9, +26.2]** offseason. Their mean-change contrasts are **+1.812 [+0.028, +3.685]** and **+1.896 [+0.330, +3.451]**. These positive aggregate mean contrasts are exploratory associations; they do not establish prospective accuracy or that the focal trade caused improvement.

| Offseason minus in-season contrast | Estimate | Component-bootstrap 95% CI | Joint season-block 95% CI |
| --- | ---: | --- | --- |
| Favorable improvement rate | -1.3 pp | [-24.5, +21.9] pp | [-26.3, +21.8] pp |
| Favorable-minus-non-favorable rate advantage | -1.3 pp | [-26.0, +23.6] pp | [-29.3, +24.2] pp |
| Favorable-minus-non-favorable mean-change advantage | +0.084 | [-2.483, +2.483] | [-2.453, +2.919] |

These intervals cannot distinguish a meaningful population difference. They also do not establish equivalence or justify treating the estimands as interchangeable.

### Prior outcome exposure at the start of evaluation

| Population / prior exposure | Events | Sides | Improved / favorable | Favorable rate | Favorable mean change | Favorable median change | Unconditional rate |
| --- | ---: | ---: | --- | ---: | ---: | ---: | ---: |
| In-season / Previously examined | 5 | 10 | 0/2 | 0.0% | -5.087 | -5.087 | 50.0% |
| In-season / Original the earlier analysis exploratory | 46 | 92 | 17/24 | 70.8% | +1.979 | +2.400 | 53.3% |
| In-season / Potentially unexamined | 14 | 28 | 5/10 | 50.0% | +1.646 | +0.319 | 39.3% |
| In-season / Unknown exposure | 1 | 2 | 0/1 | 0.0% | -2.213 | -2.213 | 50.0% |
| Offseason / Previously examined | 49 | 98 | 20/30 | 66.7% | +2.329 | +1.233 | 53.1% |
| Offseason / Potentially unexamined | 20 | 40 | 5/13 | 38.5% | +0.501 | -0.384 | 42.5% |

The original **17/24**, mean **+1.979**, and original favorable-subgroup event-bootstrap interval **[+0.356, +3.659]** reproduce. The 14 previously potentially unexamined in-season events yield **5/10 (50.0%)**, with favorable-rate CI **[14.3%, 83.3%]**. The 20 previously potentially unexamined offseason events yield **5/13 (38.5%)**, CI **[15.4%, 63.6%]**, below their 42.5% unconditional and 44.4% non-favorable point rates. Their favorable mean **+0.501**, negative median **-0.384**, and mean-advantage CI **[-2.230, +3.953]** provide no clear confirmation of the original finding. Small samples limit both conclusions.

Before eligibility filtering, the 78 offseason candidates comprised 55 previously examined complete-window events, 20 potentially unexamined events and three unknown-exposure events without cached next-season windows. After the six BPM/exposure exclusions, the evaluated offseason population has **49 previously examined and 20 previously potentially unexamined events**, with no unknown-exposure eligible events. These classifications describe knowledge **before this analysis**, not current independence. **All 135 evaluated events' outcomes have now been examined in the earlier analysis and cannot be reused as fresh unexamined tests.** Potentially unexamined also never meant guaranteed independence from broader earlier player/season diagnostics.

### Four assessment conditions and genuine abstentions

Groups are mutually exclusive at the **team-side** level; an event can contribute opposite sides to different groups.

| Population / group | Sides | Improvement rate | Mean NetRtg change |
| --- | ---: | ---: | ---: |
| In-season / Both conditions | 37 | 59.5% | +1.394 |
| In-season / BPM only | 29 | 44.8% | -0.764 |
| In-season / Needs only | 15 | 46.7% | -1.059 |
| In-season / Neither | 47 | 46.8% | -0.133 |
| In-season / Abstain: no eligible need | 4 | 50.0% | +1.144 |
| Offseason / Both conditions | 43 | 58.1% | +1.776 |
| Offseason / BPM only | 25 | 44.0% | +0.291 |
| Offseason / Needs only | 21 | 38.1% | -0.871 |
| Offseason / Neither | 48 | 50.0% | -0.122 |
| Offseason / Abstain: no eligible need | 1 | 100.0% | +5.493 |

BPM-only, needs-only and neither groups are descriptive comparisons, not adjusted estimates of the incremental value of needs. All ten secondary outcome rows per population, including ORtg, DRtg improvement and the seven supported categories, are in the notebook. The aggregate in-season NetRtg advantage is mostly the defensive-rating contrast (**+1.741**); the offseason advantage is mostly the offensive-rating contrast (**+1.874**). This does not establish a mechanism. All seven individual supported-category contrast intervals include zero; no multiplicity-adjusted confirmatory claim is made.

### Shared outcomes and uncertainty sensitivity

Use **2,000** multinomial resamples with base seed **20261126**. The established event-only bootstrap is retained as a reference. Primary intervals instead resample **connected components of trade events linked by either team's identical pre/post window IDs**, keeping both event sides and all repeated team outcomes together. There are **62 components / 127 unique team windows** for 66 in-season events and **54 components / 123 unique team windows** for 69 offseason events. A single offseason team window appears up to three times; these are not three independent outcomes. Conditional/group summaries use draws from their full population, preserving paired multiplicities before selecting the group.

| Unique-team-window weighting sensitivity | Favorable improvement rate | Unconditional rate | Rate advantage over non-favorable | Mean-change advantage over non-favorable |
| --- | ---: | ---: | ---: | ---: |
| In-season | 60.3% | 49.6% | +15.0 pp | +1.902 |
| Offseason | 54.6% | 47.2% | +10.6 pp | +1.841 |

Each repeated team-window observation receives inverse repetition weight, so each unique team window contributes total weight one across its trade rows. The offseason favorable rate falls from 58.1% to 54.6%; its weighted rate-advantage interval **[-6.0, +26.9] pp** remains inconclusive. Joint season-block resampling uses the same outcome-season draws for both populations. Favorable-rate season intervals are **[46.3%, 75.9%]** in-season and **[40.7%, 76.9%]** offseason. Mean-advantage season intervals are **[-0.142, +3.962]** and **[+0.647, +3.338]**. Dependence, broad uncertainty and stronger previously examined results remain material even when some aggregate mean intervals exclude zero.

### Retrospective roster continuity

For each offseason team side, the numerator is **full previous-season team minutes of players who positively appear in the next season's first 20 games**. The raw denominator is all previous-season team minutes. The adjusted version removes the focal outgoing player from **both** numerator and denominator; fixed group cutoffs apply to this adjusted share. These quantities are calculated only after the recommendation freeze and are never predictors or eligibility filters.

Raw returning share averages **59.8%**, median **60.6%**. Excluding the outgoing player, it averages **63.3%**, median **64.5%**, with interquartile range **53.5%-75.2%**. Coverage is **138/138** eligible offseason sides. On thirteen team sides, the outgoing player had zero previous-season minutes on the focal team, reflecting sequential acquisitions or other roster timing differences; the denominator is left as observed, not reconstructed or imputed.

| Adjusted continuity | Team sides | Improved / favorable | Favorable rate | Unconditional rate | Favorable mean change | All-side mean change |
| --- | ---: | --- | ---: | ---: | ---: | ---: |
| <60% | 54 | 13/20 | 65.0% | 51.9% | +3.785 | +1.426 |
| 60%-<80% | 63 | 11/22 | 50.0% | 44.4% | -0.066 | -0.543 |
| >=80% | 21 | 1/1 | 100.0% | 61.9% | +2.131 | +1.053 |

The <60% favorable-rate CI is **[40.0%, 85.0%]**; the 60%-<80% interval is **[27.8%, 72.7%]**. The >=80% group has only **one favorable case**, so its 100% point rate cannot support an inferential claim and its favorable interval is not reported. Event counts across continuity bins overlap because opposite teams can fall in different bins. **There is no reliable evidence that the rule becomes more informative at higher continuity**, and no continuity threshold is added to the rule.

There are a median **six other first-20 appearance arrivals** and **ten previous-season players absent from those games** per side. Absence may reflect injury, inactivity or timing rather than a contractual departure. Additional verified-trade counts use complete broader raw packages plus the verified the earlier analysis additions, deduplicated by event and excluding the focal event. These counts cover the whole interval from the preceding regular-season end to the upcoming opener, including moves after the focal trade. New-arrival signing records exclude players already observed in the prior-season team; waiver records and verified NBA trade legs supply other record-supported movement counts.

The movement cache's calendar span covers the full offseason for **92 sides / 46 events**, but not **46 sides / 23 events**. Calendar coverage itself does not certify an exhaustive ledger. Among covered sides, median known additional trades are **one**, other record-supported arrivals **six**, and departures **nine**; uncovered periods have median zero recorded moves, which must not be read as no actual turnover. All transaction counts are **known-record lower bounds**. Both appearance and record measures are available in `offseason_validation_results['continuity']`; neither certifies contract membership.

### Integrity and stopping decision

Executed checks: **17 PASS, 0 FAIL, 3 NOT VERIFIED**. Exact saved 66-event/132-side and 37 favorable in-season identities, the original 24 favorable identities, all 161 source-event keys, strict completed-season dates, absence of continuity-based selection, every original pre/post rating, the original bootstrap result, frozen-input digest and a future-performance mutation check passed. Paired/shared-window bootstrap multiplicities are explicitly checked. All prior 31 notebook cells and saved results retain their fingerprints; the original player/needs/lineup function ASTs and all **40 canonical feature references** reproduce. The 141 original external/unrelated source fingerprints, 20 retained sources and both shared transaction-file checksums remain unchanged. No new dataset, export or notebook was created.

Not verified: exact historical rating publication vintages; exhaustive contract rosters/transaction completeness; independent holdout status or causal effects. Regression to the mean, opponents, injuries, actual playing time and other offseason acquisitions remain uncontrolled. NBA draft rights/cash and genuine same-day transactions retain the inherited package definitions; lineup explanations remain optional and no classifier was retrained.

**Offseason observations are useful additional historical evidence, including evidence that the original high success rate is not robustly reproduced in the less-examined subsets. The population comparison is inconclusive, and continuity does not explain a reliable improvement in the rule. Keep the two populations separate in primary reporting and do not present the rule as independently validated.** Results and the compact three-panel visualization are saved in this notebook; objects remain reproducible as `offseason_validation_results_inputs` and `offseason_validation_results`. Stop after the earlier analysis: no new models, regression, threshold changes, trade simulations, data collection or subsequent experiment.

## Opponent-adjusted in-season validation

**Conclusion:** adjustment does not rescue the unchanged BPM-plus-needs rule. Y2 is 20/37 (54.1%), versus raw 22/37 (59.5%). Population, windows and recommendation coverage remain exactly fixed.

**Method and coverage.** The audit of all 17 cached schedule and team-box-score schemas found designated home/away IDs and raw scores, but no retained SRS/opponent-adjusted team rating or neutral-site field. Existing player impact metrics are not team schedule adjustments. Reuse all 20,348 regular-season games / 40,696 team-game rows from 2009-10-27 through 2026-04-12. Rating coverage is 100% for all 132 inherited sides (4,209 distinct evaluation games); no offseason event, player feature, window or rule was changed.

Before each game date, solve one regularized SRS-style weighted least-squares system:

```text
m_g = 100 * (points_home - points_away) / estimated_possessions_g
minimize sum_{g before date} (possessions_g/100) * (m_g - r_home + r_away - v_g*h)^2
         + 20 * sum_teams (r_team - 0.5*r_previous_completed_season)^2
         + 200 * (h - h_previous_completed_season)^2
Y1_game = raw_game_NetRtg + pregame_opponent_strength
Y2_game = Y1_game - venue_sign * pregame_home_advantage
```

The data term uses the current regular season only; prior-season final estimates initialize the next season. Strengths are league-centered; the first cached season starts at zero strength and home advantage 3 points/100. The fixed 20/200-game prior weights, 0.5 carry and Y2 primacy were documented before adjusted outcomes and never tuned. Approximate game units follow from possession/100 weighting. All games on a date receive the same pre-date estimates, then results update the system. No same-day or future result enters its pregame estimate. Early-season estimates retain substantial prior influence; there is no special reset at the COVID pause. The realized pregame home estimate ranges from +0.962 to +4.201 points/100 across history.

Home/away signs are +1/-1; neutral is zero. Essential neutral metadata was missing locally, so the blocker was reported before the narrowly permitted metadata lookup. The [international calendar](https://en.wikipedia.org/wiki/NBA_Global_Games#List_of_regular_season_games), [NBA bubble schedule](https://pr.nba.com/nba-announces-game-and-national-television-schedules-for-seeding-games-to-restart-2019-20-season), [2023 Cup semifinals](https://www.nba.com/news/nba-starting-5-dec-7-2023), [2024 Cup semifinals](https://www.nba.com/news/starting-5-dec-14-emirates-nba-cup-semifinals-tip-off-today) and [NBA's 2026-27 guide](https://cdn.nba.com/manage/2026/10/2026-27-NBA-Guide_v2.pdf) support 30 international, 88 bubble and six Cup-semifinal overrides. Date-and-team matching selects existing game IDs; no new scores, ratings, trade records or statistical datasets were collected. Neutral metadata and source URLs are inline in the helper and the executed notebook. Relocated home arenas retain designated home status; unusual domestic venue effects and exhaustive venue completeness remain unverified.

Window outcomes use exactly the inherited strict same-season pre/post 20-game IDs. Aggregate adjusted game ratings with the original estimated-possession weights. Reciprocal possession estimates are equal in this source, so weighted game margins reproduce the original ratio-of-sums raw NetRtg. Consequently `Y1_change = Y0_change + opponent_strength_change` and `Y2_change = Y1_change - venue_advantage_change`. The notebook retains every side's pre/post ratings, opponent means and home/away/neutral counts. Y1 uses the same venue-aware fitted opponent ratings as Y2 and omits only the direct venue correction; no second rating system is fitted.

**Primary comparison.** Brackets are 95% shared-window-component bootstrap intervals; rates are percentages, rate differences percentage points, efficiency changes points/100 possessions.

| Metric | Y0: Raw NetRtg | Y1: Opponent-adjusted | Y2: Opponent + venue (primary) |
| --- | ---: | ---: | ---: |
| Events | 66 | 66 | 66 |
| Team sides | 132 | 132 | 132 |
| Favorable assessments | 37 | 37 | 37 |
| Favorable assessments improved | 22 | 21 | 20 |
| Recommendation coverage (%) | 28.0 [21.6, 34.4] | 28.0 [21.6, 34.4] | 28.0 [21.6, 34.4] |
| Favorable improvement (%) | 59.5 [42.9, 75.7] | 56.8 [39.5, 73.9] | 54.1 [36.8, 71.4] |
| Unconditional improvement (%) | 50.0 [41.0, 58.5] | 46.2 [37.7, 54.5] | 45.5 [36.8, 53.2] |
| Non-favorable improvement (%) | 46.3 [36.0, 56.8] | 42.1 [31.6, 52.7] | 42.1 [32.3, 52.2] |
| Advantage over unconditional (pp) | 9.5 [-4.8, 23.9] | 10.5 [-4.8, 26.2] | 8.6 [-6.4, 24.1] |
| Advantage over non-favorable (pp) | 13.1 [-6.7, 32.9] | 14.7 [-6.7, 36.0] | 11.9 [-9.0, 33.7] |
| Mean favorable change | 1.394 [-0.114, 2.947] | 1.213 [-0.289, 2.706] | 1.070 [-0.384, 2.488] |
| Median favorable change | 1.082 [-0.863, 3.502] | 0.432 [-0.828, 2.901] | 1.159 [-0.840, 2.906] |
| Mean non-favorable change | -0.418 [-1.400, 0.572] | -0.554 [-1.541, 0.378] | -0.689 [-1.664, 0.235] |
| Median non-favorable change | -0.519 [-1.511, 0.827] | -0.480 [-1.327, 0.209] | -0.640 [-1.510, 0.269] |
| Mean advantage over non-favorable | 1.812 [0.028, 3.685] | 1.767 [-0.021, 3.610] | 1.759 [-0.026, 3.539] |

**Interpretation and uncertainty.** Y2 favorable success is **20/37 (54.1%)**, below the aspirational 65%, versus 45.5% unconditional and 42.1% non-favorable. Its favorable rate interval is 36.8%-71.4%. The +11.9 pp advantage over non-favorable has interval [-9.0,+33.7] pp; the mean advantage +1.759 has interval [-0.026,+3.539]. Favorable mean change +1.070 has interval [-0.384,+2.488]. These historical associations remain inconclusive.

Primary intervals use the retained 2,000 fixed-seed event/shared-window-component bootstrap: 66 events, 62 components, 127 unique team windows, with both sides and duplicate windows preserved. The same draws are used across Y0/Y1/Y2. The paired Y2-minus-Y0 favorable-rate change is -5.4 pp [-18.8,+6.7]; the change in favorable/non-favorable rate advantage is -1.2 pp [-15.1,+11.5]; the mean-advantage change is -0.053 [-0.486,+0.392]. Adjustment does not establish a stronger association or a statistically reliable deterioration. These are conditional intervals holding reconstructed ratings fixed, not full rating-estimation uncertainty.

Inverse-window weighting yields favorable rates 60.3%, 57.5%, 54.8% and mean advantages +1.902, +1.887, +1.877 for Y0/Y1/Y2. The Y2 season-block mean-advantage interval [-0.057,+3.703] also includes zero. Event-only and season-block intervals for all primary quantities and paired differences are retained in memory and the notebook; no uncertainty result was used to select a metric.

| Historical entry cohort | Events / sides / favorable | Improved: Y0 / Y1 / Y2 | Mean favorable change: Y0 / Y1 / Y2 |
| --- | --- | --- | --- |
| Original the earlier analysis exploratory | 46 / 92 / 24 | 17/24 (70.8%) / 15/24 (62.5%) / 15/24 (62.5%) | +1.979 / +1.869 / +1.660 |
| Previously potentially unexamined (now examined) | 14 / 28 / 10 | 5/10 (50.0%) / 6/10 (60.0%) / 5/10 (50.0%) | +1.646 / +1.200 / +1.080 |
| Other additional historical observations | 6 / 12 / 3 | 0/3 (0.0%) / 0/3 (0.0%) / 0/3 (0.0%) | -4.129 / -3.994 / -3.678 |

**Historical consistency.** The original 46-event population declines from 17/24 to 15/24 favorable improvements after adjustment. The 14 formerly potentially unexamined events remain 5/10 under Y2, and the other six additional events remain 0/3. Those six comprise five previously examined events (two favorable sides) and one unknown-prior-exposure event (one favorable side), reported separately in the notebook. All these outcomes were examined before the earlier analysis; none is an independent holdout.

Season-level results cover all 16 evaluation seasons, 2010-11 through 2025-26. There are favorable cases in 14 seasons, only 1-5 per season; nine have a positive Y2 mean favorable/non-favorable contrast and five a negative contrast. The latest seasons are weak: 2024-25 is 0/3 favorable successes and 2025-26 is 1/5. This is not reasonably consistent evidence across historical subsets. No season or unfavorable case was dropped.

**Assessment conditions.** Joint BPM-plus-needs has higher point rates and mean changes than the three non-abstaining alternatives under Y2, but its pooled rate advantage over all non-favorable sides slightly weakens from +13.1 pp raw to +11.9 pp adjusted. Small, nonrandom groups do not identify the incremental causal benefit of needs alignment. The four genuine no-need abstentions remain separate in the condition table and included among non-favorable sides in the aggregate reference.

| Assessment group | Sides | Y0 improved / mean change | Y1 improved / mean change | Y2 improved / mean change |
| --- | ---: | --- | --- | --- |
| Both conditions | 37 | 22/37 (59.5%) / +1.394 | 21/37 (56.8%) / +1.213 | 20/37 (54.1%) / +1.070 |
| BPM only | 29 | 13/29 (44.8%) / -0.764 | 13/29 (44.8%) / -0.890 | 11/29 (37.9%) / -1.038 |
| Needs only | 15 | 7/15 (46.7%) / -1.059 | 4/15 (26.7%) / -1.767 | 5/15 (33.3%) / -1.865 |
| Neither | 47 | 22/47 (46.8%) / -0.133 | 21/47 (44.7%) / -0.158 | 22/47 (46.8%) / -0.324 |
| Abstain: no eligible need | 4 | 2/4 (50.0%) / +1.144 | 2/4 (50.0%) / +1.779 | 2/4 (50.0%) / +1.961 |

**Classification changes.** Relative to raw, Y1 changes nine of 132 labels (two declines become improvements, seven improvements become declines). Y2 changes ten (two become improvements, eight become declines), leaving 122 unchanged. Among the 37 favorable assessments, Y2 changes six labels: two favorable assessments gain a success and four lose one. Among the 95 non-favorable sides, zero gain and four lose a success. There are no exact-zero outcomes. Every favorable case that flips under either Y1 or Y2 is shown below and in the notebook, including both directions; the Prigioni case flips only after the venue correction. These flips explain the net loss of two favorable successes, not trade causation.

| Date / team | Incoming / outgoing | BPM difference | Needs alignment | Raw change | Opponent-strength change | Venue-advantage change | Y2 change |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 2014-02-20 HOU | Jordan Hamilton / Aaron Brooks | +3.10 | 0.333 | -1.185 | +1.536 | -0.464 | +0.815 |
| 2015-02-19 HOU | Pablo Prigioni / Alexey Shved | +2.40 | 1.000 | +0.888 | -0.456 | +0.747 | -0.316 |
| 2022-02-10 PHX | Torrey Craig / Jalen Smith | +6.50 | 1.000 | +1.690 | -1.888 | +0.642 | -0.840 |
| 2024-02-08 PHI | Cameron Payne / Patrick Beverley | +0.00 | 0.200 | -0.067 | +1.229 | +0.002 | +1.159 |
| 2025-02-05 SAC | Jonas Valanciunas / Sidy Cissoko | +3.90 | 0.333 | +0.495 | -1.296 | -0.045 | -0.755 |
| 2026-02-01 POR | Vit Krejci / Duop Reath | +1.00 | 0.200 | +1.082 | -1.988 | -0.446 | -0.459 |

**Integrity and limitations.** Executed **14 PASS, 0 FAIL, 3 NOT VERIFIED**. Checks reproduce exact 66/132/37 identities and the original raw result, compare all 92 original sides' pre/post NetRtg/ORtg/DRtg independently, preserve every inherited notebook cell and all 30 inherited helper function ASTs, verify unchanged source hashes and all 40 canonical lineup references, assert date provenance/units/venue signs/aggregation, and verify component multiplicities. Reversing every game score from 2023-01-02 forward leaves all 31,976 earlier/same-date team-game pregame strength and venue estimates bitwise unchanged.

Not verified: historical BPM publication vintages/independent holdout status; exhaustive venue completeness beyond the explicit calendar; causal effects or prospective forecast improvement. Fixed team and home priors are defensible simplifications, not optimized estimates. Opponent strength remains noisy and can change with injuries, other trades and previous games against the focal team. Travel, rest, roster changes and special empty-arena effects are omitted. Connected components handle exact repeated windows, while season-block intervals address some broader dependence; partially overlapping windows and shared estimated ratings can leave residual dependence. These adjustments do not identify the trade's causal impact.

**Recommendation / stop.** Opponent/venue adjustment is a more defensible schedule-aware descriptive outcome, but **does not strengthen validation of the frozen rule**. Keep Y2 as the prespecified primary adjusted outcome alongside the unchanged raw Y0 reference; do not revert to raw merely for its higher success rate, promote the rule as validated, or claim improved forecasting accuracy. For a working school-project prototype, one final prespecified ridge-logistic comparison using only the existing BPM difference and needs alignment is reasonable as a bounded exploratory feasibility check, with event-grouped chronology and mature training labels. It would not be an independent confirmation on these already examined data. Do not begin it without a new instruction. No additional rule optimization or extended research cycle is justified by this result.

Intermediate objects are `assessment8a`, `windows8a`, `ratings8a`, `window_outcomes8a`, `observations8a` and `adjusted_validation_results`; all results remain reproducible in memory. One three-panel figure is embedded in the existing notebook. Only the existing notebook, `preprocessing/trades.py`, README and research summary were extended; no datasets, notebook, model files or plot exports were added. the earlier analysis is complete; no recommendation model, classifier, trade simulation or subsequent analysis was implemented.

## Final simple comparison

The existing notebook now contains all M0-M8 specifications, raw and adjusted comparison tables at natural thresholds and fixed recommendation coverage, one chronological table, full-sample descriptive two-feature coefficients and executed integrity checks. PER is available for all 66 events / 132 sides through the same prior-season BRef mapping and >=50-minute exposure gate as BPM. No common-sample reduction is necessary. Four original no-need abstentions remain; fitted needs models use zero plus a missingness indicator. Only training folds determine scaling. Fixed penalties are C=1 / alpha=1; no tuning or new features.

Grouped LOTO holds out 62 connected components, preserving both trade sides and shared team windows. At 37 recommendations, raw precision is M0 59.5%, M1 54.1%, best fitted M2 51.4%. Adjusted precision is M0 54.1%, M1 51.4%, best fitted M7 37.8%; recommended adjusted mean changes are +1.070, +0.783 and -0.840 respectively. At natural thresholds, M1 recommends 30 sides with adjusted precision 50.0%; some fitted logistic models recommend almost none. The notebook reports AUC, directional accuracy/denominators, coverage, mean outcomes, unconditional-rate advantages and bilateral recommendation counts for every policy, plus ridge magnitude errors/correlations. Rules have no continuous-score AUC, and deterministic rule-score tie breaks limit forced-coverage rankings.

The expanding chronological evaluation covers 56 events / 112 sides (2015-01-13 to 2026-02-05), using 10-59 fully completed prior events / 20-118 training sides. At 31 recommendations, adjusted M0 precision is 54.8% (17/31), versus best fitted M2/M7 41.9% (13/31); M1 is 45.2%. Raw M0 is 64.5%. PER's small chronological ridge RMSE reduction does not translate into improved trade selection. The full two-feature coefficients are descriptive only; all performance predictions are OOF.

**Decision:** retain M0 as an explanatory school-project heuristic. No fitted model or PER substitution demonstrates a meaningful advantage. The rule remains unvalidated independently. Grouped LOTO uses earlier and later trades; the separate chronology restricts training to earlier mature outcomes. Pooled LOTO AUC/rankings can be unstable when weak predictors and fold-specific training prevalence change the intercept; the chronological result also offers no fitted-model advantage. Do not tune or reverse scores to repair poor performance. All outcomes were already examined; fixed top-K ranking is retrospective, not a deployable threshold or causal prediction. Integrity: 13 PASS, 0 FAIL, 2 NOT VERIFIED. Original source files and all 42 earlier notebook cells are preserved. No new plots, datasets, notebooks, model files, collection or lineup changes. All objects remain in memory under `baseline_comparison_results`; stop after the earlier analysis.

## Historical simulator-backend validation

The existing notebook now contains four main tables: frozen screening reproduction, pre/simulated/observed frozen-profile composition, attribute-specific accuracy versus no change, and individual lineup/performance associations. All 66 events and both sides are retained in a readable event table, with profile/lineup warnings and raw/adjusted outcomes. No separate the earlier analysis simulator app is present; this validates the existing the earlier analysis backend, not app integration or a new combined lineup score.

All 37 favorable identities reproduce: 22/37 raw improvements, 20/37 adjusted. Complete validated pre/post lineup windows support 50 events / 100 sides; 16 earlier events have no retained lineup source. Among the supported 27 favorable sides, 17 improve raw / 15 adjusted (63.0% / 55.6%), means +1.301 / +1.067; all-supported-side means are +0.271 / -0.105. Fifteen sides have zero outgoing-player exposure.

Frozen pretrade C/100 box profiles and immediate-prior impact ratings characterize both simulated and observed post lineups. The inherited >=90% level-coverage convention leaves 60 sides / 44 events for 12 box-skill/concentration/order-statistic summaries, but only three sides for mean BPM. Missing profiles stay missing. Additive BPM change remains identified when unchanged teammate terms cancel, while observed absolute BPM composition often cannot be assessed. Source IDs/periods, missing fields and exposure coverage are explicit; low-coverage observed examples are masked. Scoring HHI is an existing proxy, not true usage HHI.

On identical 60-side cases, pooled 3P% MAE is 0.682 versus 0.781 percentage points for no change; TS is 0.660 versus 0.733. Eight of twelve box/composition summaries have lower point MAE; several do not, and BPM N=3 is inconclusive. The exact four-teammate replacement lineups cover only 5.0% of actual post minutes on average; all simulated identities including unchanged lineups cover 28.9%. There are 494 exact-core matched records across 50 sides, not independent observations. Individual simulated-change/adjusted-NetRtg correlations are weak (-0.086 to +0.119). Small supportive-needs subgroups are mixed; no combined score or incremental predictive value is established.

Raw bilateral outcomes are 18 both improved / 30 one / 18 neither; adjusted 14 / 32 / 20. Bilateral favorable screening occurs once, requiring tied reciprocal BPM plus both needs conditions. Representative successes/failures are retained.

**Registry caution:** for the inherited 2022-01-10 DEN/DET Bol Bol?Rodney McGruder event, McGruder still appears for Detroit in the post window (31.2% court share), while Bol does not. Completed-exchange status requires review; the local source contains no cancellation record. No rescission/completion claim was newly verified, and no observation was removed from the required population. Both sides carry a warning. Do not treat every inherited transaction row as proof of a completed exchange.

**Decision:** retain M0 and fixed-rotation scenarios as transparent prototype explanations, with coverage/zero-exposure warnings. Do not describe them as forecasts of future rotations, calibrated NetRtg changes, independent player-fit predictions or causal effects. Integrity: 14 PASS, 0 FAIL, 3 NOT VERIFIED; all 40 original the earlier analysis attributes reproduce on 92 sides, all 47 earlier cells and source files are preserved. App integration, registry completion and independent/causal validity remain unverified. No new model, generator, collection, plot, export, threshold search or new file. Results remain in `simulator_validation_results`; stop after the earlier analysis.

</details>


## Final one-for-one backend handoff

M0 is frozen and `trade_assessment.py` is byte-identical. `lineup_simulator.py` adds an explicit `simulate_trade(..., method="preferred")` interface resolving to S2_role; omitting method retains legacy S0. Structured named responses include original/simulated allocations, target/achieved minutes, actual fallback method, profiles,40 composition attributes, coverage and warnings. No learned estimator or artifact was adopted.

The same corrected registry yields678 incoming-player candidates;629 from232 events have source/destination pre20 and destination post20 games. All first20 destination games count, including151 genuine zeros;135 later departures and20 possible same-day exit records are flagged only for sensitivity. This population includes otherwise eligible players missing priorBPM(32), so it is larger than the unchanged209/439 package-feature-ready set. The latter's182/383 lineup-supported observations remain intact. T1 uses all eligible one-for-one records,116 training players/58 events; T2 437/163; T3 321/105. All192 test players include36 original one-for-one benchmark players; an additional4 one-for-one players are separately evaluated.

Predeclared earlier validation compares50 original one-for-one players/25events/11components. P2MAE6.224;P3T1/T2/T3 6.360/6.078/5.887;P4 6.534/6.260/6.891. Best P3T3 improves meanMAE5.4% but wins only2/5 sufficiently sized seasons;P3T2 gains2.3% and wins3/5. No candidate clears the joint5%-MAE/no-worse-RMSE/season-consistency gate. On the identical36 test players/18events/4components, P0/P1/P2 MAE12.242/6.183/8.143;P3T1/T2/T3 6.590/6.370/6.275;P4 7.442/7.487/7.546. These later gains are not used to relax the frozen selection gate. P3 modestly benefits from expanded training;P4 does not establish added value. Primary intervals are withheld. S3 integration/full-simulator claims are intentionally absent.

S0/S2_role full49-event/98-side results reproduce: incomingMAE10.129/7.111,RMSE13.319/9.235; total union allocation error138.327/135.633, retained-teammateMAE6.606/6.629. All12 primary composition attributes improve versusS0 on59 matched sides; meanBPM has onlyN3. Exact lineup overlap28.72%?28.32% does not improve. Existing40 attributes, direction/correlation and errors againstS0/S2_role/no-change remain in notebook. Pre-lineup clock reconciliation exactly restoresP2; remaining player-game/post-stint rounding is<=.00125MPG.

Three distinct examples include Miami/Rozier2024, Miami/Ariza2021 and Memphis/Oladipo2024 with full rotations/profiles/composition/errors. Fresh independent Python smoke tests pass both APIs, team/outgoing-specific generation, bilateral assessment and deterministic candidate ordering. Preferred simulator on the tested2017 case takes14.17s cold including initialization,1.03s warm; the43.76s Model1 measurement is a combined startup/multiple-generation/lineup smoke batch. Missing-history S0 fallback and unavailableS3 rejection are verified.25PASS/0FAIL/3NOT VERIFIED. Historical exposure,4-component uncertainty, publication/roster/status completeness and causal/financial/legal feasibility remain limitations. No new files, model exports, collection, multi-player final product or further experiment. All110 prior notebook cells, shared sources and screening/preprocessing code remain unchanged. Stop after12A.


## Incoming previous-role, role-compatible allocation



**Keep S2_role preferred; offer S1_role explicitly.** The existing S1 scenario used unrestricted redistribution, so the exact requested scenario was absent. S1_role now shares S2_role's allocation code, profiles, distances, priorities and constraints; only its incoming target changes from the mean of the two previous roles to the incoming player's previous source-team role. No fitted model, mixing parameter or additional data was introduced.

| Population / metric | S2_role | S1_role |
| --- | ---: | ---: |
| Earlier validation: achieved incoming MAE (50 sides/25 trades) |6.223|6.085|
| Earlier validation: total rotation error |135.861|138.695|
| Chronological test: incoming MAE (36 sides/18 trades) |8.143|6.183|
| Chronological test: total rotation error |139.284|139.730|
| Full98 sides: incoming MAE |7.111|6.058|
| Full98 sides: incoming RMSE |9.235|8.551|
| Full98 sides: retained-player MAE |6.629|6.807|
| Full98 sides: total rotation error |135.633|137.288|
| Actual minutes represented by predicted lineup identities |28.32%|27.58%|

The exact98-side/the earlier analysis test intersection is36 sides/18 trades/4 broader components. Earlier validation intersects all50 original validation sides; the separate full pre2023 population has62 sides. Departure sensitivity keeps27 test sides/17 events. Shared-game/component intervals are reported where supported; test intervals remain withheld with4 components. Season and leave-one-event results remain in the notebook; historical outcomes are repeatedly examined.

S1_role improves8/12 primary composition MAEs on the same59 supported sides, while pooled3P%,TS,defensive rebounding and scoring concentration worsen. MeanBPM remains sparse(N3). Exact-core exposure decreases4.64%?3.98% and rotationTV worsens. All98 targets are achievable for all three methods (no material constrained case exists in this cohort); requested and achieved values remain separate outputs, with the existing closest-feasible warning path preserved. Three actual examples are shown; no constraint case is fabricated.

Frozen adoption gates fail: earlier incomingMAE improves only2.2% versus required5%, and earlier total rotation error deteriorates2.1% versus the prespecified2% material-loss limit. Test gains and the composition majority do not override these failures. Coverage and rotation feasibility are preserved; exact lineup overlap is secondary. S1_role is optional, not a new preferred method. Both independent backends and preferred-method consistency across direct/integrated APIs are verified from fresh processes. Original65/130/36 M0 decisions and S0/S2_role benchmarks reproduce. Financial/legal feasibility and causal effects remain unassessed. No further experiment follows the earlier analysis.


## Previous README preserved

# NBA one-for-one trade recommendation and rotation simulation

Two independently callable Python backends identify preliminary basketball exchanges and describe their rotation/composition consequences. The final application supports **one player exchanged for one player**. Expanded historical packages are retained for research/training, with no multi-player generator or simulator.

- **Model 1:** original M0 BPM-plus-needs screening in `trade_assessment.py`.
- **Model 2:** S2_role historical-role simulation in `lineup_simulator.py`.
- **the earlier analysis decision:** keep both methods. Learned minutes estimators showed some test gains but failed the fixed earlier-validation adoption gates; S3_learned is not implemented or loaded.

Outputs are exploratory screening and personnel-composition scenarios. They are not calibrated probabilities of improvement, predicted NetRtg gains, causal trade effects, chemistry forecasts or exact coaching decisions. **Financial/legal feasibility, salaries and CBA compliance are not assessed.** B2 remains a separately evaluated team forecasting research reference; successful-team configuration benchmarking is optional descriptive scouting, not a recommendation input.

## Standalone use

Run from the existing project root, using its existing Python environment and data. From another location, provide `root=` pointing to that project and make its package importable. Neither backend executes the research notebook.

```python
from nba_trade_recommender.trade_assessment import TradeAssessmentEngine

engine = TradeAssessmentEngine(as_of_date="2017-02-13")
team_candidates = engine.generate_trades(team="DEN", top_n=20)
player_candidates = engine.generate_trades(
    team="DEN", outgoing_player="Jusuf Nurkic", top_n=20
)
assessment = engine.assess_trade(
    team_a="DEN", player_a="Jusuf Nurkic",
    team_b="POR", player_b="Mason Plumlee", include_lineups=True
)
```

Names or validated native NBA IDs are accepted. Candidate ordering remains needs alignment, BPM difference and deterministic IDs, with separate counterparty assessment. Candidate rosters use observed pre-date rotations/movements, not an exhaustive contractual roster. `include_lineups=True` now uses the same preferred method as direct Model 2 calls; M0 screening values and ordering are unchanged.

```python
from nba_trade_recommender.lineup_simulator import LineupSimulator

simulator = LineupSimulator(as_of_date="2017-02-13")
result = simulator.simulate_trade(
    team_a="DEN", player_a="Jusuf Nurkic",
    team_b="POR", player_b="Mason Plumlee", method="preferred"
)
for side in result["sides"]:
    if side["status"] == "supported":
        print(side["rotation_allocation_changes"])
        print(side["expected_incoming_minutes"], side["achieved_incoming_minutes"])
        print(side["attributes"])
    print(side["warnings"])
```

`preferred` currently resolves to **S2_role**. Explicit `method="S0"`/`"fixed_rotation"` and `"S2_role"` are benchmarks; S1/S2 remain optional descriptive sensitivities; `method="S1_role"` exposes incoming previous-role minutes with the same role-compatible allocation as S2_role. Omitting `method` preserves the original S0 interface/response. Existing `simulate_trade_scenario(..., scenario="S2_role")` and `simulate_scenarios(...)` remain available. No learned parameters or serialized model files are required; `model_training_vintage` is `None` for these unfitted scenarios.

Named results contain assessment date, requested/resolved method, actual fallback method, original/simulated player minutes, allocation changes, unconstrained target and achieved incoming minutes, before/after lineups, frozen profiles,40 paper-derived attributes, coverage/missingness and warnings. Unsupported histories return explicit availability/fallback information. Targets that cannot be achieved under valid substitutions return the closest feasible allocation with a warning. No post-trade rotation is used to allocate minutes.

## Frozen methodologies

**M0:** incoming-minus-outgoing immediate-prior completed-season BPM>=0 and mean signed individual alignment across defined weak categories>0, retaining existing numerical tolerance. Weakness is below the pre-date league median on the existing preceding20-game team metric. Seven mappings remain unchanged: three-point volume/accuracy, scoring efficiency, assists, turnovers (lower is better), offensive and defensive rebounding. Current player box profiles require>=100 pre-date minutes; otherwise the immediately prior season requires>=50. BPM always comes from that prior completed season. Missing categories remain missing; an undefined alignment abstains. Bilateral assessments are separate.

**S2_role:** incoming target is the arithmetic mean of incoming source-team pre20 MPG and outgoing destination-team pre20 role. DNPs count as zero. Functional compatibility uses IQR-scaled three-point attempts, assists and offensive/defensive rebounds, with the existing nearest-half/minimum-two candidate rule. The original allocation algorithm preserves five distinct players per lineup, nonnegative durations,240 regulation-equivalent team player-minutes and<=48 per player. Overtime is normalized. Missing role information falls back explicitly to S0. Unknown composition attributes are retained; the existing90% coverage convention applies. Composition is calculated using frozen pre-date player profiles and does not predict future shooting/performance.

## Corrected historical evidence

M0:65 completed in-season swaps/130 sides,36 favorable. Raw improvement21/36(58.3%) versus65/130(50.0%) unconditional; adjusted19/36(52.8%) versus59/130(45.4%). Favorable mean raw/adjusted changes are+1.267/+0.932. These repeatedly examined, overlapping observations do not establish causal improvement or a calibrated recommendation model. Completion corrections, including the rescinded Bol/McGruder transaction, remain intact.

S0 and S2_role reproduce on the same49 trades/98 lineup-supported sides:

| Metric | S0 | S2_role |
| --- | ---: | ---: |
| Incoming MPG MAE |10.129|7.111|
| Incoming MPG RMSE |13.319|9.235|
| Retained-teammate MPG MAE |6.606|6.629|
| Total union-of-rosters allocation error |138.327|135.633|
| Mean player allocation MAE |7.126|6.979|
| Actual exposure on predicted lineup identities |28.72%|28.32%|

Overall allocation improves; retained-player error slightly worsens and exact lineup prediction does not improve. Future acquisitions missing from the simulated roster remain in validation errors. All12 primary composition MAEs improve against S0 on59 matched>=90%-coverage sides; absolute meanBPM has only3 evaluable sides. Three-point accuracy MAE is.693?.691 percentage points andTS.668?.661; offensive-rebound composition remains slightly worse than the no-change reference. All40 attribute-specific errors, direction, correlation and coverage remain in the notebook; incompatible units are never averaged.

## playing-time experiment

Existing corrected records yield678 incoming-player candidates;629 players/232 events meet complete source/destination history and same-season20-game outcome requirements. Targets include all20 destination games,151 genuine zero-minute observations and135 flagged later departures;20 possible same-day exit records have uncertain order. Departures are sensitivity flags, not inputs. The unchanged209/439 feature-ready and182/383 lineup-supported historical populations remain available. The minutes sample additionally permits32 players with missing priorBPM, with explicit missingness handling; no registry was expanded.

Mature pre-July-2023 training: T1 all one-for-one116 players/58events, T2 expanded437/163, T3 non-one-for-one321/105. The primary test preserves the original36 one-for-one players/18events/4broader components; all192 test players and the40-player expanded one-for-one subset are secondary. Tests preserve transaction groups, maturity and broader shared-game dependence.

| Estimator | Earlier validation MAE (N=50) | Primary test MAE (N=36) |
| --- | ---: | ---: |
| P0 outgoing role |8.104|12.242|
| P1 incoming previous role |6.084|6.183|
| P2 intermediate role |6.224|8.143|
| P3 simple ridge, T1 |6.360|6.590|
| P3 simple ridge, T2 |6.078|6.370|
| P3 simple ridge, T3 |5.887|6.275|
| P4 expanded ridge, T1 |6.534|7.442|
| P4 expanded ridge, T2 |6.260|7.487|
| P4 expanded ridge, T3 |6.891|7.546|

P3 uses source MPG and allocated compatible vacated MPG. P4 adds appearance, priorBPM, allocated outgoing opportunity, compatible retained minutes/relative quality and transaction counts. Opportunity is conserved across incoming players, age is omitted, missingness processing/scaling use training only, and ridge alpha=1 is fixed. Predictions are clipped to0?48; no primary learned prediction required clipping. Expanded test P4T1/T2/T3 required5/1/1 clips.

The earlier gate required>=5% MAE gain, no worse RMSE and wins in at least half adequately sized seasons. P3T3 gains5.4% but wins only2/5 seasons; P3T2 gains2.3% while winning3/5. No learned method qualifies. Later test gains cannot override this decision. **S3 was not integrated or evaluated as an adopted complete simulator.** P2 target errors in this table differ from achieved constrained S2_role allocations and from the full98-side7.111 MAE. Validated pre-lineup clocks reproduce the old P2 target exactly; remaining CSV/post-stint rounding is<=.00125MPG. Primary uncertainty intervals are withheld with only4 components.

## Data, dependencies and runtime

Use the existing environment: Python,NumPy,pandas,pyreadr and a parquet engine (pyarrow); SciPy supports retained adjustment/scouting helpers. Research execution additionally uses scikit-learn,IPython,nbformat and plotting dependencies. No network collection is performed.

Required external project paths remain outside this folder:

- `data collection/datasets/`: player/team game CSVs, player/team-season mapping and transaction CSVs; existing curated/additional verified swap files.
- `data collection/NBA_Player_Movement.json`.
- `.nba_preprocessing_cache/sources/`: `player_profiles/player_master_YYYY.rds`, `player_impact/impact_YYYY.rds`, `bref_advanced/bref_advanced_YYYY.rds`, schedule caches.
- `nba_trade_recommender/preprocessing/sources/`: retained lineup parquet files for2017?2026 and existing auxiliary sources.

Do not duplicate caches. Missing/unsupported histories remain flagged. The local game cache ends2026-04-12; default snapshot2026-04-13 is historical, not a live NBA roster. Use an explicit supported date.

Fresh independent processes verified both backends, bilateral assessment with lineups, team/outgoing-specific generation and deterministic ordering. On the2017 example, preferred simulation took14.17s cold including initialization and1.03s warm; these are local observations, not guarantees. Model1's43.76s measurement is a combined startup/multiple-generation/lineup smoke batch, not per-query latency. Both processes need local caches, not notebook state or model artifacts.

## Research and limitations

`historical_trade_evaluation.ipynb` preserves all earlier research and appends the five the earlier analysis tables, all errors/coverage, expanding seasons, departure sensitivities, clipping, integrity checks and three distinct rotation/profile/composition examples. Objects are retained as `incoming_minutes_results` when executed. Detailed unsuccessful experiments and previous README content are preserved in `research_summary.md`.

Paper-derived lineup attributes retain the earlier Martonosi/Gonzalez/Oshiro lineup work and acquisition/chemistry methodological references documented in that research summary. No further chemistry, recommendation fitting, successful-team blending, role clustering, optimization or multi-player final product was introduced. Availability, injuries, simultaneous transactions, nonrandom historical samples, source publication vintages and incomplete contractual rosters limit interpretation.25PASS/0FAIL/3NOT VERIFIED. **the earlier analysis remains preserved; the final the earlier analysis decision is documented below.**


## Final controlled simulator comparison

**Keep S2_role preferred; offer S1_role explicitly.** The existing S1 scenario used unrestricted redistribution, so the exact requested scenario was absent. S1_role now shares S2_role's allocation code, profiles, distances, priorities and constraints; only its incoming target changes from the mean of the two previous roles to the incoming player's previous source-team role. No fitted model, mixing parameter or additional data was introduced.

| Population / metric | S2_role | S1_role |
| --- | ---: | ---: |
| Earlier validation: achieved incoming MAE (50 sides/25 trades) |6.223|6.085|
| Earlier validation: total rotation error |135.861|138.695|
| Chronological test: incoming MAE (36 sides/18 trades) |8.143|6.183|
| Chronological test: total rotation error |139.284|139.730|
| Full98 sides: incoming MAE |7.111|6.058|
| Full98 sides: incoming RMSE |9.235|8.551|
| Full98 sides: retained-player MAE |6.629|6.807|
| Full98 sides: total rotation error |135.633|137.288|
| Actual minutes represented by predicted lineup identities |28.32%|27.58%|

The exact98-side/the earlier analysis test intersection is36 sides/18 trades/4 broader components. Earlier validation intersects all50 original validation sides; the separate full pre2023 population has62 sides. Departure sensitivity keeps27 test sides/17 events. Shared-game/component intervals are reported where supported; test intervals remain withheld with4 components. Season and leave-one-event results remain in the notebook; historical outcomes are repeatedly examined.

S1_role improves8/12 primary composition MAEs on the same59 supported sides, while pooled3P%,TS,defensive rebounding and scoring concentration worsen. MeanBPM remains sparse(N3). Exact-core exposure decreases4.64%?3.98% and rotationTV worsens. All98 targets are achievable for all three methods (no material constrained case exists in this cohort); requested and achieved values remain separate outputs, with the existing closest-feasible warning path preserved. Three actual examples are shown; no constraint case is fabricated.

Frozen adoption gates fail: earlier incomingMAE improves only2.2% versus required5%, and earlier total rotation error deteriorates2.1% versus the prespecified2% material-loss limit. Test gains and the composition majority do not override these failures. Coverage and rotation feasibility are preserved; exact lineup overlap is secondary. S1_role is optional, not a new preferred method. Both independent backends and preferred-method consistency across direct/integrated APIs are verified from fresh processes. Original65/130/36 M0 decisions and S0/S2_role benchmarks reproduce. Financial/legal feasibility and causal effects remain unassessed. No further experiment follows the earlier analysis.


## Code consolidation, interpretability and visual handoff

Final methodologies unchanged: original M0; S2_role preferred; S0 and S1_role explicit. Reformatted both backend modules with descriptive local names, public annotations and exposure constants. Added top_n=None for unlimited favorable generation while preserving default20 and old deterministic ordering. Added rank, defined-category coverage, addressed/worsened weaknesses, search funnel counts and assessment reasons. Required-data-root/RDS errors are actionable. A manually specified source team without current-season player appearances generates a warning rather than a claim about contractual membership; no M0 threshold or sign was changed. Existing research APIs were retained for compatibility instead of creating a larger package hierarchy. These are implementation judgments, not new statistical experiments.

Modified:trade_assessment.py,lineup_simulator.py,preprocessing/core.py,README.md,this research summary. Added:build_documentation.py,tests/test_backends.py,10 PNG figures inassets/figures. preprocessing/trades.py and the128-cell historical notebook remain unchanged. No source-data collection, duplicated dataset, fitted model, parameter search, frontend, API server, multi-player simulator/generator or finance/CBA logic.

Baseline established before refactor: original candidate top20 fingerprint c4c6ba2046f553356d3faf958feb0eea6733c022636e99b62b9c0bc75b2ff927. Dropping the new additive explanation columns reproduces that fingerprint exactly. Worked reciprocal Denver/Portland assessment remains BPMdifferences+4.4/-4.4,needsalignment+1/-1,favorableTrue/False. Relevant retained evaluation helpers reproduce all65 recorded original swaps/130 assessments/36 favorable,raw21/36 andadjusted19/36,plus the49-event/98-side S0/S2_role/S1_role allocation/composition comparison. No statistical models were fitted. The documentation generator reads only relevant preserved evaluation helpers, not every earlier experiment; production imports no notebook state.

Seven automated tests pass with NBA_INTEGRATION=1 (122.44seconds in the final complete run): tied league percentiles, turnover orientation, weakness/quality/abstention signs,49/50 prior exposure and99/100 current exposure boundaries, missing-root errors, pooled percentages/order statistics, invalid IDs/pairs, unlimited ordering, end-to-end recommendation-to-simulation, all three rotation constraints and preferred integration. Separate fresh-process runs pass independent simulator and Model1 preferred integration; standalone simulator measured20.08seconds including initialization in that run. All benchmark historical outputs reproduce within retained tolerances. Documentation build measured cold snapshot9.48seconds,unlimited team generation120.99seconds,warm preferred simulation2.14seconds. These are measurements,not SLA guarantees or evidence of a refactor speedup.

The worked date is2017-02-13,Denver. Actual team-wide funnel:6576 potential pairs,4044 with both quality values,2435 passing quality,2435 with defined needs,1319 passing both andreturned with top_n=None. Complete supported source/outgoing-player-specific and selected-candidate examples were executed. Ten figures teach screening,skills,role distances,all player minutes,top lineups,pooled/order statistics,error metrics,real predictions,composition accuracy and the distinction between correct individual minutes and correct lineup identities. Actual gate pass/failure examples are sourced from retained historical records with finite BPM/alignment. Hypothetical educational examples are explicitly labeled. Mathematical labels use ASCII-safe expressions after correcting Windows-shell character substitution. All ten relative image links are verified and main figures visually inspected.

PASS:automated/fresh execution,old ordering/core scores,historical M0 and simulator regressions,unchanged notebook/source data,working relative images and reproducible figure-generation code. NOT VERIFIED:independent prospective prediction,causal trade effects,complete contractual rosters/injury availability/historical publication vintages,and financial/legal feasibility. Four-component chronological results do not support definitive intervals. Historical outcomes have repeatedly been examined. Production-quality implementation does not mean validated predictive accuracy or operational readiness for live transactions. The local snapshot remains historical. Stop after the earlier analysis handoff.
