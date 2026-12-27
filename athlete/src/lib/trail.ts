// The trail (#43): one step per session from the first to the finish, lit once the athlete
// has said how it went. Replaces the calendar and the streak. Nothing here ever counts down
// what was missed: "sessions together" only goes up.
import type { PlanSession } from './plan.ts';

export type StepState = 'done' | 'today' | 'past' | 'ahead';
export type Step = { session: PlanSession; state: StepState };

export function trailSteps(sessions: PlanSession[], today: string): Step[] {
  return [...sessions]
    .sort((a, b) => a.day.localeCompare(b.day))
    .map((session) => ({
      session,
      state: session.done_at ? 'done' : session.day === today ? 'today' : session.day < today ? 'past' : 'ahead',
    }));
}

/** "23 sessions together": every session done so far. */
export function togetherLine(done: number): string {
  if (done === 0) return 'Your first session together is the next one.';
  return done === 1 ? 'One session together' : `${done} sessions together`;
}

/** The first half counts the steps walked; the second half the steps left. */
export function trailLine(steps: Step[]): string {
  const total = steps.length;
  if (total === 0) return 'No sessions on the trail yet.';
  const walked = steps.filter((s) => s.state === 'done' || s.state === 'past').length;   // today is still to walk
  if (walked === 0) return total === 1 ? '1 step on the trail' : `${total} steps on the trail`;
  if (walked * 2 < total) return walked === 1 ? '1 step walked' : `${walked} steps walked`;
  const left = total - walked;
  if (left === 0) return 'The whole trail walked';
  return left === 1 ? '1 step to go' : `${left} steps to go`;
}

/** How far along the trail is, 0 to 1: steps walked, whether or not the athlete said how they went. */
export function trailShare(steps: Step[]): number {
  if (steps.length === 0) return 0;
  return steps.filter((s) => s.state === 'done' || s.state === 'past').length / steps.length;
}
