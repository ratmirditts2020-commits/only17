# ONLY 17 — Multiplayer Quiz

A live multiplayer quiz platform for the public Kahoot quiz **Only 17**.

## Imported quiz

The original public Kahoot quiz has been imported into `only17-release/data/quiz.json`:

- **22 playable questions** with their answer options and correct answers.
- **5 non-question content slides** were identified and intentionally omitted from the answer sequence.
- Original time limit: 20 seconds per question.
- The quiz is loaded automatically on the host screen; there is no need to upload a JSON file manually.

The source quiz is imported using `scripts/import-kahoot.mjs`. GitHub Actions can refresh the imported JSON from the public Kahoot card endpoint. The importer stops rather than silently omitting unsupported question formats.

## Features

- Host and participant screens, responsive for phones and desktop.
- Six-digit PIN and generated QR code for joining.
- Real-time synchronization over Socket.IO.
- Server-side answer validation and scoring; answer keys are not sent to participants.
- Timed questions, answer reveal, leaderboard and final podium.
- Player reconnect and host resume.
- Room snapshots stored in a persistent data directory.
- Optional custom quiz upload in JSON format.

## Run locally

Requires Node.js 20+.

```sh
cd only17-release
npm install
npm start
```

Open `http://localhost:8080`. Health check: `http://localhost:8080/api/health`.

Run tests with `npm test`.

## Deploy to TLFPAAS

Build from the root `Dockerfile`, expose port `8080`, and mount a persistent volume at `/data`. Set:

- `PORT=8080`
- `DATA_DIR=/data`
- `MAX_PLAYERS=100`

Keep **one application instance** for this release. The room map and Socket.IO pub/sub are in-process; horizontal scaling requires shared persistence and a Socket.IO Redis adapter (or equivalent).
