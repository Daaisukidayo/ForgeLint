"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.Project = void 0;
const node_fs_1 = require("node:fs");
const node_path_1 = require("node:path");
const checkScript_1 = require("../functions/checkScript");
const convert_1 = require("../functions/convert");
const embedded_1 = require("../functions/embedded");
const packages_1 = require("../functions/packages");
const scanScript_1 = require("../functions/scanScript");
const validateRules_1 = require("../functions/validateRules");
const text_1 = require("../utils/text");
const Formatter_1 = require("./Formatter");
const FunctionRegistry_1 = require("./FunctionRegistry");
const Linter_1 = require("./Linter");
const EXTENSIONS = new Set([".js", ".cjs", ".mjs", ".ts", ".cts", ".mts"]);
/** Directory names excluded from the top level of a search. */
const BUILD_DIRS = new Set(["dist", "build", "docs", "coverage"]);
/** Normalizes configuration values that accept either a string or an array. */
const listOf = (value) => (value === undefined ? [] : [value].flat());
const readable = (path) => EXTENSIONS.has((0, node_path_1.extname)(path)) && !/\.d\.[cm]?ts$/.test(path);
const getRelativePath = (path, root) => (0, node_path_1.relative)(root, path).split(node_path_1.sep).join("/");
/** Discovers and checks ForgeScript code across a project. */
class Project {
    config;
    /** Nonfatal warnings from loading extensions and function modules. */
    notes = [];
    keys;
    loaded = null;
    /** Argument helpers initialized alongside the function registry. */
    forge = null;
    /** Available command events. Event validation requires a loaded set of built-in events. */
    events;
    /** The version used for compatibility checks. */
    version;
    /** The absolute project root. */
    root;
    /**
     * Creates a project with the supplied configuration.
     * @param root Base directory for configuration paths. Defaults to the working directory.
     * @throws If the configuration is invalid.
     */
    constructor(config = {}, root = process.cwd()) {
        this.config = config;
        // Use absolute paths so Node resolves local files correctly
        this.root = (0, node_path_1.resolve)(root);
        (0, validateRules_1.validateRules)(config.rules);
        const { indent } = config;
        if (indent !== undefined && indent !== "tab" && !(Number.isInteger(indent) && indent > 0)) {
            throw new Error(`Option indent must be a positive integer or "tab" (got ${JSON.stringify(indent)})`);
        }
        if (config.alignToKey !== undefined && typeof config.alignToKey !== "boolean") {
            throw new Error(`Option alignToKey must be true or false (got ${JSON.stringify(config.alignToKey)})`);
        }
        this.keys = new Set(config.properties === undefined ? ["code"] : listOf(config.properties));
    }
    /** Writes modified files and returns the number of files updated. */
    static write(reports) {
        const changed = reports.filter((report) => report.formatted !== undefined);
        for (const report of changed)
            (0, node_fs_1.writeFileSync)(report.path, report.formatted, "utf8");
        return changed.length;
    }
    /**
     * The cached registry of built-in, extension and configured functions.
     * @throws If the project does not have ForgeScript installed.
     */
    get functions() {
        if (this.loaded)
            return this.loaded;
        const forgescript = (0, packages_1.findPackage)(packages_1.FORGESCRIPT, this.root);
        if (!forgescript) {
            throw new Error(`Package ${packages_1.FORGESCRIPT} is not installed (searched from ${this.root})`);
        }
        const registry = new FunctionRegistry_1.FunctionRegistry();
        const events = new Set();
        const { Arg, ArgType } = require(forgescript);
        this.forge = { Arg, ArgType };
        this.version = require((0, node_path_1.join)(forgescript, "package.json")).version;
        const extensions = this.config.extensions === undefined ? (0, packages_1.extensionsOf)(this.root) : listOf(this.config.extensions);
        // Load extensions first to preserve their overrides
        for (const name of extensions) {
            const dir = (0, packages_1.findPackage)(name, this.root);
            if (dir) {
                this.load(name, () => [
                    ...(0, packages_1.loadNatives)(dir, name, registry, ArgType, (0, packages_1.touchesCaller)(dir)),
                    ...(0, packages_1.loadEvents)(dir, events),
                ]);
            }
            else
                this.notes.push(`Extension ${name} is not installed (its functions and events are unavailable)`);
        }
        this.load("ForgeScript", () => (0, packages_1.loadNatives)((0, node_path_1.join)(forgescript, "dist", "native"), "ForgeScript", registry, ArgType));
        const native = new Set();
        this.load("ForgeScript's events", () => (0, packages_1.loadEvents)((0, node_path_1.join)(forgescript, "dist", "handlers"), native));
        // Skip event validation if the built-in events could not be loaded
        this.events = native.size ? new Set([...native, ...events]) : undefined;
        for (const dir of listOf(this.config.natives)) {
            const full = (0, node_path_1.resolve)(this.root, dir);
            this.load(dir, () => (0, packages_1.loadNatives)(full, dir, registry, ArgType, (0, packages_1.touchesCaller)(full)));
        }
        for (const dir of listOf(this.config.functions)) {
            this.load(dir, () => (0, packages_1.loadCustomFunctions)((0, node_path_1.resolve)(this.root, dir), dir, registry, ArgType));
        }
        for (const name of listOf(this.config.known))
            registry.add(FunctionRegistry_1.FunctionRegistry.loose(name, "known"));
        return (this.loaded = registry);
    }
    /**
     * Discovers JavaScript and TypeScript source files.
     * @param paths Paths to scan. Defaults to the configured include paths or project root.
     * @returns Sorted, unique absolute file paths.
     * @throws If a requested path does not exist.
     */
    files(paths) {
        const targets = paths?.length
            ? paths.map((path) => (0, node_path_1.resolve)(path))
            : listOf(this.config.include ?? ".").map((path) => (0, node_path_1.resolve)(this.root, path));
        const found = new Set();
        for (const target of targets) {
            if (!(0, node_fs_1.existsSync)(target))
                throw new Error(`Path ${target} does not exist`);
            if ((0, node_fs_1.statSync)(target).isDirectory())
                this.walk(target, found, true);
            else if (readable(target))
                found.add(target);
        }
        return [...found].sort();
    }
    /**
     * Checks files and computes formatting changes without writing to disk.
     * @param paths Paths to check. Defaults to the configured include paths or project root.
     * @param brackets Whether to escape misplaced closing brackets before reporting problems.
     * @throws If a requested path or the ForgeScript package is missing.
     */
    check(paths, brackets = false) {
        const scanned = this.files(paths).map((path) => this.scan(path));
        // Include declarations from every file before checking individual calls
        const registry = new FunctionRegistry_1.FunctionRegistry(this.functions.functions);
        for (const { path, text, definitions } of scanned) {
            // Native and custom functions may access variables from the calling context
            const caller = packages_1.CALLER.test(text);
            for (const definition of definitions) {
                const info = (0, convert_1.fromDefinition)(definition, getRelativePath(path, this.root), this.forge);
                registry.add({ ...info, opaque: info.opaque || caller });
            }
        }
        const linter = new Linter_1.Linter(registry, this.config.rules, this.events, this.version);
        const formatter = new Formatter_1.Formatter(registry, this.config.indent);
        const alignToKey = this.config.alignToKey ?? true;
        return scanned.map(({ path, text, codes }) => {
            let current = text;
            let now = codes;
            let result = (0, checkScript_1.checkText)(text, codes, linter, formatter, alignToKey);
            // Reparse after each escape because it may change which bracket closes the call
            for (let left = brackets ? text.split("]").length - 1 : 0; left > 0; left--) {
                const fixes = now.flatMap(({ map }) => {
                    const inside = (at) => at >= map[0] && at <= map[map.length - 1];
                    return result.problems.find((problem) => problem.fix && inside(problem.fix.start))?.fix ?? [];
                });
                if (!fixes.length)
                    break;
                current = (0, Formatter_1.applyEdits)(current, fixes);
                now = this.codesIn(current, path);
                result = (0, checkScript_1.checkText)(current, now, linter, formatter, alignToKey);
            }
            const final = result.formatted ?? current;
            return {
                path,
                file: getRelativePath(path, this.root),
                problems: result.problems,
                // Skip empty placeholders used for event validation
                codes: codes.filter(({ code }) => code).length,
                formatted: final === text ? undefined : final,
            };
        });
    }
    scan(path) {
        const text = (0, node_fs_1.readFileSync)(path, "utf8");
        const { literals, definitions } = (0, scanScript_1.scanScript)(text, this.keys, this.inFunctions(path));
        return { path, text, codes: literals.map((literal) => (0, embedded_1.cook)(text, literal)), definitions };
    }
    codesIn(text, path) {
        return (0, scanScript_1.scanScript)(text, this.keys, this.inFunctions(path)).literals.map((literal) => (0, embedded_1.cook)(text, literal));
    }
    /** Checks whether the file belongs to a configured custom function directory. */
    inFunctions(path) {
        // The module loader reports invalid entries separately
        return listOf(this.config.functions).some((dir) => typeof dir === "string" && path.startsWith((0, node_path_1.resolve)(this.root, dir) + node_path_1.sep));
    }
    /** @param top Apply the default exclusions only at the root of each search. */
    walk(dir, found, top) {
        for (const entry of (0, node_fs_1.readdirSync)(dir, { withFileTypes: true })) {
            const path = (0, node_path_1.join)(dir, entry.name);
            if (entry.name === "node_modules" || entry.name.startsWith("."))
                continue;
            if ((top && BUILD_DIRS.has(entry.name)) || this.excluded(path))
                continue;
            if (entry.isDirectory())
                this.walk(path, found, false);
            else if (entry.isFile() && readable(path))
                found.add(path);
        }
    }
    /** Matches configured exclusions by file name or project-relative path. */
    excluded(path) {
        const file = getRelativePath(path, this.root);
        const name = file.split("/").at(-1);
        return listOf(this.config.exclude).some((pattern) => {
            const clean = pattern.replace(/^\.\//, "").replace(/\/+$/, "");
            return clean === name || clean === file || file.startsWith(`${clean}/`);
        });
    }
    /** Collects loading failures without interrupting the remaining checks. */
    load(what, loader) {
        let failures;
        try {
            failures = loader();
        }
        catch (error) {
            this.notes.push(`Failed to load ${what}: ${error instanceof Error ? error.message : error}`);
            return;
        }
        if (failures.length) {
            this.notes.push(`Failed to load ${(0, text_1.plural)(failures.length, "file")} from ${what}. First error: ${failures[0]}`);
        }
    }
}
exports.Project = Project;
//# sourceMappingURL=Project.js.map