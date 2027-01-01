import type { IField, IFinding } from "../structures/Parser"
import { Rule } from "../types"
import { misplacedStatements } from "./statements"
import { type Kind, type Segment, type Values, partsOf } from "./values"

/** Condition operators. Anything else, such as `=` or `&&`, is text. */
const OPERATORS = new Set(["==", "!=", "<=", ">=", "<", ">"])

/** Operators that compare with `Number()`, which ignores spaces. */
const NUMERIC = new Set(["<=", ">=", "<", ">"])

/** How messages describe the result of a call. */
const DESCRIPTIONS: Record<Kind, string> = {
    boolean: "true or false",
    number: "a number",
    word: "text",
    text: "text",
    empty: "nothing",
}

/** A literal character or nested call in a condition. */
interface IPiece {
    char: string
    at: number
    /** Only unescaped characters outside function calls can form operators. */
    plain: boolean
}

function piecesOf(code: string, field: IField): IPiece[] {
    const pieces: IPiece[] = []
    let next = 0

    for (let at = field.start; at < field.end;) {
        const call = field.calls[next]
        if (call?.start === at) {
            pieces.push({ char: "", at, plain: false })
            at = call.end
            next++
        } else if (code[at] === "\\") {
            pieces.push({ char: code[at + 1] ?? "", at, plain: false })
            at += 2
        } else pieces.push({ char: code[at], at: at++, plain: true })
    }

    return pieces
}

/** See ForgeScript's `parseConditionField`. */
function operatorAt(pieces: IPiece[], i: number) {
    if (!pieces[i]?.plain) return ""
    const two = pieces[i + 1]?.plain ? pieces[i].char + pieces[i + 1].char : ""
    return OPERATORS.has(two) ? two : OPERATORS.has(pieces[i].char) ? pieces[i].char : ""
}

const isSpace = (piece: IPiece) => piece.plain && /\s/.test(piece.char)

function edgeSpaces(side: IPiece[]): IPiece[][] {
    const first = side.findIndex((piece) => !isSpace(piece))
    if (first === -1) return side.length ? [side] : []

    let last = side.length - 1
    while (isSpace(side[last])) last--

    return [side.slice(0, first), side.slice(last + 1)].filter((run) => run.length)
}

const isPlain = (piece: IPiece | undefined, char: string) => !!piece?.plain && piece.char === char

const invalid = (start: number, end: number, message: string): IFinding => ({
    rule: Rule.invalidCondition,
    start,
    end,
    message,
})

const spaceProblems = (sides: IPiece[][], message: string): IFinding[] =>
    sides.flatMap(edgeSpaces).map((run) => ({
        rule: Rule.conditionSpaces,
        start: run[0].at,
        end: run[run.length - 1].at + 1,
        message,
    }))

/** Selects a part of the condition without the surrounding whitespace. */
function segmentOf(code: string, field: IField, start: number, end: number): Segment {
    while (start < end && /\s/.test(code[start])) start++
    while (end > start && /\s/.test(code[end - 1])) end--
    return { start, end, calls: field.calls.filter((call) => call.start >= start && call.end <= end) }
}

/** Quotes a value that contains text. Otherwise, describes the results of its calls. */
function describe(code: string, segment: Segment, kinds: Set<Kind>) {
    if (partsOf(code, segment).some(Boolean)) return JSON.stringify(code.slice(segment.start, segment.end))
    return [...new Set([...kinds].map((kind) => DESCRIPTIONS[kind]))].join(" or ")
}

/** Checks a condition without an operator. */
function valueProblems(code: string, pieces: IPiece[], field: IField, required: boolean, values: Values): IFinding[] {
    const not = pieces.find((piece) => isPlain(piece, "!"))
    if (not) {
        const message = "! cannot negate a condition (use value!=true to test for a value other than true)"
        return [invalid(not.at, not.at + 1, message)]
    }

    const equals = pieces.find((piece) => isPlain(piece, "="))
    if (equals) return [invalid(equals.at, equals.at + 1, "= is not a valid condition operator (use ==)")]

    const literal = field.literal?.trim()
    // Whitespace cannot change the result of a literal false condition
    if (literal === "false") return []
    if (literal !== undefined && literal !== "true" && (literal || required)) {
        const message = `A condition without an operator must be exactly "true" to pass (got ${JSON.stringify(field.literal)})`
        return [invalid(field.start, field.end, message)]
    }

    const segment = segmentOf(code, field, field.start, field.end)
    const kinds = field.calls.length ? values.kindsOf(segment) : null
    if (kinds?.has("text") && !kinds.has("boolean")) {
        const message =
            'A condition without an operator passes only if the text is exactly "true" (use == to compare the value)'
        return [{ rule: Rule.textCondition, start: field.start, end: field.end, message }]
    }
    if (kinds?.size && !kinds.has("boolean")) {
        const message = `A condition without an operator must be exactly "true" to pass (got ${describe(code, segment, kinds)})`
        return [invalid(field.start, field.end, message)]
    }

    return spaceProblems(
        [pieces],
        'A condition without an operator must be exactly "true" to pass (remove the spaces and line breaks around it)'
    )
}

/**
 * Checks whether two values always differ. Text may match anything.
 * @param literal Whether one of the values is literal text that is not empty.
 */
function neverEqual(a: Set<Kind>, b: Set<Kind>, literal: boolean) {
    // A function may print nothing instead of its declared output
    const same = (x: Kind, y: Kind) => x === y || y === "text" || (y === "empty" && !literal)
    return ![...a].some((x) => [...b].some((y) => same(x, y) || same(y, x)))
}

/** Checks whether a literal contains the text around the calls on the other side, in the same order. */
function containsParts(literal: string, parts: string[]) {
    let from = 0
    return parts.every((part) => {
        const at = literal.indexOf(part, from)
        from = at + part.length
        return at !== -1
    })
}

/**
 * Checks both sides of a comparison.
 * @param index The index of the piece where the operator starts.
 */
function comparisonProblems(code: string, pieces: IPiece[], field: IField, index: number, values: Values): IFinding[] {
    const op = operatorAt(pieces, index)
    const { at } = pieces[index]
    const lhs = pieces.slice(0, index)
    const rhs = pieces.slice(index + op.length)

    if ((op === "==" || op === "!=") && isPlain(rhs[0], "=")) {
        return [invalid(at, at + 3, `${op}= is not a valid condition operator (use ${op})`)]
    }
    if ((op === "<" || op === ">") && isPlain(lhs.at(-1), "=")) {
        return [invalid(at - 1, at + 1, `=${op} is not a valid condition operator (use ${op}=)`)]
    }
    if (op === "<" && isPlain(rhs[0], ">")) {
        return [invalid(at, at + 2, "<> is not a valid condition operator (use !=)")]
    }

    // `||` at the start of the value may open a spoiler
    const joint = rhs.findIndex(
        (piece, i) => piece.plain && "&|".includes(piece.char) && isPlain(rhs[i + 1], piece.char)
    )
    const hint = `(use ${rhs[joint]?.char === "|" ? "$or" : "$and"}[a==b;c==d] to combine conditions)`
    if (joint > 0 && !NUMERIC.has(op) && field.calls.some((call) => call.start > rhs[joint].at)) {
        const message = `ForgeScript treats ${rhs[joint].char.repeat(2)} as text ${hint}`
        return [invalid(rhs[joint].at, rhs[joint].at + 2, message)]
    }

    // Additional angle brackets may belong to a Discord mention or emoji
    const second = rhs.findIndex((_, i) => ["==", "!="].includes(operatorAt(rhs, i)))
    if (second !== -1) {
        const extra = operatorAt(rhs, second)
        const message = `ForgeScript treats the second ${extra} as text ${hint}`
        return [invalid(rhs[second].at, rhs[second].at + extra.length, message)]
    }

    const left = segmentOf(code, field, field.start, at)
    const right = segmentOf(code, field, at + op.length, field.end)
    const kinds = [left, right].map((side) => values.kindsOf(side))

    if (!NUMERIC.has(op)) {
        const spaces = spaceProblems(
            [lhs, rhs],
            `Operator ${op} includes surrounding whitespace in the comparison (remove extra spaces and line breaks)`
        )
        // The compared values may contain the same spaces
        if (spaces.length) return spaces

        // Authors compare two literals while testing their code
        if (kinds[0]?.size && kinds[1]?.size && field.calls.length) {
            const [a, b] = [left, right].map((side) => partsOf(code, side))
            const literal = [a, b].some((parts) => parts.length === 1 && parts[0] !== "")
            const differs = (a.length === 1 && !containsParts(a[0], b)) || (b.length === 1 && !containsParts(b[0], a))
            if (neverEqual(kinds[0], kinds[1], literal) || differs) {
                const message = `Operator ${op} compares ${describe(code, left, kinds[0])} with ${describe(code, right, kinds[1])} (the condition is always ${op === "!="})`
                return [invalid(left.start, right.end, message)]
            }
        }
        return []
    }

    for (const [i, side] of [left, right].entries()) {
        const each = kinds[i]
        if (!each?.size || ![...each].every((kind) => kind === "boolean" || kind === "word")) continue

        const message = `Operator ${op} requires numbers (got ${describe(code, side, each)}, so the condition is always false)`
        return [invalid(side.start, side.end, message)]
    }
    return []
}

/**
 * Reports the first invalid expression or any whitespace that affects comparison.
 * @param required Whether an empty condition is invalid.
 * @param values The possible values in the enclosing block.
 */
export function conditionProblems(
    code: string,
    field: IField,
    required: boolean,
    values: Values,
    version?: string
): IFinding[] {
    // Control flow may exit a condition before the comparison runs
    if (misplacedStatements(field.calls, { loop: false, return: false }, version).length) return []

    const pieces = piecesOf(code, field)
    const index = pieces.findIndex((_, i) => operatorAt(pieces, i))
    return index === -1
        ? valueProblems(code, pieces, field, required, values)
        : comparisonProblems(code, pieces, field, index, values)
}
