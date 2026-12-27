# Capability: How did it go? (change 019, #42)

After a session the athlete answers the day's messages: a photo, a line, or both. The post
names who backed the session. "Not today" is one tap and tells no one. The word "Done" is not
used anywhere.

Status: built in #42. Server: `posts`, the private `photos` bucket, `post_session`,
`my_session_backers`, `not_today`, `remove_post`, `photos_to_purge` / `photos_purged` in
`supabase/migrations/20261209000500_how_did_it_go.sql`; `korda-cron` removes queued photos.
App: `athlete/src/ui/HowDidItGo.tsx`, `athlete/src/lib/post.ts`, `athlete/src/lib/photo.ts`.
Verified by `post.test.ts`, `e2e/db.test.mjs` (how did it go) and `e2e/athlete-circles.spec.mjs`.

Until the circle page arrives (Sprint 4, #48) only the athlete sees posts. Comments under a
post, and the push to backers when a post goes up, come with it.

## Requirements

### R1 — A photo and a line, or either one
The system SHALL let the athlete post once per session, with a photo, a line of at most 280
characters, or both. A post with neither SHALL be refused. A line alone SHALL be enough (the
gym, the pool).

- GIVEN a training day
  WHEN the athlete taps "How did it go?", adds a line and no photo, and posts
  THEN the post is kept and the session's step on the trail lights up.

### R2 — Photos stay small and private
The system SHALL shrink a photo in the phone to at most 1280 pixels on the long side and save
it as a new JPEG, which leaves location and other camera data behind. Photos SHALL be kept in
a private bucket, in the circle's own folder, at most 1 MB, JPEG or WebP, and shown only
through links that stop working after an hour. Only the athlete who owns the circle SHALL be
able to upload or read them.

### R3 — Who backed it
The post SHALL name the people whose messages were for that session, or were given out on that
day, each once, in the order they first wrote ("Anna and Ben were with Sam today"). Hidden and
held messages SHALL not count. Nothing SHALL name who was not there.

### R4 — Not today
"Not today" SHALL be one tap, ask no reason and tell no one. Posting later SHALL clear it, and
a session that has a post cannot be marked "not today". It is offered on Today only.

### R5 — Late posts and taking a post down
The athlete SHALL be able to post for a past session from its step on the trail, and to take a
post down. Taking it down SHALL darken the step again and remove the photo from storage.
Deleting the circle SHALL remove every photo in it. Photos uploaded but never posted SHALL be
removed after a day.
