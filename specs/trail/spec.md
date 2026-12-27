# Capability: trail and session words (change 019, #43)

The trail replaces the calendar and the shared streak. It is about sessions, not dates.

Status: built in #43. Server: `default_session_words`, `circle_words`, `set_circle_words`,
`get_circle_by_token` (words, sessions together), `get_plan_by_token` (titles) in
`supabase/migrations/20261209000400_trail_and_session_words.sql`. App: `athlete/src/lib/trail.ts`,
`athlete/src/lib/words.ts`, `athlete/src/ui/Trail.tsx`. Friend page: the coming sessions list in
`supporter/app.js`. Verified by `trail.test.ts`, `e2e/db.test.mjs` (trail and session words) and
`e2e/athlete-circles.spec.mjs`, `e2e/supporter.spec.mjs`.

Shown in the app's Trail tab; the steps are solid dots, lit in yellow (#51). Today shows a bar
with how much of the trail is walked, and no numbers.

## Requirements

### R1 — One step per session
The system SHALL show one step per planned session, from the first to the finish, in order.
A step SHALL light up once the athlete has said how it went (#42). Today's step stands out.
Tapping a step shows that session.

### R2 — Sessions together, steps walked and to go
The system SHALL show "N sessions together", the number of sessions done, which only goes up.
While fewer than half the steps are walked it SHALL count the steps walked; after that, the
steps to go. Nothing SHALL count or name a session that was not done.

- GIVEN ten sessions and today is the sixth
  WHEN the athlete opens the goal
  THEN the trail says "5 steps to go".

### R3 — The sport's own words
Every session SHALL be light, hard or big underneath. The circle's sport SHALL set the words:

| Sport | Light | Hard | Big |
| --- | --- | --- | --- |
| Run | easy run | intervals | long run |
| Swim | easy swim | sets | long swim |
| Lift | technique | heavy day | max day |
| Climb or hike | short outing | training | big day |
| Anything else | easy | hard | big |

The athlete SHALL be able to pick the sport when making a goal and later, and rename any of the
three words. The app, the friend page and the training-day push SHALL all use the circle's words.

- GIVEN a lifting goal whose athlete renamed "max day" to "PR day"
  WHEN a friend opens the link
  THEN the coming big sessions read "PR day".

### R4 — Imported titles
A session brought in from a calendar SHALL keep its title ("6 x 800 m"). The circle SHALL see it
next to the session unless the athlete hides titles.

### R5 — No streak
The shared weekly streak SHALL be gone from the app, the friend page and the database.
