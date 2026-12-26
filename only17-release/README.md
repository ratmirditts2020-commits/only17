# ONLY 17 — live multiplayer quiz

A self-hosted real-time quiz room inspired by the fast-paced classroom quiz format. Original branding and styling; no Kahoot logos or proprietary assets are included.

## Features

- Host and participant screens, responsive for phones and desktop.
- Six-digit PIN and generated QR code for joining.
- Real-time synchronization over Socket.IO.
- Server-side answer validation and scoring; answer keys are withheld from players until reveal.
- Timed questions, per-question reveal, leaderboard and final podium.
- Player reconnect using a per-player token; host can resume a saved room.
- Room snapshots stored in a persistent data directory.
- JSON quiz import from the host screen.

## Quiz content

The original public Kahoot quiz **Only 17** has been imported into `data/quiz.json`: 22 playable questions with answer options and correct answers. Five non-question content slides (blocks 1, 7, 13, 20 and 24) were excluded from the answer sequence. The host screen loads this quiz automatically; custom JSON uploads are still supported.

```json
{
  "title": "ONLY 17",
  "questions": [
    {
      "text": "Question text",
      "answers": ["Option A", "Option B", "Option C", "Option D"],
      "correctIndex": 1,
      "timeLimit": 20
    }
  ]
}
```

`correctIndex` is zero-based. `timeLimit` is optional (5–90 seconds). The app accepts 1–80 questions and 2–4 answer options. A blank `data/quiz.json` is included as a reminder that the original content has not yet been imported.

## Local run

Requires Node.js 20+.

```bash
npm install
npm start
```

Open `http://localhost:8080`. Health check: `http://localhost:8080/api/health`.

Run logic tests with `npm test`.

## Docker / TLFPAAS

The Dockerfile listens on port `8080`, binds to `0.0.0.0`, and writes durable room snapshots to `/data`. The Compose file declares a named volume (`only17-data`) and the platform web route label.

For a single-service deployment, connect this repository in the PaaS panel, build from the Dockerfile (or Compose file if supported), expose the HTTP service on port 8080, and attach a persistent volume mounted at `/data`. Set `DATA_DIR=/data`, `PORT=8080`, and optionally `MAX_PLAYERS=100`.

The app is currently designed for **one application instance**. Room state and Socket.IO events are in-process. Do not scale horizontally until PostgreSQL and a Socket.IO Redis adapter (or equivalent shared pub/sub) are added. For one class/group on one instance, PostgreSQL is not required.

## Notes

- Do not commit credentials or `.env` files.
- Keep the persistent volume; otherwise room snapshots are lost when the container is replaced.
- The app has no account system. Host and player resume tokens are stored in the respective browser's local storage.
