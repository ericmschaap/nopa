# 016 — Screening at scale: from a private circle to a pro athlete's fans

Status: **proposal for Eric** (4 Dec 2026). Nothing here is built. Builds on 014, where layers
1 to 3 and the first rules are done and the model work is being tested locally
([`014/design.md`](../014-message-safety/design.md), [`screening/`](../../screening/README.md)).

## Why this matters

Eric (4 Dec): screening could be a key selling point, especially for pro athletes. The promise
in one line: **the voices of your people reach you, and nothing else does.**

For a first-time marathoner with ten friends, screening is a safety net. For a pro with
thousands of fans it *is* the product. Without it, no athlete or agent would open a fan inbox
on race morning. Strava, Instagram and WhatsApp all leave this to the athlete. If we do it
well, in their languages and without treating friends as suspects, it is hard to copy.

## Five principles that hold at every stage

1. **The athlete decides.** Models only sort messages into "show" and "held for you". The
   athlete (or someone they trust) can always see what was held and why, and overrule it.
2. **People you know get the benefit of the doubt.** In a private circle, an unsure message
   is shown after a while rather than lost. For strangers it waits until checked.
3. **Our own open models, in the EU.** No message goes to a third-party AI service. Models run
   on hardware we control, in an EU region.
4. **Measured, not hoped.** Every change to rules, models or thresholds is scored on our own
   test set first. Targets: under 2% of kind messages held, over 95% of abuse caught. The
   numbers are tracked per language.
5. **Keep as little as possible.** We store the verdict, the reason and the model version, not
   transcripts. Any learning from real messages needs the athlete's and sender's consent.

## Three stages

| | Stage 1: circles, now | Stage 2: circles, beta | Stage 3: fan tier, pros |
| --- | --- | --- | --- |
| Who sends | people with the private link | same | people close to the athlete **and** fans |
| Volume | a few a day | tens to hundreds a day in total | thousands a day per athlete |
| Text | rules (built) | rules → classifier → small LLM judge | same, plus per-athlete strictness |
| Voice | not checked | Whisper, then the same steps | same, on a GPU |
| When unsure | held (rules only) | held, shown after an hour if the checker is down | held until checked, never shown unchecked |
| Runs on | Postgres | free Oracle VM in Frankfurt, or Hetzner ~€9/month | an EU GPU server, paid for by the fan tier |
| Started when | done | the local test meets the targets | the fan tier is agreed (a later phase) |

### Stage 2: circles in the beta

- The cascade from 014: rules, then the multilingual toxicity classifier, then a small open
  LLM for what the classifier is unsure about. Whisper turns voice into text first, with the
  Luxembourgish fine-tune when it detects Luxembourgish.
- **Multilingual quality is our own work**, and it is data-science work. The test set grows
  from real disagreements: when an athlete taps "show it" on a held message, we count it, by
  reason and language, without keeping the text. Every month Eric reviews the numbers and adds
  made-up examples to the test set where a language does badly. Once there is enough labelled
  data, we fine-tune the classifier on "supportive sports talk" in our five languages. No
  public model has that, and it is the part most worth owning.

### Stage 3: the fan tier

What changes with strangers and volume:

- **Two lanes.** The circle (people with the private link) keeps today's flow. Fans write
  through a public page, and their messages are screened strictly and held until checked.
- **Fans need light identity.** Unlike circle senders, fans have an account: an email or a
  passkey. That makes blocking, rate limits and reporting work. This deliberately changes the
  "no account" rule for fans only.
- **Moderation by construction.** Fans start with text only, with short limits (280
  characters, one message a day per athlete). Voice from fans comes later, behind stricter
  checks.
- **The athlete's controls**: a strictness level for each lane (relaxed, standard, strict);
  topics they never want to see (body and weight, results, injuries, politics); a "trusted"
  list that skips the held queue; and a delegate, such as a partner, coach or agent, who can
  clear the held queue for them.
- **A daily summary** instead of a pile: "42 messages today, 3 held, 1 from someone new in your
  circle".
- **Scale**: a queue with batches, and the classifier on CPU (cheap even at thousands a day).
  The LLM judge only sees the unsure 10–20%, and Whisper runs on one EU GPU. Rough cost: a few
  hundred euros a month at real fan volume. Fans paying for the tier cover it. Before then it
  costs nothing extra.
- **Reports and appeals**: an athlete can report a fan, repeat offenders are blocked across
  athletes, and fans are told kindly when a message wasn't delivered. Circle senders are still
  never told.

## Decisions for Eric

1. **Agree the five principles** as the basis for the pitch and the build.
2. **Learning from athletes' choices**: counts only, with no text kept (recommended), or keep
   the text of held messages with consent so we can train on real data?
3. **Fans have accounts** (stage 3), as an exception to "senders need no account"?
4. **Order**: finish stage 2 for the beta first (recommended), and treat stage 3 as part of the
   paid fan tier, still out of scope until v1 works.

## Out of scope here

Payments and the fan tier itself; image or video messages; legal review of the platform's
liability for user content (needed before stage 3).
