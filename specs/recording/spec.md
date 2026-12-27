# Capability: recording

A supporter records a short voice message from the share link and sends it. (People read
"message"; the code and database say `note`.)

Status: built in change 002; choosing a day added in change 009. Page: `supporter/`. Server rules: `supabase/migrations/*recording*`.
Verified by `e2e/supporter.spec.mjs` and `e2e/db.test.mjs`.

## Requirements

### R1 — Record in the browser (parked in 019: text only for now)
Voice is parked until it can be screened (#41). The recorder stays in the code, hidden; while
it is parked the system SHALL refuse new voice messages and audio uploads from the link.
Older voice messages still play. When voice returns, the system SHALL let a supporter record a voice note of up to 60 seconds in the browser, and
listen back or re-record before sending.

- GIVEN a supporter who has picked a day (or "any time") on a valid share link
  WHEN they tap record, allow the microphone, speak, and tap stop
  THEN they can play the recording back, re-record it, or send it.

- GIVEN a supporter who is recording
  WHEN 60 seconds have passed
  THEN recording stops by itself and the note is ready to review.

- GIVEN a supporter who denies microphone access (or whose browser cannot record)
  WHEN they tap record
  THEN they see a plain explanation and nothing is sent.

- GIVEN a recording shorter than half a second, or one the browser cannot decode
  WHEN recording stops
  THEN the supporter is asked to try once more and nothing is kept.

### R2 — Send with a first name, no account
The system SHALL store a submitted note against the circle with the supporter's first name,
without any account.

- GIVEN a supporter with a recording ready and the first name "Anna" entered
  WHEN they tap send
  THEN the note is stored for that circle with sender "Anna" and they see a thank-you.

- GIVEN a supporter with a recording ready and no first name
  WHEN they tap send
  THEN nothing is sent and they are asked for their first name.

### R3 — No contact is collected (changed in 012)
The system SHALL NOT ask a sender for an email or phone number until a way to notify them
exists (#15). Instead the sender sees on the link itself when their message was opened (R9).

- GIVEN a sender who has just sent a message
  WHEN the thank-you screen shows
  THEN no contact is asked for.

### R4 — Contacts stay private
The system SHALL NOT expose a supporter's contact to the athlete or to other supporters.

- GIVEN a note with a stored contact
  WHEN the athlete lists their notes, or anyone opens the share link
  THEN the contact is not included.

### R6 — For a chosen day, or any time
The system SHALL store with each message the session the supporter picked, or none for "any
time", and SHALL refuse a session that belongs to another circle. Where the athlete has no
plan yet, a message can still be left.

- GIVEN a supporter who taps tomorrow's hard session and sends a message
  WHEN it is stored
  THEN it is attached to that session, and the supporter reads "Sam will hear you somewhere
  along tomorrow's hard one."

- GIVEN a supporter who chooses "Or any time"
  WHEN they send a message
  THEN it is attached to no session.

### R7 — Written, 280 characters (added in 012, changed in 019)
The system SHALL let a sender write a message of up to 280 characters, counted without the
spaces around it. The limit SHALL be said plainly next to the box. There is no recording for now.

- GIVEN a sender on the message screen
  WHEN it opens
  THEN a text box is ready, labelled "Your message, up to 280 characters", and there is no "Say it".

- GIVEN a sender with nothing written
  WHEN they tap Send
  THEN nothing is sent and they are asked to write a few words first.

- GIVEN a message of 281 characters (from any client)
  WHEN it is sent
  THEN it is refused with `message_too_long`; a voice message is refused with `text_only`.

### R8 — Limits against a leaked link (added in 012)
The system SHALL accept uploads only into the folder of a real share link
(`inbox/<share token>/`), at most 20 an hour per link, and at most 30 messages an hour per
circle (more limits per browser and per day in `message-safety` R3). Uploads never attached to a message SHALL be removed after a day.

- GIVEN a link forwarded far beyond the circle
  WHEN a 31st message arrives within an hour
  THEN it is refused with a plain "try again a little later".

### R9 — The sender sees when it was opened (added in 012)
The system SHALL give the sender's browser a private token for each message it sends, and
SHALL show on the same link, for messages sent from that browser, whether each was opened.
The token SHALL be stored on the server only as a hash.

- GIVEN Anna sent a message from her phone and Sam has read it
  WHEN Anna opens the link again on that phone
  THEN "What you sent" lists it as opened.

### R10 — A sender can remove their message (added in 012)
The system SHALL let the sender remove a message they sent, from the browser they sent it
from, at any time; its audio SHALL be removed from storage within 15 minutes.

- GIVEN Anna sent a message by mistake
  WHEN she taps "remove my message"
  THEN it is gone from the athlete's app and the audio is queued for removal.

### R5 — Playable on every phone
The system SHALL store notes in a format both iOS and Android can play natively.

- GIVEN a note recorded in any supported browser
  WHEN it is uploaded
  THEN it is stored as a mono 16-bit 22.05 kHz WAV file (at most 4 MB) in the private
  `notes` bucket, which accepts nothing else.
