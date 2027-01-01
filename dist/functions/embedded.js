"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.validEscapes = validEscapes;
exports.indentAt = indentAt;
exports.cook = cook;
exports.problemsInFile = problemsInFile;
exports.editsInFile = editsInFile;
const types_1 = require("../types");
const text_1 = require("../utils/text");
/** Rules that support escaping a closing bracket. */
const ESCAPABLE = new Set([types_1.Rule.unescapedBracket, types_1.Rule.strayBracket]);
const ESCAPES = { n: "\n", t: "\t", r: "\r", b: "\b", f: "\f", v: "\v" };
const NUMERIC_ESCAPE = /\\(?:x([\da-fA-F]{2})|u([\da-fA-F]{4})|u\{([\da-fA-F]+)\}|(0)(?!\d))/y;
function numericEscape(source, at) {
    NUMERIC_ESCAPE.lastIndex = at;
    const match = NUMERIC_ESCAPE.exec(source);
    if (!match)
        return null;
    const point = parseInt(match[1] ?? match[2] ?? match[3] ?? match[4], 16);
    return point <= 0x10ffff ? { point, end: NUMERIC_ESCAPE.lastIndex } : null;
}
/** Returns whether the text has no malformed or legacy octal escapes. */
function validEscapes(text) {
    for (let i = text.indexOf("\\"); i !== -1; i = text.indexOf("\\", i + 2)) {
        if (/[xu\d]/.test(text[i + 1]) && !numericEscape(text, i))
            return false;
    }
    return true;
}
/** Returns the indentation of the line containing the given offset. */
function indentAt(source, offset) {
    let start = offset;
    while (start > 0 && source[start - 1] !== "\n")
        start--;
    let end = start;
    while (source[end] === " " || source[end] === "\t")
        end++;
    return source.slice(start, end);
}
/** Decodes a string literal and records the source offsets for each character. */
function cook(source, literal) {
    let code = "";
    const map = [];
    /** Both halves of a surrogate pair can come from the same escape. */
    const push = (char, at) => {
        for (let i = 0; i < char.length; i++)
            map.push(at);
        code += char;
    };
    let i = literal.start;
    while (i < literal.end) {
        const char = source[i];
        // JavaScript normalizes template line endings to LF
        if (char === "\r") {
            push("\n", i);
            i += source[i + 1] === "\n" ? 2 : 1;
            continue;
        }
        if (char !== "\\" || literal.raw) {
            push(char, i);
            i++;
            continue;
        }
        const next = source[i + 1];
        if (next in ESCAPES) {
            push(ESCAPES[next], i);
            i += 2;
        }
        else if (next === "\r") {
            // Line continuations produce no characters
            i += source[i + 2] === "\n" ? 3 : 2;
        }
        else if (next === "\n" || next === "\u2028" || next === "\u2029") {
            i += 2;
        }
        else if (next === "x" || next === "u" || next === "0") {
            const escape = numericEscape(source, i);
            push(String.fromCodePoint(escape.point), i);
            i = escape.end;
        }
        else {
            // Decode escaped punctuation and delimiters
            push(next ?? char, i);
            i += 2;
        }
    }
    map.push(literal.end);
    return {
        code,
        map,
        isLineBreak: (index) => code[index] === "\n" && (source[map[index]] === "\n" || source[map[index]] === "\r"),
        indent: indentAt(source, literal.start),
        escapedBracket: literal.raw ? "\\]" : "\\\\]",
        event: literal.event,
        custom: literal.custom,
    };
}
/**
 * Maps problems to file positions and attaches available bracket fixes.
 * @param tail The offset after the last top-level call.
 */
function problemsInFile(problems, embedded, starts, source, tail) {
    // Insert the escape prefix before the original bracket
    const escape = embedded.escapedBracket.slice(0, -1);
    return problems.map((problem) => {
        const start = embedded.map[problem.start];
        // JavaScript drops the backslash in \], so one more completes the escape
        const text = source[start] === "]" ? escape : source.startsWith("\\]", start) ? "\\" : "";
        // ForgeScript prints a backslash after the last call
        const printed = problem.rule === types_1.Rule.strayBracket && problem.start >= tail;
        const fix = ESCAPABLE.has(problem.rule) && text && !printed ? { fix: { start, end: start, text } } : {};
        return { ...problem, start, end: embedded.map[problem.end], ...(0, text_1.locate)(starts, start), ...fix };
    });
}
/** Maps formatting edits to file positions and skips edits that would modify an escape sequence. */
function editsInFile(source, embedded, edits) {
    return edits.flatMap((edit) => {
        const start = embedded.map[edit.start];
        const end = embedded.map[edit.end];
        const same = source.slice(start, end) === embedded.code.slice(edit.start, edit.end);
        return same ? [{ start, end, text: edit.text }] : [];
    });
}
//# sourceMappingURL=embedded.js.map