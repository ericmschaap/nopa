# 018 — The trail: a journey map instead of the calendar, for any goal

Status: **proposed 7 Dec 2026, waiting for Eric's OK.** GitHub issue: #37.
Mockups: [design canvas](https://claude.ai/artifact/2qFcC3BgTcWRzutY6193YB), and in the project
files `design/journey-map-options.png` (calendar against three layouts) and
`design/journey-trail-any-goal.png` (the trail for a race, a lift and a mountain).

## Why

Eric asked (7 Dec 2026) whether the plan has to be a calendar, or could be simpler and more
abstract, like a line or a level map leading to the goal. Three layouts were drawn beside today's
calendar: a vertical line, a winding trail of stones, and a weeks bar with "next up" cards. Eric
chose **the trail**: the path of steps is a mechanic people already know from learning apps, and
it shows the goal as a journey, which is what Nopa is about.

He also asked that Nopa not read as a runners-only app. A weightlifting PR or a mountain must fit
as naturally as a marathon. So this change does two things: the trail, and wording that suits any
goal.

Earlier (Nov 2026) Eric asked for a plain, calendar-first look. This change replaces that choice
for the goal screen; the plain style of everything else stays.

## What changes

### 1. The goal screen shows a trail, not a month grid

- A winding path climbs from today (bottom) to the goal (top). Each training day is a stone.
- **Today** is a large lime stone with the faces of whoever left a message.
- A **filled** plum stone has messages waiting and shows the sender's face. A **dashed** stone is a
  training day nobody has picked yet ("no one yet"). The trail is drawn so it can continue below today:
  change 017 adds a short "way so far" there (past stones, whose faces show by consent).
- Near stones carry a weekday label ("Wed", "Sun"). After about two weeks the stones get small and
  quiet, with a line such as "14 more weeks", ending at the goal marker.
- Tapping a stone does what tapping a calendar day does today: opens that day (its messages, or
  change or remove the session).
- Under the trail, one "Next" card: "Wednesday, a hard one", with faces if someone is there.
- Rest days are not drawn: the trail is made of training days only.

### 2. The friend's page uses the same trail

Senders pick a stone instead of a calendar day ("be there for Sam on Wednesday"). The "any time"
choice stays. Dashed stones invite them in. Stones the sender has left a message on get a lime
ring, so they can see where they have shared the journey and where not. Whose faces others see
on the other stones, and with whose consent, is decided in change 017 (the circle page); the
trail only needs to draw a face or a plain filled stone per day.

### 3. Any goal, not only running

- **Session words: easy, hard, big** (Eric chose 7 Dec 2026). "A long one" becomes "a big one" in
  all copy. In code and database the value stays `long` for now, like `corner`, so no live data is
  renamed; only labels change.
- **Goal marker:** when naming a goal, the athlete picks one of three plain shapes for its end:
  a **flag** (a race or event), a **target** (a number to hit, like a lift), a **peak** (a summit or
  a place to reach). Default flag. No sport icons on the stones; they look the same for everyone.
- Onboarding and example copy stop assuming running ("Berlin Marathon" stays one example among a
  lift and a climb).

## What is lost compared with the calendar

- No month at a glance with weekdays lined up and rest days visible.
- A date far ahead is harder to reach: the trail squashes the distant weeks. Answer: tapping
  "14 more weeks" opens a simple list of every training day up to the goal, grouped by week. That
  list is also the accessible view for screen readers.
- The trail is harder to draw well across phone sizes than a grid. It will be drawn in SVG from
  the list of sessions, with fixed spacing, and tested on a small and a large phone.

## What does not change

- The plan data: sessions, the usual week, single-day changes, and the `.ics` import (change 015).
  The import keeps guessing kinds the same way; a guessed `long` is shown as "a big one".
- Messages, the morning nudge, the shared streak.

## Data

One new column: `corners.finish_marker` text, `'flag' | 'target' | 'peak'`, default `'flag'`,
set by the owner only. No new personal data.

## Out of scope

- Levels, points, coins, locked stages or mascots. We take the idea of a path of steps, not a
  game's look or reward system; tone stays soft.
- The past days below today and who appears on them: drawn in change 017 ("Your steps on the
  trail"). 018 only keeps the layout open for it.
- Free-choice icons or photos for the goal.
