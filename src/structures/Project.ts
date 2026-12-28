import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs"
import { extname, join, relative, resolve, sep } from "node:path"
import { checkText } from "../functions/checkScript"
import { type IForgeArguments, fromDefinition } from "../functions/convert"
import { type IEmbedded, cook } from "../functions/embedded"
import {
    CALLER,
    FORGESCRIPT,
    extensionsOf,
    findPackage,
    loadCustomFunctions,
    loadEvents,
    loadNatives,
    touchesCaller,
} from "../functions/packages"
import { type IDefinition, scanScript } from "../functions/scanScript"
import { validateRules } from "../functions/validateRules"
import { plural } from "../utils/text"
import type { IForgeLintConfig, IProblem } from "../types"
import { Formatter, applyEdits } from "./Formatter"
import { FunctionRegistry } from "./FunctionRegistry"
import { Linter } from "./Linter"

const EXTENSIONS = new Set([".js", ".cjs", ".mjs", ".ts", ".cts", ".mts"])

/** Directory names excluded from the top level of a search. */
const BUILD_DIRS = new Set(["dist", "build", "docs", "coverage"])

/** Lint results and optional formatting changes for a source file or generated block. */
export interface IFileReport {
    /** The absolute source path, or an empty string for code without a file. */
    path: string
    /** The display path relative to the project root or a command label. */
    file: string
    /** Problems with offsets and positions relative to this file or code block. */
    problems: IProblem[]
    /** The number of code blocks checked. */
    codes: number
    /** The updated file contents, present only when formatting changes the file. */
    formatted?: string
}

interface IScanned {
    path: string
    text: string
    codes: IEmbedded[]
    definitions: IDefinition[]
}

/** Normalizes configuration values that accept either a string or an array. */
const listOf = (value: string | string[] | undefined) => (value === undefined ? [] : [value].flat())

const readable = (path: string) => EXTENSIONS.has(extname(path)) && !/\.d\.[cm]?ts$/.test(path)

const getRelativePath = (path: string, root: string) => relative(root, path).split(sep).join("/")

/** Discovers and checks ForgeScript code across a project. */
export class Project {
    /** Nonfatal warnings from loading extensions and function modules. */
    public readonly notes: string[] = []
    private readonly keys: Set<string>
    private loaded: FunctionRegistry | null = null
    /** Argument helpers initialized alongside the function registry. */
    private forge: IForgeArguments | null = null
    /** Available command events. Event validation requires a loaded set of built-in events. */
    private events?: Set<string>
    /** The version used for compatibility checks. */
    private version?: string
    /** The absolute project root. */
    public readonly root: string

    /**
     * Creates a project with the supplied configuration.
     * @param root Base directory for configuration paths. Defaults to the working directory.
     * @throws If the configuration is invalid.
     */
    public constructor(
        public readonly config: IForgeLintConfig = {},
        root = process.cwd()
    ) {
        // Use absolute paths so Node resolves local files correctly
        this.root = resolve(root)
        validateRules(config.rules)

        const { indent } = config
        if (indent !== undefined && indent !== "tab" && !(Number.isInteger(indent) && indent > 0)) {
            throw new Error(`Option indent must be a positive integer or "tab" (got ${JSON.stringify(indent)})`)
        }

        if (config.alignToKey !== undefined && typeof config.alignToKey !== "boolean") {
            throw new Error(`Option alignToKey must be true or false (got ${JSON.stringify(config.alignToKey)})`)
        }

        this.keys = new Set(config.properties === undefined ? ["code"] : listOf(config.properties))
    }

    /** Writes modified files and returns the number of files updated. */
    public static write(reports: IFileReport[]) {
        const changed = reports.filter((report) => report.formatted !== undefined)
        for (const report of changed) writeFileSync(report.path, report.formatted!, "utf8")
        return changed.length
    }

    /**
     * The cached registry of built-in, extension and configured functions.
     * @throws If the project does not have ForgeScript installed.
     */
    public get functions() {
        if (this.loaded) return this.loaded

        const forgescript = findPackage(FORGESCRIPT, this.root)
        if (!forgescript) {
            throw new Error(`Package ${FORGESCRIPT} is not installed (searched from ${this.root})`)
        }

        const registry = new FunctionRegistry()
        const events = new Set<string>()
        const { Arg, ArgType } = require(forgescript) as IForgeArguments
        this.forge = { Arg, ArgType }
        this.version = require(join(forgescript, "package.json")).version
        const extensions =
            this.config.extensions === undefined ? extensionsOf(this.root) : listOf(this.config.extensions)

        // Load extensions first to preserve their overrides
        for (const name of extensions) {
            const dir = findPackage(name, this.root)
            if (dir) {
                this.load(name, () => [
                    ...loadNatives(dir, name, registry, ArgType, touchesCaller(dir)),
                    ...loadEvents(dir, events),
                ])
            } else this.notes.push(`Extension ${name} is not installed (its functions and events are unavailable)`)
        }

        this.load("ForgeScript", () =>
            loadNatives(join(forgescript, "dist", "native"), "ForgeScript", registry, ArgType)
        )

        const native = new Set<string>()
        this.load("ForgeScript's events", () => loadEvents(join(forgescript, "dist", "handlers"), native))
        // Skip event validation if the built-in events could not be loaded
        this.events = native.size ? new Set([...native, ...events]) : undefined

        for (const dir of listOf(this.config.natives)) {
            const full = resolve(this.root, dir)
            this.load(dir, () => loadNatives(full, dir, registry, ArgType, touchesCaller(full)))
        }

        for (const dir of listOf(this.config.functions)) {
            this.load(dir, () => loadCustomFunctions(resolve(this.root, dir), dir, registry, ArgType))
        }

        for (const name of listOf(this.config.known)) registry.add(FunctionRegistry.loose(name, "known"))

        return (this.loaded = registry)
    }

    /**
     * Discovers JavaScript and TypeScript source files.
     * @param paths Paths to scan. Defaults to the configured include paths or project root.
     * @returns Sorted, unique absolute file paths.
     * @throws If a requested path does not exist.
     */
    public files(paths?: string[]) {
        const targets = paths?.length
            ? paths.map((path) => resolve(path))
            : listOf(this.config.include ?? ".").map((path) => resolve(this.root, path))
        const found = new Set<string>()

        for (const target of targets) {
            if (!existsSync(target)) throw new Error(`Path ${target} does not exist`)

            if (statSync(target).isDirectory()) this.walk(target, found, true)
            else if (readable(target)) found.add(target)
        }

        return [...found].sort()
    }

    /**
     * Checks files and computes formatting changes without writing to disk.
     * @param paths Paths to check. Defaults to the configured include paths or project root.
     * @param brackets Whether to escape misplaced closing brackets before reporting problems.
     * @throws If a requested path or the ForgeScript package is missing.
     */
    public check(paths?: string[], brackets = false): IFileReport[] {
        const scanned = this.files(paths).map((path) => this.scan(path))

        // Include declarations from every file before checking individual calls
        const registry = new FunctionRegistry(this.functions.functions)
        for (const { path, text, definitions } of scanned) {
            // Native and custom functions may access variables from the calling context
            const caller = CALLER.test(text)
            for (const definition of definitions) {
                const info = fromDefinition(definition, getRelativePath(path, this.root), this.forge!)
                registry.add({ ...info, opaque: info.opaque || caller })
            }
        }

        const linter = new Linter(registry, this.config.rules, this.events, this.version)
        const formatter = new Formatter(registry, this.config.indent)
        const alignToKey = this.config.alignToKey ?? true

        return scanned.map(({ path, text, codes }) => {
            let current = text
            let now = codes
            let result = checkText(text, codes, linter, formatter, alignToKey)

            // Reparse after each escape because it may change which bracket closes the call
            for (let left = brackets ? text.split("]").length - 1 : 0; left > 0; left--) {
                const fixes = now.flatMap(({ map }) => {
                    const inside = (at: number) => at >= map[0] && at <= map[map.length - 1]
                    return result.problems.find((problem) => problem.fix && inside(problem.fix.start))?.fix ?? []
                })
                if (!fixes.length) break

                current = applyEdits(current, fixes)
                now = this.codesIn(current, path)
                result = checkText(current, now, linter, formatter, alignToKey)
            }

            const final = result.formatted ?? current
            return {
                path,
                file: getRelativePath(path, this.root),
                problems: result.problems,
                // Skip empty placeholders used for event validation
                codes: codes.filter(({ code }) => code).length,
                formatted: final === text ? undefined : final,
            }
        })
    }

    private scan(path: string): IScanned {
        const text = readFileSync(path, "utf8")
        const { literals, definitions } = scanScript(text, this.keys, this.inFunctions(path))
        return { path, text, codes: literals.map((literal) => cook(text, literal)), definitions }
    }

    private codesIn(text: string, path: string) {
        return scanScript(text, this.keys, this.inFunctions(path)).literals.map((literal) => cook(text, literal))
    }

    /** Checks whether the file belongs to a configured custom function directory. */
    private inFunctions(path: string) {
        // The module loader reports invalid entries separately
        return listOf(this.config.functions).some(
            (dir) => typeof dir === "string" && path.startsWith(resolve(this.root, dir) + sep)
        )
    }

    /** @param top Apply the default exclusions only at the root of each search. */
    private walk(dir: string, found: Set<string>, top: boolean) {
        for (const entry of readdirSync(dir, { withFileTypes: true })) {
            const path = join(dir, entry.name)
            if (entry.name === "node_modules" || entry.name.startsWith(".")) continue
            if ((top && BUILD_DIRS.has(entry.name)) || this.excluded(path)) continue

            if (entry.isDirectory()) this.walk(path, found, false)
            else if (entry.isFile() && readable(path)) found.add(path)
        }
    }

    /** Matches configured exclusions by file name or project-relative path. */
    private excluded(path: string) {
        const file = getRelativePath(path, this.root)
        const name = file.split("/").at(-1)

        return listOf(this.config.exclude).some((pattern) => {
            const clean = pattern.replace(/^\.\//, "").replace(/\/+$/, "")
            return clean === name || clean === file || file.startsWith(`${clean}/`)
        })
    }

    /** Collects loading failures without interrupting the remaining checks. */
    private load(what: string, loader: () => string[]) {
        let failures: string[]
        try {
            failures = loader()
        } catch (error) {
            this.notes.push(`Failed to load ${what}: ${error instanceof Error ? error.message : error}`)
            return
        }

        if (failures.length) {
            this.notes.push(
                `Failed to load ${plural(failures.length, "file")} from ${what}. First error: ${failures[0]}`
            )
        }
    }
}
