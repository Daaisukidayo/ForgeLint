import { HOLE } from "../functions/embedded"
import { closest, lineStarts, locate, plural, signature } from "../functions/text"
import { ICommandName, IFunctionArg, IFunctionInfo, IProblem, Rule, RuleSettings, Severity } from "../types"
import { FunctionRegistry } from "./FunctionRegistry"
import { ICall, IField, IFinding, IParsed, Parser, flatten } from "./Parser"

export const DefaultSeverities: Record<Rule, Severity> = {
    [Rule.unknownFunction]: Severity.error,
    [Rule.unknownEvent]: Severity.error,
    [Rule.duplicateCommand]: Severity.warning,
    [Rule.gluedName]: Severity.warning,
    [Rule.tooFewArguments]: Severity.error,
    [Rule.tooManyArguments]: Severity.error,
    [Rule.missingBrackets]: Severity.error,
    [Rule.unexpectedBrackets]: Severity.warning,
    [Rule.unclosedBracket]: Severity.error,
    [Rule.unescapedBracket]: Severity.error,
    [Rule.strayBracket]: Severity.warning,
    [Rule.modifierOrder]: Severity.error,
    [Rule.invalidArgument]: Severity.error,
    [Rule.invalidCondition]: Severity.error,
    [Rule.conditionSpaces]: Severity.warning,
    [Rule.misplacedElse]: Severity.error,
    [Rule.unreachableCode]: Severity.warning,
    [Rule.interpolatedCode]: Severity.warning,
    [Rule.misplacedStatement]: Severity.error,
    [Rule.ignoredModifier]: Severity.warning,
    [Rule.unusedVariable]: Severity.warning,
    [Rule.undefinedVariable]: Severity.warning,
    [Rule.deprecated]: Severity.warning,
    [Rule.functionCase]: Severity.info,
}

/** A `$c[forgelint-...]` directive. */
interface IDirective {
    kind: "disable" | "enable" | "disable-line" | "disable-next-line"
    /** `null` means every rule. */
    rules: string[] | null
    /** Right after the `$c[...]`. */
    at: number
    /** The line of its `]`. */
    line: number
}

const DIRECTIVE = /^forgelint-(disable-next-line|disable-line|disable|enable)(?:\s+([\s\S]*))?$/

/** The most enum values listed in a message. */
const SHOWN_VALUES = 8

/** Types ForgeScript makes something out of empty text. Any other required argument errors when empty. */
const EMPTY_OK = new Set(["String", "Unknown", "Number", "BigInt", "Time"])

/** @throws On an unknown rule or setting. */
export function validateRules(rules: RuleSettings = {}) {
    const names = Object.values(Rule) as string[]
    const settings = [...Object.values(Severity), "off"] as string[]

    for (const [rule, setting] of Object.entries(rules ?? {})) {
        if (!names.includes(rule)) throw new Error(`Unknown rule with name ${rule} (the rules are ${names.join(", ")})`)
        if (!settings.includes(setting as string)) {
            throw new Error(`Rule ${rule} must be one of ${settings.join(", ")} (got ${JSON.stringify(setting)})`)
        }
    }
}

/** @returns The fields needed, up to the last required argument. */
const minimumArgs = (fn: IFunctionInfo) => fn.args.map((arg) => arg.required).lastIndexOf(true) + 1

/** @returns The argument a field fills. A rest argument takes all fields from its own on. */
function argAt(fn: IFunctionInfo, index: number): IFunctionArg | undefined {
    const rest = fn.args.findIndex((arg) => arg.rest)
    return fn.args[rest !== -1 && index >= rest ? rest : index]
}

/** Units of ForgeScript's `TimeParser`. Case-sensitive: `m` is minutes, `M` months. */
const TIME_UNITS = new Set(["s", "m", "h", "d", "w", "M", "y"])

/** Milliseconds, or what `parseToMS` of ms-utility reads. `1h30` is `1h`. See ForgeScript's `resolveTime`. */
function isTime(value: string) {
    if (!isNaN(Number(value))) return true

    const digit = (char: string | undefined) => !!char && /[0-9]/.test(char)
    let digits = ""
    let unit = ""

    for (let i = 0; i < value.length; i++) {
        if (digit(value[i])) {
            digits += value[i]
            continue
        }

        unit += value[i]
        if (i + 1 < value.length && !digit(value[i + 1])) continue
        if (!TIME_UNITS.has(unit) || !digits) return false
        digits = unit = ""
    }

    return true
}

/**
 * Only types ForgeScript checks the same way at runtime.
 * @returns Why plain text can't be the argument, to go after `Argument "x" of $fn`. Nothing if it can or isn't plain.
 */
function invalidLiteral(arg: IFunctionArg, field: IField) {
    const value = field.literal
    // forgescript just leaves out an empty optional argument. A `${...}` could be anything
    if (arg.condition || value === null || (!arg.required && !value) || value.includes(HOLE)) return

    const shown = JSON.stringify(value)
    if (!value && !EMPTY_OK.has(arg.type)) return "is required but empty"

    switch (arg.type) {
        case "Number":
            return isNaN(Number(value)) ? `must be a number (got ${shown})` : undefined

        case "Boolean":
            return value === "true" || value === "false" ? undefined : `must be true or false (got ${shown})`

        case "Time":
            return isTime(value) ? undefined : `must be a time, e.g. 10s, 5m or 1h30m (got ${shown})`

        case "Enum": {
            if (!arg.enum || arg.enum.includes(value)) return

            const names = arg.enum.filter((name) => isNaN(Number(name)))
            const more = names.length > SHOWN_VALUES ? ", ..." : ""
            return `must be one of ${names.slice(0, SHOWN_VALUES).join(", ")}${more} (got ${shown})`
        }
    }
}

const isComment = (call: ICall) => call.spelling.toLowerCase() === "$c"

/** Whether it's ForgeScript's own function, not an extension's that took its name. Rules about what a function of ForgeScript does need it. */
const own = (call: ICall) => call.fn.source === "ForgeScript"

/** @returns Where each `HOLE` is, a `${...}` of a file. */
const holesIn = (code: string) =>
    [...code.matchAll(new RegExp(HOLE, "g"))].map((match): [number, number] => [match.index, match.index + 1])

/** Functions that read a variable. `$letSum` and the like add to what's there. */
const READS = new Set(["$get", "$has", "$letSum", "$letSub", "$letMulti", "$letDivide"])

/** @returns Whether an extension replaced a variable function: it may keep variables elsewhere. */
const replacedVariable = (call: ICall) => (READS.has(call.fn.name) || call.fn.name === "$let") && !own(call)

/** Functions that run code that isn't in the text, with the same variables. */
const OPAQUE = new Set(["$eval", "$djsEval", "$callFunction", "$callLocalFunction"])

/** @returns The calls that run, nested ones too. The ones in a `$c` don't. */
const running = (calls: ICall[]): ICall[] =>
    calls.flatMap((call) => (isComment(call) ? [] : [call, ...running(call.fields.flatMap((field) => field.calls))]))

/**
 * Skips code calling an `opaque` or `OPAQUE` function: it may read the variables without a `$get` in the text. Skips a `replacedVariable` too.
 * A custom function with its `code` counts as reading what `readsOf` gives.
 * @returns A finding per variable `$let` sets and nothing reads, at its first `$let`.
 */
function unusedVariables(calls: ICall[], readsOf: (fn: IFunctionInfo) => Set<string> | null): IFinding[] {
    const live = running(calls)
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

        // `null` is built in code, `HOLE` is a `${...}`: could be any name
        const name = call.fields[0]?.literal
        if (name == null || name.includes(HOLE)) {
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
                message: `Variable ${name} is set but never read${other ? ` (${other} is another one, names are case-sensitive)` : ""}`,
            }
        })
}

/** Functions that set a variable for `$get`. */
const SETS = new Set(["$let", "$letSum", "$letSub", "$letMulti", "$letDivide"])

/** ForgeScript functions that store a variable for `$env`. */
const ENV_SETTERS = new Set(
    (
        "$arrayAdvancedSort $arrayConcat $arrayCreate $arrayEvery $arrayFilter $arrayFind $arrayFindIndex $arrayFindLast " +
        "$arrayFindLastIndex $arrayForEach $arrayLoad $arrayMap $arrayReduce $arrayReverse $arrayShuffle $arraySlice " +
        "$arraySome $arraySort $arrayUnique $segmentTextSplit $textSplit $bufferAlloc $bufferAllocUnsafe $bufferResize " +
        "$transcript $httpRequest $jsonAssign $jsonLoad $awaitMessage $callLocalFunction $localFunction $loop $try " +
        "$wsOn $wsSend"
    ).split(" ")
)

/** Arguments of `ENV_SETTERS` that name the variable they store, by ForgeScript's argument names. Others, e.g. `name` or `values`, only read. */
const VARIABLE_ARG = /variable( name)?$|^var\d$|^params$/i

/** Functions that can set the caller's variables in code that isn't in the text. */
const SETS_UNSEEN = new Set(["$eval", "$djsEval"])

/**
 * Skips code calling an `opaque` or `SETS_UNSEEN` function, or a `replacedVariable`. A local function's code is in the text.
 * A custom function with its `code` doesn't count: it gets a copy of the variables.
 * @returns A finding per variable a `$get` reads and nothing sets, at its first `$get`.
 */
function undefinedVariables(calls: ICall[]): IFinding[] {
    const live = running(calls)
    const hides = (call: ICall) => (call.fn.opaque && call.fn.code === undefined) || SETS_UNSEEN.has(call.fn.name)
    if (live.some((call) => hides(call) || replacedVariable(call))) return []

    const set = new Set<string>()
    const got = new Map<string, IField>()

    for (const call of live) {
        const field = call.fields[0]
        const name = field?.literal
        if (call.fn.name === "$get") {
            if (name && !name.includes(HOLE) && !got.has(name)) got.set(name, field)
        } else if (SETS.has(call.fn.name)) {
            // could be any name
            if (name == null || name.includes(HOLE)) return []
            set.add(name)
        }
    }

    return [...got]
        .filter(([name]) => !set.has(name))
        .map(([name, field]) => {
            const env = live.find(
                (call) =>
                    own(call) &&
                    ENV_SETTERS.has(call.fn.name) &&
                    call.fields.some(
                        (field, i) => field.literal === name && VARIABLE_ARG.test(argAt(call.fn, i)?.name ?? "")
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

/**
 * @param inIfx Right in the first field of `$ifx`.
 * @param foreign Nested in a function of an extension, which may pair them itself.
 * @returns `$else` and `$elseIf` outside the first field of `$ifx`, the only place they pair with an `$if`.
 */
function misplacedElses(calls: ICall[], inIfx = false, foreign = false): IFinding[] {
    return calls.flatMap((call) => {
        const found = call.fields.flatMap((field, i) =>
            misplacedElses(field.calls, call.fn.name === "$ifx" && i === 0, foreign || !own(call))
        )
        const { name } = call.fn
        if (inIfx || foreign || !own(call) || (name !== "$else" && name !== "$elseIf")) return found

        const message =
            name === "$else"
                ? "$else outside $ifx always runs (use the third argument of $if, or $ifx[$if[...]$else[...]])"
                : "$elseIf outside $ifx runs on its own (use $ifx[$if[...]$elseIf[...]])"
        return [{ rule: Rule.misplacedElse, start: call.start, end: call.nameEnd, message }, ...found]
    })
}

/**
 * `$stop` ends the command. Spaces and `$c` comments after it don't count.
 * @param end Where the field or the code ends.
 * @returns The code after a `$stop` in the same field, or at the top level, at each one.
 */
function afterStop(code: string, calls: ICall[], end: number): IFinding[] {
    const found = calls.flatMap((call) => call.fields.flatMap((field) => afterStop(code, field.calls, field.end)))

    const stop = calls.findIndex((call) => own(call) && call.fn.name === "$stop")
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

/** Functions that end a `$break` or `$continue` in one argument, by its name. One in another argument goes up. */
const LOOPS = new Map([
    ["$loop", "code"],
    ["$while", "code"],
])

/** @returns Whether a ForgeScript version is `min` or newer. An unknown one counts as the newest. */
function since(version: string | undefined, min: string) {
    if (!version) return true

    const have = version.split(".").map((part) => parseInt(part) || 0)
    const want = min.split(".").map(Number)
    // "2.7" is "2.7.0"
    const at = want.findIndex((part, i) => (have[i] ?? 0) !== part)
    return at === -1 || (have[at] ?? 0) > want[at]
}

/** Functions that end a `$return` in one argument, by its name. A `$return` in another one goes up. `$loop` since ForgeScript 2.2.0. */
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

/**
 * Functions that end anything in one argument, by its name: `$try` runs its catch code, a local function returns it,
 * `$arrayAdvancedSort` reads only its value, an await filter takes anything but `$return` as false, the others drop it.
 * Anything in another argument goes up, the catch code's too.
 */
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
])

/**
 * Anything nested in a function of an extension is skipped: it may end them itself.
 * @param ends What the calls' place ends. A custom function's top level ends a `$return`.
 * @param version ForgeScript's, if known.
 * @param silent Whether the top-level call around them has `$#`. Since ForgeScript 2.0.0 it hides the error of anything in it.
 * @returns `$break`, `$continue` and `$return` that nothing ends. ForgeScript stops the command and sends an error, unless `$#` hides it.
 */
function misplacedStatements(
    calls: ICall[],
    ends: { loop: boolean; return: boolean },
    version: string | undefined,
    silent?: boolean
): IFinding[] {
    return calls.flatMap((call) => {
        const { name } = call.fn
        const known = own(call)
        // whether the table lists this function with the field's argument
        const listed = (table: Map<string, string>, i: number) =>
            table.has(name) && table.get(name) === argAt(call.fn, i)?.name
        const hidden = silent ?? call.silent
        const found = call.fields.flatMap((field, i) => {
            const all = !known || listed(ENDS_ALL, i)
            const inner = {
                loop: ends.loop || all || listed(LOOPS, i),
                return: ends.return || all || (listed(RETURNS, i) && (name !== "$loop" || since(version, "2.2.0"))),
            }
            return misplacedStatements(field.calls, inner, version, hidden)
        })
        if (!known) return found

        let stops = "here it stops the command with an error"
        if (hidden && !version) stops = "here it stops the command, ForgeScript before 2.0.0 also sends an error"
        else if (hidden && since(version, "2.0.0")) stops = "here it stops the command"
        let message = ""
        if ((name === "$break" || name === "$continue") && !ends.loop) {
            message = `${name} works only in $loop and $while (${stops})`
        } else if (name === "$return" && !ends.return) {
            const loop = since(version, "2.2.0") ? ", $loop" : ""
            message = `$return works only in custom functions, local functions, $function${loop} and callbacks, e.g. $arrayMap (${stops}, to end the command use $stop)`
        }

        return message
            ? [{ rule: Rule.misplacedStatement, start: call.start, end: call.nameEnd, message }, ...found]
            : found
    })
}

/** Functions that return their code's result as it is. ForgeScript applies `$!` and `$@[...]` only to their own output. */
const RAW_OUTPUT = new Set(["$if", "$elseIf", "$ifx", "$scope", "$switch"])

/** ForgeScript's condition operators. Others, e.g. `=` or `&&`, are text. */
const OPERATORS = new Set(["==", "!=", "<=", ">=", "<", ">"])

/** Operators that compare with `Number()`, which ignores spaces. */
const NUMERIC = new Set(["<=", ">=", "<", ">"])

/** A character of a condition. */
interface IPiece {
    char: string
    at: number
    /** Not escaped and not in a function: it can be an operator or a space `==` compares. */
    plain: boolean
    /** A whole function call. */
    call?: boolean
}

function piecesOf(code: string, field: IField): IPiece[] {
    const pieces: IPiece[] = []
    let next = 0

    for (let at = field.start; at < field.end;) {
        const call = field.calls[next]
        if (call?.start === at) {
            pieces.push({ char: "", at, plain: false, call: true })
            at = call.end
            next++
        } else if (code[at] === "\\") {
            pieces.push({ char: code[at + 1] ?? "", at, plain: false })
            at += 2
        } else pieces.push({ char: code[at], at: at++, plain: true })
    }

    return pieces
}

/** @returns The operator starting at a piece. See ForgeScript's `parseConditionField`. */
function operatorAt(pieces: IPiece[], i: number) {
    if (!pieces[i]?.plain) return ""
    const two = pieces[i + 1]?.plain ? pieces[i].char + pieces[i + 1].char : ""
    return OPERATORS.has(two) ? two : OPERATORS.has(pieces[i].char) ? pieces[i].char : ""
}

const isSpace = (piece: IPiece) => piece.plain && /\s/.test(piece.char)

/** @returns The space runs at both ends of a side of a condition. */
function edgeSpaces(side: IPiece[]): IPiece[][] {
    const first = side.findIndex((piece) => !isSpace(piece))
    if (first === -1) return side.length ? [side] : []

    let last = side.length - 1
    while (isSpace(side[last])) last--

    return [side.slice(0, first), side.slice(last + 1)].filter((run) => run.length)
}

/**
 * Only the first operator counts, `==` and `!=` compare the text as is, and without an operator a condition must be exactly `true` to pass.
 * @param required Whether the argument is required. Only then an empty condition is an `invalidCondition`.
 * @returns What's wrong with a condition: one `invalidCondition`, or else its `conditionSpaces`.
 */
function conditionProblems(code: string, field: IField, required: boolean): IFinding[] {
    // a `${...}` could hold an operator
    if (code.slice(field.start, field.end).includes(HOLE)) return []

    const pieces = piecesOf(code, field)
    const invalid = (start: number, end: number, message: string) => [
        { rule: Rule.invalidCondition, start, end, message },
    ]
    const plain = (piece: IPiece | undefined, char: string) => !!piece?.plain && piece.char === char
    const operatorIn = (side: IPiece[]) => side.some((_, i) => operatorAt(side, i))

    // `&&` on one side of the only operator is text, e.g. `$message==||spoiler||`
    const pair = pieces.findIndex(
        (piece, i) =>
            piece.plain &&
            "&|".includes(piece.char) &&
            plain(pieces[i + 1], piece.char) &&
            operatorIn(pieces.slice(0, i)) === operatorIn(pieces.slice(i + 2))
    )
    if (pair !== -1) {
        const written = pieces[pair].char.repeat(2)
        return invalid(
            pieces[pair].at,
            pieces[pair].at + 2,
            `${written} isn't an operator (to combine conditions, use ${written === "&&" ? "$and" : "$or"}[a==b;c==d])`
        )
    }

    const op = pieces.findIndex((_, i) => operatorAt(pieces, i))
    const text = operatorAt(pieces, op)
    const at = pieces[op]?.at ?? -1
    const lhs = op === -1 ? pieces : pieces.slice(0, op)
    const rhs = op === -1 ? [] : pieces.slice(op + text.length)

    if (op === -1) {
        const not = pieces.find((piece) => plain(piece, "!"))
        if (not) {
            return invalid(
                not.at,
                not.at + 1,
                "! doesn't negate, the condition is never true (write value!=true instead of !value)"
            )
        }

        const equals = pieces.find((piece) => plain(piece, "="))
        if (equals) return invalid(equals.at, equals.at + 1, "= isn't an operator (use ==)")

        const literal = field.literal?.trim()
        // false with or without spaces
        if (literal === "false") return []
        if (literal !== undefined && literal !== "true" && (literal || required)) {
            return invalid(
                field.start,
                field.end,
                `A condition without an operator must be exactly "true" to pass (got ${JSON.stringify(field.literal)})`
            )
        }
    } else {
        if ((text === "==" || text === "!=") && plain(rhs[0], "=")) {
            return invalid(at, at + 3, `${text}= isn't an operator (use ${text})`)
        }
        if ((text === "<" || text === ">") && plain(lhs.at(-1), "=")) {
            return invalid(at - 1, at + 1, `=${text} isn't an operator (use ${text}=)`)
        }
        if (text === "<" && plain(rhs[0], ">")) return invalid(at, at + 2, "<> isn't an operator (use !=)")

        // a later `<` or `>` is usually text, e.g. `<@id>` or `<:emoji:id>`
        const second = rhs.findIndex((_, i) => ["==", "!="].includes(operatorAt(rhs, i)))
        if (second !== -1) {
            const extra = operatorAt(rhs, second)
            return invalid(
                rhs[second].at,
                rhs[second].at + extra.length,
                `Only the first operator counts, this ${extra} is compared as text (to combine conditions, use $and[a==b;c==d])`
            )
        }

        if (NUMERIC.has(text)) {
            const sides: Array<[IPiece[], number, number]> = [
                [lhs, field.start, at],
                [rhs, at + text.length, field.end],
            ]
            for (const [side, start, end] of sides) {
                const value = side.map((piece) => piece.char).join("")
                if (side.length && !side.some((piece) => piece.call) && isNaN(Number(value))) {
                    return invalid(
                        start,
                        end,
                        `${text} compares numbers, and ${JSON.stringify(value)} isn't one (the condition is always false)`
                    )
                }
            }
            return []
        }
    }

    const message =
        op === -1
            ? 'A condition without an operator must be exactly "true" to pass (remove the spaces and line breaks around it)'
            : `${text} compares the text with the spaces and line breaks around it (remove them)`

    return (op === -1 ? [pieces] : [lhs, rhs]).flatMap(edgeSpaces).map((run) => ({
        rule: Rule.conditionSpaces,
        start: run[0].at,
        end: run[run.length - 1].at + 1,
        message,
    }))
}

function directivesIn(calls: ICall[], starts: number[]) {
    const directives: IDirective[] = []

    for (const call of calls) {
        if (!isComment(call) || call.fields.some((field) => field.literal === null)) continue

        const match = DIRECTIVE.exec(
            call.fields
                .map((field) => field.literal)
                .join(";")
                .trim()
        )
        if (!match) continue

        const rules = match[2]?.split(/[\s,;]+/).filter(Boolean)
        directives.push({
            kind: match[1] as IDirective["kind"],
            rules: rules?.length ? rules : null,
            at: call.end,
            line: locate(starts, call.end - 1).line,
        })
    }

    return directives
}

/** @param directives In code order. */
function silenced(rule: Rule, start: number, line: number, directives: IDirective[]) {
    let off = false

    for (const directive of directives) {
        if (directive.rules && !directive.rules.includes(rule)) continue

        if (directive.kind === "disable-next-line" && line === directive.line + 1) return true
        if (directive.kind === "disable-line" && line === directive.line) return true

        if (directive.at <= start) {
            if (directive.kind === "disable") off = true
            else if (directive.kind === "enable") off = false
        }
    }

    return off
}

/** Finds problems in ForgeScript code. */
export class Linter {
    /** What `readsOf` found for each custom function. */
    private readonly reads = new Map<IFunctionInfo, Set<string> | null>()
    /** How many times `readsOf` met a function it was already in. */
    private cuts = 0

    /**
     * @param events What a command's `type` can be. Without them, it isn't checked.
     * @param version ForgeScript's, e.g. `"2.1.0"`, for rules that depend on it. Without it, the newest behavior counts.
     * @throws On an unknown rule or setting.
     */
    public constructor(
        public readonly registry: FunctionRegistry,
        private readonly rules: RuleSettings = {},
        private readonly events?: ReadonlySet<string>,
        private readonly version?: string
    ) {
        validateRules(rules)
    }

    /**
     * @param events What the command's manager listens to. Defaults to the ones it got. None means unchecked.
     * @returns The problem with a command's `type`, without a position. `null` if it's an event or the rule is off.
     */
    public lintEvent(type: string, events = this.events): Pick<IProblem, "rule" | "severity" | "message"> | null {
        const severity = this.severityOf(Rule.unknownEvent)
        if (!severity || !events?.size || events.has(type)) return null

        const guess = closest(type, events)
        const hint = guess ? `did you mean ${guess}?` : "is the extension that adds it installed?"
        return {
            rule: Rule.unknownEvent,
            severity,
            message: `Unknown event with name ${type} (${hint})`,
        }
    }

    /**
     * @param commands Every `messageCreate` command, `command` included.
     * @returns The problem with a `messageCreate` command a message runs together with others, without a position. `null` if there's none or the rule is off.
     */
    public lintDuplicate(
        command: ICommandName,
        commands: readonly ICommandName[]
    ): Pick<IProblem, "rule" | "severity" | "message"> | null {
        const severity = this.severityOf(Rule.duplicateCommand)
        if (!severity) return null

        // a command that ignores case lowercases the word for itself, one that doesn't compares it as written
        const loose = (other: ICommandName) => other.caseInsensitive !== false && since(this.version, "2.7.0")
        const answers = (other: ICommandName, word: string) => {
            const lower = loose(command) || loose(other)
            return [other.name, ...other.aliases].some((theirs) =>
                lower ? theirs.toLowerCase() === word.toLowerCase() : theirs === word
            )
        }

        const own = [command.name, ...command.aliases]
        // `command` itself is in `commands` too
        const word = own.find((candidate) => commands.filter((other) => answers(other, candidate)).length > 1)
        if (!word) return null

        return {
            rule: Rule.duplicateCommand,
            severity,
            message: `Another messageCreate command answers to ${word} too (a message runs all of them)`,
        }
    }

    /**
     * @param seen Custom functions on the way here: a function calling itself adds nothing new.
     * @returns The caller's variables a custom function reads with `$get` and the like, the custom functions it calls included.
     * `null` if it can read any: a name built in code, `$eval`, or a function whose code ForgeLint can't see.
     */
    private readsOf(fn: IFunctionInfo, seen = new Set<IFunctionInfo>()): Set<string> | null {
        if (this.reads.has(fn)) return this.reads.get(fn)!
        if (seen.has(fn)) {
            this.cuts++
            return new Set()
        }
        const cuts = this.cuts
        seen.add(fn)

        let found: Set<string> | null = new Set()
        for (const call of running(Parser.parse(fn.code!, this.registry).calls)) {
            if (call.fn.code !== undefined) {
                const inner = this.readsOf(call.fn, seen)
                found = inner && new Set([...found, ...inner])
            } else if (call.fn.opaque || OPAQUE.has(call.fn.name) || replacedVariable(call)) found = null
            else if (READS.has(call.fn.name)) {
                const name = call.fields[0]?.literal
                found = name == null || name.includes(HOLE) ? null : found.add(name)
            }
            if (!found) break
        }

        seen.delete(fn)
        // in a cycle it misses what the cut part reads, unless the cycle started at it. The first call always gets it all
        if (!seen.size || this.cuts === cuts) this.reads.set(fn, found)
        return found
    }

    /**
     * @param escaped How an escaped `]` is written where the code lives. Defaults to `\]`.
     * @param custom Whether it's a custom function's code. It starts with the caller's variables, which `$get` may read.
     * @param parsed The code already parsed with these functions and `escaped`, to parse it once for the formatter too.
     * @param holes Where the text of each `${...}` is in the code, for code with them filled in. Defaults to each `HOLE`.
     * Problems touching one become one `interpolatedCode` warning there.
     * @returns The problems, in code order.
     */
    public lint(
        code: string,
        escaped?: string,
        custom = false,
        parsed: IParsed = Parser.parse(code, this.registry, escaped),
        holes = holesIn(code)
    ): IProblem[] {
        const { calls } = parsed
        // the registry may have changed since the last code
        this.reads.clear()
        // the formatter reads the parser's findings too
        const findings = [...parsed.findings]

        const all = flatten(calls)
        for (const call of all) findings.push(...this.check(code, call))
        findings.push(...misplacedElses(calls), ...afterStop(code, calls, code.length))
        findings.push(...misplacedStatements(calls, { loop: false, return: custom }, this.version))
        // a `${...}` may set or read any variable
        if (!code.includes(HOLE)) {
            findings.push(...unusedVariables(calls, (fn) => this.readsOf(fn)))
            if (!custom) findings.push(...undefinedVariables(calls))
        }

        const starts = lineStarts(code)
        const directives = directivesIn(all, starts)
        const comments = all.filter((call) => isComment(call) && call.open !== null)
        const problems: IProblem[] = []

        for (const { rule, message, start, end, fatal } of findings) {
            const severity = this.severityOf(rule)
            if (!severity) continue

            // `$c` never runs: in it only stuff that breaks compiling counts, or a `]` leaking text out
            const commented = comments.some((call) => start > call.open! && start < (call.close ?? call.end))
            if (commented && !fatal && rule !== Rule.unescapedBracket) continue

            const { line, column } = locate(starts, start)
            if (!silenced(rule, start, line, directives))
                problems.push({ rule, severity, message, start, end, line, column })
        }

        // what a `${...}` makes has no place in the file: one warning there instead
        const touches = (problem: IProblem, [start, end]: [number, number]) =>
            problem.start < end && problem.end >= start
        const touched = holes.filter((hole) => problems.some((problem) => touches(problem, hole)))
        const shown = problems.filter((problem) => !holes.some((hole) => touches(problem, hole)))
        const severity = this.severityOf(Rule.interpolatedCode)

        for (const [start, end] of touched) {
            const { line, column } = locate(starts, start)
            if (!severity || silenced(Rule.interpolatedCode, start, line, directives)) continue
            shown.push({
                rule: Rule.interpolatedCode,
                severity,
                message: "ForgeLint can't point at problems in code built with ${...}",
                start,
                end,
                line,
                column,
            })
        }

        return shown.sort((a, b) => a.start - b.start || a.end - b.end)
    }

    /** @returns `null` means off. */
    private severityOf(rule: Rule): Severity | null {
        const setting = this.rules[rule]
        if (setting === "off") return null
        return (setting as Severity | undefined) ?? DefaultSeverities[rule]
    }

    /** @returns What's wrong with a call, syntax aside. */
    private check(code: string, call: ICall): IFinding[] {
        const { fn, spelling } = call
        const found: IFinding[] = []

        const written = code.slice(call.nameStart, call.nameEnd)
        if (written !== spelling.slice(1)) {
            found.push({
                rule: Rule.functionCase,
                start: call.nameStart,
                end: call.nameEnd,
                message: `Write ${spelling}, not $${written}`,
            })
        }

        // `#` aside: it hides errors of any top-level function
        if (own(call) && RAW_OUTPUT.has(fn.name) && (call.negated || call.count)) {
            const modifiers = (call.negated ? "!" : "") + (call.count ?? "")
            found.push({
                rule: Rule.ignoredModifier,
                start: call.start,
                end: call.nameStart,
                message: `$${modifiers} does nothing on ${spelling} (it returns its code's output as it is)`,
            })
        } else if (call.negated && call.count) {
            // `$!` drops the output before `$@[...]` counts it
            const at = call.start + 2 + (call.silent ? 1 : 0)
            found.push({
                rule: Rule.ignoredModifier,
                start: at,
                end: at + call.count.length,
                message: `$${call.count} does nothing with $! ($! drops the output, there's nothing to count)`,
            })
        }

        if (fn.deprecated) {
            found.push({
                rule: Rule.deprecated,
                start: call.start,
                end: call.nameEnd,
                message: `Function ${spelling} is deprecated`,
            })
        }

        // unclosed: already reported, and its fields are a guess
        if (call.close === null || fn.loose) return found

        // forgescript reads conditions itself, unwrap or not
        call.fields.forEach((field, i) => {
            const arg = argAt(fn, i)
            if (arg?.condition) found.push(...conditionProblems(code, field, arg.required))
        })

        // a `${...}` could hold `;`s, making more arguments
        const holes = call.fields.some((field) => code.slice(field.start, field.end).includes(HOLE))
        const needed = minimumArgs(fn)
        if (call.fields.length < needed && !holes) {
            found.push({
                rule: Rule.tooFewArguments,
                start: call.start,
                end: call.end,
                message: `Function ${spelling} needs at least ${plural(needed, "argument")}, got ${call.fields.length} (usage: ${signature(fn, spelling)})`,
            })
        }

        // without unwrap, the function reads its fields itself
        if (!fn.unwrap) return found

        call.fields.forEach((field, i) => {
            const arg = argAt(fn, i)
            const why = arg && invalidLiteral(arg, field)
            if (why) {
                found.push({
                    rule: Rule.invalidArgument,
                    start: field.start,
                    end: field.end,
                    message: `Argument "${arg.name}" of ${spelling} ${why}`,
                })
            }
        })

        return found
    }
}
