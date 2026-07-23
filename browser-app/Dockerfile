# Build stage
FROM node:20 AS builder

WORKDIR /app

# Install build dependencies
RUN apt-get update && apt-get install -y \
    python3 \
    make \
    g++ \
    libsecret-1-dev \
    && rm -rf /var/lib/apt/lists/*

# Copy workspace files
COPY package.json yarn.lock lerna.json ./
COPY folio-layout ./folio-layout
COPY browser-app ./browser-app
COPY scripts ./scripts

# Install dependencies and build
RUN yarn install --frozen-lockfile
RUN cd folio-layout && yarn prepare
RUN cd browser-app && yarn bundle:prod

# Runtime stage
FROM node:20-slim

WORKDIR /app

# Install runtime dependencies for node-pty and Claude CLI
RUN apt-get update && apt-get install -y \
    libsecret-1-0 \
    git \
    curl \
    && rm -rf /var/lib/apt/lists/*

# Install Claude CLI globally
RUN npm install -g @anthropic-ai/claude-code

# Copy built application
COPY --from=builder /app/browser-app/lib ./lib
COPY --from=builder /app/browser-app/src-gen ./src-gen
COPY --from=builder /app/browser-app/plugins ./plugins
COPY --from=builder /app/browser-app/package.json ./
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/folio-layout/lib ./folio-layout/lib

# Create workspace directory for volume mount
RUN mkdir -p /workspace

ENV NODE_ENV=production
EXPOSE 3000

# Start Theia browser backend
CMD ["node", "src-gen/backend/main.js", "--plugins=local-dir:plugins", "--hostname", "0.0.0.0", "--port", "3000", "/workspace"]
