# Build stage
FROM --platform=linux/arm64 public.ecr.aws/docker/library/node:24-slim AS build

WORKDIR /app

COPY agent/package.json agent/package-lock.json ./
RUN npm ci

COPY agent/tsconfig.json ./
COPY agent/src/ ./src/

RUN npm run build:demo:weather

# Production stage
FROM --platform=linux/arm64 public.ecr.aws/docker/library/node:24-slim

WORKDIR /app

COPY agent/package.json agent/package-lock.json ./
RUN npm ci --omit=dev

COPY --from=build /app/dist ./dist

EXPOSE 8080

ENV AGENT_ID="demo/weather"

CMD ["node", "dist/entries/demoWeatherHttp.js", "--port", "8080"]
