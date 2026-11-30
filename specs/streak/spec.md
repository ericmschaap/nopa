# Capability: streak

One shared streak per circle, kept alive by everyone together. People read it as "weeks side
by side".

Status: built in change 006; shown as weeks side by side since change 009. Server: `corner_streak`, `get_corner_by_token`,
`my_corner_streaks` in `supabase/migrations/*streak.sql`. Shown in `supporter/app.js` and
`athlete/src/screens/CornerScreen.tsx` (wording: `athlete/src/lib/streak.ts`). Verified by
`e2e/db.test.mjs`, `e2e/streak.spec.mjs`, `streak.test.ts`.

## Requirements

### R1 — One streak for the whole circle
The system SHALL keep a single streak per circle, counted in weeks (ISO weeks, Monday to
Sunday, UTC): the number of consecutive weeks in which the athlete opened at least one
message from anyone in the circle (changed in 012; it used to count messages sent). It is
computed from the notes when read; nothing is stored.

- GIVEN messages from Anna, Ben and Anna opened in weeks 1, 2 and 3, and today is in week 3
  WHEN the streak is read
  THEN it is 3.

- GIVEN messages sent this week that the athlete has not opened
  WHEN the streak is read
  THEN this week is not yet kept.

- GIVEN three notes all sent in the same week
  WHEN the streak is read
  THEN it is 1.

### R2 — A week with no note breaks it, but only once the week is over
The system SHALL treat the current week as still open: a streak that reached last week stays
alive until this week ends without a note.

- GIVEN notes in each of the last 2 weeks and none yet this week
  WHEN the streak is read
  THEN it is 2, and this week is reported as not yet kept.

- GIVEN the latest note was sent two or more weeks ago
  WHEN the streak is read
  THEN it is 0.

- GIVEN notes four and three weeks ago, none two weeks ago, then last week and this week
  WHEN the streak is read
  THEN it is 2: a streak restarts after a gap.

- GIVEN a circle with no notes
  WHEN the streak is read
  THEN it is 0.

### R3 — No individual streaks
The system SHALL NOT compute or show a streak per sender.

- GIVEN a circle with notes from several people
  WHEN the athlete or a supporter looks at the circle
  THEN they see one streak for the circle and no per-person counts.

### R4 — Everyone sees it, and it is hard to miss
The system SHALL show the streak to the athlete in the app and to supporters on the share
page as a row of dots, one per week side by side with this week's dot hollow until someone
has left a message, a headline ("3 weeks side by side") and one plain sentence that names
the athlete on the supporter's side.

- GIVEN a circle with a streak of 3 and no note yet this week
  WHEN a supporter opens the share link
  THEN they see three filled dots and one hollow, "3 weeks side by side", and "Someone has
  been there for Sam every week for 3 weeks. This week is still open. Will it be you?"

- GIVEN a supporter who sends a note in a week that had none
  WHEN the page refreshes the circle
  THEN the headline goes up by one, this week's dot is filled, and the sentence ends
  "this week too".

- GIVEN a circle whose streak is 0
  WHEN anyone looks at it
  THEN a supporter reads "Be the first one there" and the athlete reads "No one yet. Send
  your link to the people close to you.", never a broken streak.
