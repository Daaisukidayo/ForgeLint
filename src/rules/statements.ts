import type { ICall, IFinding } from "../structures/Parser"
import { Rule } from "../types"
import { getArg } from "./arguments"
import { isComment, isInert, isBuiltIn } from "./calls"

/**
 * Finds branches outside the first argument of `$ifx`.
 * @param foreign Whether an extension controls the enclosing expression.
 */
export function misplacedElses(calls: ICall[], inIfx = false, foreign = false): IFinding[] {
    return calls.flatMap((call) => {
        const found = call.fields.flatMap((field, i) =>
            misplacedElses(field.calls, call.fn.name === "$ifx" && i === 0, foreign || !isBuiltIn(call))
        )
        const { name } = call.fn
        if (inIfx || foreign || !isBuiltIn(call) || (name !== "$else" && name !== "$elseIf")) return found

        const message =
            name === "$else"
                ? "$else outside $ifx always runs (use the third argument of $if, or $ifx[$if[...]$else[...]])"
                : "$elseIf outside $ifx runs independently (use $ifx[$if[...]$elseIf[...]])"
        return [{ rule: Rule.misplacedElse, start: call.start, end: call.nameEnd, message }, ...found]
    })
}

/** Finds unreachable code after `$stop` within the same field, excluding comments and whitespace. */
export function afterStop(code: string, calls: ICall[], end: number): IFinding[] {
    const found = calls.flatMap((call) => call.fields.flatMap((field) => afterStop(code, field.calls, field.end)))

    const stop = calls.findIndex((call) => isBuiltIn(call) && call.fn.name === "$stop")
    if (stop === -1) return found

    const comments = calls.slice(stop + 1).filter(isComment)
    const runs = (at: number) => /\S/.test(code[at]) && !comments.some((call) => at >= call.start && at < call.end)

    let first = calls[stop].end
    while (first < end && !runs(first)) first++
    if (first === end) return found

    let last = end - 1
    while (!runs(last)) last--

    return [
        ...found,
        { rule: Rule.unreachableCode, start: first, end: last + 1, message: "Code after $stop never runs" },
    ]
}

/** Arguments that handle `$break` and `$continue`. */
const LOOPS = new Map([
    ["$loop", "code"],
    ["$while", "code"],
])

/** Checks for a minimum ForgeScript version. An unknown version counts as the latest. */
export function since(version: string | undefined, min: string) {
    if (!version) return true

    const have = version.split(".").map((part) => parseInt(part) || 0)
    const want = min.split(".").map(Number)
    // Treat missing version components as zero
    const at = want.findIndex((part, i) => (have[i] ?? 0) !== part)
    return at === -1 || (have[at] ?? 0) > want[at]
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
])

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
])

const listed = (call: ICall, table: Map<string, string>, i: number) =>
    table.has(call.fn.name) && table.get(call.fn.name) === getArg(call.fn, i)?.name

const endsAll = (call: ICall, i: number) => !isBuiltIn(call) || listed(call, ENDS_ALL, i)

/** Checks whether an argument handles `$return` itself, so the statement does not end the enclosing code. */
export const endsReturn = (call: ICall, i: number, version: string | undefined) =>
    endsAll(call, i) || (listed(call, RETURNS, i) && (call.fn.name !== "$loop" || since(version, "2.2.0")))

/**
 * Finds control flow statements outside supported scopes.
 * @param ends The statements handled by the enclosing scope.
 */
export function misplacedStatements(
    calls: ICall[],
    ends: { loop: boolean; return: boolean },
    version: string | undefined
): IFinding[] {
    return calls.flatMap((call) => {
        if (isInert(call)) return []
        const { name } = call.fn
        const found = call.fields.flatMap((field, i) => {
            const inner = {
                loop: ends.loop || endsAll(call, i) || listed(call, LOOPS, i),
                return: ends.return || endsReturn(call, i, version),
            }
            return misplacedStatements(field.calls, inner, version)
        })
        if (!isBuiltIn(call)) return found

        const misplaced =
            ((name === "$break" || name === "$continue") && !ends.loop) || (name === "$return" && !ends.return)
        if (!misplaced) return found

        const message = `${name} is not allowed in outer scopes`
        return [{ rule: Rule.misplacedStatement, start: call.start, end: call.nameEnd, message }, ...found]
    })
}
