// src/transport/index.js 鈥?Transport interface contract
//
// Every UI module talks to the backend through a `transport` object
// instead of `invoke()` / `listen()` directly. Two implementations:
//   - tauriTransport (src/transport/tauri.js) 鈥?wraps Tauri IPC
//   - httpTransport  (src/transport/http.js)  鈥?fetch + WebSocket +
//                                                IndexedDB, for PWA
//
// detect.js picks one at app boot. The interface here is the source
// of truth for what UI code can call. Keep the surface small.
//
// NOTE: this is documentation-as-code. JSDoc types are the contract;
// there is no TypeScript at this layer. The two implementations are
// runtime-checked; mismatches surface as method-not-found at the
// call site.

/**
 * @typedef {Object} GatewayChatSendParams
 * @property {string} from             鈥?display name (e.g. "鑰佹澘")
 * @property {string} target_agent_id  鈥?UUID of the target agent
 * @property {string} text             鈥?message body
 * @property {string} conv_id          鈥?conversation id
 *
 * @typedef {Object} GatewayChatDelivery
 * @property {string} event_id         鈥?server-assigned event id
 * @property {string} status           鈥?"accepted" | "queued" | ...
 * @property {number} [message_id]       OB local chat message id
 * @property {string} [route]
 * @property {boolean} [target_connected]
 * @property {number} [delivered_to_connections]
 * @property {boolean} [ack_required]
 *
 * @typedef {Object} GatewayChatEvent
 * @property {string} type             鈥?"chat" | ...
 * @property {string} event_id
 * @property {string} text
 * @property {string} from
 * @property {string} [from_agent_id]
 *
 * @typedef {Object} ChatStreamEnvelope
 * @property {"message"|"status"|"workflow"} kind
 * @property {any} data
 *
 * @typedef {Object} SystemLamp
 * @property {"green"|"yellow"|"red"|string} state
 * @property {string} label
 * @property {string} reason
 * @property {number} ready_agents
 * @property {number} total_agents
 * @property {boolean} gateway_connected
 * @property {string[]} [next_actions]
 *
 * @typedef {Object} GatewayStatus
 * @property {"idle"|"connecting"|"connected"|"ready"|"disconnected"|"error"} state
 * @property {boolean} [has_token]
 * @property {string}  [err]
 * @property {string}  [connection_id]
 *
 * @typedef {Object} OrchestratorAgent
 * @property {string} id
 * @property {string} [name]
 * @property {string} [agent_type]
 * @property {string} [status]
 *
 * @typedef {Object} OrchestratorAgentsResult
 * @property {OrchestratorAgent[]} agents
 * @property {Object<string, any>}  [task_stats]
 *
 * @typedef {Object} OmimaConfig
 * @property {Object} local
 * @property {Object} remote
 * @property {Object} ai
 * @property {string[]} scenarios
 *
 * @typedef {Object} Transport
 * @property {string} kind                 鈥?"tauri" | "http" (informational)
 *
 * // 鈹€鈹€ Gateway / chat 鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€
 * @property {(p: GatewayChatSendParams) => Promise<GatewayChatDelivery | null>} gatewaySend
 * @property {(p: { since_event_id: string }) => Promise<{ events: any[] }>}      gatewayReplay
 * @property {(onEvent: (e: GatewayChatEvent) => void) => Promise<() => void>}    gatewayListen
 * @property {(p?: { since?: number }) => Promise<{ messages: any[] }>}           fetchChatMessages
 * @property {(onEvent: (e: ChatStreamEnvelope) => void) => Promise<() => void>}   chatStreamListen
 * @property {(onStatus: (s: GatewayStatus) => void) => Promise<() => void>}      gatewayStatusListen
 *
 * // 鈹€鈹€ Orchestrator 鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€
 * @property {() => Promise<OrchestratorAgentsResult>} fetchAgents
 * @property {() => Promise<SystemLamp | null>} fetchSystemLamp
 * @property {(p: { task_id: string, step_id?: string, confirmed_by?: string }) => Promise<any>} confirmGateTask
 *
 * // 鈹€鈹€ Config 鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€
 * @property {() => Promise<boolean>} checkConfig
 * @property {() => Promise<OmimaConfig | null>} loadConfig
 * @property {(c: OmimaConfig) => Promise<void>} saveConfig
 * @property {(url: string) => Promise<void>} setOrchestratorUrl
 * @property {(p: { username: string; password: string }) => Promise<string>} loginGateway
 *
 * // 鈹€鈹€ SSH (Tauri-only; http returns a fixed "unsupported" string) 鈹€
 * @property {(p: { hostname: string; port: number }) => Promise<string>} testSshConnection
 */

export {}; // module marker (no runtime exports 鈥?interface is JSDoc only)
