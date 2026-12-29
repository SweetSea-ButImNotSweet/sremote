# Architecture Design Document: Zero-Dependency Hierarchical FSM Engine

> **Status:** Architecture Design Document (Approved)  
> **Applies to:** `@sremote/shared`, `@sremote/sdk`, `@sremote/userscript` (v4.0+)  
> **Objective:** Completely eliminate race conditions, ghost states, listener leaks, and timer polling loops during cross-origin media lifecycle management.

---

## 1. Background & Problem Statement

In SRemote versions prior to v4.0:
- **Heuristics & Flag-based State**: Connection and media states were tracked separately using scattered boolean flags (`isReady`, `connected`, `hasMedia`) and continuous `setInterval` polling loops.
- **Race Conditions on Media Swaps**: When an iframe changed video (e.g. Single Page App navigation on YouTube replacing video inside the same `<video>` element or re-mounting), `pause`, `play`, and `loadstart` events fired out of order. This left the client SDK stuck in stale states or conflated physical disconnection (`DISCONNECTED`) with temporary media detachment (`NO_MEDIA`).
- **Non-deterministic State Transitions**: Lack of formal transition rules allowed SDK commands like `play()` to fire before the physical `MessagePort` handshake completed.

---

## 2. Hierarchical State Architecture

The FSM engine is designed around a **Two-Level Hierarchy**:

```mermaid
stateDiagram-v2
    [*] --> DISCONNECTED

    state "Root Transport State (Global)" as Transport {
        DISCONNECTED --> CONNECTING : connect()
        CONNECTING --> CONNECTED : handshake_ack
        CONNECTING --> DISCONNECTED : timeout / abort
        CONNECTED --> DISCONNECTED : port_closed / page_unload
        CONNECTED --> TERMINATED : destroy()
        DISCONNECTED --> TERMINATED : destroy()
    }

    state "Nested Media State (Per-Instance, active only when CONNECTED)" as Media {
        [*] --> NO_MEDIA
        NO_MEDIA --> READY : video_detected / rVFC
        READY --> PLAYING : play
        PLAYING --> PAUSED : pause
        PAUSED --> PLAYING : resume
        PLAYING --> ENDED : ended
        PAUSED --> READY : seek / reset
        ENDED --> READY : replay
        READY --> NO_MEDIA : element_detached / swap
        PLAYING --> NO_MEDIA : element_detached
        PAUSED --> NO_MEDIA : element_detached
    }

    Transport --> Media : Transport = CONNECTED
```

### 2.1. Level 1: Root Transport State (Global)
Manages the physical transport channel (Window Events, MessagePort, Bridge).
- **`DISCONNECTED`**: No communication channel established.
- **`CONNECTING`**: Handshake negotiation in progress (awaiting announcement or challenge response).
- **`CONNECTED`**: Two-way transport verified and ready to transmit RPC protocol envelopes.
- **`TERMINATED`**: Transport permanently disposed (unmount, destroy).

### 2.2. Level 2: Nested Media State (Per-Instance)
Active only when Root Transport is `CONNECTED`. If Transport transitions to `DISCONNECTED`, Media State automatically resets to `NO_MEDIA`.
- **`NO_MEDIA`**: Transport is connected, but no `<video>`/`<audio>` element is mounted in the frame.
- **`READY`**: Media element is mounted, metadata loaded (`readyState >= 2`), ready to receive commands.
- **`PLAYING`**: Media is actively rendering video frames or audio.
- **`PAUSED`**: Media is currently paused.
- **`ENDED`**: Playback has reached the end of stream.

---

## 3. Synchronization & Topology

```mermaid
sequenceDiagram
    participant App as Web Host (SDK Client)
    participant SDK_FSM as SDK Client FSM (Mirror)
    participant Channel as MessagePort Transport
    participant US_FSM as Userscript FSM (Source of Truth)
    participant DOM as Native HTMLMediaElement

    App->>SDK_FSM: client.play(targetId)
    Note over SDK_FSM: pendingAction = 'play'<br/>FSM retains PAUSED/READY
    SDK_FSM->>Channel: RPC Envelope { action: 'play' }
    Channel->>DOM: videoElement.play()
    DOM-->>US_FSM: Event 'playing'
    US_FSM->>US_FSM: transitionMedia(PLAYING)
    US_FSM->>Channel: Event Envelope { type: 'STATE_CHANGE', state: 'PLAYING' }
    Channel-->>SDK_FSM: Synchronize Event
    Note over SDK_FSM: transitionMedia(PLAYING)<br/>pendingAction = null
```

### 3.1. Userscript FSM (Single Source of Truth)
The Userscript Iframe Agent holds the definitive authoritative state. It observes the native DOM element via `MutationObserver` and `requestVideoFrameCallback` (rVFC), guaranteeing frame-accurate state transitions with zero polling.

### 3.2. SDK Client FSM (Passive Mirror)
The SDK Client runs a mirror FSM that transitions deterministically upon receiving event envelopes from the transport channel. While an action is in-flight, it sets `pendingAction = 'play'` without preemptively flipping state, preventing UI jitter.

### 3.3. Multi-Instance Topology
- **1 Global Transport FSM**: Governs top-window connectivity with the Userscript host bridge.
- **`Map<instanceId, InstanceMediaFSM>`**: Each iframe/player instance maintains an isolated Media Sub-FSM. Player A can be `PLAYING` while Player B is `PAUSED` or `NO_MEDIA`.

---

## 4. Technical Specification of the FSM Engine (`@sremote/shared`)

`HierarchicalFSM` (`packages/shared/src/state/fsm.js`) is a lightweight (~115 LoC, zero external dependencies) deterministic state machine:

### 4.1. States & Transition API
- **`TransportState`**: `DISCONNECTED`, `CONNECTING`, `CONNECTED`, `TERMINATED`
- **`MediaState`**: `NONE` (active whenever transport is not `CONNECTED`), `NO_MEDIA`, `READY`, `PLAYING`, `PAUSED`, `ENDED`

```javascript
const fsm = createFSM({ transportState: TransportState.DISCONNECTED });

fsm.transitionTransport(TransportState.CONNECTING, { reason: 'connect' });
fsm.transitionTransport(TransportState.CONNECTED, { mode: 'userscript' });
fsm.transitionMedia(MediaState.READY);

const unbind = fsm.onChange((state, changeEvent) => {
  // changeEvent: { type: 'transport' | 'media', from, to, meta }
});

fsm.destroy(); // Transitions to TERMINATED, resets mediaState to NONE, notifies listeners, clears set
```

---

## 5. Safe Action Dispatch Matrix (`canExecute(action)`)

`fsm.canExecute(action)` checks `TransportState.CONNECTED` and reads `ACTION_REGISTRY[action].category` directly:

| Current FSM State | Allowed Commands | Blocked / Buffered in Auto-Queue |
| :--- | :--- | :--- |
| **`DISCONNECTED` / `CONNECTING`** | None (`canExecute` returns `false`; `SRemoteClient` buffers in Auto-Queue) | All action commands |
| **`CONNECTED` + `NO_MEDIA`** | Non-media actions (`viewport`, `source`, e.g., `load`, `fullscreen`) | Media actions (`playback`, `timeline`, `audio`, `tracks`, `playlist`) |
| **`CONNECTED` + `READY` / `PLAYING` / `PAUSED` / `ENDED`** | All actions in `ACTION_REGISTRY` | None |
| **`TERMINATED`** | No commands allowed (`canExecute` returns `false`) | All |
