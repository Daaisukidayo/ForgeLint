"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.endsReturn = void 0;
exports.misplacedElses = misplacedElses;
exports.afterStop = afterStop;
exports.since = since;
exports.misplacedStatements = misplacedStatements;
const types_1 = require("../types");
const arguments_1 = require("./arguments");
const calls_1 = require("./calls");
/**
 * Finds branches outside the first argument of `$ifx`.
 * @param foreign Whether an extension controls the enclosing expression.
 */
function misplacedElses(calls, inIfx = false, foreign = false) {
    return calls.flatMap((call) => {
        const found = call.fields.flatMap((field, i) => misplacedElses(field.calls, call.fn.name === "$ifx" && i === 0, foreign || !(0, calls_1.isBuiltIn)(call)));
        const { name } = call.fn;
        if (inIfx || foreign || !(0, calls_1.isBuiltIn)(call) || (name !== "$else" && name !== "$elseIf"))
            return found;
        const message = name === "$else"
            ? "$else outside $ifx always runs (use the third argument of $if, or $ifx[$if[...]$else[...]])"
            : "$elseIf outside $ifx runs independently (use $ifx[$if[...]$elseIf[...]])";
        return [{ rule: types_1.Rule.misplacedElse, start: call.start, end: call.nameEnd, message }, ...found];
    });
}
/** Finds unreachable code after `$stop` within the same field, excluding comments and whitespace. */
function afterStop(code, calls, end) {
    const found = calls.flatMap((call) => call.fields.flatMap((field) => afterStop(code, field.calls, field.end)));
    const stop = calls.findIndex((call) => (0, calls_1.isBuiltIn)(call) && call.fn.name === "$stop");
    if (stop === -1)
        return found;
    const comments = calls.slice(stop + 1).filter(calls_1.isComment);
    const runs = (at) => /\S/.test(code[at]) && !comments.some((call) => at >= call.start && at < call.end);
    let first = calls[stop].end;
    while (first < end && !runs(first))
        first++;
    if (first === end)
        return found;
    let last = end - 1;
    while (!runs(last))
        last--;
    return [
        ...found,
        { rule: types_1.Rule.unreachableCode, start: first, end: last + 1, message: "Code after $stop never runs" },
    ];
}
/** Arguments that handle `$break` and `$continue`. */
const LOOPS = new Map([
    ["$loop", "code"],
    ["$while", "code"],
]);
/** Checks for a minimum ForgeScript version. An unknown version counts as the latest. */
function since(version, min) {
    if (!version)
        return true;
    const have = version.split(".").map((part) => parseInt(part) || 0);
    const want = min.split(".").map(Number);
    // Treat missing version components as zero
    const at = want.findIndex((part, i) => (have[i] ?? 0) !== part);
    return at === -1 || (have[at] ?? 0) > want[at];
}
/** Arguments that handle `$return`. This includes `$loop` from ForgeScript 2.2.0 onward. */
const RETURNS = new Map([
    ["$arrayEvery", "code"],
    ["$arrayFilter", "code"],
    ["$arrayFind", "code"],
    ["$arrayFindIndex", "code"],
    ["$arrayFindLast", "code"],
    ["$arrayFindLastIndex", "code"],
    ["$arrayMap", "code"],
    ["$arrayReduce", "code"],
    ["$arraySome", "code"],
    ["$transcript", "code"],
    ["$function", "code"],
    ["$loop", "code"],
]);
/** Arguments that handle all three control flow statements. */
const ENDS_ALL = new Map([
    ["$try", "code"],
    ["$localFunction", "code"],
    ["$async", "code"],
    ["$arrayAdvancedSort", "code"],
    ["$setTimeout", "code"],
    ["$setInterval", "code"],
    ["$wsOn", "callback"],
    ["$wsSend", "callback"],
    ["$awaitComponent", "filter"],
    ["$awaitMessage", "filter"],
    ["$awaitModalSubmit", "filter"],
    ["$suppressErrors", "code"],
]);
const listed = (call, table, i) => table.has(call.fn.name) && table.get(call.fn.name) === (0, arguments_1.getArg)(call.fn, i)?.name;
const endsAll = (call, i) => !(0, calls_1.isBuiltIn)(call) || listed(call, ENDS_ALL, i);
/** Checks whether an argument handles `$return` itself, so the statement does not end the enclosing code. */
const endsReturn = (call, i, version) => endsAll(call, i) || (listed(call, RETURNS, i) && (call.fn.name !== "$loop" || since(version, "2.2.0")));
exports.endsReturn = endsReturn;
/**
 * Finds control flow statements outside supported scopes.
 * @param ends The statements handled by the enclosing scope.
 */
function misplacedStatements(calls, ends, version) {
    return calls.flatMap((call) => {
        if ((0, calls_1.isInert)(call))
            return [];
        const { name } = call.fn;
        const found = call.fields.flatMap((field, i) => {
            const inner = {
                loop: ends.loop || endsAll(call, i) || listed(call, LOOPS, i),
                return: ends.return || (0, exports.endsReturn)(call, i, version),
            };
            return misplacedStatements(field.calls, inner, version);
        });
        if (!(0, calls_1.isBuiltIn)(call))
            return found;
        const misplaced = ((name === "$break" || name === "$continue") && !ends.loop) || (name === "$return" && !ends.return);
        if (!misplaced)
            return found;
        const message = `${name} is not allowed in outer scopes`;
        return [{ rule: types_1.Rule.misplacedStatement, start: call.start, end: call.nameEnd, message }, ...found];
    });
}
//# sourceMappingURL=statements.js.map