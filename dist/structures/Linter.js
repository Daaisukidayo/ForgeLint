"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.Linter = exports.DefaultSeverities = exports.validateRules = void 0;
const validateRules_1 = require("../functions/validateRules");
Object.defineProperty(exports, "validateRules", { enumerable: true, get: function () { return validateRules_1.validateRules; } });
const arguments_1 = require("../rules/arguments");
const calls_1 = require("../rules/calls");
const conditions_1 = require("../rules/conditions");
const directives_1 = require("../rules/directives");
const statements_1 = require("../rules/statements");
const values_1 = require("../rules/values");
const variables_1 = require("../rules/variables");
const types_1 = require("../types");
const text_1 = require("../utils/text");
const Parser_1 = require("./Parser");
/** The default severity for each linting rule. */
exports.DefaultSeverities = {
    [types_1.Rule.unknownFunction]: types_1.Severity.error,
    [types_1.Rule.unknownEvent]: types_1.Severity.error,
    [types_1.Rule.gluedName]: types_1.Severity.warning,
    [types_1.Rule.tooFewArguments]: types_1.Severity.error,
    [types_1.Rule.tooManyArguments]: types_1.Severity.error,
    [types_1.Rule.missingBrackets]: types_1.Severity.error,
    [types_1.Rule.unexpectedBrackets]: types_1.Severity.warning,
    [types_1.Rule.unclosedBracket]: types_1.Severity.error,
    [types_1.Rule.unescapedBracket]: types_1.Severity.error,
    [types_1.Rule.strayBracket]: types_1.Severity.warning,
    [types_1.Rule.modifierOrder]: types_1.Severity.error,
    [types_1.Rule.invalidArgument]: types_1.Severity.error,
    [types_1.Rule.invalidCondition]: types_1.Severity.error,
    [types_1.Rule.textCondition]: types_1.Severity.warning,
    [types_1.Rule.conditionSpaces]: types_1.Severity.warning,
    [types_1.Rule.misplacedElse]: types_1.Severity.error,
    [types_1.Rule.unreachableCode]: types_1.Severity.warning,
    [types_1.Rule.misplacedStatement]: types_1.Severity.error,
    [types_1.Rule.ignoredModifier]: types_1.Severity.warning,
    [types_1.Rule.unusedVariable]: types_1.Severity.warning,
    [types_1.Rule.undefinedVariable]: types_1.Severity.warning,
    [types_1.Rule.deprecated]: types_1.Severity.warning,
    [types_1.Rule.invalidDirective]: types_1.Severity.warning,
    [types_1.Rule.functionCase]: types_1.Severity.info,
};
/** Checks ForgeScript code and command events against the configured rules. */
class Linter {
    registry;
    rules;
    events;
    version;
    /**
     * Creates a linter for the supplied function registry.
     * @param events Valid command events. Omit this set to skip event validation.
     * @param version Installed ForgeScript version. Defaults to the latest supported behavior.
     * @throws If a rule name or severity is invalid.
     */
    constructor(registry, rules = {}, events, version) {
        this.registry = registry;
        this.rules = rules;
        this.events = events;
        this.version = version;
        (0, validateRules_1.validateRules)(rules);
    }
    /**
     * Checks a command event against its manager's registered events.
     * @param code Command body containing any inline directives.
     * @returns An unpositioned problem or `null` when the event requires no diagnostic.
     */
    lintEvent(type, events = this.events, code = "") {
        const severity = this.severityOf(types_1.Rule.unknownEvent);
        if (!severity || !events?.size || events.has(type) || this.disables(code, types_1.Rule.unknownEvent))
            return null;
        const guess = (0, text_1.closest)(type, events);
        const hint = guess ? `did you mean ${guess}?` : "is the extension that adds it installed?";
        return {
            rule: types_1.Rule.unknownEvent,
            severity,
            message: `Unknown event with name ${type} (${hint})`,
        };
    }
    /**
     * Checks a ForgeScript code block.
     * @param escaped Escape sequence to suggest for literal closing brackets.
     * @param custom Whether the block is a custom function body.
     * @param parsed Optional parse result from the same registry.
     * @returns Problems in source order.
     */
    lint(code, escaped, custom = false, parsed = Parser_1.Parser.parse(code, this.registry, escaped)) {
        const { calls } = parsed;
        const all = (0, Parser_1.flatten)(calls);
        const starts = (0, text_1.lineStarts)(code);
        const { directives, findings: invalid } = (0, directives_1.directivesIn)(code, all, starts);
        const findings = [...parsed.findings, ...invalid];
        const values = new values_1.Values(code, calls, this.registry, custom, this.version);
        for (const call of all)
            findings.push(...this.check(code, call, values));
        findings.push(...(0, statements_1.misplacedElses)(calls), ...(0, statements_1.afterStop)(code, calls, code.length));
        findings.push(...(0, statements_1.misplacedStatements)(calls, { loop: false, return: custom }, this.version));
        findings.push(...(0, variables_1.variableProblems)(calls, this.registry, custom));
        const inert = all.filter((call) => (0, calls_1.isInert)(call) && call.open !== null);
        const problems = [];
        for (const { rule, message, start, end, fatal } of findings) {
            const severity = this.severityOf(rule);
            if (!severity)
                continue;
            // In inert code, retain compilation errors and brackets that prematurely end the enclosing call
            const skipped = inert.some((call) => start > call.open && start < (call.close ?? call.end));
            if (skipped && !fatal && rule !== types_1.Rule.unescapedBracket)
                continue;
            const { line, column } = (0, text_1.locate)(starts, start);
            if (!(0, directives_1.silenced)(rule, start, line, directives))
                problems.push({ rule, severity, message, start, end, line, column });
        }
        return problems.sort((a, b) => a.start - b.start || a.end - b.end);
    }
    /** A directive active at the end of the block also applies to the command event. */
    disables(code, rule) {
        const { calls } = Parser_1.Parser.parse(code, this.registry);
        // Line-specific directives apply only to the command body
        return (0, directives_1.silenced)(rule, code.length, 0, (0, directives_1.directivesIn)(code, (0, Parser_1.flatten)(calls), (0, text_1.lineStarts)(code)).directives);
    }
    /** Returns the configured or default severity, or `null` for disabled rules. */
    severityOf(rule) {
        const setting = this.rules[rule];
        if (setting === "off")
            return null;
        return setting ?? exports.DefaultSeverities[rule];
    }
    /** Applies the semantic checks for a single call. */
    check(code, call, values) {
        const { fn, spelling } = call;
        const found = [];
        const written = code.slice(call.nameStart, call.nameEnd);
        if (written !== spelling.slice(1)) {
            found.push({
                rule: types_1.Rule.functionCase,
                start: call.nameStart,
                end: call.nameEnd,
                message: `Write ${spelling}, not $${written}`,
            });
        }
        // These functions ignore $! and $@[...], but $# still suppresses their errors
        if ((0, calls_1.isBuiltIn)(call) && calls_1.RAW_OUTPUT.has(fn.name) && (call.negated || call.count)) {
            const modifiers = (call.negated ? "!" : "") + (call.count ?? "");
            found.push({
                rule: types_1.Rule.ignoredModifier,
                start: call.start,
                end: call.nameStart,
                message: `$${modifiers} has no effect on ${spelling} (the function returns the original output)`,
            });
        }
        else if (call.negated && call.count) {
            // Output suppression runs before the count modifier
            const at = call.start + 2 + (call.silent ? 1 : 0);
            found.push({
                rule: types_1.Rule.ignoredModifier,
                start: at,
                end: at + call.count.length,
                message: `$${call.count} has no effect because $! suppresses the output before counting`,
            });
        }
        if (fn.deprecated) {
            found.push({
                rule: types_1.Rule.deprecated,
                start: call.start,
                end: call.nameEnd,
                message: `Function ${spelling} is deprecated`,
            });
        }
        // The parser already reported incomplete calls
        if (call.close === null || fn.loose)
            return found;
        // ForgeScript evaluates conditions independently of argument unwrapping
        call.fields.forEach((field, i) => {
            const arg = (0, arguments_1.getArg)(fn, i);
            if (arg?.condition)
                found.push(...(0, conditions_1.conditionProblems)(code, field, arg.required, values, this.version));
        });
        const needed = (0, arguments_1.minimumArgs)(fn);
        if (call.fields.length < needed) {
            found.push({
                rule: types_1.Rule.tooFewArguments,
                start: call.start,
                end: call.end,
                message: `Function ${spelling} needs at least ${(0, text_1.plural)(needed, "argument")}, got ${call.fields.length} (usage: ${(0, text_1.signature)(fn, spelling)})`,
            });
        }
        // Functions without automatic unwrapping resolve their own arguments
        if (!fn.unwrap)
            return found;
        call.fields.forEach((field, i) => {
            const arg = (0, arguments_1.getArg)(fn, i);
            const why = arg && (0, arguments_1.invalidLiteral)(arg, field);
            if (why) {
                found.push({
                    rule: types_1.Rule.invalidArgument,
                    start: field.start,
                    end: field.end,
                    message: `Argument "${arg.name}" of ${spelling} ${why}`,
                });
            }
        });
        return found;
    }
}
exports.Linter = Linter;
//# sourceMappingURL=Linter.js.map