import { indentAt } from "../../functions/embedded"
import { getArg } from "../../rules/arguments"
import { RAW_OUTPUT, isBuiltIn } from "../../rules/calls"
import { lineStarts, locate, printsCode } from "../../utils/text"
import type { IEdit, IFormatOptions } from "../Formatter"
import type { ICall } from "../Parser"

/** A token that determines indentation at the start of a line. */
interface ILayoutToken {
    kind: "call" | "separator" | "close"
    /** The enclosing call, or `null` at the top level. */
    call: ICall | null
}

/** Checks whether a call can add text to the output. */
const prints = (call?: ICall) =>
    !!call?.fn.output?.length && (!call.negated || (isBuiltIn(call) && RAW_OUTPUT.has(call.fn.name)))

/** Computes whitespace edits while preserving literal output. */
export class Layout {
    /** Offsets right after a `[`, `;`, `]` or a name without brackets. */
    private readonly after = new Set<number>()
    /** Indentation tokens indexed by source offset. */
    private readonly tokens = new Map<number, ILayoutToken>()
    /** Maps a line start to its indentation once formatted. */
    private readonly indents = new Map<number, string>()
    private readonly isLineBreak: (index: number) => boolean
    private readonly starts: number[]
    /** The indentation of the opening line. */
    private readonly first: string
    /** One indentation level. */
    private readonly unit: string
    /** The indentation of top-level lines. */
    private readonly base: string
    private readonly align: boolean

    public constructor(
        private readonly code: string,
        calls: ICall[],
        options: IFormatOptions,
        indent?: number | "tab"
    ) {
        this.isLineBreak = options.isLineBreak ?? ((index) => code[index] === "\n")
        this.starts = lineStarts(code, this.isLineBreak)
        this.first = options.indent ?? ""
        this.align = !!options.alignToKey
        this.collect(calls, null)

        // The distance between the property and its first code line can indicate the indentation level
        const step = this.align ? this.keyStep() : undefined
        this.unit = indent === "tab" ? "\t" : indent ? " ".repeat(indent) : (this.guessUnit() ?? step ?? "    ")
        this.base = this.align ? this.first + this.unit : this.guessBase()
    }

    /** Collects whitespace edits between code lines. */
    public edits() {
        const edits: IEdit[] = []

        for (let index = 0; index < this.code.length;) {
            if (!this.blank(index)) {
                index++
                continue
            }

            const start = index
            while (index < this.code.length && this.blank(index)) index++
            edits.push(...this.run(start, index))
        }

        return edits
    }

    /** @param isValue Whether the calls form a single value, such as a condition, and not a branch of code. */
    private collect(calls: ICall[], parent: ICall | null, isValue = false) {
        for (const [i, call] of calls.entries()) {
            // Whitespace between two outputs is part of the value
            const joined = isValue && prints(calls[i - 1]) && prints(call)
            if (!joined) this.tokens.set(call.start, { kind: "call", call: parent })
            this.after.add(call.end)
            // Whitespace inside $escapeCode is part of the output
            if (printsCode(call.fn)) continue
            if (call.open !== null) this.after.add(call.open + 1)
            if (call.close !== null) this.tokens.set(call.close, { kind: "close", call })

            for (const separator of call.separators) {
                this.tokens.set(separator, { kind: "separator", call })
                this.after.add(separator + 1)
            }

            for (const [index, field] of call.fields.entries())
                this.collect(field.calls, call, call.fn.unwrap || getArg(call.fn, index)?.condition)
        }
    }

    /**
     * Trims trailing whitespace and indents the next line.
     * Preserves whitespace adjacent to literal text because it affects the output.
     */
    private run(start: number, end: number): IEdit[] {
        const token = this.tokens.get(end)
        // When aligning to a property, include whitespace next to the string delimiters
        const opens = this.after.has(start) || (this.align && start === 0)
        const closes = !!token || (this.align && end === this.code.length)
        if (!opens || !closes) return []

        const breaks: number[] = []
        for (let i = start; i < end; i++) if (this.isLineBreak(i)) breaks.push(i)
        if (!breaks.length) return []

        const edits: IEdit[] = []
        const edit = (from: number, to: number, text: string) => {
            if (this.code.slice(from, to) !== text) edits.push({ start: from, end: to, text })
        }

        let from = start
        for (const at of breaks) {
            // Preserve CRLF line endings
            edit(from, this.code[at - 1] === "\r" && at - 1 >= from ? at - 1 : at, "")
            from = at + 1
        }

        // A missing token indicates the closing delimiter
        const indent = token ? this.indentFor(token) : this.first
        edit(from, end, indent)
        this.indents.set(from, indent)

        return edits
    }

    private indentFor(token: ILayoutToken) {
        if (token.kind !== "call") return this.indentOf(token.call!.start)
        return token.call ? this.indentOf(token.call.start) + this.unit : this.base
    }

    /** Returns the updated indentation of the line containing the offset. */
    private indentOf(offset: number) {
        const start = this.lineStart(offset)
        return this.indents.get(start) ?? this.written(start)
    }

    /** @returns A line's indentation as written. */
    private written(start: number) {
        return start === 0 ? this.first : indentAt(this.code, start)
    }

    private lineStart(offset: number) {
        return this.starts[locate(this.starts, offset).line - 1]
    }

    /** Checks for spaces, tabs and physical line breaks, including CRLF. */
    private blank(index: number) {
        const char = this.code[index]
        return (
            char === " " || char === "\t" || this.isLineBreak(index) || (char === "\r" && this.isLineBreak(index + 1))
        )
    }

    /** Infers one indentation level from the gap between the property and its first code line. */
    private keyStep() {
        const base = this.guessBase()
        return base.length > this.first.length && base.startsWith(this.first)
            ? base.slice(this.first.length)
            : undefined
    }

    /** Returns the indentation of the first nonblank line. */
    private guessBase() {
        for (let index = 0; index < this.code.length; index++) {
            if (!this.blank(index)) return this.written(this.lineStart(index))
        }
        return this.first
    }

    /** Estimates one indentation level from the most frequent difference between nested calls. */
    private guessUnit() {
        const counts = new Map<string, number>()

        for (const [offset, token] of this.tokens) {
            if (token.kind !== "call" || !token.call) continue

            const line = this.lineStart(offset)
            const parent = this.lineStart(token.call.start)
            if (line === parent || this.code.slice(line, offset).trim()) continue

            // Text before the call prevents the formatter from moving it
            let gap = offset
            while (gap > 0 && this.blank(gap - 1)) gap--
            if (!this.after.has(gap)) continue

            const own = this.written(line)
            const outer = this.written(parent)
            if (own.length <= outer.length || !own.startsWith(outer)) continue

            const step = own.slice(outer.length)
            counts.set(step, (counts.get(step) ?? 0) + 1)
        }

        // Prefer the shorter indentation step on ties
        return [...counts].sort(([a, x], [b, y]) => y - x || a.length - b.length)[0]?.[0]
    }
}
