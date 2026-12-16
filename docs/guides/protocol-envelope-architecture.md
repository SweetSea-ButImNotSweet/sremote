# Architecture Design Document: Micro-Kernel Protocol Envelope & BridgeDriver Communication

> **Status:** Implemented in SRemote v5.0.0  
> **Applies to:** `@sremote/sdk` (`BridgeDriver`), `@sremote/shared` (`protocol/envelope.js`, `protocol/result.js`), `@sremote/userscript` (Parent Transport & Iframe Controller)  
> **Objective:** Replace legacy string postMessages (`sremote:${action}`) with an immutable **Micro-Kernel Protocol Envelope** (`PACKET_TYPE`), enforce strict **`ActionResult<T>`** payloads, eliminate recursive DOM scanning, and unify two-way driver dispatch.

---

## 1. Architectural Motivation

Cross-context communication between **BridgeDriver** (SDK / Top Window), **Parent Userscript Transport**, and **Iframe Userscript Controller** previously suffered from:

1. **Ad-hoc String Messaging**: Flat `sremote:${action}` string prefixes (`sremote:play`, `sremote:rpc_request`) with inconsistent argument shapes (`data.value`, `data.params`, `data.payload`).
2. **Recursive DOM Scanning (`querySelectorAll('iframe')`)**: Traversing all iframes on every incoming message caused layout thrashing and cross-origin warnings.
3. **Inconsistent Success/Failure Payloads**: Mixed `{ success, result }` objects, booleans, and raw exceptions across drivers.

In **v5.0.0**, all legacy v4.x wire shims (`sremote:*` packets and `{ success, result }` coercion) are completely removed.

---

## 2. Communication Standard: `PACKET_TYPE` & Immutable Envelope

All packets transmitted across `MessagePort` or `window.postMessage` use the immutable envelope defined in `packages/shared/src/protocol/envelope.js`:

```typescript
export interface SRemoteEnvelope<T = any> {
  /** Unique Packet ID (e.g. pkt_<timestamp36>_<counter36>) for request/response correlation */
  id: string;

  /** Canonical PACKET_TYPE member */
  type:
    | 'RPC_REQUEST'
    | 'RPC_RESPONSE'
    | 'COMMAND'
    | 'COMMAND_ACK'
    | 'EVENT'
    | 'HANDSHAKE'
    | 'HEARTBEAT'
    | 'CONTROL';

  /** Canonical action ID (resolved via ACTION_REGISTRY for COMMAND) or event name */
  action: string;

  /** Standardized payload (COMMAND_ACK & RPC_RESPONSE always carry ActionResult<T>) */
  payload: T;

  /** Frozen contextual metadata */
  meta: {
    timestamp: number;
    source: string;
    instanceId: string | null;
    passkey?: string | null;
    isProgrammatic?: boolean;
  };
}
```

### Canonical `PACKET_TYPE` Classification:

| `PACKET_TYPE` | Purpose | Builder Helper | Payload Contract |
| :--- | :--- | :--- | :--- |
| **`HANDSHAKE`** | 3-way handshake negotiation & `MessagePort` allocation | `packet.create(...)` | Handshake metadata & capabilities |
| **`COMMAND`** | Playback/control command from Host/SDK to Iframe | `packet.cmd(action, value, meta)` | `{ value }` (action normalized via `resolveActionId`) |
| **`COMMAND_ACK`** | Strict execution result for a `COMMAND` | `packet.ack(cmdId, result, meta)` | Strict `ActionResult<T>` (`{ ok, data, error }`) |
| **`RPC_REQUEST`** | Custom RPC invocation from Host to Iframe | `packet.rpcReq(action, params, meta)` | Arbitrary `params` |
| **`RPC_RESPONSE`** | Strict execution result for an `RPC_REQUEST` | `packet.rpcRes(rpcId, result, meta)` | Strict `ActionResult<T>` (`{ ok, data, error }`) |
| **`EVENT`** | Normalized media or lifecycle event stream | `packet.event(eventName, payload, meta)` | Event snapshot / payload |
| **`CONTROL`** | Control-plane signaling (e.g. CSS, metadata, sync) | `packet.control(action, payload, meta)` | Control payload |
| **`HEARTBEAT`** | Transport liveness probe | `packet.create(...)` | `ping` / `pong` |

---

## 3. Strict `ActionResult<T>` Contract (`protocol/result.js`)

Every `COMMAND_ACK`, `RPC_RESPONSE`, and `SRemoteClient.execute()` call settles with a strict `ActionResult<T>`:

```typescript
export interface ActionResult<T = any> {
  ok: boolean;
  data: T | null;
  error: {
    code: ERROR_CODE;
    message: string;
  } | null;
}
```

- Builders exported from `@sremote/shared/public`: `ok(data?, extra?)`, `fail(code, message, extra?)`, `isActionResult(value)`, and `ERROR_CODE`.
- Internal boundary helper: `ensureActionResult(raw)` normalizes driver/handler outputs without legacy `{ success, result }` coercion.

---

## 4. End-to-End Dataflow Architecture

```mermaid
sequenceDiagram
    autonumber
    participant Client as SDK (SRemoteClient)
    participant Bridge as BridgeDriver (@sremote/sdk)
    participant Parent as Parent Transport (@sremote/userscript)
    participant Port as Dedicated MessagePort (1-to-1)
    participant Iframe as Iframe Dispatcher (@sremote/userscript)
    participant Player as Native Video / MediaSession

    Client->>Bridge: execute('play', undefined, context)
    Bridge->>Parent: dispatchCommand(packet.cmd('play', undefined, meta))
    Note over Parent: O(1) lookup portMap.get(instanceId)<br/>Zero querySelectorAll DOM scanning
    Parent->>Port: port.postMessage(envelope)
    Port->>Iframe: onmessage(envelope)
    Note over Iframe: packet.parse() + ACTION_REGISTRY + FSM check
    Iframe->>Player: video.play()
    Iframe->>Port: port.postMessage(packet.ack(cmd.id, ok(...)))
    Port-->>Parent: Correlate by packet.id
    Parent-->>Bridge: Return strict ActionResult<T>
    Player-->>Iframe: Event 'playing'
    Iframe->>Port: port.postMessage(packet.event('playing', snapshot))
    Port-->>Parent: Forward to instance listeners
    Parent-->>Bridge: Trigger canonical event callback
    Bridge-->>Client: Update Client Mirror FSM & emit dialect event
```

---

## 5. Key Implementation Details

### 5.1. `packet` Namespace (`packages/shared/src/protocol/envelope.js`)
- `packet.create({ type, action, payload, id, meta, freeze })`: Builds a frozen envelope and automatically resolves canonical action IDs for `PACKET_TYPE.COMMAND`.
- `packet.parse(raw)`: Validates and decodes incoming envelopes or v4 handshake packets, rejecting malformed frames.
- `packet.cmd`, `packet.ack`, `packet.rpcReq`, `packet.rpcRes`, `packet.control`, `packet.event`: Shorthand factories guaranteeing consistent schemas.

### 5.2. `BridgeDriver` (`packages/sdk/src/drivers/bridge.js`)
- Routes all playback commands through `SRemoteClient._interact()` → `execute()` without local action-mapping switches.
- Normalizes all host responses through `ensureActionResult()`, ensuring `SRemoteClient` never leaks raw exceptions or legacy `{ success, result }` objects.

### 5.3. O(1) Port-to-Instance Indexing (`packages/userscript/src/parent/transport.js`)
- Parent Transport maps each verified `instanceId` directly to its dedicated `MessagePort` upon handshake completion, eliminating recursive DOM scanning.
