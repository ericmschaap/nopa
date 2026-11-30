# 012 — Messages on request, text or voice (phase 1)

Status: **agreed with Eric on 30 Nov 2026.** GitHub issue: #18. Also closes #10 and #11.

## Why

The core promise of Nopa (voices spread through a session, over the athlete's own music, with
the phone locked) needs a native app that has not yet run on a real phone (#6, #12). The only
thing anyone can try today is a web build that cannot keep that promise on a locked phone.
The four-perspective review of 28 Nov found that this, plus a handful of promises the screens
make but nothing keeps, is what stands between Nopa and a beta.

Eric's call: get the basics right first. Ship a phase 1 that works in any browser today, learn
from real circles, and keep building the in-session app in parallel.

## What changes

1. **On request instead of in-session autoplay (supersedes settled decision 3 for phase 1).**
   The athlete opens the day's messages whenever they like: the morning of a training day, or
   just before setting off. Messages left for a day stay closed until that day. "Spread through
   the session" returns in phase 2 with the native app; its code stays in `athlete/src/lib/`.
2. **Text or voice (extends settled decision 2).** Senders write by default, because recording
   on a laptop feels unnatural. Recording a voice message is one tap away, and as prominent as
   writing on a phone. A written message is up to 1,000 characters; a voice message up to 60 s.
3. **Cards.** The athlete sees each message as a card with the sender's first name. A written
   one opens on tap, a voice one plays on tap. "Play all" plays the voice ones in a row.
4. **Morning nudge.** On a training day with messages waiting, the athlete gets a notification
   in the morning: "3 messages are waiting for today's long one." Web push, no account, no
   email. On an iPhone it needs Nopa on the home screen (iOS only allows web push there).
5. **Streak = opened.** A week counts when the athlete opened at least one message in it. This
   ends the contradiction between `product.md` ("heard") and `specs/streak` ("sent").
   In the database "opened" is still `notes.heard_at` until the rename in 011.

### Fixes from the review

| Review point | What changes |
| --- | --- |
| Web build promises locked-phone playback | Gone: phase 1 never plays on its own. |
| Calendar stops 12 weeks out | The plan reaches the finish date; both calendars page week by week to it. |
| Losing the phone loses the goal | A private "your own link" opens the goal on another phone or laptop. No email needed. |
| First screen asks before it explains | One line on what Nopa does; the usual week is offered as a starting point. Real date picker on the web. |
| "We'll let you know when Sam listened" with nothing behind it | No contact is asked for any more. The sender sees "Sam opened it" on the same link instead (kept in their browser). |
| Sender can't take a message back | "Remove my message", with a token only that browser holds. |
| Nothing says where the voice goes | One line: only the athlete opens it; removable any time; deleted with the goal. |
| Page starts with a calendar, not a reason | First lines say who, what for, and when they'll see it. |
| No deletion at all | Sender removes their message; athlete removes any message, or deletes the goal. Audio files are purged from storage within 15 minutes. |
| Anyone can fill the storage | Uploads must name a valid link (`inbox/<share token>/<id>.wav`), at most 20 an hour per link. Files never attached to a message are purged after a day. |
| No abuse controls | At most 30 messages an hour per circle; the athlete can remove a message and make a new link (the old one stops working). |
| Orphan anonymous accounts | Anonymous accounts that own nothing are deleted after 30 days. |
| No measurement | An `events` table counts link opens, messages sent and opened, circles made. No names, no content. |
| Contact data is raw text | Not collected any more; the existing table stays empty until notifications are decided (#15). |
| Share link previews badly | Open Graph tags on the sender page. |
| The sender page doesn't recruit | "Working towards something yourself?" after sending. |
| Streak line confuses senders | One sentence says what it counts. |

## Out of scope

- The front door at the site root (its own thread).
- Renaming corner to circle and note to message (011, waiting for Eric's OK on the database rename, #9).
- In-session playback and the native build (010, #6, #12).
- Telling senders by email, SMS or WhatsApp that the athlete opened their message (#15).

## Personal data

New: the athlete's push subscription (an address at Apple, Google or Mozilla to deliver the
nudge, plus their time zone), and written message text. Both are deleted with the goal or
when the athlete turns the nudge off. Removed: sender contacts are no longer collected.
Recorded in the Notion decisions log.
