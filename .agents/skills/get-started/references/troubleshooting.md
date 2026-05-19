# Troubleshooting

Symptom → cause → confirm → fix. First-run failures.

## Node / version manager

| Symptom                                              | Cause                                                          | Confirm                       | Fix                                                                                                  |
|------------------------------------------------------|----------------------------------------------------------------|-------------------------------|------------------------------------------------------------------------------------------------------|
| `node: command not found`                            | No Node, or version manager not activated in this shell        | `which node; echo $PATH`      | Install Node 24 via the user's manager. If none: `brew install nvm` + `nvm install 24 && nvm use 24` |
| Vite refuses to start, complains about Node version  | Vite ≥ 8 needs Node 22.12+; shell is on Node 20 (Homebrew default) | `node --version`              | Activate Node 24 in this terminal (`nvm/fnm/mise use 24`). Every dev terminal block must start with this — fix the recipe if missing. |
| `nvm: command not found` after `nvm use 24`           | User has a different manager (`fnm`/`volta`/`mise`/`asdf`), or nvm isn't sourced in this shell type | `which nvm fnm volta mise asdf` | Switch the recipe to the user's actual manager. **Don't assume `nvm`** — probe in Step 1.            |

## AWS credentials

| Symptom                                                                            | Cause                                          | Confirm                                                              | Fix                                                                                                |
|------------------------------------------------------------------------------------|------------------------------------------------|----------------------------------------------------------------------|----------------------------------------------------------------------------------------------------|
| `Unable to locate credentials`                                                     | No `AWS_PROFILE`, no env, no default           | `aws configure list; echo "AWS_PROFILE=$AWS_PROFILE"`                | Re-run with inline `AWS_PROFILE=<P>` prefix.                                                       |
| `An error occurred (ExpiredToken)` / `token has expired`                            | SSO session expired (8–12h typical)            | Profile has `sso_start_url` in `~/.aws/config`                       | `aws sso login --profile <P>` (opens browser, returns when done).                                   |
| `An error occurred (AccessDeniedException)` on Bedrock / AgentCore                  | Profile is fine; IAM role lacks the perm        | `sts get-caller-identity` works; the specific API call fails         | IAM-policy issue. Grant the perm or use a different profile. Don't paper over with try/catch.       |
| `ResourceNotFoundException: Requested resource not found`                           | Resource exists in another account              | `sts` returns account X; `dynamodb list-tables` shows no `twai-*`     | `cdk deploy` in this account, or switch to the profile pointing at the deployed-to account.        |

## Ports

| Symptom                                       | Cause                                                                 | Confirm           | Fix                                                                                              |
|-----------------------------------------------|-----------------------------------------------------------------------|-------------------|--------------------------------------------------------------------------------------------------|
| `EADDRINUSE :::3000` (or 3009 / 3400 / 8080 / 8081) | Previous dev server still running, or another tool grabbed the port  | `lsof -ti:<port>` | `lsof -ti:3000,3009,3400,8080,8081 \| xargs -r kill -9`. Or change `PORT` in `.env` (and dependent URLs). |

## Native build

| Symptom                                       | Cause                                                                 | Confirm                              | Fix                                                                                              |
|-----------------------------------------------|-----------------------------------------------------------------------|--------------------------------------|--------------------------------------------------------------------------------------------------|
| `better-sqlite3` fails to install in `backend/` | node-gyp can't compile (no Xcode CLT, or Node-major bump w/o prebuilts) | npm log mentions `node-gyp rebuild` + compile error | macOS: `xcode-select --install` then `( cd backend && rm -rf node_modules package-lock.json && npm install )`. If still failing, install Python 3 (`brew install python` / `apt install python3`). |

## Chat path

### Frontend sends → spinner → no response

Cause: backend isn't on `VITE_CHAT_URL`, or agent target is wrong.

```
Browser DevTools → Network → /chat request:
  4xx        → wrong URL
  no response → backend down
curl -fsS http://localhost:3400/healthz             # backend up?
# Watch backend terminal for "ECONNREFUSED 127.0.0.1:8080" → that's the agent.
```

Fix: align URLs along the chain `frontend.VITE_CHAT_URL → backend.PORT → backend.*_AGENT_URL → agent.port`.

### Backend logs `ECONNREFUSED 127.0.0.1:8080`

Agent terminal not started or bound to a different port.

```
curl http://127.0.0.1:8080/health
```

Fix: start the agent terminal, or align `DEMO_WEATHER_AGENT_URL` in `backend/.env` to the actual port.

### Agent logs `AccessDeniedException` from Bedrock

Profile lacks Bedrock access in this region, or the model ARN isn't authorized.

```
AWS_PROFILE=<P> aws bedrock list-foundation-models --region us-east-1   # should list Claude Sonnet 4
```

Fix: enable model access — AWS console → Bedrock → Model access → request access for `anthropic.claude-sonnet-4-*`. Up to 24h for some accounts.

## Webconsole

| Symptom                                            | Cause                                                                  | Fix                                                                                                                                                                                              |
|----------------------------------------------------|------------------------------------------------------------------------|--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| Cognito Hosted UI → `redirect_mismatch`            | `http://localhost:3009/auth/callback` not registered on User Pool client | AWS console → Cognito → User Pools → `<pool>` → App integration → App clients → `<client>` → Edit Hosted UI → add `http://localhost:3009/auth/callback` + `http://localhost:3009/` to allowed URLs. |
| After sign-in, infinite redirect loop              | `SESSION_COOKIE_SECRET` missing / empty / changed between restarts      | `grep SESSION_COOKIE_SECRET webconsole/.env`. Generate persistent value: `openssl rand -hex 32`. Don't regenerate per session — sessions invalidate.                                              |
| `ResourceNotFoundException` on `DYNAMODB_*_TABLE`  | Table name doesn't exist in this account                                | `AWS_PROFILE=<P> aws dynamodb list-tables`. Fix the name or `cdk deploy`.                                                                                                                         |

## CDK

| Symptom                                                                          | Cause                                                       | Fix                                                                                                  |
|----------------------------------------------------------------------------------|-------------------------------------------------------------|------------------------------------------------------------------------------------------------------|
| `cdk synth` fails: `Cannot find module 'aws-cdk-lib'`                            | `infra/node_modules` missing                                | `( cd infra && npm install )`                                                                         |
| `cdk deploy` fails: `not authorized to perform: cloudformation:CreateChangeSet` | IAM role lacks CloudFormation perms                          | Use a profile/role with CDK deploy perms (sandbox accounts usually need `AdministratorAccess`).      |
| `cdk deploy` fails: `Need to perform AWS CDK bootstrap`                          | Target account+region never bootstrapped for CDK            | `npx cdk bootstrap aws://<account>/us-east-1` (one-time per account+region).                          |

## "I want to reset"

Tangled state — start over **without** losing real work:

```bash
lsof -ti:3000,3009,3400,8080,8081 | xargs -r kill -9    # stop everything
rm -f backend/.data/copilot-threads.db                  # clear local SQLite (chat history lost)
# DO NOT delete .env files — may contain real secrets.
# DO NOT delete node_modules unless an install is genuinely broken.
```

Then re-run the recipe for the current scope.
