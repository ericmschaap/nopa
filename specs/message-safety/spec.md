# Capability: message-safety

The athlete decides what reaches them. Senders have no account, so a sender is recognised by a
random key their browser keeps.

Status: built in change 014. Server: `hide_note`, `remove_sender`, `unblock_sender`,
`submit_message` (sender key and limits) in `supabase/migrations/20261201001200_message_safety.sql`;
`screen_text`, `release_note` in `…001400_screening_rules.sql` (R4).
App: `athlete/src/ui/Messages.tsx` ("hide or remove"), `athlete/src/ui/KeptOut.tsx`. Sender
page: `supporter/app.js`. Verified by `e2e/db.test.mjs` (message-safety) and
`e2e/messages.spec.mjs`.

## Requirements

### R1 — Hide a message, and bring it back
The system SHALL let the athlete hide any message in their circle. A hidden message SHALL NOT
appear under Today or on the calendar, SHALL NOT count on the share link or in the morning
nudge, and SHALL be listed under "Kept out" with "bring back" and "remove". Only the owner can
hide or bring back. The sender is not told.

- GIVEN a written message from someone the athlete would rather not read today
  WHEN the athlete taps "hide or remove", then "hide it"
  THEN the card leaves Today, the link's count for that day drops by one, and the message is
  listed under "Kept out".

### R2 — Remove a sender
The system SHALL let the athlete remove the sender of a message: every message from that
sender's browser in the circle is deleted (audio included), and that browser can no longer
send to the circle, including through a new link. The athlete SHALL see the first names of
people they removed and can let each back in. Sender keys are never shown to the athlete.

- GIVEN Rob sent two messages from his phone and Anna one
  WHEN the athlete removes Rob from the circle
  THEN both of Rob's messages are gone, Anna's stays, and Rob's next message is refused with
  "This circle is not taking messages from this browser."

- GIVEN a message sent before sender keys existed
  WHEN the athlete removes its sender
  THEN only that message goes, and the app suggests making a new link.

### R3 — Limits per browser and per circle
The system SHALL refuse a message without a valid sender key, and SHALL accept at most
6 messages an hour and 20 a day from one browser, and at most 30 an hour and 100 a day per
circle. Refusals are explained kindly on the sender page.

- GIVEN a sender who has sent 6 messages in the last hour
  WHEN they send a 7th
  THEN it is refused, and another sender can still send.

### R4 — Simple rules hold a written message for the athlete (added in 014, layer 4 step 1)
The system SHALL hold back a written message, or one signed with a name, that contains a
link, a phone number or email address, a long run of one character, or a phrase from a short
per-language list of clear insults and threats. A held message SHALL NOT appear under Today
and SHALL NOT make a morning nudge; the athlete sees "A message from Rob is waiting for you to
decide" with the reason, and can show it, remove it or remove the sender. On the link it still
counts, so the sender learns nothing. Nothing is dropped. Sports talk passes. Voice is not
checked yet.

- GIVEN a message "Cheap watches at www.example-shop.com"
  WHEN it is sent
  THEN it is held with the reason "it has a link in it", and shows only once the athlete taps
  "show it".

- GIVEN "Kill it today, smash that long run!"
  WHEN it is sent
  THEN it goes straight to Today.
