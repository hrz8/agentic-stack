# Cognito Auth Plan

How Cognito authentication and anonymous identity will flow through this stack — and the phased path to get there without blocking the frontend.

---

## Why Cognito

The agent's Memory layer is scoped by `actorId`. Today `actorId` is unset (or falls back to `threadId`), which means LTM is per-thread, not per-user — no cross-thread learning, no "returning user" continuity.

Cognito gives us two things in one system:

1. **Authenticated identity** — signed-in users get a stable `sub` (JWT claim) that survives device changes.
2. **Anonymous identity** — unsigned-in visitors get a stable `identityId` (from a Cognito Identity Pool) that survives reloads via client-side storage.

Both map cleanly onto `actorId`, so LTM just works for both cohorts.

---

## Wire Contract (stable across all phases)

The headers below are the **only** contract between frontend and backend for identity. Everything else is implementation.

| Header | Direction | Meaning |
|--------|-----------|---------|
| `Authorization: Bearer <jwt>` | req | Cognito ID token for a signed-in user. Backend extracts `sub` claim as `actorId`. |
| `X-Identity-Id: <id>` | req | Cognito Identity Pool `IdentityId` for anonymous (or signed-in) visitor. Used as fallback `actorId`. |
| `X-Identity-Id: <id>` | res | Echoed back when the backend just minted a fresh identity, so the client can persist it. |

**Priority when resolving `actorId`**: JWT `sub` wins → `X-Identity-Id` → backend mints a new one via `GetId`.

This is already implemented in `backend/src/shared/actorResolver.ts:68` (`CognitoActorResolver`).

---

## The Three Patterns We Considered

| | Who mints `identityId` | Frontend auth lib | Request auth on Lambda URL | Trade-off |
|---|---|---|---|---|
| A — SigV4 + IAM | Cognito (client-side) | Amplify | `AWS_IAM` | AWS-native, forces auth, not curlable |
| **B — Amplify + headers** | **Cognito (client-side)** | **Amplify** | **`NONE`** | **Symmetric anon/auth, curlable, small backend** |
| C — Backend mints | Backend (`GetId`) | None required | `NONE` | Simplest frontend, more backend plumbing |

**Decision: Pattern B**, reached via **Pattern C as an interim step**. Pattern B's wire format is a strict superset of Pattern C's, so backend changes made now carry forward unchanged.

---

## Request Flow (Pattern B, end state)

```
┌─────────────────────────────────────────────────────────────────┐
│ FRONTEND                                                        │
│                                                                 │
│ Amplify (configured with User Pool + Identity Pool):            │
│   fetchAuthSession() → { credentials, identityId, tokens }      │
│                                                                 │
│ On every request:                                               │
│   headers['X-Identity-Id'] = identityId                         │
│   if signedIn:                                                  │
│     headers['Authorization'] = `Bearer ${tokens.idToken}`       │
│                                                                 │
│ Amplify handles:                                                │
│   - Guest (anonymous) identity via GetId + Identity Pool        │
│   - Token refresh before expiry                                 │
│   - Storage (identityId, refresh token) across reloads          │
└─────────────────────┬───────────────────────────────────────────┘
                      │
                      ▼
┌─────────────────────────────────────────────────────────────────┐
│ BACKEND (Express locally / Lambda in infra)                     │
│                                                                 │
│ 1. CognitoActorResolver.resolve(req):                           │
│    a. Try JWT Bearer → decode payload.sub                       │
│    b. Else use X-Identity-Id header                             │
│    c. Else GetId → mint fresh identityId (rare once B is live)  │
│    → { actorId, identityId, isNewIdentity }                     │
│                                                                 │
│ 2. If isNewIdentity: res.setHeader('X-Identity-Id', identityId) │
│                                                                 │
│ 3. requestContext.run({ actorId }, () => chatHandler(...))      │
│                                                                 │
│ 4. AgentCoreHttpAgent.enrichInput() picks up actorId from ALS   │
│    and injects into forwardedProps for downstream Memory use    │
└─────────────────────────────────────────────────────────────────┘
```

From AgentCore down, behavior is unchanged — see `thread-flow.md` for the rest.

---

## Current Status

| Piece | State | Location |
|-------|-------|----------|
| `CognitoActorResolver` class | ✅ Implemented | `backend/src/shared/actorResolver.ts:68` |
| `IdentityResolution` type | ✅ Exported | `backend/src/shared/actorResolver.ts:11` |
| `ACTOR_RESOLVER` + `COGNITO_IDENTITY_POOL_ID` env vars | ✅ Parsed + refined | `backend/src/shared/config.ts` |
| `@aws-sdk/client-cognito-identity` direct dep | ✅ Promoted | `backend/package.json` |
| Express: resolver factory + async route + header echo | ✅ Wired | `backend/src/servers/http/express.ts` |
| Express: CORS exposes `X-Identity-Id` | ✅ Wired | `backend/src/servers/http/express.ts` |
| Infra: env var + IAM for `GetId` | ✅ Already wired | `infra/lib/constructs/chat-function.ts:194,206-216` |
| Infra: Lambda has `ACTOR_RESOLVER=header` default | ✅ Wired | `infra/lib/constructs/chat-function.ts` |
| Infra: CORS allows `X-Actor-Id` + `X-Identity-Id` | ✅ Wired | `infra/lib/constructs/chat-function.ts` |
| Frontend: reads/sends `X-Identity-Id` | ⬜ Not started | `frontend/src/` |
| Frontend: Amplify integration | ⬜ Not started | — |

**Flip to Cognito**: set `ACTOR_RESOLVER=cognito` + `COGNITO_IDENTITY_POOL_ID=<pool-id>` (locally via `.env`, in infra via the Lambda environment map). Config schema fails fast if the ID is missing when `cognito` is selected.

---

## Phased Plan

### Phase 1 — Backend-first (Pattern C-shaped) ✅ Done

**Goal**: backend can resolve Cognito identity *today* without requiring any frontend change. Frontend keeps running on `X-Actor-Id`; backend is a one-env-var flip away from Cognito.

What landed:

1. **`ACTOR_RESOLVER` env var** (`'header' | 'jwt' | 'cognito'`, default `'header'`) selects the resolver at startup:
   - `header` — reads `X-Actor-Id` (default; testing and upstream-resolved auth).
   - `jwt` — decodes `sub` from any `Authorization: Bearer <jwt>` issuer (Auth0, Okta, custom). No Cognito Identity Pool required.
   - `cognito` — full three-tier priority from this doc.

   `COGNITO_IDENTITY_POOL_ID` is required when `ACTOR_RESOLVER=cognito` — config schema refuses to start otherwise.
2. `@aws-sdk/client-cognito-identity` promoted to a direct dependency in `backend/package.json`.
3. `createChatRoute` in `backend/src/servers/http/express.ts` refactored:
   - Resolver factory picks `HeaderActorResolver` or `CognitoActorResolver` by env var.
   - Route is async; narrows sync vs async resolvers via `instanceof` and normalizes to `IdentityResolution`.
   - Echoes `X-Identity-Id` on response when `isNewIdentity` is true.
   - Errors propagate through `next(err)` so the existing error middleware still owns the response.
4. CORS on express updated to expose `X-Identity-Id`.
5. `chat-function` Lambda infra sets `ACTOR_RESOLVER=header` by default and extends the CORS allowed headers to include both `X-Actor-Id` and `X-Identity-Id`. `COGNITO_IDENTITY_POOL_ID` + the `GetId` IAM policy are already wired, so flipping the env var to `cognito` in infra is a one-line change with no CDK follow-up.

**How to flip to Cognito locally:**

```
ACTOR_RESOLVER=cognito
COGNITO_IDENTITY_POOL_ID=us-east-1:xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx
AWS_REGION=us-east-1
```

**Exit criteria (met):** with `ACTOR_RESOLVER=cognito`, `curl` without any auth headers gets back a fresh `X-Identity-Id` response header, and subsequent calls with that header reuse the same `actorId`. With the default `ACTOR_RESOLVER=header`, nothing changes for existing clients.

### Phase 2 — Frontend adopts Amplify

**Goal**: frontend becomes the source of `identityId`; backend's `GetId` branch goes dormant.

1. Add `aws-amplify` to `frontend/package.json`.
2. Configure in app bootstrap:
   ```ts
   Amplify.configure({
     Auth: {
       Cognito: {
         userPoolId: import.meta.env.VITE_COGNITO_USER_POOL_ID,
         userPoolClientId: import.meta.env.VITE_COGNITO_USER_POOL_CLIENT_ID,
         identityPoolId: import.meta.env.VITE_COGNITO_IDENTITY_POOL_ID,
         allowGuestAccess: true,
       },
     },
   });
   ```
   All three IDs are public-safe — they're designed to ship to the browser.
3. Before each `POST /chat`, fetch the session and attach headers:
   ```ts
   const { identityId, tokens } = await fetchAuthSession();
   headers['X-Identity-Id'] = identityId;
   if (tokens?.idToken) headers['Authorization'] = `Bearer ${tokens.idToken}`;
   ```
   Integrate at whatever layer owns the CopilotKit HTTP transport (likely `CopilotKitProvider` headers prop, or a custom fetch wrapper).
4. Add sign-in UI — `@aws-amplify/ui-react` `Authenticator` or custom flow. Guest users just skip this.

**Exit criteria**: frontend consistently sends `X-Identity-Id`; backend logs show the `GetId` branch never firing for browser traffic.

### Phase 3 — Cleanup (optional, after Phase 2 has soaked)

Once you're confident no client relies on backend-minted identities:

1. Delete step 3 of `CognitoActorResolver.resolve` — the `GetIdCommand` call and the `client` field.
2. Drop the `cognito-identity:GetId` IAM policy from `chat-function.ts:206-216`.
3. Drop `COGNITO_IDENTITY_POOL_ID` env var from the Lambda (backend no longer reads it).
4. `CognitoActorResolver` collapses to a composite of `JwtSubActorResolver` + header-based fallback — at that point you could delete the class and wire a `CompositeActorResolver([...])` instead.

---

## Fallback & Edge Cases

| Situation | Behavior |
|-----------|----------|
| No `Authorization`, no `X-Identity-Id` (Phase 1) | Backend mints via `GetId`, returns header |
| No `Authorization`, no `X-Identity-Id` (Phase 3+) | `actorId = undefined` → memory falls back to `threadId` (per current `thread-flow.md` fallback rules) |
| Valid JWT + stale `X-Identity-Id` | JWT wins for `actorId`; header is preserved in response (not overwritten) |
| Invalid JWT (bad sig, malformed) | Silently ignored, falls through to anonymous flow. Signature verification belongs in middleware, not the resolver. |
| `GetId` network failure | Propagates as 500 — acceptable because it only fires for brand-new anonymous visitors in Phase 1 |
| User signs in while holding an anonymous identityId | `actorId` flips to JWT `sub`. LTM/STM previously stored under the anon identityId is **not** reconciled. See "Open Questions". |

---

## Open Questions

1. **Anonymous-to-authenticated reconciliation.** When a guest signs up, their pre-signup memory is stored under their anonymous `identityId` and never rejoined to their new `sub`. Options:
   - Accept it (simplest, acceptable pre-launch)
   - Write an on-signup migration that rewrites `actorId` on prior Memory events (hard — AgentCore Memory doesn't expose this easily)
   - Carry both IDs and union them at Memory retrieval time (complex, changes the resolver contract)

2. **Local dev without Cognito.** Phase 1 falls back to `HeaderActorResolver` when `COGNITO_IDENTITY_POOL_ID` is unset. Revisit once infra supports ephemeral local Cognito (or use a shared dev pool).

3. **JWT signature verification.** Current resolver decodes but does not verify. For production this MUST be added as middleware (e.g. `aws-jwt-verify`) before the resolver runs. Track as a hard blocker for Phase 2 rollout.

4. **Frontend localStorage migration.** If the frontend currently stores a backend-minted `X-Identity-Id`, the switch to Amplify in Phase 2 will start issuing fresh identities under Amplify's storage keys, stranding prior anonymous sessions. Decide whether to write a one-time read-and-seed migration or accept the break.

---

## Related Docs

- `thread-flow.md` — how `actorId` flows from backend down into AgentCore Memory
- `persistency-layer.md` — why Memory is scoped by `actorId` + `sessionId`
- `infra/lib/constructs/chat-function.ts` — reference Lambda implementation that this plan mirrors
- `infra/lib/constructs/cognito.ts` — User Pool + Identity Pool CDK construct
