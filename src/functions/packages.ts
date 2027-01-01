import { existsSync, readFileSync, readdirSync } from "node:fs"
import { dirname, join } from "node:path"
import { FunctionRegistry } from "../structures/FunctionRegistry"
import { type ArgTypes, fromCustom, fromNative } from "./convert"

export const FORGESCRIPT = "@tryforge/forgescript"

/** A file that may export a `NativeFunction`. */
const NATIVE = /\bNativeFunction\s*\(\s*\{/

/** A file that may export an event handler, e.g. `new DiscordEventHandler({`. */
const EVENT = /EventHandler\s*\(\s*\{/

/** Detects access to the calling context in modules that use the conventional `ctx` parameter name. */
export const CALLER =
    /\bctx\.clone(?:Runtime|Empty)?\(|\.call\(\s*ctx\b|Interpreter\.run\(\s*ctx\b|\.(?:get|set|has|delete)Keyword\(/

/** Restrict package names to prevent traversal outside `node_modules`. */
const PACKAGE_NAME = /^(?:@[a-z0-9-~][a-z0-9-._~]*\/)?[a-z0-9-~][a-z0-9-._~]*$/i

interface IPackageJson {
    type?: string
    dependencies?: Record<string, string>
    devDependencies?: Record<string, string>
    peerDependencies?: Record<string, string>
    optionalDependencies?: Record<string, string>
}

function readPackage(dir: string): IPackageJson | null {
    try {
        return JSON.parse(readFileSync(join(dir, "package.json"), "utf8"))
    } catch {
        return null
    }
}

/**
 * Searches parent directories for a package under `node_modules`.
 * @returns The package directory or `null` for missing or invalid package names.
 */
export function findPackage(name: string, from: string): string | null {
    if (!PACKAGE_NAME.test(name)) return null

    for (let dir = from; ; dir = dirname(dir)) {
        const candidate = join(dir, "node_modules", name)
        if (existsSync(join(candidate, "package.json"))) return candidate
        if (dirname(dir) === dir) return null
    }
}

/** Returns the nearest directory containing `package.json`, falling back to the starting directory. */
export function projectRoot(from: string) {
    for (let dir = from; ; dir = dirname(dir)) {
        if (existsSync(join(dir, "package.json"))) return dir
        if (dirname(dir) === dir) return from
    }
}

/** Checks whether Node.js treats JavaScript files in this directory as ES modules. */
export const isModule = (dir: string) => readPackage(projectRoot(dir))?.type === "module"

/** Discovers project dependencies that declare ForgeScript as a dependency. */
export function extensionsOf(root: string): string[] {
    const own = readPackage(projectRoot(root))
    if (!own) return []

    const names = Object.keys({ ...own.dependencies, ...own.devDependencies, ...own.optionalDependencies })
    return names.filter((name) => {
        if (name === FORGESCRIPT) return false

        const dir = findPackage(name, root)
        const pkg = dir && readPackage(dir)
        return (
            !!pkg && [pkg.dependencies, pkg.peerDependencies, pkg.devDependencies].some((deps) => deps?.[FORGESCRIPT])
        )
    })
}

/** Lists JavaScript modules recursively, excluding hidden directories and `node_modules`. */
function scripts(dir: string): string[] {
    const found: string[] = []

    for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const path = join(dir, entry.name)
        if (entry.isDirectory()) {
            if (entry.name !== "node_modules" && !entry.name.startsWith(".")) found.push(...scripts(path))
        } else if (entry.name.endsWith(".js")) found.push(path)
    }

    return found
}

const failure = (error: unknown, file: string) => `${file}: ${error instanceof Error ? error.message : error}`

/** Checks whether any module in the directory accesses the calling context. */
export const touchesCaller = (dir: string) => scripts(dir).some((file) => CALLER.test(readFileSync(file, "utf8")))

/**
 * Registers native functions without initializing the extension.
 * @param argTypes Argument types from the project's ForgeScript installation.
 * @param opaque Whether the functions may access the caller's variables.
 */
export function loadNatives(
    dir: string,
    source: string,
    registry: FunctionRegistry,
    argTypes?: ArgTypes,
    opaque = false
) {
    const failures: string[] = []

    for (const file of scripts(dir)) {
        // Avoid executing unrelated modules in the package
        if (!NATIVE.test(readFileSync(file, "utf8"))) continue

        try {
            const exported = require(file)
            const fn = exported?.default ?? exported
            if (typeof fn?.data?.name === "string" && fn.data.name.startsWith("$")) {
                registry.add({ ...fromNative(fn.data, source, argTypes), opaque })
            }
        } catch (error) {
            failures.push(failure(error, file))
        }
    }

    return failures
}

/** Collects event names from exported handlers without registering listeners. */
export function loadEvents(dir: string, events: Set<string>) {
    const failures: string[] = []

    for (const file of scripts(dir)) {
        if (!EVENT.test(readFileSync(file, "utf8"))) continue

        try {
            const handler = require(file).default
            // Multiple installations of ForgeScript can provide distinct handler classes
            if (typeof handler?.name === "string" && typeof handler.register === "function") events.add(handler.name)
        } catch (error) {
            failures.push(failure(error, file))
        }
    }

    return failures
}

/** Loads custom function definitions from individual exports, arrays and `ForgeFunction` instances. */
export function loadCustomFunctions(dir: string, source: string, registry: FunctionRegistry, argTypes?: ArgTypes) {
    const failures: string[] = []

    for (const file of scripts(dir)) {
        try {
            const exported = require(file)
            if (!Object.keys(exported).length) continue

            for (const item of [exported.default ?? exported].flat(Infinity)) {
                // ForgeFunction instances store the definition in data
                const data = typeof item?.data?.code === "string" ? item.data : item
                if (typeof data?.name === "string" && typeof data.code === "string") {
                    registry.add(fromCustom(data, source, argTypes), true)
                }
            }
        } catch (error) {
            failures.push(failure(error, file))
        }
    }

    return failures
}
