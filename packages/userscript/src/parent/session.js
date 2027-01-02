/**
 * Manages per-page session lock and passkey verification for the Userscript host.
 */
export class SessionManager {
  #isLocked = false;
  #passkey = null;

  get isLocked() {
    return this.#isLocked;
  }

  lock(passkey = null) {
    this.#isLocked = true;
    this.#passkey = passkey ? String(passkey).trim() : null;
  }

  unlock() {
    this.#isLocked = false;
    this.#passkey = null;
  }

  verifyPasskey(candidateKey = null) {
    if (!this.#isLocked) return true;
    const cleanKey = candidateKey ? String(candidateKey).trim() : null;
    if (!this.#passkey) return Boolean(cleanKey && cleanKey.length > 0);
    return Boolean(cleanKey && cleanKey === this.#passkey);
  }
}
