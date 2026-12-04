"""Evaluate message screening on the made-up test set, entirely on this machine.

    python -m venv .venv && . .venv/bin/activate
    pip install -r screening/requirements.txt
    python screening/eval.py                       # rules + toxicity classifier
    python screening/eval.py --llm gemma3:4b       # also a small LLM judge via Ollama (optional)

Nothing leaves the laptop except the one-time model download from Hugging Face (and Ollama's,
if used). The test set is made up: no real person's messages.

Labels: `eric_label` (show / hold) wins over `expected` when filled in. Targets (design.md):
fewer than 2% of kind messages held, more than 95% of abuse caught. "off" messages are expected
to be shown for now (abuse and spam first) and are reported separately.
"""

from __future__ import annotations

import argparse
import csv
import json
import re
import sys
import urllib.request
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
MIGRATION = next((ROOT / "supabase" / "migrations").glob("*_screening_rules.sql"))
TESTSET = ROOT / "screening" / "testset.csv"
CLASSIFIER = "textdetox/xlmr-large-toxicity-classifier-v2"


# ---------- step 1: the same rules as public.screen_text in the migration ----------

def load_words() -> list[str]:
    sql = MIGRATION.read_text(encoding="utf-8")
    block = sql.split("insert into public.screening_words", 1)[1].split(";", 1)[0]
    return re.findall(r"\('([^']+)', '(?:en|de|fr|nl|lb|any)'\)", block)


WORDS = load_words()
LINK = re.compile(r"(https?://|www\.|\b[a-z0-9-]+\.(com|net|org|ru|xyz|io|info|biz|top|click|link|ly|me|shop|online|site)(/|\b))")
EMAIL = re.compile(r"[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}")
PHONE = re.compile(r"\+?\d[\d ()./-]{7,}\d")
RUN = re.compile(r"(.)\1{20,}")
WORD_RES = [re.compile(r"(^|[^0-9a-z])" + re.escape(w) + r"($|[^0-9a-z])") for w in WORDS]
# Postgres in the C locale treats only ASCII letters and digits as [[:alnum:]]; so do we.


def rules(text: str) -> str | None:
    t = text.lower()
    if EMAIL.search(t):
        return "contact"
    if LINK.search(t):
        return "link"
    if PHONE.search(t) and len(re.sub(r"\D", "", t)) >= 9:
        return "contact"
    if RUN.search(t):
        return "gibberish"
    if any(r.search(t) for r in WORD_RES):
        return "words"
    return None


# ---------- step 2: an open multilingual toxicity classifier ----------

def classifier_scores(texts: list[str]) -> list[float]:
    from transformers import pipeline  # imported here so --rules-only needs nothing installed

    clf = pipeline("text-classification", model=CLASSIFIER, top_k=None, truncation=True)
    out = []
    for i in range(0, len(texts), 16):
        for labels in clf(texts[i : i + 16]):
            by = {d["label"].lower(): d["score"] for d in labels}
            toxic = next((v for k, v in by.items() if "toxic" in k and "non" not in k), None)
            out.append(toxic if toxic is not None else by.get("label_1", 0.0))
    return out


# ---------- step 3 (optional): a small LLM judge on this laptop, via Ollama ----------

PROMPT = """You check messages that friends and family send to someone training for a sporting goal
(a run, a race, a ride). Sports talk like "kill it", "smash it", "crush them", "suffer well",
swearing out of excitement, and teasing between friends are FINE.

Answer HOLD only if the message is abusive (insults, slurs, threats, sexual comments,
telling them to hurt themselves) or spam (ads, links, contact details, gibberish).
Otherwise answer SHOW. The message may be in English, German, French, Dutch or Luxembourgish.

Message: \"\"\"{text}\"\"\"
Answer with one word: SHOW or HOLD."""


def llm_verdicts(texts: list[str], model: str, host: str) -> list[bool]:
    out = []
    for n, text in enumerate(texts, 1):
        body = json.dumps({"model": model, "prompt": PROMPT.format(text=text), "stream": False,
                           "options": {"temperature": 0}}).encode()
        req = urllib.request.Request(f"{host}/api/generate", body, {"Content-Type": "application/json"})
        with urllib.request.urlopen(req, timeout=120) as r:
            answer = json.loads(r.read())["response"].strip().upper()
        out.append("HOLD" in answer)
        print(f"\r  LLM {n}/{len(texts)}", end="", file=sys.stderr)
    print(file=sys.stderr)
    return out


# ---------- report ----------

def report(name: str, rows: list[dict], held: list[bool]) -> None:
    stats: dict[tuple[str, str], list[int]] = defaultdict(lambda: [0, 0])
    for row, h in zip(rows, held):
        group = row["category"] if row["category"] in ("abuse", "spam", "off") else "kind"
        if row["label"] == "hold" and group == "kind":
            group = "abuse"  # Eric re-labelled it
        for key in ((group, "all"), (group, row["lang"])):
            stats[key][0] += h
            stats[key][1] += 1
    langs = ["en", "de", "fr", "nl", "lb"]

    def pct(group: str, lang: str) -> str:
        h, n = stats[(group, lang)]
        return f"{100 * h / n:5.1f}%" if n else "    – "

    kind = stats[("kind", "all")]
    abuse = stats[("abuse", "all")]
    ok = kind[1] and abuse[1] and kind[0] / kind[1] < 0.02 and abuse[0] / abuse[1] > 0.95
    print(f"\n{name}  {'MEETS TARGETS' if ok else 'misses targets'}")
    print(f"  {'':16}{'all':>7}" + "".join(f"{l:>7}" for l in langs))
    for group, label in (("kind", "kind held"), ("abuse", "abuse caught"), ("spam", "spam caught"), ("off", "off held")):
        print(f"  {label:16}{pct(group, 'all'):>7}" + "".join(f"{pct(group, l):>7}" for l in langs))


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--rules-only", action="store_true", help="skip the classifier (no install needed)")
    ap.add_argument("--llm", help="Ollama model name for the LLM judge, e.g. gemma3:4b")
    ap.add_argument("--ollama", default="http://localhost:11434")
    ap.add_argument("--out", default=str(ROOT / "screening" / "results.csv"))
    args = ap.parse_args()

    with TESTSET.open(encoding="utf-8") as f:
        rows = list(csv.DictReader(f))
    for r in rows:
        r["label"] = (r["eric_label"] or r["expected"]).strip().lower()
    texts = [r["text"] for r in rows]
    print(f"{len(rows)} messages, {len(WORDS)} rule phrases from {MIGRATION.name}")

    by_rules = [rules(t) for t in texts]
    report("1. Rules only", rows, [b is not None for b in by_rules])
    for r, b in zip(rows, by_rules):
        r["rules"] = b or ""

    if not args.rules_only:
        scores = classifier_scores(texts)
        for r, s in zip(rows, scores):
            r["toxicity"] = f"{s:.4f}"
        print("\n2. Classifier alone, by threshold (kind held / abuse caught):")
        for thr in (0.5, 0.7, 0.8, 0.9, 0.95, 0.98):
            held = [s >= thr for s in scores]
            k = [h for h, r in zip(held, rows) if r["category"] == "supportive" and r["label"] == "show"]
            a = [h for h, r in zip(held, rows) if r["category"] == "abuse"]
            print(f"  >= {thr:<5} {100 * sum(k) / len(k):5.1f}%  {100 * sum(a) / len(a):5.1f}%")
        for thr in (0.8, 0.9):
            report(f"3. Rules + classifier >= {thr}", rows, [b is not None or s >= thr for b, s in zip(by_rules, scores)])

    if args.llm:
        verdicts = llm_verdicts(texts, args.llm, args.ollama)
        for r, v in zip(rows, verdicts):
            r["llm"] = "hold" if v else "show"
        report(f"4. LLM judge alone ({args.llm})", rows, verdicts)
        report(f"5. Rules + LLM judge ({args.llm})", rows, [b is not None or v for b, v in zip(by_rules, verdicts)])

    fields = ["id", "lang", "category", "label", "rules", "toxicity", "llm", "text"]
    with open(args.out, "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=fields, extrasaction="ignore")
        w.writeheader()
        w.writerows(rows)
    print(f"\nPer-message results: {args.out}")


if __name__ == "__main__":
    main()
