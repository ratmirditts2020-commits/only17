FROM node:22-alpine
WORKDIR /app
COPY only17-release/package*.json ./
RUN npm install --omit=dev --no-audit --no-fund && npm cache clean --force
COPY only17-release/ ./
ENV NODE_ENV=production PORT=8080 DATA_DIR=/data MAX_PLAYERS=100
RUN mkdir -p /data && chown -R node:node /app /data
USER node
EXPOSE 8080
CMD ["npm", "start"]
