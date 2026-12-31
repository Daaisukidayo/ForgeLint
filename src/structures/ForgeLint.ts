import { type ForgeClient, ForgeExtension, Logger } from "@tryforge/forgescript"
import path from "node:path"
import { description, version } from "../../package.json"
import { fromCustom } from "../functions/convert"
import { problemsInFile } from "../functions/embedded"
import { forgeVersion, loadedFunctions } from "../functions/loadedFunctions"
import { matchClientCode } from "../functions/matchClientCode"
import { validateRules } from "../functions/validateRules"
import { locate, plural } from "../utils/text"
import type { IForgeLintOptions } from "../types"
import { FunctionRegistry } from "./FunctionRegistry"
import { Linter } from "./Linter"
import { Parser } from "./Parser"
import type { IFileReport } from "./Project"
import { Reporter } from "./Reporter"

/**
 * Checks registered commands, slash commands and custom functions before the client logs in.
 * @example
 * ```ts
 * const lint = new ForgeLint({ stopOnError: true })
 * ```
 */
export class ForgeLint extends ForgeExtension {
    name = "ForgeLint"
    description = description
    version = version

    // ForgeScript registers native functions globally across clients
    private static loaded = false

    /** @throws If a rule name or severity is invalid. */
    public constructor(public readonly options: IForgeLintOptions = {}) {
        super()
        validateRules(options.rules)

        if (options.check === false) Logger.warn(`[${this.name}] Automatic linting is disabled`)
    }

    /**
     * Returns the ForgeLint extension registered on the client.
     * @param client The client to inspect.
     * @throws If ForgeLint is not registered on the client.
     */
    public static of(client: ForgeClient) {
        return client.getExtension(ForgeLint, true)
    }

    /** Registers the native functions and enables automatic linting when configured. */
    public override init(client: ForgeClient) {
        if (!ForgeLint.loaded) {
            this.load(path.join(__dirname, "..", "native"))
            ForgeLint.loaded = true
        }

        if (this.options.check === false) return

        const login = client.login.bind(client)
        client.login = (token?: string) => {
            const errors = this.report(client)
            if (errors === null && this.options.stopOnError) {
                return Promise.reject(new Error(`[${this.name}] Login blocked because linting failed`))
            }
            if (errors && this.options.stopOnError) {
                return Promise.reject(
                    new Error(`[${this.name}] Login blocked due to ${plural(errors, "linting error")}`)
                )
            }
            return login(token)
        }
    }

    /**
     * Checks the registered commands, slash commands and custom functions.
     * @param client The client whose code to check.
     * @returns Reports grouped by source file or by command label for generated code.
     */
    public check(client: ForgeClient): IFileReport[] {
        const registry = new FunctionRegistry(loadedFunctions().functions)
        // Include custom function bodies to track variable usage
        for (const fn of client.functions?.["functions"]?.values() ?? [])
            registry.add(fromCustom(fn.data, "loaded"), true)
        const linter = new Linter(registry, this.options.rules, undefined, forgeVersion)
        const reports = new Map<string, IFileReport>()

        for (const { code, path: full, label, event, custom, embedded, source } of matchClientCode(client)) {
            // A command label may appear in multiple files
            const key = embedded ? full! : `${full ?? ""}#${label}`
            const file = full && path.relative(process.cwd(), full).split(path.sep).join("/")
            const report = reports.get(key) ?? {
                path: full ?? "",
                file: embedded ? file! : file ? `${label} (${file})` : label,
                problems: [],
                codes: 0,
            }

            const starts = source?.starts ?? [0]
            const found = event && linter.lintEvent(event.type, event.events, code)
            if (found) {
                // Use the start of the command body if its event has no source location
                const start = embedded?.event?.start ?? embedded?.map[0] ?? 0
                report.problems.push({ ...found, start, end: embedded?.event?.end ?? start, ...locate(starts, start) })
            }

            // For generated code, suggest both literal and JavaScript escape sequences
            const escaped = embedded?.escapedBracket ?? "\\] (\\\\] in a JS string)"
            const parsed = Parser.parse(code, registry, escaped)
            const problems = linter.lint(code, escaped, custom, parsed)
            report.problems.push(
                ...(embedded && source
                    ? problemsInFile(problems, embedded, starts, source.text, parsed.tail)
                    : problems)
            )
            report.codes++
            reports.set(key, report)
        }

        return [...reports.values()]
    }

    /** Prints the reports and returns the error count, or `null` if linting failed. */
    private report(client: ForgeClient): number | null {
        const reporter = new Reporter()

        try {
            return reporter.print(this.check(client), loadedFunctions().functions.length)
        } catch (error) {
            Logger.error(`[${this.name}] Failed to lint registered commands and functions`, error)
            return null
        }
    }
}
