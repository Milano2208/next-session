# Spotter for Hevy

Insight for Hevy lifters, built for Hevy Labs (category: Insight).

Spotter reads your Hevy workouts and tells you which lifts have stalled, which are on track, and gives one concrete change for each. It also flags a possible fatigue pattern and can export your next two weeks of sessions as a calendar file (.ics) that works with any calendar app.

## What it does

- **Plateau detection** per exercise from estimated one rep max (Epley, working sets of 12 reps or fewer, warm-ups ignored).
- **PR estimate** only when the last 8 sessions show a clear upward trend (r2 of at least 0.3). Confidence is labelled low or medium, never high.
- **Fatigue signal** when weekly sets rise by 20% or more while at least one lift slips below its best.
- **Calendar file** with your usual training days and times, and what to try in each session.
- **Sample data mode** so anyone can try it without connecting an account.

## Privacy

- Scopes: `read-workout` only.
- The Hevy API returns notes inside each workout, but they are ignored and never stored. Photos and body measurements are not requested.
- Nothing is stored on the server. Tokens live in encrypted, HttpOnly cookies in your own browser. "Disconnect" removes them.

## Run it

```bash
npm test                      # logic tests, no dependencies
node test/dev-server.js       # local preview with sample data on http://localhost:4173
```

To deploy (Vercel, no build step):

1. Create an OAuth app at https://developers.hevy.com/apps with scope `read-workout` and the redirect URI `https://YOUR-APP.vercel.app/api/callback`.
2. Set the environment variables from `.env.example` in your Vercel project.
3. Deploy.

## Layout

```
api/        login, callback, insights, logout (Vercel functions)
lib/        hevy.js (API client), insights.js (analysis), session.js (cookies), demo.js (sample data)
public/     the single page app
test/       logic tests and a local preview server
```

## Honest limits

Estimates come from your logged sets only. A stalled estimate can also mean a bad week, a new rep range or a deload. The app says what it saw and suggests one change, it does not claim to know why.

Unofficial project. Not affiliated with Hevy.
