/**
 * Standardized Handshake Contract (SRemote Handshake v5)
 *
 * Emits flat `WirePacket` objects with `{ type: 'HANDSHAKE', data }`:
 *   Iframe -> Parent: SYN (via window.postMessage)
 *   Parent -> Iframe: SYN_ACK (via window.postMessage, transferring MessagePort)
 *   Iframe -> Parent: ACK (sent directly over the private MessagePort)
 */

export const HANDSHAKE_STEPS = Object.freeze({ SYN: 'SYN', SYN_ACK: 'SYN_ACK', ACK: 'ACK', DISCOVER: 'DISCOVER', RESET: 'RESET' });

/**
 * Creates a flat Handshake `WirePacket`.
 *
 * @param {Object} options
 * @param {string} options.step - 'SYN' | 'SYN_ACK' | 'ACK' | 'DISCOVER' | 'RESET'
 * @param {string} options.sessionId - Unique session identifier
 * @param {string|null} [options.instanceId=null] - Target or assigned instance ID
 * @param {Object|null} [options.payload=null] - Additional metadata or payload
 * @returns {{ type: 'HANDSHAKE', data: Object }}
 */
export function createHandshakePacket({ step, sessionId, instanceId = null, payload = null }) {
  const normalizedStep = String(step || '').toUpperCase();
  if (!HANDSHAKE_STEPS[normalizedStep]) {
    throw new Error(`[SRemote:Handshake] Invalid handshake step: ${step}`);
  }

  return {
    type: 'HANDSHAKE',
    data: {
      step: normalizedStep,
      sessionId: String(sessionId || ''),
      ...(instanceId ? { instanceId: String(instanceId) } : {}),
      ...(payload && typeof payload === 'object' ? { payload } : {}),
    },
  };
}

/**
 * Validates whether an incoming message is a flat Handshake `WirePacket`.
 *
 * @param {*} msg
 * @returns {boolean}
 */
export function isHandshakePacket(msg) {
  const data = msg?.data;
  return Boolean(
    msg &&
      typeof msg === 'object' &&
      msg.type === 'HANDSHAKE' &&
      data &&
      typeof data === 'object' &&
      typeof data.step === 'string' &&
      HANDSHAKE_STEPS[data.step.toUpperCase()] &&
      typeof data.sessionId === 'string' &&
      data.sessionId.length > 0,
  );
}
