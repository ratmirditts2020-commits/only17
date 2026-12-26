FROM node:22-alpine
ENV NODE_ENV=production PORT=8080 DATA_DIR=/data
WORKDIR /app
COPY package*.json ./
RUN npm install --omit=dev --no-audit --no-fund && npm cache clean --force
COPY server.js ./
COPY public ./public
COPY data ./data
RUN mkdir -p /data && chown -R node:node /app /data
USER node
EXPOSE 8080
CMD ["npm", "start"]
