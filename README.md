# ONLY 17 — Multiplayer Quiz

A live multiplayer quiz app with host and participant screens, PIN/QR joining, real-time Socket.IO sync, timed questions, server-side scoring, answer reveal and leaderboard.

The deployable application source is packaged in `only17-source.zip`. The root Dockerfile unpacks it at build time and starts the Node.js server.

See the deployment notes below. The original Kahoot quiz questions are not included yet because the public share page did not expose its question data. The app supports importing a quiz JSON file; see the source archive for the schema.

## Deploy to TLFPAAS

1. Connect this repository to a TLFPAAS project.
2. Build using the root `Dockerfile` (or the Compose file if your project uses Compose).
3. Expose port `8080` and attach a persistent volume mounted at `/data`.
4. Set `PORT=8080`, `DATA_DIR=/data`, `MAX_PLAYERS=100`.
5. Verify `/api/health` after deployment.

The first release uses JSON snapshots in `/data/rooms.json`; no separate database is needed for one app instance. Do not scale horizontally until shared persistence and Socket.IO pub/sub are configured.

## Inspect source

```bash
unzip only17-source.zip
cd only17-release
npm install
npm test
npm start
```
