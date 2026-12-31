import type { FunctionRegistry } from "../structures/FunctionRegistry"
import { type ICall, type IField, type IFinding, Parser } from "../structures/Parser"
import { type IFunctionInfo, Rule } from "../types"
import { getArg } from "./arguments"
import { isInert, isBuiltIn } from "./calls"

/** Functions that read an existing variable, including arithmetic assignments. */
const READS = new Set(["$get", "$has", "$letSum", "$letSub", "$letMulti", "$letDivide"])

/** An extension's variable function may keep variables elsewhere. */
const replacedVariable = (call: ICall) => (READS.has(call.fn.name) || call.fn.name === "$let") && !isBuiltIn(call)

/** Functions that run code from outside the text with the same variables. */
const OPAQUE = new Set(["$eval", "$djsEval", "$callFunction", "$callLocalFunction"])

/** Collects executable calls and skips the contents of comments and escaped code. */
export const running = (calls: ICall[]): ICall[] =>
    calls.flatMap((call) => (isInert(call) ? [] : [call, ...running(call.fields.flatMap((field) => field.calls))]))

/** Finds unused assignments unless a dynamic call could read arbitrary variables. */
function unusedVariables(live: ICall[], readsOf: (fn: IFunctionInfo) => Set<string> | null): IFinding[] {
    const read = new Set<string>()

    for (const call of live) {
        const reads = call.fn.code === undefined ? null : readsOf(call.fn)
        for (const name of reads ?? []) read.add(name)
        if (!reads && (call.fn.opaque || OPAQUE.has(call.fn.name) || replacedVariable(call))) return []
    }

    const set = new Map<string, IField>()

    for (const call of live) {
        const reads = READS.has(call.fn.name)
        if (!reads && call.fn.name !== "$let") continue

        // A dynamic read could reference any declared name
        const name = call.fields[0]?.literal
        if (name == null) {
            if (reads) return []
            continue
        }

        if (reads) read.add(name)
        else if (name && !set.has(name)) set.set(name, call.fields[0])
    }

    return [...set]
        .filter(([name]) => !read.has(name))
        .map(([name, field]) => {
            const other = [...read].find((key) => key.toLowerCase() === name.toLowerCase())
            return {
                rule: Rule.unusedVariable,
                start: field.start,
                end: field.end,
                message: `Variable ${name} is declared but never used${other ? ` (${other} is a different variable, names are case-sensitive)` : ""}`,
            }
        })
}

/** Functions that set a variable for `$get`. */
export const SETS = new Set(["$let", "$letSum", "$letSub", "$letMulti", "$letDivide"])

/** ForgeScript functions that store a variable for `$env`. */
const ENV_SETTERS = new Set(
    (
        "$arrayAdvancedSort $arrayConcat $arrayCreate $arrayEvery $arrayFilter $arrayFind $arrayFindIndex $arrayFindLast " +
        "$arrayFindLastIndex $arrayForEach $arrayLoad $arrayMap $arrayReduce $arrayReverse $arrayShuffle $arraySlice " +
        "$arraySome $arraySort $arrayUnique $segmentTextSplit $textSplit $bufferAlloc $bufferAllocUnsafe $bufferResize " +
        "$transcript $httpRequest $jsonAssign $jsonLoad $awaitMessage $callLocalFunction $localFunction $loop $try " +
        "$wsOn $wsSend $suppressErrors"
    ).split(" ")
)

/** Argument names that identify the variable stored for `$env`. */
const VARIABLE_ARG = /variable( name)?$|^var\d$|^params$/i

/** Functions that can set variables from code outside the text. */
const SETS_UNSEEN = new Set(["$eval", "$djsEval"])

/**
 * Returns all assignments, or `null` if external code or a dynamic name may set any variable.
 * @param functions The functions that count as assignments.
 */
export function assignmentsIn(live: ICall[], functions = SETS): ICall[] | null {
    const hides = (call: ICall) => (call.fn.opaque && call.fn.code === undefined) || SETS_UNSEEN.has(call.fn.name)
    if (live.some((call) => hides(call) || replacedVariable(call))) return null

    const sets = live.filter((call) => functions.has(call.fn.name))
    return sets.every((call) => typeof call.fields[0]?.literal === "string") ? sets : null
}

/** Finds reads without a known assignment. */
function undefinedVariables(live: ICall[]): IFinding[] {
    const assignments = assignmentsIn(live)
    if (!assignments) return []

    const set = new Set(assignments.map((call) => call.fields[0].literal!))
    const got = new Map<string, IField>()

    for (const { fn, fields } of live) {
        const name = fields[0]?.literal
        if (fn.name === "$get" && name && !got.has(name)) got.set(name, fields[0])
    }

    return [...got]
        .filter(([name]) => !set.has(name))
        .map(([name, field]) => {
            const env = live.find(
                (call) =>
                    isBuiltIn(call) &&
                    ENV_SETTERS.has(call.fn.name) &&
                    call.fields.some(
                        (field, i) => field.literal === name && VARIABLE_ARG.test(getArg(call.fn, i)?.name ?? "")
                    )
            )
            const other = [...set].find((key) => key.toLowerCase() === name.toLowerCase())
            let details = "$get returns nothing"
            if (env) details += `, ${env.spelling} stores it for $env[${name}]`
            else if (other) details += `, ${other} is set, names are case-sensitive`
            const message = `Variable ${name} is never set (${details})`
            return { rule: Rule.undefinedVariable, start: field.start, end: field.end, message }
        })
}

/** Cache custom function reads for a single pass. The registry may change between calls. */
class VariableReads {
    private readonly reads = new Map<IFunctionInfo, Set<string> | null>()
    /** Counts reads cut short by recursion, e.g. when `$a` calls `$b` and `$b` calls `$a`. */
    private cycles = 0

    public constructor(private readonly registry: FunctionRegistry) {}

    /** Collects direct and indirect reads of caller variables. A `null` result indicates dynamic access. */
    public readsOf(fn: IFunctionInfo, seen = new Set<IFunctionInfo>()): Set<string> | null {
        if (this.reads.has(fn)) return this.reads.get(fn)!
        if (seen.has(fn)) {
            this.cycles++
            return new Set()
        }
        const cycles = this.cycles
        seen.add(fn)

        let found: Set<string> | null = new Set()
        for (const call of running(Parser.parse(fn.code!, this.registry).calls)) {
            if (call.fn.code !== undefined) {
                const inner = this.readsOf(call.fn, seen)
                found = inner && new Set([...found, ...inner])
            } else if (call.fn.opaque || OPAQUE.has(call.fn.name) || replacedVariable(call)) found = null
            else if (READS.has(call.fn.name)) {
                const name = call.fields[0]?.literal
                found = name == null ? null : found.add(name)
            }
            if (!found) break
        }

        seen.delete(fn)
        // Only cache complete results after recursion returns to the start of a cycle
        if (!seen.size || this.cycles === cycles) this.reads.set(fn, found)
        return found
    }
}

/** Checks variable usage in a single block. Custom functions may inherit assignments from their caller. */
export function variableProblems(calls: ICall[], registry: FunctionRegistry, custom: boolean) {
    const live = running(calls)
    const reads = new VariableReads(registry)
    const findings = unusedVariables(live, (fn) => reads.readsOf(fn))
    if (!custom) findings.push(...undefinedVariables(live))
    return findings
}
