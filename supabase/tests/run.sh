#!/usr/bin/env bash
# Usage:  PGHOST=... PGPORT=... PGUSER=postgres PGDATABASE=<throwaway db> ./supabase/tests/run.sh
# Builds a fresh test database (Supabase shim + all migrations + demo seed) and runs the security suite.
# NEVER point this at a real Supabase project: it creates roles/schemas and loads demo accounts.
set -euo pipefail
cd "$(dirname "$0")/.."
psql -q -v ON_ERROR_STOP=1 -c "set client_min_messages=warning; drop schema if exists public cascade; drop schema if exists auth cascade; drop schema if exists storage cascade; drop schema if exists t cascade; create schema public;" >/dev/null
psql -q -v ON_ERROR_STOP=1 -f tests/00_supabase_shim.sql >/dev/null
for f in migrations/*.sql seed/demo_data.sql; do psql -q -v ON_ERROR_STOP=1 -f "$f" >/dev/null 2>&1 || { echo "migration failed: $f"; exit 1; }; done
psql -X -v ON_ERROR_STOP=1 -f tests/rls_tests.sql 2>&1 | grep -E 'PASS|FAIL|ALL TESTS|ERROR' | sed 's/^psql:[^ ]* //; s/NOTICE:  //'
