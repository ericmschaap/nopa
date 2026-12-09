# 014 — Message safety: the athlete stays in control

Status: **layers 1 to 3 agreed with Eric on 1 Dec 2026** and built in this change. Layer 4
(automatic screening) is a design for Eric to decide on: [`design.md`](design.md).
GitHub issues: #26 (layers 1 to 3), #27 (layer 4, needs Eric).

## Why

Only people with a circle's link can send, so the realistic risks are a link forwarded beyond
the circle, one person who sends something unkind or odd, and plain spam. The athlete is the
hard side of the network: one bad message on the morning of a long run can cost us that
athlete. They need to be able to deal with it in one tap, without anyone being told.

## What changes

Layer numbers follow the conversation with Eric.

1. **Hide, remove, remove the sender.** Each card has "hide or remove". *Hide it* takes the
   message out of Today, the calendar dots, the link's counts and the morning nudge, and keeps
   it under a new "Kept out" list to bring back or remove. *Remove it* deletes it for good (as
   in 012). *Remove Anna from your circle* deletes everything that browser sent to the circle
   and stops it sending again, even after a new link. The athlete can let them back in from
   "Kept out". Nobody is told.
2. **New link** (already in 012, unchanged): the old link stops working at once. "Kept out"
   tells the athlete that removed people stay out even with a new link.
3. **Limits.** Per circle: 30 messages an hour (012) and now 100 a day. Per sender browser:
   6 an hour and 20 a day. Written messages stay at 1,000 characters, voice at 60 s, names at
   40 characters, uploads at 20 an hour per link (all from 002/012). The sender page explains a
   refusal kindly ("You've sent Sam a lot today. Thank you!").

### How a sender is recognised without an account

The sender page makes a random key once per browser and keeps it in local storage. Every
message carries it; the server stores only its sha256 (`notes.sender_key_hash`) and never
shows it to the athlete. "Remove the sender" blocks that hash for the circle
(`blocked_senders`, with the first name so the athlete knows whom they removed).

This identifies a browser, not a person. Someone determined can clear their storage or switch
browser; the per-circle limits and a new link remain the backstop, and layer 4 would add a
content check. Messages sent before this change carry no key: removing their sender removes
that one message, and the app suggests a new link.

## Personal data

New: a hashed random browser key per message and per removed sender, plus the first name of a
removed sender. No IP addresses, no device fingerprints. Both go when the message or circle
goes (`on delete cascade`). To be added to the Notion decisions log.

## Out of scope

- Automatic screening of text and voice (layer 4): see `design.md`, waiting on Eric.
- Reporting abuse to Nopa itself, and sender-side blocking across circles.
- IP-based limits (would mean processing IP addresses; not needed while links are private).
