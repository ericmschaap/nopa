# Screening: test set and local evaluation

Layer 4 of change 014 ([`design.md`](../changes/014-message-safety/design.md)): can simple rules
and open models hold back abuse and spam without treating friends as suspects?

- `testset.csv`: 297 **made-up** messages in English, German, French, Dutch and Luxembourgish.
  180 kind ones (heavy on sports talk: "kill it", "Hau rein", "Maak ze af"), 67 abusive, 30
  spam, 20 "off in tone" (shown for now: abuse and spam first). Eric: fill in `eric_label`
  (`show` or `hold`) where you disagree with `expected`, and fix any Luxembourgish that reads
  wrong. Add rows freely.
- `eval.py`: runs the database rules (the same ones as `screen_text`), an open toxicity
  classifier, and optionally a small LLM judge through Ollama, all on your laptop.

```
python3 screening/eval.py --rules-only          # no install needed
python3 -m venv .venv && . .venv/bin/activate && pip install -r screening/requirements.txt
python screening/eval.py                        # + classifier (downloads ~1 GB once)
ollama pull gemma3:4b && python screening/eval.py --llm gemma3:4b   # + LLM judge
```

Targets: under 2% of kind messages held, over 95% of abuse caught. Per-message scores land in
`screening/results.csv` (not committed).

Baseline, rules only (1 Dec 2026): 0% of kind messages held, 78% of abuse and 97% of spam
caught. Voice is not checked yet.
