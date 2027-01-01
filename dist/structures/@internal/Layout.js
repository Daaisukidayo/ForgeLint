"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.Layout = void 0;
const embedded_1 = require("../../functions/embedded");
const arguments_1 = require("../../rules/arguments");
const calls_1 = require("../../rules/calls");
const text_1 = require("../../utils/text");
/** Checks whether a call can add text to the output. */
const prints = (call) => !!call?.fn.output?.length && (!call.negated || ((0, calls_1.isBuiltIn)(call) && calls_1.RAW_OUTPUT.has(call.fn.name)));
/** Computes whitespace edits while preserving literal output. */
class Layout {
    code;
    /** Offsets right after a `[`, `;`, `]` or a name without brackets. */
    after = new Set();
    /** Indentation tokens indexed by source offset. */
    tokens = new Map();
    /** Maps a line start to its indentation once formatted. */
    indents = new Map();
    isLineBreak;
    starts;
    /** The indentation of the opening line. */
    first;
    /** One indentation level. */
    unit;
    /** The indentation of top-level lines. */
    base;
    align;
    constructor(code, calls, options, indent) {
        this.code = code;
        this.isLineBreak = options.isLineBreak ?? ((index) => code[index] === "\n");
        this.starts = (0, text_1.lineStarts)(code, this.isLineBreak);
        this.first = options.indent ?? "";
        this.align = !!options.alignToKey;
        this.collect(calls, null);
        // The distance between the property and its first code line can indicate the indentation level
        const step = this.align ? this.keyStep() : undefined;
        this.unit = indent === "tab" ? "\t" : indent ? " ".repeat(indent) : (this.guessUnit() ?? step ?? "    ");
        this.base = this.align ? this.first + this.unit : this.guessBase();
    }
    /** Collects whitespace edits between code lines. */
    edits() {
        const edits = [];
        for (let index = 0; index < this.code.length;) {
            if (!this.blank(index)) {
                index++;
                continue;
            }
            const start = index;
            while (index < this.code.length && this.blank(index))
                index++;
            edits.push(...this.run(start, index));
        }
        return edits;
    }
    /** @param isValue Whether the calls form a single value, such as a condition, and not a branch of code. */
    collect(calls, parent, isValue = false) {
        for (const [i, call] of calls.entries()) {
            // Whitespace between two outputs is part of the value
            const joined = isValue && prints(calls[i - 1]) && prints(call);
            if (!joined)
                this.tokens.set(call.start, { kind: "call", call: parent });
            this.after.add(call.end);
            // Whitespace inside $escapeCode is part of the output
            if ((0, text_1.printsCode)(call.fn))
                continue;
            if (call.open !== null)
                this.after.add(call.open + 1);
            if (call.close !== null)
                this.tokens.set(call.close, { kind: "close", call });
            for (const separator of call.separators) {
                this.tokens.set(separator, { kind: "separator", call });
                this.after.add(separator + 1);
            }
            for (const [index, field] of call.fields.entries())
                this.collect(field.calls, call, call.fn.unwrap || (0, arguments_1.getArg)(call.fn, index)?.condition);
        }
    }
    /**
     * Trims trailing whitespace and indents the next line.
     * Preserves whitespace adjacent to literal text because it affects the output.
     */
    run(start, end) {
        const token = this.tokens.get(end);
        // When aligning to a property, include whitespace next to the string delimiters
        const opens = this.after.has(start) || (this.align && start === 0);
        const closes = !!token || (this.align && end === this.code.length);
        if (!opens || !closes)
            return [];
        const breaks = [];
        for (let i = start; i < end; i++)
            if (this.isLineBreak(i))
                breaks.push(i);
        if (!breaks.length)
            return [];
        const edits = [];
        const edit = (from, to, text) => {
            if (this.code.slice(from, to) !== text)
                edits.push({ start: from, end: to, text });
        };
        let from = start;
        for (const at of breaks) {
            // Preserve CRLF line endings
            edit(from, this.code[at - 1] === "\r" && at - 1 >= from ? at - 1 : at, "");
            from = at + 1;
        }
        // A missing token indicates the closing delimiter
        const indent = token ? this.indentFor(token) : this.first;
        edit(from, end, indent);
        this.indents.set(from, indent);
        return edits;
    }
    indentFor(token) {
        if (token.kind !== "call")
            return this.indentOf(token.call.start);
        return token.call ? this.indentOf(token.call.start) + this.unit : this.base;
    }
    /** Returns the updated indentation of the line containing the offset. */
    indentOf(offset) {
        const start = this.lineStart(offset);
        return this.indents.get(start) ?? this.written(start);
    }
    /** @returns A line's indentation as written. */
    written(start) {
        return start === 0 ? this.first : (0, embedded_1.indentAt)(this.code, start);
    }
    lineStart(offset) {
        return this.starts[(0, text_1.locate)(this.starts, offset).line - 1];
    }
    /** Checks for spaces, tabs and physical line breaks, including CRLF. */
    blank(index) {
        const char = this.code[index];
        return (char === " " || char === "\t" || this.isLineBreak(index) || (char === "\r" && this.isLineBreak(index + 1)));
    }
    /** Infers one indentation level from the gap between the property and its first code line. */
    keyStep() {
        const base = this.guessBase();
        return base.length > this.first.length && base.startsWith(this.first)
            ? base.slice(this.first.length)
            : undefined;
    }
    /** Returns the indentation of the first nonblank line. */
    guessBase() {
        for (let index = 0; index < this.code.length; index++) {
            if (!this.blank(index))
                return this.written(this.lineStart(index));
        }
        return this.first;
    }
    /** Estimates one indentation level from the most frequent difference between nested calls. */
    guessUnit() {
        const counts = new Map();
        for (const [offset, token] of this.tokens) {
            if (token.kind !== "call" || !token.call)
                continue;
            const line = this.lineStart(offset);
            const parent = this.lineStart(token.call.start);
            if (line === parent || this.code.slice(line, offset).trim())
                continue;
            // Text before the call prevents the formatter from moving it
            let gap = offset;
            while (gap > 0 && this.blank(gap - 1))
                gap--;
            if (!this.after.has(gap))
                continue;
            const own = this.written(line);
            const outer = this.written(parent);
            if (own.length <= outer.length || !own.startsWith(outer))
                continue;
            const step = own.slice(outer.length);
            counts.set(step, (counts.get(step) ?? 0) + 1);
        }
        // Prefer the shorter indentation step on ties
        return [...counts].sort(([a, x], [b, y]) => y - x || a.length - b.length)[0]?.[0];
    }
}
exports.Layout = Layout;
//# sourceMappingURL=Layout.js.map