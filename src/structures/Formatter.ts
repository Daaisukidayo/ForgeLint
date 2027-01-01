import { printsCode } from "../utils/text"
import { Layout } from "./@internal/Layout"
import { Rule } from "../types"
import type { FunctionRegistry } from "./FunctionRegistry"
import { type ICall, type IParsed, Parser } from "./Parser"

/** A replacement for the half-open range from `start` to `end`. */
export interface IEdit {
    start: number
    end: number
    text: string
}

/** Options for formatting a ForgeScript block embedded in a source file. */
export interface IFormatOptions {
    /** Identifies physical line breaks so escaped newlines remain unchanged. */
    isLineBreak?: (index: number) => boolean
    /**
     * The indentation of the line containing the opening delimiter.
     * @default ""
     */
    indent?: string
    /**
     * Indent top-level lines relative to the property and align the closing delimiter with it.
     * @default false
     */
    alignToKey?: boolean
}

/** Collects calls eligible for formatting while preserving the contents of `$escapeCode`. */
const formatted = (calls: ICall[]): ICall[] =>
    calls.flatMap((call) => [
        call,
        ...(printsCode(call.fn) ? [] : formatted(call.fields.flatMap((field) => field.calls))),
    ])

/** When nesting is ambiguous, only correct function names. */
const BROKEN = new Set([Rule.unclosedBracket, Rule.unescapedBracket, Rule.strayBracket, Rule.missingBrackets])

/**
 * Applies non-overlapping edits to the original text.
 * @returns The updated text.
 */
export function applyEdits(text: string, edits: IEdit[]) {
    let out = ""
    let at = 0

    for (const edit of [...edits].sort((a, b) => a.start - b.start)) {
        out += text.slice(at, edit.start) + edit.text
        at = edit.end
    }

    return out + text.slice(at)
}

/** Corrects function name casing and indentation while preserving literal output. */
export class Formatter {
    /** @param indent Spaces per level or `"tab"`. Defaults to the detected indentation or four spaces. */
    public constructor(
        public readonly registry: FunctionRegistry,
        private readonly indent?: number | "tab"
    ) {}

    /** Returns the formatted ForgeScript code. */
    public format(code: string, options: IFormatOptions = {}) {
        return applyEdits(code, this.edits(code, options))
    }

    /**
     * Computes formatting changes in source order.
     * @param parsed An optional parse result created with the same registry.
     */
    public edits(
        code: string,
        options: IFormatOptions = {},
        { calls, findings }: IParsed = Parser.parse(code, this.registry)
    ): IEdit[] {
        const edits: IEdit[] = formatted(calls)
            .map((call) => ({ start: call.nameStart, end: call.nameEnd, text: call.spelling.slice(1) }))
            .filter((edit) => code.slice(edit.start, edit.end) !== edit.text)

        if (!findings.some((finding) => BROKEN.has(finding.rule))) {
            edits.push(...new Layout(code, calls, options, this.indent).edits())
        }

        return edits.sort((a, b) => a.start - b.start)
    }
}
