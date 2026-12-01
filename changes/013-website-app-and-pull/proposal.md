# 013 — Website, app and the pull from sender to athlete

Status: **agreed with Eric on 1 Dec 2026** (all three decisions as recommended), built in PR #25. Direction agreed in the project chat on 1 Dec 2026
(roles, and pull mechanisms 1, 2 and 5).

## Why

Nopa now has three things people can open: a front door (PR #21), the sender page behind each
share link, and the athlete app. Nothing yet says which job each one does, so they drift: a
sender can land on the app, an athlete on the sender page, and the only route from "friend
who sent a message" to "athlete with a goal" is one line after sending.

Growth for Nopa comes from that route. Every circle brings in several senders, and some of
them are working towards something themselves. If a fraction of them start a circle, Nopa
grows without marketing. So the route should be designed, and measured, before money goes
into a domain or into promotion.

## What changes

### 1. One job per place

| Place | Who | Its job | Never |
| --- | --- | --- | --- |
| **Website** (front door, site root) | Anyone curious | Say what Nopa is, start a circle, collect feedback and ideas for what's next | Hold any goal or message |
| **Sender page** (the share link) | Friends and family | Open, write or record, send. Come back to see it was opened and read the reply | Ask for an install, an account or a contact before sending |
| **App** | Athletes | Make the goal, share the link, get the morning nudge, open messages, thank people, keep the streak | Be needed by a sender |

- The sender page works the same on a phone and on a laptop. It never shows an install banner.
- The app in phase 1 is the web app at `/app`, added to the home screen (on an iPhone that is
  what makes the morning nudge possible). The App Store app comes later and is out of scope
  here; when it comes, the athlete's account and goal carry over, because the backend is the
  same.
- Every "start a circle" button, wherever it is, goes to the same place in the app, with a
  note of where it came from (see 4).
- If an athlete opens their own share link on a phone that knows them, the page says "This is
  your circle" and offers to open it in the app instead of asking them to send a message to
  themselves.
- Addresses stay as they are for now (`/`, `/supporter/?c=…`, `/app/`). When a domain comes,
  only the host changes, so links already in group chats keep working through a redirect.

### 2. Pull 1: "They opened it" (beta)

The strongest moment for a sender is finding out their message landed. Today they only see
this if they happen to reopen the link.

- After sending, the thank-you screen offers, optionally: "Want to hear when Sam opens it?"
  with one field for an email address.
- When the athlete opens the message, the sender gets one short note: "Sam opened your message
  before today's long one." Below it, quietly: "Got a goal of your own? Start a circle."
- Without an email, the same moment still happens on the link itself: reopening it shows
  "Sam opened it" and, if there is one, Sam's reply (pull 2), with the same quiet line under it.
- One note per message at most. The email is used for nothing else, is deleted when the
  message or the goal is deleted, and every note has a one-tap "stop these".

This is the sender notification question from #15, answered with email first. Email is also
the one part of this change that needs a domain and a sending provider (see decisions).

### 3. Pull 2: the athlete says thank you (beta)

Hearing back is what makes a sender want the same thing for themselves.

- On each opened message card the athlete has "Thank" (one tap, a heart) and "Reply" (a few
  written words, or up to 20 seconds of voice).
- The sender sees the thank-you or reply on their link, and in the "opened" email if they left
  one.
- A reply belongs to one message: only that sender can see it, and it disappears when the
  message or the goal is deleted.
- Replies are optional and never counted. No "Sam hasn't thanked you yet".

### 4. Pull 5: a soft prompt after sending (beta), and measuring the route

- The line already on the thank-you screen stays: "Working towards something yourself? Start
  your own circle." It is never shown before sending and never in the way of sending.
- Its link carries where it came from. When someone makes a goal after following it, the
  database records "this circle started from a sender link of circle X" (no names, no
  message, nothing about the person). The same is recorded for "from the front door", "from an
  opened email" and "direct".
- That gives one number to watch in the beta: of the people who sent a message, how many
  started a circle, and which moment brought them.

### 5. Feedback and ideas for what's next, on the website

- A short page on the website, linked from the app's settings, the sender's thank-you screen
  and the front door: "What would make Nopa better?" One free-text box, "I'm an athlete / I
  sent a message", and an optional email if they want an answer.
- Under it, a short list of what might come next (for example: messages during the run itself,
  a recap on finish day, the app in the App Store), each with "I'd use this". Taps are counted,
  not tied to a person.
- Both are stored in Nopa's own EU database the same way as the early-access list (anyone can
  write, nobody can read through the API; Eric reads them in Supabase). No third-party survey
  tool.

### Later (not in this change)

- The circle streak shown more prominently to senders.
- A recap for the whole circle on finish day, with "Your turn next?".

## Spec deltas

These are merged into `specs/` when the change is built.

**share-links**
- R6: The sender page SHALL NOT ask for an install, an account or a contact before a message
  is sent.
- R7: The system SHALL record where every new circle came from (sender link of a circle, front
  door, opened email, direct), without any personal data.
  - GIVEN a sender of Sam's circle who taps "Start your own circle" after sending
    WHEN they make a goal in the app
    THEN the new circle is recorded as started from Sam's circle's sender link.
- R8: The sender page SHALL recognise the circle's own athlete and offer to open the app.

**messages**
- R-opened-note: The system SHALL, when a sender left an email for a message, send one note
  when the athlete first opens it, and none after that.
  - GIVEN Anna left an email with her message for Sam's long run
    WHEN Sam opens it for the first time
    THEN Anna gets one email saying Sam opened it, with Sam's reply if there is one by then
    AND opening it again sends nothing.
- R-contact-deletion: A sender's email SHALL be deleted with the message, the goal, or when
  they tap "stop these".
- R-reply: The athlete SHALL be able to thank or reply to an opened message; only that
  message's sender SHALL see the reply.
  - GIVEN Sam replied to Anna's message
    WHEN Ben, another sender, opens the share link
    THEN Ben sees nothing of the reply.

**feedback** (new capability)
- R1: Anyone SHALL be able to leave feedback and mark roadmap items without an account.
- R2: Nobody SHALL be able to read feedback or votes through the public API.

`product.md`: settled decision 5 changes from "afterwards they can optionally leave a number or
email" to "an email, to hear when the athlete opened it". A new section "Where things happen"
holds the table in 1.

## Decisions for Eric

1. **Email for "they opened it"** (recommended), or only the return visit to the link for now.
   Email is the stronger pull, but it needs a domain to send from and a provider (Resend has
   an EU region and a free tier of 3,000 emails a month). This is the first real reason to
   buy the domain, so the domain decision and this one go together.
2. **Voice replies** up to 20 seconds as well as written ones and the heart (recommended), or
   written and heart only for the beta.
3. **Roadmap list with "I'd use this"** next to the feedback box (recommended), or the feedback
   box alone.

Everything else above follows the direction agreed in the chat.

## Out of scope

- The App Store app (010, later).
- Moderation of messages and the marketing positioning (being discussed separately).
- The look of all three places: one identity (lavender L1) is being applied in its own thread.
- SMS or WhatsApp notes to senders.

## Personal data

New: a sender's email (optional, one purpose, deleted with the message), athlete replies
(written or voice, deleted with the message), feedback text and an optional email. Referral
records hold no personal data. All in the EU database. To be added to the Notion decisions log
when Eric agrees.
