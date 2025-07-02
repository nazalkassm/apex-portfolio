# Builder image for generating Next.js pages using Claude Code CLI
FROM node:20-alpine AS builder

# Install system dependencies
RUN apk add --no-cache \
    python3 \
    make \
    g++ \
    git \
    bash \
    curl \
    jq

# Install pnpm
RUN corepack enable && corepack prepare pnpm@8.15.6 --activate

# Install Claude Code CLI
# Note: This assumes claude-code is available via npm. 
# In production, you'd install the actual Claude Code CLI
RUN npm install -g @anthropic/claude-code-cli || \
    echo "Claude Code CLI would be installed here in production"

# Set working directory
WORKDIR /app

# Copy package files
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/web/package.json ./apps/web/
COPY packages/*/package.json ./packages/*/

# Install dependencies
RUN pnpm install --frozen-lockfile

# Copy source code
COPY . .

# Build packages first
RUN pnpm -r --filter="./packages/**" build

# Create directories for generated code
RUN mkdir -p apps/web/generated

# Set environment variables for the builder
ENV NODE_ENV=production
ENV CLAUDE_API_KEY=""
ENV MAX_TOKENS=8000
ENV BUILDER_MODE=true

# Create a non-root user for running the builder
RUN addgroup -g 1001 -S builder && \
    adduser -S builder -u 1001 -G builder && \
    chown -R builder:builder /app

USER builder

# Default command (will be overridden by run-builder.sh)
CMD ["echo", "Please run with run-builder.sh script"]