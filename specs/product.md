# Nopa — product

This is the current, agreed behaviour of the product. Capability specs in this folder hold the
detail; change proposals in `/changes` say how it moves. Product decisions listed here are
settled: reopen them only with Eric.

## What Nopa is

Nopa (from the Luxembourgish word for neighbour) lets the people who care about an athlete
share the whole journey towards a goal, not just the finish line. Friends and family record
short voice notes; the athlete hears them spread through their hard training sessions.

It is for anyone working towards an athletic goal: a first 10K, a marathon, a mountain, a long
ride. Not only "proper" endurance athletes. No training jargon, no coach features.

## Words

| Say | Never say |
| --- | --- |
| **circle**: the athlete plus the people supporting them towards one goal | corner, support group, team |
| **sender**: someone in the circle who records a message (called *supporter* in parts of the code) | fan, follower |
| **message** (in copy) / **note** (in code) | |
| **goal**, **be there for Sam**, **share the journey** | grit, pain, crush it, beast mode |

Tone: soft, about sharing the journey and showing up together. No leaderboards, no individual
sender streaks, no competition.

## Settled product decisions

1. **One circle per goal**, with a finish date (a race, a milestone, any day that matters).
2. **Voice first, text welcome** (changed in 012). Messages are opened directly in the athlete
   app. There is no email bundle for the athlete to open. Senders write by default; recording
   is one tap away and as prominent as writing on a phone.
3. **Phase 1: on request** (changed in 012, 30 Nov 2026). The athlete opens the day's
   messages when they like, the morning of a training day or just before setting off, and gets
   a morning nudge. **Phase 2: spread through the session**, never all at the start, once the
   native app proves locked-phone playback.
4. **Athletes are the hard side.** Every athlete flow is as low-friction as possible: no login
   screen, no reading, tap Start and put the phone away.
5. **Senders need no account.** They open a share link in a phone or laptop browser, write or
   record, done. Afterwards they can optionally leave an email to hear when the athlete opened
   it (changed in 013; offered only once Nopa has a sending address). Never an install.
6. **A shared circle streak** keeps people coming back: everyone in the circle keeps it alive
   together, shown as weeks side by side.
7. **Sits alongside WhatsApp.** The share link is made to be dropped into an existing group
   chat. Nopa does not replace the chat.

## Where things happen (013)

| Place | Who | Its job |
| --- | --- | --- |
| **Website** (front door, `feedback/`) | Anyone curious | Say what Nopa is, start a circle, collect feedback and "I'd use this" |
| **Sender page** (the share link) | Friends and family | Write or record, send; come back to see it opened, the heart and the reply |
| **App** (phase 1: the web app on the home screen) | Athletes | Goal, link, morning nudge, open messages, thank and reply, streak |

The pull from sender to athlete is quiet and never stands before sending: "Start your own
circle" after sending, "Got a goal of your own?" once their message is opened (on the link and
in the email), and the athlete's thank-you or reply. Every new circle records which moment
brought it (`share-links` R7).

## How it works today (v1 behaviour)

**Athlete.** Opens the app (no sign-up), gives a first name, a goal and its finish date. Says
which days they usually train and whether each is an easy one, a hard one or a long one; that
fills a calendar up to the goal. Or, if their plan already lives in Garmin, TrainingPeaks,
Runna or their own calendar, pastes its calendar link (or picks an `.ics` file) and the
training days come in with one tap, each quietly guessed as easy, hard or long. Sends the circle's link to their people. On the morning of a
training day a notification says how many messages are waiting; under "Today" each is a card:
tap to read, tap to play. They can hide or remove any message, remove a sender from the circle, make a new link, keep a private "own
link" to open the goal elsewhere, and delete the goal.

**Sender.** Opens the link in any browser. Sees the athlete's first name, the goal, the shared
streak and the calendar, with a dot under each training day per message waiting and a hollow
dot where nobody is yet. Picks a day to be there for, or "any time", writes a few words or
records up to 60 seconds, adds a first name, sends. Later, on the same link, sees whether it
was opened and can remove it. No contact is asked for.

**Together.** The streak counts the weeks in a row in which the athlete opened at least one
message from the circle. Weeks run Monday to Sunday.

## Capabilities

| Capability | Spec |
| --- | --- |
| circles | [`circles/spec.md`](circles/spec.md) |
| share-links | [`share-links/spec.md`](share-links/spec.md) |
| recording | [`recording/spec.md`](recording/spec.md) |
| plan | [`plan/spec.md`](plan/spec.md) |
| session-playback | [`session-playback/spec.md`](session-playback/spec.md) |
| heard-tracking | [`heard-tracking/spec.md`](heard-tracking/spec.md) |
| streak | [`streak/spec.md`](streak/spec.md) |
| messages (phase 1) | [`messages/spec.md`](messages/spec.md) |
| message-safety | [`message-safety/spec.md`](message-safety/spec.md) |
| feedback | [`feedback/spec.md`](feedback/spec.md) |

## Agreed details

- Share link: `<sender page URL>/?c=<share_token>`. The token is random and is all a sender needs.
- A voice message is at most 60 seconds, stored as mono WAV so every phone plays it without
  server transcoding. A written one is at most 1,000 characters.
- A message not opened on its day stays under Today until it is.
- Senders see how many messages each day has, never from whom.
- Look (picked 27 Dec 2026, #51; replaces L1): flat fields of sun yellow and cobalt, Anton and
  Inter, and a whole place per sport (track, pool, loaded bar, mountain, road) with one small
  figure and the people who are there. Tokens in `design/tokens.mjs`, places in
  `design/scenes.mjs`.
- The app has four places per goal: Today (one line, one button), Trail, Circle, More. A new
  goal opens on Circle, with the link to send. Coming back to the app looks for new messages.
- The link shows one session at a time, the next one, with the others behind "another day".

## Personal data

Voice notes are personal data of real people and Eric is in the EU. Collect the minimum, keep
data in an EU region (Supabase Frankfurt), and make deletion possible: a sender can remove
their message, an athlete can delete a circle. Every new kind of personal data is recorded in
the Notion decisions log.

## Open product decisions (raised with Eric, not assumed)

- Client stack, decided by locked-phone playback: `changes/010-stack-decision`.
- Notifications to senders: email agreed in 013 (Resend, once a domain exists); SMS and
  WhatsApp not planned (#15).
- How a session starts in phase 2: athlete taps Start, or something smarter.

## Out of scope until v1 works

Training-calendar integration (Garmin, Polar, calendar import), smart timing from workout data,
a paid fan tier for pro athletes with moderation-by-construction, payments.
