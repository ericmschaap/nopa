# Capability: messages (phase 1)

The athlete opens their people's messages when they like: the morning of a training day, or
just before setting off. Written ones read on tap, voice ones play on tap.

Status: built in change 012. Server: `submit_message`, `mark_note_heard`, `remove_note`,
`nudges_due` in `supabase/migrations/20261130*.sql`; the nudge is sent by
`supabase/functions/nopa-cron`. App: `athlete/src/screens/CornerScreen.tsx`,
`athlete/src/ui/Messages.tsx`, `athlete/src/lib/plan.ts` (`openNow`, `openedOn`, `closedFor`),
`athlete/src/lib/push.ts`. Verified by `plan.test.ts`, `nudge.test.ts`, `e2e/db.test.mjs`
(morning nudge) and `e2e/messages.spec.mjs`.

## Requirements

### R1 — Today's messages, on request
The system SHALL show, under "Today", every unopened message left for today or an earlier
day, and every "any time" message, oldest first, each as a card with the sender's first name.
Messages left for a later day SHALL stay closed until that day; the calendar shows how many.

- GIVEN a message for Saturday and an "any time" one, and today is Thursday
  WHEN the athlete opens the app
  THEN one card is under Today, and Saturday shows one message waiting that "opens that morning".

### R2 — Open on tap
A written message SHALL show its text only once tapped; a voice message SHALL play once
tapped, and "Play all" SHALL play the voice ones in a row. Either way it is then opened
(heard-tracking), for the sender (recording R9) and for the streak.

- GIVEN a written message from Anna
  WHEN the athlete taps Read
  THEN the text shows and the message is marked opened.

### R3 — Opened messages stay
Messages opened on a day SHALL stay under that day, to read or play again.

### R4 — Morning nudge
The system SHALL let the athlete turn on a morning notification in this browser. On a
training day with messages waiting, it SHALL send one notification between 7:00 and 12:00
local time, once a day: "3 messages are waiting for today's long one." No account, no email.
On an iPhone the athlete is told to add Nopa to the home screen first (iOS allows web push
only there).

- GIVEN the nudge is on, today is a training day and two messages are waiting
  WHEN it is 7:15 where the athlete is
  THEN one notification arrives, and no second one that day.

- GIVEN a rest day
  WHEN the morning comes
  THEN no notification is sent.
