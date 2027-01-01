"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.checkText = checkText;
exports.checkScript = checkScript;
const Formatter_1 = require("../structures/Formatter");
const Parser_1 = require("../structures/Parser");
const embedded_1 = require("./embedded");
const scanScript_1 = require("./scanScript");
const text_1 = require("../utils/text");
/**
 * Checks decoded blocks and maps problems and edits to their original file positions.
 * @returns Problems, edits and the updated text if formatting changes the file.
 */
function checkText(text, codes, linter, formatter, alignToKey = true) {
    const starts = (0, text_1.lineStarts)(text);
    const problems = [];
    const edits = [];
    for (const embedded of codes) {
        const { code, escapedBracket, custom, event } = embedded;
        const found = event && linter.lintEvent(event.name, undefined, code);
        const parsed = Parser_1.Parser.parse(code, linter.registry, escapedBracket);
        // Reuse the parse result only when both passes resolve function names identically
        const shared = formatter.registry === linter.registry ? parsed : undefined;
        const linted = linter.lint(code, escapedBracket, custom, parsed);
        problems.push(...(0, embedded_1.problemsInFile)(linted, embedded, starts, text, parsed.tail));
        edits.push(...(0, embedded_1.editsInFile)(text, embedded, formatter.edits(code, { ...embedded, alignToKey }, shared)));
        if (event && found)
            problems.push({ ...found, start: event.start, end: event.end, ...(0, text_1.locate)(starts, event.start) });
    }
    const formatted = (0, Formatter_1.applyEdits)(text, edits);
    return {
        problems: problems.sort((a, b) => a.start - b.start || a.end - b.end),
        edits,
        formatted: formatted === text ? undefined : formatted,
    };
}
/**
 * Checks ForgeScript in JavaScript or TypeScript source text, including unsaved editor buffers.
 * @returns File-relative problems, formatting edits and the updated text if it changed.
 */
function checkScript(text, linter, formatter, options = {}) {
    const { literals } = (0, scanScript_1.scanScript)(text, new Set(options.properties ?? ["code"]));
    const codes = literals.map((literal) => (0, embedded_1.cook)(text, literal));
    return checkText(text, codes, linter, formatter, options.alignToKey);
}
//# sourceMappingURL=checkScript.js.map