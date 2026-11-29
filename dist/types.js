"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.Rule = exports.Severity = void 0;
/** How bad a problem is. */
var Severity;
(function (Severity) {
    /** It won't compile, errors at runtime, or does something other than what is written. */
    Severity["error"] = "error";
    /** Probably a mistake. */
    Severity["warning"] = "warning";
    /** Style issues. `--fix` handles them. */
    Severity["info"] = "info";
})(Severity || (exports.Severity = Severity = {}));
/** Rule names, as configs and `$c[forgelint-disable ...]` use them. */
var Rule;
(function (Rule) {
    Rule["unknownFunction"] = "unknown-function";
    /** A command's `type` that is no event: the command never runs. */
    Rule["unknownEvent"] = "unknown-event";
    /** Two `messageCreate` commands with one name: a message runs both. */
    Rule["duplicateCommand"] = "duplicate-command";
    /** `$pingms` is `$ping` followed by `ms`. */
    Rule["gluedName"] = "glued-name";
    Rule["tooFewArguments"] = "too-few-arguments";
    Rule["tooManyArguments"] = "too-many-arguments";
    Rule["missingBrackets"] = "missing-brackets";
    /** `[...]` after a function that takes no arguments, which gets printed. */
    Rule["unexpectedBrackets"] = "unexpected-brackets";
    Rule["unclosedBracket"] = "unclosed-bracket";
    /** A `]` meant for a text `[` closes the function instead. */
    Rule["unescapedBracket"] = "unescaped-bracket";
    /** A top-level `]` that closes nothing. */
    Rule["strayBracket"] = "stray-bracket";
    /** `$#!fn` instead of `$!#fn`, or `$@[` without a `]` on its line: it gets printed. */
    Rule["modifierOrder"] = "modifier-order";
    /** A literal that can't be the argument's type, e.g. `$round[abc]`. */
    Rule["invalidArgument"] = "invalid-argument";
    /** `1=1`, `a==b&&c==d` and other conditions that are never true or never false. */
    Rule["invalidCondition"] = "invalid-condition";
    /** Spaces that `==` or `!=` compare too, e.g. in `$get[x] == 1`. */
    Rule["conditionSpaces"] = "condition-spaces";
    /** `$else` or `$elseIf` outside `$ifx`: it runs on its own. */
    Rule["misplacedElse"] = "misplaced-else";
    /** Code after `$stop` in the same argument, or at the top level. */
    Rule["unreachableCode"] = "unreachable-code";
    /** Problems around a `${...}`. They're hidden: ForgeLint can't point at them in its text. */
    Rule["interpolatedCode"] = "interpolated-code";
    /** `$break` outside `$loop` or `$while`, or `$return` outside a function or a callback: the command stops with an error. */
    Rule["misplacedStatement"] = "misplaced-statement";
    /** `$!if[...]`: `$!` and `$@[...]` do nothing on a function that returns its code's output as is. `$!@[,]fn`: `$!` drops what `$@[...]` would count. */
    Rule["ignoredModifier"] = "ignored-modifier";
    /** A `$let` that nothing reads. */
    Rule["unusedVariable"] = "unused-variable";
    /** A `$get` of a variable no `$let` sets. */
    Rule["undefinedVariable"] = "undefined-variable";
    Rule["deprecated"] = "deprecated";
    /** `$authorid` instead of `$authorID`. */
    Rule["functionCase"] = "function-case";
})(Rule || (exports.Rule = Rule = {}));
//# sourceMappingURL=types.js.map