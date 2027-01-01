"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.FunctionRegistry = void 0;
const text_1 = require("../utils/text");
const getFunctionKey = (name) => (name.startsWith("$") ? name : `$${name}`).toLowerCase();
/** Resolves functions and aliases case-insensitively, preferring the longest match. */
class FunctionRegistry {
    /** Maps a lowercased name or alias to its entry. */
    entries = new Map();
    /** Distinct name lengths in descending order. Rebuilt after registration changes. */
    lengths = null;
    constructor(fns = []) {
        for (const fn of fns)
            this.add(fn);
    }
    /** Creates a registry entry without a known argument signature. */
    static loose(name, source, brackets = false) {
        return {
            name: name.startsWith("$") ? name : `$${name}`,
            aliases: [],
            brackets,
            args: [],
            unwrap: false,
            deprecated: false,
            description: "",
            source,
            loose: true,
            // A name alone cannot describe access to the caller's variables
            opaque: true,
        };
    }
    /**
     * Registers a function and its available aliases.
     * @param override Whether to replace an existing function with the same name.
     * @returns Whether the function was added to the registry.
     */
    add(fn, override = false) {
        const key = getFunctionKey(fn.name);
        const taken = this.entries.get(key);
        if (taken && getFunctionKey(taken.fn.name) === key) {
            if (!override)
                return false;
            this.remove(taken.fn);
        }
        this.entries.set(key, { fn, spelling: fn.name });
        for (const alias of fn.aliases) {
            if (!this.entries.has(getFunctionKey(alias)))
                this.entries.set(getFunctionKey(alias), { fn, spelling: alias });
        }
        this.lengths = null;
        return true;
    }
    remove(fn) {
        for (const [key, entry] of this.entries)
            if (entry.fn === fn)
                this.entries.delete(key);
    }
    /** Looks up a name or alias with or without the leading dollar sign. */
    get(name) {
        return this.entries.get(getFunctionKey(name))?.fn;
    }
    /**
     * Finds the longest registered name or alias at the given position.
     * @param index The offset immediately after the dollar sign and any modifiers.
     */
    match(code, index) {
        this.lengths ??= [...new Set([...this.entries.keys()].map((key) => key.length - 1))].sort((a, b) => b - a);
        for (const length of this.lengths) {
            if (index + length > code.length)
                continue;
            const entry = this.entries.get(`$${code.slice(index, index + length).toLowerCase()}`);
            if (entry)
                return { ...entry, length };
        }
        return null;
    }
    /** All registered functions, with each function listed once. */
    get functions() {
        return [...new Set([...this.entries.values()].map((entry) => entry.fn))];
    }
    /** Suggests the closest name or alias when the input resembles a known function. */
    suggest(name) {
        const key = (0, text_1.closest)(name, this.entries.keys());
        return key && this.entries.get(key).spelling;
    }
}
exports.FunctionRegistry = FunctionRegistry;
//# sourceMappingURL=FunctionRegistry.js.map