---
name: get-started
description: Bring the TWAI agent-dev stack up locally for a first-time developer. Probes Node 24 + version manager + existing .env files + node_modules + Docker, runs a short interview to capture scope (chat path / operator path / both / single tier), AWS profile + account + region (free-text, default `default`), agents, and SQLite vs DynamoDB, then writes per-tier .env files from `.env.example`, validates with `aws sts get-caller-identity`, runs `npm install`, and prints copy-paste terminal blocks using this repo's inline-env pattern (`AWS_PROFILE=… AWS_ACCOUNT_ID=… AWS_REGION=… npm run dev`). Use this skill whenever the user has just cloned the repo, asks "how do I run this", asks about local dev / .env / AWS profiles / Node 24 / nvm / Bedrock AgentCore / Cognito, asks which terminals to open, asks how to bring up frontend/backend/agent/webconsole/infra, or hits a first-run error like "AWS credentials" / "command not found: tsx" / "ECONNREFUSED 127.0.0.1:808" — even without the word "onboarding".
---

# TWAI agent-dev get-started

Fresh clone → running stack in **five steps**: probe → interview → bootstrap → run/handoff → verify.

Five-tier monorepo, **no workspace root**. Each tier has its own `package.json`, `node_modules`, `.env`. Chat path and operator path are independent runtime trees — most devs only need one. Narrow scope first.

## Tiers

| Tier         | Runtime              | Port           | Needs AWS at dev time?                                            |
|--------------|----------------------|----------------|-------------------------------------------------------------------|
| `agent/`     | `tsx watch`          | 8080 (weather), 8081 (mab-booking) | Yes — Bedrock + per-agent upstreams           |
| `backend/`   | `tsx watch`          | 3400           | Only if `RUNNER_TYPE=dynamodb` or chat targets real AgentCore ARNs |
| `frontend/`  | Vite dev             | 3000           | No (just `VITE_CHAT_URL`)                                          |
| `webconsole/`| TanStack Start (Vite)| 3009           | Yes — real Cognito User Pool (from `cdk deploy`)                   |
| `infra/`     | CDK (no server)      | —              | Yes — `cdk deploy` writes outputs every other tier consumes        |

> `AGENTS.md` has stale ports — the table above (from `.env.example`/`package.json`) is authoritative.

## Two paths

```
Chat path (end-user UI)            Operator path (admin)
frontend → backend → agent/*       webconsole → DynamoDB + Cognito
:3000     :3400     :808x          :3009            (requires deployed pool)
```

Chat path can run **fully local** (`RUNNER_TYPE=sqlite` + local agent URL + stub Bedrock creds). Operator path **cannot** — block on real Cognito values if user picks "webconsole only" without a deploy.

## Key facts

- **Node 24** required (Vite ≥ 8 refuses Node 20). Probe `node --version` first — don't assume `nvm`; could be `fnm`/`volta`/`mise`/`asdf`/system.
- **Inline-env command pattern** (project idiom): `AWS_PROFILE=<p> AWS_ACCOUNT_ID=<a> AWS_REGION=us-east-1 npm run dev`. Never `export` at shell level — wrong export bleeds into unrelated terminals.
- **AWS profile precedence** (highest first): inline env → shell `AWS_PROFILE` → `~/.aws/credentials [default]` → `~/.aws/config [default]`. Default may point at the wrong account — confirm with `aws sts get-caller-identity`.
- **`AWS_ACCOUNT_ID=000000000000`** in `.env.example` is a placeholder. Replace it — SDK calls fail opaquely otherwise.
- **Two runtimes**: host (`npm run dev` per tier, default, faster HMR on macOS) or Docker (`docker-compose.dev.yml`, no host Node needed, slower HMR on macOS). Compose files already exist — don't generate them. See `references/docker.md`.

## Run policy

**One-shot/detached commands return → OK to run. Foreground watchers don't return → print only.**

| OK to run                                                       | Never run                                       |
|-----------------------------------------------------------------|-------------------------------------------------|
| `node/aws/docker --version`, `aws sts`, `aws sso login`         | `npm run dev`, `npm run dev:*`, `vite dev`, `tsx watch` |
| `aws cloudformation describe-stacks`, `aws dynamodb describe-table` | `cdk deploy`, `cdk watch`                   |
| `npm install`, `openssl rand -hex 32`                           | `docker compose up` **without `-d`**            |
| `docker compose … up -d --build`, `ps`, `logs --tail N`, `down`, `restart` | `docker compose logs -f`                |
| `curl -fsS … /health` probes, `ls/cat/git/grep`                 | any other foreground watcher                    |

Announce in one sentence before `up -d` — the user needs to know things are starting in the background before health checks are meaningful.

---

## Step 1 — Probe

```bash
node --version 2>&1
which nvm fnm volta mise asdf 2>/dev/null
ls agent/.env backend/.env frontend/.env.local webconsole/.env infra/.env 2>/dev/null
for d in agent backend frontend webconsole infra; do
  [ -d "$d/node_modules" ] && echo "$d: installed" || echo "$d: missing node_modules"
done
docker --version 2>/dev/null || echo "no docker"
```

**Never** read `~/.aws/*` autonomously. Profile comes from the user's free-text answer in Step 2B and is validated by `aws sts get-caller-identity --profile <name>`.

**Interpret**:

| Probe result               | Action                                                                      |
|----------------------------|-----------------------------------------------------------------------------|
| Wrong Node version         | Direct the user to **their** version manager. If `which nvm` is empty, say so explicitly — don't run `nvm use 24` blindly. |
| `.env` already exists      | Ask keep / overwrite / merge per file. Never silently overwrite.            |
| Missing `node_modules`     | Queue `npm install` for Step 3.                                             |
| No Docker                  | Fine — only relevant if user picks Docker runtime in Step 2A.5.             |

## Step 2 — Interview

Group questions per `AskUserQuestion` call. Skip a group if the user said "all defaults" up front. Lead with **scope** — it gates everything else.

| Group | Captures | Notes |
|-------|----------|-------|
| **A. Scope** | Chat / Operator / Full stack / Single tier | If Operator or Full and no `infra/cdk.out/` / no Cognito pool ID: flag it now, ask if they have a deployed pool or need `cdk deploy` first. Don't run `cdk deploy`. |
| **A.5. Runtime** | Host (default) / Docker | Docker → probe `docker --version`; if missing, ask to install or fall back to host. Skip Step 1's version-manager probe if Docker is chosen. |
| **B. AWS** | `AWS_PROFILE`, `AWS_ACCOUNT_ID`, `AWS_REGION` | **Always ask** via `AskUserQuestion` — memory pre-fills the default, the question itself is non-skippable. Resolve `AWS_ACCOUNT_ID` from `aws sts get-caller-identity --profile <p>` and present for confirmation. Default region `us-east-1`. |
| **C. Agents** (if scope includes `agent/`) | `demo/weather` (8080) / `mab/booking` (8081) / both | MAB needs 3 secrets (`MAB_APIM_SUBSCRIPTION_KEY`, `MAB_OAUTH_CLIENT_ID`, `MAB_OAUTH_CLIENT_SECRET`). Without them the agent boots but every tool call 401s. Recommend `demo/weather` only if absent. |
| **D. Backend** (if scope includes `backend/`) | `RUNNER_TYPE`, agent target | `sqlite` (default, no AWS) or `dynamodb` (needs `twai-dev-threads` table). Target = local URL (default for first-run) or AgentCore ARN. |
| **E. Webconsole** (if scope includes `webconsole/`) | Cognito IDs + table names | From `Dev-TwaiStack` CFN outputs — see `references/cdk-outputs.md`. If not deployed, **stop** — webconsole local dev is blocked. `SESSION_COOKIE_SECRET` generated locally via `openssl rand -hex 32`. |
| **F. Version manager** | nvm / fnm / volta / mise / asdf / system | Used as the first line of each terminal block in Step 4. Unknown → emit `# ensure Node 24 is active` comment. |

On `sts get-caller-identity` failure:

| Error                              | Action                                                                 |
|------------------------------------|------------------------------------------------------------------------|
| token expired / SSO session invalid | Offer `aws sso login --profile <p>` (OK to run; returns after browser). |
| Profile not in `~/.aws/config`     | Re-ask; offer to skip AWS validation (only safe for sqlite-only chat). |
| Other                              | Print raw error, ask user how to proceed. Don't paper over.            |

## Step 3 — Bootstrap

Run only for tiers in scope. Per-tier env field map: **`references/tiers.md`**.

### Env var buckets

| Bucket | Source | Examples |
|--------|--------|----------|
| **D** Default | Use `.env.example` value, no question | `AWS_REGION`, `PORT`, `RUNNER_TYPE` defaults, OTEL URLs |
| **A** Ask | `AskUserQuestion` with `.env.example` default | `AWS_ACCOUNT_ID`, `RUNNER_TYPE`, `ACTOR_RESOLVER`, custom ports |
| **AWS** Resolve | `aws cloudformation describe-stacks` (see `references/cdk-outputs.md`). Show key+value, ask for confirm. Fall back to **A** on failure. | `COGNITO_USER_POOL_*`, `DYNAMODB_*_TABLE`, `*_AGENT_ARN`, `THREAD_TABLE_NAME` |
| **S** Secret | Write empty `KEY=`. List in 3.4 handoff. **Never ask user to paste in chat.** | `MAB_APIM_SUBSCRIPTION_KEY`, `MAB_OAUTH_*` |
| **(auto)** | Skill computes locally and writes | `SESSION_COOKIE_SECRET` (`openssl rand -hex 32`) |

### 3.1 Write `.env` files (per tier)

1. If `<tier>/.env` doesn't exist: `cp <tier>/.env.example <tier>/.env` (frontend uses `.env.local`).
2. If the tier has any **AWS**-bucket vars: run the CFN probe and parse outputs into a key→value map.
3. Per var: handle by bucket. Use **targeted `Edit`** — don't regenerate; edits survive template updates.
4. Replace `AWS_ACCOUNT_ID=000000000000` with the real ID from Step 2B.
5. `git diff <tier>/.env` so the user sees what changed.

Special: `frontend/.env.local` (not `.env`); `webconsole/.env` has no `SESSION_COOKIE_SECRET` default — generate one; write `agent/.env` even though many vars are inline — keeps Zod boot-time validator happy.

### 3.2 Validate AWS profile (skip for sqlite-only chat-path)

```bash
AWS_PROFILE=<profile> aws sts get-caller-identity
```

Confirm `Account` matches Step 2B. Mismatch → fix profile or account before continuing.

### 3.3 Install deps (parallel safe)

```bash
( cd agent && npm install ) ; ( cd backend && npm install ) ; ( cd frontend && npm install ) ; ( cd webconsole && npm install ) ; ( cd infra && npm install )
```

`backend/`'s `better-sqlite3` pulls a node-gyp compile — on macOS Sonoma+ may need Xcode CLT (`xcode-select --install`). See `references/troubleshooting.md`.

### 3.4 Secret handoff

Print a single block: every **S**-bucket var left empty, the `.env` it lives in, and where to find it (Secrets Manager → runbook → teammate). The skill never sees these — the user opens the `.env` and fills directly. Example:

```
agent/.env (fill these before running the MAB agent terminal):
  MAB_APIM_SUBSCRIPTION_KEY=        # APIM key for MAB DSP
  MAB_OAUTH_CLIENT_ID=
  MAB_OAUTH_CLIENT_SECRET=

Find them in: AWS Secrets Manager (`mab-booking/*` / `twai/mab/*`),
the MAB integration runbook, or a teammate.
```

If a tier in scope has unfilled secrets, add a **Step 5 checkbox** ("fill MAB_* in `agent/.env` before starting MAB terminal"). If no secrets are needed (e.g. weather-only chat), skip this step entirely.

## Step 4 — Run / handoff

Per-scope copy-paste sequences: **`references/command-recipes.md`**.

### Host runtime — print, don't run

Template per terminal:

```bash
# Terminal N — <what this is>
cd <tier>/
<NODE>                                          # nvm/fnm/mise/volta/asdf use 24
AWS_PROFILE=<P> AWS_ACCOUNT_ID=<A> AWS_REGION=<R> npm run dev:<entry>
```

Don't `export AWS_PROFILE=…` shell-wide — wrong export bleeds into unrelated terminals.

Move to Step 5 once you've printed all blocks. You can't observe when the user starts each terminal.

### Docker runtime — run detached, then verify

1. SSO refresh if applicable: `AWS_PROFILE=<P> aws sso login`.
2. Bring up the chosen profile (announce: "Building images and starting containers in background. First backend build ~2–3 min due to `better-sqlite3` native compile."):
   ```bash
   AWS_PROFILE=<P> AWS_REGION=<R> docker compose -f docker-compose.dev.yml --profile <p> up -d --build
   ```
   Profiles: `(default)` chat + weather, `mab` adds MAB, `operator` adds webconsole, `full` everything.
3. `docker compose -f docker-compose.dev.yml ps` — every service `Up` or `Up (healthy)`.
4. If a service is `Restarting`/`Exited`: `docker compose -f docker-compose.dev.yml logs <svc> --tail 50`. Fixable (wrong env)? Edit + `restart <svc>`. Unfixable (missing secret, undeployed CFN)? Tell the user.
5. Health-check the URLs that should be live (see Step 5).
6. Print, don't run, the follow-logs command: `docker compose -f docker-compose.dev.yml logs -f <svc>`.

## Step 5 — Verify

```bash
# Chat path
curl -fsS --max-time 5 http://localhost:8080/health  && echo " weather OK"
curl -fsS --max-time 5 http://localhost:8081/health  && echo " mab OK"        # only if mab in scope
curl -fsS --max-time 5 http://localhost:3400/healthz && echo " backend OK"
# Frontend: open http://localhost:3000

# Operator path
# Webconsole: open http://localhost:3009 — should 302 to Cognito Hosted UI
```

Curl failure interpretation:

| Result               | Likely cause                                                                             |
|----------------------|------------------------------------------------------------------------------------------|
| Connection refused   | Tier not started, or bound to a different port (check terminal output).                  |
| 4xx                  | Auth (AWS creds / Cognito). See `references/troubleshooting.md`.                          |
| 5xx `ResourceNotFoundException` | DynamoDB table missing in this account. Switch to `sqlite` or `cdk deploy` first. |

---

## Hard rules

- **Never run foreground watchers** (`npm run dev`, `vite dev`, `tsx watch`, `cdk deploy/watch`, `docker compose up` without `-d`, `docker compose logs -f`). Print them; the user pastes.
- **Never read `~/.aws/*`** autonomously. Profile is free-text + `sts` validation.
- **Never assume from memory.** Memory pre-fills `AskUserQuestion` defaults; the question is still asked.
- **Never overwrite an existing `.env` / `.env.local` / `.env.development`** without ask — they may contain real secrets. Use targeted `Edit`.
- **Never paste an account ID into `.env`** without `sts get-caller-identity` confirmation. The `000000000000` placeholder is silent but fatal at runtime.
- **Never point webconsole at fake Cognito values** to "make it run locally" — it boot-loops on the first auth round-trip.
- **Never modify repo-level artifacts** as part of onboarding: `docker-compose.dev.yml`, `Dockerfile.dev` files, `agent/docker/*.Dockerfile` (AgentCore production builds), `*.example` files, `infra/cdk.json`. If they're wrong, raise as a repo gap and stop — don't invent.
- **Never paste a CFN output into `.env`** without showing OutputKey + value and getting confirmation. Silent resolution masks wrong-stage / wrong-account bugs.
- **Never paste secrets in chat** — API keys, OAuth credentials, etc. Write empty `KEY=`, list in 3.4 handoff. Decline unsolicited offers. Don't read Secrets Manager on the user's behalf either — **print** the shell command for them to run. (Locally-generated randomness like `openssl rand -hex 32` for `SESSION_COOKIE_SECRET` is fine — it never existed before this run.)

## Reference files

Load only when relevant — don't read up front.

| File | When to load |
|------|--------------|
| `references/tiers.md`            | Writing any `.env` — per-tier env table, defaults, failure modes |
| `references/aws-setup.md`        | `sts` errors, SSO, account-mismatch detection                    |
| `references/command-recipes.md`  | Step 4 — copy-paste terminal sequences per scope                 |
| `references/cdk-outputs.md`      | Any **AWS**-bucket var — OutputKey → env var mapping             |
| `references/troubleshooting.md`  | Symptom → cause → fix for first-run failures                     |
| `references/docker.md`           | Docker runtime — creds bind mount, profiles, HMR caveats         |
