# Persistency & Memory Architecture

This document explains how conversation state persists across the entire stack — from the browser to the agent runtime — and why each layer exists.

---

## Identity Map

Every request flows through multiple systems, each using different IDs:

| ID | Set by | Purpose |
|----|--------|---------|
| `threadId` | Frontend (localStorage) | Identifies a conversation thread in the UI |
| `runId` | CopilotKit (per message) | Identifies a single user message → agent response cycle |
| `runtimeSessionId` | Backend (HTTP header) | Tells AgentCore Runtime which microVM to route to |
| `actorId` | Backend (from auth/threadId) | Identifies WHO is talking — scopes Memory data |
| `sessionId` | Agent (session manager config) | Identifies WHICH conversation in AgentCore Memory |

Current mapping: `threadId = runtimeSessionId = sessionId = actorId`. When Cognito auth is added, `actorId` becomes the user's identity, enabling cross-thread LTM.

---

## The Four Persistence Layers

```
┌─────────────────────────────────────────────────────────────────────┐
│  Layer 4: AgentCore Memory — LTM (Long-Term Memory)                │
│  What: Cross-session knowledge (user preferences, facts, summaries) │
│  Survives: Forever (configurable retention, default 90 days)        │
│  Stored in: AWS managed service (opaque)                            │
│  Used by: Agent (via session manager LTM retrieval)                 │
├─────────────────────────────────────────────────────────────────────┤
│  Layer 3: AgentCore Memory — STM (Short-Term Memory)               │
│  What: Conversation events (per-message, per-session)               │
│  Survives: microVM restarts, redeployments                          │
│  Stored in: AWS managed service (opaque)                            │
│  Used by: Agent (via session manager restore on first invocation)   │
├─────────────────────────────────────────────────────────────────────┤
│  Layer 2: AgentCore Runtime — microVM in-process memory            │
│  What: agent.messages array in RAM                                  │
│  Survives: Multiple requests to the same session (up to 8 hrs)      │
│  Dies: On idle timeout (15 min) or max lifetime (8 hrs)             │
│  Used by: Agent (Strands SDK accumulates messages automatically)    │
├─────────────────────────────────────────────────────────────────────┤
│  Layer 1: CopilotKit Runner — thread event persistence             │
│  What: AG-UI event stream (tool renders, text, state snapshots)     │
│  Survives: Backend restarts (SQLite) or Lambda cold starts (DynamoDB)│
│  Stored in: SQLite file or DynamoDB table                           │
│  Used by: Frontend (CopilotKit replays events to render chat UI)    │
└─────────────────────────────────────────────────────────────────────┘
```

---

## What Each Layer Handles

### Layer 1: CopilotKit Runner (Frontend persistence)

**Problem**: When the user refreshes the page, the chat UI needs to show previous messages with full fidelity — tool call cards, weather widgets, streaming structure.

**Solution**: The runner stores the complete AG-UI event stream per run in SQLite (local) or DynamoDB (Lambda). On page load, CopilotKit calls `connect()`, the runner replays historic events, and the UI renders exactly as before.

**Data format**: AG-UI `BaseEvent[]` — `RUN_STARTED`, `TEXT_MESSAGE_START`, `TOOL_CALL_START`, `TOOL_CALL_ARGS`, `TOOL_CALL_RESULT`, etc.

**Scope**: Per `threadId`. Each run is chained via `parentRunId` for ordered replay.

| Runner | Backend | Persistence |
|--------|---------|-------------|
| `InMemoryAgentRunner` | Express (dev) | RAM only — lost on restart |
| `SqliteRunner` | Express (dev) | `.data/copilot-threads.db` — survives restarts |
| `DynamoDbRunner` | Lambda (prod) | DynamoDB `twai-{stage}-threads` table |

**Config** (backend `.env`):
```
RUNNER_TYPE=dynamodb        # or 'sqlite'
THREAD_TABLE_NAME=twai-dev-threads
# SQLITE_DB_PATH=.data/copilot-threads.db
```

### Layer 2: microVM In-Process Memory (Agent RAM)

**Problem**: The agent needs conversation context across multiple messages within the same session.

**Solution**: AgentCore Runtime keeps the microVM process alive per `runtimeSessionId`. The Strands `Agent` instance is cached per thread in the AGUI adapter's `_agentsByThread` map. `agent.messages` accumulates across runs naturally.

**Data format**: Strands `Message[]` — `{ role: 'user' | 'assistant', content: ContentBlock[] }`.

**Scope**: Per microVM session. Dies on idle timeout (15 min) or max lifetime (8 hrs).

**No configuration needed** — this is automatic. The agent just works across multiple turns within the same session.

### Layer 3: AgentCore Memory — STM (Short-Term Memory)

**Problem**: When the microVM dies (idle timeout, redeployment), the agent loses all in-memory conversation history. The next request starts with a blank agent.

**Solution**: The `AgentCoreMemorySessionManager` plugin stores each message as a conversational event in AgentCore Memory. On the first invocation to a new microVM, it restores messages from STM.

**Data format**: AgentCore conversational events — `{ role: 'USER' | 'ASSISTANT', content: { text: '...' } }` or blob payloads for tool-heavy messages.

**Scope**: Per `actorId` + `sessionId`. The session manager writes on every `MessageAddedEvent` and reads on the first `BeforeInvocationEvent`.

**How it works**:
```
microVM alive:     agent.messages in RAM — STM writes happen in background
microVM dies:      RAM gone
New microVM:       BeforeInvocationEvent fires → _restoreMessages()
                   → listEvents(memoryId, actorId, sessionId)
                   → converts events to Strands Messages
                   → sets agent.messages = restored messages
                   → agent has full context again
```

### Layer 4: AgentCore Memory — LTM (Long-Term Memory)

**Problem**: A user returns days later in a new thread. The agent has no knowledge of past interactions — preferences, frequently asked locations, conversation summaries.

**Solution**: AgentCore Memory automatically extracts insights from stored STM events using configured strategies. These are queryable across sessions.

**Extraction strategies** (configured in CDK):
- `usingBuiltInSemantic()` — extracts factual information
- `usingBuiltInUserPreference()` — learns user preferences
- `usingBuiltInSummarization()` — summarizes conversation sessions

**Data format**: Memory records with text content + relevance scores.

**Scope**: Per `actorId` (cross-session). When `retrievalConfig` is set on the session manager, LTM is queried on agent init and injected as XML-wrapped context.

**Current state**: LTM extraction runs server-side automatically. LTM retrieval is not configured yet (requires meaningful `actorId` from Cognito auth to be useful across threads).

---

## When Does AgentCore Memory Kick In?

AgentCore Memory (STM/LTM) is a **safety net**, not the primary state during active conversations. The agent reads from it **only when the microVM is fresh**.

### Scenario 1: Active conversation (microVM alive)

```
Message 1        Message 2        Message 3
    │                │                │
    ▼                ▼                ▼
┌─────────────────────────────────────────────┐
│  microVM (same process, same agent)         │
│                                             │
│  agent.messages = [msg1, msg2, msg3]  ← RAM │
│  _initialized = true → SKIP restore        │
│                                             │
│  STM writes: ✅ (background, for durability) │
│  STM reads:  ❌ (not needed, RAM has it)     │
│  LTM reads:  ❌ (not needed)                 │
└─────────────────────────────────────────────┘
```

The agent accumulates messages in RAM naturally. AgentCore Memory writes happen in the background for durability but are never read. This is the fast path — no API calls to restore.

### Scenario 2: microVM dies, user returns (same thread)

```
Message 1-3      ☠️ 15 min idle    Message 4
    │            microVM dies          │
    ▼                                  ▼
┌──────────┐                   ┌──────────────────────┐
│ old VM   │                   │ new microVM          │
│ (dead)   │                   │                      │
│ RAM gone │                   │ agent.messages = []  │
└──────────┘                   │ _initialized = false │
                               │                      │
                               │ BeforeInvocationEvent │
                               │   ↓                  │
                               │ _restoreMessages()   │
                               │   ↓                  │
                               │ ┌──────────────────┐ │
                               │ │ AgentCore Memory │ │
                               │ │ STM: listEvents()│ │
                               │ │ → 3 events found │ │
                               │ │ → restore to RAM │ │
                               │ └──────────────────┘ │
                               │                      │
                               │ agent.messages =     │
                               │   [msg1, msg2, msg3] │
                               │                      │
                               │ Agent processes msg4 │
                               │ with full context ✅  │
                               └──────────────────────┘
```

STM restore kicks in **once** on the first invocation to the new microVM. After that, `_initialized = true` and the agent uses RAM for the rest of the session.

### Scenario 3: New thread, returning user (cross-session LTM)

```
Thread A (last week)              Thread B (today)
  "I prefer Celsius"              "Weather in NYC?"
  "Weather in Tokyo"                   │
        │                              ▼
        ▼                      ┌──────────────────────┐
  ┌───────────┐                │ new microVM          │
  │ STM events│                │                      │
  │ stored    │                │ STM restore:         │
  └─────┬─────┘                │   → empty (new       │
        │                      │     sessionId)        │
        ▼                      │                      │
  ┌───────────┐                │ LTM retrieval:       │
  │ LTM       │                │   → retrieveMemories │
  │ extracted │───────────────▶│     (actorId=user)   │
  │ server-   │                │   → "prefers Celsius"│
  │ side      │                │   → "asks about      │
  └───────────┘                │      weather often"  │
                               │                      │
                               │ Injected as context: │
                               │ <customer_context>   │
                               │   User prefers       │
                               │   Celsius...         │
                               │ </customer_context>  │
                               │                      │
                               │ Agent responds:      │
                               │ "NYC is 22°C" ✅      │
                               │ (knows Celsius pref) │
                               └──────────────────────┘
```

LTM requires a stable `actorId` (from Cognito auth) that's the same across threads. Currently `actorId = threadId`, so LTM is per-thread only. When Cognito is wired, this scenario becomes real.

### Summary: When does each memory layer activate?

| Scenario | Layer 2 (RAM) | Layer 3 (STM) | Layer 4 (LTM) |
|----------|---------------|---------------|----------------|
| Same microVM, next message | **Read from RAM** | Write only | - |
| microVM died, same thread | Empty | **Read + restore** | - |
| New thread, same user | Empty | Empty (new session) | **Read + inject** |
| New thread, new user | Empty | Empty | Empty |

---

## How the Session Manager Connects STM/LTM to Strands

The `AgentCoreMemorySessionManager` is a Strands `Plugin` that bridges the gap between AgentCore Memory (AWS service) and the Strands Agent (in-process). Without it, AgentCore Memory is just a database with no connection to the agent.

```
AgentCore Memory (AWS service)
  └── stores/retrieves events via API (create_event, list_events, retrieve_memories)

AgentCoreMemorySessionManager (Strands Plugin)
  └── hooks into agent lifecycle:
      BeforeInvocationEvent → restore STM + inject LTM
      MessageAddedEvent     → store each message as STM event
      AfterInvocationEvent  → flush batched messages
  └── wraps MemoryClient (AWS SDK) with Strands-compatible conversion

Strands Agent
  └── agent.messages populated by session manager
  └── agent doesn't know AgentCore Memory exists — it just sees messages
```

The session manager is necessary because:
1. AgentCore Memory stores data in its own format (conversational events) — someone must convert to/from Strands `Message` objects
2. The Strands Agent doesn't know about AgentCore Memory — the plugin transparently handles persistence
3. LTM retrieval needs query logic, relevance filtering, and XML context injection — the agent can't do this itself

---

## Layer Comparison

| | Layer 1: Runner | Layer 2: microVM | Layer 3: STM | Layer 4: LTM |
|---|---|---|---|---|
| **What persists** | AG-UI event stream | agent.messages (RAM) | Conversation events | Extracted knowledge |
| **Who consumes** | Frontend (UI render) | Agent (LLM context) | Agent (on restore) | Agent (on init) |
| **Survives page refresh** | Yes | N/A | N/A | N/A |
| **Survives backend restart** | Yes (SQLite/DynamoDB) | N/A | N/A | N/A |
| **Survives microVM restart** | N/A | No | Yes | Yes |
| **Cross-session** | No (per threadId) | No | No (per sessionId) | Yes (per actorId) |
| **Storage** | SQLite / DynamoDB | Process RAM | AWS managed | AWS managed |
| **Data format** | AG-UI BaseEvent[] | Strands Message[] | Conversational events | Memory records |

---

## Request Flow

```
User types "What's the weather in NYC?"
  │
  ▼
Frontend (React)
  threadId from localStorage: "445d34b6..."
  CopilotKit sends RunAgentInput { threadId, runId, messages[] }
  │
  ▼
Backend (Express / Lambda)
  AgentCoreHttpAgent signs request with SigV4
  Sets header: X-Amzn-Bedrock-AgentCore-Runtime-Session-Id = threadId
  Runner stores completed run events (SQLite or DynamoDB)      ← Layer 1
  │
  ▼
AgentCore Runtime
  Routes to microVM for runtimeSessionId = "445d34b6..."
  agent.messages accumulates across runs in RAM                 ← Layer 2
  │
  ▼
Agent (Strands + Session Manager Plugin)
  First invocation: _restoreMessages() from AgentCore Memory   ← Layer 3
  Each message: stored as STM event in AgentCore Memory         ← Layer 3
  LTM extraction happens server-side asynchronously             ← Layer 4
  │
  ▼
Response streams back through all layers to the frontend
```

---

## Environment Variables

| Var | Where | Purpose |
|-----|-------|---------|
| `MEMORY_ID` | Agent (.env) | AgentCore Memory resource ID for STM/LTM |
| `RUNNER_TYPE` | Backend (.env) | `sqlite` or `dynamodb` — which runner to use |
| `THREAD_TABLE_NAME` | Backend (.env) | DynamoDB table name for runner |
| `SQLITE_DB_PATH` | Backend (.env) | SQLite file path for runner |
| `OTEL_SERVICE_NAME` | Agent (.env) | Service name in trace spans |
