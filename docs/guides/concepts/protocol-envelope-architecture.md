# Architecture Design Document: Micro-Kernel Protocol Envelope & BridgeDriver Communication

> **Status:** Updated for SRemote v6.0.0 (Unreleased)  
> **Applies to:** `@sremote/sdk` (`BridgeDriver`), `@sremote/shared` (`protocol/envelope.js`, `protocol/result.js`, `events/event-factory.js`), `@sremote/userscript` (Parent Transport & Iframe Controller)  
> **Objective:** Use a flat **`WirePacket` (`{ type, data }`)** protocol across `MessagePort` and `window.postMessage`, pass pure **`SRemoteCommand`** objects into `actions.run(target, cmd, logger)`, emit canonical **`SRemoteEvent`** objects with `causedBy: string | null`, and enforce strict **`ActionResult<T>`** replies.

---

## 1. Architectural Motivation

Cross-context communication between **BridgeDriver** (SDK / Top Window), **Parent Userscript Transport**, and **Iframe Userscript Controller** previously suffered from:

1. **Ad-hoc String Messaging**: Flat `sremote:${action}` string prefixes (`sremote:play`, `sremote:rpc_request`) with inconsistent argument shapes (`data.value`, `data.params`, `data.payload`).
2. **Recursive DOM Scanning (`querySelectorAll('iframe')`)**: Traversing all iframes on every incoming message caused layout thrashing and cross-origin warnings.
3. **Inconsistent Success/Failure Payloads**: Mixed `{ success, result }` objects, booleans, and raw exceptions across drivers.

In **v6.0.0**, legacy `{ id, type, action, payload, meta }` envelopes, Handshake `protocol`/`version` wrapper fields, `isProgrammatic`, and `{ success, result }` coercion are completely removed.

---

## 2. Communication Standard: Flat `WirePacket` (`{ type, data }`)

All packets transmitted across `MessagePort` or `window.postMessage` use the flat `WirePacket` shape defined in `packages/shared/src/protocol/envelope.js`:

```typescript
export interface SRemoteCommand<T = any> {
  id: string | null;
  action: string; // canonical action ID
  value?: T;
  target: string | null;
  source: string; // 'sdk' | 'parent' | 'userscript' | 'programmatic'
}

export interface SRemoteEvent<T = any> {
  eventId: number;
  event: string; // always canonical internally
  target?: any;
  element?: Element | null;
  source: string;
  causedBy: string | null; // 'sdk' | 'parent' | 'userscript' | null (external)
  mediaType: string;
  state?: SRemoteMediaState | null;
  value?: T;
}

export type WirePacket =
  | { type: 'COMMAND'; data: SRemoteCommand }
  | { type: 'ACK'; data: ActionResult }
  | { type: 'EVENT'; data: SRemoteEvent }
  | { type: 'CONTROL'; data: { action: string; payload?: any; instanceId?: string | null } }
  | { type: 'HANDSHAKE'; data: { step: string; sessionId: string; instanceId?: string; payload?: any } };
```

### Canonical `PACKET_TYPE` Classification:

| `PACKET_TYPE` | Purpose | Builder Helper | `data` Contract |
| :--- | :--- | :--- | :--- |
| **`HANDSHAKE`** | 3-way handshake negotiation & `MessagePort` allocation | `createHandshakePacket({ step, sessionId, instanceId?, payload? })` | `{ step, sessionId, instanceId?, payload? }` (no `protocol`/`version`) |
| **`COMMAND`** | Playback, CSS, and iframe inspection requests from Host/SDK to Iframe | `packet.cmd(actionOrCmd, value?, opts?)` | `SRemoteCommand` |
| **`ACK`** | Strict execution result for a `COMMAND` | `packet.ack(cmdId, result, extra?)` | `ActionResult<T>` with `id` |
| **`EVENT`** | Canonical media or lifecycle event stream | `packet.event(ev)` | `SRemoteEvent` built via `toEvent()` |
| **`CONTROL`** | Channel-level 1-way signaling (`ping`, `pong`, `disconnect`, `bridge_post`, `bridge_message`) | `packet.control(action, payload?, instanceId?)` | `{ action, payload?, instanceId? }` |

---

## 3. Strict `ActionResult<T>` Contract (`protocol/result.js`)

Every `ACK` and `SRemoteClient.execute()` call settles with a strict `ActionResult<T>`:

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
    Note over Parent: O(1) lookup portMap.get(target)<br/>Zero querySelectorAll DOM scanning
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
- `packet.parse(raw)`: Validates and decodes incoming envelopes or v5 handshake packets, rejecting malformed frames.
- `packet.cmd`, `packet.ack`, `packet.control`, `packet.event`: Shorthand factories guaranteeing consistent schemas and automatic canonical action ID normalization for `PACKET_TYPE.COMMAND`.

### 5.2. `BridgeDriver` (`packages/sdk/src/drivers/bridge.js`)
- Routes all playback commands through `SRemoteClient._interact()` → `execute()` without local action-mapping switches.
- Normalizes all host responses through `ensureActionResult()`, ensuring `SRemoteClient` never leaks raw exceptions or legacy `{ success, result }` objects.

### 5.3. O(1) Port-to-Instance Indexing (`packages/userscript/src/parent/transport.js`)
- Parent Transport maps each verified target (`HTMLIFrameElement` / internal `channelToken`) directly to its dedicated `MessagePort` upon handshake completion, eliminating recursive DOM scanning.
