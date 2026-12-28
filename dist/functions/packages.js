"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.touchesCaller = exports.isModule = exports.CALLER = exports.FORGESCRIPT = void 0;
exports.findPackage = findPackage;
exports.projectRoot = projectRoot;
exports.extensionsOf = extensionsOf;
exports.loadNatives = loadNatives;
exports.loadEvents = loadEvents;
exports.loadCustomFunctions = loadCustomFunctions;
const node_fs_1 = require("node:fs");
const node_path_1 = require("node:path");
const convert_1 = require("./convert");
exports.FORGESCRIPT = "@tryforge/forgescript";
/** A file that may export a `NativeFunction`. */
const NATIVE = /\bNativeFunction\s*\(\s*\{/;
/** A file that may export an event handler, e.g. `new DiscordEventHandler({`. */
const EVENT = /EventHandler\s*\(\s*\{/;
/** Detects access to the calling context in modules that use the conventional `ctx` parameter name. */
exports.CALLER = /\bctx\.clone(?:Runtime|Empty)?\(|\.call\(\s*ctx\b|Interpreter\.run\(\s*ctx\b|\.(?:get|set|has|delete)Keyword\(/;
/** Restrict package names to prevent traversal outside `node_modules`. */
const PACKAGE_NAME = /^(?:@[a-z0-9-~][a-z0-9-._~]*\/)?[a-z0-9-~][a-z0-9-._~]*$/i;
function readPackage(dir) {
    try {
        return JSON.parse((0, node_fs_1.readFileSync)((0, node_path_1.join)(dir, "package.json"), "utf8"));
    }
    catch {
        return null;
    }
}
/**
 * Searches parent directories for a package under `node_modules`.
 * @returns The package directory or `null` for missing or invalid package names.
 */
function findPackage(name, from) {
    if (!PACKAGE_NAME.test(name))
        return null;
    for (let dir = from;; dir = (0, node_path_1.dirname)(dir)) {
        const candidate = (0, node_path_1.join)(dir, "node_modules", name);
        if ((0, node_fs_1.existsSync)((0, node_path_1.join)(candidate, "package.json")))
            return candidate;
        if ((0, node_path_1.dirname)(dir) === dir)
            return null;
    }
}
/** Returns the nearest directory containing `package.json`, falling back to the starting directory. */
function projectRoot(from) {
    for (let dir = from;; dir = (0, node_path_1.dirname)(dir)) {
        if ((0, node_fs_1.existsSync)((0, node_path_1.join)(dir, "package.json")))
            return dir;
        if ((0, node_path_1.dirname)(dir) === dir)
            return from;
    }
}
/** Checks whether Node.js treats JavaScript files in this directory as ES modules. */
const isModule = (dir) => readPackage(projectRoot(dir))?.type === "module";
exports.isModule = isModule;
/** Discovers project dependencies that declare ForgeScript as a dependency. */
function extensionsOf(root) {
    const own = readPackage(projectRoot(root));
    if (!own)
        return [];
    const names = Object.keys({ ...own.dependencies, ...own.devDependencies, ...own.optionalDependencies });
    return names.filter((name) => {
        if (name === exports.FORGESCRIPT)
            return false;
        const dir = findPackage(name, root);
        const pkg = dir && readPackage(dir);
        return (!!pkg && [pkg.dependencies, pkg.peerDependencies, pkg.devDependencies].some((deps) => deps?.[exports.FORGESCRIPT]));
    });
}
/** Lists JavaScript modules recursively, excluding hidden directories and `node_modules`. */
function scripts(dir) {
    const found = [];
    for (const entry of (0, node_fs_1.readdirSync)(dir, { withFileTypes: true })) {
        const path = (0, node_path_1.join)(dir, entry.name);
        if (entry.isDirectory()) {
            if (entry.name !== "node_modules" && !entry.name.startsWith("."))
                found.push(...scripts(path));
        }
        else if (entry.name.endsWith(".js"))
            found.push(path);
    }
    return found;
}
const failure = (error, file) => `${file}: ${error instanceof Error ? error.message : error}`;
/** Checks whether any module in the directory accesses the calling context. */
const touchesCaller = (dir) => scripts(dir).some((file) => exports.CALLER.test((0, node_fs_1.readFileSync)(file, "utf8")));
exports.touchesCaller = touchesCaller;
/**
 * Registers native functions without initializing the extension.
 * @param argTypes Argument types from the project's ForgeScript installation.
 * @param opaque Whether the functions may access the caller's variables.
 */
function loadNatives(dir, source, registry, argTypes, opaque = false) {
    const failures = [];
    for (const file of scripts(dir)) {
        // Avoid executing unrelated modules in the package
        if (!NATIVE.test((0, node_fs_1.readFileSync)(file, "utf8")))
            continue;
        try {
            const exported = require(file);
            const fn = exported?.default ?? exported;
            if (typeof fn?.data?.name === "string" && fn.data.name.startsWith("$")) {
                registry.add({ ...(0, convert_1.fromNative)(fn.data, source, argTypes), opaque });
            }
        }
        catch (error) {
            failures.push(failure(error, file));
        }
    }
    return failures;
}
/** Collects event names from exported handlers without registering listeners. */
function loadEvents(dir, events) {
    const failures = [];
    for (const file of scripts(dir)) {
        if (!EVENT.test((0, node_fs_1.readFileSync)(file, "utf8")))
            continue;
        try {
            const handler = require(file).default;
            // Multiple installations of ForgeScript can provide distinct handler classes
            if (typeof handler?.name === "string" && typeof handler.register === "function")
                events.add(handler.name);
        }
        catch (error) {
            failures.push(failure(error, file));
        }
    }
    return failures;
}
/** Loads custom function definitions from individual exports, arrays and `ForgeFunction` instances. */
function loadCustomFunctions(dir, source, registry, argTypes) {
    const failures = [];
    for (const file of scripts(dir)) {
        try {
            const exported = require(file);
            if (!Object.keys(exported).length)
                continue;
            for (const item of [exported.default ?? exported].flat(Infinity)) {
                // ForgeFunction instances store the definition in data
                const data = typeof item?.data?.code === "string" ? item.data : item;
                if (typeof data?.name === "string" && typeof data.code === "string") {
                    registry.add((0, convert_1.fromCustom)(data, source, argTypes), true);
                }
            }
        }
        catch (error) {
            failures.push(failure(error, file));
        }
    }
    return failures;
}
//# sourceMappingURL=packages.js.map