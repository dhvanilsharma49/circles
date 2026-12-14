# Circles: developer notes

For what the app does and how to use it, see the [main README](../README.md).

Friends see each other's **daily and weekly averages**: steps, active minutes, calories and sleep. Never heart rate or anything minute-by-minute. Works standalone or as a tab inside [Vitals](https://github.com/dhvanilsharma49/vitals).

The UI runs on **simulated data** with `?demo` (8 friends, 200 days), or **live** against its own Supabase project (sign-in, circles, invites, daily numbers).

## Screens
| Screen | What it does |
|---|---|
| **Board** | Day / Week / Month / All-time leaderboard. Chips switch between Overall, Steps, Active min, Calories, Sleep and Streak. "% of goal" ranks fairly across different goals; "Actual" ranks raw numbers. Podium, your standing and the gap to #1, highlights. |
| **Factors** | Top 3 in every factor at a glance, plus all-time records. Tap a card for the full board. |
| **Member** | One person: factor tiles with rank, and 14 daily-score bars against the circle average. |
| **Circle** | Invite link, members, and what *you* share (switches change the board immediately). |
| **Join** | Preview of the invite page a friend would see. |

## Scoring (`js/model.js`)
Each day, every shared factor is compared with that person's **own goal** (capped at 100%). Day score = their average. A day is a "hit" at 75%+. Streak = consecutive hit days up to the end of the period. Weekly/monthly/all-time = average over days that have data, so a missed sync never counts as zero.

## Run
```
python3 -m http.server 8788     # then open http://127.0.0.1:8788/
```
No build step. `tests/smoke.html` drives every screen and prints PASS/FAIL; `tests/phone.html?r=/board/week` shows a 393px phone view.

## Use inside Vitals
```js
import { mountCircles } from './circles/js/circles.js';
mountCircles(document.getElementById('circles-tab'), { source, prefix: '/circles' });
```
`source` returns `{ circle, members }` (see `js/data-demo.js` for the shape). `prefix` keeps Circles' hash routes out of Vitals' router. The design tokens in `css/tokens.css` are identical to Vitals', so nothing else is needed.

## Live mode
- `js/config.js` holds the public project URL and publishable key. Empty = demo.
- `supabase/migrations/` is the whole backend: tables are owner-only; everything cross-user goes through membership-checked functions (`circle_days`, `circle_members`, …) that blank out anything a person turned off.
- `supabase/functions/ingest` accepts a day of numbers with a personal `x-upload-key` (only its hash is stored): for Apple Shortcuts, Health Auto Export, or Vitals.
- `tests/live.html` drives the real UI end to end (sign up, create, invite, join). It creates throwaway accounts: delete them afterwards.
- `tests/shots.html` + `tests/frame.html` render screens on simulated friends inside a 393px frame (used for the README screenshots in `docs/img/`).
- `python3 tools/stamp.py` puts a content hash on script and style URLs. Run it before every push so phones never run stale files.
- Secrets: `.env.local` (git-ignored) holds the database password. Nothing else is secret.

## Not built yet
Vitals → Circles automatic push, Apple Shortcut template, push notifications, Google sign-in.
