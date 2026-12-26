# ONLY 17 — TLFPAAS deployment

The repository contains the complete application source in `only17-release/`. The root Dockerfile builds directly from that folder.

## TLFPAAS settings

- Build: root `Dockerfile`
- App port: `8080`
- Environment: `PORT=8080`, `DATA_DIR=/data`, `MAX_PLAYERS=100`
- Persistent volume: mount at `/data`
- Replicas: **one only** for this first release

Health check: `/api/health`.

The game saves room snapshots to `/data/rooms.json`; no separate database is required for a single instance. Multiple instances require shared storage plus a Socket.IO Redis adapter or equivalent shared pub/sub.

## Imported Kahoot quiz

The original public Kahoot quiz is stored at `only17-release/data/quiz.json`: 22 playable questions, with 5 non-question content slides omitted. The host screen loads this quiz automatically. Correct answers remain on the server and are not exposed through the public quiz-summary endpoint.

The importer is `scripts/import-kahoot.mjs`; the GitHub Actions workflow is `.github/workflows/import-kahoot.yml`. The workflow reports an error instead of silently importing only part of a quiz if it encounters an unsupported question type.

## Deploy

1. Connect this repository in TLFPAAS.
2. Select Dockerfile build from the repository root.
3. Expose port 8080 and attach a persistent volume at /data.
4. Deploy and check `/api/health`.
5. Open the public URL, select **Ведущий**, and create the room. Participants join by QR code or PIN.

Do not commit credentials or `.env` files.
