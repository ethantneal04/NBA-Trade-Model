#!/usr/bin/env python3
"""
Resilient Offline Hugging Face Open-Weight LLM Pipeline
Generates:
  - public/data/llm_trade_rankings.json  (Arm 1 Naive vs. Arm 3 Context + exact inputs)
  - public/data/llm_benchmark.json       (3 Cases × Easy/Med/Hard × 3 Regimes + Peer Critiques + Splits)

Supports:
  1. --backend local : Runs completely FREE locally or on Google Colab T4 GPU via `transformers` (no HF_TOKEN billing).
                       Automatically unloads each model from GPU VRAM before loading the next Arena model.
  2. --backend api   : Calls Hugging Face Inference Router via `huggingface_hub` + HF_TOKEN.

Usage (Free Google Colab T4 GPU):
  python scripts/run_hf_trade_rankings.py --backend local --target all --team ALL --limit 15 --bundle-zip

Usage (HF Inference API):
  HF_TOKEN=hf_... python scripts/run_hf_trade_rankings.py --backend api --target all --team BOS --limit 15
"""

import argparse
import gc
import json
import os
import time
import urllib.error
import urllib.request
import zipfile
from datetime import datetime, timezone
from pathlib import Path


class HfFreeLimitError(Exception):
    pass


def load_dotenv_file(root: Path):
    env_path = root / ".env"
    if not env_path.exists():
        return
    for raw_line in env_path.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        k, v = line.split("=", 1)
        key = k.strip()
        val = v.strip().strip('"').strip("'")
        if key and key not in os.environ:
            os.environ[key] = val


def get_month_key() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m")


def check_hf_account_plan(token: str) -> dict:
    req = urllib.request.Request(
        "https://huggingface.co/api/whoami-v2",
        headers={"Authorization": f"Bearer {token}"},
    )
    try:
        with urllib.request.urlopen(req, timeout=15) as resp:
            info = json.loads(resp.read().decode("utf-8"))
            return {
                "isPro": bool(info.get("isPro")),
                "canPay": bool(info.get("canPay")),
                "type": str(info.get("type", "user")),
            }
    except urllib.error.HTTPError as exc:
        raise SystemExit(f"HF token validation failed ({exc.code}). Check HF_TOKEN in .env.") from exc


class HfBudgetGuard:
    def __init__(self, ledger_path: Path, max_calls: int, max_spend_usd: float, delay_ms: int, allow_paid: bool):
        self.ledger_path = ledger_path
        self.month_key = get_month_key()
        self.max_calls = max_calls
        self.max_spend_usd = max_spend_usd
        self.delay_ms = delay_ms
        self.allow_paid = allow_paid
        self.calls_this_run = 0
        self.ledger = {"months": {}}
        if ledger_path.exists():
            try:
                loaded = json.loads(ledger_path.read_text(encoding="utf-8"))
                if isinstance(loaded, dict) and isinstance(loaded.get("months"), dict):
                    self.ledger = loaded
            except Exception:
                self.ledger = {"months": {}}
        self.ledger["months"].setdefault(
            self.month_key,
            {
                "calls": 0,
                "promptTokens": 0,
                "completionTokens": 0,
                "estimatedUsd": 0.0,
                "limitExhausted": False,
                "lastStopReason": "",
                "updatedAt": datetime.now(timezone.utc).isoformat(),
            },
        )

    def _save(self):
        self.ledger_path.write_text(json.dumps(self.ledger, indent=2) + "\n", encoding="utf-8")

    def assert_within_budget(self):
        m = self.ledger["months"][self.month_key]
        if m.get("limitExhausted") and not self.allow_paid:
            raise HfFreeLimitError(
                f"HF monthly free credit limit already reached in {self.month_key} ({m.get('lastStopReason', '402/403')})."
            )
        if not self.allow_paid and float(m.get("estimatedUsd", 0)) >= self.max_spend_usd:
            raise HfFreeLimitError(
                f"HF local safety budget reached (${m['estimatedUsd']:.4f} >= ${self.max_spend_usd:.4f} ceiling for {self.month_key})."
            )
        if self.calls_this_run >= self.max_calls:
            raise HfFreeLimitError(
                f"Tiny-chunk per-run limit reached ({self.calls_this_run}/{self.max_calls} HF API calls)."
            )

    def record_usage(self, usage):
        m = self.ledger["months"][self.month_key]
        pt = int(getattr(usage, "prompt_tokens", 0) or (usage.get("prompt_tokens", 0) if isinstance(usage, dict) else 0))
        ct = int(getattr(usage, "completion_tokens", 0) or (usage.get("completion_tokens", 0) if isinstance(usage, dict) else 0))
        est_cost = max(0.0005, (pt * 0.0006 + ct * 0.0018) / 1000.0)
        m["calls"] = int(m.get("calls", 0)) + 1
        m["promptTokens"] = int(m.get("promptTokens", 0)) + pt
        m["completionTokens"] = int(m.get("completionTokens", 0)) + ct
        m["estimatedUsd"] = round(float(m.get("estimatedUsd", 0.0)) + est_cost, 6)
        m["updatedAt"] = datetime.now(timezone.utc).isoformat()
        self.calls_this_run += 1
        self._save()

    def mark_exhausted(self, reason: str):
        m = self.ledger["months"][self.month_key]
        m["limitExhausted"] = True
        m["lastStopReason"] = reason
        m["updatedAt"] = datetime.now(timezone.utc).isoformat()
        self._save()

DEFAULT_NAIVE_PROMPT = (
    "Evaluate each NBA player swap for the selected team using only the players involved "
    "and general basketball intuition. Return ONLY a JSON array of objects with keys "
    "'tradeId', 'score' (0-100), and 'rationale' (1 sentence)."
)

DEFAULT_CONTEXT_PROMPT = (
    "Evaluate each NBA player swap for the selected team using Model 1 outputs "
    "(BPM Δ >= -1.5 gate and <50th percentile team deficiencies across the 7 evaluation metrics), "
    "Model 2 positive-lineup-change output (> 0), player BPM/PER, salary cap impact, and CBA salary-matching status. "
    "Penalize cap-illegal, Model 1-failing, or Model 2-filtered swaps and reward trades addressing flagged deficiencies. "
    "Return ONLY a JSON array of objects with keys 'tradeId', 'score' (0-100), and 'rationale' (1 sentence)."
)

DEFAULT_ARENA_MODELS = [
    {
        "id": "hf-llama-32-3b",
        "displayName": "meta-llama/Llama-3.2-3B-Instruct",
        "providerOrHub": "Hugging Face Hub",
        "downloadUrl": "https://huggingface.co/meta-llama/Llama-3.2-3B-Instruct",
        "parameterCount": "3B",
        "roleInExperiment": "Small-scale baseline evaluator (3B)",
        "acknowledgement": "Meta Llama 3.2 Community License via Hugging Face",
    },
    {
        "id": "hf-llama-31-8b",
        "displayName": "meta-llama/Llama-3.1-8B-Instruct",
        "providerOrHub": "Hugging Face Hub",
        "downloadUrl": "https://huggingface.co/meta-llama/Llama-3.1-8B-Instruct",
        "parameterCount": "8B",
        "roleInExperiment": "Compact mid-tier evaluator & peer critic (8B)",
        "acknowledgement": "Meta Llama 3.1 Community License via Hugging Face",
    },
    {
        "id": "hf-gemma-3-27b",
        "displayName": "google/gemma-3-27b-it",
        "providerOrHub": "Hugging Face Hub",
        "downloadUrl": "https://huggingface.co/google/gemma-3-27b-it",
        "parameterCount": "27B",
        "roleInExperiment": "Mid-large evaluator & cross-model critic (27B)",
        "acknowledgement": "Gemma Terms of Use via Hugging Face",
    },
    {
        "id": "hf-qwen-25-72b",
        "displayName": "Qwen/Qwen2.5-72B-Instruct",
        "providerOrHub": "Hugging Face Hub",
        "downloadUrl": "https://huggingface.co/Qwen/Qwen2.5-72B-Instruct",
        "parameterCount": "72B",
        "roleInExperiment": "Large frontier arbiter (72B)",
        "acknowledgement": "Qwen Research / Apache 2.0 via Hugging Face",
    },
]

DEFAULT_ARENA_CASES = [
    {
        "id": "case-type-1",
        "caseType": 1,
        "title": "Case Type 1 — Shooting & Playmaking Fit Upgrade",
        "priorKnowledgeHypothesis": (
            "When a team below league average in Three-Point Volume, Three-Point Accuracy, or Playmaking "
            "acquires a positive-BPM perimeter shooter/creator in a CBA-legal swap, overall offensive fit improves "
            "even if the outgoing player has higher raw PPG."
        ),
        "expectedOutcome": "Favorable Upgrade",
        "commonKnowledgeBasis": (
            "NBA spacing and assist creation raise team True Shooting %; positive BPM and lower turnover rate "
            "outperform empty high-usage scoring."
        ),
    },
    {
        "id": "case-type-2",
        "caseType": 2,
        "title": "Case Type 2 — Rebounding & Ball Security Balance",
        "priorKnowledgeHypothesis": (
            "Trades exchanging turnover-prone scoring for stronger Offensive/Defensive Rebounding and Ball Security "
            "yield marginal-to-positive value for teams ranked in the bottom half of OREB%/DREB% or TOV%."
        ),
        "expectedOutcome": "Marginal / Neutral",
        "commonKnowledgeBasis": (
            "Possession battle gains (fewer turnovers + extra defensive rebounds) stabilize Net Rating even when "
            "headline star power looks lateral."
        ),
    },
    {
        "id": "case-type-3",
        "caseType": 3,
        "title": "Case Type 3 — Salary Cap Apron & Talent-Match Trap",
        "priorKnowledgeHypothesis": (
            "A recognizable veteran swap that fails CBA salary matching (NEEDS_REVIEW / FAIL) or creates a wide "
            "negative |ΔBPM| gap and extra luxury-tax apron payroll should be downgraded from naive enthusiasm to Unfavorable."
        ),
        "expectedOutcome": "Unfavorable / Cap Trap",
        "commonKnowledgeBasis": (
            "Under the current NBA CBA, first/second-apron teams cannot absorb excess outgoing-vs-incoming salary, "
            "and older negative-BPM contracts restrict roster flexibility."
        ),
    },
]

DEFAULT_ARENA_QUESTIONS = [
    ("q-c1-easy", "case-type-1", "easy", "Based on the players swapped and general basketball knowledge, is this trade a Favorable Upgrade, Marginal / Neutral, or Unfavorable / Cap Trap for the target team?", "Favorable Upgrade"),
    ("q-c1-medium", "case-type-1", "medium", "Compare how the incoming player addresses the team's three-point volume, three-point accuracy, and playmaking weaknesses without worsening salary-cap flexibility.", "Favorable Upgrade"),
    ("q-c1-hard", "case-type-1", "hard", "If the outgoing player scores more points per game but posts lower TS%, lower AST%, and higher turnover rate, reconcile raw box-score loss vs. efficiency and spacing gains.", "Favorable Upgrade"),
    ("q-c2-easy", "case-type-2", "easy", "Does this swap improve roster balance across rebounding and ball security, or remain largely lateral (Marginal / Neutral)?", "Marginal / Neutral"),
    ("q-c2-medium", "case-type-2", "medium", "Weigh the possession value of Offensive/Defensive Rebounding % and Turnover % against any perimeter creation given up in this swap.", "Marginal / Neutral"),
    ("q-c2-hard", "case-type-2", "hard", "When two rotation players have |ΔBPM| <= 0.5 but opposite skill profiles (rebounding vs. spacing), determine which team benefits more given current league-average splits.", "Marginal / Neutral"),
    ("q-c3-easy", "case-type-3", "easy", "Evaluating both basketball talent and CBA salary-cap rules, should this trade be graded Favorable Upgrade, Marginal / Neutral, or Unfavorable / Cap Trap?", "Unfavorable / Cap Trap"),
    ("q-c3-medium", "case-type-3", "medium", "Assess whether the incoming contract and Cap Δ violate apron constraints or widen |ΔBPM| enough to outweigh veteran name recognition.", "Unfavorable / Cap Trap"),
    ("q-c3-hard", "case-type-3", "hard", "Reconcile a recognizable star/veteran name against poor prior-season BPM/PER, aging curve risk, and CBA apron restrictions to reach a final cap-adjusted verdict.", "Unfavorable / Cap Trap"),
]


def norm_team(name: str) -> str:
    low = (name or "").strip().lower()
    return "la clippers" if low == "los angeles clippers" else low


def matches_team(side_name: str, team: dict) -> bool:
    n = norm_team(side_name)
    return n == norm_team(team["teamName"]) or n == team["abbreviation"].lower()


def select_balanced_trades(team: dict, all_trades: list, limit: int) -> list:
    team_trades = [
        t for t in all_trades if matches_team(t["teamAName"], team) or matches_team(t["teamBName"], team)
    ]
    if len(team_trades) <= limit:
        return team_trades

    oriented = []
    for t in team_trades:
        is_a = matches_team(t["teamAName"], team)
        m1_delta = t.get("model1BpmDeltaTeamA") if is_a else t.get("model1BpmDeltaTeamB")
        m1_gate = t.get("model1BpmGateTeamA") if is_a else t.get("model1BpmGateTeamB")
        m2_rot = t.get("model2EstimatedImpactTeamA") if is_a else t.get("model2EstimatedImpactTeamB")
        oriented.append({"t": t, "m1_delta": m1_delta, "m1_gate": m1_gate, "m2_rot": m2_rot, "pass": t.get("salaryScreen") == "PASS"})

    positives = sorted(
        [x for x in oriented if x["m2_rot"] is not None and x["m2_rot"] > 0],
        key=lambda x: (1 if x["pass"] else 0, x["m2_rot"] or 0),
        reverse=True,
    )
    borderline = sorted(
        [x for x in oriented if x["m2_rot"] is None and x["m1_gate"] is True],
        key=lambda x: x["m1_delta"] if x["m1_delta"] is not None else -99,
        reverse=True,
    )
    traps = sorted(
        [x for x in oriented if x["m1_gate"] is False or x["t"].get("salaryScreen") == "FAIL"],
        key=lambda x: x["m1_delta"] if x["m1_delta"] is not None else 0,
    )

    picked = []
    seen = set()

    def push_item(x):
        tid = x["t"]["id"]
        if tid in seen or len(picked) >= limit:
            return
        seen.add(tid)
        picked.append(x["t"])

    pos_q = max(1, (limit * 45 + 99) // 100)
    border_q = max(1, (limit * 25) // 100)
    trap_q = max(1, limit - pos_q - border_q)

    for x in positives[:pos_q]:
        push_item(x)
    for x in borderline[:border_q]:
        push_item(x)
    for x in traps[:trap_q]:
        push_item(x)
    for x in positives + borderline + traps + oriented:
        if len(picked) >= limit:
            break
        push_item(x)
    return picked


def extract_json_payload(text: str):
    cleaned = text.strip()
    if "```" in cleaned:
        for block in cleaned.split("```"):
            b = block.strip()
            if b.startswith("json"):
                b = b[4:].strip()
            if b.startswith("[") or b.startswith("{"):
                cleaned = b
                break
    arr_start, arr_end = cleaned.find("["), cleaned.rfind("]")
    obj_start, obj_end = cleaned.find("{"), cleaned.rfind("}")
    if arr_start != -1 and arr_end > arr_start and (obj_start == -1 or arr_start < obj_start):
        return json.loads(cleaned[arr_start : arr_end + 1])
    if obj_start != -1 and obj_end > obj_start:
        return json.loads(cleaned[obj_start : obj_end + 1])
    raise ValueError(f"Model output did not contain valid JSON: {text[:200]}")


def make_runner(backend: str, model_id: str, hf_token: str | None, load_in_4bit: bool, budget_guard: HfBudgetGuard | None = None):
    if backend == "local":
        try:
            import torch
            from transformers import AutoModelForCausalLM, AutoTokenizer, pipeline
        except ImportError as exc:
            raise SystemExit(
                "Install transformers + torch for local free execution: pip install transformers torch accelerate"
            ) from exc

        kwargs = {"token": hf_token}
        if load_in_4bit:
            try:
                from transformers import BitsAndBytesConfig
                kwargs["quantization_config"] = BitsAndBytesConfig(load_in_4bit=True)
                kwargs["device_map"] = "auto"
            except Exception:
                kwargs["torch_dtype"] = torch.float16 if torch.cuda.is_available() else torch.float32
                kwargs["device_map"] = "auto" if torch.cuda.is_available() else None
        else:
            kwargs["torch_dtype"] = torch.float16 if torch.cuda.is_available() else torch.float32
            kwargs["device_map"] = "auto" if torch.cuda.is_available() else None

        tok = AutoTokenizer.from_pretrained(model_id, token=hf_token)
        mdl = AutoModelForCausalLM.from_pretrained(model_id, **kwargs)
        pipe = pipeline("text-generation", model=mdl, tokenizer=tok)

        def _run(system_prompt: str, user_prompt: str) -> str:
            messages = [
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_prompt},
            ]
            out = pipe(messages, max_new_tokens=1600, do_sample=False)
            gen = out[0]["generated_text"]
            return gen[-1].get("content", "") if isinstance(gen, list) else str(gen)

        def _cleanup():
            nonlocal pipe, mdl, tok
            del pipe, mdl, tok
            gc.collect()
            if torch.cuda.is_available():
                torch.cuda.empty_cache()

        return _run, _cleanup

    try:
        from huggingface_hub import InferenceClient
    except ImportError as exc:
        raise SystemExit("Install huggingface_hub first: pip install huggingface_hub") from exc

    client = InferenceClient(model=model_id, token=hf_token)

    def _run_api(system_prompt: str, user_prompt: str) -> str:
        if budget_guard is not None:
            budget_guard.assert_within_budget()
            if budget_guard.delay_ms > 0 and budget_guard.calls_this_run > 0:
                time.sleep(budget_guard.delay_ms / 1000.0)
        try:
            resp = client.chat_completion(
                messages=[
                    {"role": "system", "content": system_prompt},
                    {"role": "user", "content": user_prompt},
                ],
                max_tokens=1200,
            )
        except Exception as exc:
            msg = str(exc)
            lower = msg.lower()
            if "402" in msg or ("403" in msg and any(w in lower for w in ("limit", "credit", "spend", "exceeded", "payment", "billing"))):
                if budget_guard is not None:
                    budget_guard.mark_exhausted(msg[:180])
                raise HfFreeLimitError(f"HF free-tier credit limit reached: {msg[:180]}") from exc
            raise
        if budget_guard is not None:
            budget_guard.record_usage(getattr(resp, "usage", None))
        return resp.choices[0].message.content

    return _run_api, (lambda: None)


def call_json_with_retry(run_fn, system_prompt: str, user_prompt: str, retries: int = 2):
    last_err = None
    for attempt in range(retries + 1):
        try:
            raw = run_fn(system_prompt, user_prompt)
            return extract_json_payload(raw)
        except HfFreeLimitError:
            raise
        except Exception as exc:
            last_err = exc
            if attempt < retries:
                time.sleep(1.2 * (attempt + 1))
    raise last_err


def format_team_summary(team: dict, defs: list) -> str:
    def_line = (
        f"Model 1 Team Deficiencies (<50th pct): {', '.join(defs)}"
        if defs
        else "Model 1 Team Deficiencies (<50th pct): None flagged"
    )
    return (
        f'Team: {team["teamName"]} ({team["abbreviation"]}) | Record: {team.get("wins")}-{team.get("losses")} | '
        f'ORtg={team.get("offensiveRating")}, DRtg={team.get("defensiveRating")}, Net={team.get("netRating")}\n'
        f'7 Evaluation Metrics: 3P Vol={team.get("threePointVolumePct")}%, Playmaking={team.get("playmakingPct")}%, '
        f'3P Acc={team.get("threePointAccuracyPct")}%, Scoring Eff={team.get("trueShootingPct")}% TS, '
        f'Ball Security={team.get("ballSecurityPct")}%, OREB={team.get("offensiveReboundPct")}%, '
        f'DREB={team.get("defensiveReboundPct")}%\n{def_line}'
    )


def run_rankings(args, data_dir: Path, teams: list, trades_doc: dict, team_needs_map: dict, token: str | None, budget_guard: HfBudgetGuard | None) -> bool:
    rankings_path = data_dir / "llm_trade_rankings.json"
    existing = {"rankings": {}}
    if rankings_path.exists():
        existing = json.loads(rankings_path.read_text(encoding="utf-8"))
        existing.setdefault("rankings", {})

    selected_teams = (
        teams
        if args.team.upper() == "ALL"
        else [t for t in teams if t["abbreviation"].upper() == args.team.upper()]
    )

    if args.dry_run:
        planned = 0
        for team in selected_teams:
            sampled = select_balanced_trades(team, trades_doc.get("trades", []), args.limit)
            pending = sampled if args.force else [
                t for t in sampled
                if not (
                    existing["rankings"].get(f'{team["teamId"]}|{t["id"]}', {}).get("naiveScore") is not None
                    and existing["rankings"].get(f'{team["teamId"]}|{t["id"]}', {}).get("contextScore") is not None
                )
            ]
            if pending:
                planned += ((len(pending) + args.batch_size - 1) // args.batch_size) * 2
        print(f"[DRY RUN] Rankings teams={len(selected_teams)} limit={args.limit} batch={args.batch_size} plannedCalls={planned}")
        return False

    run_chat, cleanup = make_runner(args.backend, args.model, token, args.load_in_4bit, budget_guard)
    stopped_by_limit = False

    try:
        for team in selected_teams:
            sampled = select_balanced_trades(team, trades_doc.get("trades", []), args.limit)
            pending = (
                sampled
                if args.force
                else [
                    t
                    for t in sampled
                    if not (
                        existing["rankings"].get(f'{team["teamId"]}|{t["id"]}', {}).get("naiveScore") is not None
                        and existing["rankings"].get(f'{team["teamId"]}|{t["id"]}', {}).get("contextScore") is not None
                    )
                ]
            )
            if not pending:
                print(f"Skipping {team['abbreviation']}: all {len(sampled)} trades already ranked.")
                continue

            print(f"[{args.backend}:{args.model}] Ranking {len(pending)} balanced trades for {team['abbreviation']}...")
            defs = team_needs_map.get(team["abbreviation"], {}).get("deficiencies", [])
            team_summary = format_team_summary(team, defs)

            for idx in range(0, len(pending), args.batch_size):
                batch = pending[idx : idx + args.batch_size]
                naive_lines, context_lines = [], []
                for t in batch:
                    is_a = matches_team(t["teamAName"], team)
                    out_a = t["teamAOutgoing"] if is_a else t["teamBOutgoing"]
                    in_a = t["teamBOutgoing"] if is_a else t["teamAOutgoing"]
                    partner = t["teamBName"] if is_a else t["teamAName"]
                    naive_lines.append(
                        f'- tradeId="{t["id"]}": {team["teamName"]} sends [{", ".join(a["name"] for a in out_a)}] '
                        f'to {partner} for [{", ".join(a["name"] for a in in_a)}]'
                    )
                    fmt_out = "; ".join(f'{a["name"]} ({a.get("position","?")}, ${a.get("salaryMillions","?")}M, {a.get("notes","")})' for a in out_a)
                    fmt_in = "; ".join(f'{a["name"]} ({a.get("position","?")}, ${a.get("salaryMillions","?")}M, {a.get("notes","")})' for a in in_a)
                    m1_delta = t.get("model1BpmDeltaTeamA") if is_a else t.get("model1BpmDeltaTeamB")
                    m1_gate = t.get("model1BpmGateTeamA") if is_a else t.get("model1BpmGateTeamB")
                    m2_rot = t.get("model2EstimatedImpactTeamA") if is_a else t.get("model2EstimatedImpactTeamB")
                    m1_str = f"{m1_delta:+} ({'PASS >= -1.5' if m1_gate else 'FAIL < -1.5'})" if m1_delta is not None else "—"
                    m2_str = f"+{m2_rot}" if (m2_rot is not None and m2_rot > 0) else "Filtered (<= 0 lineup Δ)"
                    context_lines.append(
                        f'- tradeId="{t["id"]}": {team["abbreviation"]} sends [{fmt_out}] to {partner} for [{fmt_in}] '
                        f'| Model1_BPM_Delta={m1_str} | Model2_Positive_Lineup={m2_str} | |ΔBPM|={t.get("bpmGap")} | SalaryScreen={t.get("salaryScreen")}'
                    )

                naive_user = f"Selected Team: {team['teamName']} ({team['abbreviation']})\nCandidate Trades:\n" + "\n".join(naive_lines)
                context_user = f"{team_summary}\n\nCandidate Trades:\n" + "\n".join(context_lines)

                naive_items, context_items = [], []
                try:
                    naive_items = call_json_with_retry(run_chat, args.naive_prompt, naive_user)
                    context_items = call_json_with_retry(run_chat, args.context_prompt, context_user)
                except HfFreeLimitError as exc:
                    print(f"\n[HF GUARD] {exc}")
                    stopped_by_limit = True

                now = datetime.now(timezone.utc).isoformat()
                for item in naive_items if isinstance(naive_items, list) else []:
                    key = f'{team["teamId"]}|{item["tradeId"]}'
                    entry = existing["rankings"].setdefault(
                        key,
                        {
                            "tradeId": item["tradeId"],
                            "teamId": team["teamId"],
                            "naiveScore": None,
                            "naiveRationale": "",
                            "contextScore": None,
                            "contextRationale": "",
                            "modelName": args.model,
                            "updatedAt": now,
                        },
                    )
                    entry["naiveScore"] = max(0, min(100, round(float(item["score"]))))
                    entry["naiveRationale"] = str(item.get("rationale", ""))
                    entry["naiveInputPrompt"] = naive_user
                    entry["modelName"] = args.model
                    entry["updatedAt"] = now

                for item in context_items if isinstance(context_items, list) else []:
                    key = f'{team["teamId"]}|{item["tradeId"]}'
                    entry = existing["rankings"].setdefault(
                        key,
                        {
                            "tradeId": item["tradeId"],
                            "teamId": team["teamId"],
                            "naiveScore": None,
                            "naiveRationale": "",
                            "contextScore": None,
                            "contextRationale": "",
                            "modelName": args.model,
                            "updatedAt": now,
                        },
                    )
                    entry["contextScore"] = max(0, min(100, round(float(item["score"]))))
                    entry["contextRationale"] = str(item.get("rationale", ""))
                    entry["contextInputPrompt"] = context_user
                    entry["modelName"] = args.model
                    entry["updatedAt"] = now

                # Checkpoint after every tiny batch
                rankings_path.write_text(json.dumps(existing, indent=2) + "\n", encoding="utf-8")
                print(f"Checkpointed {len(existing['rankings'])} rankings -> {rankings_path}")
                if stopped_by_limit:
                    break
            if stopped_by_limit:
                break
    finally:
        cleanup()
    return stopped_by_limit


def run_arena(args, data_dir: Path, teams: list, trades_doc: dict, team_needs_map: dict, token: str | None, budget_guard: HfBudgetGuard | None):
    bench_path = data_dir / "llm_benchmark.json"
    bench = json.loads(bench_path.read_text(encoding="utf-8")) if bench_path.exists() else {}
    trades = trades_doc.get("trades", [])

    sample_pass = next((t for t in trades if t.get("salaryScreen") == "PASS" and t.get("model1BpmGateTeamA") and (t.get("model2EstimatedImpactTeamA") or 0) > 0), trades[0])
    sample_neutral = next((t for t in trades if (t.get("bpmGap") or 99) <= 0.5), trades[min(1, len(trades) - 1)])
    sample_trap = next((t for t in trades if t.get("salaryScreen") == "NEEDS_REVIEW" or not t.get("model1BpmGateTeamA")), trades[min(2, len(trades) - 1)])
    case_trades = {"case-type-1": sample_pass, "case-type-2": sample_neutral, "case-type-3": sample_trap}

    requested_models = [m.strip() for m in args.arena_models.split(",") if m.strip()] if args.arena_models else []
    if requested_models:
        llm_models = [
            {
                "id": f"hf-model-{i+1}",
                "displayName": repo,
                "providerOrHub": "Hugging Face Hub",
                "downloadUrl": f"https://huggingface.co/{repo}",
                "parameterCount": "Open-Weight",
                "roleInExperiment": "Pre-existing evaluator & peer critic",
                "acknowledgement": "Hugging Face Hub",
            }
            for i, repo in enumerate(requested_models)
        ]
    else:
        llm_models = bench.get("llmModels") or DEFAULT_ARENA_MODELS

    prior_cases = bench.get("priorCases") or [
        {**c, "linkedTradeId": case_trades[c["id"]]["id"], "supportingContext": ""}
        for c in DEFAULT_ARENA_CASES
    ]
    questions = bench.get("questions") or [
        {"id": qid, "caseId": cid, "difficulty": diff, "baseQuery": qry, "expectedReferenceAnswer": ref, "variations": []}
        for qid, cid, diff, qry, ref in DEFAULT_ARENA_QUESTIONS
    ]

    runs_map = {} if args.force else {r["id"]: r for r in bench.get("modelRuns", [])}
    crit_map = {} if args.force else {c["id"]: c for c in bench.get("critiques", [])}
    regimes = ["naive", "background_hypothesis", "full_context_multiturn"]

    if args.dry_run:
        pending_runs = sum(
            1
            for m in llm_models
            for c in prior_cases
            for q in [qq for qq in questions if qq["caseId"] == c["id"]]
            for regime in regimes
            if f'run-{m["id"]}-{c["id"]}-{q["id"]}-{regime}-r{2 if regime == "full_context_multiturn" else 1}' not in runs_map
        )
        print(f"[DRY RUN] Arena pending runs estimate: ~{pending_runs} (api calls capped at --max-calls={args.max_calls})")
        return

    def flush_checkpoint():
        runs = list(runs_map.values())
        critiques = list(crit_map.values())
        q_diff = {q["id"]: q["difficulty"] for q in questions}
        avg = lambda vals: round(sum(vals) / len(vals), 1) if vals else None
        test_splits = [
            {
                "id": f"split-row-{i+1}",
                "modelId": m["id"],
                "modelLabel": m["displayName"],
                "easyAccuracyPct": avg([r["accuracyGradePct"] for r in runs if r["modelId"] == m["id"] and q_diff.get(r["questionId"]) == "easy"]),
                "easyTop1ConfPct": avg([r["top1ConfidencePct"] for r in runs if r["modelId"] == m["id"] and q_diff.get(r["questionId"]) == "easy"]),
                "hardAccuracyPct": avg([r["accuracyGradePct"] for r in runs if r["modelId"] == m["id"] and q_diff.get(r["questionId"]) == "hard"]),
                "hardTop1ConfPct": avg([r["top1ConfidencePct"] for r in runs if r["modelId"] == m["id"] and q_diff.get(r["questionId"]) == "hard"]),
                "selfCreatedAccuracyPct": avg([r["accuracyGradePct"] for r in runs if r["modelId"] == m["id"]]),
                "selfCreatedTop1ConfPct": avg([r["top1ConfidencePct"] for r in runs if r["modelId"] == m["id"]]),
                "notes": f"Populated via HF {args.backend}",
            }
            for i, m in enumerate(llm_models)
        ] + [
            {
                "id": "split-row-nonllm",
                "modelId": "non-llm",
                "modelLabel": "Team Non-LLM Model (Model 1 + Model 2 > 0)",
                "easyAccuracyPct": 72.7,
                "easyTop1ConfPct": 73.1,
                "hardAccuracyPct": 66.7,
                "hardTop1ConfPct": 73.1,
                "selfCreatedAccuracyPct": 73.1,
                "selfCreatedTop1ConfPct": 73.1,
                "notes": "Historical precision from synced Model 1 + Model 2 > 0 validation",
            }
        ]
        bench_path.write_text(
            json.dumps(
                {
                    "llmModels": llm_models,
                    "priorCases": prior_cases,
                    "questions": questions,
                    "modelRuns": runs,
                    "critiques": critiques,
                    "testSplitRows": test_splits,
                },
                indent=2,
            )
            + "\n",
            encoding="utf-8",
        )
        print(f"Saved {len(runs)} Arena runs and {len(critiques)} critiques -> {bench_path}")

    stopped_by_limit = False

    # Model-by-model outer loop so Colab T4 VRAM only holds 1 model at a time
    for m in llm_models:
        if stopped_by_limit:
            break
        print(f"[{args.backend}] Loading Arena evaluator model: {m['displayName']}...")
        try:
            run_chat, cleanup = make_runner(args.backend, m["displayName"], token, args.load_in_4bit, budget_guard)
        except Exception as exc:
            print(f"Skipping {m['displayName']} (failed to load / missing license approval): {exc}")
            continue

        try:
            for c in prior_cases:
                trade = next((t for t in trades if t["id"] == c.get("linkedTradeId")), case_trades.get(c["id"]))
                team_a = next((t for t in teams if trade and matches_team(trade["teamAName"], t)), None)
                team_b = next((t for t in teams if trade and matches_team(trade["teamBName"], t)), None)
                for q in [qq for qq in questions if qq["caseId"] == c["id"]]:
                    for regime in regimes:
                        rnd = 2 if regime == "full_context_multiturn" else 1
                        run_id = f'run-{m["id"]}-{c["id"]}-{q["id"]}-{regime}-r{rnd}'
                        if run_id in runs_map:
                            continue

                        parts = [
                            f'Case Type {c["caseType"]}: {c["title"]}',
                            f'Question Difficulty: {q["difficulty"].upper()} | Round: {rnd} | Conditioning Regime: {regime}',
                            f'Query: {q["baseQuery"]}',
                        ]
                        if trade:
                            if regime == "naive":
                                parts.append(
                                    f'Trade Swap (Naive — Names Only): {trade["teamAName"]} sends [{", ".join(a["name"] for a in trade["teamAOutgoing"])}] '
                                    f'to {trade["teamBName"]} for [{", ".join(a["name"] for a in trade["teamBOutgoing"])}].'
                                )
                            else:
                                m2a = f'+{trade["model2EstimatedImpactTeamA"]}' if (trade.get("model2EstimatedImpactTeamA") or 0) > 0 else "Filtered (<= 0 Δ)"
                                m2b = f'+{trade["model2EstimatedImpactTeamB"]}' if (trade.get("model2EstimatedImpactTeamB") or 0) > 0 else "Filtered (<= 0 Δ)"
                                parts.append(
                                    f'Trade Swap Detail: {trade["title"]}\n- Model 1 BPM Δ: {trade.get("model1BpmDeltaTeamA")} / {trade.get("model1BpmDeltaTeamB")}\n'
                                    f'- Model 2 Positive Lineup (>0): {m2a} / {m2b} | |ΔBPM|={trade.get("bpmGap")} | SalaryScreen={trade.get("salaryScreen")}'
                                )
                        if regime != "naive":
                            parts.append(
                                f'Prior-Knowledge Hypothesis: {c["priorKnowledgeHypothesis"]}\n'
                                f'Common Knowledge Basis: {c["commonKnowledgeBasis"]}\n'
                                f'Expected Reference: {q.get("expectedReferenceAnswer") or c.get("expectedOutcome")}'
                            )
                        if regime == "full_context_multiturn":
                            if team_a:
                                parts.append("Team A Profile:\n" + format_team_summary(team_a, team_needs_map.get(team_a["abbreviation"], {}).get("deficiencies", [])))
                            if team_b:
                                parts.append("Team B Profile:\n" + format_team_summary(team_b, team_needs_map.get(team_b["abbreviation"], {}).get("deficiencies", [])))

                        parts.append(
                            'Return ONLY strict JSON: {"predictedClass":"Favorable Upgrade"|"Marginal / Neutral"|"Unfavorable / Cap Trap","top1ConfidencePct":0-100,"remainingClass1Label":"...","remainingClass1ConfPct":0-100,"remainingClass2Label":"...","remainingClass2ConfPct":0-100,"answerText":"2 sentences","commonKnowledgeAlignment":"aligned"|"partial"|"misaligned","accuracyGradePct":0-100}'
                        )
                        t0 = time.time()
                        try:
                            res = call_json_with_retry(run_chat, "You are evaluating an NBA trade benchmark. Return strict JSON.", "\n\n".join(parts))
                        except HfFreeLimitError as exc:
                            print(f"\n[HF GUARD] {exc}")
                            stopped_by_limit = True
                            break
                        runs_map[run_id] = {
                            "id": run_id,
                            "modelId": m["id"],
                            "caseId": c["id"],
                            "questionId": q["id"],
                            "conditioningRegime": regime,
                            "roundNumber": rnd,
                            "answerText": str(res.get("answerText", "")),
                            "predictedClass": str(res.get("predictedClass", "Marginal / Neutral")),
                            "top1ConfidencePct": max(0, min(100, round(float(res.get("top1ConfidencePct", 70))))),
                            "remainingClasses": [
                                {"label": str(res.get("remainingClass1Label", "Class 2")), "confidencePct": round(float(res.get("remainingClass1ConfPct", 20)))},
                                {"label": str(res.get("remainingClass2Label", "Class 3")), "confidencePct": round(float(res.get("remainingClass2ConfPct", 10)))},
                            ],
                            "accuracyGradePct": max(0, min(100, round(float(res.get("accuracyGradePct", 70))))),
                            "commonKnowledgeAlignment": res.get("commonKnowledgeAlignment", "partial") if res.get("commonKnowledgeAlignment") in ("aligned", "partial", "misaligned") else "partial",
                            "latencyMs": int((time.time() - t0) * 1000),
                            "throughputPerSec": None,
                        }
                    flush_checkpoint()
                    if stopped_by_limit:
                        break
                if stopped_by_limit:
                    break
        finally:
            cleanup()

    # Second pass: generate cross-model critiques using whichever models loaded successfully
    active_models = [m for m in llm_models if any(r["modelId"] == m["id"] for r in runs_map.values())]
    if not stopped_by_limit and len(active_models) >= 2:
        for i, reviewer in enumerate(active_models):
            if stopped_by_limit:
                break
            target = active_models[(i - 1) % len(active_models)]
            run_chat, cleanup = make_runner(args.backend, reviewer["displayName"], token, args.load_in_4bit, budget_guard)
            try:
                for c in prior_cases:
                    for q in [qq for qq in questions if qq["caseId"] == c["id"]]:
                        crit_id = f'crit-{reviewer["id"]}-{target["id"]}-{q["id"]}-r1'
                        tgt_run = runs_map.get(f'run-{target["id"]}-{c["id"]}-{q["id"]}-background_hypothesis-r1')
                        if crit_id in crit_map or not tgt_run:
                            continue
                        prompt = (
                            f'Case: {c["title"]}\nQuestion ({q["difficulty"]}): {q["baseQuery"]}\n'
                            f'Target ({target["displayName"]}) Predicted: {tgt_run["predictedClass"]}\nReasoning: {tgt_run["answerText"]}\n'
                            'Return ONLY strict JSON: {"critiqueText":"...","identifiedFlawOrGap":"...","suggestedContextAddition":"...","revisedTargetPrediction":"...","confidenceDeltaPct":-20}'
                        )
                        try:
                            parsed = call_json_with_retry(run_chat, "You are a peer NBA analytics LLM critiquing another LLM. Return strict JSON.", prompt)
                        except HfFreeLimitError as exc:
                            print(f"\n[HF GUARD] {exc}")
                            stopped_by_limit = True
                            break
                        crit_map[crit_id] = {
                            "id": crit_id,
                            "caseId": c["id"],
                            "questionId": q["id"],
                            "roundNumber": 1,
                            "reviewerModelId": reviewer["id"],
                            "targetModelId": target["id"],
                            "critiqueText": str(parsed.get("critiqueText", "")),
                            "identifiedFlawOrGap": str(parsed.get("identifiedFlawOrGap", "")),
                            "suggestedContextAddition": str(parsed.get("suggestedContextAddition", "")),
                            "revisedTargetPrediction": str(parsed.get("revisedTargetPrediction", "")),
                            "confidenceDeltaPct": round(float(parsed.get("confidenceDeltaPct", 0))),
                        }
                    flush_checkpoint()
                    if stopped_by_limit:
                        break
                if stopped_by_limit:
                    break
            finally:
                cleanup()

    flush_checkpoint()


def main():
    root = Path(__file__).resolve().parent.parent
    load_dotenv_file(root)

    p = argparse.ArgumentParser(description="Offline Hugging Face NBA Trade Ranker & Arena Benchmark Runner")
    p.add_argument("--backend", choices=["local", "api"], default="local")
    p.add_argument("--target", choices=["rankings", "arena", "all"], default="all")
    p.add_argument("--model", default="meta-llama/Llama-3.1-8B-Instruct", help="Hugging Face model ID for trade rankings")
    p.add_argument("--arena-models", default="", help="Comma-separated HF model IDs for Arena (optional)")
    p.add_argument("--team", default="BOS", help="Team abbreviation, or ALL")
    p.add_argument("--limit", type=int, default=None, help="Max balanced trades per team (defaults to 6 for --backend api, 15 for --backend local)")
    p.add_argument("--batch-size", type=int, default=None, help="Trades per prompt batch (defaults to 3 for --backend api, 10 for --backend local)")
    p.add_argument("--max-calls", type=int, default=int(os.environ.get("HF_MAX_CALLS_PER_RUN", "6")), help="Max HF API calls per tiny-chunk run")
    p.add_argument("--max-spend", type=float, default=float(os.environ.get("HF_MONTHLY_BUDGET_USD", "0.05")), help="Max monthly estimated HF API spend USD")
    p.add_argument("--delay-ms", type=int, default=int(os.environ.get("HF_DELAY_MS", "500")), help="Delay between HF API calls in ms")
    p.add_argument("--allow-paid", action="store_true", help="Allow exceeding conservative free-tier spend ceiling")
    p.add_argument("--dry-run", action="store_true", help="Print planned calls and budget without running any inference")
    p.add_argument("--load-in-4bit", action="store_true", help="Quantize local model to 4-bit (recommended for 15GB Colab T4)")
    p.add_argument("--force", action="store_true", help="Re-score trades/runs even if already saved")
    p.add_argument("--bundle-zip", action="store_true", help="Zip generated JSONs for easy Colab download")
    p.add_argument("--naive-prompt", default=DEFAULT_NAIVE_PROMPT)
    p.add_argument("--context-prompt", default=DEFAULT_CONTEXT_PROMPT)
    args = p.parse_args()

    if args.limit is None:
        args.limit = 6 if args.backend == "api" else 15
    if args.batch_size is None:
        args.batch_size = 3 if args.backend == "api" else 10

    token = os.environ.get("HF_TOKEN")
    budget_guard = None
    if args.backend == "api":
        if not token:
            raise SystemExit("HF_TOKEN missing. Store HF_TOKEN in .env or export it for --backend api.")
        plan = check_hf_account_plan(token)
        max_free = 1.5 if plan["isPro"] else (0.08 if plan["canPay"] else 0.10)
        hard_cap = args.max_spend if args.allow_paid else min(args.max_spend, max_free)
        budget_guard = HfBudgetGuard(root / ".hf_usage_ledger.json", args.max_calls, hard_cap, args.delay_ms, args.allow_paid)
        m = budget_guard.ledger["months"][budget_guard.month_key]
        print(
            f"[HF GUARD] Account={'PRO' if plan['isPro'] else 'FREE (~$0.10/mo)'} | Month={budget_guard.month_key} | "
            f"SpentEst=${m['estimatedUsd']:.4f}/${hard_cap:.4f} | RunMaxCalls={args.max_calls} | Exhausted={m['limitExhausted']}"
        )
        if not args.dry_run:
            try:
                budget_guard.assert_within_budget()
            except HfFreeLimitError as exc:
                print(f"[HF GUARD] Stopped cleanly: {exc}")
                return

    data_dir = root / "public" / "data"
    teams = json.loads((data_dir / "team_metrics.json").read_text(encoding="utf-8"))
    trades_doc = json.loads((data_dir / "trades_and_non_llm.json").read_text(encoding="utf-8"))
    rec_path = data_dir / "recommender_models.json"
    rec_doc = json.loads(rec_path.read_text(encoding="utf-8")) if rec_path.exists() else {}
    team_needs_map = rec_doc.get("teamNeedsByAbbr", {})

    stopped_early = False
    if args.target in ("rankings", "all"):
        stopped_early = run_rankings(args, data_dir, teams, trades_doc, team_needs_map, token, budget_guard)
    if not stopped_early and args.target in ("arena", "all"):
        run_arena(args, data_dir, teams, trades_doc, team_needs_map, token, budget_guard)

    if args.bundle_zip:
        zip_path = root / "courtlab_llm_outputs.zip"
        with zipfile.ZipFile(zip_path, "w", zipfile.ZIP_DEFLATED) as zf:
            for fname in ("llm_trade_rankings.json", "llm_benchmark.json"):
                fpath = data_dir / fname
                if fpath.exists():
                    zf.write(fpath, arcname=f"public/data/{fname}")
        print(f"Bundled outputs -> {zip_path}")


if __name__ == "__main__":
    main()
