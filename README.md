# ONLY 17 — Multiplayer Quiz

A live multiplayer quiz app with host and participant screens, PIN/QR joining, real-time Socket.IO synchronization, timed questions, server-side scoring, answer reveal and leaderboard.

The application source is packed into the `source.part*` files. The root Dockerfile joins and decodes those chunks during image build, installs production dependencies and starts the Node.js server.

The original Kahoot questions are not included yet: the public share page did not expose the quiz data. The app supports importing a quiz JSON file from the host screen; see `DEPLOY.md` and the source README for the format.

## Deploy to TLFPAAS

1. Connect this repository to your TLFPAAS project.
2. Build using the root `Dockerfile` (or `docker-compose.yml` if using Compose).
3. Expose port `8080` and attach a persistent volume mounted at `/data`.
4. Set `PORT=8080`, `DATA_DIR=/data`, `MAX_PLAYERS=100`.
5. Verify `/api/health` after deployment.

The first release uses JSON snapshots in `/data/rooms.json`; no separate database is required for one app instance. Do not scale horizontally until shared persistence and Socket.IO pub/sub are configured.

## Inspect source locally

```sh
cat source.part1 source.part2a source.part2b source.part2c source.part3 source.part4 source.part5 | base64 -d | tar -xz
cd only17-release
npm install
npm test
npm start
```
