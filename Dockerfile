FROM node:24-slim

RUN apt-get update \
  && apt-get install -y --no-install-recommends openssl default-mysql-client \
  && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY package.json package-lock.json prisma.config.ts ./
COPY prisma ./prisma
RUN npm ci && npx prisma generate
RUN npm install -g @anthropic-ai/claude-code@2.1.318

COPY tsconfig.json vite.config.ts ./
COPY src ./src

ENV NODE_ENV=production
EXPOSE 5001

# Without npm in between, which does not pass SIGTERM on
CMD ["node_modules/.bin/vite-node", "src/index.ts"]
