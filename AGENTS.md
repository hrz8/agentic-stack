# AGENTS.md

This monorepo holds six independent npm projects that together deliver the
TWAI platform:

| Project       | Role                                                                  | Default port |
|---------------|-----------------------------------------------------------------------|--------------|
| `frontend/`   | React 19 SPA — the end-user chat surface (CopilotKit + TanStack).     | `3000`       |
| `backend/`    | Express CopilotKit Runtime — proxies the SPA to AgentCore.            | `3400` (LWA: `3000`) |
| `agent/`      | Strands Agents (weather, mab-booking, …) deployed to AgentCore.       | `8080–`      |
| `webconsole/` | TanStack Start app — Operator surface for Tenant + Agent management.  | `3009`       |
| `website/`    | Astro 6 marketing / landing-page site (S3 + CloudFront, manual deploy). | `4321`     |
| `infra/`      | CDK (TypeScript). Provisions every AWS resource the above consume.    | —            |

There is **no workspace root**; each project has its own `package.json`,
`node_modules`, and lockfile. Cross-project sharing happens via CFN outputs
(infra) or HTTP boundaries (everything else).

## Prerequisites

- Node **24** — every `npm` invocation expects it. Use `nvm use 24` before
  any command. Vite ≥ 8 refuses Node 20.
- An AWS profile pointed at the TWAI account in `us-east-1`. SSO-login it
  before `cdk` / `aws` commands. The default profile is not assumed.

## Local dev (5 terminals)

```bash
nvm use 24

# Terminal 1 — weather agent (Strands, local)
(cd agent      && npm run dev:weatherAgent)     # :8080

# Terminal 2 — mab-booking agent
(cd agent      && npm run dev:mabbookingAgent)  # :8081

# Terminal 3 — backend (Express + CopilotKit Runtime)
(cd backend    && npm run dev)                  # :3000

# Terminal 4 — frontend (Vite dev)
(cd frontend   && npm run dev)                  # :3000 (auto-opens)

# Terminal 5 — webconsole (TanStack Start)
(cd webconsole && npm run dev)                  # :3009
```

`frontend/` and `backend/` both default to `:3000` because they run in
different terminals; the frontend dev server proxies to the backend over
the public HTTP boundary, so they never collide.

## Verified commands

| Command            | frontend | backend | agent | webconsole | infra |
|--------------------|----------|---------|-------|------------|-------|
| `npm run lint`     | —        | ✅       | ✅    | ✅         | ✅    |
| `npm run typecheck`| —        | ✅       | —     | ✅         | —     |
| `npm test`         | ✅       | ✅       | ✅    | ✅         | ✅    |

(`—` means the script is not wired; the tier has no CI gate for it.)

## Architecture

The platform serves two distinct audiences with independent runtime paths.
Each tier owns its own deploy unit; tiers communicate only over HTTP
boundaries or CFN outputs.

**Chat path** — end users interact with agents:

```
React 19 SPA   →   Express (CopilotKit Runtime)   →   Strands Agent
   frontend           backend (LWA in prod)              AgentCore
```

- `threadId` identifies the AgentCore microVM the request is routed to.
- `actorId` identifies the memory data scope inside that microVM.
  These two are independent — multiple threads can share one actor.

**Operator path** — internal/tenant staff manage tenants, agents, KBs:

```
TanStack Start (SSR)  →   Lambda (Nitro aws-lambda)
   webconsole              behind CloudFront + OAC
```

- Separate Cognito pool from the chat path (different audience, different
  signup/MFA/password policy).

## Conventions

- **Service layer is the API for tools.** Tools call services, never the
  repository layer directly. Service functions are explicit named
  declarations — no `export const x = repo.x` re-exports.
- **Repository pattern for persistence.** All DB access goes through a
  repository interface so the storage backend can swap without touching
  call sites. `DB_DIALECT` env var selects the impl at boot where applicable.
- **CDK stage params:** `Dev` | `Prod` (per construct, never derived from
  `process.env.STAGE` inside the construct).
- **Audience vocabulary.** "End user" = chat-path consumer (anonymous-first).
  "Operator" = webconsole user (always-signed-in). Keep these terms in code,
  types, and UI copy; don't conflate.
