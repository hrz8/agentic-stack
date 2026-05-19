# Docker reference

Optional runtime. Default is host (`npm run dev`) — faster HMR on macOS, more reliable. Use Docker when:

- Dev doesn't want to install Node 24 / a version manager.
- Dev wants tier isolation.
- Dev is on Linux (fs events are native; HMR latency negligible).

## Artifacts

| File                                  | Purpose                                                                |
|---------------------------------------|------------------------------------------------------------------------|
| `docker-compose.dev.yml` (repo root)  | Service graph for all 4 runtime tiers.                                 |
| `agent/Dockerfile.dev`                | Both agent entries (same image, different `command:`).                 |
| `backend/Dockerfile.dev`              | Express + CopilotKit Runtime. Python + C++ toolchain for `better-sqlite3`. |
| `frontend/Dockerfile.dev`             | Vite SPA. Adds `--host 0.0.0.0` for port mapping.                       |
| `webconsole/Dockerfile.dev`           | TanStack Start. Same `--host 0.0.0.0` trick.                            |
| `agent/docker/<agent>.Dockerfile`     | **Production** AgentCore builds (linux/arm64). **Not used by compose.** Don't conflate. |

## AWS credentials in containers

`docker-compose.dev.yml` bind-mounts `~/.aws` read-only into every AWS-talking container:

```yaml
volumes:    [ "${HOME}/.aws:/root/.aws:ro" ]
environment:
  AWS_PROFILE: ${AWS_PROFILE:-default}
  AWS_REGION:  ${AWS_REGION:-us-east-1}
  AWS_SDK_LOAD_CONFIG: "1"
```

The container's AWS SDK resolves the profile the same as the host. **Run `aws sso login` on the host** before `docker compose up` — containers don't have a browser. Token in `~/.aws/sso/cache/` is visible through the bind mount; SDK re-reads on next request when refreshed.

## Service-to-service networking

All on the `twai` bridge network. Service-name DNS resolves to container IP:

- Backend → agents: `http://weather-agent:8080/invocations`, `http://mab-booking-agent:8080/invocations`. **Compose `environment:` overrides** whatever's in `backend/.env`.
- Frontend → backend: still `http://localhost:3400/chat` — the **browser** runs on the host; uses host port mapping.
- Webconsole → Cognito: real `cognito-idp.us-east-1.amazonaws.com`.

Both agent containers expose port `8080` internally — distinguished by host-side mapping (`8080:8080` vs `8081:8080`).

## Bind-mount strategy

Per tier: bind-mount source dirs (`src/`, `public/`) for HMR. Use a **named volume** for `node_modules` so the image's installed deps survive the bind mount (otherwise the host's possibly-missing-or-wrong-arch `node_modules` shadows the image's).

When `package.json` / `package-lock.json` changes:

```bash
docker compose -f docker-compose.dev.yml build <service>           # rebuild one tier
docker compose -f docker-compose.dev.yml down -v && docker compose -f docker-compose.dev.yml build   # nuke all volumes + rebuild
```

## Profiles

| Profile      | Services included                                                          |
|--------------|----------------------------------------------------------------------------|
| `(default)`  | `weather-agent` + `backend` + `frontend` (chat path, weather only)         |
| `mab`        | + `mab-booking-agent`                                                      |
| `operator`   | + `webconsole`                                                             |
| `full`       | + `mab-booking-agent` + `webconsole`                                       |

`webconsole` is profile-gated because it requires real Cognito values in `webconsole/.env`.

## Known limitations

| Issue                                  | Detail                                                                                                                                |
|----------------------------------------|---------------------------------------------------------------------------------------------------------------------------------------|
| macOS file watching is slow            | Polling enabled (`CHOKIDAR_USEPOLLING=1`, 500ms). Expect HMR latency 1–3s vs <500ms host. Fall back to host for the tier you're actively editing. |
| `better-sqlite3` first build is slow   | ~30s to install `python3 make g++` + rebuild native module. Cached layer thereafter.                                                  |
| Vite HMR needs `--host 0.0.0.0`        | Baked into each Vite Dockerfile's CMD. Without it, `localhost:3000` from browser refuses connection.                                  |
| SSO token expires (8–12h)              | Every container starts failing with `ExpiredToken`. `aws sso login --profile <P>` on the **host**; no container restart needed.        |
| Container `localhost` ≠ host `localhost` | Inside a container `localhost:3400` is the container's own loopback. Use service names (`http://backend:3400`). Frontend's `VITE_CHAT_URL=localhost` is correct — the browser consumes it, not the container. |
