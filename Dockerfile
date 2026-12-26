FROM node:22-alpine
WORKDIR /app
COPY source.part* /tmp/source/
RUN mkdir -p /app && cat /tmp/source/source.part1 /tmp/source/source.part2a /tmp/source/source.part2b /tmp/source/source.part2c /tmp/source/source.part3 /tmp/source/source.part4 /tmp/source/source.part5 | base64 -d | tar -xz --strip-components=1 -C /app \
 && npm ci --omit=dev --ignore-scripts --no-audit --no-fund \
 && npm cache clean --force \
 && mkdir -p /data && chown -R node:node /app /data
ENV NODE_ENV=production PORT=8080 DATA_DIR=/data MAX_PLAYERS=100
USER node
EXPOSE 8080
CMD ["npm", "start"]
