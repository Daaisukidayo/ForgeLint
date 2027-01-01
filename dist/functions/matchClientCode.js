"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.matchClientCode = matchClientCode;
const node_fs_1 = require("node:fs");
const node_path_1 = require("node:path");
const text_1 = require("../utils/text");
const collectClientCode_1 = require("./collectClientCode");
const embedded_1 = require("./embedded");
const scanScript_1 = require("./scanScript");
const CODE_KEYS = new Set(["code"]);
function read(file) {
    try {
        const text = (0, node_fs_1.readFileSync)(file, "utf8");
        return {
            text,
            starts: (0, text_1.lineStarts)(text),
            codes: (0, scanScript_1.scanScript)(text, CODE_KEYS).literals.map((literal) => (0, embedded_1.cook)(text, literal)),
        };
    }
    catch {
        // Use block-relative positions when the source file is unavailable
        return null;
    }
}
/** Matches each registered command or function to one source literal per check. */
function* matchClientCode(client) {
    const files = new Map();
    const used = new Set();
    for (const entry of (0, collectClientCode_1.collectClientCode)(client)) {
        const file = entry.path && (0, node_path_1.resolve)(entry.path);
        if (file && !files.has(file))
            files.set(file, read(file));
        const source = file ? files.get(file) : null;
        const embedded = source?.codes.find((item) => !used.has(item) && item.code === entry.code && (!item.event || item.event.name === entry.event?.type));
        if (embedded)
            used.add(embedded);
        yield { ...entry, path: file, embedded, source: embedded ? source : null };
    }
}
//# sourceMappingURL=matchClientCode.js.map