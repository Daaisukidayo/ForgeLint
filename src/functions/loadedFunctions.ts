import { type ForgeClient, FunctionManager, type NativeFunction } from "@tryforge/forgescript"
import { dirname, join, sep } from "node:path"
import { FunctionRegistry } from "../structures/FunctionRegistry"
import type { IForgeLintOptions } from "../types"
import { fromNative } from "./convert"
import { projectRoot, touchesCaller } from "./packages"

/** The last registry and the functions it was built from. */
let cache: { functions: NativeFunction[]; registry: FunctionRegistry } | null = null

const DIST = dirname(require.resolve("@tryforge/forgescript"))

/** Where ForgeScript loads its own native functions from. */
const NATIVES = join(DIST, "native") + sep

/** The version of ForgeScript loaded by the client. */
export const forgeVersion: string = require(join(DIST, "..", "package.json")).version

/** Maps a package folder to whether it runs code with the caller's context. */
const callers = new Map<string, boolean>()

/** Determines whether a function may run code in the calling context. */
function opaque(fn: NativeFunction) {
    // Custom functions have no native module path
    if (!fn.path) return true
    if (fn.path.startsWith(NATIVES)) return false

    const dir = projectRoot(dirname(fn.path))
    if (!callers.has(dir)) callers.set(dir, touchesCaller(dir))
    return callers.get(dir)!
}

/**
 * Returns the registry of functions loaded by ForgeScript and its extensions.
 * The registry is rebuilt when the list of loaded functions changes.
 */
export function loadedFunctions() {
    const functions = [...(FunctionManager["Functions"] as Map<string, NativeFunction>).values()]

    if (!cache || cache.functions.length !== functions.length || cache.functions.some((fn, i) => fn !== functions[i])) {
        // Built-in behavior checks depend on the ForgeScript source identifier
        const infos = functions.map((fn) => ({
            ...fromNative(fn.data, fn.path?.startsWith(NATIVES) ? "ForgeScript" : "loaded"),
            opaque: opaque(fn),
            // ForgeScript declares no output for custom functions, which have no path
            ...(!fn.path && { output: ["Unknown"] }),
        }))
        cache = { functions, registry: new FunctionRegistry(infos) }
    }

    return cache.registry
}

/** Returns the rule overrides configured for this client, if available. */
export function rulesOf(client: ForgeClient) {
    const extension = client.options.extensions?.find((ext) => ext.name === "ForgeLint")
    return (extension as { options?: IForgeLintOptions } | undefined)?.options?.rules
}
