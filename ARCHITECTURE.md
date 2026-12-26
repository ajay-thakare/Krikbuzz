# Architecture

One Node process (`server.ts`) runs Next.js, the WebSocket hub and the ball simulator.

```mermaid
flowchart LR
  Fan[Browser] -- REST --> API[Next.js API routes]
  Fan <-- WebSocket --> Hub[WebSocket hub]
  Sim[Ball simulator] --> DB[(Neon PostgreSQL)]
  Sim --> Hub
  Sim --> Com[Commentator]
  Com --> Gemini[Gemini API]
  Com --> DB
  Com --> Hub
  API --> DB
  API --> Gemini
  API --> Hub
```

## Data model

```mermaid
erDiagram
  Match ||--o{ Innings : has
  Innings ||--o{ Ball : has
  Ball ||--o| Commentary : has
  User ||--o{ Prediction : makes
  Innings ||--o{ Prediction : for
  User ||--o{ ChatMessage : writes
  Match ||--o{ ChatMessage : has
```

## Reliability

- Each ball has an increasing `seq`, assigned inside a transaction that locks the match.
- A reconnecting client sends its last `seq`; missed balls are sent before live ones.
- Balls are stored before they are broadcast.

## Trade-offs

| Choice                                   | Why                           | Cost                                 |
| ---------------------------------------- | ----------------------------- | ------------------------------------ |
| Single process                           | Simple to deploy, low latency | Cannot scale out without Redis       |
| Template commentary first, AI after      | The feed never waits for AI   | AI line arrives seconds later        |
| Batched commentary, only with viewers    | Saves free API quota          | Unwatched balls keep templates       |
| Moderation fails open after a word list  | Chat survives an AI outage    | Some abuse can pass during one       |
| AI never writes answers in Ask the match | No invented numbers           | Only set question types are answered |
