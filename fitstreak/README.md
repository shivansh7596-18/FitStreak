# FitStreak – Move More. Achieve More.

A browser-based fitness and activity tracker for students. Log daily activities, track weekly active minutes, and hit your goal. **No login, no backend, no paid API** – all data stays in your browser's `localStorage`.

## Features
- **Dashboard** – last-7-days total minutes (today + previous 6 days), active days, weekly goal progress (capped at 100%), activity chart, five latest records, smart alerts.
- **Add Activity** – date, activity, minutes, energy (1–5) with full validation (blank, zero, negative, non-numeric, decimal, future/invalid dates) and a success message.
- **Activity History** – newest first, edit, delete with confirmation, category/date-range filters, search, empty states.
- **Analytics** – weekly minutes, daily bar chart, distribution chart, active days, most frequent activity, average minutes per active day.
- **My Goals** – editable weekly goal (default 300), remaining minutes, percentage, completion celebration.
- **Achievements** – First Step, Consistency Star, Goal Crusher, Active Champion.
- **Smart alerts** – inactivity ("No activity logged for 3 days. Time to move!") and remaining minutes ("You're 120 minutes short of this week's goal.") computed from real dates.
- Sample data is fictional, tagged **Sample**, and can be cleared at any time.

## Run locally
No build step. Open `index.html` in a browser, or serve the folder:

```bash
python -m http.server 8000   # then open http://localhost:8000
```

Charts use [Chart.js](https://www.chartjs.org/) loaded from a CDN, so an internet connection is needed for charts only. Everything else works offline.

## Deploy on GitHub Pages
1. Push this folder to a GitHub repository.
2. Go to **Settings → Pages**, choose branch `main` and folder `/ (root)`.
3. Your app will be live at `https://<username>.github.io/<repo>/`.

## Project structure
```
index.html        Markup for all six views and dialogs
css/styles.css    Dark theme, responsive layout
js/logic.js       Pure functions: validation, dates, stats, alerts (unit-testable)
js/storage.js     localStorage load/save with corruption recovery
js/app.js         UI rendering, routing, events, charts
```

## How calculations work
- **Last 7 days** = today and the previous 6 calendar days (local time, `YYYY-MM-DD` strings, no timezone drift).
- **Remaining minutes** = `max(goal − last-7-days minutes, 0)`.
- **Progress %** = `min(100, round(minutes / goal × 100))`.
- **Inactivity** = no record dated today or in the previous 2 days.

## Data storage
Keys: `fitstreak.records.v1` and `fitstreak.goal.v1`. Invalid or corrupted entries are discarded safely on load, and the goal falls back to 300.

## Tech
HTML, CSS, vanilla JavaScript, Chart.js. No frameworks, no dependencies to install.

## License
MIT
