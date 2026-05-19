# AWS setup reference

Every tier except `frontend/` (and `backend/` in pure-sqlite-+-local-agent mode) talks to AWS. Get the profile right up front — saves hours of confusing `AccessDenied`s later.

**Never read `~/.aws/config` or `~/.aws/credentials` directly.** Profile comes from Step 2B's free-text question (default `default`). Validate via the CLI.

## Probe + validate

```bash
aws --version 2>&1 | head -1                                          # is the CLI installed?
AWS_PROFILE=<chosen> aws sts get-caller-identity 2>&1 | head -5       # effective identity
```

Expected `sts` shape:

```json
{ "UserId": "AIDA…", "Account": "309789829970", "Arn": "arn:aws:iam::309789829970:user/…" }
```

Compare `Account` against the user's `AWS_ACCOUNT_ID` answer. Mismatch → stop. Either profile maps to a different account, or the user typed the wrong ID — offer to use the value `sts` returned. **Don't write a wrong account ID into any `.env`.**

## sts errors → action

| Error (excerpt)                                                | Cause                                | Fix                                                         |
|----------------------------------------------------------------|--------------------------------------|-------------------------------------------------------------|
| `Unable to locate credentials`                                 | No profile / env / IMDS              | Set `AWS_PROFILE=` inline, or `aws configure` if first time |
| `InvalidClientTokenId` / `security token … invalid`            | Stale credentials                    | SSO → `aws sso login`; access keys → refresh                |
| `token has expired` / `SSO session … expired or invalid`       | SSO session expired (8–12h typical)  | `aws sso login --profile <P>` (OK to run; browser, returns) |
| `The config profile (<name>) could not be found`               | Profile not in `~/.aws/config`       | Re-ask name, or fall back to `default`                      |
| `AccessDeniedException ... is not authorized to`               | Profile OK, IAM role lacks perm       | Grant the perm or switch profile                            |
| `ResourceNotFoundException Table … not found`                  | Wrong account, or stack not deployed | Verify account; run `cdk deploy` if not deployed            |
| `Could not connect to the endpoint URL`                        | Wrong region or no internet          | Check `AWS_REGION=us-east-1`                                |

## SSO login

```bash
AWS_PROFILE=<P> aws sso login                # opens browser, returns when done
AWS_PROFILE=<P> aws sso login --no-browser   # headless / SSH: follow printed URL on another device
```

Tokens cache in `~/.aws/sso/cache/`. Sessions typically last 8–12 h (depends on SSO permission set).

## Account-mismatch detection

Classic mistake on multi-account workstations:

- Profile says **account A**.
- `.env` files say `AWS_ACCOUNT_ID=B` (copied from a colleague).

Runtime symptoms: `ResourceNotFoundException` on a DynamoDB table that exists in A but not B; `AccessDeniedException` on a Bedrock model ARN; Cognito redirects landing on the wrong Hosted UI.

Catch this **before** servers start: after any `.env` edit that writes `AWS_ACCOUNT_ID`, re-run `sts get-caller-identity` with the same profile and assert match.

## Region

Project default: `us-east-1`. Bedrock Claude Sonnet 4 is in `us-east-1` / `us-west-2` only — don't switch regions without also switching model ARNs in `infra/`.

If a profile's default region differs, the inline `AWS_REGION=us-east-1` on each dev command overrides it — that's why the project uses the inline-env pattern.

## Multiple accounts on one workstation

Inline `AWS_PROFILE=<P>` per terminal. **Avoid** `export AWS_PROFILE=…` at shell level — terminals get reused and the wrong export bleeds into unrelated commands.
