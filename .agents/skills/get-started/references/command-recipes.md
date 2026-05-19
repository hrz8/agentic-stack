# Command recipes

Copy-paste sequences per (scope × runtime). Substitute the user's actual values.

Placeholders:

| Token   | Meaning                                                |
|---------|--------------------------------------------------------|
| `<P>`   | `AWS_PROFILE`                                          |
| `<A>`   | `AWS_ACCOUNT_ID` (12 digits, matches the profile)      |
| `<R>`   | `AWS_REGION` (this project: `us-east-1`)               |
| `<NODE>`| User's "make Node 24 active" line (host runtime only)  |

Two runtime families:

- **Host** — `npm run dev` per tier. Default; fastest HMR on macOS. **Print only** — every `npm run dev` is a foreground watcher that locks the session.
- **Docker** — `docker compose … up -d --build` brings up the chosen profile, detached. AWS creds bind-mounted from `~/.aws`. **Skill runs these directly** — `up -d`, `ps`, `logs --tail`, `curl` are one-shot/detached. Only `logs -f` is foreground; print for the user.

All host blocks assume `cwd` = repo root.

---

## Host runtime

### Per-terminal template

```bash
# Terminal N — <name>
cd <tier>/
<NODE>
AWS_PROFILE=<P> AWS_ACCOUNT_ID=<A> AWS_REGION=<R> npm run <script>
```

For tiers that don't need AWS at dev time (frontend, backend with `RUNNER_TYPE=sqlite` + local agent URL), the AWS prefix is harmless but optional.

### Scope → terminals matrix

| Scope                                | Terminals                                                                                                   |
|--------------------------------------|-------------------------------------------------------------------------------------------------------------|
| **Chat path, weather only, SQLite**  | `agent/` + `npm run dev:demo:weather` (8080), `backend/` + `npm run dev` (3400), `frontend/` + `npm run dev` (3000) |
| **Chat path, both agents, SQLite**   | + `agent/` + `npm run dev:mab:booking` (8081)                                                              |
| **Chat path, DynamoDB + AgentCore**  | `backend/` + `npm run dev`, `frontend/` + `npm run dev`. **No local agent terminals** — backend hits AgentCore over SigV4. |
| **Operator path**                    | `webconsole/` + `npm run dev` (3009)                                                                         |
| **Full stack**                        | Chat (both agents) + Operator                                                                                |
| **Single tier**                       | Just that tier's terminal.                                                                                   |

### Scope-specific prep

| Scope                                | One-time `.env` adjustments (before starting terminals)                                                       |
|--------------------------------------|---------------------------------------------------------------------------------------------------------------|
| Chat, weather only, SQLite           | `backend/.env`: `RUNNER_TYPE=sqlite`, `DEMO_WEATHER_AGENT_URL=http://127.0.0.1:8080/invocations`. `frontend/.env.local`: `VITE_CHAT_URL=http://localhost:3400/chat`. |
| Chat, both agents, SQLite            | + `backend/.env`: also set `MAB_BOOKING_AGENT_URL=http://127.0.0.1:8081/invocations`. + MAB secrets in `agent/.env` (handed off in 3.4). |
| Chat, DynamoDB + AgentCore           | `backend/.env`: `RUNNER_TYPE=dynamodb`, `THREAD_TABLE_NAME=twai-dev-threads`, set `*_AGENT_ARN`, **comment out** `*_AGENT_URL`. Pre-reqs: `cdk deploy` succeeded, table exists. |
| Operator                             | `webconsole/.env`: Cognito IDs from `Dev-TwaiStack` outputs; `SESSION_COOKIE_SECRET=$(openssl rand -hex 32)`. |

### Verification (post-start)

```bash
curl -fsS --max-time 5 http://localhost:8080/health  && echo " weather OK"
curl -fsS --max-time 5 http://localhost:8081/health  && echo " mab OK"        # if mab in scope
curl -fsS --max-time 5 http://localhost:3400/healthz && echo " backend OK"
# Frontend: open http://localhost:3000  ;  Webconsole: open http://localhost:3009 (→ Cognito)
```

For DynamoDB chat path, also confirm the threads table is live:

```bash
AWS_PROFILE=<P> aws dynamodb describe-table --table-name twai-dev-threads --query 'Table.TableStatus'
# Expect "ACTIVE"; otherwise switch to RUNNER_TYPE=sqlite.
```

---

## Docker runtime

Compose profiles map scopes to service sets:

| Profile      | Services                                                                  |
|--------------|---------------------------------------------------------------------------|
| `(default)`  | `weather-agent` + `backend` + `frontend` (chat path, weather only)        |
| `mab`        | + `mab-booking-agent`                                                     |
| `operator`   | + `webconsole`                                                            |
| `full`       | + `mab-booking-agent` + `webconsole`                                      |

`webconsole` is profile-gated — needs valid Cognito values in `webconsole/.env` before `up`.

### Standard sequence (all scopes)

```bash
# 1. SSO refresh (skip for access-key profiles)
AWS_PROFILE=<P> aws sso login

# 2. Bring up the chosen profile, detached. First backend build ~2-3 min
#    (better-sqlite3 native compile); subsequent builds reuse the layer.
AWS_PROFILE=<P> AWS_REGION=<R> \
  docker compose -f docker-compose.dev.yml --profile <profile> up -d --build

# 3. Status — every service should be Up or Up (healthy).
docker compose -f docker-compose.dev.yml ps

# 4. Health-check (only the URLs live for the chosen profile)
curl -fsS --max-time 5 http://localhost:8080/health  && echo " weather OK"
curl -fsS --max-time 5 http://localhost:8081/health  && echo " mab OK"        # mab/full
curl -fsS --max-time 5 http://localhost:3400/healthz && echo " backend OK"
# Frontend / webconsole: open in browser.
```

Substitute `<profile>` ∈ `default` / `mab` / `operator` / `full`. (Omit `--profile default` — `default` is implicit.)

### When a service didn't come up

```bash
docker compose -f docker-compose.dev.yml logs <service> --tail 50      # snapshot, returns
docker compose -f docker-compose.dev.yml restart <service>             # after fixing env
```

**Do not** run `logs -f` (follow mode never returns). Print it for the user instead:

```bash
docker compose -f docker-compose.dev.yml logs -f <service>
```

### Compose-specific notes

- Backend `*_AGENT_URL` is overridden inside compose to point at service-name DNS (`http://weather-agent:8080/...`, `http://mab-booking-agent:8080/...`). `backend/.env` doesn't need to change between host and Docker.
- MAB credentials still come from `agent/.env` (via `env_file:`). Per 3.4 handoff: the user fills them before MAB chat requests succeed. Agent boots without them but 401s on first tool call.
- Webconsole in `operator`/`full` boot-loops until it can reach Cognito — check `logs webconsole --tail 50` if it stays in `Restarting`.

---

## Stopping everything

**Host**: per terminal `Ctrl+C`. To kill leftover ports if a watcher didn't clean up:

```bash
lsof -ti:3000,3009,3400,8080,8081 | xargs -r kill -9
```

**Docker**:

```bash
docker compose -f docker-compose.dev.yml down       # stop, keep volumes (SQLite + node_modules survive)
docker compose -f docker-compose.dev.yml down -v    # stop and wipe everything
```
