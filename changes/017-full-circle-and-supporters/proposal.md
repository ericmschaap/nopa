# 017 — The full circle, and giving supporters a reason to come back

Status: **proposal for Eric** (7 Dec 2026). Nothing here is built. It changes product
behaviour, so it waits for Eric's answers to the five decisions at the end.

Builds on 013 (live): the sender sees "Sam opened it" on the link and, once Nopa has a sending
address, in one email; the athlete can send a heart or a reply (written, or 20 s of voice); a
quiet "start your own circle" follows. Touches 016 (screening at scale, two lanes) and 014
(hide, remove a sender, limits, screening rules).

Eric's notes (7 Dec 2026):

1. We need a full circle moment: sent, then received and read, then a confirmation to the
   sender that the message did its job and gave the support that was needed.
3. What if the circle is the hard side? What brings people back to write or record again? A
   meeting place instead of individual links? One person in several circles? Privacy and the
   athlete's control matter. Two links for every athlete, even amateurs? Rank top circle
   members?

(Note 2, the calendar layout, is handled in its own thread.)

## Why

Today a sender's story ends in the middle. They send, maybe they see "opened", maybe a heart.
They never learn the thing they actually care about: **did Sam get through the long run, and
was my message part of it?** That is the moment that makes someone want to do it again.

And Eric is right that supporters are a hard side too, just in a different way:

| | Athletes | Supporters |
| --- | --- | --- |
| Hard to... | **win**: they must have a goal and set it up | **keep**: nothing of theirs is at stake |
| Why they come back | their own goal, the morning nudge | today, only the streak line and the "opened" email |
| Risk | never start | send once, in week one, and drift off |

A circle of ten people where two still send by week six is a quiet circle, and an athlete in a
quiet circle stops opening the app. So supporter return is athlete retention.

Today a supporter has **one reason** to come back (the streak sentence on the link) and **no
cue** telling them when they are needed. This change adds the closing moment (part A), a cue
and a home for supporters (part B), the circle as a place rather than a link (part C), a wider
second link (part D), and recognition instead of a ranking (part E).

## A. The full circle: sent, opened, done together

Three steps, each visible to the sender on their link (and in the email if they left one):

1. **Sent.** "Your message is waiting for Saturday's long one."
2. **Opened.** "Sam opened it, Saturday at 7:40." (built in 013)
3. **Done, with you.** "Sam did the long one. Your message went with them." Plus, if Sam
   chose it, "**It carried me**" and any heart or reply.

How step 3 happens, keeping the athlete's side to one tap:

- On a training day that had messages, the app asks once, from the evening onwards (or next
  time the app is opened): **"Done?"** with two answers, *Done* and *Not today*. One tap. Never
  asked twice for the same day, never asked on a day without messages, and the morning nudge
  doesn't nag about it. Later, when Nopa knows from a watch that the run happened (Garmin, see
  015), this tap goes away.
- After *Done*, the opened messages of that day are shown as a small row of first names with
  one optional extra tap: **"Which one carried you?"** The athlete can pick one or more, or
  skip. This is the strongest form of "it helped" and it comes from the athlete, not a metric.
- *Not today* tells senders nothing negative. Their messages simply stay at "opened". We never
  show "Sam didn't train".
- For the **whole circle**, the circle page (part C) shows the day as done: "Saturday's long
  one is done. 4 of you were there." That turns one sender's moment into the circle's moment,
  and it feeds the weeks-side-by-side feeling without changing how the streak is counted.

**One email, not three.** 013 sends one email per message, 20 minutes after it is opened. With
a third step that would mean either a second email or an early one that misses the best part.
Proposed: **one email per message, sent when the day is marked done or the next morning,
whichever comes first**, holding everything there is: opened, done, "it carried me", heart,
reply. Still one note per message, still one-tap "stop these". (Decision 1.)

What this asks of the athlete: one tap on training days with messages, and an optional second.
What it gives senders: an ending.

## B. A home for supporters, without an account

The project rule stays: **nobody needs an account to send.** Open the link, write, send.

What's missing is a way to be *recognised* when you come back, and a way to be *told when you
are needed*. The lightest way to get both, in order of weight:

1. **The browser remembers you (no input at all).** The sender page already keeps a private key
   per browser (014 uses it for limits and "remove sender"). We let it also remember every
   circle you've sent to. Opening Nopa in that browser shows **"Your circles"**: Sam (long run
   Saturday, nobody there yet), Anna (rest day), each with where your last message got to (sent,
   opened, done), and a small strip of that circle's trail with your own stones lit (see C,
   "Your steps on the trail"). Free, private, nothing stored on our side beyond what's there
   today.
2. **An email to keep it (optional, after sending).** The address you can already leave for
   "tell me when Sam opens it" (013) can also be used, if you tick a second box, for:
   - a sign-in link, so "Your circles" follows you to another phone or laptop (magic link, no
     password: technically a Supabase anonymous user that gets an email attached, the same way
     athlete accounts are planned);
   - **one short note a week** with who needs you: "Sam has a long run on Saturday and nobody's
     there yet. Anna's 10K is in 12 days." Sent only for circles that have a gap. That is the
     cue that's missing today.
   Each use is a separate tick, each has a one-tap stop, and the address is deleted when you
   leave all your circles.
3. **No passwords, no profiles, no app install**, ever, for supporters in a circle.

Web push for supporters was considered and left out: on an iPhone it needs the site added to
the home screen, which is an install in all but name. Email works everywhere and needs the
domain that 013 already waits on.

One person in several circles then falls out naturally: the same browser (or email) sees all
of them. An athlete who is also a supporter sees their own goal and the circles they support
side by side in the app.

## C. The circle as a meeting place, not just a link

A clarification first: today there is already **one link per circle**, not one per person. It
is dropped into the WhatsApp group. What's missing is not a shared link but a sense of *who
else is here*: senders see how many messages each day has, never from whom.

Proposed: the share link opens a **circle page** that shows the circle as a group:

- **Who's in**: first names of people who have sent, shown only if they agreed when sending
  ("Show my name in Sam's circle", on by default, can be switched off at any time).
- **This week**: the training days, which are covered and which are still open ("Saturday:
  nobody yet"), and days marked done ("Thursday: done, 3 of you were there").
- **The streak** as now, and on finish day a recap for everyone.

### Your steps on the trail (Eric's idea, 7 Dec 2026)

Change 018 replaces the calendar with a trail: training days are stones on a path up to the
goal, a filled stone shows the face of whoever left a message, a dashed stone means "no one
yet". Eric's idea: show each supporter **where they shared the journey, where they didn't, and
where others did**. That is the clearest "you are part of this" picture Nopa can give, and it
replaces the "This week" list above.

On the friend's page (and as a strip in "Your circles"), the trail gets a short **way so far**
below today, so the path runs from where the goal started, through today, up to the goal:

| Stone | Way so far (behind today) | Ahead |
| --- | --- | --- |
| **Yours** | your face, with a lime ring; a small tick if the day was marked done (A); a small heart if Sam said "it carried me" | your face, with a lime ring: "you're there for Wednesday" |
| **Someone else's** | their face, if they chose to show their name; otherwise a plain filled stone | the same, as in 018 |
| **Nobody's** | a plain, quiet stone, not dashed and never red or "missed" | dashed: "no one yet", tap to be there |

So the picture says, without a number: "you were there on these days, others were there on
those, and here's the next open one". Three rules keep it soft:

- **No comparison.** Each person's own stones are lit for them only. Nobody sees a count per
  person or a "you vs Anna" view. Faces on stones let a careful reader count, which is why the
  athlete's "names off" switch also turns faces off: then everyone else's stones are plain.
- **No blame for quiet stretches.** Past days with no message look calm, not empty or broken.
  The page never says "you missed 4 days". If there's a sentence, it looks forward: "Next open
  stone: Wednesday."
- **What a stone reveals.** A past stone shows who was there, never what they said, and never
  whether Sam trained unless Sam tapped Done. A rest day or a removed session is simply not a
  stone.

The athlete sees the same way-so-far on their own trail, with all faces (whoever sent to them,
regardless of the names switch, since they see the messages anyway). That is the "look back at
the way you came" view that 018 left for later; it is drawn here so both pages share it.

What stays private:

- **Messages stay one-to-one.** Nobody in the circle reads or hears anyone else's message, and
  replies stay between the athlete and that sender (as in 013). A shared wall was considered and
  left out: voice notes are personal data, people say different things when others are
  listening, and the group chat already exists. Nopa sits alongside WhatsApp, not in its place.
- No contact details, no surnames, no counts per person (see E).

The athlete's control:

- Turn "who's in" off for the whole circle: no names and no faces on anyone else's stones
  (then the page looks like today, plus each supporter's own stones).
- Remove anyone (built in 014, "remove sender"); they disappear from the list and their
  messages go.
- Make a new link (built in 012); the old one stops.
- See exactly what senders see ("view as a friend").

## D. Two links, for amateurs too

016 proposed two lanes for pros: the circle (private link) and fans (public page, accounts,
strict screening). Eric asks whether every athlete should get two links now. The amateur
version is lighter and useful: a marathoner might want their running club or colleagues to
cheer too, but not to send voice notes at 6 am alongside their mum.

| | **Close link** (today's link) | **Wider link** (new, off until the athlete turns it on) |
| --- | --- | --- |
| For | family, close friends | club, colleagues, the wider WhatsApp or Instagram |
| Messages | text or voice, any day | **text only**, 280 characters, one a day per person |
| Checked | rules from 014 | rules from 014, and **the first message from each new person waits for the athlete's OK** |
| Shown to the athlete | as today | in a separate, smaller "from further out" group |
| Sees on the circle page | names, week, streak | goal, week, streak; no names of the close circle |
| Account | none | none (the per-browser key and limits from 014 do the work) |

The athlete can switch the wider link off or renew it at any time. Moving someone from wider to
close is one tap ("bring Anna closer").

Why "first message waits for an OK" rather than full screening: it needs nothing beyond what
014 built, costs nothing to run, and gives the athlete control without a queue to clear. When
016 stage 2 (the classifier) meets its targets, it replaces the manual OK for people the model
is sure about. Fan accounts stay a stage-3 question (016, decision 3).

Honest cost: a wider link can bring messages the athlete didn't want, and every held message is
a small job for the hard side. That is why it's off by default and text-only. (Decision 4.)

## E. Ranking top members: recognition instead

Eric asks about ranking the top circle members. Honest assessment: in an amateur circle a
ranking works against what makes Nopa work.

- The circle is eight to fifteen people who know each other. A public ranking makes someone
  last, and that someone is usually the busy parent or the grandmother who sends one voice
  note a month and means it most.
- It changes the question from "is Sam OK this week?" to "am I ahead?". The shared streak was
  chosen precisely because it can't be won by one person.
- `product.md` says "no leaderboards, no individual sender streaks, no competition". This would
  reverse that.

What a ranking is trying to give, people feeling seen for showing up, can be given gently:

1. **"It carried me"** (part A): recognition from the athlete, seen only by that sender.
2. **Finish-day thank-you**: on the finish day the athlete gets a one-screen recap ("14 people,
   61 messages, 19 weeks side by side") and can send one thank-you to everyone, and pick a few
   people for a personal one. The athlete chooses, not a counter.
3. **Your own milestones, private**: "You've been there for Sam on 10 training days." Seen
   only by you on "Your circles". Everyone can reach them; nobody is compared.
4. **Circle totals, never per person**, on the circle page.

For pro athletes with fans (016 stage 3) a "top supporters" list may suit that world, where
fans want to be seen by their athlete. Park it there. (Decision 5.)

## Decisions for Eric

1. **The full circle**: a one-tap "Done?" on training days that had messages, an optional "which
   one carried you?", and senders told "Sam did it, your message went with them", all in **one
   email per message sent when the day is done** (replacing 013's 20-minute email).
   *Recommended.* Alternative: keep 013's email and show "done" only on the link.
2. **Supporters' home**: "Your circles" remembered by the browser, plus an **optional email**
   that adds a sign-in link and one weekly "who needs you" note. Still no account to send.
   *Recommended.* Alternatives: browser only for now; or a real supporter account (not
   recommended: breaks "senders need no account").
3. **Circle page and your steps on the trail** (Eric's idea): show who's in (first names,
   each person's choice) and, on the trail from 018, a short way so far where each supporter
   sees their own stones lit, others' stones with faces (if shown), and the next open stone.
   No counts per person, no "missed" days; messages stay one-to-one; the athlete can turn names
   and faces off. *Recommended.*
   Alternative: a shared wall where everyone hears every message (not recommended).
4. **Two links now**: a wider, text-only link that the athlete turns on, with the first
   message from each new person waiting for their OK. *Recommended, after A to C*, as it
   needs the circle page. Alternative: keep one link until 016 stage 2.
5. **No ranking of members**; recognition through "it carried me", the finish-day thank-you
   and private milestones instead. *Recommended.* Alternative: a top-three list visible to the
   athlete only.

## Spec deltas

Merged into `specs/` when built. Numbers continue each spec's list.

**messages**
- R7 — Done together: on a training day that had at least one opened message, the app SHALL
  ask the athlete once "Done?" (Done / Not today) and SHALL NOT ask again for that day.
  - GIVEN Sam opened Anna's and Ben's messages on Saturday
    WHEN Sam opens the app on Saturday evening and taps Done
    THEN Saturday is marked done, and Anna's and Ben's links show "Sam did the long one".
  - GIVEN Sam taps Not today
    WHEN Anna opens her link
    THEN she sees "opened" and nothing about the session.
- R8 — It carried me: after Done, the athlete MAY mark one or more of that day's messages as
  "it carried me"; only each marked message's sender SHALL see it.
- R6 (changed) — The "opened" email SHALL be sent once per message, when its day is marked done
  or at 09:00 the next morning in the athlete's time zone, whichever is first, with everything
  known by then.

**share-links**
- R10 — Circle page: the link SHALL show the first names of senders who agreed to be shown,
  unless the athlete turned names off. It SHALL NOT show any message, reply or per-person count
  to anyone but its sender.
  - GIVEN Anna sent with "show my name" on and Ben with it off
    WHEN Carla opens the link
    THEN she sees Anna in the circle, not Ben.
- R12 — Your steps on the trail: the friend's page SHALL show the trail (018) with the way so
  far, marking the viewer's own stones, other people's stones (with a face only if that person
  is shown and names are on) and stones nobody was there for, without any count per person or
  any "missed" wording.
  - GIVEN Carla sent for last Tuesday and next Wednesday, Anna (shown) for last Thursday, and
    nobody for last Saturday
    WHEN Carla opens the link
    THEN Tuesday and Wednesday carry her face with a ring, Thursday carries Anna's face,
    Saturday is a quiet plain stone, and the next dashed stone is offered.
  - GIVEN Sam turned names off
    WHEN Carla opens the link
    THEN only her own stones show a face; every other covered stone is plain.
- R11 — Wider link: the athlete MAY turn on a second link that accepts written messages only
  (up to 280 characters, one per person per day). The first message from each new browser SHALL
  wait for the athlete's OK.
  - GIVEN Sam's wider link is on and Dirk, new, sends "Go well Saturday"
    WHEN Sam opens the app
    THEN Dirk's message is under "from further out, waiting for your OK", not under Today.
- R4 (changed) — The close link reveals first names only as in R10.

**supporters** (new capability)
- R1 — Your circles: the sender page SHALL list, in the same browser, every circle the
  browser has sent to, with the state of the last message (sent, opened, done).
- R2 — Optional email: a sender MAY attach an email, with separate consent for (a) a sign-in
  link that carries "Your circles" to another device and (b) one weekly note about open days
  in their circles. Each SHALL have a one-tap stop. No password, no profile.
- R3 — Leave: a sender SHALL be able to leave a circle (their messages and name go) and leave
  all (the email goes too).
- R4 — Private milestones: a sender MAY see their own count of days they were there; nobody
  else SHALL see it.

**streak**: unchanged. R3 (no individual streaks) also covers rankings: no per-person
leaderboard is shown to anyone.

**product.md**: decision 4 becomes "Athletes are the hard side to win; supporters are the hard
side to keep." Add a line under "Together": "A training day can be marked done; the people
whose messages were opened that day hear it."

## Personal data

New: the athlete's "done" per training day and "it carried me" marks (deleted with the goal);
each sender's choice to show their first name; a list of circles per browser (on the device
only); an optional sender email with up to three separate consents (opened note, sign-in,
weekly note), deleted when they leave all circles or tap stop. Nothing about whether an
athlete trained is ever shown to anyone except as "done", and only if the athlete tapped it. To
be added to the Notion decisions log when Eric agrees.

## Out of scope

- The trail itself (018, PR #38). 017 only adds the way so far and the per-supporter marks on
  top of it.
- Fan accounts and the paid fan tier (016 stage 3).
- Knowing automatically that a session happened (Garmin, 015 later).
- Web push or SMS for supporters.
- Any change to how the streak is counted.

## Rough size

A (done + carried + email timing): about one sprint. B (your circles, browser only): half a
sprint; email sign-in and the weekly note need the domain. C (circle page and your steps on
the trail, once 018 is built): about one sprint, with Figma first. D (wider link): one sprint. E: comes almost free with A and B. Eric's time:
about 30 minutes to answer the decisions, then a short review per PR.
