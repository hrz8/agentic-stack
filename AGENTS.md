# AGENTS.md

## Commands

```bash
# Requires Node 24: nvm use 24

# 4 terminal dev setup
(cd agent    && npm run dev:weatherAgent)     # :8080
(cd agent    && npm run dev:mabbookingAgent)    # :8081
(cd backend  && npm run dev)                   # :3000
(cd frontend && npm run dev)                 # :3000 (open)
```

## Verified commands

- `npm run lint` — agent, backend (not frontend)
- `npm run typecheck` — backend only
- `npm test` — vitest in all tiers

## Architecture

- **No workspace**: 4 independent npm projects in `frontend/`, `backend/`, `agent/`, `infra/`
- **Stack**: React 19 SPA → Express (CopilotKit Runtime) → Strands Agents → AWS Bedrock AgentCore
- **Thread scoping**: `threadId` = microVM routing, `actorId` = memory data scope

## Conventions

- Service layer is the API for tools (never repo layer directly)
- CDK params: `Dev` | `Prod` (per construct)
- AWS profile: `000000000000`, region `us-east-1`
