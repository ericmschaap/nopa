# 014 — Design: automatic screening of messages (layer 4)

Status: **step 1 built (rules, held for the athlete); steps 2–3 being tested locally** on a
made-up test set before anything is deployed (Eric, 1 Dec 2026: abuse and spam first, no paid
server for now, test locally first). See [`screening/`](../../screening/README.md). Nothing is
bought or deployed. Layers 1 to 3 (hide,
remove a sender, new link, limits) are built in this change and do not depend on it.

## The question

Can Nopa screen written and spoken messages itself, with open models, instead of paying a
moderation service? And where would that run, for how much, in which languages, and what does
it mean for personal data?

Short answer: **yes, and it fits on one small EU server for about €9–11 a month.** But no
off-the-shelf open model covers our languages well, so the right design is a small cascade and
an evaluation set we build ourselves. That last part is the real work, and it is data science
work Eric is well placed to own.

## What we are actually screening for

This is not social-media moderation. Every sender holds a private link from the athlete, and
the athlete opens messages on request. What we want to catch is narrow:

| Catch | Example | Action |
| --- | --- | --- |
| Clearly abusive | insults, slurs, threats, sexual content | hold |
| Not a message to the athlete | spam, links, phone numbers, ads, gibberish | hold |
| Off in tone | sarcasm, guilt-tripping, body comments ("still fat?") | hold, low priority |
| Everything else | | show as usual |

**Held** means: the card does not open by itself in Today. The athlete sees "A message from
Rob is waiting for you to decide" with *show it*, *remove it*, *remove Rob*. Nothing is ever
silently dropped, and the sender is never told. The cost of a false alarm is one extra tap; the
cost of a miss is the same as today. That asymmetry lets us tune for recall on abuse while
staying lenient on tone.

The hard part is sports language. "Kill it today", "smash it", "go crush them", "suffer well",
"Hau rein!", "Maak ze af!" are supportive and must pass. Generic toxicity classifiers trained
on internet comments flag exactly these.

## Languages

English, German, French, Dutch and Luxembourgish, often mixed in one message (Luxembourg).

| Option | en | de | fr | nl | lb | Notes |
| --- | --- | --- | --- | --- | --- | --- |
| `textdetox/xlmr-large-toxicity-classifier-v2` (0.6B, openrail++) | F1 0.92 | 0.73 | 0.92 | – | – | binary toxic/neutral; best open classifier for de/fr |
| Detoxify `multilingual` (xlm-roberta-base, Apache-2.0) | ✓ | – | ✓ | – | – | trained on en, fr, es, it, pt, tr, ru only |
| Llama Guard 4 (12B) | ✓ | ? | ? | ? | – | "optimised for English"; too big for a cheap CPU box |
| Small instruction LLM, 3–8B, quantised (e.g. Gemma, Qwen, Mistral families) | ✓ | ✓ | ✓ | ✓ | partly | understands context and our own policy in a prompt; slower |

Sources: model cards on Hugging Face and PyPI, read 1 Dec 2026. Nobody publishes numbers for
Dutch or Luxembourgish on these; we will have to measure.

**Voice.** Whisper (`large-v3-turbo`, MIT) handles en/de/fr/nl well. For Luxembourgish there
is a fine-tune by the Zenter fir d'Lëtzebuergesch Sprooch,
`ZLSCompLing/Whisper-Large-V3-Turbo-Luxembourgish-fp16` (MIT, ~75 h of training audio, no WER
published). `faster-whisper` (CTranslate2, int8) runs these on CPU.

## Recommended design: a three-step cascade

```
message ──► 1. rules (SQL, instant, free)
              │ links, phone numbers, emails, long repeats, per-language word list
              ▼
            2. classifier (xlmr-large-toxicity-v2, ~100 ms on CPU)
              │ very high score  ─────────────► hold
              │ very low score + rules clean ─► show
              ▼ (the uncertain middle, and anything not en/de/fr)
            3. small LLM judge with our own policy prompt (a few seconds on CPU)
              │ "supportive / off / abusive / not a message" + short reason
              ▼
            show  or  hold
voice ──► Whisper (lb fine-tune if language detected is lb) ──► transcript ──► same cascade
```

- **Step 1** goes in the database (`submit_message`), costs nothing and could ship any time.
- **Steps 2 and 3** run as one small service. The database marks a new message
  `screening = 'pending'`; the service picks it up (Supabase webhook or polling the queue every
  few seconds), and writes back `shown` or `held` with a reason code. Never the transcript.
- **Latency hardly matters in phase 1**: athletes open messages on request, mostly the next
  morning. A minute's delay is invisible. If the service is down, messages stay pending for at
  most an hour and are then shown, so screening can never lose a message.
- The LLM judge carries the context problem ("kill it" before a race is kind) and the
  languages the classifier doesn't cover. The classifier exists to keep most messages off the
  slower LLM. We may find the LLM alone is fast enough at our volume and drop step 2.

## Where it runs

| Option | Cost | Privacy | Effort |
| --- | --- | --- | --- |
| **A. Small EU VM, CPU only** (Hetzner CX33: 4 vCPU, 8 GB, €8.99/month; CAX21 ARM €10.99; Nuremberg/Falkenstein/Helsinki) | ~€9–11/month fixed | data stays in our own EU box; Hetzner is a processor under a standard DPA | Docker + one Python service; Claude can build it |
| B. Hosted inference in the EU, pay per call (e.g. Scaleway in Paris, Mistral) | cents a month at beta volume | a new processor sees every message; check their retention terms | least code |
| C. Supabase edge functions | – | – | not possible: no room for models |
| D. In the sender's browser (transformers.js) | free | best | can be bypassed by anyone who skips our page; fine as a nudge, not as a guard |

Prices from hetzner.com, excl. VAT, read 1 Dec 2026 (they changed twice in 2026; check before
buying). Rough capacity of A, to be measured: the classifier at tens of messages a second;
a 4B LLM at q4 a few seconds per message; Whisper turbo int8 maybe 20–60 s per 60 s note on
4 vCPUs. At beta volume (hundreds of messages a day) that is far more than enough. If 16 GB
turns out to be needed for Whisper and an LLM side by side, CX43 is €16.49.

**Recommendation: A**, because it keeps voice notes inside infrastructure we control, has a
fixed small cost, and is the option that lets Eric experiment with models freely.

## Personal data (GDPR)

- Transcripts are made in memory for screening and **not stored**. We keep only the verdict,
  a reason code and the model version, so a decision can be explained and re-run.
- Hetzner becomes a processor; sign its DPA and pick an EU location. Add it to the decisions
  log and the privacy text for senders ("messages are checked automatically for abuse").
- Screening is a safety measure for the athlete, not profiling of senders; we don't keep
  per-sender scores. Legitimate interest is the likely basis; worth one line in the privacy
  notice.
- Option B would add a third party seeing every message, which is the main reason to prefer A.

## How we'd know it works: the evaluation set

Before turning anything on, build ~300 labelled messages:

- 150 supportive ones in all five languages, deliberately heavy on sports idiom and banter,
  dialect, emoji, typos, and mixed lb/fr/de.
- 100 problem ones across the four categories above.
- 50 voice notes (read by friends, in different languages and accents) to measure Whisper
  separately from the classifier.

Targets: on supportive messages, **under 2% held** (athletes must not see their friends
treated as suspects); on abusive ones, **over 95% held**. Run every candidate model and
prompt against it; keep the set in the repo (synthetic, no real people's messages).

## What it would cost Eric

- Money: about €9–11 a month (option A), only once he says go.
- Time: deciding on the policy (what counts as "off"), and ideally writing or checking the
  Dutch and Luxembourgish part of the evaluation set: 1–2 hours. Claude builds the rest.

## Decisions for Eric

1. Self-host on a small EU VM (recommended) or use hosted EU inference?
2. Hold "off in tone" messages too, or only abusive ones and spam?
3. Start with step 1 (free rules) now, and build the evaluation set before spending anything?
   (recommended)

## What changes in the data model, when built

`notes.screening text not null default 'shown' check (screening in ('pending','shown','held'))`,
`notes.screening_reason text`, `notes.screened_at timestamptz`, `notes.screening_model text`.
Held messages reuse the "Kept out" list from layer 1 with *show it* instead of *bring back*.

## Where it would run, free (added 1 Dec 2026)

Eric asked whether a server is needed at all. For testing: no, `screening/eval.py` runs on a
laptop. For live use, the free options checked on 1 Dec 2026:

| Option | EU data | Catch |
| --- | --- | --- |
| Rules in Postgres (built) | yes | text only, narrow |
| Oracle Cloud Always Free, Frankfurt home region | yes | 2 OCPU / 12 GB since June 2026; card at sign-up; idle VMs can be reclaimed |
| Cloudflare Workers AI free tier (10,000 neurons/day ≈ 4 h of Whisper) | not guaranteed | fine for made-up data only |
| In the athlete's app (transformers.js) | yes, never leaves the phone | 100+ MB download, mostly English-only small models |
| Supabase built-in AI | yes | only a small English embedding model |

Recommendation: rules now; then, if the local results meet the targets, the classifier and
Whisper on Oracle's free VM in Frankfurt, failing open (shown after an hour) if it is gone.
Hetzner (~€9/month) only with Eric's OK.

How this grows to pro athletes and a fan tier: [`016-screening-at-scale`](../016-screening-at-scale/proposal.md).
