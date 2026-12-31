"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.Rule = exports.Severity = void 0;
/** The severity of a linting problem. */
var Severity;
(function (Severity) {
    /** Causes the CLI to exit with status 1. */
    Severity["error"] = "error";
    /** Highlights a likely mistake without failing the check. */
    Severity["warning"] = "warning";
    /** Provides a style suggestion. */
    Severity["info"] = "info";
})(Severity || (exports.Severity = Severity = {}));
/** Rule identifiers used in configuration files and inline directives. */
var Rule;
(function (Rule) {
    /** The function name does not match a registered function or alias. */
    Rule["unknownFunction"] = "unknown-function";
    /** The command type does not match an available event. */
    Rule["unknownEvent"] = "unknown-event";
    /** ForgeScript reads a function name followed by literal text, as in `$pingms`. */
    Rule["gluedName"] = "glued-name";
    /** The call omits a required argument. */
    Rule["tooFewArguments"] = "too-few-arguments";
    /** The call supplies more arguments than the function accepts. */
    Rule["tooManyArguments"] = "too-many-arguments";
    /** The function requires square brackets. */
    Rule["missingBrackets"] = "missing-brackets";
    /** Brackets following a function without arguments become literal text. */
    Rule["unexpectedBrackets"] = "unexpected-brackets";
    /** A function call is missing its closing bracket. */
    Rule["unclosedBracket"] = "unclosed-bracket";
    /** A literal closing bracket ends a function call prematurely. */
    Rule["unescapedBracket"] = "unescaped-bracket";
    /** A closing bracket has no matching opening bracket. */
    Rule["strayBracket"] = "stray-bracket";
    /** A modifier is incomplete or appears in the wrong order. */
    Rule["modifierOrder"] = "modifier-order";
    /** A literal value does not match the argument type. */
    Rule["invalidArgument"] = "invalid-argument";
    /** A condition contains an invalid operator or operand, or its result never changes. */
    Rule["invalidCondition"] = "invalid-condition";
    /** A condition without an operator depends on text that may not be `true`. */
    Rule["textCondition"] = "text-condition";
    /** Whitespace affects the result of a comparison. */
    Rule["conditionSpaces"] = "condition-spaces";
    /** An `$else` or `$elseIf` branch appears outside the first argument of `$ifx`. */
    Rule["misplacedElse"] = "misplaced-else";
    /** Code follows `$stop` in the same scope. */
    Rule["unreachableCode"] = "unreachable-code";
    /** A control flow statement appears outside a supported scope. */
    Rule["misplacedStatement"] = "misplaced-statement";
    /** An output modifier has no effect on the call. */
    Rule["ignoredModifier"] = "ignored-modifier";
    /** A variable declared with `$let` is never read. */
    Rule["unusedVariable"] = "unused-variable";
    /** A variable referenced by `$get` has no known assignment. */
    Rule["undefinedVariable"] = "undefined-variable";
    /** The function provider marks the function as deprecated. */
    Rule["deprecated"] = "deprecated";
    /** An inline directive contains an unknown directive or rule name. */
    Rule["invalidDirective"] = "invalid-directive";
    /** The function name or alias differs from its declared casing. */
    Rule["functionCase"] = "function-case";
})(Rule || (exports.Rule = Rule = {}));
//# sourceMappingURL=types.js.map