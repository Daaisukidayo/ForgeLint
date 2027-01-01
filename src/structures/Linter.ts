import { validateRules } from "../functions/validateRules"
import { getArg, invalidLiteral, minimumArgs } from "../rules/arguments"
import { RAW_OUTPUT, isInert, isBuiltIn } from "../rules/calls"
import { conditionProblems } from "../rules/conditions"
import { directivesIn, silenced } from "../rules/directives"
import { afterStop, misplacedElses, misplacedStatements } from "../rules/statements"
import { Values } from "../rules/values"
import { variableProblems } from "../rules/variables"
import { type IProblem, Rule, type RuleSettings, Severity } from "../types"
import { closest, lineStarts, locate, plural, signature } from "../utils/text"
import type { FunctionRegistry } from "./FunctionRegistry"
import { type ICall, type IFinding, type IParsed, Parser, flatten } from "./Parser"

export { validateRules }

/** The default severity for each linting rule. */
export const DefaultSeverities: Record<Rule, Severity> = {
    [Rule.unknownFunction]: Severity.error,
    [Rule.unknownEvent]: Severity.error,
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
    [Rule.textCondition]: Severity.warning,
    [Rule.conditionSpaces]: Severity.warning,
    [Rule.misplacedElse]: Severity.error,
    [Rule.unreachableCode]: Severity.warning,
    [Rule.misplacedStatement]: Severity.error,
    [Rule.ignoredModifier]: Severity.warning,
    [Rule.unusedVariable]: Severity.warning,
    [Rule.undefinedVariable]: Severity.warning,
    [Rule.deprecated]: Severity.warning,
    [Rule.invalidDirective]: Severity.warning,
    [Rule.functionCase]: Severity.info,
}

/** Checks ForgeScript code and command events against the configured rules. */
export class Linter {
    /**
     * Creates a linter for the supplied function registry.
     * @param events Valid command events. Omit this set to skip event validation.
     * @param version Installed ForgeScript version. Defaults to the latest supported behavior.
     * @throws If a rule name or severity is invalid.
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
     * Checks a command event against its manager's registered events.
     * @param code Command body containing any inline directives.
     * @returns An unpositioned problem or `null` when the event requires no diagnostic.
     */
    public lintEvent(
        type: string,
        events = this.events,
        code = ""
    ): Pick<IProblem, "rule" | "severity" | "message"> | null {
        const severity = this.severityOf(Rule.unknownEvent)
        if (!severity || !events?.size || events.has(type) || this.disables(code, Rule.unknownEvent)) return null

        const guess = closest(type, events)
        const hint = guess ? `did you mean ${guess}?` : "is the extension that adds it installed?"
        return {
            rule: Rule.unknownEvent,
            severity,
            message: `Unknown event with name ${type} (${hint})`,
        }
    }

    /**
     * Checks a ForgeScript code block.
     * @param escaped Escape sequence to suggest for literal closing brackets.
     * @param custom Whether the block is a custom function body.
     * @param parsed Optional parse result from the same registry.
     * @returns Problems in source order.
     */
    public lint(
        code: string,
        escaped?: string,
        custom = false,
        parsed: IParsed = Parser.parse(code, this.registry, escaped)
    ): IProblem[] {
        const { calls } = parsed
        const all = flatten(calls)
        const starts = lineStarts(code)
        const { directives, findings: invalid } = directivesIn(code, all, starts)
        const findings = [...parsed.findings, ...invalid]
        const values = new Values(code, calls, this.registry, custom, this.version)
        for (const call of all) findings.push(...this.check(code, call, values))
        findings.push(...misplacedElses(calls), ...afterStop(code, calls, code.length))
        findings.push(...misplacedStatements(calls, { loop: false, return: custom }, this.version))
        findings.push(...variableProblems(calls, this.registry, custom))

        const inert = all.filter((call) => isInert(call) && call.open !== null)
        const problems: IProblem[] = []

        for (const { rule, message, start, end, fatal } of findings) {
            const severity = this.severityOf(rule)
            if (!severity) continue

            // In inert code, retain compilation errors and brackets that prematurely end the enclosing call
            const skipped = inert.some((call) => start > call.open! && start < (call.close ?? call.end))
            if (skipped && !fatal && rule !== Rule.unescapedBracket) continue

            const { line, column } = locate(starts, start)
            if (!silenced(rule, start, line, directives))
                problems.push({ rule, severity, message, start, end, line, column })
        }

        return problems.sort((a, b) => a.start - b.start || a.end - b.end)
    }

    /** A directive active at the end of the block also applies to the command event. */
    private disables(code: string, rule: Rule) {
        const { calls } = Parser.parse(code, this.registry)
        // Line-specific directives apply only to the command body
        return silenced(rule, code.length, 0, directivesIn(code, flatten(calls), lineStarts(code)).directives)
    }

    /** Returns the configured or default severity, or `null` for disabled rules. */
    private severityOf(rule: Rule): Severity | null {
        const setting = this.rules[rule]
        if (setting === "off") return null
        return (setting as Severity | undefined) ?? DefaultSeverities[rule]
    }

    /** Applies the semantic checks for a single call. */
    private check(code: string, call: ICall, values: Values): IFinding[] {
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

        // These functions ignore $! and $@[...], but $# still suppresses their errors
        if (isBuiltIn(call) && RAW_OUTPUT.has(fn.name) && (call.negated || call.count)) {
            const modifiers = (call.negated ? "!" : "") + (call.count ?? "")
            found.push({
                rule: Rule.ignoredModifier,
                start: call.start,
                end: call.nameStart,
                message: `$${modifiers} has no effect on ${spelling} (the function returns the original output)`,
            })
        } else if (call.negated && call.count) {
            // Output suppression runs before the count modifier
            const at = call.start + 2 + (call.silent ? 1 : 0)
            found.push({
                rule: Rule.ignoredModifier,
                start: at,
                end: at + call.count.length,
                message: `$${call.count} has no effect because $! suppresses the output before counting`,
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

        // The parser already reported incomplete calls
        if (call.close === null || fn.loose) return found

        // ForgeScript evaluates conditions independently of argument unwrapping
        call.fields.forEach((field, i) => {
            const arg = getArg(fn, i)
            if (arg?.condition) found.push(...conditionProblems(code, field, arg.required, values, this.version))
        })

        const needed = minimumArgs(fn)
        if (call.fields.length < needed) {
            found.push({
                rule: Rule.tooFewArguments,
                start: call.start,
                end: call.end,
                message: `Function ${spelling} needs at least ${plural(needed, "argument")}, got ${call.fields.length} (usage: ${signature(fn, spelling)})`,
            })
        }

        // Functions without automatic unwrapping resolve their own arguments
        if (!fn.unwrap) return found

        call.fields.forEach((field, i) => {
            const arg = getArg(fn, i)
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
