# 019 — Korda v2: one loop the whole circle shares

Status: **proposed**, 9 Dec 2026 (second version, after Eric's comments). Easy-reading version: [Korda v2 doc](https://claude.ai/artifact/FYDLbEPXXL96jwja1ChnJe). Spec issue: #39.
Plan: `tasks.md`, milestones Sprint 3 and Sprint 4. Nothing here is built yet.

This change gathers everything agreed in the threads of 7 to 9 December into one place. It
replaces the jar idea, the calendar, the circle streak and the earlier look explorations.
Where something is still open, it says so instead of guessing.

## In one minute

Nopa becomes **Korda** (working name, from the way the Italian *cordata* sounds, "kor-DAH-tah": a rope team of climbers, with an echo of *cor*, heart). The app stops being a
private inbox for the athlete and becomes a small, closed space where the athlete and their
circle follow one goal together.

- **Every training day** the athlete gets **one push** at an hour they pick once. It carries
  that day's messages, however many people wrote: "Anna, Ben and 2 others are with you today".
- **After the session** the athlete taps **How did it go?**: the camera opens, a photo and an
  optional line, posted to the whole circle with the names of the people who backed that session.
- **The circle sees each other.** Before a session, everyone sees *who* is backing it. After the
  athlete has read the messages (or at the end of the day), everyone sees *what* they wrote.
- **Credit is public, comparison is private.** Backers are named on the post. Any number that
  compares people is shown only to the person it is about.
- **No streak.** A trail of sessions fills up towards the goal, and "23 sessions together" only
  ever goes up.
- **Text only, for now.** Voice comes back once it can be screened.
- **Friends can still send from a link** without installing anything. The app is offered right
  after their first message.

## The loop

```mermaid
flowchart LR
    A["Athlete sets up once<br/>goal, sport, training days,<br/>push hour"] --> B["Shares the link<br/>in the WhatsApp group"]
    B --> C["Friends back a session<br/>and write a line"]
    C --> D["Training day:<br/>one push with<br/>the day's messages"]
    D --> E["Athlete trains"]
    E --> F["How did it go?<br/>photo + line,<br/>names who backed it"]
    F --> G["Circle reacts and<br/>comments on the post"]
    G --> C
    E -. "Not today<br/>(tells no one)" .-> D
```

## What changes, at a glance

| | Today (Nopa) | Korda v2 |
| --- | --- | --- |
| Name | Nopa; code says `corner` | **Korda** everywhere, code and database included (`corner` becomes `circle`) |
| Athlete's day | Morning nudge, opens messages when they like | One push per training day at their hour, then **How did it go?** |
| What senders see | How many messages each day has, never from whom | The names of who backs a session; the words once the athlete has read them |
| Talking to each other | Not possible | Reactions on messages, comments on the post after a session |
| What brings people back | Shared weekly streak | Trail of sessions, named credit, private recognition |
| Plan view | Calendar by date | Trail, one step per session |
| Session kinds | easy, hard, long | Words that fit the sport, chosen by default and renamable |
| Senders | Link only, never an install | Send from the link; app offered after the first message |
| Messages | Voice or text; 60 s, 1,000 characters | **Text only for now, 280 characters** |
| Look | Lavender (L1) | New look in progress, not final |

## Area by area

### 1. The athlete app

| Today | Changes | Goes away |
| --- | --- | --- |
| Goal, finish date, training days (or imported from a calendar link) | Same, plus the **sport** (which sets the session words) and the **hour for the daily push** (default 7:00) | The calendar grid |
| Training days marked easy, hard or long | Each sport gets its own three words, which the athlete can rename (see 6). Underneath, every session is still light, hard or big | |
| Morning nudge on days with messages waiting | One push on **every** training day, carrying all of that day's messages: "Anna, Ben and 2 others are with you today", with a short teaser. If an imported session has a start time, the push comes 30 minutes before it | Pushes only when something is waiting |
| Today shows message cards to open | Opening the push or the card counts as read. "Any training day" messages are spread out, one or two a day. On a day with nothing new, a message they loved comes back | Showing the athlete an empty day |
| Thank and reply to a message | The heart becomes a reaction the circle can see. A private reply stays for now | |
| Shared circle streak | **Trail**: one step per session (not per date), lighting up when the post is made, with "23 sessions together" | The streak, everywhere |
| | **How did it go?** The camera opens; take a photo and add a line if you like, then post. No photo (the gym, the pool)? A line alone is fine. Korda adds the session name and who backed it | The word "Done" |
| | **Not today**: one tap, tells no one, asks no reason | |

### 2. The sender link (friends without the app)

| Today | Changes | Goes away |
| --- | --- | --- |
| Open the link, see the goal and a calendar with dots, pick a day | See what's coming as sessions ("Thursday: intervals, 6 x 800 m") with the names of who backs each one, and pick one, or "any training day". Sessions nobody backs yet show as open | The calendar with dots |
| Write up to 1,000 characters or record up to 60 s | Write up to **280 characters**. No recording for now | Voice |
| Sees counts, never names | Sees **names** of backers before sending, plus the latest post and one released message. The send screen says plainly who will see the message and when | "Never from whom" |
| "Start your own circle" after sending | Right after sending: "Get Korda to see how Sam's session went". "Got a goal of your own?" stays | |
| Optional email to hear it was opened (waits for a domain) | Still waits for a domain; becomes the fallback for people who never install | |

### 3. Supporters in the app (new)

Anyone who installs Korda after sending becomes a **member** of that circle. They can:

- see every circle they belong to on one home screen;
- back any session, react to released messages, and comment on posts;
- get at most **two pushes a week per circle**: "Sam did the session you backed", a reply to
  their comment, and one weekly "Thursday's long run is still open";
- see their own private recognition (see 5).

**Give to see:** before their first message, a supporter sees the names, the latest post and one
released message. The full circle page opens after they send.

### 4. The website

The front door, the early-access list, the feedback page and the privacy page stay, renamed to
Korda. The core line stays: "You show up for your goal. They show up for you." The "neighbour"
story goes. The privacy page lists the new data (see 8).

### 5. New features

| Feature | In plain words |
| --- | --- |
| **The post after a session** | The athlete's answer to the day's messages: photo and line, session name, "Anna and Ben were with Sam today", comments underneath |
| **Circle page** | Posts, newest first. Messages appear there once released |
| **Reactions** | One tap on any released message. No comment threads under messages |
| **Comments** | Only on posts, one level of replies. The athlete is never pushed about comments |
| **Recognition** | Private to each person: "You were there for 6 of Sam's sessions" (no "out of"); "one of Sam's most-there people this month" (top third, circles of 6 or more); the athlete's weekly star, seen only by the person picked |
| **Removal** | Like other social apps: the author deletes their own, the athlete hides anything in their circle, anyone can report |

### 6. Words

| Say | Don't say |
| --- | --- |
| **Korda** | Nopa, Baldo, Korda |
| **circle**, **member** | corner, team, group, followers |
| **session**, in the sport's own words (below) | workout, training load |
| **back a session**, **be with Sam** | sponsor |
| **How did it go?**, **Not today** | Done, missed, failed, skipped |
| **sessions together** | streak |
| Goals named plainly: "Berlin", "The summit", "140 kg" | "Games", "Olympics", anything that sounds like them |

Session words by sport, as defaults the athlete can rename:

| Sport | Light | Hard | Big |
| --- | --- | --- | --- |
| Run | easy run | intervals | long run |
| Swim | easy swim | sets | long swim |
| Lift | technique | heavy day | max day |
| Climb or hike | short outing | training | big day |
| Anything else | easy | hard | big |

An imported calendar brings its own titles ("6 x 800 m"), shown to the circle unless the athlete
hides them. The tone stays soft and about showing up together: no grit or pain framing, and no
"you missed" anywhere.

### 7. Who sees what, and when

One rule for every message, with no switches and nobody pressing "publish":

```mermaid
flowchart LR
    S["Sent<br/>circle sees the name"] --> W["Athlete reads it,<br/>or the day ends"]
    W --> R["Released<br/>circle sees the words<br/>and can react"]
```

| Thing | Athlete | Its author | Rest of the circle |
| --- | --- | --- | --- |
| Who backs a session | Always | Always | Always (first names) |
| Message words | Always | Always | Never before the athlete has read them; after that, yes |
| Post after a session | Always | | Always, with backers named |
| Comment | Always | Always | Always |
| Private count, band, star | Picks the star | | Only the person it is about |
| Imported session title | Always | | Yes, unless the athlete hides titles |

Why show words at all, once released: supporters get a second reason to open the app after the
session, they learn from each other what a good message looks like, and there is something to
react to. The cost is moderation and more personal data on show, so words are shown only once
screening (change 014) is live, in Sprint 4. Until then the circle sees names only.

Nothing is shared outside Korda for now: no share cards, no public pages.

### 8. Data, storage and privacy

Nothing is public yet, so the code and database are renamed too: `corner` becomes `circle`,
`nopa` becomes `korda`. Done once, in Sprint 3, before the new tables.

| Table | Today | Change |
| --- | --- | --- |
| `circles` (was `corners`) | Goal, finish date, links | Add the sport and its session words |
| `sessions` | Day, kind, minutes | Add start time and title from the calendar import; the post or Not today |
| `notes` (messages) | Message, sender name, read time | 280 characters, text only; who sent it (if a member); hidden by the athlete; released time |
| `push_subscriptions` | Device, time zone, push hour | Also for supporters; a weekly push count |
| new `members` | | Who belongs to a circle: anonymous account, first name, joined |
| new `posts` | | Session, photo, line, hidden |
| new `comments` | | Post, author, text, reply to, deleted or hidden |
| new `reactions` | | Message, member, which reaction |
| new `reports` | | What was reported, by whom, why |
| new `stars` | | Circle, week, member picked |
| Streak | Counts weeks | Removed |

**Photos** go in a new private bucket. They are shrunk in the phone before upload, which also
strips location data, and are shown only through links that expire after a short time.

**New personal data** (privacy page and Notion decisions log): photos and lines on posts, seen
by the circle; members' first names next to the sessions they back; comments and reactions;
imported session titles.

**Deletion:** an author deletes their own message or comment; the athlete hides anything, and
deleting the circle removes every photo, message and comment in it; a member can leave a circle.
Data stays in the EU.

### 9. Notifications

| Who | How many | What |
| --- | --- | --- |
| Athlete | One per training day | The day's messages: who is with them, a short teaser. Names-only setting for the lock screen |
| Supporter in the app | At most two a week per circle | The session they backed is posted; a reply to their comment; "still open" once a week |
| Supporter on the link | None for now | Email later, once there is a domain |
| Never | | "Did you train?", a second push in a day, pushes about comments to the athlete |

### 10. Infrastructure

| Today | Changes |
| --- | --- |
| Supabase in Frankfurt: database, anonymous sign-in, audio storage, three server functions | Photo bucket and signed photo links; the scheduled job sends the training-day push and the supporter pushes. Audio storage stays for messages already sent |
| Message screening (014) written but not live (PR #28) | **Goes live first**: the circle page and comments depend on it |
| App and link on the current address | Move to Korda's own address **once, before the beta**. Moving later logs every athlete out, because the phone forgets the anonymous account |
| Calendar import drops start times and titles | Keeps them |

Photos are small after shrinking, so Supabase should stay on the current plan. Anything that
changes the cost goes to Eric first.

## Still open

| Question | Where it stands | Who decides |
| --- | --- | --- |
| Is Korda the final name? | Working name, agreed 9 Dec. Next: check domains, app stores and EU and Benelux trademarks, then say it to 10 to 15 people (say it once, spell it, what is it for?) | Eric |
| Buying the domain | Only after the checks; about €40 to 60 a year; must happen before the beta | Eric |
| Final fonts and colours | Four options on the design canvas | Eric |
| Athlete figures | Code sketches only; a real set needs an illustrator or Figma's AI tool (uses Figma credits) | Eric |
| What pushes can do in a home-screen web app | iPhone: text only, only after "Add to Home Screen". Needs a check for supporters | Claude checks |
| Freemium | Ideas only: pay for expression, never for the loop | Eric, later |
| Which screening model | Open in #27 | Eric |

## The look so far (direction, not final)

- Every goal is a whole **place**: the full track, the pool with its lanes, the mountain, the
  bar with coloured plates. Each sport looks like itself.
- Bold, flat colour fields. No outlines, gradients, pixel art or children's-book look.
- Each goal gets its own **emblem** made of lines, and its own pair of colours.
- One avatar only: the athlete, as a flat figure with no face.
- A thin **progress bar** of sessions ("23/40").
- Nothing borrowed from the Olympics: no rings, no five Games colours together, no "Games".

## Changes to settled decisions in `specs/product.md`

| `product.md` says today | Becomes |
| --- | --- |
| Nopa, from the word for neighbour | Korda, from the sound of cordata, a rope team (working name) |
| Code says `corner` until the rename lands | Code and database say `circle` |
| Voice first, text welcome | Text only for now; voice later, once screened |
| Phase 1: on request, morning nudge | One push per training day at the athlete's hour |
| Never an install for senders | Sending never needs an install; the app is offered after |
| A shared circle streak | No streak; sessions together |
| No leaderboards, no competition; senders never see from whom | Credit public, comparison private; names visible in the circle |
| Sessions are easy, hard or long | Light, hard or big underneath, in the sport's own words |

## Out of scope

The native app and playback during a session (phase 2), voice messages, sharing outside Korda,
comparing circles with each other, payments and freemium, the pro fan tier, and Garmin
activity data.

## What this replaces

| Older work | What happens |
| --- | --- |
| The jar (engagement threads) | Dropped |
| Change 017, the full circle moment (PR #36, issue #35) | Its ideas are absorbed here; close |
| Change 018, the trail (PR #38, issue #37) | The trail stays, per session and in the new look; close |
| Issue #15, how senders hear they were listened to | Answered: a push in the app, email later; close |
| Issue #9, rename corner to circle in code | Kept, moved into Sprint 3, now also nopa to korda |
| Sporty, retro and Lines '68 looks | Replaced by the direction above |
| Lavender look (L1) | Stays live until the new look is picked |
| The names Baldo and Korda | Replaced by Korda |

These are closed only after Eric says yes on #39.
