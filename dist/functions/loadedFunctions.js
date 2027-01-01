"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.forgeVersion = void 0;
exports.loadedFunctions = loadedFunctions;
exports.rulesOf = rulesOf;
const forgescript_1 = require("@tryforge/forgescript");
const node_path_1 = require("node:path");
const FunctionRegistry_1 = require("../structures/FunctionRegistry");
const convert_1 = require("./convert");
const packages_1 = require("./packages");
/** The last registry and the functions it was built from. */
let cache = null;
const DIST = (0, node_path_1.dirname)(require.resolve("@tryforge/forgescript"));
/** Where ForgeScript loads its own native functions from. */
const NATIVES = (0, node_path_1.join)(DIST, "native") + node_path_1.sep;
/** The version of ForgeScript loaded by the client. */
exports.forgeVersion = require((0, node_path_1.join)(DIST, "..", "package.json")).version;
/** Maps a package folder to whether it runs code with the caller's context. */
const callers = new Map();
/** Determines whether a function may run code in the calling context. */
function opaque(fn) {
    // Custom functions have no native module path
    if (!fn.path)
        return true;
    if (fn.path.startsWith(NATIVES))
        return false;
    const dir = (0, packages_1.projectRoot)((0, node_path_1.dirname)(fn.path));
    if (!callers.has(dir))
        callers.set(dir, (0, packages_1.touchesCaller)(dir));
    return callers.get(dir);
}
/**
 * Returns the registry of functions loaded by ForgeScript and its extensions.
 * The registry is rebuilt when the list of loaded functions changes.
 */
function loadedFunctions() {
    const functions = [...forgescript_1.FunctionManager["Functions"].values()];
    if (!cache || cache.functions.length !== functions.length || cache.functions.some((fn, i) => fn !== functions[i])) {
        // Built-in behavior checks depend on the ForgeScript source identifier
        const infos = functions.map((fn) => ({
            ...(0, convert_1.fromNative)(fn.data, fn.path?.startsWith(NATIVES) ? "ForgeScript" : "loaded"),
            opaque: opaque(fn),
            // ForgeScript declares no output for custom functions, which have no path
            ...(!fn.path && { output: ["Unknown"] }),
        }));
        cache = { functions, registry: new FunctionRegistry_1.FunctionRegistry(infos) };
    }
    return cache.registry;
}
/** Returns the rule overrides configured for this client, if available. */
function rulesOf(client) {
    const extension = client.options.extensions?.find((ext) => ext.name === "ForgeLint");
    return extension?.options?.rules;
}
//# sourceMappingURL=loadedFunctions.js.map