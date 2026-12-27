#!/bin/sh
set -eu
test "${VINTAGE_PREVIEW:-}" = true
export NODE_ENV=production OCEANPAYMENT_ENABLED=false ALLOW_SCHEMA_SYNC=false VENDURE_DISABLE_TELEMETRY=true
export SUPERADMIN_USERNAME=preview-internal
export SUPERADMIN_PASSWORD="$(node -p "require('crypto').randomBytes(32).toString('hex')")"
export COOKIE_SECRET="$(node -p "require('crypto').randomBytes(32).toString('hex')")"
node dist/migrate.js
node dist/seed/seed-bales.js
exec node dist/preview.js
