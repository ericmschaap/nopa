# Capability: messages (phase 1)

The athlete opens their people's messages when they like: the morning of a training day, or
just before setting off. Written ones read on tap, voice ones play on tap.

Status: built in change 012; R1 and R4 changed in 019 (#40). Server: `submit_message`,
`mark_note_heard`, `remove_note`, `prepare_day`, `pushes_due` (`20261209000300_training_day_push.sql`);
the push is sent by `supabase/functions/korda-cron` (`push.ts`). App:
`athlete/src/screens/CircleScreen.tsx`, `athlete/src/ui/Messages.tsx`, `athlete/src/lib/plan.ts`
(`openNow`, `cameBack`, `openedOn`, `closedFor`), `athlete/src/lib/push.ts`, `athlete/src/lib/pushed.ts`.
Verified by `plan.test.ts`, `push.test.ts`, `e2e/db.test.mjs` (training-day push) and
`e2e/messages.spec.mjs`.

## Requirements

### R1 — Today's messages, on request (changed in 019)
The system SHALL show, under "Today", every unopened message left for today or an earlier
day, oldest first, each as a card with the sender's first name. Messages left for a later day
SHALL stay closed until that day; the calendar shows how many.

"Any training day" messages SHALL be given out one or two per training day (two when three or
more wait), at most one per person a day, the person whose words were given out longest ago
first. With no plan ahead at all, any day counts as a training day. A message the athlete lets
through after it was held is given out at once.

On a training day with nothing new, a message the athlete loved (sent a heart for) SHALL come
back, the one brought back longest ago first. Nothing SHALL mention that the day was quiet.

- GIVEN a message for Saturday and an "any training day" one, and today is a rest day Thursday
  WHEN the athlete opens the app
  THEN no card is under Today, and Saturday shows one message waiting that "opens that morning".

- GIVEN three "any training day" messages from Anna and one from Ben
  WHEN a training day comes
  THEN one from Anna and Ben's are given out; Anna's next one comes on the next training day.

### R2 — Open on tap
Today SHALL name who is with the athlete, never their words. Tapping Read SHALL open the
written messages of the day together; a voice message SHALL play once
tapped, and "Play all" SHALL play the voice ones in a row. Either way it is then opened
(heard-tracking), for the sender (recording R9) and for the streak.

- GIVEN a written message from Anna
  WHEN the athlete taps Read
  THEN the text shows and the message is marked opened, with any others written for today.

### R3 — Opened messages stay
Messages opened on a day SHALL stay under that day, to read or play again.

### R4 — One push on every training day (changed in 019)
The system SHALL let the athlete turn on a notification in this browser and SHALL then send
exactly one on every training day, whether or not anyone wrote: at the hour the athlete picks
(default 7:00), or 30 minutes before the session when it has a start time (from a calendar
import). Never after 21:00, and never this message twice in a day. The only other notification
on a training day is the evening reminder (how-did-it-go R6).

It SHALL carry the whole day: "Anna, Ben and 2 others are with you for today's long one." and
the start of the first written message, unless the athlete chose names only for the lock
screen. A quiet day says whose loved message came back, or just wishes a good session.
Several goals with a session today make one notification with a line each. Tapping it opens
the app and counts as reading the day's messages. No account, no email. On an iPhone the
athlete is told to add the app to the home screen first (iOS allows web push only there).

- GIVEN the push is on at 7:00 and today is a training day with nothing yet
  WHEN it is 7:00 where the athlete is
  THEN one notification arrives, and the day's message does not come again.

- GIVEN a session imported with a start time of 18:00
  WHEN it is 17:30 where the athlete is
  THEN the day's notification arrives (not at 7:00).

- GIVEN names only is on
  WHEN the notification arrives
  THEN it shows who is with the athlete, never their words.

- GIVEN a rest day
  WHEN the morning comes
  THEN no notification is sent.

### R5 — Thank and reply (added in 013)
The athlete SHALL be able to send a heart back for an opened message and one reply: a few words
(up to 500 characters) or up to 20 seconds of voice (web app; the native app later). Only that
message's sender SHALL see it, on their link and in the "opened" email.

- GIVEN Sam opened Anna's message and replied "It carried me"
  WHEN Anna reopens her link
  THEN she sees that Sam opened it, the heart if he sent one, and his reply
  AND Ben, who also sent a message, sees none of it.
  Verified by `e2e/pull.spec.mjs` and `e2e/db.test.mjs`. Server: `thank_note`, `reply_to_note`,
  `remove_reply`, `my_sent_messages`; voice replies reach the sender through the `nopa-reply`
  edge function (a 10-minute link).

### R6 — "Tell me when Sam opens it" (added in 013)
After sending, the sender page SHALL offer one optional email field, but only once Nopa has a
sending address (`opened_email_ready`). The system SHALL send one email per message, 20 minutes
after it was first opened (so a thank-you or reply can go with it), and none after that. Every
email has a link that removes the address everywhere. The address is deleted with the message
or the goal.

- GIVEN Anna left her email with her message and Sam opens it
  WHEN 20 minutes have passed
  THEN Anna gets one email: "Sam opened your message", with Sam's reply if there is one, and a
  quiet "Got a goal of your own? Start a circle."
  Verified by `nopa-cron/opened.test.ts`, `e2e/db.test.mjs`, `e2e/pull.spec.mjs`.
