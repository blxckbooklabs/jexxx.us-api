# blxckbook.jexxx.us-api/Dockerfile
# Base image
FROM node:22-alpine AS base
ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:$PATH"
ENV CI=true
RUN corepack enable && corepack prepare pnpm@11.0.8 --activate

# Install ffmpeg for audio processing
RUN apk add --no-cache ffmpeg

# Build stage
FROM base AS build
RUN apk add --no-cache bash
COPY . /usr/src/app
WORKDIR /usr/src/app
RUN pnpm install --frozen-lockfile --ignore-scripts
# Build API (prebuild vendors jexxx.us-cli from committed vendor/ when sibling absent)
WORKDIR /usr/src/app/packages/jexxxus-api
RUN npm run build
WORKDIR /usr/src/app

# Production stage
FROM base AS production
ENV CI=true
COPY --from=build --chown=node:node /usr/src/app /usr/src/app
WORKDIR /usr/src/app
# Ensure node user owns /usr/src/app (skip pnpm prune --prod which can strip workspace-shared deps like dotenv)
RUN chown -R node:node /usr/src/app
ENV PORT=8080
EXPOSE 8080
USER node
WORKDIR /usr/src/app/packages/jexxxus-api
CMD [ "node", "dist/index.js" ]