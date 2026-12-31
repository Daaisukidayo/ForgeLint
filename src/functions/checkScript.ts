import { type Formatter, type IEdit, applyEdits } from "../structures/Formatter"
import type { Linter } from "../structures/Linter"
import { Parser } from "../structures/Parser"
import type { IProblem } from "../types"
import { type IEmbedded, cook, editsInFile, problemsInFile } from "./embedded"
import { scanScript } from "./scanScript"
import { lineStarts, locate } from "../utils/text"

/** Options for checking ForgeScript embedded in JavaScript and TypeScript. */
export interface IScriptOptions {
    /**
     * Object properties that contain ForgeScript code.
     * @default ["code"]
     */
    properties?: string[]
    /**
     * Indent top-level code one level below its property.
     * @default true
     */
    alignToKey?: boolean
}

/**
 * Checks decoded blocks and maps problems and edits to their original file positions.
 * @returns Problems, edits and the updated text if formatting changes the file.
 */
export function checkText(text: string, codes: IEmbedded[], linter: Linter, formatter: Formatter, alignToKey = true) {
    const starts = lineStarts(text)
    const problems: IProblem[] = []
    const edits: IEdit[] = []

    for (const embedded of codes) {
        const { code, escapedBracket, custom, event } = embedded
        const found = event && linter.lintEvent(event.name, undefined, code)
        const parsed = Parser.parse(code, linter.registry, escapedBracket)
        // Reuse the parse result only when both passes resolve function names identically
        const shared = formatter.registry === linter.registry ? parsed : undefined

        const linted = linter.lint(code, escapedBracket, custom, parsed)
        problems.push(...problemsInFile(linted, embedded, starts, text, parsed.tail))
        edits.push(...editsInFile(text, embedded, formatter.edits(code, { ...embedded, alignToKey }, shared)))

        if (event && found)
            problems.push({ ...found, start: event.start, end: event.end, ...locate(starts, event.start) })
    }

    const formatted = applyEdits(text, edits)
    return {
        problems: problems.sort((a, b) => a.start - b.start || a.end - b.end),
        edits,
        formatted: formatted === text ? undefined : formatted,
    }
}

/**
 * Checks ForgeScript in JavaScript or TypeScript source text, including unsaved editor buffers.
 * @returns File-relative problems, formatting edits and the updated text if it changed.
 */
export function checkScript(text: string, linter: Linter, formatter: Formatter, options: IScriptOptions = {}) {
    const { literals } = scanScript(text, new Set(options.properties ?? ["code"]))
    const codes = literals.map((literal) => cook(text, literal))
    return checkText(text, codes, linter, formatter, options.alignToKey)
}
