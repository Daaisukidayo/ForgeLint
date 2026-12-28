"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.collectClientCode = collectClientCode;
const forgescript_1 = require("@tryforge/forgescript");
/** Collects code from registered commands, slash commands and custom functions. */
function collectClientCode(client) {
    const found = [];
    const add = (data, label, more) => {
        if (typeof data?.code !== "string" || !data.code)
            return;
        found.push({ code: data.code, path: typeof data.path === "string" ? data.path : null, label, ...more });
    };
    const managers = [client.commands, ...(client.options.extensions ?? []).map((ext) => ext.getCommandManager?.())];
    for (const manager of managers) {
        // Some extensions register events only when a listener is enabled
        const events = new Set(Object.keys(forgescript_1.EventManager.Loaded?.[manager?.handlerName ?? ""] ?? {}));
        for (const command of manager?.toArray() ?? []) {
            const { type, name } = command.data;
            add(command.data, `${type} command ${name ?? ""}`.trim(), {
                event: { type, events },
            });
        }
    }
    const walk = (value) => {
        if (value instanceof Map)
            for (const inner of value.values())
                walk(inner);
        else if (value) {
            const command = value;
            add(command.options, `slash command ${command.name ?? ""}`.trim());
        }
    };
    walk(client.applicationCommands?.["commands"]);
    const functions = client.functions?.["functions"];
    for (const fn of functions?.values() ?? [])
        add(fn.data, `function $${fn.data.name}`, { custom: true });
    return found;
}
//# sourceMappingURL=collectClientCode.js.map