# 020 — Evening reminder

Issue: #55. Status: built, waiting for Eric's OK to merge and go live.

## Why

A training day opens with the circle's messages and closes with "How did it go?". Today nothing
brings the athlete back to close it. Eric asked on 31 Dec 2026 for a notification or reminder to
confirm that the day's training is done.

## What changes

- One reminder in the evening, only while today's session has no post and no "Not today".
- It asks "How did today's long run go?" and opens that screen. "Not today" is there too, still
  one tap, still tells no one.
- At 19:00, or 30 minutes after a session with a start time should be over when that is later.
  At least two hours after the day's message, and never from 22:00 on.
- Tapping any Korda notification now also works when the app is already open. Before, it only
  brought the app to the front.

This replaces one line of change 019 (#40): "never a second push in a day, never 'did you
train?'". There are now at most two on a training day, and the second only if nothing was said
yet.

## Out of scope

- A setting for the reminder's hour, or for turning it off apart from the training-day message.
- Any reminder the next day, or anything about sessions left open. The trail stays as it is.
- Confirming without a photo or a line. A post still needs one of the two.
- Telling the circle that a session is still open.
