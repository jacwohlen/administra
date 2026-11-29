#!/usr/bin/env bash
set -e

# Determine which environment to use (defaults to prod)
ENV=${ENV:-prod}
if [[ ! "$ENV" =~ ^[a-zA-Z0-9_-]+$ ]]; then
    echo "Error: Invalid ENV value"
    exit 1
fi

# Source the appropriate environment file
ENV_FILE="$(dirname "$0")/.env.${ENV}"

if [ ! -f "$ENV_FILE" ]; then
    echo "Error: Environment file $ENV_FILE not found"
    echo "Please create .env.${ENV} or set ENV variable (prod or staging)"
    exit 1
fi

source "$ENV_FILE"

# Only prod gets real member data; every other target is anonymized
if [ -z "${ANONYMIZE:-}" ]; then
    if [ "$ENV" = "prod" ]; then export ANONYMIZE=false; else export ANONYMIZE=true; fi
fi

# Run the sync through the integration layer (--calendar and --dry-run pass through)
exec "$(dirname "$0")/.env/bin/python" "$(dirname "$0")/src/sync.py" events "$@"
