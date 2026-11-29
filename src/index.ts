import { EventManager, ForgeClient, ForgeExtension, Logger } from "@tryforge/forgescript"
import { readFileSync } from "node:fs"
import path from "node:path"
import { description, version } from "../package.json"
import { fromCustom } from "./functions/convert"
import { IEmbedded, cook, mapOf, problemsInFile } from "./functions/embedded"
import { forgeVersion, loadedFunctions } from "./functions/loaded"
import { MATCHING, scanScript } from "./functions/script"
import { lineStarts, locate, plural } from "./functions/text"
import { FunctionRegistry, IFileReport, Linter, Reporter, validateRules } from "./structures"
import { ICommandName, IForgeLintConfig, IForgeLintOptions } from "./types"

/** A code the client runs, and where it's from. */
interface ISourcedCode {
    code: string
    path: string | null
    /** E.g. `messageCreate command ping`. */
    label: string
    /** A command's `type` and the events its manager loaded. With no events loaded, the `type` is unchecked. */
    event?: { type: string; events: Set<string> }
    /** A `messageCreate` command's name, aliases and case, if no `MATCHING` key is set. */
    name?: ICommandName
    /** Whether it's a custom function's. */
    custom?: boolean
}

/** `null` if unreadable. */
type FileCodes = { text: string; codes: IEmbedded[] } | null

const CODE_KEYS = new Set(["code"])

/** @returns Every code the client runs: commands, extensions' commands, slash commands and custom functions. */
function codesOf(client: ForgeClient): ISourcedCode[] {
    const found: ISourcedCode[] = []
    const add = (
        data: { code?: unknown; path?: unknown } | undefined,
        label: string,
        more?: Pick<ISourcedCode, "event" | "name" | "custom">
    ) => {
        if (typeof data?.code !== "string" || !data.code) return
        found.push({ code: data.code, path: typeof data.path === "string" ? data.path : null, label, ...more })
    }

    const managers = [client.commands, ...(client.options.extensions ?? []).map((ext) => ext.getCommandManager?.())]
    for (const manager of managers) {
        // what its handler loaded. An extension may load them only when it's told to listen to some
        const events = new Set(Object.keys(EventManager.Loaded?.[manager?.handlerName ?? ""] ?? {}))

        for (const command of manager?.toArray() ?? []) {
            const { type, name } = command.data
            const data = command.data as Record<string, unknown>
            const matched =
                type === "messageCreate" && typeof name === "string" && MATCHING.every((key) => data[key] === undefined)
            add(command.data, `${type} command ${name ?? ""}`.trim(), {
                event: { type, events },
                // a nameless command runs on every message
                name:
                    matched && name
                        ? {
                              name,
                              aliases: command.data.aliases ?? [],
                              caseInsensitive: command.data.nameCaseInsensitive,
                          }
                        : undefined,
            })
        }
    }

    const walk = (value: unknown) => {
        if (value instanceof Map) for (const inner of value.values()) walk(inner)
        else if (value) {
            const command = value as { name?: string; options?: { code?: unknown; path?: unknown } }
            add(command.options, `slash command ${command.name ?? ""}`.trim())
        }
    }
    walk(client.applicationCommands?.["commands"])

    const functions = client.functions?.["functions"]
    for (const fn of functions?.values() ?? []) add(fn.data, `function $${fn.data.name}`, { custom: true })

    return found
}

export class ForgeLint extends ForgeExtension {
    name = "ForgeLint"
    description = description
    version = version

    // natives are global, a second client would only warn about overrides
    private static loaded = false

    /** @throws On an unknown rule or setting. */
    public constructor(public readonly options: IForgeLintOptions = {}) {
        super()
        validateRules(options.rules)

        if (options.check === false) Logger.warn(`${this.name} | Checks are disabled (check is false)`)
    }

    /** @throws If the client has none. */
    public static of(client: ForgeClient) {
        return client.getExtension(ForgeLint, true)
    }

    public init(client: ForgeClient) {
        if (!ForgeLint.loaded) {
            this.load(path.resolve(__dirname, "native"))
            ForgeLint.loaded = true
        }

        if (this.options.check === false) return

        const login = client.login.bind(client)
        client.login = (token?: string) => {
            const errors = this.report(client)
            if (errors === null && this.options.stopOnError) {
                return Promise.reject(
                    new Error(`${this.name} | Could not check the code (stopOnError is true, the bot won't log in)`)
                )
            }
            if (errors && this.options.stopOnError) {
                return Promise.reject(
                    new Error(
                        `${this.name} | Found ${plural(errors, "error")} (stopOnError is true, the bot won't log in)`
                    )
                )
            }
            return login(token)
        }
    }

    /**
     * Lints every command, slash command and custom function the client has.
     * @returns A report per file, or per code without one. Positions are the file's when the code is found in it.
     */
    public check(client: ForgeClient): IFileReport[] {
        const registry = new FunctionRegistry(loadedFunctions().functions)
        // with their code, for what they read
        for (const fn of client.functions?.["functions"]?.values() ?? [])
            registry.add(fromCustom(fn.data, "loaded"), true)
        const linter = new Linter(registry, this.options.rules, undefined, forgeVersion)
        const files = new Map<string, FileCodes>()
        const reports = new Map<string, IFileReport>()
        // two commands with the same code in one file get one literal each
        const used = new Set<IEmbedded>()
        const codes = codesOf(client)
        const commands = codes.flatMap(({ name }) => (name ? [name] : []))

        const paths = codes.map(({ path: file }) => (file ? path.resolve(file) : null))
        const literals: Array<IEmbedded | undefined> = []
        // exact ones for every code first: a literal of only `${...}` fits any code
        for (const exact of [true, false]) {
            for (const [i, { code, event, name }] of codes.entries()) {
                const full = paths[i]
                if (literals[i] || !full) continue

                // two commands can get the same code: the `name` and `type` in the file tell them apart
                const same = (candidate: IEmbedded) =>
                    // a key spread from elsewhere can hide the name on either side
                    (!candidate.name || !name || candidate.name.name === name.name) &&
                    (!candidate.event || candidate.event.name === event?.type)
                const fits = (candidate: IEmbedded) =>
                    same(candidate) && (exact ? candidate.code === code : !!mapOf(candidate, code))
                literals[i] = this.read(files, full)?.codes.find((candidate) => !used.has(candidate) && fits(candidate))
                if (literals[i]) used.add(literals[i]!)
            }
        }

        for (const [i, { code, label, event, name, custom }] of codes.entries()) {
            const full = paths[i]
            const source = full ? this.read(files, full) : null
            const literal = literals[i]
            // with what the bot got in place of each `${...}`
            const mapped = literal ? mapOf(literal, code)! : undefined
            const embedded = literal && { ...literal, code, map: mapped!.map }

            const key = embedded ? full! : label
            const report = reports.get(key) ?? {
                path: full ?? "",
                file: embedded ? path.relative(process.cwd(), full!).split(path.sep).join("/") : label,
                problems: [],
                codes: 0,
            }

            const starts = embedded ? lineStarts(source!.text) : [0]
            const found = event && linter.lintEvent(event.type, event.events)
            if (found) {
                // the `type` in the file, else where the code starts
                const start = embedded?.event?.start ?? embedded?.map[0] ?? 0
                report.problems.push({ ...found, start, end: embedded?.event?.end ?? start, ...locate(starts, start) })
            }

            const duplicate = name && linter.lintDuplicate(name, commands)
            if (duplicate) {
                // the `name` in the file, else where the code starts
                const start = embedded?.name?.start ?? embedded?.map[0] ?? 0
                report.problems.push({
                    ...duplicate,
                    start,
                    end: embedded?.name?.end ?? start,
                    ...locate(starts, start),
                })
            }

            // not in a file: can't tell if it was a JS string
            const problems = linter.lint(
                code,
                embedded?.escapedBracket ?? "\\] (\\\\] in a JS string)",
                custom,
                undefined,
                mapped?.holes
            )
            report.problems.push(...(embedded ? problemsInFile(problems, embedded, starts) : problems))
            report.codes++
            reports.set(key, report)
        }

        return [...reports.values()]
    }

    /** @returns A file's codes, read once. */
    private read(files: Map<string, FileCodes>, file: string) {
        if (!files.has(file)) {
            let codes: FileCodes = null

            try {
                const text = readFileSync(file, "utf8")
                codes = { text, codes: scanScript(text, CODE_KEYS).literals.map((literal) => cook(text, literal)) }
            } catch {
                // no file: positions stay the code's
            }

            files.set(file, codes)
        }

        return files.get(file)!
    }

    /** @returns How many errors it found, `null` when it couldn't check. */
    private report(client: ForgeClient): number | null {
        const reporter = new Reporter()

        try {
            return reporter.print(this.check(client), loadedFunctions().functions.length)
        } catch (error) {
            Logger.error(`${this.name} | Could not check the code`, error)
            return null
        }
    }
}

/** For editor autocomplete: `module.exports = defineConfig({ ... })`. */
export const defineConfig = (config: IForgeLintConfig) => config

export * from "./structures"
export * from "./types"
export { LintOutput } from "./properties/output"
export { checkScript, checkText } from "./functions/check"
export type { IScriptOptions } from "./functions/check"
export { fromCustom, fromNative } from "./functions/convert"
export { fromMetadata } from "./functions/metadata"
export type { IFunctionMetadata } from "./functions/metadata"
export type { ArgTypes } from "./functions/convert"
export type { IEmbedded } from "./functions/embedded"
export { loadedFunctions } from "./functions/loaded"
