# The hub's one image: Railway builds it from `main`, `npm run smoke` proves it locally.
# Node is pinned to an exact patch release: a Node security release reaches production by
# bumping this tag.
FROM node:24.22.1-bookworm-slim

# openssl for the Prisma engines; pg_dump for the backup job (lib/backup.ts). pg_dump refuses
# a server newer than itself, and Debian's lags behind Railway's Postgres (18), so it comes
# from the PostgreSQL apt repository; bump the major with the server's. The repository's
# signing key (B97B0AFCAA1A47F044F244A07FCC7D46ACCC4CF8, without expiry) is in the repo:
# downloading it from www.postgresql.org broke every other build on GitHub's runners.
COPY apt.postgresql.org.asc /usr/share/postgresql-common/pgdg/
RUN apt-get update \
  && apt-get install -y --no-install-recommends ca-certificates openssl \
  && echo "deb [signed-by=/usr/share/postgresql-common/pgdg/apt.postgresql.org.asc] https://apt.postgresql.org/pub/repos/apt bookworm-pgdg main" \
    > /etc/apt/sources.list.d/pgdg.list \
  && apt-get update \
  && apt-get install -y --no-install-recommends postgresql-client-18 \
  && rm -rf /var/lib/apt/lists/*

ENV NEXT_TELEMETRY_DISABLED=1 CHECKPOINT_DISABLE=1

RUN mkdir /app && chown node:node /app
WORKDIR /app
USER node

COPY --chown=node:node package.json package-lock.json .npmrc ./
RUN npm ci

COPY --chown=node:node . .

# Railway passes a variable to the build only if it is declared here. The commit becomes
# Next's deploymentId. The key names the server actions: with the same key in every build, a
# form that was opened before a deploy can still be saved after it (README, Environment);
# without one, Next makes a new key for each build.
ARG RAILWAY_GIT_COMMIT_SHA
ARG NEXT_SERVER_ACTIONS_ENCRYPTION_KEY
RUN npm run build

ENV NODE_ENV=production

# Migrations run at every start, before the server takes requests. `prisma` is a dependency
# for that reason; the scripts in scripts/ run through tsx, so devDependencies stay installed.
CMD ["sh", "-c", "npm run migrate && exec node_modules/.bin/next start"]
