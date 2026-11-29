# NBA trade recommendation system

## Project overview

**Model 1 identifies potentially beneficial one-for-one player trades. Model 2 scores and ranks those recommendations using projected player minutes and prior-season BPM.** Model 2 retains negative predicted quality changes: it is not a mandatory positive-direction filter. Recommendations that cannot be scored remain separately available with their reasons.

```mermaid
flowchart LR
 A[Team and historical date] --> B[Model 1: player quality and team needs]
 B --> C[Recommended one-for-one exchanges]
 C --> D[Model 2: projected minutes and BPM quality]
 D --> E[Ranked recommendations including negative changes]
 D --> F[Unscorable recommendations with reasons]
```

The historical snapshot ends **April 12, 2026**. This is a historical basketball-analysis backend, not a live roster service. Neither model assesses contracts, salaries, financial feasibility, CBA legality or the other team's willingness to accept a trade. Quality indices and observational validation do not establish causal trade effects or guaranteed net-rating gains.

## Model 1 methodology

A team receives a recommendation when both conditions hold:

1. **Incoming BPM minus outgoing BPM >= -1.5.**
2. **Overall needs alignment >= 0.**

The numerical tolerance is `1e-10`. Missing required BPM or undefined alignment produces an **abstention**, rather than a favorable or unfavorable assessment. Each team is assessed independently: the trading partner need not receive a favorable assessment.

![Model 1 inputs and two criteria](assets/figures/model_1_methodology.png)

### Player profiles and quality

BPM (Box Plus/Minus) is a box-score estimate of contribution per 100 possessions relative to a league-average player. It is sourced from the immediately preceding completed regular season, using validated NBA-player-ID mappings and at least 50 prior-season minutes. No current-season annual BPM or later-season information enters a recommendation.

Skill profiles use a player's pooled current-season statistics strictly before the assessment date when at least 100 minutes are available. Otherwise, they use the preceding completed season, requiring at least 50 minutes. Missing measurements remain unknown; they are not replaced by zero. The two players can have different profile sources, which are returned explicitly.

The BPM criterion permits up to 1.5 points of measured quality loss while requiring nonnegative alignment with team needs. A BPM difference is not a projected team net-rating change.

### Team deficiencies and needs alignment

Pool each team's preceding 20 regular-season games before calculating rates. Rank eligible teams in the same season and strictly before the assessment date. The favorable-direction percentile is `100 * (average rank - 0.5) / eligible teams`; ties receive the same percentile. A percentile strictly below 50 identifies a deficiency. Lower turnovers are better; the other six metrics favor higher values.

| Category | Team metric | Player comparison |
|---|---|---|
| Three-point volume | 3PA / FGA | 3PA per 36 minutes |
| Three-point accuracy | 3P% | 3P% |
| Scoring efficiency | TS% | TS% |
| Playmaking | Assists per 100 possessions | Assists per 36 minutes |
| Ball security | Turnovers per 100 possessions | Turnovers per 36 minutes |
| Offensive rebounding | OREB / (OREB + opponent DREB) | Offensive rebounds per 36 minutes |
| Defensive rebounding | DREB / (DREB + opponent OREB) | Defensive rebounds per 36 minutes |

For each defined deficient-category comparison, assign **+1** if the incoming player improves the statistic, **0** if equal within tolerance, or **-1** if worse. Reverse direction for turnovers. Needs alignment is the mean of those contributions. Nondeficiencies and undefined comparisons do not enter the denominator. No defined comparisons means abstention. A score of zero can reflect balanced improvements and regressions, rather than no change.

TS% is `PTS / [2 * (FGA + 0.44 * FTA)]`. Per-possession team rates use aggregate points and estimated possessions, rather than averages of individual game rates.

### Worked historical example

Before the February 13, 2017 Denver-Portland exchange, Denver's ball security was its only identified deficiency: 14.075 turnovers per 100 possessions, at the 28.333 favorable percentile.

| Focal team | Outgoing | Incoming | Outgoing BPM | Incoming BPM | BPM difference | Needs alignment | Model 1 |
|---|---|---|---:|---:|---:|---|
| Denver | Jusuf Nurkic | Mason Plumlee | -2.9 | 1.5 | +4.4 | +1.0 | Recommended |
| Portland | Mason Plumlee | Jusuf Nurkic | 1.5 | -2.9 | -4.4 | -1.0 | Not recommended |

Plumlee's 2.090 turnovers per 36 minutes improved on Nurkic's 3.612, giving Denver a +1 contribution and +1 alignment. Portland's result is computed independently. This illustrates the screening rule; it does not show that the exchange caused a later performance change.

Model 1 inputs are a team, an assessment date, optionally an outgoing player and a result limit. It returns stable NBA IDs, player names and profiles, category comparisons, alignment contributions, recommendation statuses and warnings. Specified exchanges are assessed for both teams independently. Required inputs are historical player/team games, player mappings, verified transaction records and immediately prior-season BPM/profile caches; see local setup below.

## Model 1 validation

### Sample, windows and participation

The verified registry contains 161 one-for-one events. Exclude the rescinded exchange, offseason events, incomplete windows, unavailable immediate-prior BPM and insufficient prior exposure. Require both sides to meet eligibility and retain undefined-alignment abstentions. The resulting sample is **65 completed in-season events and 130 team-side observations**, from December 18, 2010 through February 5, 2026. One-for-one describes the NBA player legs; nonplayer consideration may also be present in the verified records.

Each team contributes its preceding 20 games strictly before the trade date and subsequent 20 games strictly after it, in the same regular season. Recommendation inputs exclude all transaction-date games. Raw NetRtg uses pooled points and estimated possessions. Model 1 has no fitted recommendation coefficients.

| Population | Retrospective incoming participation over the 20 subsequent team games | Sides |
|---|---|---:|
| All eligible trade sides | All eligible sides, including zero minutes | 130 |
| Incoming player played | Positive destination-team minutes | 99 |

MPG equals total incoming minutes divided by **all 20 team games**, including DNPs. It is not minutes per appearance. Participation is exclusively a retrospective evaluation filter and never a recommendation criterion.

### Elo outcome and game verification

Elo measures results relative to opponent strength. Initialize every franchise at 1500 and process each regular-season game once in chronological order. With home advantage `H` (zero at neutral sites):

```text
P(home win) = 1 / (1 + 10 ** ((R_away - R_home - H) / 400))
Winner advantage = winner's pregame rating advantage, including venue
MOV multiplier = (abs(point margin) + 3) ** 0.8 / (7.5 + 0.006 * Winner advantage)
Home update = 20 * MOV multiplier * (home win indicator - P(home win))
Away update = -Home update
New-season rating = 1500 + 0.75 * (previous rating - 1500)
```

The home advantage is fixed at **H = 100 Elo points**, with no home-court fitting or probability recalibration. All 20,348 unique regular-season games are processed; 124 are classified as neutral.

The first retained season is a warmup for game-prediction evaluation. The constant home-only baseline uses the home-win fraction from games before July 1, 2023 after warmup, and 0.5 at neutral sites. Neutral-site handling reuses the validated local schedule and neutral-venue calendar, including the Orlando restart and neutral Cup semifinals. Playoffs are excluded. This is a specified regular-season Elo system, not an exact reproduction of a proprietary rating vintage. Elo is an evaluation metric, not a recommendation input.

**Success means a strictly positive Elo change from the rating strictly before the trade date to the rating after the twentieth strictly post-trade game.** League-wide rating updates remain chronological. Transaction-date games are excluded from the 20-game pre/post performance windows but remain in the Elo rating path. Consequently, **48 of 130 sides span 21 game updates**, while 82 span 20. Actual intraday transaction times are unavailable, so a transaction-date game's relationship to the completed trade cannot be established. This timing limitation is retained in the Elo outcome; it is not interpreted as a causal trade effect.

![Fixed Elo probability reliability and the historical rating path](assets/figures/model_1_elo.png)

| Period                      | Method             |   Games | Accuracy   |   Brier |   Log loss | Mean predicted home wins   | Actual home wins   |   Calibration gap (pp) |
|:----------------------------|:-------------------|--------:|:-----------|--------:|-----------:|:---------------------------|:-------------------|-----------------------:|
| Full historical post-warmup | Elo                |   19118 | 65.72%     |  0.2147 |     0.6184 | 62.05%                     | 57.29%             |                 4.7634 |
| Full historical post-warmup | Home-only baseline |   19118 | 57.29%     |  0.2447 |     0.6825 | 57.89%                     | 57.29%             |                 0.6006 |

On the full post-warmup history, Elo improves accuracy, Brier score and log loss over the fixed home-only reference. Its mean home-win probability is 62.05%, versus 57.29% observed (+4.76 percentage points). These are descriptive, retrospective checks on the full history. The fixed probabilities are used without recalibration.

### Reading the validation metrics

A correct recommendation has positive post-window Elo change; an incorrect recommendation does not. A missed successful side has positive Elo change but was not recommended, including abstentions. Precision is correct / recommended; recall is correct / successful; F1 is `2 * correct / (recommended + successful)`. Coverage is recommended / eligible. The unconditional success rate is successful / eligible, and precision lift is precision minus that rate, in percentage points. Zero change is not a success.

### Model 1 validation results

![Model 1 recommendation outcomes across both participation populations](assets/figures/model_1_validation.png)

| Period             | Population               |   Trades represented |   Sides |   Successful |   Recommended |   Correct |   Incorrect |   Successful missed |
|:-------------------|:-------------------------|---------------------:|--------:|-------------:|--------------:|----------:|------------:|--------------------:|
| Full historical    | All eligible trade sides |                   65 |     130 |           62 |            61 |        37 |          24 |                  25 |
| Full historical    | Incoming player played   |                   63 |      99 |           47 |            50 |        32 |          18 |                  15 |

| Period             | Population               | Precision   | Recall   |    F1 | Coverage   | Unconditional success   | Precision lift   |
|:-------------------|:-------------------------|:------------|:---------|------:|:-----------|:------------------------|:-----------------|
| Full historical    | All eligible trade sides | 60.7%       | 59.7%    | 0.602 | 46.9%      | 47.7%                   | +13.0 pp         |
| Full historical    | Incoming player played   | 64.0%       | 68.1%    | 0.660 | 50.5%      | 47.5%                   | +16.5 pp         |

| Period             | Population               |   Mean Elo change, recommended |   Median Elo change, recommended |
|:-------------------|:-------------------------|-------------------------------:|---------------------------------:|
| Full historical    | All eligible trade sides |                           1.46 |                             7.30 |
| Full historical    | Incoming player played   |                           7.27 |                             8.92 |

Full-history precision is 60.7% and 64.0% for all eligible trade sides and sides where the incoming player played, respectively; precision lift is +13.0 and +16.5 percentage points. These are retrospective descriptive results on previously examined observations, not independent prospective validation. **Model 1 is an interpretable candidate screen, not a demonstrated predictor of successful trades or a causal trade-effect model.**

### Supplementary success definitions

The same fixed recommendations are also compared with positive raw NetRtg change, opponent-and-venue-adjusted NetRtg change, win-percentage change and post-window wins above expectation. Adjusted NetRtg reuses the existing chronological pregame efficiency estimates: 20 team prior-game equivalents, 200 home prior-game equivalents, 0.5 offseason strength carry and initial 3-point home prior. The focal team's Elo is frozen strictly before the trade date when calculating expected wins over the 20 strictly post-date games; opponent ratings are their strictly pregame values. Wins above expectation is `100 * (actual wins - expected wins) / 20`, a post-window level in percentage points, not a pre/post change. These are supplementary descriptions, not additional recommendation inputs.

| Period             | Population               | Positive outcome                   | Correct/recommended   | Precision   | Recall   |
|:-------------------|:-------------------------|:-----------------------------------|:----------------------|:------------|:---------|
| Full historical    | All eligible trade sides | Raw NetRtg change                  | 32/61                 | 52.5%       | 49.2%    |
| Full historical    | All eligible trade sides | Adjusted NetRtg change             | 30/61                 | 49.2%       | 50.8%    |
| Full historical    | All eligible trade sides | Win-percentage change              | 32/61                 | 52.5%       | 51.6%    |
| Full historical    | All eligible trade sides | Post-window wins above expectation | 34/61                 | 55.7%       | 61.8%    |
| Full historical    | Incoming player played   | Raw NetRtg change                  | 27/50                 | 54.0%       | 58.7%    |
| Full historical    | Incoming player played   | Adjusted NetRtg change             | 25/50                 | 50.0%       | 59.5%    |
| Full historical    | Incoming player played   | Win-percentage change              | 27/50                 | 54.0%       | 61.4%    |
| Full historical    | Incoming player played   | Post-window wins above expectation | 30/50                 | 60.0%       | 69.8%    |

Complete supplementary counts, F1, coverage, baseline rates and change summaries are also available in `results["supplementary_validation"]`.

## Model 2 methodology

Model 2 receives Model 1 recommendations and their assessment date, team IDs and exchanged player IDs. Construct the existing rotation from appearances in the preceding 20 regular-season team games, strictly before that date. Normalize to 240 player-minutes, accounting for overtime. Remove the outgoing player and assign the incoming player their historical source-team minutes across its preceding 20 games, including DNPs and regulation normalization.

Redistribute remaining minutes among role-compatible teammates. Compare three-point attempts, assists, offensive rebounds and defensive rebounds per 36, scaled by pre-date league interquartile ranges. Use Euclidean distances and the closest half of eligible players, with at least two candidates; break ties by existing minutes, then player ID. Increased incoming minutes come from these players; reduced incoming minutes go to them subject to individual 48-minute caps. If the target cannot be reached, return the closest feasible allocation with a warning. Total player minutes stay at 240, each between zero and 48. These are marginal player-minute projections; five-player lineup data is not required.

```text
Team quality = sum(measured prior-season BPM * player MPG)
               / sum(MPG with measured BPM)
Predicted quality change = simulated post-trade quality - pre-trade quality
```

Require **85% minutes-weighted BPM coverage in both rotations**. Missing BPM is never set to zero. Scores average supported minutes, and the before/after coverage fractions are explicit. Unsupported recommendations remain in `unscorable` with exclusion reasons; the existing `ranked` table also retains their status and missing rank. Supported recommendations are ordered by descending predicted quality change, including negative changes. No scoring model is fitted. A quality-score change is not an Elo or net-rating prediction and not a probability of success.

### Worked example

Computed Model 1 candidates for Denver on February 8, 2024, ranked by Model 2:

|   Rank | Outgoing        | Incoming      | Partner   |   Pre quality |   Post quality |   Change |   Pre coverage |   Post coverage |
|-------:|:----------------|:--------------|:----------|--------------:|---------------:|---------:|---------------:|----------------:|
|      1 | Reggie Jackson  | Stephen Curry | GSW       |        1.1968 |         2.4651 |   1.2684 |         0.9720 |          0.9857 |
|      2 | Peyton Watson   | Luka Dončić   | DAL       |        1.1968 |         2.4375 |   1.2407 |         0.9720 |          0.9720 |
|      3 | Zeke Nnaji      | Luka Dončić   | DAL       |        1.1968 |         2.1738 |   0.9770 |         0.9720 |          0.9720 |
|      4 | Christian Braun | Joel Embiid   | PHI       |        1.1968 |         1.9426 |   0.7458 |         0.9720 |          0.9720 |
|      5 | Zeke Nnaji      | Joel Embiid   | PHI       |        1.1968 |         1.2429 |   0.0461 |         0.9720 |          0.9720 |

These are hypothetical basketball candidates, not claims of realistic trade feasibility. In the leading Reggie Jackson-Stephen Curry example, quality changes from **1.1968 to 2.4651**, or **+1.2684**. BPM coverage is **97.20% before** and **98.57% after**. The changed minutes are:

| player           |   Pre MPG |      BPM |   Post MPG |
|:-----------------|----------:|---------:|-----------:|
| Stephen Curry    |    0.0000 |   7.5000 |    31.1772 |
| Reggie Jackson   |   20.4667 |  -3.9000 |     0.0000 |
| Jamal Murray     |   33.8208 |   1.3000 |    26.4053 |
| Julian Strawther |    3.2950 | Unknown |     0.0000 |

Other players retain their minutes. Full rotations total 240 player-minutes. All simulated rotations, individual MPG/BPM availability and quality scores remain accessible in `details`.

## Model 2 validation

Begin with all **99 historical sides whose incoming player played positive destination-team minutes**, whether or not Model 1 recommended the exchange. Actual post-trade participation is solely a retrospective eligibility filter; scoring and minutes projection use pre-trade information. Elo uses exactly the Model 1 calculations and transaction-date convention.

| Sample filtering | Sides |
|---|---:|
| Positive incoming participation | 99 |
| Excluded: BPM coverage below 85% | 33 |
| Evaluated | 66 |

Predicted improvement means quality change **> 0**. Actual improvement means observed Elo change **> 0**. Zero is no improvement. Directional prediction is primary; rank correlation is supplementary.

| Metric                         | Result   |
|:-------------------------------|:---------|
| N                              | 66       |
| Actual improvements            | 37       |
| Predicted improvements         | 33       |
| Correct improvements           | 24       |
| Incorrect improvements         | 9        |
| Missed improvements            | 13       |
| Correct non-improvements       | 20       |
| Accuracy                       | 66.7%    |
| Precision                      | 72.7%    |
| Recall                         | 64.9%    |
| F1                             | 0.686    |
| Specificity                    | 69.0%    |
| Unconditional improvement rate | 56.1%    |
| Majority baseline accuracy     | 56.1%    |
| Precision lift                 | +16.7 pp |

**72.7% precision means 24 correct improvements among 33 positive predictions. Overall accuracy is 66.7%: 44 correct directional predictions among 66 evaluated sides.** Majority-class baseline accuracy is 56.1%.

![Model 2 confusion matrix](assets/figures/model_2_directional_confusion.png)

Secondary ranking results:

| Method | N | Spearman | p-value | Kendall's tau | p-value |
|:-------------|----:|-----------:|-------------:|----------:|------------:|
| Model 2      |  66 |     0.2710 |       0.0277 |    0.1856 |      0.0276 |

![Model 2 predicted versus actual ranks](assets/figures/model_2_rank_scatter.png)

Spearman correlation is 0.271. This is a weak historical association; the small, previously examined sample and dependent trade observations limit inference.

## Combined validation

**For validation only**, the combined approach requires both Model 1 favorability and a positive Model 2 quality change. The identical 66-side scorable sample has 37 actual improvements, an unconditional improvement rate and majority baseline of 56.1%.

| Approach   |   N |   Actual improvements |   Recommended |   Correct |   Incorrect |   Missed | Accuracy   | Precision   | Recall   |    F1 | Precision lift   |
|:-----------|----:|----------------------:|--------------:|----------:|------------:|---------:|:-----------|:------------|:---------|------:|:-----------------|
| Model 1    |  66 |                    37 |            35 |        23 |          12 |       14 | 60.6%      | 65.7%       | 62.2%    | 0.639 | +9.7 pp          |
| Model 2    |  66 |                    37 |            33 |        24 |           9 |       13 | 66.7%      | 72.7%       | 64.9%    | 0.686 | +16.7 pp         |
| Combined   |  66 |                    37 |            26 |        19 |           7 |       18 | 62.1%      | 73.1%       | 51.4%    | 0.603 | +17.0 pp         |

### Operational accounting across the original 99 sides

There are 47 actual improvements across these 99 participating sides. Coverage abstentions are not negative Model 2 predictions. Missed improvements below include successful trades receiving no recommendation, whether rejected or unscorable.

| Approach   |   Recommended |   Correct |   Incorrect |   Missed improvements | Recall   |
|:-----------|--------------:|----------:|------------:|----------------------:|:---------|
| Model 1    |            50 |        32 |          18 |                    15 | 68.1%    |
| Model 2    |            33 |        24 |           9 |                    23 | 51.1%    |
| Combined   |            26 |        19 |           7 |                    28 | 40.4%    |

Of Model 1's 50 recommendations, **15 cannot be scored at 85% coverage**, including **9 successful sides**. On scorable Model 1 recommendations, the positive-direction gate removes 9 recommendations: 5 unsuccessful and 4 successful. Combined missed successes total 28: 15 rejected by Model 1, 9 coverage abstentions, and 4 nonpositive Model 2 predictions. Model 2 alone has 33 coverage abstentions, including 10 successful sides.

Combined ranking validation, using descending predicted quality change and average ranks for ties:

| Recommendation set | N | Spearman | p-value | Kendall's tau | p-value |
|:----------------------------------|----:|-----------:|-------------:|----------:|------------:|
| Scorable Model 1 recommendations  |  35 |     0.1810 |       0.2982 |    0.1261 |      0.2868 |
| Combined positive recommendations |  26 |    -0.1870 |       0.3603 |   -0.1200 |      0.4060 |

The mandatory combined gate increases precision but reduces recall and F1. On the scorable sample it raises precision from 65.7% for Model 1 to 73.1%, while recall falls from 62.2% to 51.4% and F1 falls from 0.639 to 0.603. Model 2 alone has nearly identical precision (72.7%) and higher recall/F1. Across all 99 sides, the combined gate captures 19 improvements versus 32 for Model 1. **Production therefore keeps Model 1 as the recommendation engine and Model 2 as the scorer/ranker; negative predicted changes are not automatically discarded.**

## Case Study: Evaluating Analyst-Proposed NBA Trades

Externally proposed hypothetical trades demonstrate how the system can complement conventional basketball analysis. Model 1 screens player quality and team needs; Model 2 independently assesses the projected rotation quality of both trade sides, including exchanges that Model 1 does not recommend. These examples use the finalized **85% BPM coverage requirement for both rotations**.

### Selected trade assessments

The table is ordered by Model 2 quality change. All ten sides meet production coverage. The first batch uses an April 13, 2026 snapshot with games through April 12; the additional proposals use their stated dates and strictly preceding information. All player BPM inputs come from the preceding completed season. Assessment dates are calculation snapshots, not verified article publication dates.

| Team | Outgoing player | Incoming player | Assessment date | Model 1 recommends | Model 2 quality change | Analyst expects improvement |
|---|---|---|---|---|---:|---|
| PHI | Paul George | Kawhi Leonard | 2026-04-13 | No | +0.6071 | Yes |
| ATL | Corey Kispert | Robert Williams III | 2026-02-04 | Yes | +0.3670 | Yes |
| BOS | Jaylen Brown | Kawhi Leonard | 2026-04-13 | No | +0.3555 | Yes |
| GSW | Buddy Hield | Robert Williams III | 2026-02-04 | Yes | +0.2297 | Not specified |
| LAL | Rui Hachimura | Lu Dort | 2026-01-23 | Yes | +0.1343 | Not specified |
| LAL | Jarred Vanderbilt | Klay Thompson | 2026-04-13 | No | +0.0708 | Yes |
| LAL | LeBron James | Jimmy Butler | 2025-12-29 | Yes | +0.0207 | Not specified |
| ATL | Luke Kennard | Robert Williams III | 2026-02-04 | Yes | -0.0224 | Yes |
| POR | Shaedon Sharpe | P.J. Washington | 2026-04-13 | No | -0.0547 | Yes |
| ATL | Kristaps Porzingis | Nic Claxton | 2026-01-13 | No | -0.1960 | Yes |

![Selected analyst-proposed trade sides, ordered by projected rotation quality change; asterisks mark analyst-expected beneficiaries](assets/figures/analyst_trade_case_study.png)

Quality changes are **minutes-weighted BPM index changes**, not predicted Elo or net-rating gains. An asterisk in the chart identifies a stated analyst beneficiary, including cases where Model 2 does not predict improvement.

Attributions supplied with the proposals identify Zach Lowe and Ricky O'Donnell for George-Leonard, Ricky O'Donnell for Brown-Leonard, Pijus Sapetka for Vanderbilt-Thompson, and Austin Veazey for Sharpe-Washington. Article links were not supplied or independently verified, so these are supplied attributions rather than verified source citations. Authors were not identified for the other selected proposals.

**Affiliation matters:** on February 4, Hield was still with GSW; the cached transaction date for his move to ATL is February 5. The GSW Hield-Williams row therefore assesses the recorded POR-GSW affiliations, not the original Atlanta-specific proposal, and is excluded from ATL analyst-agreement counts. Kispert was already with ATL, and Kennard remained with ATL on February 4 before his February 5 move to LAL.

### Agreement and additional perspectives

Model 2 agrees with four explicitly stated beneficiaries: **Philadelphia acquiring Leonard for George, Boston acquiring Leonard for Brown, Atlanta acquiring Williams for Kispert, and the Lakers acquiring Thompson for Vanderbilt**. These cases demonstrate agreement on the direction of the quality score, not evidence that the trade would cause improvement.

The **Kispert-Williams exchange** is the clearest shared assessment: Model 1 recommends ATL's side because incoming prior-season BPM is 6.7 points higher and needs alignment is +1.0; Model 2 projects a +0.3670 rotation-quality change. Both models and the stated analyst expectation favor ATL.

For **Dort-Hachimura**, the analyst highlighted OKC, while both models identify potential benefits for LAL. Model 1 recommends the Lakers' side and Model 2 projects +0.1343. Evaluating both sides can reveal benefits beyond the analyst's highlighted team; an unlisted beneficiary does not establish analyst disagreement.

### Why the two models can differ

Atlanta's alternatives illustrate how the outgoing player and resulting minutes adjustments matter even when the incoming player is identical.

| ATL outgoing player | Model 1 recommends | Model 2 quality change |
|---|---|---:|
| Corey Kispert | Yes | +0.3670 |
| Luke Kennard | Yes | -0.0224 |

Model 1 evaluates individual player quality relative to the outgoing player and alignment with team needs. Model 2 evaluates the broader projected rotation after assigning incoming historical MPG and redistributing teammates' minutes. Both ATL alternatives pass Model 1, but replacing Kennard produces a small negative Model 2 change. That small difference is not a confidently predicted deterioration; no uncertainty interval accompanies these simulations. The models retain their separate screening and scoring responsibilities.

### Overall analyst comparison

The aggregate below includes **all 17 proposals and both sides of each exchange**, not just the selected examples. Both agreement rates use the same nine scorable, affiliation-consistent analyst-expected beneficiary sides at 85% coverage.

| Metric | Result |
|---|---:|
| Hypothetical trades | 17 |
| Total trade sides | 34 |
| Scorable Model 2 trade sides | 22 |
| Model 2 evaluation coverage | 64.7% |
| Scorable analyst-expected beneficiaries | 9 |
| Model 1 analyst agreement | 3/9 (33.3%) |
| Model 2 analyst agreement | 4/9 (44.4%) |

These are **analyst-agreement statistics, not historical predictive validation** or evidence that either model outperforms professional analysts. The selected cases illustrate agreement, differing assessments and additional favorable sides; they are not a representative validation sample.

Only a small number of expectations are comparable. Missing rotation BPM excludes 12 sides, and affiliation mismatches prevent assessing some named beneficiaries. The two batches use different assessment dates, and recent availability can materially alter projected minutes. The Kispert, Kennard and Hield proposals are alternatives from the same source, not independent endorsements; unspecified beneficiaries are excluded from agreement counts.

Used as quantitative decision support, the system makes hypothetical exchanges easier to examine consistently: it assesses both teams, incorporates team-specific needs, simulates rotation changes and compares alternative candidates. Its role is to complement basketball judgment, with the historical-validation limitations and trade-feasibility exclusions described elsewhere in this README.

## Usage

Run from the repository root with the local data configured below. Install `requirements.txt`; optional figure/table tools are in `requirements-research.txt`. Importing either model does not load data or run validation.

```python
import sys
if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")
from nba_trade_recommender.model_1 import (
    initialize_model_1, generate_recommendations, assess_trade,
    prepare_model_2_handoff, run_historical_validation as validate_model_1,
)
from nba_trade_recommender.model_2 import (
    Model2, run_historical_validation as validate_model_2,
    run_combined_validation,
)

engine = initialize_model_1("2024-02-08")  # root=... for a separate data tree
recommendations = generate_recommendations(engine, "DEN", limit=5)
# Omit limit to return every qualifying recommendation.
assessment = assess_trade(engine, "DEN", "Reggie Jackson", "GSW", "Stephen Curry")
print(assessment["sides"], assessment["category_comparisons"])
model_2 = Model2(engine)
ranked = model_2.rank_recommendations(recommendations)
print(ranked["ranked"])
print(ranked["unscorable"])
selected = ranked["ranked"].loc[lambda t: t.status.eq("supported")].iloc[0]
rotation = ranked["details"][selected.candidate_id]
print(rotation["before_rotation"], rotation["after_rotation"])
print(rotation["pre_quality"], rotation["post_quality"], rotation["predicted_change"])
handoff = prepare_model_2_handoff(engine, recommendations["candidates"].iloc[0])
from_handoff = model_2.assess_handoff(handoff)

results_1 = validate_model_1(engine)
results_2 = validate_model_2(model_2)
combined = run_combined_validation(results_2)  # validation only; reuses simulations
print(results_1["elo_validation"])
print(results_2["directional_comparison"].query("population == 'Available'"))
print(combined["comparison"], combined["operational"], combined["ranking"])
```

Standalone commands are `python -B -m nba_trade_recommender.model_1` and `python -B -m nba_trade_recommender.model_2`. The former demonstrates recommendation generation and validation; the latter prints validation records. Add `--root PATH` for external data and `--figures nba_trade_recommender/assets/figures` to regenerate the corresponding figures. All intermediate objects, observations, ranks and diagnostics remain in memory; no CSV or fitted-model files are exported.

## Limitations

Validation samples are limited and previously examined. Methodology and the 85% coverage threshold were selected exploratorily, not independently confirmed. Coverage filtering excludes 33 of 99 participating sides; retrospective positive participation further limits applicability to arbitrary future acquisitions. Different supported-minute denominators can affect before/after scores. BPM and historical mappings can contain later revisions.

Validation is observational rather than causal. Injuries, coaching, other transactions and schedules affect outcomes, and overlapping team windows and paired trade sides are dependent. Ranking associations are weak and p-values are nominal. Elo retains fixed home advantage, imperfect probability calibration, regular-season-only history and a transaction-date update within the rating-change path for 48 sides. Marginal minutes do not establish feasible five-player configurations, contracts or CBA legality. The models are interpretable basketball screening/ranking tools, not guarantees of beneficial trades.

## Publication and local data

Production code is Python. Install `requirements.txt`; optional figure/table dependencies are in `requirements-research.txt`. Run `python -B -m unittest discover -s nba_trade_recommender/tests -v`; set `NBA_INTEGRATION=1` for cached-data integration checks. External inputs are intentionally excluded from Git. Relative to the configured data root, retain:

```text
data collection/datasets/
  nba_player_games_2010_2026.csv
  nba_team_games_2010_2026.csv
  nba_player_team_seasons_2010_2026.csv
  nba_traded_players_2016_2026.csv
  nba_additional_verified_one_for_one_trades.csv
data collection/NBA_Player_Movement.json
.nba_preprocessing_cache/sources/
  players/ teams/ schedule/ player_profiles/ player_impact/ bref_advanced/
```

The retained compatibility simulator and its integration tests use validated lineup Parquet inputs under `nba_trade_recommender/preprocessing/sources/`; the shared profile loader can read optional hustle snapshots there. Model 2 requires no five-man lineup data. Other collection inputs, outputs and caches are retained for the existing data-collection workflow. Obtain required inputs through authorized NBA/SportsDataverse and Basketball Reference sources subject to their terms. The retained [collection script](../data%20collection/load_base_data_final.R) documents core schemas and loaders. It does not reconstruct the manually verified additional registry or the exact validated Parquet snapshot. There is no verified one-command public replacement for the complete snapshot. Missing data is reported explicitly; production does not download it.

A code-only checkout therefore cannot execute data-dependent examples without the authorized local snapshot. Raw data, mixed-source CSVs, curated transaction extracts and restricted caches must remain excluded until redistribution rights are resolved. Public accessibility and a loader's software license do not establish permission to redistribute its inputs or derivatives, including embedded player tables and figures. Review [NBA terms](https://www.nba.com/termsofuse), [Sports Reference data-use rules](https://www.sports-reference.com/data_use.html) and source-specific terms before publication. No software license has been selected; contributor authority, dependency notices and the installed `pyreadr` package's AGPL obligations require review before distribution. Retain a separately reviewed publication history; ignoring files does not remove previously committed data or private metadata.
