# 019 — Baldo v2: one loop the whole circle shares

Status: **proposed**, 8 Dec 2026. Easy-reading version: [Baldo v2 doc](https://claude.ai/artifact/LhG856iC1DV9xpgCgPGpkq). Spec issue: #39. Plan: `tasks.md`, milestones Sprint 3 and Sprint 4. Nothing here is built yet.

This change gathers everything agreed in the threads of 7 and 8 December into one place. It
replaces the jar idea, the calendar, the circle streak, and the earlier look explorations. Where
something is still open, it says so instead of guessing.

## In one minute

Nopa becomes **Baldo**. The app stops being a private inbox for the athlete and becomes a small,
closed space where the athlete and their circle follow one goal together.

- **Every training day** the athlete gets **one push** at an hour they pick once. It carries a
  message from someone in their circle.
- **After the session** the athlete posts **Done**: a photo or a line, as easy as a Snap. The
  whole circle sees it, with the names of the people who backed that session.
- **The circle sees each other.** Before a session, everyone sees *who* is backing it. After the
  athlete has read the messages (or at the end of the day), everyone sees *what* they wrote.
- **Credit is public, comparison is private.** Backers are named on the Done post. Any number
  that compares people is shown only to the person it is about.
- **No streak.** A trail of sessions fills up towards the goal, and "23 sessions together" only
  ever goes up.
- **Friends can still send from a link** without installing anything. The app is offered right
  after their first message.

## The loop

```mermaid
flowchart LR
    A["Athlete sets up once<br/>goal, training days,<br/>push hour"] --> B["Shares the link<br/>in the WhatsApp group"]
    B --> C["Friends pick a session<br/>and write or record"]
    C --> D["Training day:<br/>one push with a message"]
    D --> E["Athlete trains"]
    E --> F["Done: photo or a line<br/>names who backed it"]
    F --> G["Circle reacts and<br/>comments on the Done post"]
    G --> C
    E -. "Not today<br/>(tells no one)" .-> D
```

## What changes, at a glance

| | Today (Nopa) | Baldo v2 |
| --- | --- | --- |
| Name | Nopa | **Baldo** (code and database keep `nopa` and `corner`) |
| Athlete's day | Morning nudge, opens messages when they like | One push per training day at their hour, then **Done** |
| What senders see | How many messages each day has, never from whom | Who backs a session; the words after the athlete read them |
| Talking to each other | Not possible | Reactions on messages, comments on Done posts |
| Keeping people coming back | Shared weekly streak | Trail of sessions, named credit, private recognition |
| Plan view | Calendar by date | Trail, one step per session |
| Senders | Link only, never an install | Link to send, app offered after the first message |
| Message length | 60 s voice, 1,000 characters | **30 s voice, 280 characters** |
| Look | L1 lavender | New look in progress (not final) |

## Area by area

Each area says what exists today, what changes, and what goes away.

### 1. The athlete app

| Today | Changes | Goes away |
| --- | --- | --- |
| Goal, finish date, training days marked easy, hard or big (or imported from a calendar link) | Same setup, plus one choice: the hour for the daily push (default 7:00) | The calendar grid |
| Morning nudge on training days with messages waiting | One push on **every** training day, with a six-word teaser from a message ("Anna: 'Remember the hill in…'"). If an imported session has a start time, the push comes 30 minutes before it | Pushes that only come when something is waiting |
| Today shows message cards to open | Opening the push or the card counts as read. A message left for "any training day" is spread out, one or two per day, never all at once. On a day with nothing new, a message they loved before comes back | Showing an empty day as empty |
| Thank and reply to a message (013) | The heart becomes a reaction anyone in the circle can see. A private reply stays for now | |
| Shared circle streak | **Trail**: one step per session (not per date), lighting up on Done. Shows "23 sessions together" | The streak, everywhere |
| | **Done**: tap Done, the camera opens, take a photo or write a line (one of the two is required), post. Baldo adds the session name and who backed it | |
| | **Not today**: one tap, tells no one, asks no reason | |

### 2. The sender link (friends without the app)

| Today | Changes | Goes away |
| --- | --- | --- |
| Open the link, see the goal, the calendar with dots, pick a day | See what's coming as sessions ("Thursday: hard one, 6 x 800 m") and pick one, or "any training day" | The calendar with dots |
| Write up to 1,000 characters or record up to 60 s | Write up to **280 characters** or record up to **30 s** | The longer limits |
| Sees counts, never names | Before sending: the names of who is backing sessions, the latest Done post and one message. The send screen says plainly who will see the message and when | "Never from whom" |
| "Start your own circle" after sending | Right after sending: **"Get Baldo to see when Sam has done it"** (install the app). "Got a goal of your own?" stays | |
| Optional email to hear when it was opened (013, waits for a domain) | Still waits for a domain; becomes the fallback for people who never install | |

### 3. Supporters in the app (new)

Anyone who installs Baldo after sending becomes a **member** of that circle. They can:

- see every circle they belong to on one home screen;
- send to any session, react to messages, and comment on Done posts;
- get at most **two pushes a week per circle**: "Sam did the session you backed", a reply to their
  comment, and one weekly "Thursday's hard one is still open";
- see their own private recognition (see 5).

**Give to see:** before their first message, a supporter sees the faces, the count and one
message. The full circle page opens after they send.

### 4. The website

| Today | Changes | Goes away |
| --- | --- | --- |
| Front door, early-access list, feedback page with "I'd use this", privacy page | Renamed to Baldo. Core line stays: "You show up for your goal. They show up for you." Privacy page lists the new data (see 8) | The Nopa name and the "neighbour" story; Baldo is Luxembourgish for "almost there" |

### 5. Features that are new

| Feature | In plain words |
| --- | --- |
| **Done post** | The athlete's answer to the morning's messages. Photo or line, session name, "Anna and Ben were with Sam today", comments underneath |
| **Circle page** | Done posts, newest first. Messages appear there once released (see 7) |
| **Reactions** | One tap on any released message. No comment threads under messages |
| **Comments** | Only on Done posts, one level of replies. The athlete is never pushed about comments |
| **Recognition** | Private to each person: "You were there for 6 of Sam's sessions" (no "out of"); "one of Sam's most-there people this month" (top third, circles of 6 or more); the athlete's weekly star, seen only by the person picked |
| **Circle against circles** | Later, once there are about 50 active circles. Good news only |
| **Removal** | Like other social apps: the author deletes their own message or comment, the athlete hides anything in their circle, anyone can report |

### 6. Words and copy

| Say | Don't say |
| --- | --- |
| **Baldo** | Nopa (in anything a user sees) |
| **circle**, **member** | corner (in copy), team, group, followers |
| **session**: an easy one, a hard one, a big one | workout, training load |
| **back a session**, **be with Sam** | sponsor, support ticket |
| **Done**, **Not today** | missed, failed, skipped |
| **sessions together** | streak |
| goals named plainly: "Berlin", "The summit", "140 kg" | "Games", "Olympics", anything that sounds like them |

Tone stays soft and about showing up together. No grit or pain framing. No "you missed" anywhere.

### 7. Who sees what, and when

One rule for every message, with no switches and nobody pressing "publish":

```mermaid
flowchart LR
    S["Sent<br/>circle sees the name"] --> W["Athlete reads it,<br/>or the day ends"]
    W --> R["Released<br/>circle sees the words<br/>and can react"]
```

| Thing | Athlete | Its author | Rest of the circle |
| --- | --- | --- | --- |
| Written message | Always | Always | Name at once, words once released |
| Voice message | Always | Always | Name only, for now |
| Done post | Always | | Always, with backers named |
| Comment | Always | Always | Always |
| Private count, band, star | Their own star choice | | Only the person it is about |
| Imported session title ("6 x 800 m") | Always | | Yes, unless the athlete hides titles |

Nothing is shared outside Baldo for now: no share cards, no public pages.

### 8. Data, storage and privacy

**What the database gets** (code keeps `corner` for circle):

| Table | Today | Change |
| --- | --- | --- |
| `corners` | Goal, finish date, links | Add the kind of place (track, pool, mountain, weights, other) for the look |
| `sessions` | Day, kind, minutes | Add start time and title from the calendar import; add Done or Not today |
| `notes` | Message, sender name, read time | Limits 280 characters / 30 s; add the member who sent it (if any), hidden by athlete, released time |
| `push_subscriptions` | Device, time zone, push hour | Also used by supporters; weekly push count |
| new `members` | | Who belongs to a circle: anonymous account, first name, joined |
| new `done_posts` | | Session, photo, line, hidden |
| new `comments` | | Done post, author, text, reply to, deleted or hidden |
| new `reactions` | | Message, member, which reaction |
| new `reports` | | What was reported, by whom, why |
| new `stars` | | Circle, week, member picked |
| streak function | Counts weeks | Removed |

**Storage:** a new private bucket for Done photos. Photos are shrunk in the phone before upload,
which also strips location data, and are served only through short-lived links.

**New personal data** (goes into the privacy page and the Notion decisions log):

- Done photos and lines, seen by the whole circle.
- Members' first names, shown to the circle next to the sessions they back.
- Comments and reactions.
- Imported session titles, shown to the circle.

**Deletion:** an author deletes their own message or comment; the athlete hides anything and can
delete the circle, which removes every photo, message and comment in it; a member can leave a
circle. Data stays in the EU.

### 9. Notifications

| Who | How many | What |
| --- | --- | --- |
| Athlete | One per training day | The day's message teaser. Names-only setting for the lock screen |
| Supporter in the app | At most two a week per circle | Done on a session they backed; a reply to their comment; "still open" once a week |
| Supporter on the link | None (email later, once there is a domain) | |
| Never | | "Did you train?", a second push in a day, pushes about comments to the athlete |

### 10. Infrastructure

| Today | Changes |
| --- | --- |
| Supabase in Frankfurt: database, anonymous sign-in, audio storage, `nopa-cron`, `nopa-reply`, `plan-import` | Photo bucket and a small function for signed photo links; `nopa-cron` sends the per-training-day push and the supporter pushes |
| Message screening (014) written but not live (PR #28) | **Goes live first**: comments and the circle page depend on it |
| App and link on the current address | Move to Baldo's own address **once, before the beta**. Moving later logs every athlete out, because the phone forgets the anonymous account |
| Calendar import drops start times and titles | Keeps them |

Expected Supabase cost: photos are small after shrinking, so this should stay inside the current
plan. Anything that would change the cost goes to Eric first.

## Still open (not decided here)

| Question | Where it stands | Who decides |
| --- | --- | --- |
| Final fonts and colours | Four options on the design canvas, after the "full places" set Eric liked | Eric |
| Athlete figures | Code sketches only; a real set needs an illustrator (or Figma's AI tool, which uses Figma credits) | Eric |
| Buying baldo.lu and baldo.app | Trademark search first (EUIPO, Benelux), about €40 to 60 a year | Eric |
| What pushes can do in a home-screen web app | On iPhone: text only, only after "Add to Home Screen". Needs checking for supporters | Claude checks, Eric reads |
| Freemium | Ideas only (pay for expression, never for the loop) | Eric, later |
| Message screening model | Open in #27 | Eric |

## The look, so far (direction, not final)

- Every goal is a whole **place**: the full track from above, the pool with its lanes, the
  mountain, the bar with coloured plates. Each sport looks like itself.
- Bold, flat colour fields. No outlines, no gradients, no pixel art, nothing that looks like a
  children's book.
- Each goal gets its own **emblem** made of lines, and its own pair of colours.
- One avatar only: the athlete, as a flat figure with no face.
- A thin **progress bar** of sessions ("23/40") as the game element.
- Nothing borrowed from the Olympics: no rings, no five Games colours together, no "Games".

## Changes to settled decisions in `specs/product.md`

These were agreed by Eric on 8 Dec and will be written into the specs when this change is
archived:

| `product.md` says today | Becomes |
| --- | --- |
| Nopa, from the word for neighbour | Baldo, "almost there" |
| Voice first, text welcome | Text first; voice stays private to the athlete for now |
| Phase 1: on request, morning nudge | One push per training day at the athlete's hour |
| Never an install for senders | Sending never needs an install; the app is offered after |
| A shared circle streak | No streak; sessions together |
| No leaderboards, no competition; senders never see from whom | Credit public, comparison private; names visible in the circle |

## Out of scope

The native app and locked-phone playback during a session (phase 2), sharing outside Baldo,
circle against circles, any payment or freemium, the pro fan tier, renaming the code and
database, and Garmin activity data.

## What this replaces

| Older work | What happens |
| --- | --- |
| The jar (engagement threads) | Dropped |
| Change 017, full circle moment (PR #36, issue #35) | Its ideas are absorbed here; close |
| Change 018, the trail (PR #38, issue #37) | The trail stays, but per session and in the new look; close |
| Issue #15, how senders hear they were listened to | Answered: app push, email later; close |
| Issue #9, rename corner to circle in code | Dropped: code keeps `corner`; close |
| Sporty, retro and Lines '68 looks | Replaced by the direction above |
| L1 lavender look | Stays live until the new look is picked |

These are closed only after Eric says yes.
