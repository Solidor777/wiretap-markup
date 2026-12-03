// The ports the e2e run uses. They are Wiretap's e2e ports: the gate sidecar it starts binds all three.

/** @type {number} The Socket.IO sidecar port (the default `serverUrl` setting of Wiretap). */
export const SIDECAR_PORT = 31416;

/** @type {number} The MCP port of the e2e gate sidecar; differs from the sidecar default 31417. */
export const E2E_MCP_PORT = 31419;

/** @type {number} The loopback port of the e2e gate observer served by Wiretap's `gateSidecar.mjs`. */
export const GATE_OBSERVER_PORT = 31418;
