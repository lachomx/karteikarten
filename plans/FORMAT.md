# Plan file format (for Claude)

The same format is used for **own plans** that a user creates in the app (Plan › „Lernplan mit Claude erstellen“, `#/plan/neu`): the app copies a prompt with this format and the user's decks, the user pastes Claude's JSON answer back, and `js/plan/own.js` checks it (`checkPlan`) and stores it in that account (no file here, no push needed).

Every study plan besides Korean is one JSON file in this folder, listed in `index.json`.
The app shows it under "Plan" next to the Korean plan (plan switch at the top).
The Korean plan stays in code: `js/plan/ko/plan.js`.

## index.json
```json
{ "plans": [ { "id": "diagnostik", "file": "diagnostik.json" } ] }
```
- `id`: short, stable, lowercase. It names the sync row (`meta` / `plan-<id>`) and the local storage, so never change it once Aron uses the plan.
- `test: true`: only visible with `?db=test` (for examples and tests).
- `public: true`: visible for every account. Without it a plan is private: only Aron's account sees and syncs it (see `js/plan/registry.js`).
- `owners: ["<supabase user id>", …]`: visible only for these accounts instead of Aron's (e.g. a plan for someone else).

## Plan file
| Field | Required | Meaning |
|---|---|---|
| `name` | yes | Shown in the app (German) |
| `start`, `end` | yes | `YYYY-MM-DD`, first and last day |
| `goal` | no | `{ "date", "label" }` → countdown chip ("noch 12 Tage bis Klausur") |
| `phases` | no | `[{ "from", "name" }]`, the last one with `from <= day` applies |
| `week` | no | Template per weekday: object with keys `mo di mi do fr sa so` (or an array of 7, Monday first), each a task list |
| `days` | no | `{ "YYYY-MM-DD": [tasks] }`, replaces the week template on that day |
| `notes` | no | `{ "YYYY-MM-DD": ["hint"] }` |
| `milestones` | no | `[{ "id", "date", "items": ["…"] }]`, ticked under Fortschritt |
| `tests` | no | See below. A test appears automatically as a task on its date |
| `minimal` | no | `false` hides the "Mindestversion" button |

## Task
```json
{ "cat": "video", "min": 20, "text": "…", "detail": "…", "link": "https://youtube…", "deck": "Deck name", "href": "#/recap", "optional": true }
```
- `cat`: `karten`, `input`, `video`, `lesen`, `sprechen`, `ueben`, `saetze`, `orga` (colour and label).
- `link`: external link (YouTube links get a play icon).
- `deck`: name of a deck or folder in the flashcard part → button that opens it.
- `href`: any in-app route.
- Task ids come from the position in the list (`<date>:e:<index>`). Do not reorder tasks of days that are already in the past, or ticks move.

## Test
```json
{ "id": "t1", "date": "YYYY-MM-DD", "title": "…", "min": 10, "deck": "Deck name", "tag": "optional-tag", "count": 15, "target": 80,
  "questions": [ { "q": "…", "answer": "…", "options": ["…", "…", "…", "…"] } ] }
```
- Multiple choice. Own `questions` first, then cards from `deck` (front → pick the right back side out of 4) until `count` is reached.
- Result (percent, wrong answers) is stored per test id and shown under Fortschritt.

## After adding a plan
1. Add it to `index.json`, raise the cache version in `sw.js` and add the file to the shell list.
2. Test with `?db=test` (set `"test": true` first if needed).
3. Push the repo (see memory `koreanisch-apps.md`).
