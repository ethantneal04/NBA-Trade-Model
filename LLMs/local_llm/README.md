# CourtLab Local LLM Runner (`transformers`)

Run all CourtLab **Trade Ranking** and **Multi-LLM Arena** prompts directly on your laptop (Apple Silicon Mac `mps`, NVIDIA GPU `cuda`, or CPU) with **zero API limits** and **$0 cost**.

## What Is Included

- `prompts/trade_ranking_prompts.jsonl` — **180 pre-generated prompts** (90 Arm 1 Naive + 90 Arm 3 Context) covering **450 balanced trades** across all 30 NBA teams (15 trades/team in batches of 5).
- `prompts/arena_prompts.jsonl` — **27 Arena benchmark prompts** per model covering **Case Types 1, 2, 3 × Easy/Medium/Hard × 3 Conditioning Regimes**.
- `prompts/critique_prompt_templates.json` — Peer critique templates filled dynamically from Round 1 responses and fed into Round 2.
- `PROMPTS_REFERENCE.md` — Full readable examples and schemas for every prompt type.
- `run_local_transformers.py` — Local Python script using Hugging Face `transformers` (`AutoTokenizer`, `AutoModelForCausalLM`, `apply_chat_template`).

---

## Setup on Your Laptop

```bash
python3 -m venv .venv
source .venv/bin/activate        # Windows PowerShell: .venv\Scripts\Activate.ps1
pip install -r local_llm/requirements.txt
```

> **Note:** Default models (`Qwen/Qwen2.5-1.5B-Instruct`, `Qwen/Qwen2.5-3B-Instruct`, `Qwen/Qwen2.5-7B-Instruct`) are **ungated** open-weight models on Hugging Face—you do **not** need an `HF_TOKEN` or license form to download or run them.

---

## Running Prompts

1. **Check the workload without downloading models:**
   ```bash
   python local_llm/run_local_transformers.py --dry-run
   ```

2. **Fast smoke test (1–2 minutes, verifies your laptop GPU/CPU works):**
   ```bash
   python local_llm/run_local_transformers.py --smoke-test --ranking-model Qwen/Qwen2.5-1.5B-Instruct --arena-models Qwen/Qwen2.5-1.5B-Instruct,Qwen/Qwen2.5-3B-Instruct
   ```

3. **Quick starter run (3 teams × 5 trades + 1.5B & 3B Arena models):**
   ```bash
   python local_llm/run_local_transformers.py --preset quick
   ```

4. **Balanced laptop run (all 30 teams × 10 trades + 1.5B, 3B, 7B Arena models):**
   ```bash
   python local_llm/run_local_transformers.py --preset laptop
   ```
   On an 8 GB NVIDIA GPU, add `--load-in-4bit` (`pip install bitsandbytes`). On an 8 GB Mac/CPU laptop without enough RAM for 7B, override `--arena-models Qwen/Qwen2.5-1.5B-Instruct,Qwen/Qwen2.5-3B-Instruct`.

5. **Full run (all 180 ranking prompts + full 3-model Arena + peer critiques):**
   ```bash
   python local_llm/run_local_transformers.py --preset full
   ```

Every prompt checkpoints immediately to:
- `public/data/llm_trade_rankings.json`
- `public/data/llm_benchmark.json`

You can press `Ctrl+C` anytime and re-run the same command later to resume where you left off. Once finished, either keep the files in `public/data/` or upload either JSON file through the web app's **Import Data** button.
