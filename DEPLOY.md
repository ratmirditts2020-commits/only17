# ONLY 17 — TLFPAAS deployment

The repository contains the deployable multiplayer quiz source, packed as seven base64 chunks: `source.part1`, `source.part2a`, `source.part2b`, `source.part2c`, `source.part3`, `source.part4`, and `source.part5`. The root Dockerfile joins and decodes these chunks during image build, then installs production dependencies and launches the app.

## TLFPAAS settings

- Build: root `Dockerfile` (or `docker-compose.yml` if deploying via Compose)
- App port: `8080`
- Environment: `PORT=8080`, `DATA_DIR=/data`, `MAX_PLAYERS=100`
- Persistent volume: mount at `/data`
- Replicas: **one only** for this first release

Health check: `/api/health`.

The app persists room snapshots to `/data/rooms.json`; PostgreSQL is not needed for a single instance. Multiple instances require shared storage plus a Socket.IO Redis adapter or equivalent shared pub/sub.

## Quiz questions

The linked public Kahoot page did not expose the question payload to the available retrieval tools. No original questions have been fabricated or imported. Once you export the quiz or provide the question text, answer options, and correct choices, import a JSON file from the host screen. The expected schema is documented in `only17-release/README.md` inside the source archive, and a template is included at `/quiz-template.json` after deployment.

## Local use

To inspect the source archive, concatenate the chunks, decode, and unpack:

```sh
cat source.part1 source.part2a source.part2b source.part2c source.part3 source.part4 source.part5 | base64 -d | tar -xz
cd only17-release
npm install
npm test
npm start
```
