#!/usr/bin/env bash
set -euo pipefail

# Build the frontend and ship it to the S3 bucket fronted by the CloudFront
# distribution that `cdk deploy` provisions. Reads CFN outputs for:
#   - ChatFunctionUrl        → baked into the bundle as VITE_CHAT_URL
#   - FrontendBucketName     → s3 sync target
#   - FrontendDistributionId → cache invalidation target
#
# Run this AFTER `cdk deploy` (which is what creates/updates those resources)
# and ANY time the frontend source changes. No CDK redeploy needed for
# frontend-only changes.
#
# Usage:
#   ./scripts/deploy-frontend.sh [stage]
#
# Env overrides (defaults shown):
#   STAGE=Dev
#   STACK_NAME=${STAGE}-TwaiStack
#   AWS_PROFILE=default
#   AWS_REGION=us-east-1

STAGE="${1:-${STAGE:-Dev}}"
STACK_NAME="${STACK_NAME:-${STAGE}-TwaiStack}"
: "${AWS_PROFILE:=default}"
: "${AWS_REGION:=us-east-1}"
export AWS_PROFILE AWS_REGION

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
FRONTEND_DIR="$REPO_ROOT/frontend"
DIST_DIR="$FRONTEND_DIR/dist"

for cmd in aws jq npm; do
  command -v "$cmd" >/dev/null || { echo "missing dependency: $cmd" >&2; exit 1; }
done

echo "Stage   : $STAGE"
echo "Stack   : $STACK_NAME"
echo "Profile : $AWS_PROFILE ($AWS_REGION)"
echo

outputs_json="$(aws cloudformation describe-stacks \
  --stack-name "$STACK_NAME" \
  --query 'Stacks[0].Outputs' \
  --output json)"

# CDK mangles OutputKey with an 8-char hash suffix (e.g. FrontendBucketName47F7E0AE),
# so match by ExportName — those are deterministic `${stage}-<Name>` strings we
# set explicitly in the CDK constructs.
get_output() {
  local name="$1"
  local export_name="${STAGE}-${name}"
  local value
  value="$(jq -r --arg e "$export_name" \
    '.[] | select(.ExportName == $e) | .OutputValue' \
    <<<"$outputs_json" | head -n1)"
  if [[ -z "$value" || "$value" == "null" ]]; then
    echo "stack $STACK_NAME has no output with ExportName '$export_name'" >&2
    exit 1
  fi
  printf '%s' "$value"
}

CHAT_FUNCTION_URL="$(get_output ChatFunctionUrl)"
BUCKET_NAME="$(get_output FrontendBucketName)"
DISTRIBUTION_ID="$(get_output FrontendDistributionId)"
DISTRIBUTION_URL="$(get_output FrontendDistributionUrl)"

# Function URL ends with `/`; backend serves chat at /chat.
CHAT_URL="${CHAT_FUNCTION_URL%/}/chat"

echo "Chat URL        : $CHAT_URL"
echo "Bucket          : $BUCKET_NAME"
echo "Distribution ID : $DISTRIBUTION_ID"
echo "Distribution URL: $DISTRIBUTION_URL"
echo

echo "==> building frontend"
(
  cd "$FRONTEND_DIR"
  VITE_CHAT_URL="$CHAT_URL" npm run build
)

if [[ ! -d "$DIST_DIR" ]]; then
  echo "build did not produce $DIST_DIR" >&2
  exit 1
fi

echo "==> syncing $DIST_DIR → s3://$BUCKET_NAME"
# Long-cache fingerprinted assets, never-cache the entry HTML so a fresh
# index.html always picks up the latest /assets/*.js hash.
aws s3 sync "$DIST_DIR" "s3://$BUCKET_NAME" \
  --delete \
  --exclude 'index.html' \
  --cache-control 'public, max-age=31536000, immutable'
aws s3 cp "$DIST_DIR/index.html" "s3://$BUCKET_NAME/index.html" \
  --cache-control 'no-cache, no-store, must-revalidate' \
  --content-type 'text/html; charset=utf-8'

echo "==> invalidating CloudFront $DISTRIBUTION_ID"
aws cloudfront create-invalidation \
  --distribution-id "$DISTRIBUTION_ID" \
  --paths '/*' \
  --output json \
  | jq -r '.Invalidation | "  id=\(.Id) status=\(.Status)"'

echo
echo "Done. Open: $DISTRIBUTION_URL"
