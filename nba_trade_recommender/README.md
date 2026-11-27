# NBA one-for-one trade screening and rotation simulation

Teams need different skills. Acquiring talent need not address a weakness, and a trade redistributes playing time. Model 1 identifies pairs worth investigating; Model 2 describes their personnel rotation. M0 is an empirically evaluated screening heuristic, not a causal or probabilistic trade-impact model. S2_role stays preferred; S0 and S1_role remain alternatives. Financial/legal and CBA feasibility are unassessed.

## Quick start: input a team, then select a recommendation

Historical snapshot: **Denver, February 13, 2017**. Run from the existing data root, or pass its absolute root and make the package importable. Neither backend needs notebook state.

```python
import sys
if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")
from pathlib import Path
from nba_trade_recommender.trade_assessment import TradeAssessmentEngine
from nba_trade_recommender.lineup_simulator import LineupSimulator
engine = TradeAssessmentEngine(as_of_date='2017-02-13', root=Path.cwd())
needs = engine.team_needs('DEN')
profile = engine.player_profile('Jusuf Nurkic')
recommendations = engine.generate_trades('DEN', top_n=None)
print(recommendations['search_counts'])
print(recommendations['candidates'].head())
restricted = engine.generate_trades('DEN', outgoing_player='Jusuf Nurkic', top_n=None)
if recommendations['candidates'].empty:
    raise RuntimeError('No supported favorable pairs')
selected = recommendations['candidates'].iloc[0]
args = (selected.team_id, selected.outgoing_id, selected.other_team_id, selected.incoming_id)
assessment = engine.assess_trade(*args)
print(assessment['category_comparisons'])
simulator = LineupSimulator(engine=engine)
simulation = simulator.simulate_trade(*args, method='preferred')
for side in simulation['sides']:
    if side['status'] == 'supported':
        print(side['rotation_allocation_changes'])
        print(side['expected_incoming_minutes'], side['achieved_incoming_minutes'])
        print(side['before_lineups'], side['after_lineups'])
        print(side['attributes'])
    print(side['warnings'])
alternatives = {m: simulator.simulate_trade(*args, method=m) for m in ['S0','S2_role','S1_role']}
```

Executed preview: **1319 favorable pairs**; outgoing-specific search returns 281. Top_n defaults 20; None returns every favorable pair. Quality availability counts both known prior BPMs, not complete skills. Defined-weak-category coverage is not a probability. Counterparty favorability is separate.

|   rank | outgoing_player   | incoming_player   |   other_team_id |   outgoing_bpm |   incoming_bpm |   bpm_difference |   needs_alignment | addressed_weaknesses   | worsened_weaknesses   | counterparty_favorable   | data_coverage                         |
|-------:|:------------------|:------------------|----------------:|---------------:|---------------:|-----------------:|------------------:|:-----------------------|:----------------------|:-------------------------|:--------------------------------------|
|      1 | Emmanuel Mudiay   | Stephen Curry     |      1610612744 |         -4.200 |         11.900 |           16.100 |             1.000 | ('ball_security', )     | ()                    | False                    | 1/7 defined weak-category comparisons |
|      2 | Jusuf Nurkić      | Stephen Curry     |      1610612744 |         -2.900 |         11.900 |           14.800 |             1.000 | ('ball_security', )     | ()                    | False                    | 1/7 defined weak-category comparisons |
|      3 | Emmanuel Mudiay   | Kevin Durant      |      1610612744 |         -4.200 |          9.900 |           14.100 |             1.000 | ('ball_security', )     | ()                    | False                    | 1/7 defined weak-category comparisons |
|      4 | Emmanuel Mudiay   | Kawhi Leonard     |      1610612759 |         -4.200 |          9.100 |           13.300 |             1.000 | ('ball_security', )     | ()                    | False                    | 1/7 defined weak-category comparisons |
|      5 | Jusuf Nurkić      | Kevin Durant      |      1610612744 |         -2.900 |          9.900 |           12.800 |             1.000 | ('ball_security', )     | ()                    | False                    | 1/7 defined weak-category comparisons |

The generated selected pair is hypothetical. The continuous historical walkthrough below uses the real Nurkic-Plumlee exchange. Both illustrate basketball analysis, not legally executable deals.

## Data flow and time

```mermaid
flowchart LR
 A[Historical NBA caches] --> B[Pre-date profiles]
 B --> C[One-for-one M0 screening]
 C --> D[Choose candidate]
 D --> E[Role-compatible minutes]
 E --> F[Feasible lineup composition]
```

```mermaid
flowchart LR
 A[Prior completed season: BPM] --> B[Previous20 games: needs and roles]
 B --> C[Assessment date: exclude same-day games]
 C --> D[Next20 games: evaluation only]
```

Game logs supply performance/exposure, player-team tables map identities, movements support observed rosters, Basketball Reference supplies prior BPM, and validated stints supply lineup identities. Future outcomes are evaluation only. The cache ends April 12, 2026; default April 13 is historical, not live.

## Model 1: the Denver historical exchange

ORtg=100 * points/estimated possessions; DRtg uses opponent totals; NetRtg=ORtg - DRtg. Aggregate 20 games before forming rates. TS=PTS/[2(FGA+.44 FTA)]. Favorable-direction percentile=100 * (average rank - 0.5)/eligible teams; ties share ranks. Higher is stronger; turnovers reverse direction. Weakness is strictly percentile<50.

| metric                   |    raw |   percentile | weakness   |   benchmark_n |
|:-------------------------|-------:|-------------:|:-----------|--------------:|
| three_point_attempt_rate |  0.323 |       58.333 | False      |            30 |
| three_point_accuracy     |  0.381 |       68.333 | False      |            30 |
| ts                       |  0.577 |       81.667 | False      |            30 |
| assists_per100           | 26.853 |       95.000 | False      |            30 |
| offensive_rebound_pct    |  0.301 |       98.333 | False      |            30 |
| defensive_rebound_pct    |  0.783 |       81.667 | False      |            30 |
| turnovers_per100         | 14.075 |       28.333 | True       |            30 |

![Team profile, quality, signs and actual search funnel](assets/figures/screening.png)

Player box profiles use current strictly pre-date totals after 100 minutes; otherwise prior completed season requires 50. BPM always uses the immediately prior completed season with>=50 minutes. Missing values stay unknown. Denver receives Mason Plumlee for Jusuf Nurkic:quality difference+4.4, alignment+1, favorable. Portland: -4.4, -1, unfavorable. Quality is a gate, not predicted teamNetRtg.

| attribute            | statistic   |   outgoing |   incoming |   difference |   pretrade_percentile | weakness   |   signed_direction | used_in_alignment   |
|:---------------------|:------------|-----------:|-----------:|-------------:|----------------------:|:-----------|-------------------:|:--------------------|
| shooting_volume      | fg3a36      |      0.000 |      0.119 |        0.119 |                58.333 | False      |              1.000 | False               |
| shooting_accuracy    | FG3_PCT     |    nan     |      0.000 |      nan     |                68.333 | False      |            nan     | False               |
| scoring_efficiency   | TS          |      0.515 |      0.552 |        0.037 |                81.667 | False      |              1.000 | False               |
| playmaking           | ast36       |      2.675 |      5.083 |        2.407 |                95.000 | False      |              1.000 | False               |
| ball_security        | tov36       |      3.612 |      2.090 |       -1.522 |                28.333 | True       |              1.000 | True                |
| offensive_rebounding | oreb 36      |      3.969 |      2.850 |       -1.119 |                98.333 | False      |             -1.000 | False               |
| defensive_rebounding | dreb 36      |      7.625 |      7.410 |       -0.215 |                81.667 | False      |             -1.000 | False               |

![Native-unit comparisons on separate scales](assets/figures/skills.png)

For defined weak categories, contribution=sign(direction * (incoming - outgoing)). The seven mappings cover 3PA volume, 3P accuracy, TS, assists, turnovers, offensive and defensive rebounds. Turnovers have direction -1. Ties within 1e-10 contribute 0; nonweak/missing categories are excluded. Alignment=mean included signs; none defined means abstention. Favorable requires BPM difference>=-1e-10 andalignment>1e-10. This measures direction, not magnitude.

|    team_id |   incoming_bpm |   outgoing_bpm |   bpm_difference |   needs_alignment |   defined_weak_categories | favorable   | reason                            |
|-----------:|---------------:|---------------:|-----------------:|------------------:|--------------------------:|:------------|:----------------------------------|
| 1610612743 |          1.500 |         -2.900 |            4.400 |             1.000 |                         1 | True        | Both quality and needs gates pass |
| 1610612757 |         -2.900 |          1.500 |           -4.400 |            -1.000 |                         3 | False       | Quality gate fails                |

### Team-wide search

Observed pre20 players are filtered by latest earlier team appearance and known movements, not verified contracts. Enumerate own/opponent pairs, require available BPM, apply quality then defined-needs gates, rank by alignment/BPMdifference/native IDs. No finance or bilateral-benefit filter. Counts reconcile availability and filtering; needs missingness is assessed after quality.

|   potential_pairs |   quality_available |   quality_gate_pass |   needs_defined |   favorable |   returned |
|------------------:|--------------------:|--------------------:|----------------:|------------:|-----------:|
|          6576.000 |            4044.000 |            2435.000 |        2435.000 |    1319.000 |   1319.000 |

```mermaid
flowchart LR
 A[Team/date] --> B[Observed outgoing/incoming players]
 B --> C[All pairs]
 C --> D[Available priorBPM]
 D --> E[Nonnegative quality difference]
 E --> F[Positive defined alignment]
 F --> G[Rank all favorable pairs]
 G --> H[Select and simulate]
```

## Model 2: a 240-minute rotation budget

Five players * 48 minutes=240. Source MPG=48 * player minutes/summed 20-game court minutes, including DNP zeros and overtime normalization. First replace outgoing in affected lineups. S0 requests outgoing exposure; S2_role requests mean incoming/outgoing previous MPG; S1_role requests incoming previous MPG. These are deterministic scenarios, not fitted models.

| method   |   requested |   achieved |   source_MPG |
|:---------|------------:|-----------:|-------------:|
| S0       |      10.769 |     10.769 |       28.783 |
| S2_role  |      19.776 |     19.776 |       28.783 |
| S1_role  |      28.783 |     28.783 |       28.783 |

![All minutes, changes, distances and role assumptions](assets/figures/rotation.png)

![Most-used lineups are only part of the rotation](assets/figures/lineups.png)

Compatibility=Euclidean distance in 3PA, assists, offensive/defensive rebounds per 36, divided by pre-date observed-player IQRs. Smaller is closer. Reference incoming when adding its minutes, outgoing when reducing.

Retain nearest half of known candidates, minimum 2; ties prefer more existing minutes then ID. Iterate preserved lineup pieces, split exposure through valid substitutions until target or feasible limit. This is not chemistry clustering or optimization.

Five distinct players, nonnegative durations, each<=48, total 240, outgoing absent. Unattainable targets return closest feasible allocations and warnings; missing history/reference/scales fall back to S0. No 98-side historical case had a material constraint; none is fabricated.

### Distributions and 40 composition attributes

Order-statistic ideas come from Martonosi, Gonzalez, Oshiro's [Predicting Elite NBA Lineups Using Individual Player Order Statistics](https://arxiv.org/html/2303.04963v1). Our personnel scenarios do not claim successful future-lineup classification. Equal means can hide concentrated responsibility.

![Clearly hypothetical educational examples](assets/figures/education.png)

Pooled 3P%=sum(3PA36 * 3P%)/sum(3PA36); pooled TS=sum(PTS36)/sum(36 * TSdenominator/source minutes). Weight attempts, not percentages equally. Scoring HHI=sum(PTS36**2)/sum(PTS36)**2 is scoring concentration, not true usage. Rotation attribute=sum(exposure * attribute)/finite exposure. Coverage is original exposure with known values; absolute/identified-change coverage differ. Unknown unchanged terms can cancel in some changes without supplying missing absolute levels. Keep 90% flags.

![Worked composition, separate native scales](assets/figures/composition.png)

All 40 attributes: 17 means(points, 3PA, assists, turnovers, offensive/defensive rebounds, steals, blocks per 36; 3PA/FGA; TS; PMM; RAPM; offensive/defensive RAPM; BPM; offensive/defensive BPM); 10 ascending ranks(3PA/FGA, assists 36 ranks 1-5); 3 pooled rates(3P%, 3PA/FGA, TS); 2 concentrations(scoring/assist HHI); 2 population SDs(3PA36, assists 36); 2 scoring extrema(min/max PTS36); 1 population covariance(assists 36, 3PA36); 3 attemptflags(known zero count, 1-49 attempt count, >=2 zero indicator). Units follow native rates/fractions, rate-products, counters/boolean. Undefined inputs propagate except identified zero-volume contributions.

## Validation: capability and limits

One table consolidates the final M0 screening rule, preferred `S2_role` simulator, optional `S1_role` simulator and separate B2 research reference. `S0` is the original fixed-rotation simulator. All values below come from retained evaluation outputs; no models were refitted.

**Populations and timing.** The recommender uses **65 completed in-season one-for-one trades / 130 team sides / 36 favorable assessments**, excluding the rescinded Bol-McGruder exchange. Simulator comparisons use the same **49 trades / 98 sides / 17 dependency components** for all three methods. Primary composition rows use **59 identical evaluable sides per attribute**, with finite levels and changes and at least 90% exposure coverage; sparse BPM has only three. Player profiles freeze before each trade. Outcomes use strict same-season 20-game before/after windows. The chronological cutoff is **July 1, 2023**, with earlier training labels required to mature before it. Earlier-validation and test subsets are reported separately, not pooled as independent tests.

**Reading the table.** Lower error is better; higher coverage, correlation and R-squared is better. MAE is the average absolute mistake; RMSE penalizes large mistakes more heavily. Bias is mean(predicted - actual), so positive values indicate overestimation. R-squared is 1 minus squared prediction error divided by squared deviations from the observed test mean; negative values are worse than that constant-mean reference. Pearson correlation measures linear association, not error magnitude. Total allocation error sums absolute MPG errors across the union of predicted and observed players, then averages over sides; it is not unique minutes reassigned. Composition MAE compares predicted and observed *changes* in personnel attributes using the same frozen player profiles, not realized future shooting. Attributes are calculated within five-player lineups, then exposure-weighted over the rotation. The no-change comparison predicts zero change in composition. Their incompatible units are never averaged.

**Comparisons and uncertainty.** Error reduction is `100 * (baseline - preferred) / baseline`; negative values indicate deterioration. Rate/coverage differences use percentage points (pp), and R-squared/correlation differences use their native scale. M0's baseline and nonfavorable columns describe subsets of the same eligible historical population, not alternative fitted models; the alternative column elsewhere is `S1_role`. M0 intervals are retained 95% component-bootstrap intervals (2,000 resamples), accounting for shared team-window outcomes. Chronological intervals are **unavailable**, not zero: only four broad components remain. Full-cohort simulator intervals are conditional historical comparisons.

| Model | Evaluation objective | Metric | Baseline | Preferred model | Alternative model | Improvement over baseline | Sample size | Interpretation |
|---|---|---|---|---|---|---|---|---|
| **Model 1: Trade recommendation** | Raw post-trade improvement | Positive NetRtg change rate ↑ | All: 50.0% | M0: 58.3% (21/36); CI [41.9, 74.4]% | Nonfavorable: 46.8% | +8.3 pp; CI [-6.0, 23.4] pp | 65 trades / 130 sides; 36 favorable | Association; advantage interval includes zero |
|  | Opponent/venue-adjusted post-trade improvement | Positive NetRtg change rate ↑ | All: 45.4% | M0: 52.8% (19/36); CI [35.3, 69.7]% | Nonfavorable: 42.6% | +7.4 pp; CI [-7.9, 23.1] pp | 65 trades / 130 sides; 36 favorable | Association; advantage interval includes zero |
|  | Raw observed team change | Mean NetRtg change ↑ (points/100 possessions) | All: +0.057 | M0: +1.267; CI [-0.268, 2.827] | Nonfavorable: -0.406 | +1.210 vs all; +1.673 vs nonfavorable (CI [-0.214, 3.583]) | 36 favorable / 94 nonfavorable | Mean differences are not causal trade effects |
|  | Adjusted observed team change | Mean NetRtg change ↑ (points/100 possessions) | All: -0.242 | M0: +0.932; CI [-0.459, 2.326] | Nonfavorable: -0.692 | +1.174 vs all; +1.623 vs nonfavorable (CI [-0.125, 3.417]) | 36 favorable / 94 nonfavorable | Mean differences are not causal trade effects |
|  | How often M0 favors a side | Recommendation coverage (descriptive) | 130 eligible sides | 36/130 = 27.7%; CI [21.2, 34.3]% | 94 not favorable; includes 4 abstentions | Not an accuracy gain | 65 trades / 130 sides | Coverage is selectivity, not probability of success |
|  | Raw improvement after chronological cutoff | Positive NetRtg change rate ↑ | All test sides: 50.0% | M0: 45.5% (5/11) | Nonfavorable: 52.0% | -4.5 pp | 18 trades / 36 sides; 11 favorable | Weaker result; CI unavailable with only 4 components |
|  | Adjusted improvement after chronological cutoff | Positive NetRtg change rate ↑ | All test sides: 47.2% | M0: 36.4% (4/11) | Nonfavorable: 52.0% | -10.9 pp | 18 trades / 36 sides; 11 favorable | Weaker result; CI unavailable with only 4 components |
| **Model 2: Player playing-time prediction** | Incoming player's next-20-game MPG | MAE ↓ (MPG) | S0: 10.1286 | S2_role: 7.1110 | S1_role: 6.0580 | +29.79% | 98 matched sides / 49 trades | S1 gain vs preferred: 1.053; 95% CI [-0.403, 2.518] MPG |
|  | Incoming player's next-20-game MPG | RMSE ↓ (MPG) | S0: 13.3187 | S2_role: 9.2352 | S1_role: 8.5506 | +30.66% | 98 matched sides / 49 trades | Lower incoming-player error |
|  | Incoming player's next-20-game MPG | Median absolute error ↓ (MPG) | S0: 8.2153 | S2_role: 5.4415 | S1_role: 3.9205 | +33.76% | 98 matched sides / 49 trades | Lower incoming-player error |
|  | Incoming player's next-20-game MPG | Prediction bias (zero best) (MPG) | S0: 0.3141 | S2_role: 0.3141 | S1_role: 0.3141 | Signed diagnostic; no error reduction claimed | 98 matched sides / 49 trades | Positive bias means overestimated minutes |
|  | Incoming MPG: earlier validation | MAE ↓ (MPG) | S0: 8.1039 | S2_role: 6.2234 | S1_role: 6.0845 | +23.20% | 50 sides / 25 trades / 11 components | S1 misses the 5% MAE adoption gate |
|  | Incoming MPG: earlier validation | RMSE ↓ (MPG) | S0: 11.4603 | S2_role: 8.5072 | S1_role: 9.0046 | +25.77% | 50 sides / 25 trades / 11 components | S1 misses the 5% MAE adoption gate |
|  | Incoming MPG: chronological test | MAE ↓ (MPG) | S0: 12.2422 | S2_role: 8.1428 | S1_role: 6.1827 | +33.49% | 36 sides / 18 trades / 4 components | Test uncertainty unavailable with 4 components |
|  | Incoming MPG: chronological test | RMSE ↓ (MPG) | S0: 14.7247 | S2_role: 10.2014 | S1_role: 8.2527 | +30.72% | 36 sides / 18 trades / 4 components | Test uncertainty unavailable with 4 components |
| **Model 2: Overall rotation prediction** | Retained-player MPG | MAE ↓ (MPG) | S0: 6.6058 | S2_role: 6.6292 | S1_role: 6.8066 | -0.35% | 98 matched sides / 49 trades | Slight deterioration |
|  | Union of predicted and actual players | Total allocation error ↓ (sum absolute MPG errors) | S0: 138.3273 | S2_role: 135.6334 | S1_role: 137.2875 | +1.95% | 98 matched sides / 49 trades | Modest overall gain; S1 worsens versus preferred |
|  | Average per-player allocation error within each side | Mean player allocation MAE ↓ (MPG) | S0: 7.1263 | S2_role: 6.9794 | S1_role: 7.0949 | +2.06% | 98 matched sides / 49 trades | Union-player MAE, then averaged over sides |
|  | All player-minute allocations | Pooled player Pearson correlation ↑ | S0: 0.5871 | S2_role: 0.6005 | S1_role: 0.5957 | +0.0134 | 98 sides; pooled player records | Association, not lineup identity accuracy |
|  | Predict actual five-player combinations | Actual lineup identity coverage ↑ | S0: 28.72% | S2_role: 28.32% | S1_role: 27.58% | -0.40 pp | 98 matched sides / 49 trades | Actual minutes on simulated identities; coverage worsens |
|  | Predict actual five-player combinations | Exact four-teammate replacement coverage ↑ | S0: 5.11% | S2_role: 4.64% | S1_role: 3.98% | -0.47 pp | 98 matched sides / 49 trades | Coverage worsens; exact-core restricts original affected identities |
|  | Distribution of exposure across lineup identities | Lineup total-variation distance ↓ (0-1) | S0: 0.85831 | S2_role: 0.86015 | S1_role: 0.86358 | -0.21% | 98 matched sides / 49 trades | Half the summed absolute lineup-share difference; worsens |
|  | Total allocation: earlier validation | Total allocation error ↓ (sum absolute MPG errors) | S0: 137.4923 | S2_role: 135.8608 | S1_role: 138.6951 | +1.19% | 50 matched sides | S1 worsens 2.09% vs preferred; fails 2% loss limit |
|  | Total allocation: chronological test | Total allocation error ↓ (sum absolute MPG errors) | S0: 143.4788 | S2_role: 139.2840 | S1_role: 139.7303 | +2.92% | 36 matched sides | S1 worsens vs preferred; only 4 components |
| **Model 2: Lineup composition prediction** | Mean player three-point attempts/36 | `mean_fg3a36` MAE ↓ (3PA/36) | S0: 0.27036 | S2_role: 0.25435 | S1_role: 0.24605 | +5.92% | 59 matched sides; >=90% coverage | No-change MAE: 0.26802 |
|  | Attempt-weighted pooled three-point accuracy | `lineup_three_point_pct` MAE ↓ (pp) | S0: 0.69326 | S2_role: 0.69115 | S1_role: 0.69899 | +0.30% | 59 matched sides; >=90% coverage | No-change MAE: 0.79253 |
|  | Pooled points / pooled true-shooting denominator | `lineup_ts` MAE ↓ (pp) | S0: 0.66757 | S2_role: 0.66055 | S1_role: 0.67694 | +1.05% | 59 matched sides; >=90% coverage | No-change MAE: 0.74111 |
|  | Mean player assists/36 | `mean_ast36` MAE ↓ (assists/36) | S0: 0.21608 | S2_role: 0.20359 | S1_role: 0.19169 | +5.78% | 59 matched sides; >=90% coverage | No-change MAE: 0.22433 |
|  | Mean player turnovers/36 | `mean_tov36` MAE ↓ (turnovers/36) | S0: 0.08107 | S2_role: 0.07625 | S1_role: 0.07576 | +5.94% | 59 matched sides; >=90% coverage | No-change MAE: 0.09099 |
|  | Mean player offensive rebounds/36 | `mean_oreb36` MAE ↓ (rebounds/36) | S0: 0.12017 | S2_role: 0.11646 | S1_role: 0.11627 | +3.08% | 59 matched sides; >=90% coverage | No-change MAE: 0.11420; S2 worse than no change |
|  | Mean player defensive rebounds/36 | `mean_dreb36` MAE ↓ (rebounds/36) | S0: 0.18583 | S2_role: 0.18095 | S1_role: 0.18344 | +2.62% | 59 matched sides; >=90% coverage | No-change MAE: 0.19641 |
|  | sum(PTS36 squared) / squared sum(PTS36) | `scoring_hhi` MAE ↓ (HHI, unitless) | S0: 0.002249 | S2_role: 0.002131 | S1_role: 0.002180 | +5.24% | 59 matched sides; >=90% coverage | No-change MAE: 0.002273 |
|  | Lowest player 3PA/FGA among five players | `THREE_PAR_rank1` MAE ↓ (pp) | S0: 3.06633 | S2_role: 2.86160 | S1_role: 2.80448 | +6.68% | 59 matched sides; >=90% coverage | No-change MAE: 2.98928 |
|  | Highest player 3PA/FGA among five players | `THREE_PAR_rank5` MAE ↓ (pp) | S0: 2.56414 | S2_role: 2.34604 | S1_role: 2.20607 | +8.51% | 59 matched sides; >=90% coverage | No-change MAE: 2.96281 |
|  | Lowest player assists/36 among five players | `ast36_rank1` MAE ↓ (assists/36) | S0: 0.15125 | S2_role: 0.13834 | S1_role: 0.12610 | +8.54% | 59 matched sides; >=90% coverage | No-change MAE: 0.15104 |
|  | Highest player assists/36 among five players | `ast36_rank5` MAE ↓ (assists/36) | S0: 0.48856 | S2_role: 0.47006 | S1_role: 0.46457 | +3.79% | 59 matched sides; >=90% coverage | No-change MAE: 0.53093 |
|  | Mean player BPM (separate sparse comparison) | `mean_BPM` MAE ↓ (BPM points) | S0: 0.39317 | S2_role: 0.39188 | S1_role: 0.39151 | +0.33% | 3 matched sides; >=90% coverage | No-change MAE: 0.65759; too sparse to generalize |
| **Separate team forecasting reference** | Next-20-game adjusted team NetRtg | MAE (lower) (NetRtg points) | Persistence: 3.3154 | B2: 2.5337 | Not applicable | +23.58% | 103 training / 27 test windows | Supplementary stable-window research; not a trade score |
|  | Next-20-game adjusted team NetRtg | RMSE (lower) (NetRtg points) | Persistence: 4.1158 | B2: 3.0582 | Not applicable | +25.70% | 103 training / 27 test windows | Supplementary stable-window research; not a trade score |
|  | Next-20-game adjusted team NetRtg | R2 (higher) | Persistence: 0.3914 | B2: 0.6640 | Not applicable | +0.2726 R-squared | 103 training / 27 test windows | Supplementary stable-window research; not a trade score |
|  | Next-20-game raw team NetRtg | MAE (lower) (NetRtg points) | Persistence: 3.9953 | B2: 2.9838 | Not applicable | +25.32% | 103 training / 27 test windows | Supplementary stable-window research; not a trade score |
|  | Next-20-game raw team NetRtg | RMSE (lower) (NetRtg points) | Persistence: 4.7397 | B2: 3.4569 | Not applicable | +27.07% | 103 training / 27 test windows | Supplementary stable-window research; not a trade score |
|  | Next-20-game raw team NetRtg | R2 (higher) | Persistence: 0.2826 | B2: 0.6184 | Not applicable | +0.3358 R-squared | 103 training / 27 test windows | Supplementary stable-window research; not a trade score |

**Interpretation.** M0 has a modest positive historical association: favorable assessments outperform unconditional and nonfavorable averages, but the uncertainty intervals include no advantage. The weaker chronological results do not establish reliable future or causal trade improvement. `S2_role` substantially reduces incoming-player MAE/RMSE versus `S0` (29.8%/30.7%); overall allocation improvements are modest (1.95% total error, 2.06% mean player MAE), while retained-player error and exact lineup coverage worsen slightly. All 12 primary composition errors fall versus `S0`, but offensive-rebounding error remains worse than predicting no change.

`S1_role` improves incoming-player errors further, but its earlier-validation MAE gain over `S2_role` is only 2.2%, below the frozen 5% adoption gate, and its earlier total allocation error worsens 2.09%, exceeding the 2% loss limit. It also worsens retained-player accuracy and lineup identity coverage. Therefore **retain `S2_role`; keep `S1_role` optional**. The incoming-player gain's full-cohort paired interval includes zero. No side in the common cohort required a material target constraint or fallback; the maximum target/achieved discrepancy is numerical precision (2.14e-14 MPG), so historical material-constraint behavior is unverified.

B2 is a separately selected fixed-ridge team-history forecast (recent, season-to-date and trajectory information), evaluated on recorded-stable windows: 103 training and 27 test observations. Its 22 nominal test components collapse to only three broader shared-game components; broader shared-game and season intervals were withheld, while conditional component intervals remain in the notebook. It is **not part of M0 or a causal trade-impact predictor**, and selecting windows with no recorded personnel moves does not establish transport to trade teams. Nonrandom transactions, shared games, other roster changes, source vintages and repeated examination mean none of these results provides independent prospective or causal validation.

**Evidence and recoverability.** Values are read from the saved corrected screening, simulator and team-forecast records in [the historical evaluation notebook](historical_trade_evaluation.ipynb), cross-checked against the prior final simulator output and [research summary](research_summary.md). The alternative's mean player-allocation MAE, **7.0949 MPG**, is recovered from its saved four-decimal display; greater precision is unavailable. No requested point estimate is missing. Chronological uncertainty intervals and independent prospective/causal validation remain unavailable; no new intervals or experiments were calculated.

![Retained prediction diagnostics: signed errors and observed outcomes](assets/figures/predictions.png)


## Interfaces, data and regeneration

`generate_trades(team,outgoing_player=None,top_n=20)` returns candidates/search_counts; None=all. `team_needs` returns a DataFrame;`player_profile` dictionary. `assess_trade` returns reciprocal sides, category comparisons, reasons, warnings and optional preferred lineups. Simulator supportsS0/fixed_rotation, S2_role/preferred, S1_role; legacyS1/S2 remain research. Omitting a method preserves S0.

Named outputs includeoriginal_minutes, simulated_minutes, rotation_allocation_changes, before_lineups, after_lineups, profiles, attributes, missingness, target/achieved values andactual fallback method. No fitted artifact is required. Unknown/ambiguous IDs, same-team/duplicate-player pairs, invalid limits/methods raise ValueError.

Unsupported dates/history useSnapshotUnavailable; missing files raise actionable FileNotFoundError. Manual assignments do not verify contracts; generation uses conservative observed rosters.

Dependencies:Python 3.10+, NumPy, pandas, pyreadr, pyarrow; SciPy for retained adjustment/scouting. Documentation:Matplotlib, IPython, nbformat, tabulate; research fitting:scikit-learn only. Existing paths:`data collection/datasets/` game/player-team/mapping/trade CSVs;`data collection/NBA_Player_Movement.json`;`.nba_preprocessing_cache/sources/` player_profiles, player_impact, bref_advanced, schedule RDSs;`preprocessing/sources/` lineup/auxiliaryparquets. Roots resolve from an explicit root or package ancestors, not personal Windows paths. No missing source is collected automatically.

Measured:cold initialization 9.48s, all favorable team generation 120.99s, warm preferred two-side simulation 2.14s. These are observations, not guarantees. Reuse engine/engine.at(date) shared data. Regenerate 10 figures/tables:`python nba_trade_recommender/build_documentation.py` from any working directory using an absolute scriptpath; several minutes of relevant deterministic validation, no fitted experiments. Unit tests:`python -m unittest discover -s nba_trade_recommender/tests -v`; NBA_INTEGRATION=1 enables cached historical tests. Production never executes the research notebook or documentation builder.

Limitations:small/nonrandom samples, shared outcomes, repeated examination, injuries, other transactions/coaching, publication vintages and incomplete contractual rosters. Personnel composition does not forecast realized shooting, NetRtg or chemistry. No financial/CBA legality, frontend, APIserver, multi-player final product, new fitted model or parameter search. Production-quality implementation is distinct from predictive validation. Detailed history remains in research_summary.md and the preserved notebook. Final workflow:team -> ranked pairs -> reciprocal explanation -> rotation scenarios -> coverage-aware interpretation.


## Additional worked checks

These three actual recorded historical exchanges demonstrate different M0 gate outcomes; they are explanatory examples, not newly selected models.

| case                        | date       |    team_id | outgoing        | incoming      |   BPM_difference |   alignment |
|:----------------------------|:-----------|-----------:|:----------------|:--------------|-----------------:|------------:|
| Both gates pass             | 2010-12-18 | 1610612764 | Gilbert Arenas  | Rashard Lewis |            0.100 |       0.600 |
| Needs passes; quality fails | 2011-02-23 | 1610612740 | Marcus Thornton | Carl Landry   |           -0.100 |       0.333 |
| Quality passes; needs fails | 2011-02-24 | 1610612756 | Goran Dragic    | Aaron Brooks  |            0.600 |       0.000 |

### Errors in basketball units

Illustrative MAE example (not historical):

| Player | Actual MPG | Predicted MPG | Absolute error |
|---|---:|---:|---:|
| A |30|26|4|
| B |20|24|4|
| C |10|12|2|

Mean absolute error=(4+4+2)/3=3.33 MPG. RMSE weights large misses:errors[2, 2, 2] and[0, 0, 6] both have MAE2 but RMSE2 versus 3.464. A prediction of25 for a zero-appearance player contributes 25 MPG error. PMM is observed plus/minus divided by player minutes, not a possession-based on/off estimate.

![Clearly hypothetical same-minute, different-lineup example](assets/figures/lineup_identity.png)

In both illustrative rotations A and B play 48 minutes, C-H each 24. All lineups differ. This explains why accurate player totals alone cannot guarantee accurate five-player identities.

### Developer integration

Production entrypoints are trade_assessment.py and lineup_simulator.py. Shared production helpers are root_path/read_rds/validated_lineup_source inpreprocessing/core.py and load_logs/player_information/box_skill_rates/annual_box_skill_rates/team_performance_benchmarks/frozen_individual_rule/lineup_attributes inpreprocessing/trades.py. Other helpers and experimental interfaces remain for research compatibility; they are not used to choose the default score or preferred method.

Structured dictionaries contain pandas tables and timestamps:use DataFrame.to_dict(orient="records") and Timestamp.isoformat() at a frontend boundary. No server or custom serialization framework is included.


### Project map

```text
trade_assessment.py              M0 snapshots, explanation and generation
lineup_simulator.py              standalone rotation/composition scenarios
preprocessing/core.py           cache paths and validated lineup extraction
preprocessing/trades.py         frozen statistics plus retained research helpers
build_documentation.py          reproducible figures and numerical README
tests/test_backends.py          arithmetic and cached historical regression
assets/figures/                 ten generated PNG figures
historical_trade_evaluation.ipynb / research_summary.md  preserved research
```

## Publication and local data

**Public release is blocked pending data-rights, history/privacy and software-license review.** No software license has been applied: the contributors must confirm ownership/authority and choose a license. Package licenses do not license this project's code or upstream sports data.

Install the production dependencies from the repository root with `python -m pip install -r requirements.txt`. For retained research notebooks and documentation, additionally use `python -m pip install -r requirements-research.txt`. Pins record the tested local environment; a clean isolated installation and other platforms have not been verified. Run tests with `python -B -m unittest discover -s nba_trade_recommender/tests -v`; set `NBA_INTEGRATION=1` to include cached-data integration checks.

**Data is not included in the publication candidate.** Keep the following paths locally, relative to the repository root:

```text
data collection/datasets/
  nba_player_games_2010_2026.csv
  nba_team_games_2010_2026.csv
  nba_player_stints_2010_2026.csv
  nba_player_team_seasons_2010_2026.csv
  nba_traded_players_2016_2026.csv
  nba_additional_verified_one_for_one_trades.csv
data collection/NBA_Player_Movement.json
.nba_preprocessing_cache/sources/
  players/ teams/ schedule/ player_profiles/ player_impact/ bref_advanced/
nba_trade_recommender/preprocessing/sources/
  lineup_stats_regular_2017.parquet ... lineup_stats_regular_2026.parquet
  leaguehustlestatsplayer_regular-season_totals_2016.parquet ... 2025.parquet
```

Acquire NBA game, roster and movement inputs from authorized NBA/SportsDataverse sources and prior-season advanced statistics from Basketball Reference subject to their terms. The existing `data collection/load_base_data_final.R` documents the loaders and output schemas; after obtaining permission and the movement snapshot, `source("data collection/load_base_data_final.R", encoding="UTF-8")` rebuilds its five core CSVs and RDS caches. It does **not** reconstruct the manually verified additional trade registry or the validated lineup/hustle Parquet snapshots.

Those exact inputs require an authorized provider or the existing local project snapshot. There is no verified public, one-command replacement for the complete historical snapshot. Production never silently downloads missing inputs.

A code-only clone cannot execute data-dependent examples or reproduce all findings until these inputs are supplied; saved aggregate validation outputs remain available for review.

Redistribution review: [SportsDataverse's NBA data repository license](https://github.com/sportsdataverse/hoopR-nba-data/blob/main/LICENSE.md) describes CC BY 4.0 for that repository, but the exact provenance/license of each cached NBA Stats, lineup, impact and movement snapshot has not been established. [NBA terms](https://www.nba.com/termsofuse) and [Sports Reference data-use rules](https://www.sports-reference.com/data_use.html) must be reviewed for the intended use. Public accessibility and hoopR's software license do not establish dataset redistribution rights. Mixed-source CSVs, raw movement records, RDS/Parquet caches and curated transaction extracts are therefore withheld pending permission, including derivatives containing prior-season BPM.

Publication clearance for embedded research tables/figures is also not yet established. Installed metadata identifies `pyreadr==0.5.9` as AGPL-3.0-or-later. Its compatibility and obligations must be reviewed before selecting this project's license or distribution approach.

Dependency licensing/notice obligations require a final review for the chosen distribution form; no dependency code is vendored here.

History remains a blocker: previously committed source datasets/model artifacts and personal Git author metadata are still present locally. Ignoring and untracking files does not erase earlier commits or Git LFS objects. Use a separately reviewed clean publication history or an explicitly authorized history cleanup before any push. No history was rewritten and no remote publication was performed during this audit.

The historical data cutoff is **April 12, 2026**. Basketball favorability is a preliminary heuristic; it does not establish practical trade feasibility. The simulator describes personnel/rotation scenarios. Neither assesses causal trade effects, financial feasibility, contracts or CBA legality.

Publication audit: all seven existing unit/integration tests passed under Python 3.10.9; the documented team-input Quick Start passed in a separate process. The global Anaconda environment fails `pip check` due to unrelated missing/conflicting packages, so isolated installation remains NOT VERIFIED. The current publication candidate is about 21.8 MB; its approximately 20 MB research notebook may be slow to render.

The local Git store is about 324 MB and contains a 152,299,247-byte historical blob, plus personal author/path references. These historical objects are not made safe by the current exclusions. Do not push this history as-is.

No remote changes were made.
Fresh deterministic replay reproduced the final 98-side allocation accuracy records. The composition verification stopped on attribute ordering before numerical comparison; full fresh composition reproduction remains NOT VERIFIED. The consolidated table matches retained outputs. No model behavior was changed to address that verification failure.
