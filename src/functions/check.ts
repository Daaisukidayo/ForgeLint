import { Formatter, IEdit, applyEdits } from "../structures/Formatter"
import { Linter } from "../structures/Linter"
import { Parser } from "../structures/Parser"
import { ICommandName, IProblem } from "../types"
import { IEmbedded, cook, editsInFile, problemsInFile } from "./embedded"
import { scanScript } from "./script"
import { lineStarts, locate } from "./text"

export interface IScriptOptions {
    /**
     * Keys holding ForgeScript.
     * @default ["code"]
     */
    properties?: string[]
    /**
     * Indents code one level under its key.
     * @default true
     */
    alignToKey?: boolean
}

/**
 * Lints and formats a file's codes. Offsets, lines and columns are the file's.
 * @param commands Every `messageCreate` command of the bot, in every file. Without them, duplicates aren't checked.
 */
export function checkText(
    text: string,
    codes: IEmbedded[],
    linter: Linter,
    formatter: Formatter,
    alignToKey = true,
    commands?: readonly ICommandName[]
) {
    const starts = lineStarts(text)
    const problems: IProblem[] = []
    const edits: IEdit[] = []

    for (const embedded of codes) {
        const { code, escapedBracket, custom } = embedded
        const parsed = Parser.parse(code, linter.registry, escapedBracket)
        // with other functions the formatter parses it again
        const shared = formatter.registry === linter.registry ? parsed : undefined

        problems.push(...problemsInFile(linter.lint(code, escapedBracket, custom, parsed), embedded, starts))
        edits.push(...editsInFile(text, embedded, formatter.edits(code, { ...embedded, alignToKey }, shared)))

        const { event, name } = embedded
        const found = event && linter.lintEvent(event.name)
        if (event && found)
            problems.push({ ...found, start: event.start, end: event.end, ...locate(starts, event.start) })

        const duplicate = name && commands && linter.lintDuplicate(name, commands)
        if (name && duplicate)
            problems.push({ ...duplicate, start: name.start, end: name.end, ...locate(starts, name.start) })
    }

    const formatted = applyEdits(text, edits)
    return {
        problems: problems.sort((a, b) => a.start - b.start || a.end - b.end),
        edits,
        /** The file with its codes formatted, if that changes something. */
        formatted: formatted === text ? undefined : formatted,
    }
}

/** Lints and formats the ForgeScript in a JavaScript or TypeScript file's text, saved or not, e.g. in an editor. */
export function checkScript(text: string, linter: Linter, formatter: Formatter, options: IScriptOptions = {}) {
    const { literals } = scanScript(text, new Set(options.properties ?? ["code"]))
    const codes = literals.map((literal) => cook(text, literal))
    return checkText(text, codes, linter, formatter, options.alignToKey)
}
