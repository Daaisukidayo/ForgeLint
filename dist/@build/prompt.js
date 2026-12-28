"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.default = prompt;
const node_process_1 = require("node:process");
const promises_1 = require("node:readline/promises");
/** Reads a single answer and releases the terminal even if the prompt is interrupted. */
async function prompt(question) {
    const input = (0, promises_1.createInterface)({ input: node_process_1.stdin, output: node_process_1.stdout });
    try {
        return await input.question(question);
    }
    finally {
        input.close();
    }
}
//# sourceMappingURL=prompt.js.map