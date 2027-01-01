import { ruleNameError } from "../functions/validateRules"
import type { ICall, IFinding } from "../structures/Parser"
import { Rule } from "../types"
import { closest, locate } from "../utils/text"
import { isComment, isInert } from "./calls"

const KINDS = ["disable", "enable", "disable-line", "disable-next-line"] as const
const DIRECTIVES = KINDS.map((kind) => `forgelint-${kind}`)
const DIRECTIVE = new RegExp(`^forgelint-(${KINDS.join("|")})(?:\\s+([\\s\\S]*))?$`)

/** A `$c[forgelint-...]` directive. */
interface IDirective {
    kind: (typeof KINDS)[number]
    /** An omitted rule list applies to every rule. */
    rules: string[] | null
    /** The offset after the closing bracket. */
    at: number
    /** The line containing the closing bracket. */
    line: number
}

/** Collects directives from calls flattened in source order and reports unrecognized names. */
export function directivesIn(code: string, calls: ICall[], starts: number[]) {
    const directives: IDirective[] = []
    const findings: IFinding[] = []
    const invalid = (call: ICall, message: string) =>
        findings.push({ rule: Rule.invalidDirective, start: call.start, end: call.end, message })

    let skipUntil = 0
    for (const call of calls) {
        // A comment can be a directive, but comments in its text or escaped code cannot
        if (call.start < skipUntil || !isInert(call)) continue
        skipUntil = call.end
        if (!isComment(call) || call.open === null || call.close === null) continue

        // A double hyphen introduces a reason for the directive
        const [written] = code.slice(call.open + 1, call.close).split(/\s--(?:\s|$)/)
        const noteAt = call.open + 1 + written.length
        if (call.fields.some((field) => field.calls.some((inner) => inner.start < noteAt))) continue

        const text = written.trim()
        const match = DIRECTIVE.exec(text)
        if (!match) {
            const word = /^forgelint[-_ ]\S*/i.exec(text)?.[0]
            const guess = word && closest(word, DIRECTIVES)
            // Distinguish a misspelled directive from an ordinary comment about ForgeLint
            if (word && (guess || /^forgelint-/i.test(word)))
                invalid(
                    call,
                    `Unknown directive with name ${word} (${guess ? `did you mean ${guess}?` : `the directives are ${DIRECTIVES.join(", ")}`})`
                )
            continue
        }

        const rules = match[2]?.split(/[\s,;]+/).filter(Boolean)
        for (const rule of rules ?? []) {
            const error = ruleNameError(rule)
            if (error) invalid(call, error)
        }
        directives.push({
            kind: match[1] as IDirective["kind"],
            rules: rules?.length ? rules : null,
            at: call.end,
            line: locate(starts, call.end - 1).line,
        })
    }

    return { directives, findings }
}

/** Evaluates matching directives in source order. */
export function silenced(rule: Rule, start: number, line: number, directives: IDirective[]) {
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
