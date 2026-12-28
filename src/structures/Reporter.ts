import { bold, cyan, green, grey, red, yellow } from "../utils/colors"
import { plural } from "../utils/text"
import { Rule, Severity } from "../types"
import type { IFileReport } from "./Project"

const COLORS: Record<Severity, (text: string) => string> = {
    [Severity.error]: red,
    [Severity.warning]: yellow,
    [Severity.info]: cyan,
}

/** Prints linting problems grouped by file and a summary of the results. */
export class Reporter {
    private readonly started = performance.now()

    /** @param write Receives each line of output. Defaults to `console.log`. */
    public constructor(private readonly write: (line: string) => void = (line) => console.log(line)) {}

    /**
     * Prints the complete lint report.
     * @param functions The number of registered functions.
     * @returns The number of errors reported.
     */
    public print(reports: IFileReport[], functions: number, notes: string[] = [], formatting = false, fixed = 0) {
        const codes = reports.reduce((sum, report) => sum + report.codes, 0)
        this.start(reports.length, codes, functions)
        this.notes(notes)
        for (const report of reports) this.file(report, formatting)
        return this.summary(reports, formatting, fixed)
    }

    /** Prints the number of files, code blocks and registered functions. */
    public start(files: number, codes: number, functions: number) {
        this.write(
            `${bold(cyan("ForgeLint"))}  ${plural(codes, "code block")} in ${plural(files, "file")}, ${plural(functions, "registered function")}`
        )
    }

    /** Prints warnings collected while loading project dependencies. */
    public notes(notes: string[]) {
        for (const note of notes) this.write(grey(`  ${note}`))
    }

    /**
     * Prints a file with reported problems or pending formatting changes.
     * @param formatting Whether to include formatting status.
     */
    public file(report: IFileReport, formatting = false) {
        const unformatted = formatting && report.formatted !== undefined
        if (!report.problems.length && !unformatted) return

        this.write("")
        this.write(bold(report.file))

        const width = Math.max(0, ...report.problems.map((problem) => `${problem.line}:${problem.column}`.length))
        for (const { line, column, severity, message, rule } of report.problems) {
            const at = `${line}:${column}`.padEnd(width)
            this.write(`  ${grey(at)}  ${COLORS[severity](severity.padEnd(7))}  ${message}  ${grey(rule)}`)
        }

        if (unformatted) this.write(`  ${yellow("not formatted")}  ${grey("Run forgelint --fix to format this file")}`)
    }

    /**
     * Prints problem counts and elapsed time.
     * @param formatting Whether to count unformatted files.
     * @param fixed The number of files formatted in place.
     * @returns The total number of errors reported.
     */
    public summary(reports: IFileReport[], formatting = false, fixed = 0) {
        const problems = reports.flatMap((report) => report.problems)
        const count = (severity: Severity) => problems.filter((problem) => problem.severity === severity).length
        const [errors, warnings, infos] = [count(Severity.error), count(Severity.warning), count(Severity.info)]
        const unformatted = formatting ? reports.filter((report) => report.formatted !== undefined).length : 0
        const seconds = grey(`(${((performance.now() - this.started) / 1000).toFixed(2)} s)`)

        this.write("")
        if (fixed) this.write(green(`Formatted ${plural(fixed, "file")}`))

        if (!problems.length && !unformatted) {
            this.write(`${green("✓ No problems")} ${seconds}`)
            return 0
        }

        const parts: string[] = []
        if (errors) parts.push(red(plural(errors, "error")))
        if (warnings) parts.push(yellow(plural(warnings, "warning")))
        if (infos) parts.push(cyan(`${infos} info`))
        if (unformatted) parts.push(yellow(`${plural(unformatted, "file")} not formatted`))

        this.write(`${errors || unformatted ? red("✗") : yellow("!")} ${parts.join(", ")} ${seconds}`)
        if (!fixed && problems.some((problem) => problem.rule === Rule.functionCase)) {
            this.write(grey("Run forgelint --fix to correct function name casing"))
        }
        return errors
    }
}
