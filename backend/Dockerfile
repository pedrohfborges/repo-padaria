# Contexto de build: raiz do repositório (o backend reaproveita types.ts,
# services/nfeService.ts e src/lib/pricing.ts do frontend).
FROM node:22-alpine

WORKDIR /app/backend
COPY backend/package.json ./
RUN npm install --omit=dev --no-audit --no-fund

WORKDIR /app
COPY database.sql types.ts ./
COPY services/nfeService.ts ./services/
COPY src/lib/pricing.ts ./src/lib/
COPY backend/src ./backend/src

WORKDIR /app/backend
ENV NODE_ENV=production \
    PORT=3001 \
    SCHEMA_PATH=/app/database.sql
EXPOSE 3001
USER node
CMD ["node", "--import", "tsx", "src/index.ts"]
