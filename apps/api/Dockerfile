# Build context: the repository root (see docker-compose.yml).

FROM node:22-alpine AS build
# Prisma's query engine needs OpenSSL.
RUN apk add --no-cache openssl
WORKDIR /repo

# Manifests first, so the dependency layer is cached until they change.
COPY package.json package-lock.json ./
COPY packages/shared/package.json packages/shared/
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
# The root postinstall generates the Prisma client, which needs the schema.
COPY apps/api/prisma apps/api/prisma
RUN npm ci

COPY tsconfig.base.json ./
COPY packages/shared packages/shared
COPY apps/api apps/api
RUN npm run build -w @liveboard/shared \
 && npm run build -w @liveboard/api

# Keep production dependencies only, then restore the generated Prisma client.
RUN npm prune --omit=dev --ignore-scripts \
 && npm run prisma:generate -w @liveboard/api \
 && rm -rf apps/api/src apps/api/test packages/shared/src


FROM node:22-alpine
RUN apk add --no-cache openssl
ENV NODE_ENV=production
WORKDIR /repo

COPY --from=build /repo/package.json ./
COPY --from=build /repo/node_modules node_modules
COPY --from=build /repo/packages/shared packages/shared
COPY --from=build /repo/apps/api apps/api

WORKDIR /repo/apps/api
USER node
EXPOSE 3000
CMD ["node", "dist/main.js"]
