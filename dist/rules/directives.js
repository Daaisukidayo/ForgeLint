"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.directivesIn = directivesIn;
exports.silenced = silenced;
const validateRules_1 = require("../functions/validateRules");
const types_1 = require("../types");
const text_1 = require("../utils/text");
const calls_1 = require("./calls");
const KINDS = ["disable", "enable", "disable-line", "disable-next-line"];
const DIRECTIVES = KINDS.map((kind) => `forgelint-${kind}`);
const DIRECTIVE = new RegExp(`^forgelint-(${KINDS.join("|")})(?:\\s+([\\s\\S]*))?$`);
/** Collects directives from calls flattened in source order and reports unrecognized names. */
function directivesIn(code, calls, starts) {
    const directives = [];
    const findings = [];
    const invalid = (call, message) => findings.push({ rule: types_1.Rule.invalidDirective, start: call.start, end: call.end, message });
    let skipUntil = 0;
    for (const call of calls) {
        // A comment can be a directive, but comments in its text or escaped code cannot
        if (call.start < skipUntil || !(0, calls_1.isInert)(call))
            continue;
        skipUntil = call.end;
        if (!(0, calls_1.isComment)(call) || call.open === null || call.close === null)
            continue;
        // A double hyphen introduces a reason for the directive
        const [written] = code.slice(call.open + 1, call.close).split(/\s--(?:\s|$)/);
        const noteAt = call.open + 1 + written.length;
        if (call.fields.some((field) => field.calls.some((inner) => inner.start < noteAt)))
            continue;
        const text = written.trim();
        const match = DIRECTIVE.exec(text);
        if (!match) {
            const word = /^forgelint[-_ ]\S*/i.exec(text)?.[0];
            const guess = word && (0, text_1.closest)(word, DIRECTIVES);
            // Distinguish a misspelled directive from an ordinary comment about ForgeLint
            if (word && (guess || /^forgelint-/i.test(word)))
                invalid(call, `Unknown directive with name ${word} (${guess ? `did you mean ${guess}?` : `the directives are ${DIRECTIVES.join(", ")}`})`);
            continue;
        }
        const rules = match[2]?.split(/[\s,;]+/).filter(Boolean);
        for (const rule of rules ?? []) {
            const error = (0, validateRules_1.ruleNameError)(rule);
            if (error)
                invalid(call, error);
        }
        directives.push({
            kind: match[1],
            rules: rules?.length ? rules : null,
            at: call.end,
            line: (0, text_1.locate)(starts, call.end - 1).line,
        });
    }
    return { directives, findings };
}
/** Evaluates matching directives in source order. */
function silenced(rule, start, line, directives) {
    let off = false;
    for (const directive of directives) {
        if (directive.rules && !directive.rules.includes(rule))
            continue;
        if (directive.kind === "disable-next-line" && line === directive.line + 1)
            return true;
        if (directive.kind === "disable-line" && line === directive.line)
            return true;
        if (directive.at <= start) {
            if (directive.kind === "disable")
                off = true;
            else if (directive.kind === "enable")
                off = false;
        }
    }
    return off;
}
//# sourceMappingURL=directives.js.map