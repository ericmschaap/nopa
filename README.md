# Nopa

Nopa (Luxembourgish for *neighbour*) lets the people around someone working towards an
athletic goal be there on the way. Friends and family pick a training day from a link and
leave a few words or a short voice message; the athlete opens them on the morning of that day.
(Phase 1. Hearing them spread through the session with the phone locked is phase 2, waiting
on the native app: `changes/010-stack-decision`.)

This is a working first version of the whole loop. What is built is specified in
[`specs/`](specs/product.md). Work in progress is in [`changes/`](changes/) and in
[GitHub issues](https://github.com/ericmschaap/nopa/issues); anything waiting on Eric carries the
[`needs-eric`](https://github.com/ericmschaap/nopa/labels/needs-eric) label. Plans, decisions and
plain-language explanations live in Notion; screens live in Figma (see [`CLAUDE.md`](CLAUDE.md)).

| Folder | What |
| --- | --- |
| `athlete/` | The athlete app (Expo / React Native) |
| `supporter/` | The supporter page (plain HTML + JS, no build) |
| `supabase/` | Database migrations and local stack config |
| `e2e/` | Database tests and Playwright end-to-end tests |
| `specs/` | Source of truth: product behaviour and capability specs |
| `changes/` | Change proposals in progress, and `archive/` for finished ones |
| `app/` | Web build of the athlete app on the hosted project, served at https://ericmschaap.github.io/nopa/app/ (rebuild with `npm run athlete:publish-web`) |
| `demo/` | A self-contained demo of both sides with no backend, published as a Claude artifact |
| `index.html`, `privacy.html`, `og.png` | The front door (landing page) at the site root, with the early-access list. |
| `playback-test/` | The earlier milestone 1 playback-proof page. Not part of the product. |

## Run it on your computer

Needs Node 22+ and Docker (for the local Supabase stack).

```bash
npm install
(cd athlete && npm install && cp .env.example .env)

npm run db:start        # local Supabase: database, auth, storage. First run downloads images.
npm run supporter       # supporter page on http://localhost:8080      (leave running)
cd athlete && npx expo start --web     # athlete app in a browser tab   (leave running)
```

`athlete/.env.example` and `supporter/config.js` already point at the local stack.

## Walk the full loop (in the browser, about 2 minutes)

1. **You:** in the athlete tab, give your first name, a goal and its day, tap **Begin**.
   Accept the suggested usual week with **Make my trail**. You land on Today and your trail.
2. Tap **Send your link** (in the browser this copies it).
3. **A friend:** paste the link into a private window. They see your goal, the weeks side by
   side and the calendar. Tap **Or any time** (or a day), write a few words (or **Say it** to
   record), add a first name, **Send**.
4. **You:** tap **look for new messages**. Under Today: "One message is waiting for you". Tap
   **Read** (or **Play**).
5. **The friend:** back on the calendar, "What you sent" now says **opened**, and the weeks side
   by side show this week kept.

## Try it hosted

GitHub Pages serves `main`: the athlete app's web build at https://ericmschaap.github.io/nopa/app/
and the supporter page at https://ericmschaap.github.io/nopa/supporter/, both on the hosted
Supabase project. After changing `athlete/`, run `npm run athlete:publish-web` and commit `app/`.
Phase 1 needs nothing more than this web build. The morning message needs the `korda-cron`
edge function and its secrets (see `.env.example`).

## Run it on a real phone

The browser walk-through proves the loop, not locked-screen playback or ducking: those need
the native app on a phone. The hosted Supabase project (`nopa`,
Frankfurt) already has the migrations applied, and `athlete/.env.hosted` and
`supporter/config.js` point at it. Copy `athlete/.env.hosted` to `athlete/.env`, then `cd athlete && npx expo run:ios --device`
(or `run:android`). The app needs a development build; it does not run in Expo Go.

## Tests

```bash
npm test          # athlete: type check + 35 unit tests (plan, spacing, session engine, outbox, ...)
npm run db:test   # 54 tests of the server rules against local Supabase
npm run e2e       # 34 Playwright tests: builds the athlete web app, then drives both sides
```

`npm run db:test` and `npm run e2e` need `npm run db:start` first. The e2e suite uses
Chromium's fake microphone to really record, and a controllable clock to run a 60-minute
session in seconds. Each capability scenario in `specs/` is mapped to the test
that checks it in the archived change's `tasks.md`.

## How it works, briefly

- **No accounts to manage.** The athlete app signs in anonymously on first launch.
  Senders use the public key and can only: read a circle's name, date, plan and streak by its
  link token; upload a WAV into that link's folder; send a message; see whether their own
  messages were opened, and remove them.
- **Notes are WAV.** The supporter's browser converts whatever it recorded to mono 16-bit
  WAV, so every phone can play every note with no server transcoding.
- **Plan.** A usual week (which days, and whether each is an easy, hard or long one) fills a
  calendar. Friends pick a day from it, or "any time".
- **Opening.** Under Today the athlete sees everything left for today or earlier, and the "any
  time" ones, as cards. Messages for a later day stay closed until that morning. Reading or
  starting to play marks a message opened (saved on the phone first, sent when there is signal).
- **Training-day message.** Web push, no account: a job every 15 minutes (`korda-cron`) sends one
  on every training day at the athlete's hour, and one evening reminder while the session is
  still open.
- **Deleting.** A sender removes their message with a token only their browser holds; the athlete
  removes any message or the whole goal. Audio is purged from storage within 15 minutes.
- **In-session playback (phase 2).** The spacing and session engine in `athlete/src/lib/` stay,
  tested, for the native app.
- **Streak.** One per circle, in ISO weeks (UTC): consecutive weeks in which the athlete opened
  a message. The current week stays open until it ends.

## Working on it

Work is spec-first; see [`CLAUDE.md`](CLAUDE.md). Each change lives under
`changes/` until it is built and archived; each piece of work is a GitHub issue and one PR.
