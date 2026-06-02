"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.makeLogger = makeLogger;
function makeLogger(prefix) {
    const ts = () => new Date().toISOString();
    return {
        info: (msg, ...a) => console.log(`${ts()} [${prefix}] INFO  ${msg}`, ...a),
        warn: (msg, ...a) => console.warn(`${ts()} [${prefix}] WARN  ${msg}`, ...a),
        error: (msg, ...a) => console.error(`${ts()} [${prefix}] ERROR ${msg}`, ...a),
    };
}
//# sourceMappingURL=logger.js.map