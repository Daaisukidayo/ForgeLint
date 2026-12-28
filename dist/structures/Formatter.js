"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.Formatter = void 0;
exports.applyEdits = applyEdits;
const text_1 = require("../utils/text");
const Layout_1 = require("./@internal/Layout");
const types_1 = require("../types");
const Parser_1 = require("./Parser");
/** Collects calls eligible for formatting while preserving the contents of `$escapeCode`. */
const formatted = (calls) => calls.flatMap((call) => [
    call,
    ...((0, text_1.printsCode)(call.fn) ? [] : formatted(call.fields.flatMap((field) => field.calls))),
]);
/** When nesting is ambiguous, only correct function names. */
const BROKEN = new Set([types_1.Rule.unclosedBracket, types_1.Rule.unescapedBracket, types_1.Rule.strayBracket, types_1.Rule.missingBrackets]);
/**
 * Applies non-overlapping edits to the original text.
 * @returns The updated text.
 */
function applyEdits(text, edits) {
    let out = "";
    let at = 0;
    for (const edit of [...edits].sort((a, b) => a.start - b.start)) {
        out += text.slice(at, edit.start) + edit.text;
        at = edit.end;
    }
    return out + text.slice(at);
}
/** Corrects function name casing and indentation while preserving literal output. */
class Formatter {
    registry;
    indent;
    /** @param indent Spaces per level or `"tab"`. Defaults to the detected indentation or four spaces. */
    constructor(registry, indent) {
        this.registry = registry;
        this.indent = indent;
    }
    /** Returns the formatted ForgeScript code. */
    format(code, options = {}) {
        return applyEdits(code, this.edits(code, options));
    }
    /**
     * Computes formatting changes in source order.
     * @param parsed An optional parse result created with the same registry.
     */
    edits(code, options = {}, { calls, findings } = Parser_1.Parser.parse(code, this.registry)) {
        const edits = formatted(calls)
            .map((call) => ({ start: call.nameStart, end: call.nameEnd, text: call.spelling.slice(1) }))
            .filter((edit) => code.slice(edit.start, edit.end) !== edit.text);
        if (!findings.some((finding) => BROKEN.has(finding.rule))) {
            edits.push(...new Layout_1.Layout(code, calls, options, this.indent).edits());
        }
        return edits.sort((a, b) => a.start - b.start);
    }
}
exports.Formatter = Formatter;
//# sourceMappingURL=Formatter.js.map