# 015 — Bring in a training schedule (Garmin and others)

Status: **agreed with Eric on 1 Dec 2026 and built for the beta** (one-time import, kind guessed
quietly). GitHub issue: #29. Training-calendar integration was officially a later phase; Eric
brought the one-time import forward. Researched 1 Dec 2026.

## Why

Today an athlete fills their calendar by describing a usual week (easy, hard, long per weekday;
`specs/plan` R1) and then fixing single days (R2). That is quick, but it is a guess. Many
athletes already have a real plan somewhere else: Garmin Coach, a plan they scheduled in
Garmin Connect, TrainingPeaks from a coach, Runna, TrainerRoad, or simply their own Google or
Apple calendar. If Nopa could take that plan in, the days friends pick would be the days the
athlete actually trains, and the athlete would skip a setup step. Athletes are the hard side,
so every step saved counts.

## What we found

### Garmin has no way for another app to read your training calendar

| Route | What it gives | Can Nopa read the planned days? |
| --- | --- | --- |
| **Garmin Connect API, Personal key** (new, Oct 2026) | Free, instant, read-only: completed activities (JSON and FIT), health data | No. One person's own data only, and Garmin's terms forbid using it in an app that serves other people. |
| **Garmin Connect API, Starter tier** (new, Oct 2026) | Free, apply with a company name, website, privacy policy. Activity, Health, Training, Courses APIs; push only; about 1,000 users; sign-in screen may say "unverified" | No. The Training API only **sends** workouts to Garmin; it cannot read the calendar. The Activity API tells us about **finished** activities. |
| **Garmin Connect API, Enterprise** | As Starter plus backfill, unlimited users; $1,000 onboarding plus a per-user monthly fee (confidential) from April 2027 | No, same APIs. |
| **"Publish Calendar" in Garmin Connect web** (Calendar, share button, Publish) | An `.ics` link of planned workouts and events, 30 days ahead | In theory yes, but it is broken for many people: in a thread open since about April 2026, subscribers get some events or an empty file; Garmin staff have passed it to their internal team with no fix. Earlier outages (around 2019–2020) were fixed. |
| **Workout export as FIT** | One structured workout (steps, targets) | No. A workout file has no date; it is a recipe, not a calendar. |
| **Unofficial libraries** that log in as the user (e.g. `garminconnect` for Python) | Everything, including the calendar | Technically yes, but it means holding the athlete's Garmin password, breaks Garmin's terms, and stops working whenever Garmin changes its site. Rejected. |

Sources: [DC Rainmaker on the Oct 2026 program](https://www.dcrainmaker.com/2026/10/garmin-connect-api-revamps-connect-developer.html),
[Sahha on tiers and fees](https://sahha.ai/blog/garmin-connect-api-reopened-fees/),
[Apps for Strava on the Personal key](https://appsforstrava.com/blog/garmin-connect-developer-program-personal-api-key),
[Gainscape's research issue](https://github.com/sebastianpantin/gainscape/issues/221),
Garmin forum threads on the published calendar
([2026, partial or empty](https://forums.garmin.com/apps-software/mobile-apps-web/f/garmin-connect-web/434250/published-calendar-not-fully-syncing-with-google-calendar-outlook-macos-calendar/2024537),
[30-day window](https://forums.garmin.com/apps-software/mobile-apps-web/f/garmin-connect-web/320386/garmin-calendar-exports-empty-vcalendar-file),
[earlier outage and fix](https://forums.garmin.com/apps-software/mobile-apps-web/f/garmin-connect-web/242429/calendar-into-icloud/1160791)).
Garmin's own developer pages were not reachable from here; fees and limits come from these
write-ups and should be checked on Garmin's site before any application.

### Almost every other training app speaks one common format: iCalendar (`.ics`)

| App | Planned workouts as a calendar link? | Notes |
| --- | --- | --- |
| TrainingPeaks | Yes, `webcal://` link | Premium only; 14 days ahead; Settings › Account › Calendar ([help](https://help.trainingpeaks.com/hc/en-us/articles/204072184)) |
| Runna | Yes, iCal link, plus a direct Google Calendar connection | Profile › Connected Apps › Calendar; all-day unless a time is set ([help](https://support.runna.com/en/articles/8601606-syncing-runna-to-your-calendar-scheduling-your-workouts)) |
| TrainerRoad | Yes, iCal link | All-day unless a time is set ([help](https://support.trainerroad.com/hc/en-us/articles/360022469251-Calendar-Export)) |
| Garmin Connect | Yes in theory (Publish Calendar), unreliable now | 30 days ahead |
| Google, Apple, Outlook calendars | Yes: every one can give a secret `.ics` address or export a file | Covers anyone who keeps their plan in their own calendar |
| Strava | No | Strava has no planned workouts, only finished ones |
| Wahoo SYSTM | No | Users have asked since 2022 |

An `.ics` event carries a date (or date and time), a title ("Long run 18 km", "Threshold
intervals"), sometimes a duration and a description. That is all Nopa needs: which days, and
roughly whether each is easy, hard or long.

## What changes (proposed)

### Beta: "Bring in your plan" from a calendar link or file

1. On the plan screen, next to "usual week", a second way in: **Bring in your plan**. The
   athlete pastes a calendar link (`https://` or `webcal://`) or picks an `.ics` file. A short
   help list says where to find the link in Garmin, TrainingPeaks, Runna, TrainerRoad, Google
   and Apple Calendar.
2. **One tap.** Nopa reads the events up to the finish day and fills the calendar from today.
   There is no screen that goes through every day: the training *day* is what matters to the
   circle, and the kind is a quiet extra. Days already planned are replaced; messages on days
   that drop out become "any time" (same rule as R2). Afterwards one line says how many
   training days came in, and the athlete can change any single day as before.
3. **Guessing the kind, quietly** (`athlete/src/lib/planImport.ts`, with tests). The kind is
   needed because it is what everyone reads ("Sunday's long one" on the friend page, the
   morning nudge, the athlete's calendar), but the athlete never has to choose it:
   - *long* if the title says long / LSD / sortie longue / lange, or it lasts 90 minutes or more;
   - *hard* if the title says interval, tempo, threshold, VO2, hills, race, fartlek, repeats;
   - *easy* otherwise (recovery, base, Z2, or no hint). Rest days and events such as
     "Rest" or "Day off" are skipped. Length comes from the event duration, else from the
     kind's usual length. Two events on one day become one session (the longer one; Nopa
     has one session per day). A personal calendar with meetings and dinners keeps only the
     events that look like training.
4. **One-time import, not a live sync, for the beta.** The calendar is read once, when the
   athlete taps. A later re-import is one tap. This keeps it simple, needs no background job,
   and means Nopa never stores the link.
5. **Where the parsing happens.** A `.ics` file is read in the athlete's browser; nothing but
   the resulting days, kinds and minutes is saved, exactly as today. A link has to be fetched
   by Nopa because calendar hosts do not allow browsers to fetch them directly (CORS), so a
   small edge function (`plan-import`) fetches it, returns the events, and keeps nothing: no
   link, no titles, no log of the content.

### Later (after the beta, if athletes ask)

- **Nopa knows when a session happened (Eric, 1 Dec 2026: definitely, later).** Through
  Garmin's Activity API (and similar ones from Strava, Apple Health, Polar), Nopa learns that
  the athlete has just started or finished a session, so friends' messages can arrive right
  before, during or right after it, instead of on request. Details are in the Garmin bullet
  below; this belongs with phase 2 (in-session playback).

- **Live subscription:** store the link, refresh daily from the existing `nopa-cron`, move
  sessions when the coach moves them. Needs the link stored (it is a secret address, so it is
  personal data and must be deletable with the goal) and a rule for what happens to messages
  when a session moves (follow it to the new day).
- **Garmin Activity API (Starter tier, free):** not for planning, but to know that the athlete
  **did** train today. That could open messages "after your run", or count a session for the
  streak. Needs a Garmin application with a company name and privacy policy, a "Garmin"
  attribution label wherever the data shows, and handling of health data (heart rate is a
  special category under GDPR, so we would ask only for the activity date, type and duration).
  Free up to about 1,000 athletes; Enterprise fees from April 2027 beyond that.
- **Photo of a plan:** many beginners have a plan as a PDF or a printed table. Reading a photo
  with a model is possible but is a bigger step; out of scope here.

## Out of scope

- Any Garmin API application, OAuth sign-in, or storing Garmin data.
- Logging in to Garmin on the athlete's behalf (rejected above).
- Live calendar subscription (later).
- Writing back to the athlete's calendar (adding Nopa messages to Google Calendar) — a nice
  idea, separate change.

## Personal data

A one-time import saves nothing new: the same date, kind and minutes the usual week saves
today. The edge function sees the calendar link and its events for the length of one request
and keeps neither. A live subscription (later) would store the link; that goes in the
decisions log when it is built.

## Effort

Beta path: built in one go. Eric's part: merge, and try it with a calendar of his own. No new
cost: the edge function runs inside the free plan.

## Decisions (1 Dec 2026)

1. **Beta path:** build the one-time import now, one tap, kind guessed quietly. Agreed.
2. **Garmin check:** Eric has no Garmin, so it is tested with other calendars; Garmin users
   are covered whenever Garmin's Publish Calendar link works.
3. **Knowing when a session happened:** yes, later (see above).
