# Krikbuzz Live

A mobile-first live cricket match centre with AI.

**Live:** https://krikbuzz-production-f6ab110a.up.railway.app/match/demo

## Test logins

| Role  | Email           | Password       |
| ----- | --------------- | -------------- |
| Fan   | fan@gmail.com   | FAN_PASSWORD   |
| Admin | admin@gmail.com | ADMIN_PASSWORD |

## Setup

Needs Node.js, a PostgreSQL database and a Gemini API key.

```bash
npm install
cp .env.example .env      # then fill in the values
npx prisma db push        # create the tables
npm run seed:demo         # create the "demo" match
npm run dev               # http://localhost:3000/match/demo
```

Production: `npm run build`, then `npm start`.
Run only one simulator per database.

## Feature status

| Requirement        | Status    | Notes                                                                                                                                                 |
| ------------------ | --------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| M1 Auth and roles  | Done      | JWT; role is checked on the server                                                                                                                    |
| M2 Live feed       | Done      | Sequenced deliveries, scoreboard                                                                                                                      |
| M3 Realtime        | Done      | WebSocket with catch-up from the last `seq`                                                                                                           |
| M4 Predictions     | Done      | Locking, scoring, leaderboard                                                                                                                         |
| M5 Fan chat        | Done      | 5 per 10 s; word list and Gemini moderation (422)                                                                                                     |
| M6a AI commentary  | Done      | Every ball gets a line at once; Gemini rewrites balls bowled while someone is watching, within about 30 s. Others keep the template line (free quota) |
| M6b Ask the match  | Done      | Gemini picks the question type; code computes the answer                                                                                              |
| M7 Product quality | Done      | Mobile layout, loading/empty/error states, ARIA labels                                                                                                |
| G1 Redis scaling   | Not built |                                                                                                                                                       |
| G2 Innings summary | Done      | 3 highlights; Gemini words facts computed from the balls, with a plain-fact fallback                                                                  |
| Bonus: voice Ask   | Done      | Browser speech recognition, where supported                                                                                                           |

## API

| Method and path                                         | Auth      |
| ------------------------------------------------------- | --------- |
| `GET /api/health`                                       | none      |
| `POST /api/auth/signup`, `POST /api/auth/login`         | none      |
| `GET /api/matches`, `GET /api/matches/:id/balls?since=` | none      |
| `POST /api/matches/:id/predictions`                     | fan token |
| `GET /api/matches/:id/leaderboard`                      | none      |
| `GET /api/matches/:id/chat`                             | none      |
| `POST /api/matches/:id/chat`                            | token     |
| `POST /api/matches/:id/ask`                             | none      |
| `POST /api/matches/:id/simulate`                        | admin     |
| WebSocket `/ws?matchId=&since=`                         | none      |
| `GET /api/matches/:id/scoreboard`                       | none      |
| `GET /api/matches/:id/summary`                          | none      |

## Tests

`npm test` runs the unit tests. With the server running: `npm run test:live`,
`test:chat`, `test:moderation`, `test:commentary`, `test:ask`, `test:summary`, `test:simulate` (needs `ADMIN_EMAIL` and `ADMIN_PASSWORD`).
Set `BASE_URL` and `WS_URL` to test a deployed copy.

## Known limitations

- One server instance only: WebSocket rooms and rate limits are in memory.
- If Gemini is unavailable, moderation still blocks listed words but lets subtler abuse through.
- Old demo innings are never deleted, so the database keeps growing.
- The Gemini free tier allows limited requests per day. Moderation and Ask switch to a second model on quota errors; commentary and summaries fall back to templates and plain facts.

## AI usage log

| Tool                       | Used for                                                                                                            | How it was checked                                          |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| Claude (Anthropic)         | Code for chat, moderation, commentary, Ask the match, innings summary, UI and their tests; debugging; documentation | Applied by hand, then run locally and against the live site |
| Google Gemini (in the app) | Moderation, commentary, question classification                                                                     | `test:moderation`, `test:commentary`, `test:ask`            |
