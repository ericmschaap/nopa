# Spec delta — plan

Added to `specs/plan/spec.md` once 015 is agreed and built.

### R6 — A plan can be brought in from a calendar
The system SHALL let the athlete bring in a plan once from a calendar link or `.ics` file,
SHALL show a preview with a guessed kind and length per day that the athlete can change, and
SHALL save only the day, kind and minutes of each session. It SHALL NOT keep the link or the
event titles.

- GIVEN a calendar with "Long run 18 km" on Sunday lasting 1 h 50 and "Threshold 5×5" on Tuesday
  WHEN the athlete brings it in
  THEN the preview shows Sunday as a long one of 110 minutes and Tuesday as a hard one.

- GIVEN a calendar event "Rest day" on Friday
  WHEN the athlete brings it in
  THEN Friday is not a training day.

- GIVEN two events on the same Saturday, 30 and 60 minutes
  WHEN the athlete brings it in
  THEN Saturday has one session of 60 minutes.

- GIVEN events after the finish day
  WHEN the athlete brings it in
  THEN none of them is planned.

- GIVEN a message left for Wednesday and an imported plan with no Wednesday session
  WHEN the athlete taps "Use this plan"
  THEN the message becomes an "any time" message.

- GIVEN a link that cannot be read or holds no events in range
  WHEN the athlete brings it in
  THEN nothing changes and they are told in one line, with the usual week still available.
