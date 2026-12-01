# Capability: feedback

The website asks anyone what would make Nopa better, and which ideas for what's next they would
use.

Status: built in change 013. Page: `feedback/index.html`. Server: `leave_feedback`,
`vote_roadmap`, tables `feedback` and `roadmap_votes`, views `roadmap_tally` and `circle_sources`
for reading in the Supabase SQL editor. Verified by `e2e/db.test.mjs` and `e2e/pull.spec.mjs`.

## Requirements

### R1 — Anyone can leave feedback, no account
The system SHALL let anyone leave a few words, say whether they are an athlete or a sender,
and optionally leave an email for an answer.

### R2 — "I'd use this"
The page SHALL list a few ideas for what might come next; a tap counts one vote, once per
browser. Votes are not tied to a person.

### R3 — Nobody reads it through the API
Feedback, emails and votes SHALL NOT be readable with the public key or as an athlete.

- GIVEN feedback left on the page
  WHEN anyone queries `feedback`, `roadmap_votes` or `roadmap_tally` through the API
  THEN they get nothing.

### R4 — Reached from everywhere
The app (bottom of a goal), the sender's thank-you screen and the front door SHALL link to it.
