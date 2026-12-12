#!/usr/bin/env python3
"""
CourtLab Local Hugging Face `transformers` Runner
------------------------------------------------
Runs the pre-generated prompts in `local_llm/prompts/` locally on your laptop
(Apple Silicon MPS, NVIDIA CUDA + optional 4-bit, or CPU) using Hugging Face
`transformers` — completely free and offline after model download.

Outputs (matching CourtLab's exact web-app schemas):
  - public/data/llm_trade_rankings.json  (Arm 1 Naive vs. Arm 3 Context scores)
  - public/data/llm_benchmark.json       (Cases 1-3 x Easy/Med/Hard x 3 Regimes + Critiques)

Quick start:
  pip install -r local_llm/requirements.txt
  python local_llm/run_local_transformers.py --dry-run
  python local_llm/run_local_transformers.py --preset quick
  python local_llm/run_local_transformers.py --preset laptop
"""

import argparse
import gc
import json
import os
import re
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Any


SCRIPT_DIR = Path(__file__).resolve().parent
REPO_ROOT = SCRIPT_DIR.parent
DEFAULT_PROMPTS_DIR = SCRIPT_DIR / "prompts"
DEFAULT_OUT_DIR = (
    REPO_ROOT / "public" / "data"
    if (REPO_ROOT / "public" / "data").exists()
    else SCRIPT_DIR / "outputs"
)

DEFAULT_LAPTOP_RANKING_MODEL = "Qwen/Qwen2.5-3B-Instruct"
DEFAULT_LAPTOP_ARENA_MODELS = [
    "Qwen/Qwen2.5-1.5B-Instruct",
    "Qwen/Qwen2.5-3B-Instruct",
    "Qwen/Qwen2.5-7B-Instruct",
]

VALID_CLASSES = (
    "Favorable Upgrade",
    "Marginal / Neutral",
    "Unfavorable / Cap Trap",
)


def make_model_slug(repo_id: str) -> str:
    slug = re.sub(r"[^a-z0-9]+", "-", repo_id.lower()).strip("-")
    return slug


def infer_param_label(repo_id: str) -> str:
    match = re.search(r"(\d+(?:\.\d+)?[bBmM])", repo_id)
    if match:
        return match.group(1).upper()
    if "mini" in repo_id.lower():
        return "3.8B"
    return "Open-Weight"


def build_model_config(repo_id: str, idx: int) -> dict[str, str]:
    params = infer_param_label(repo_id)
    roles = [
        f"Compact local baseline evaluator ({params})",
        f"Mid-tier local evaluator & peer critic ({params})",
        f"Larger local arbiter & cross-model critic ({params})",
    ]
    return {
        "id": make_model_slug(repo_id),
        "displayName": repo_id,
        "providerOrHub": "Hugging Face Hub (Local transformers)",
        "downloadUrl": f"https://huggingface.co/{repo_id}",
        "parameterCount": params,
        "roleInExperiment": roles[idx] if idx < len(roles) else f"Local evaluator ({params})",
        "acknowledgement": f"{repo_id} via Hugging Face transformers",
    }


def extract_json_payload(raw_text: str) -> Any:
    cleaned = re.sub(r"<think>[\s\S]*?</think>", "", raw_text or "", flags=re.IGNORECASE).strip()

    fenced = re.findall(r"```(?:json)?\s*([\s\S]*?)```", cleaned, flags=re.IGNORECASE)
    candidates = [block.strip() for block in fenced if block.strip()] + [cleaned]

    for cand in candidates:
        try:
            return json.loads(cand)
        except Exception:
            pass

        arr_start, arr_end = cand.find("["), cand.rfind("]")
        obj_start, obj_end = cand.find("{"), cand.rfind("}")

        slices: list[str] = []
        if arr_start != -1 and arr_end > arr_start and (obj_start == -1 or arr_start < obj_start):
            slices.append(cand[arr_start : arr_end + 1])
        if obj_start != -1 and obj_end > obj_start:
            slices.append(cand[obj_start : obj_end + 1])
        if arr_start != -1 and arr_end > arr_start:
            slices.append(cand[arr_start : arr_end + 1])

        for s in slices:
            # Remove trailing commas before } or ] that small local models occasionally emit
            repaired = re.sub(r",\s*([}\]])", r"\1", s)
            try:
                return json.loads(repaired)
            except Exception:
                continue

    raise ValueError(f"Model output did not contain valid JSON: {cleaned[:220]!r}")


def normalize_predicted_class(raw_label: str) -> str:
    low = (raw_label or "").strip().lower()
    if (
        re.search(r"\bunfavorable\b", low)
        or "not favorable" in low
        or "cap" in low
        or "trap" in low
        or "fail" in low
    ):
        return "Unfavorable / Cap Trap"
    if "marginal" in low or "neutral" in low or "lateral" in low:
        return "Marginal / Neutral"
    if re.search(r"\bfavorable\b", low) or "upgrade" in low:
        return "Favorable Upgrade"
    return raw_label.strip() or "Marginal / Neutral"


def grade_against_reference(predicted_class: str, expected_ref: str, model_grade: Any) -> int:
    pred = normalize_predicted_class(predicted_class)
    exp = normalize_predicted_class(expected_ref)
    if pred == exp:
        try:
            val = round(float(model_grade))
            return max(75, min(100, val)) if 0 <= val <= 100 else 95
        except Exception:
            return 95
    if pred == "Marginal / Neutral" or exp == "Marginal / Neutral":
        return 45
    return 15


class LocalTransformersRunner:
    """Loads one Hugging Face CausalLM at a time using `transformers`."""

    def __init__(
        self,
        model_id: str,
        load_in_4bit: bool = False,
        max_new_tokens: int = 700,
        hf_token: str | None = None,
    ):
        import torch
        from transformers import AutoModelForCausalLM, AutoTokenizer

        self.torch = torch
        self.model_id = model_id
        self.max_new_tokens = max_new_tokens

        if torch.cuda.is_available():
            self.device_kind = "cuda"
        elif hasattr(torch.backends, "mps") and torch.backends.mps.is_available():
            self.device_kind = "mps"
        else:
            self.device_kind = "cpu"

        print(f"[transformers] Loading {model_id} on device={self.device_kind} (4bit={load_in_4bit})...")
        self.tokenizer = AutoTokenizer.from_pretrained(model_id, token=hf_token)
        if self.tokenizer.pad_token_id is None and self.tokenizer.eos_token_id is not None:
            self.tokenizer.pad_token_id = self.tokenizer.eos_token_id

        model_kwargs: dict[str, Any] = {"token": hf_token}

        if self.device_kind == "cuda":
            if load_in_4bit:
                from transformers import BitsAndBytesConfig

                compute_dtype = (
                    torch.bfloat16 if torch.cuda.is_bf16_supported() else torch.float16
                )
                model_kwargs["quantization_config"] = BitsAndBytesConfig(
                    load_in_4bit=True,
                    bnb_4bit_quant_type="nf4",
                    bnb_4bit_compute_dtype=compute_dtype,
                )
                model_kwargs["device_map"] = "auto"
            else:
                model_kwargs["torch_dtype"] = (
                    torch.bfloat16 if torch.cuda.is_bf16_supported() else torch.float16
                )
                model_kwargs["device_map"] = "auto"
        elif self.device_kind == "mps":
            model_kwargs["torch_dtype"] = torch.float16
        else:
            model_kwargs["torch_dtype"] = torch.float32

        self.model = AutoModelForCausalLM.from_pretrained(model_id, **model_kwargs)
        if self.device_kind in ("mps", "cpu"):
            self.model = self.model.to(self.device_kind)
        self.model.eval()

    def _format_prompt(self, system_prompt: str, user_prompt: str) -> str:
        messages = [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user_prompt},
        ]
        if hasattr(self.tokenizer, "apply_chat_template") and self.tokenizer.chat_template:
            try:
                return self.tokenizer.apply_chat_template(
                    messages, tokenize=False, add_generation_prompt=True
                )
            except Exception:
                # Some templates (e.g., Gemma) only accept user/assistant roles
                merged = [{"role": "user", "content": f"{system_prompt}\n\n{user_prompt}"}]
                return self.tokenizer.apply_chat_template(
                    merged, tokenize=False, add_generation_prompt=True
                )
        return f"System: {system_prompt}\n\nUser: {user_prompt}\n\nAssistant JSON:\n"

    def generate_text(self, system_prompt: str, user_prompt: str) -> tuple[str, int, float]:
        prompt_text = self._format_prompt(system_prompt, user_prompt)
        inputs = self.tokenizer(prompt_text, return_tensors="pt")
        target_device = (
            self.model.device if hasattr(self.model, "device") else self.torch.device(self.device_kind)
        )
        inputs = {k: v.to(target_device) for k, v in inputs.items()}
        input_len = inputs["input_ids"].shape[1]

        t0 = time.perf_counter()
        with self.torch.inference_mode():
            output_ids = self.model.generate(
                **inputs,
                max_new_tokens=self.max_new_tokens,
                do_sample=False,
                pad_token_id=self.tokenizer.pad_token_id,
                eos_token_id=self.tokenizer.eos_token_id,
            )
        elapsed = max(0.001, time.perf_counter() - t0)
        new_tokens = output_ids[0][input_len:]
        gen_count = int(new_tokens.shape[0])
        tok_per_sec = round(gen_count / elapsed, 2)
        text = self.tokenizer.decode(new_tokens, skip_special_tokens=True).strip()
        return text, int(elapsed * 1000), tok_per_sec

    def generate_json(self, system_prompt: str, user_prompt: str, retries: int = 2) -> tuple[Any, int, float]:
        last_err: Exception | None = None
        for attempt in range(retries + 1):
            extra = (
                ""
                if attempt == 0
                else "\n\nCRITICAL: Your previous reply was not valid JSON. Output ONLY raw JSON starting with { or [."
            )
            text, latency_ms, tps = self.generate_text(system_prompt, user_prompt + extra)
            try:
                return extract_json_payload(text), latency_ms, tps
            except Exception as exc:
                last_err = exc
                print(f"  [retry {attempt + 1}/{retries}] JSON parse failed: {exc}")
        raise RuntimeError(f"Failed to parse JSON after {retries + 1} attempts: {last_err}")

    def unload(self):
        model = getattr(self, "model", None)
        tokenizer = getattr(self, "tokenizer", None)
        self.model = None
        self.tokenizer = None
        del model, tokenizer
        gc.collect()
        if self.device_kind == "cuda":
            self.torch.cuda.empty_cache()
        elif self.device_kind == "mps" and hasattr(self.torch, "mps"):
            try:
                self.torch.mps.empty_cache()
            except Exception:
                pass


def load_jsonl(path: Path) -> list[dict[str, Any]]:
    if not path.exists():
        raise SystemExit(
            f"Prompt file missing: {path}\nRun `node scripts/export_local_prompts.mjs` first."
        )
    rows: list[dict[str, Any]] = []
    for line in path.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if line:
            rows.append(json.loads(line))
    return rows


def load_json_or_default(path: Path, default: dict[str, Any]) -> dict[str, Any]:
    if path.exists():
        try:
            data = json.loads(path.read_text(encoding="utf-8"))
            if isinstance(data, dict):
                return data
        except Exception:
            pass
    return json.loads(json.dumps(default))


def save_json(path: Path, payload: dict[str, Any]):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(payload, indent=2) + "\n", encoding="utf-8")


def filter_ranking_prompts(
    records: list[dict[str, Any]],
    team_filter: str,
    max_batches_per_team: int | None,
) -> list[dict[str, Any]]:
    wanted_teams = (
        None
        if team_filter.upper() == "ALL"
        else {t.strip().upper() for t in team_filter.split(",") if t.strip()}
    )
    filtered = []
    for rec in records:
        if wanted_teams and rec["teamAbbr"].upper() not in wanted_teams:
            continue
        if max_batches_per_team is not None and int(rec["batchIndex"]) > max_batches_per_team:
            continue
        filtered.append(rec)
    return filtered


def run_trade_rankings(
    args,
    prompts_dir: Path,
    out_dir: Path,
    hf_token: str | None,
):
    ranking_prompts = load_jsonl(prompts_dir / "trade_ranking_prompts.jsonl")
    selected = filter_ranking_prompts(
        ranking_prompts, args.team, args.max_batches_per_team
    )

    out_path = out_dir / "llm_trade_rankings.json"
    existing = load_json_or_default(out_path, {"rankings": {}})
    existing.setdefault("rankings", {})

    pending: list[dict[str, Any]] = []
    for rec in selected:
        if args.force:
            pending.append(rec)
            continue
        arm = rec["arm"]
        score_key = "naiveScore" if arm == "naive" else "contextScore"
        all_done = all(
            existing["rankings"].get(f'{rec["teamId"]}|{tid}', {}).get(score_key) is not None
            for tid in rec["tradeIds"]
        )
        if not all_done:
            pending.append(rec)

    if args.smoke_test:
        pending = pending[:2]

    print(
        f"[RANKINGS] model={args.ranking_model} | selectedPrompts={len(selected)} | pendingPrompts={len(pending)}"
    )
    if args.dry_run or not pending:
        return

    runner = LocalTransformersRunner(
        model_id=args.ranking_model,
        load_in_4bit=args.load_in_4bit,
        max_new_tokens=args.max_new_tokens,
        hf_token=hf_token,
    )
    try:
        for idx, rec in enumerate(pending, start=1):
            print(
                f"  [{idx}/{len(pending)}] {rec['teamAbbr']} batch={rec['batchIndex']} arm={rec['arm']} ({len(rec['tradeIds'])} trades)..."
            )
            try:
                parsed, latency_ms, tps = runner.generate_json(
                    rec["systemPrompt"], rec["userPrompt"]
                )
            except Exception as exc:
                print(f"    [WARN] Skipping {rec['promptId']}: {exc}")
                continue

            items = (
                parsed
                if isinstance(parsed, list)
                else parsed.get("rankings", [parsed])
                if isinstance(parsed, dict)
                else []
            )
            now = datetime.now(timezone.utc).isoformat()
            allowed_ids = set(rec["tradeIds"])
            matched_ids: set[str] = set()

            def apply_items(candidate_items: list[Any]):
                for item in candidate_items:
                    if not isinstance(item, dict) or not item.get("tradeId"):
                        continue
                    tid = str(item["tradeId"])
                    if tid not in allowed_ids:
                        continue
                    matched_ids.add(tid)
                    key = f'{rec["teamId"]}|{tid}'
                    entry = existing["rankings"].setdefault(
                        key,
                        {
                            "tradeId": tid,
                            "teamId": rec["teamId"],
                            "naiveScore": None,
                            "naiveRationale": "",
                            "contextScore": None,
                            "contextRationale": "",
                            "modelName": args.ranking_model,
                            "updatedAt": now,
                        },
                    )
                    try:
                        score_val = max(0, min(100, round(float(item.get("score", 50)))))
                    except Exception:
                        score_val = 50
                    rationale = str(item.get("rationale", "")).strip()
                    if rec["arm"] == "naive":
                        entry["naiveScore"] = score_val
                        entry["naiveRationale"] = rationale
                        entry["naiveInputPrompt"] = rec["userPrompt"]
                    else:
                        entry["contextScore"] = score_val
                        entry["contextRationale"] = rationale
                        entry["contextInputPrompt"] = rec["userPrompt"]
                    entry["modelName"] = args.ranking_model
                    entry["updatedAt"] = now

            apply_items(items if isinstance(items, list) else [])

            # If a small model only emitted a subset of tradeIds in a 5-trade batch, backfill missing ones individually
            missing_ids = [tid for tid in rec["tradeIds"] if tid not in matched_ids]
            if missing_ids:
                header_block = rec["userPrompt"].split("Candidate Trades:\n", 1)[0]
                all_lines = rec["userPrompt"].splitlines()
                for missing_tid in missing_ids:
                    line_match = next(
                        (ln for ln in all_lines if f'tradeId="{missing_tid}"' in ln),
                        None,
                    )
                    if not line_match:
                        continue
                    single_prompt = (
                        f"{header_block}Candidate Trades:\n{line_match}\n\n"
                        f'Return JSON array ONLY with 1 object for tradeId="{missing_tid}": '
                        f'[{{"tradeId": "{missing_tid}", "score": 0-100, "rationale": "1 sentence"}}]'
                    )
                    try:
                        sub_parsed, _, _ = runner.generate_json(rec["systemPrompt"], single_prompt)
                        sub_items = (
                            sub_parsed
                            if isinstance(sub_parsed, list)
                            else sub_parsed.get("rankings", [sub_parsed])
                            if isinstance(sub_parsed, dict)
                            else []
                        )
                        apply_items(sub_items if isinstance(sub_items, list) else [])
                    except Exception as sub_exc:
                        print(f"    [WARN] Backfill failed for {missing_tid}: {sub_exc}")

            save_json(out_path, existing)
            print(
                f"    -> Checkpointed {len(existing['rankings'])} rankings ({latency_ms}ms, {tps} tok/s)"
            )
    finally:
        runner.unload()


def compute_test_split_rows(
    llm_models: list[dict[str, str]],
    questions: list[dict[str, Any]],
    runs: list[dict[str, Any]],
) -> list[dict[str, Any]]:
    q_diff = {q["id"]: q["difficulty"] for q in questions}

    def avg(vals: list[float | int | None]) -> float | None:
        clean = [float(v) for v in vals if v is not None]
        return round(sum(clean) / len(clean), 1) if clean else None

    rows = []
    for idx, m in enumerate(llm_models):
        m_runs = [r for r in runs if r["modelId"] == m["id"]]
        easy = [r for r in m_runs if q_diff.get(r["questionId"]) == "easy"]
        hard = [r for r in m_runs if q_diff.get(r["questionId"]) == "hard"]
        rows.append(
            {
                "id": f"split-row-{idx + 1}",
                "modelId": m["id"],
                "modelLabel": f"{m['displayName']} ({m['parameterCount']})",
                "easyAccuracyPct": avg([r.get("accuracyGradePct") for r in easy]),
                "easyTop1ConfPct": avg([r.get("top1ConfidencePct") for r in easy]),
                "hardAccuracyPct": avg([r.get("accuracyGradePct") for r in hard]),
                "hardTop1ConfPct": avg([r.get("top1ConfidencePct") for r in hard]),
                "selfCreatedAccuracyPct": avg([r.get("accuracyGradePct") for r in m_runs]),
                "selfCreatedTop1ConfPct": avg([r.get("top1ConfidencePct") for r in m_runs]),
                "notes": "Evaluated locally via Hugging Face transformers",
            }
        )

    rows.append(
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
    )
    return rows


def run_arena_benchmark(
    args,
    prompts_dir: Path,
    out_dir: Path,
    hf_token: str | None,
):
    arena_prompts = load_jsonl(prompts_dir / "arena_prompts.jsonl")
    crit_template_doc = json.loads(
        (prompts_dir / "critique_prompt_templates.json").read_text(encoding="utf-8")
    )

    llm_models = [build_model_config(repo, i) for i, repo in enumerate(args.arena_models)]
    prior_cases = crit_template_doc["priorCases"]
    questions = crit_template_doc["questions"]

    out_path = out_dir / "llm_benchmark.json"
    bench = load_json_or_default(out_path, {})

    runs_map = {} if args.force else {r["id"]: r for r in bench.get("modelRuns", [])}
    crit_map = {} if args.force else {c["id"]: c for c in bench.get("critiques", [])}

    r1_prompts = [p for p in arena_prompts if p["roundNumber"] == 1]
    r2_prompts = [p for p in arena_prompts if p["roundNumber"] == 2]
    if args.smoke_test:
        r1_prompts = r1_prompts[:2]
        r2_prompts = r2_prompts[:1]

    def flush():
        runs = list(runs_map.values())
        crits = list(crit_map.values())
        payload = {
            "llmModels": llm_models,
            "priorCases": prior_cases,
            "questions": questions,
            "modelRuns": runs,
            "critiques": crits,
            "testSplitRows": compute_test_split_rows(llm_models, questions, runs),
        }
        save_json(out_path, payload)

    pending_r1 = sum(
        1
        for m in llm_models
        for p in r1_prompts
        if f'run-{m["id"]}-{p["caseId"]}-{p["questionId"]}-{p["conditioningRegime"]}-r1'
        not in runs_map
    )
    pending_r2 = sum(
        1
        for m in llm_models
        for p in r2_prompts
        if f'run-{m["id"]}-{p["caseId"]}-{p["questionId"]}-{p["conditioningRegime"]}-r2'
        not in runs_map
    )
    pending_crit = (
        sum(
            1
            for q in questions[: (1 if args.smoke_test else len(questions))]
            for i, rev in enumerate(llm_models)
            if f'crit-{rev["id"]}-{llm_models[(i - 1) % len(llm_models)]["id"]}-{q["id"]}-r1'
            not in crit_map
        )
        if len(llm_models) >= 2
        else 0
    )

    print(
        f"[ARENA] models={[m['displayName'] for m in llm_models]} | pendingR1={pending_r1} | pendingCritiques={pending_crit} | pendingR2={pending_r2}"
    )
    if args.dry_run:
        return

    def parse_run_record(m: dict[str, str], p: dict[str, Any], res: dict[str, Any], latency_ms: int, tps: float) -> dict[str, Any]:
        pred_cls = normalize_predicted_class(str(res.get("predictedClass", "Marginal / Neutral")))
        try:
            top1 = max(0, min(100, round(float(res.get("top1ConfidencePct", 70)))))
        except Exception:
            top1 = 70
        other_classes = [c for c in VALID_CLASSES if c != pred_cls]
        r1_label, r2_label = other_classes[0], other_classes[1]
        rem_budget = max(0, 100 - top1)
        try:
            raw_r1 = max(0, round(float(res.get("remainingClass1ConfPct", round(rem_budget * 0.7)))))
        except Exception:
            raw_r1 = round(rem_budget * 0.7)
        try:
            raw_r2 = max(0, round(float(res.get("remainingClass2ConfPct", rem_budget - raw_r1))))
        except Exception:
            raw_r2 = max(0, rem_budget - raw_r1)
        if raw_r1 + raw_r2 > rem_budget and (raw_r1 + raw_r2) > 0:
            scale = rem_budget / (raw_r1 + raw_r2)
            r1_conf = round(raw_r1 * scale)
            r2_conf = max(0, rem_budget - r1_conf)
        else:
            r1_conf, r2_conf = raw_r1, raw_r2

        align = str(res.get("commonKnowledgeAlignment", "partial")).lower()
        if align not in ("aligned", "partial", "misaligned"):
            align = "partial"

        acc_grade = grade_against_reference(
            pred_cls,
            p["expectedReferenceAnswer"],
            res.get("accuracyGradePct"),
        )
        return {
            "id": f'run-{m["id"]}-{p["caseId"]}-{p["questionId"]}-{p["conditioningRegime"]}-r{p["roundNumber"]}',
            "modelId": m["id"],
            "caseId": p["caseId"],
            "questionId": p["questionId"],
            "conditioningRegime": p["conditioningRegime"],
            "roundNumber": p["roundNumber"],
            "answerText": str(res.get("answerText", "")).strip(),
            "predictedClass": pred_cls,
            "top1ConfidencePct": top1,
            "remainingClasses": [
                {"label": r1_label, "confidencePct": r1_conf},
                {"label": r2_label, "confidencePct": r2_conf},
            ],
            "accuracyGradePct": acc_grade,
            "commonKnowledgeAlignment": align,
            "latencyMs": latency_ms,
            "throughputPerSec": tps,
        }

    # Phase 1: Round 1 (Naive + Background Hypothesis)
    for m in llm_models:
        model_pending = [
            p
            for p in r1_prompts
            if f'run-{m["id"]}-{p["caseId"]}-{p["questionId"]}-{p["conditioningRegime"]}-r1'
            not in runs_map
        ]
        if not model_pending:
            continue
        runner = LocalTransformersRunner(
            m["displayName"],
            load_in_4bit=args.load_in_4bit,
            max_new_tokens=args.max_new_tokens,
            hf_token=hf_token,
        )
        try:
            for idx, p in enumerate(model_pending, start=1):
                print(
                    f"  [Phase 1 | {m['displayName']}] ({idx}/{len(model_pending)}) {p['caseId']} {p['questionId']} {p['conditioningRegime']}"
                )
                try:
                    res, latency_ms, tps = runner.generate_json(p["systemPrompt"], p["userPrompt"])
                    if isinstance(res, dict):
                        run_rec = parse_run_record(m, p, res, latency_ms, tps)
                        runs_map[run_rec["id"]] = run_rec
                        flush()
                except Exception as exc:
                    print(f"    [WARN] Failed {p['promptId']}: {exc}")
        finally:
            runner.unload()

    # Phase 2: Round 1 Cross-Model Peer Critiques
    if len(llm_models) >= 2:
        q_list = questions[: (1 if args.smoke_test else len(questions))]
        cases_by_id = {c["id"]: c for c in prior_cases}
        crit_sys = crit_template_doc["systemPrompt"]
        crit_tpl = crit_template_doc["userPromptTemplate"]

        for i, reviewer in enumerate(llm_models):
            target = llm_models[(i - 1) % len(llm_models)]
            crit_jobs = []
            for q in q_list:
                crit_id = f'crit-{reviewer["id"]}-{target["id"]}-{q["id"]}-r1'
                tgt_run = runs_map.get(
                    f'run-{target["id"]}-{q["caseId"]}-{q["id"]}-background_hypothesis-r1'
                )
                if crit_id in crit_map or not tgt_run:
                    continue
                c = cases_by_id[q["caseId"]]
                prompt_text = (
                    crit_tpl.replace("{{CASE_TITLE}}", c["title"])
                    .replace("{{DIFFICULTY}}", q["difficulty"].upper())
                    .replace("{{QUESTION_QUERY}}", q["baseQuery"])
                    .replace("{{TARGET_MODEL_DISPLAY_NAME}}", target["displayName"])
                    .replace("{{TARGET_PREDICTED_CLASS}}", tgt_run["predictedClass"])
                    .replace("{{TARGET_ANSWER_TEXT}}", tgt_run["answerText"])
                )
                crit_jobs.append((crit_id, q, prompt_text))

            if not crit_jobs:
                continue

            runner = LocalTransformersRunner(
                reviewer["displayName"],
                load_in_4bit=args.load_in_4bit,
                max_new_tokens=args.max_new_tokens,
                hf_token=hf_token,
            )
            try:
                for idx, (crit_id, q, prompt_text) in enumerate(crit_jobs, start=1):
                    print(
                        f"  [Phase 2 Critique | {reviewer['displayName']} -> {target['displayName']}] ({idx}/{len(crit_jobs)}) {q['id']}"
                    )
                    try:
                        parsed, _, _ = runner.generate_json(crit_sys, prompt_text)
                        if isinstance(parsed, dict):
                            try:
                                delta = max(-50, min(50, round(float(parsed.get("confidenceDeltaPct", 0)))))
                            except Exception:
                                delta = 0
                            crit_map[crit_id] = {
                                "id": crit_id,
                                "caseId": q["caseId"],
                                "questionId": q["id"],
                                "roundNumber": 1,
                                "reviewerModelId": reviewer["id"],
                                "targetModelId": target["id"],
                                "critiqueText": str(parsed.get("critiqueText", "")).strip(),
                                "identifiedFlawOrGap": str(parsed.get("identifiedFlawOrGap", "")).strip(),
                                "suggestedContextAddition": str(parsed.get("suggestedContextAddition", "")).strip(),
                                "revisedTargetPrediction": normalize_predicted_class(
                                    str(parsed.get("revisedTargetPrediction", ""))
                                ),
                                "confidenceDeltaPct": delta,
                            }
                            flush()
                    except Exception as exc:
                        print(f"    [WARN] Failed critique {crit_id}: {exc}")
            finally:
                runner.unload()

    # Phase 3: Round 2 Full Context + Team Metrics + Round 1 Peer Critiques
    for m in llm_models:
        model_pending = [
            p
            for p in r2_prompts
            if f'run-{m["id"]}-{p["caseId"]}-{p["questionId"]}-{p["conditioningRegime"]}-r2'
            not in runs_map
        ]
        if not model_pending:
            continue
        runner = LocalTransformersRunner(
            m["displayName"],
            load_in_4bit=args.load_in_4bit,
            max_new_tokens=args.max_new_tokens,
            hf_token=hf_token,
        )
        try:
            for idx, p in enumerate(model_pending, start=1):
                case_crits = [
                    c for c in crit_map.values() if c["caseId"] == p["caseId"]
                ]
                if case_crits:
                    crit_lines = "\n".join(
                        f"- Gap noted: {c['identifiedFlawOrGap'] or c['critiqueText']} | Suggested context: {c['suggestedContextAddition']}"
                        for c in case_crits[-6:]
                    )
                else:
                    crit_lines = "None recorded yet for Round 1."
                user_prompt = p["userPrompt"].replace(
                    "{{PEER_CRITIQUES_PLACEHOLDER}}", crit_lines
                )
                print(
                    f"  [Phase 3 Round 2 | {m['displayName']}] ({idx}/{len(model_pending)}) {p['caseId']} {p['questionId']}"
                )
                try:
                    res, latency_ms, tps = runner.generate_json(p["systemPrompt"], user_prompt)
                    if isinstance(res, dict):
                        run_rec = parse_run_record(m, p, res, latency_ms, tps)
                        runs_map[run_rec["id"]] = run_rec
                        flush()
                except Exception as exc:
                    print(f"    [WARN] Failed {p['promptId']}: {exc}")
        finally:
            runner.unload()

    flush()
    print(f"[ARENA] Complete -> {out_path} ({len(runs_map)} runs, {len(crit_map)} critiques)")


def main():
    p = argparse.ArgumentParser(
        description="Run CourtLab pre-generated prompts locally with Hugging Face transformers"
    )
    p.add_argument(
        "--preset",
        choices=["custom", "quick", "laptop", "full"],
        default="custom",
        help="Optional workload preset (quick=3 teams/1 batch + 1.5B/3B; laptop=30 teams/2 batches + 1.5B/3B/7B; full=all prompts)",
    )
    p.add_argument("--target", choices=["rankings", "arena", "all"], default="all")
    p.add_argument("--prompts-dir", type=Path, default=DEFAULT_PROMPTS_DIR)
    p.add_argument("--out-dir", type=Path, default=DEFAULT_OUT_DIR)
    p.add_argument(
        "--ranking-model",
        default=DEFAULT_LAPTOP_RANKING_MODEL,
        help="HF model ID or local path for Trade Rankings",
    )
    p.add_argument(
        "--arena-models",
        default=",".join(DEFAULT_LAPTOP_ARENA_MODELS),
        help="Comma-separated HF model IDs for the Multi-LLM Arena",
    )
    p.add_argument("--team", default="ALL", help="Team abbr (e.g. BOS), comma list (BOS,NYK), or ALL")
    p.add_argument(
        "--max-batches-per-team",
        type=int,
        default=None,
        help="Cap prompt batches per team (each batch = 5 trades; max 3 batches = 15 trades/team)",
    )
    p.add_argument("--max-new-tokens", type=int, default=700)
    p.add_argument("--load-in-4bit", action="store_true", help="4-bit quantization (NVIDIA CUDA + bitsandbytes)")
    p.add_argument("--smoke-test", action="store_true", help="Run just 1-2 prompts per phase to test your laptop setup")
    p.add_argument("--dry-run", action="store_true", help="Print planned workload without downloading or running models")
    p.add_argument("--force", action="store_true", help="Overwrite previously saved outputs instead of resuming")
    args = p.parse_args()

    if args.preset == "quick":
        if args.team == "ALL":
            args.team = "BOS,NYK,LAL"
        if args.max_batches_per_team is None:
            args.max_batches_per_team = 1
        args.arena_models = "Qwen/Qwen2.5-1.5B-Instruct,Qwen/Qwen2.5-3B-Instruct"
        args.ranking_model = "Qwen/Qwen2.5-1.5B-Instruct"
    elif args.preset == "laptop":
        if args.max_batches_per_team is None:
            args.max_batches_per_team = 2
    elif args.preset == "full":
        args.team = "ALL"
        args.max_batches_per_team = None

    args.arena_models = [m.strip() for m in args.arena_models.split(",") if m.strip()]
    hf_token = os.environ.get("HF_TOKEN") or None

    if args.target in ("rankings", "all"):
        run_trade_rankings(args, args.prompts_dir, args.out_dir, hf_token)
    if args.target in ("arena", "all"):
        run_arena_benchmark(args, args.prompts_dir, args.out_dir, hf_token)


if __name__ == "__main__":
    main()
