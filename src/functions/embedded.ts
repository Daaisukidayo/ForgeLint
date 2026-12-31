import type { IEdit } from "../structures/Formatter"
import { type IProblem, Rule } from "../types"
import type { ILiteral } from "./scanScript"
import { locate } from "../utils/text"

/** A decoded ForgeScript string with a mapping to the original source file. */
export interface IEmbedded {
    code: string
    /** Source offsets for each decoded UTF-16 code unit and the exclusive end of the block. */
    map: number[]
    /** Identifies physical line breaks in the original file. */
    isLineBreak: (index: number) => boolean
    /** The indentation of the source line containing the block. */
    indent: string
    /** The escape sequence for a literal closing bracket in this string. */
    escapedBracket: string
    /** The command event name and its source range, when available. */
    event?: ILiteral["event"]
    /** Whether this block belongs to a custom function or an object that does not identify a command. */
    custom?: boolean
}

/** Rules that support escaping a closing bracket. */
const ESCAPABLE = new Set([Rule.unescapedBracket, Rule.strayBracket])

const ESCAPES: Record<string, string> = { n: "\n", t: "\t", r: "\r", b: "\b", f: "\f", v: "\v" }

const NUMERIC_ESCAPE = /\\(?:x([\da-fA-F]{2})|u([\da-fA-F]{4})|u\{([\da-fA-F]+)\}|(0)(?!\d))/y

function numericEscape(source: string, at: number) {
    NUMERIC_ESCAPE.lastIndex = at
    const match = NUMERIC_ESCAPE.exec(source)
    if (!match) return null

    const point = parseInt(match[1] ?? match[2] ?? match[3] ?? match[4], 16)
    return point <= 0x10ffff ? { point, end: NUMERIC_ESCAPE.lastIndex } : null
}

/** Returns whether the text has no malformed or legacy octal escapes. */
export function validEscapes(text: string) {
    for (let i = text.indexOf("\\"); i !== -1; i = text.indexOf("\\", i + 2)) {
        if (/[xu\d]/.test(text[i + 1]) && !numericEscape(text, i)) return false
    }
    return true
}

/** Returns the indentation of the line containing the given offset. */
export function indentAt(source: string, offset: number) {
    let start = offset
    while (start > 0 && source[start - 1] !== "\n") start--

    let end = start
    while (source[end] === " " || source[end] === "\t") end++
    return source.slice(start, end)
}

/** Decodes a string literal and records the source offsets for each character. */
export function cook(source: string, literal: ILiteral): IEmbedded {
    let code = ""
    const map: number[] = []
    /** Both halves of a surrogate pair can come from the same escape. */
    const push = (char: string, at: number) => {
        for (let i = 0; i < char.length; i++) map.push(at)
        code += char
    }

    let i = literal.start

    while (i < literal.end) {
        const char = source[i]

        // JavaScript normalizes template line endings to LF
        if (char === "\r") {
            push("\n", i)
            i += source[i + 1] === "\n" ? 2 : 1
            continue
        }

        if (char !== "\\" || literal.raw) {
            push(char, i)
            i++
            continue
        }

        const next = source[i + 1]

        if (next in ESCAPES) {
            push(ESCAPES[next], i)
            i += 2
        } else if (next === "\r") {
            // Line continuations produce no characters
            i += source[i + 2] === "\n" ? 3 : 2
        } else if (next === "\n" || next === "\u2028" || next === "\u2029") {
            i += 2
        } else if (next === "x" || next === "u" || next === "0") {
            const escape = numericEscape(source, i)!
            push(String.fromCodePoint(escape.point), i)
            i = escape.end
        } else {
            // Decode escaped punctuation and delimiters
            push(next ?? char, i)
            i += 2
        }
    }

    map.push(literal.end)

    return {
        code,
        map,
        isLineBreak: (index) => code[index] === "\n" && (source[map[index]] === "\n" || source[map[index]] === "\r"),
        indent: indentAt(source, literal.start),
        escapedBracket: literal.raw ? "\\]" : "\\\\]",
        event: literal.event,
        custom: literal.custom,
    }
}

/**
 * Maps problems to file positions and attaches available bracket fixes.
 * @param tail The offset after the last top-level call.
 */
export function problemsInFile(
    problems: IProblem[],
    embedded: IEmbedded,
    starts: number[],
    source: string,
    tail: number
): IProblem[] {
    // Insert the escape prefix before the original bracket
    const escape = embedded.escapedBracket.slice(0, -1)

    return problems.map((problem) => {
        const start = embedded.map[problem.start]
        // JavaScript drops the backslash in \], so one more completes the escape
        const text = source[start] === "]" ? escape : source.startsWith("\\]", start) ? "\\" : ""
        // ForgeScript prints a backslash after the last call
        const printed = problem.rule === Rule.strayBracket && problem.start >= tail
        const fix = ESCAPABLE.has(problem.rule) && text && !printed ? { fix: { start, end: start, text } } : {}
        return { ...problem, start, end: embedded.map[problem.end], ...locate(starts, start), ...fix }
    })
}

/** Maps formatting edits to file positions and skips edits that would modify an escape sequence. */
export function editsInFile(source: string, embedded: IEmbedded, edits: IEdit[]): IEdit[] {
    return edits.flatMap((edit) => {
        const start = embedded.map[edit.start]
        const end = embedded.map[edit.end]
        const same = source.slice(start, end) === embedded.code.slice(edit.start, edit.end)
        return same ? [{ start, end, text: edit.text }] : []
    })
}
