# Tiers reference

Per-tier env-var map. Read only the section for each tier in scope.

`.env.example` is canonical — this file restates with semantics + failure modes.

**Bucket markers** (from SKILL.md Step 3.1):

| Marker | Meaning |
|--------|---------|
| **D**       | Use `.env.example` default. No question. |
| **A**       | `AskUserQuestion`, default from `.env.example`. |
| **AWS**     | Resolve from `Dev-TwaiStack` CFN outputs (see `cdk-outputs.md`). Fall back to **A** on failure; always confirm before writing. |
| **S**       | **Secret**. Write empty `KEY=`, list in 3.4 handoff. Never paste in chat. |
| **(auto)**  | Skill computes locally (e.g. `openssl rand`) and writes directly. |

---

## `agent/`

Strands Agents wrapped as HTTP/AG-UI. Each entry is its own process. Both call Bedrock for the LLM (Claude Sonnet 4) — need AWS.

| Agent ID         | Script                            | Port | Dev command (from `agent/`)        |
|------------------|-----------------------------------|------|------------------------------------|
| `demo/weather`   | `src/entries/demoWeatherHttp.ts`  | 8080 | `npm run dev:demo:weather`         |
| `mab/booking`    | `src/entries/mabBookingHttp.ts`   | 8081 | `npm run dev:mab:booking`          |

Both use `tsx watch` — hot-reload on source change.

**`agent/.env`**:

| Var                          | Bucket | Default                            | Notes |
|------------------------------|--------|------------------------------------|-------|
| `AGENT_ID`                   | A      | `demo/weather`                     | Selects Zod schema. **Must match the entry being run.** |
| `AWS_REGION`                 | D      | `us-east-1`                        | Bedrock region (Claude is in `us-east-1`/`us-west-2`). |
| `AWS_ACCOUNT_ID`             | A      | from Step 2B                       | Replace the `000000000000` placeholder. |
| `AGENT_MODE`                 | D      | `agui`                             | `agui` (default, used by backend) or `http` (direct HTTP debugging). |
| `MEMORY_ID`                  | AWS/D  | empty                              | AgentCore Memory ID. Empty = no memory. Local dev: leave empty. |
| `OTEL_EXPORTER_OTLP_ENDPOINT`| D      | `http://localhost:4318`            | Harmless if no collector running. |
| `OTEL_SERVICE_NAME`          | D      | `agent`                            | — |

**Weather-specific** (`AGENT_ID=demo/weather`) — all **D**, no auth, works out of the box:

`WEATHER_GEOCODING_BASE_URL`, `WEATHER_FORECAST_BASE_URL`, `WEATHER_ZIP_BASE_URL`.

**MAB-specific** (`AGENT_ID=mab/booking`):

| Var                          | Bucket | Notes |
|------------------------------|--------|-------|
| `MAB_BOOKING_BASE_URL`, `MAB_CHECKIN_BASE_URL`, `MAB_BOOKING_API_VERSION`, `MAB_CHECKIN_API_VERSION` | D | DSP endpoint defaults. |
| `MAB_APIM_SUBSCRIPTION_KEY`  | **S**  | **Required.** Skill writes empty. |
| `MAB_OAUTH_CLIENT_ID`        | **S**  | **Required.** |
| `MAB_OAUTH_CLIENT_SECRET`    | **S**  | **Required.** |
| `MAB_OAUTH_TOKEN_URL`        | D      | DSP OAuth token endpoint. |
| `MAB_TOKEN_STORE`            | A      | `memory` (local) or `dynamodb` (multi-replica). |
| `MAB_OAUTH_TOKEN_TABLE`      | AWS    | Only when `MAB_TOKEN_STORE=dynamodb`. |
| `MAB_BOOKING_PAYMENT_URL`    | D      | Template with `{orderId}`, `{lastName}`. |

Without MAB secrets, agent boots but every tool call 401s — recommend `demo/weather` for first-run.

**Verify**: `curl http://localhost:808x/health` → 200 after ~3–5s.

---

## `backend/`

Express + CopilotKit Runtime. Brokers chat from frontend to agents. Threads in SQLite (local) or DynamoDB (deployed).

**Dev**: `npm run dev` (`tsx watch src/index.ts`). **Port 3400** (not 3000 — `AGENTS.md` is wrong; trust `.env.example`).

**`backend/.env`**:

| Var                       | Bucket | Local-dev value                            | Notes |
|---------------------------|--------|--------------------------------------------|-------|
| `AWS_REGION`              | D      | `us-east-1`                                | — |
| `AWS_ACCOUNT_ID`          | A      | from Step 2B                               | — |
| `RUN_IN_LAMBDA`           | D      | `false`                                    | `true` only when deployed. |
| `PORT`                    | A      | `3400`                                     | Change only on conflict. |
| `RUNNER_TYPE`             | A      | `sqlite` (local) / `dynamodb` (deployed)   | See below. |
| `SQLITE_DB_PATH`          | D      | `.data/copilot-threads.db`                 | Only when `sqlite`. Auto-created. |
| `THREAD_TABLE_NAME`       | AWS    | resolve `Dev-ThreadTableName` (fallback `twai-dev-threads`) | Only when `dynamodb`. |
| `DEMO_WEATHER_AGENT_URL`  | D      | `http://127.0.0.1:8080/invocations`        | Comment out when using ARN. |
| `DEMO_WEATHER_AGENT_ARN`  | AWS    | resolve `Dev-DemoWeatherRuntimeArn`        | URL takes precedence if both set. |
| `MAB_BOOKING_AGENT_URL`   | D      | `http://127.0.0.1:8081/invocations`        | Same pattern. |
| `MAB_BOOKING_AGENT_ARN`   | AWS    | resolve `Dev-MabBookingRuntimeArn`         | Same pattern. |
| `ACTOR_RESOLVER`          | A      | `header` (local) / `cognito` (prod)        | `header` reads `X-Actor-Id`; `cognito` does JWT → identity-pool round-trip. |
| `COGNITO_IDENTITY_POOL_ID`| AWS    | resolve `Dev-IdentityPoolId`               | Only when `ACTOR_RESOLVER=cognito`. |

**`RUNNER_TYPE` decision**:

- `sqlite`: zero AWS dependency, threads on disk in `backend/.data/`. **Recommended for first-run.** Dev-only.
- `dynamodb`: needs `twai-dev-threads` table created by `cdk deploy`. Use `sqlite` until you've deployed.

**`*_AGENT_URL` vs `*_AGENT_ARN`**: backend prefers `URL` when both set. Local dev: keep `URL` uncommented, `ARN` commented.

**Verify**: `curl http://localhost:3400/healthz` → 200. `curl http://localhost:3400/chat` 4xx on GET (POST-only, expected).

---

## `frontend/`

React 19 SPA. Almost no per-dev config.

**Dev**: `npm run dev` (from `frontend/`). Port 3000.

**`.env.local`** (Vite convention, gitignored):

| Var              | Bucket | Value                                  |
|------------------|--------|----------------------------------------|
| `VITE_CHAT_URL`  | A/AWS  | `http://localhost:3400/chat` (local) or `<Dev-ChatFunctionUrl>/chat` (deployed backend) |

**Verify**: open `http://localhost:3000` — chat UI loads, network panel shows requests to `VITE_CHAT_URL`.

---

## `webconsole/`

TanStack Start app for tenant + agent management. Operator surface, distinct from chat path. **Requires a real Cognito User Pool — no fully-local mode.**

**Dev**: `npm run dev` (from `webconsole/`). Port 3009.

**`webconsole/.env`**:

| Var                              | Bucket    | Notes |
|----------------------------------|-----------|-------|
| `AUTH_PROVIDER`                  | D         | `cognito`. Other providers planned. |
| `COGNITO_USER_POOL_ID`           | AWS       | `Dev-WebconsoleUserPoolId`. **Required.** |
| `COGNITO_USER_POOL_CLIENT_ID`    | AWS       | `Dev-WebconsoleUserPoolClientId`. **Required.** |
| `COGNITO_USER_POOL_DOMAIN`       | AWS       | `Dev-WebconsoleUserPoolDomain`. **Required.** |
| `COGNITO_CALLBACK_URL`           | D         | `http://localhost:3009/auth/callback`. Must also be registered on the User Pool client. |
| `COGNITO_LOGOUT_URL`             | D         | `http://localhost:3009/`. Same. |
| `SESSION_COOKIE_SECRET`          | **(auto)**| `openssl rand -hex 32`. Don't reuse across environments. |
| `DB_DIALECT`                     | D         | `dynamodb`. Postgres planned. |
| `DYNAMODB_DEMO_TABLE`            | AWS       | `Dev-WebconsoleDemoTableName` (fallback `twai-dev-webconsole-demo`). |
| `DYNAMODB_USERS_TABLE`           | AWS       | `Dev-WebconsoleUsersTableName` (fallback `twai-dev-webconsole-users`). |
| `DYNAMODB_USER_IDENTITIES_TABLE` | AWS       | `Dev-WebconsoleUserIdentitiesTableName` (fallback `twai-dev-webconsole-user-identities`). |
| `DYNAMODB_TENANTS_TABLE`         | AWS       | `Dev-WebconsoleTenantsTableName` (fallback `twai-dev-webconsole-tenants`). |
| `DYNAMODB_AGENTS_TABLE`          | AWS       | `Dev-WebconsoleAgentsTableName` (fallback `twai-dev-webconsole-agents`). |

**Reading Cognito + table values**:

```bash
AWS_PROFILE=<P> aws cloudformation describe-stacks \
  --stack-name Dev-TwaiStack --query 'Stacks[0].Outputs' --output table
# Or, post-deploy:  ( cd infra && npx cdk deploy Dev/TwaiStack -O outputs.json ) ; cat infra/outputs.json
```

**Callback URL must be registered** on the User Pool client. Otherwise OAuth → `redirect_mismatch`. Fix: AWS console → Cognito → User Pools → App integration → App client → Edit Hosted UI → add `http://localhost:3009/auth/callback` + `http://localhost:3009/`.

**Verify**: open `http://localhost:3009` → 302 to Cognito Hosted UI → sign in → lands at `http://localhost:3009/console`.

---

## `infra/`

AWS CDK app. Provisions every AWS resource other tiers consume. **No dev server** — only `cdk` commands.

```bash
AWS_PROFILE=<P> AWS_ACCOUNT_ID=<A> AWS_REGION=us-east-1 npx cdk synth  Dev/TwaiStack
AWS_PROFILE=<P> AWS_ACCOUNT_ID=<A> AWS_REGION=us-east-1 npx cdk diff   Dev/TwaiStack
AWS_PROFILE=<P> AWS_ACCOUNT_ID=<A> AWS_REGION=us-east-1 npx cdk deploy Dev/TwaiStack
```

**Never run `cdk deploy` from the skill** — real money, ~10+ min, foreground. Print and let the user run it.

**`infra/.env`** (read by `bin/infra.ts` via `dotenv`):

| Var               | Value          |
|-------------------|----------------|
| `AWS_REGION`      | `us-east-1`    |
| `AWS_ACCOUNT_ID`  | your account   |

**Verify**: `npx cdk synth Dev/TwaiStack` exits 0 + writes `cdk.out/`.
