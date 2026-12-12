# NBA trade recommendation project

Model 1 screens one-for-one player exchanges using prior-season BPM and team needs. Model 2 projects player minutes, calculates minutes-weighted BPM quality changes and ranks those candidates.

See [the recommender README](nba_trade_recommender/README.md) for the team-input Quick Start, Model 1 and Model 2 methodologies, worked examples and validation results.

The public candidate contains production source code, tests, final documentation and figures. External datasets and caches are intentionally excluded pending redistribution review. See [local data setup and publication blockers](nba_trade_recommender/README.md#publication-and-local-data) before attempting to run the examples or publish this repository. The historical snapshot ends April 12, 2026.

The retained R collection/preprocessing script is `data collection/load_base_data_final.R`. Production is Python; see `requirements.txt`, or `requirements-research.txt` for optional figure/documentation dependencies. No software license has been selected.

Look at [the web app README](web-app/README.md) to view the web app and how to run it. The web app can also be viewed by clicking [this link](https://ais-dev-ormy4dotkilnwhw6sghvkg-933857521564.us-east1.run.app/).
