# CDK output → env var mapping

When `infra/` is deployed, every cross-tier resource ID lands in CloudFormation outputs. Resolve them — don't ask the user to paste a 12-char DynamoDB table name from memory.

If this file drifts from the live stack, update it.

## Which tiers need this

| Tier         | Resolve-from-AWS env vars                                                                                            |
|--------------|----------------------------------------------------------------------------------------------------------------------|
| `agent/`     | (none — local agent dev uses Bedrock model IDs, not CDK outputs)                                                     |
| `backend/`   | `THREAD_TABLE_NAME`, `DEMO_WEATHER_AGENT_ARN`, `MAB_BOOKING_AGENT_ARN`, `COGNITO_IDENTITY_POOL_ID` (only when `ACTOR_RESOLVER=cognito`) |
| `frontend/`  | `VITE_CHAT_URL` (optional — only when pointing at deployed backend)                                                  |
| `webconsole/`| `COGNITO_USER_POOL_*`, all 5 `DYNAMODB_*_TABLE`                                                                       |
| `infra/`     | (none — produces outputs, doesn't consume them)                                                                       |

If no vars in scope are **AWS**-bucket, skip the probe entirely.

## How to query

CDK stack name `<Stage>/TwaiStack` becomes CFN stack name `<Stage>-TwaiStack` (CFN doesn't allow `/`).

```bash
AWS_PROFILE=<P> AWS_REGION=<R> aws cloudformation describe-stacks \
  --stack-name Dev-TwaiStack \
  --query 'Stacks[0].Outputs[*].[OutputKey,OutputValue]' \
  --output text
```

Output is tab-separated `OutputKey<TAB>OutputValue` lines. Parse into a map.

| Error                                                          | Action                                                                |
|----------------------------------------------------------------|-----------------------------------------------------------------------|
| `ValidationError: Stack … does not exist`                      | Stack never deployed in this account/region. Fall back to asking; suggest `cdk deploy` if user needs these values. |
| `AccessDeniedException ... cloudformation:DescribeStacks`      | Profile can't read CFN. Fall back to asking; mention the missing IAM perm. |
| `ExpiredToken` / `InvalidClientTokenId`                        | `aws sso login --profile <P>`, retry.                                  |
| `Could not connect to the endpoint URL`                        | Confirm `AWS_REGION=us-east-1`.                                        |

## Authoritative mapping

Source of truth: `infra/lib/constructs/*.ts` (each `new CfnOutput(...)`). Use **`OutputKey`** to match — `describe-stacks` returns `OutputKey`, not `exportName`. CDK PascalCases the construct-ID path, so `OutputKey` is something like `WebconsoleUserPoolUserPoolId`.

### Webconsole

Constructs: `webconsole-user-pool.ts`, `webconsole-tables.ts`.

| Env var (`webconsole/.env`)         | OutputKey (suffix-match)                 | exportName                              |
|-------------------------------------|------------------------------------------|-----------------------------------------|
| `COGNITO_USER_POOL_ID`              | `…UserPoolId`                            | `Dev-WebconsoleUserPoolId`              |
| `COGNITO_USER_POOL_CLIENT_ID`       | `…UserPoolClientId`                      | `Dev-WebconsoleUserPoolClientId`        |
| `COGNITO_USER_POOL_DOMAIN`          | `…UserPoolDomain`                        | `Dev-WebconsoleUserPoolDomain`          |
| `DYNAMODB_DEMO_TABLE`               | `…DemoTableName`                         | `Dev-WebconsoleDemoTableName`           |
| `DYNAMODB_USERS_TABLE`              | `…UsersTableName`                        | `Dev-WebconsoleUsersTableName`          |
| `DYNAMODB_USER_IDENTITIES_TABLE`    | `…UserIdentitiesTableName`               | `Dev-WebconsoleUserIdentitiesTableName` |
| `DYNAMODB_TENANTS_TABLE`            | `…TenantsTableName`                      | `Dev-WebconsoleTenantsTableName`        |
| `DYNAMODB_AGENTS_TABLE`             | `…AgentsTableName`                       | `Dev-WebconsoleAgentsTableName`         |

**Matching strategy**: prefer `exportName` (stable). Older stacks may lack it — fall back to suffix-matching `OutputKey`. When ambiguous, surface the full list and ask.

**Predictable fallback** (when stack deployed but CFN unavailable) — tables are named `twai-dev-webconsole-<kind>`:

| Env var                            | Predictable name (Dev)               |
|------------------------------------|--------------------------------------|
| `DYNAMODB_DEMO_TABLE`              | `twai-dev-webconsole-demo`           |
| `DYNAMODB_USERS_TABLE`             | `twai-dev-webconsole-users`          |
| `DYNAMODB_USER_IDENTITIES_TABLE`   | `twai-dev-webconsole-user-identities`|
| `DYNAMODB_TENANTS_TABLE`           | `twai-dev-webconsole-tenants`        |
| `DYNAMODB_AGENTS_TABLE`            | `twai-dev-webconsole-agents`         |

Verify with `aws dynamodb describe-table --table-name twai-dev-webconsole-demo` — if it exists, the others do too (same construct).

### Chat path (backend)

Constructs: `thread-table.ts`, `chat-user-pool.ts`.

| Env var (`backend/.env`)            | OutputKey            | exportName              |
|-------------------------------------|----------------------|-------------------------|
| `THREAD_TABLE_NAME`                 | `…TableName`         | `Dev-ThreadTableName`   |
| `COGNITO_IDENTITY_POOL_ID`          | `…IdentityPoolId`    | `Dev-IdentityPoolId`    |

Predictable fallback for `THREAD_TABLE_NAME`: `twai-dev-threads`.

### Agent runtimes (AgentCore)

Constructs: `agentcore-runtime.ts`, `tenant-agent.ts`.

| Env var (`backend/.env`)            | OutputKey                                              |
|-------------------------------------|--------------------------------------------------------|
| `DEMO_WEATHER_AGENT_ARN`            | `RuntimeArn` (single runtime) or `DemoWeatherRuntimeArn` |
| `MAB_BOOKING_AGENT_ARN`             | `MabBookingRuntimeArn`                                  |

ARN shape: `arn:aws:bedrock-agentcore:us-east-1:<account>:runtime/<runtime-id>` — easy to recognize. Multiple `*RuntimeArn` outputs (one per tenant-agent): match by prefix.

### Frontend (deployed backend target)

| Env var (`frontend/.env.local`)     | OutputKey                       | exportName              |
|-------------------------------------|---------------------------------|-------------------------|
| `VITE_CHAT_URL`                     | `…FunctionUrl` (append `/chat`) | `Dev-ChatFunctionUrl`   |

CFN returns the Function URL root (e.g. `https://abcd1234.lambda-url.us-east-1.on.aws/`); the env value needs `/chat` suffix.

## Multi-stage

`Prod` (rare for local dev): substitute `Prod-TwaiStack` + `Prod-` exportName prefix. Don't auto-pick when both `Dev-` and `Prod-` exist — ask.

## When output keys don't match

CDK source can change. If `describe-stacks` doesn't return a key matching the table:

1. List all outputs to the user with values — they likely recognize them.
2. Ask them to map manually for this run.
3. Flag the discrepancy — table here is stale.

**Never guess** a mapping. A wrong table name silently sends operator-path data to the wrong place.
