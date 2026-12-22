# missed-sessions-guidance.md

> **Operating principle:** A missed session is moved, not lost and not punished. Keep the plan's order, never train the same muscles two days running, never stack two sessions in one day, and let anything that doesn't fit carry to Monday, where the user picks: finish last week, or start the next one.

This file is the single source of truth for what Coast does when a workout is **missed**, **done on a different day**, or when a plan is **started mid-week**. It describes the app's actual behaviour. Each rule is marked as either backed by research (see the references file) or as **Coast's own rule**, a design choice with no study behind it.

---

## 0. Definitions (system-aligned)

- **Program week** — Week N of the current block, as written in the plan. A program week can run past the calendar week it started in.
- **Calendar week** — Monday to Sunday. The week row on Home always shows one calendar week.
- **Open session** — A session of the current program week that is not done, not skipped and not in progress.
- **Carried over** — The program week began in an earlier calendar week (at least one of its sessions was finished before this Monday) and still has open sessions.
- **Same muscles** — Two sessions hit the same muscles when they share a primary muscle with **3 or more primary sets on both days** (sets as trained that week; each exercise counts its primary muscles once). Small muscle rows the builder spreads over most days never count: Side Delts, Rear Delts, Core, Obliques, Forearms, Calves, Neck, Shins. So Upper → Lower is fine; Push → Upper is not when both carry 3+ chest sets.
- **Usual days** — The weekdays the user's plan normally trains on.

---

## 1. MISSED SESSIONS AT THE WEEK'S END — Finish or Start

When a new calendar week begins and the program week is **carried over**, Home shows a card: **"N workouts left in week X"** with two choices.

| Choice | What happens |
|---|---|
| **Finish last week** | The leftovers come first, one per training day from today, in plan order (placed by the §3 rules). Once they are done, the row holds that week (no "move on?" prompt) until the next Monday, when week X+1 starts. |
| **Start week X+1** | The leftovers are marked skipped and week X+1 starts now. A skipped session stays doable from its week's preview sheet, and doing it never moves the plan back. |

### Which choice is recommended

**Half or more of the week left open → Finish. Less than half → Start.** A week with nothing left has no card.

| Sessions in the week | Recommend Start | Recommend Finish |
|---|---|---|
| 2 | — | 1–2 left |
| 3 | 1 left | 2–3 left |
| 4 | 1 left | 2–4 left |
| 5 | 1–2 left | 3–5 left |

- **This threshold is Coast's rule, not a research finding.** No study compares "finish the old week" against "skip ahead" at any cut-off. The reasoning: missing most of a week means most of that week's training stimulus never happened, so repeating it costs little; missing one session of four means the week was mostly done, so moving on loses little.
- **Why either choice is safe:** a gap of a week or two does not meaningfully cost muscle or strength, and training picks back up quickly after short breaks of up to about 3 weeks. Nothing about the choice is urgent.

### Never one-shot

- The card pops up **once per calendar week**. Closing it decides nothing.
- The This week header keeps **"N left from week X · Start week X+1 ›"**, which reopens the card.
- The intro week (§2) is never carried over.

---

## 2. MID-WEEK STARTS — the intro week

A plan built partway through a week gets an **intro week**, with no question asked.

| Built on | Result |
|---|---|
| On or before the week's first plan day (Monday, or Tuesday for a plan that starts on Tuesday) | No intro. Week 1 is this week. |
| Later in the week, with plan days still ahead | Intro week: only the sessions whose usual day is today or later, each on its normal day. Week 1 starts the next Monday. |
| Saturday or Sunday with no plan day left | No intro. Week 1 is this week's row; its sessions sit on past days and are never marked missed. |

- An intro session is the plan's **week 1 day as written** (so a lifter on a ramp-in trains at the ramp's first level).
- It is recorded as **week 0**. Week 1 is untouched: block position, the plan grid, the ramp weeks and the missed-week card all behave as if the intro never happened.
- Intro sessions still feed **suggested weights**, because progression reads history by exercise and date.
- Plans saved before this feature carry no start date and behave exactly as before.
- **The intro week is Coast's rule.** It rests on the same reasoning as §1: a few extra sessions at week 1's lightest level cost nothing, and starting week 1 clean on a Monday keeps the block's structure intact.

---

## 3. THE WEEK REARRANGES AFTER A MISS

When a planned day passes and its session isn't done, or a session is done on another day (late or early), the rest of the week is re-placed from today automatically. The same placement puts a carried-over week's leftovers on the row (§1).

### Rules, in order

1. **Plan order is kept.** One session per day, from today (today included while nothing has been trained today). *Coast's rule.*
2. **Never the day after a session with the same muscles** (about 48 hours between them). *Research-backed:* recovery of neuromuscular performance after hard sets takes up to 24–48 hours.
3. **Back-to-back days are fine when the muscles differ.** *Research-backed:* at equal weekly volume, training frequency makes no meaningful difference to muscle or strength gains, and training 6 days a week did as well as 3 at matched volume.
4. **Never two sessions on one day.** *Partly research-backed:* returns per session flatten as sets pile up (around 11 fractional sets for hypertrophy), so doubling a day's volume buys less per set. No study tests "two sessions in one day" as a make-up strategy; the hard rule is Coast's.
5. **Fewer days than sessions:** keep the most sessions placed, then the set covering the most muscles, then the earlier ones in plan order. The rest stay open and **carry over to Monday's Finish / Start card** (§1). They are still drawn on the row, faded, on a past day. *Coast's rule.*
6. **Done, skipped and in-progress sessions and past days never move.** A done session sits on the day it was done.
7. **Among valid placements, prefer:** *(all Coast's rules)*
   1. the shortest longest run of training days in a row, floored at the longest run in the user's usual week (a spare day becomes a rest day where it breaks a run: Tue Wed Thu · Fri off · Sat Sun, not Tue–Sat in a row);
   2. the most days between two same-muscle sessions (counting stops at 3 days);
   3. the most sessions on usual days, then the fewest days moved, then the earliest.
8. **Nothing moves while the plain schedule still holds.** An on-track week is drawn exactly as planned.

The placement is a full search (at most 7 days and 6 sessions), so the result is always the best one under these rules. When the rearrange creates 3 or more training days in a row that the usual week doesn't have, the row shows **"N in a row · Why?"**. It only appears when the run can't be shorter.

### Worked examples — 4-day Upper / Lower (Mon Upper A, Tue Lower A, Thu Upper B, Fri Lower B)

These are the app's real outputs for this plan.

| Situation | Upper A | Lower A | Upper B | Lower B |
|---|---|---|---|---|
| On track | Mon | Tue | Thu | Fri |
| Missed Monday, today Tuesday | Tue | Thu | Fri | Sun |
| Missed Mon and Tue, today Wednesday | Wed | Thu | Sat | Sun |
| Did Monday, missed Tuesday, today Wednesday | Mon (done) | Thu | Fri | Sun |
| Missed everything, today Friday | Fri | Sat | Sun | carried to Monday |

- Upper A and Upper B are never on consecutive days; nor are Lower A and Lower B.
- In the last row only three days remain, so Lower B carries to Monday's card, and the week shows "3 in a row".

---

## 4. COMMON MISTAKES (what Coast deliberately avoids)

- **Doubling up** — cramming a missed session into the same day as the next one. Per-session returns flatten; fatigue doesn't.
- **Same muscles two days running** — e.g. sliding a missed Upper A onto the day before Upper B. Recovery after hard sets runs 24–48 hours.
- **Silently dropping the missed session** — the user loses that week's work for that muscle with no say. Coast moves it, or carries it to Monday's choice.
- **Restarting the block after a short break** — a week or two off does not undo the training already done; picking up where you left off is enough.
- **Forcing a decision** — the Finish / Start card can be closed and reopened all week.
- **Reshuffling an on-track week** — moving sessions when nothing was missed just breaks the user's routine.

---

## Operating Principles

- **Missed sessions move, in plan order, one per day, from today.**
- **Same muscles never on consecutive days** (~48 h, research-backed); **different muscles on back-to-back days are fine** (frequency doesn't matter at equal weekly volume).
- **Never two sessions in one day.**
- **Rest days are spread to keep runs of training days short** (Coast's rule), never shorter than the user's own usual week requires.
- **What doesn't fit carries to Monday**, where the user picks Finish last week or Start week N+1. **Half or more left → Finish is recommended** (Coast's rule).
- **Short breaks are safe:** up to ~3 weeks without training costs little muscle or strength, and it comes back quickly.
- **Mid-week starts get an intro week** of that week's remaining sessions; week 1 starts clean on Monday.
- **An on-track week never moves.**

For full citations see https://getcoast.fit/missed-sessions-references.md
