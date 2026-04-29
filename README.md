# TWAI — Conversational Agents on AWS

A chat platform where users talk to specialised AI agents (today: a **Weather** agent and a **Malaysia Airlines (MAB) Booking** agent) through a single web UI. The platform is the reusable part — adding a new agent means dropping an entry point in `agent/` and provisioning another runtime in `infra/`. Auth, conversation memory, thread persistence, and frontend hosting are shared.

End-to-end TypeScript. Runs entirely on AWS.

## Architecture

```mermaid
architecture-beta
    group client[Client]
    service user(internet)[User] in client

    group edge[Edge]
    service cdn(cloud)[CloudFront] in edge
    service spa(disk)[SPA Bundle in S3] in edge

    group app[Application]
    service chat(server)[Chat Lambda] in app
    service cognito(cloud)[Cognito] in app
    service threads(database)[Thread Table] in app

    group agentcore[Bedrock AgentCore]
    service weather(server)[Weather Agent] in agentcore
    service mab(server)[MAB Booking Agent] in agentcore
    service memory(database)[AgentCore Memory] in agentcore
    service llm(cloud)[Claude Sonnet 4] in agentcore

    group sec[Security]
    service secret(cloud)[Secrets Manager] in sec
    service kms(cloud)[KMS Prod Only] in sec
    service oauth(database)[OAuth Token Cache] in sec

    group ext[External APIs]
    service meteo(internet)[Open Meteo] in ext
    service mabdsp(internet)[MAB DSP] in ext

    user:R --> L:cdn
    cdn:B --> T:spa
    user:B --> T:chat
    chat:T --> B:cognito
    chat:R --> L:weather
    chat:R --> L:mab
    chat:B --> T:threads
    weather:R --> L:llm
    mab:R --> L:llm
    weather:B --> T:memory
    mab:B --> T:memory
    mab:B --> T:oauth
    mab:R --> L:secret
    weather:R --> L:meteo
    mab:R --> L:mabdsp
    memory:B --> T:kms
```

### How a chat turn flows

```mermaid
sequenceDiagram
    autonumber
    participant U as Browser (SPA)
    participant L as Chat Lambda
    participant C as Cognito
    participant A as AgentCore Runtime
    participant B as Bedrock (Claude Sonnet 4)
    participant X as External API
    participant M as AgentCore Memory
    participant T as Thread Table

    U->>L: POST /chat (threadId, runId, agentId, messages)
    L->>C: Resolve actor (JWT verify or GetId)
    C-->>L: actorId
    L->>A: AG-UI request (SigV4, forwardedProps.actorId)
    loop Reasoning + tool use
        A->>B: invoke Claude Sonnet 4
        B-->>A: response or tool_use
        opt tool call
            A->>X: tool call (Open-Meteo / MAB DSP)
            X-->>A: result
        end
    end
    A->>M: write facts (scoped by actorId)
    A-->>L: SSE event stream
    L->>T: persist run events
    L-->>U: SSE stream (rendered in chat UI)
```

## Repository layout

| Path | Purpose | Where it runs |
|------|---------|---------------|
| `frontend/` | React 19 SPA — CopilotKit chat UI, TanStack Router, Tailwind | Vite locally; S3 + CloudFront in prod |
| `backend/` | Express + CopilotKit Runtime — brokers chat to agents, persists threads | `tsx watch` locally; Lambda (Web Adapter, Function URL) in prod |
| `agent/` | Strands Agents (Weather, MAB Booking) wrapped for Bedrock AgentCore | `tsx watch` per-agent locally; AgentCore Runtime container in prod |
| `infra/` | AWS CDK app — single `TwaiStack` deployed per stage (Dev, Prod) | `cdk deploy` |
| `docker/` | Per-agent Dockerfiles consumed by AgentCore | — |
| `scripts/` | `deploy-frontend.sh`, debugging helpers | bash |
| `docs/` | Design notes (auth, persistence, thread flow) | — |

Each tier is an independent npm project — there is **no workspace root**, and tiers do not share code via a `shared/` package. Keep tier boundaries explicit.

## Tech stack

- **Language / runtime**: TypeScript on Node **24**
- **AI**: AWS Bedrock (Claude Sonnet 4), Strands Agents SDK, AgentCore Memory, CopilotKit
- **AWS**: Lambda (ARM64, Lambda Web Adapter), DynamoDB, Cognito (User Pool + Identity Pool), CloudFront, S3, Bedrock AgentCore, Secrets Manager, KMS
- **Build / test**: Vite, esbuild, vitest
- **IaC**: AWS CDK v2

## Local development

Prerequisites: Node 24 (`nvm use 24`), Docker (for agent image builds), AWS credentials configured for account `309789829970` (`us-east-1`).

```bash
# install (per tier)
( cd frontend && npm install )
( cd backend  && npm install )
( cd agent    && npm install )
( cd infra    && npm install )

# run (4 terminals)
( cd agent    && npm run dev:weatherAgent )      # :8080
( cd agent    && npm run dev:mabbookingAgent )   # :8081
( cd backend  && npm run dev )                   # :3000  — SQLite-backed threads in backend/.data/
( cd frontend && npm run dev )                   # :3000  — open this
```

The backend writes thread state to `backend/.data/copilot-threads.db` locally (no DynamoDB needed) and points at the local agent ports unless `WEATHER_AGENT_URL` / `MABBOOKING_AGENT_URL` are set.

## Deploy

The CDK stack provisions everything in the diagram. Frontend assets are deployed separately — UI-only changes do **not** need a CDK redeploy.

```bash
# Set AWS profile for the target account (309789829970, us-east-1)
export AWS_PROFILE=<your-profile>

# 1. Infrastructure
( cd infra && npx cdk deploy Dev/TwaiStack )    # or Prod/TwaiStack

# 2. Frontend (reads CFN outputs to bake VITE_CHAT_URL into the bundle, syncs to S3, invalidates CloudFront)
./scripts/deploy-frontend.sh Dev
```

Tear-down (Dev only — Prod resources have retain policies):

```bash
( cd infra && npx cdk destroy Dev/TwaiStack )
```

## Conventions

- **Node 24** is required — `tsx`, `esbuild`, and the Lambda runtime all assume it. `nvm use 24` before any `npm` command.
- **Service layer is the API for tools**: tools call the service layer, never the repo layer directly. Service functions are explicit named declarations (no `export const x = repo.x` re-exports).
- **Tests**: `npm test` in any tier (vitest). No e2e suite yet.
- **Lint / typecheck**: `npm run lint` and `npm run typecheck` (where defined). Run before opening a PR.
- **Stages**: every CDK construct is parameterised on `Dev` / `Prod`. Prod gets a customer-managed KMS key, PITR on DynamoDB, and `RETAIN` removal policies; Dev does not.

## Further reading

Deeper design notes live in [`docs/`](./docs):

- [`cognito-auth-plan.md`](./docs/cognito-auth-plan.md) — actor resolution (anonymous vs authenticated)
- [`persistency-layer.md`](./docs/persistency-layer.md) — thread / run storage model
- [`thread-flow.md`](./docs/thread-flow.md) — event streaming and resume semantics
