"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.conditionProblems = conditionProblems;
const types_1 = require("../types");
const statements_1 = require("./statements");
/** Condition operators. `=` and `&&` are text. */
const OPERATORS = new Set(["==", "!=", "<=", ">=", "<", ">"]);
/** Operators that compare with `Number()`, which ignores spaces. */
const NUMERIC = new Set(["<=", ">=", "<", ">"]);
function piecesOf(code, field) {
    const pieces = [];
    let next = 0;
    for (let at = field.start; at < field.end;) {
        const call = field.calls[next];
        if (call?.start === at) {
            pieces.push({ char: "", at, plain: false, call: true });
            at = call.end;
            next++;
        }
        else if (code[at] === "\\") {
            pieces.push({ char: code[at + 1] ?? "", at, plain: false });
            at += 2;
        }
        else
            pieces.push({ char: code[at], at: at++, plain: true });
    }
    return pieces;
}
/** See ForgeScript's `parseConditionField`. */
function operatorAt(pieces, i) {
    if (!pieces[i]?.plain)
        return "";
    const two = pieces[i + 1]?.plain ? pieces[i].char + pieces[i + 1].char : "";
    return OPERATORS.has(two) ? two : OPERATORS.has(pieces[i].char) ? pieces[i].char : "";
}
const isSpace = (piece) => piece.plain && /\s/.test(piece.char);
function edgeSpaces(side) {
    const first = side.findIndex((piece) => !isSpace(piece));
    if (first === -1)
        return side.length ? [side] : [];
    let last = side.length - 1;
    while (isSpace(side[last]))
        last--;
    return [side.slice(0, first), side.slice(last + 1)].filter((run) => run.length);
}
const isPlain = (piece, char) => !!piece?.plain && piece.char === char;
const invalid = (start, end, message) => ({
    rule: types_1.Rule.invalidCondition,
    start,
    end,
    message,
});
const spaceProblems = (sides, message) => sides.flatMap(edgeSpaces).map((run) => ({
    rule: types_1.Rule.conditionSpaces,
    start: run[0].at,
    end: run[run.length - 1].at + 1,
    message,
}));
/** Finds `&&` or `||` between two conditions. */
function combinedConditions(pieces) {
    const hasOperator = (side) => side.some((_, i) => operatorAt(side, i));
    // An operator-like sequence on one side of a comparison may be literal text
    const pair = pieces.findIndex((piece, i) => piece.plain &&
        "&|".includes(piece.char) &&
        isPlain(pieces[i + 1], piece.char) &&
        hasOperator(pieces.slice(0, i)) === hasOperator(pieces.slice(i + 2)));
    if (pair === -1)
        return null;
    const written = pieces[pair].char.repeat(2);
    return invalid(pieces[pair].at, pieces[pair].at + 2, `${written} is not a valid condition operator (to combine conditions, use ${written === "&&" ? "$and" : "$or"}[a==b;c==d])`);
}
/** Checks a condition without an operator. */
function valueProblems(pieces, field, required) {
    const not = pieces.find((piece) => isPlain(piece, "!"));
    if (not) {
        const message = "! cannot negate a condition (use value!=true to test for a value other than true)";
        return [invalid(not.at, not.at + 1, message)];
    }
    const equals = pieces.find((piece) => isPlain(piece, "="));
    if (equals)
        return [invalid(equals.at, equals.at + 1, "= is not a valid condition operator (use ==)")];
    const literal = field.literal?.trim();
    // Whitespace cannot change the result of a literal false condition
    if (literal === "false")
        return [];
    if (literal !== undefined && literal !== "true" && (literal || required)) {
        const message = `A condition without an operator must be exactly "true" to pass (got ${JSON.stringify(field.literal)})`;
        return [invalid(field.start, field.end, message)];
    }
    return spaceProblems([pieces], 'A condition without an operator must be exactly "true" to pass (remove the spaces and line breaks around it)');
}
/**
 * Checks both sides of a comparison.
 * @param index The index of the piece where the operator starts.
 */
function comparisonProblems(pieces, field, index) {
    const op = operatorAt(pieces, index);
    const { at } = pieces[index];
    const lhs = pieces.slice(0, index);
    const rhs = pieces.slice(index + op.length);
    if ((op === "==" || op === "!=") && isPlain(rhs[0], "=")) {
        return [invalid(at, at + 3, `${op}= is not a valid condition operator (use ${op})`)];
    }
    if ((op === "<" || op === ">") && isPlain(lhs.at(-1), "=")) {
        return [invalid(at - 1, at + 1, `=${op} is not a valid condition operator (use ${op}=)`)];
    }
    if (op === "<" && isPlain(rhs[0], ">")) {
        return [invalid(at, at + 2, "<> is not a valid condition operator (use !=)")];
    }
    // Additional angle brackets may belong to a Discord mention or emoji
    const second = rhs.findIndex((_, i) => ["==", "!="].includes(operatorAt(rhs, i)));
    if (second !== -1) {
        const extra = operatorAt(rhs, second);
        const message = `ForgeScript treats the second ${extra} as text (use $and[a==b;c==d] to combine conditions)`;
        return [invalid(rhs[second].at, rhs[second].at + extra.length, message)];
    }
    if (!NUMERIC.has(op)) {
        return spaceProblems([lhs, rhs], `Operator ${op} includes surrounding whitespace in the comparison (remove extra spaces and line breaks)`);
    }
    const sides = [
        [lhs, field.start, at],
        [rhs, at + op.length, field.end],
    ];
    for (const [side, start, end] of sides) {
        const value = side.map((piece) => piece.char).join("");
        if (side.length && !side.some((piece) => piece.call) && isNaN(Number(value))) {
            const message = `Operator ${op} requires numbers (got ${JSON.stringify(value)}, so the condition is always false)`;
            return [invalid(start, end, message)];
        }
    }
    return [];
}
/**
 * Reports the first invalid expression or any whitespace that affects comparison.
 * @param required Whether an empty condition is invalid.
 */
function conditionProblems(code, field, required, version) {
    // Control flow may exit a condition before the comparison runs
    if ((0, statements_1.misplacedStatements)(field.calls, { loop: false, return: false }, version).length)
        return [];
    const pieces = piecesOf(code, field);
    const combined = combinedConditions(pieces);
    if (combined)
        return [combined];
    const index = pieces.findIndex((_, i) => operatorAt(pieces, i));
    return index === -1 ? valueProblems(pieces, field, required) : comparisonProblems(pieces, field, index);
}
//# sourceMappingURL=conditions.js.map