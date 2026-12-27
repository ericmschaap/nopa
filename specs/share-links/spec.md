# Capability: share-links

Each circle has one link the athlete sends to their people.

Status: built; what the link shows grew in change 009. R2–R4 in change 002 (`supporter/`, `get_corner_by_token`), R1 in change 003
(`athlete/src/screens/CornerScreen.tsx`). Verified by `e2e/supporter.spec.mjs`,
`e2e/athlete-corners.spec.mjs`, `e2e/db.test.mjs`.

## Requirements

### R1 — Every circle has a share link
The system SHALL give every circle an unguessable share link of the form
`<SUPPORTER_URL>/?c=<share_token>` as soon as it is created.

- GIVEN an athlete who has just created a circle
  WHEN they look at the circle
  THEN they see its share link, can copy it in one tap, and can open the system share
  sheet with a short invitation that contains the link.

### R2 — The link opens the circle for anyone, no account
The system SHALL show the athlete's first name, the goal, its day and the plan (see `plan`
R4) to anyone who opens the link in a browser, without sign-up.

- GIVEN a share link for the circle "Berlin Marathon" finishing on 2027-09-26
  WHEN a supporter opens it in a browser they have never used with Nopa
  THEN they see whose goal it is, "Berlin Marathon", its day, the next session with how many
  people are there (never who), and one button to be there too. The other sessions, and "any
  time", are one tap away.

### R3 — Unknown links fail gently
The system SHALL show a friendly message, and no recording controls, when the link's token
does not match a circle.

- GIVEN a link with a token that matches no circle (or no token at all)
  WHEN someone opens it
  THEN they see a gentle "this link doesn't seem to lead anywhere" message and cannot record.

- GIVEN a valid link opened with no connection to the backend
  WHEN the page cannot load the circle
  THEN it says it couldn't open the circle just now and offers "Try again", rather than
  calling the link broken.

### R5 — A new link replaces the old one (added in 012)
The system SHALL let the athlete make a new share link; the old one SHALL stop working at once.

- GIVEN a link that was forwarded too widely
  WHEN the athlete makes a new one
  THEN the old link shows "This link doesn't seem to lead anywhere".

### R4 — The link reveals nothing else
The system SHALL NOT expose other supporters' notes, names or contacts through the share link.

- GIVEN a circle that already holds notes
  WHEN a supporter opens the share link
  THEN they can read only the athlete's first name, the goal, its day, the shared streak, and
  how many messages each upcoming session has.

### R6 — Nothing stands before sending (added in 013)
The sender page SHALL NOT ask for an install, an account or a contact before a message is sent,
and SHALL NOT show an install banner.

- GIVEN a friend opening a share link for the first time
  WHEN they write a message and send it
  THEN they were asked for nothing but a first name.

### R7 — Every new circle says where it came from (added in 013)
The system SHALL record, once per circle, the moment that brought its athlete (after sending,
opened on the link, opened email, front door, feedback, direct) and, for a sender link, which
circle it came from. No personal data is kept with it.

- GIVEN Anna, who sent Sam a message and tapped "Start your own circle"
  WHEN she makes a goal in the app
  THEN her circle is recorded as started "after sending", from Sam's circle.
  Verified by `e2e/pull.spec.mjs`, `e2e/db.test.mjs`, `athlete/src/lib/source.test.ts`.

### R8 — The athlete is sent to the app (added in 013)
The sender page SHALL recognise the circle's own athlete (in a browser where the app knows
them) and offer to open the app instead of the sender flow.

### R9 — The quiet pull (added in 013)
The sender page SHALL offer "Start your own circle" after sending, and "Got a goal of your own?
Start a circle" once one of their messages has been opened. Neither ever blocks sending.
