# Thread & Identity Flow

How `threadId`, `actorId`, `runId`, and `runtimeSessionId` flow through the system — from the browser to AgentCore Memory.

---

## The Four IDs

| ID | What it scopes | Who creates it | Lifetime |
|----|---------------|----------------|----------|
| `threadId` | A conversation | Frontend (localStorage) | Until user clicks "New" |
| `runId` | A single message→response cycle | CopilotKit (per send) | One request |
| `actorId` | A user's identity | Backend (from auth header) | Permanent per user |
| `runtimeSessionId` | A microVM process | Backend (= threadId) | Up to 8 hrs |

**Key rule**: `threadId` scopes compute (which microVM), `actorId` scopes data (whose memory).

---

## Full Request Flow

```
┌─────────────────────────────────────────────────────────────────┐
│ FRONTEND                                                        │
│                                                                 │
│ localStorage:                                                   │
│   twai:threadId = "t-abc"                                       │
│   twai:actorId  = "user-1"                                      │
│                                                                 │
│ CopilotKitProvider:                                             │
│   headers: { X-Actor-Id: "user-1" }                             │
│   threadId: "t-abc"                                             │
│                                                                 │
│ User sends message → CopilotKit creates:                        │
│   RunAgentInput {                                               │
│     threadId: "t-abc",                                          │
│     runId: "r-xyz",       ← unique per message                  │
│     messages: [...],      ← full conversation history           │
│   }                                                             │
│                                                                 │
│ POST /chat                                                      │
│   Header: X-Actor-Id: user-1                                    │
│   Body: RunAgentInput                                           │
└─────────────────────┬───────────────────────────────────────────┘
                      │
                      ▼
┌─────────────────────────────────────────────────────────────────┐
│ BACKEND (Express / Lambda)                                      │
│                                                                 │
│ 1. Actor resolver middleware:                                   │
│    actorId = HeaderActorResolver.resolve(req)                   │
│    → reads X-Actor-Id header → "user-1"                         │
│    → stores in AsyncLocalStorage                                │
│                                                                 │
│ 2. CopilotKit runtime processes request                         │
│                                                                 │
│ 3. Runner stores events (for frontend persistence):             │
│    DynamoDB: { threadId: "t-abc", SK: "RUN#r-xyz", events }    │
│                                                                 │
│ 4. AgentCoreHttpAgent.run(input):                               │
│    a. enrichInput() — reads actorId from AsyncLocalStorage      │
│       → injects into input.forwardedProps.actorId               │
│    b. Signs request with SigV4                                  │
│    c. Sets header: X-Amzn-Bedrock-AgentCore-Runtime-Session-Id  │
│       → value: threadId ("t-abc")                               │
│    d. Sends to AgentCore Runtime                                │
│                                                                 │
│ Sent to AgentCore:                                              │
│   Header: Runtime-Session-Id: "t-abc"                           │
│   Body: {                                                       │
│     threadId: "t-abc",                                          │
│     runId: "r-xyz",                                             │
│     messages: [...],                                            │
│     forwardedProps: { actorId: "user-1" },  ← injected          │
│   }                                                             │
└─────────────────────┬───────────────────────────────────────────┘
                      │
                      ▼
┌─────────────────────────────────────────────────────────────────┐
│ AGENTCORE RUNTIME                                               │
│                                                                 │
│ Routes request to microVM by runtimeSessionId:                  │
│   runtimeSessionId = "t-abc" → microVM for this thread          │
│                                                                 │
│ Same threadId → same microVM (if still alive)                   │
│ Different threadId → different microVM                          │
│                                                                 │
│ MicroVM lifecycle:                                              │
│   Idle timeout: 15 min (configurable)                           │
│   Max lifetime: 8 hrs                                           │
└─────────────────────┬───────────────────────────────────────────┘
                      │
                      ▼
┌─────────────────────────────────────────────────────────────────┐
│ AGENT (inside microVM)                                          │
│                                                                 │
│ AGUI Adapter receives RunAgentInput:                            │
│   threadId = "t-abc"                                            │
│   forwardedProps.actorId = "user-1"                             │
│                                                                 │
│ _getOrCreateAgent(threadId, forwardedProps):                    │
│   First call for this thread:                                   │
│     → pluginFactory("t-abc", { actorId: "user-1" })            │
│     → creates AgentCoreMemorySessionManager:                    │
│         memoryId: env.MEMORY_ID                                 │
│         actorId: "user-1"    ← from forwardedProps              │
│         sessionId: "t-abc"   ← always threadId                  │
│     → creates new Strands Agent with this plugin                │
│     → caches in _agentsByThread["t-abc"]                        │
│                                                                 │
│   Subsequent calls (same thread, same microVM):                 │
│     → returns cached agent (same plugin, same memory config)    │
│                                                                 │
│ Agent processes message:                                        │
│   agent.stream(userMessage)                                     │
│   → Strands calls model, executes tools                        │
│   → agent.messages accumulates in RAM                           │
└─────────────────────┬───────────────────────────────────────────┘
                      │
                      ▼
┌─────────────────────────────────────────────────────────────────┐
│ AGENTCORE MEMORY (session manager hooks)                        │
│                                                                 │
│ BeforeInvocationEvent (first invocation only):                  │
│   _restoreMessages():                                           │
│     listEvents(                                                 │
│       memoryId: "mem-xxx",                                      │
│       actorId:  "user-1",     ← scopes to this user            │
│       sessionId: "t-abc",     ← scopes to this thread          │
│     )                                                           │
│     → restores prior messages into agent.messages               │
│                                                                 │
│   _injectLtmContext() (if retrievalConfig set):                 │
│     retrieveMemoryRecords(                                      │
│       memoryId: "mem-xxx",                                      │
│       actorId: "user-1",      ← cross-session for this user    │
│     )                                                           │
│     → injects preferences/facts from other threads              │
│                                                                 │
│ MessageAddedEvent (every message):                              │
│   createEvent(                                                  │
│     memoryId: "mem-xxx",                                        │
│     actorId:  "user-1",                                         │
│     sessionId: "t-abc",                                         │
│     payload: [{ conversational: { role, content } }],           │
│   )                                                             │
│   → stored for STM recall + LTM extraction                     │
│                                                                 │
│ AfterInvocationEvent:                                           │
│   → flush any batched messages                                  │
└─────────────────────────────────────────────────────────────────┘
```

---

## How Each ID Is Used in Each System

### threadId

```
Frontend:     localStorage key, CopilotKit threadId prop
Backend:      Runner partition key (DynamoDB PK), run chaining
AgentCore:    runtimeSessionId header → microVM routing
Agent:        Adapter agent cache key, Memory sessionId
```

One thread = one conversation = one microVM = one set of STM events.

### actorId

```
Frontend:     localStorage, X-Actor-Id header
Backend:      Resolved by ActorResolver, stored in AsyncLocalStorage
              Injected into forwardedProps by AgentCoreHttpAgent
AgentCore:    Passed through in request body (transparent)
Agent:        Memory actorId — scopes STM reads/writes
              LTM retrieval — cross-session knowledge for this user
```

One actor = one user = one set of LTM knowledge across all their threads.

### runId

```
Frontend:     Generated by CopilotKit per message send
Backend:      Runner sort key (DynamoDB SK: "RUN#<runId>")
              Parent-child chaining for ordered event replay
AgentCore:    Passed through (transparent)
Agent:        Logged for tracing correlation
```

One run = one user message → one agent response cycle. Ephemeral.

### runtimeSessionId

```
Frontend:     Not visible
Backend:      Set as HTTP header, always = threadId
AgentCore:    Determines which microVM handles the request
Agent:        Not directly accessible (infrastructure concern)
```

One runtimeSessionId = one Firecracker microVM. Always equals threadId — one conversation per microVM.

---

## Fallback Behavior

When actorId is not provided (no auth header):

```
Frontend: X-Actor-Id header absent
  → Backend: ActorResolver returns undefined
  → AsyncLocalStorage: { actorId: undefined }
  → AgentCoreHttpAgent: enrichInput() skips injection (no forwardedProps.actorId)
  → Agent: forwardedProps?.actorId is undefined
  → pluginFactory: actorId = forwardedProps?.actorId || threadId
  → Memory uses threadId as actorId
  → STM/LTM scoped per-thread (no cross-thread knowledge)
```

This is safe — threads are isolated. LTM becomes per-thread instead of per-user, which is a feature limitation, not a bug.

---

## Same User, Multiple Threads

```
actorId: "user-1"

Thread A (threadId: "t-abc")          Thread B (threadId: "t-def")
  microVM-A                              microVM-B
  sessionId: "t-abc"                     sessionId: "t-def"
  actorId: "user-1"                      actorId: "user-1"
     │                                       │
     ▼                                       ▼
  AgentCore Memory                        AgentCore Memory
  ┌──────────────────────┐               ┌──────────────────────┐
  │ STM: actorId=user-1  │               │ STM: actorId=user-1  │
  │      sessionId=t-abc │               │      sessionId=t-def │
  │ (isolated per thread)│               │ (isolated per thread)│
  └──────────┬───────────┘               └──────────┬───────────┘
             │                                       │
             └──────────────┬────────────────────────┘
                            ▼
                    LTM: actorId=user-1
                    (shared across threads)
                    "User prefers Celsius"
                    "Frequently asks about NYC"
```

STM is per-thread (private conversation history). LTM is per-user (shared knowledge).

---

## Runner vs Memory: Different Scoping

Both are keyed by `threadId` but store different things:

```
Runner (DynamoDB):
  PK: threadId
  SK: RUN#<runId>
  Data: AG-UI event stream (for frontend UI replay)
  Scope: Per thread, per run

AgentCore Memory:
  Key: memoryId + actorId + sessionId
  Data: Conversational events (for agent context)
  Scope: STM per actorId+sessionId, LTM per actorId
```

The runner doesn't know about `actorId` — it only cares about `threadId` and `runId`. Memory doesn't know about `runId` — it only cares about `actorId` and `sessionId`.
