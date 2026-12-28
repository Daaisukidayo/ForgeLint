"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_test_1 = require("node:test");
const __1 = require("..");
const harness_1 = require("./support/harness");
(0, node_test_1.describe)("Function resolution", () => {
    (0, node_test_1.it)("suggests the closest name for an unknown function", () => {
        const [problem] = (0, harness_1.lint)("$sendMesage[$channelID;hi]");
        strict_1.default.equal(problem.rule, __1.Rule.unknownFunction);
        strict_1.default.equal(problem.severity, __1.Severity.error);
        strict_1.default.equal(problem.message, "Unknown function with name $sendMesage (did you mean $sendMessage?)");
        strict_1.default.deepEqual([problem.start, problem.end], [0, 11]);
    });
    (0, node_test_1.it)("explains partial matches and suggests checking installed extensions", () => {
        strict_1.default.deepEqual((0, harness_1.rulesIn)("$getUserVar[coins]"), [__1.Rule.unknownFunction]);
        strict_1.default.match((0, harness_1.lint)("$getUserVar[coins]")[0].message, /reads it as \$get followed by "UserVar", is the extension that adds it installed\?\)$/);
    });
    (0, node_test_1.it)("warns when literal text follows a recognized function name", () => {
        const [problem] = (0, harness_1.lint)("Took $pingms");
        strict_1.default.equal(problem.rule, __1.Rule.gluedName);
        strict_1.default.equal(problem.severity, __1.Severity.warning);
        strict_1.default.equal(problem.message.split(" (")[0], '$pingms reads as $ping followed by "ms"');
    });
    (0, node_test_1.it)("ignores escaped dollar signs and prices and skips suggestions for short names", () => {
        strict_1.default.deepEqual((0, harness_1.rulesIn)("Costs $5, \\$sendMesage stays text"), []);
        strict_1.default.equal((0, harness_1.lint)("$qz")[0].message, "Unknown function with name $qz (is the extension that adds it installed?)");
    });
    (0, node_test_1.it)("recognizes native functions, aliases and custom functions", () => {
        strict_1.default.deepEqual((0, harness_1.rulesIn)("$authorID $!#authorID $@[,]authorID $greet[you]"), []);
    });
});
(0, node_test_1.describe)("Function modifiers", () => {
    (0, node_test_1.it)("accepts square brackets in a count separator without treating them as syntax", () => {
        for (const separator of ["[", "]", "[]", "a[b", "a]b", "a][b", "a\\]b"]) {
            strict_1.default.deepEqual((0, harness_1.rulesIn)(`$#@[${separator}]toUpperCase[a,b]`), [], separator);
        }
    });
    (0, node_test_1.it)("preserves count boundaries and continues checking arguments and later calls", () => {
        strict_1.default.deepEqual((0, harness_1.rulesIn)("$@[]ping $@[,]ping $@[ | ]toUpperCase[hi]"), []);
        strict_1.default.deepEqual((0, harness_1.rulesIn)("$@[a]ping]"), [__1.Rule.strayBracket]);
        strict_1.default.deepEqual((0, harness_1.rulesIn)("$toUpperCase[$@[a]b]ping] $fooBar"), [__1.Rule.unknownFunction]);
        strict_1.default.deepEqual((0, harness_1.rulesIn)("$@[]]toUpperCase[x;$get]"), [__1.Rule.missingBrackets]);
        strict_1.default.deepEqual((0, harness_1.rulesIn)("$@[a]b]pnig"), [__1.Rule.unknownFunction]);
        strict_1.default.deepEqual((0, harness_1.rulesIn)("$toUpperCase[$@[,]pnig]text"), [__1.Rule.unknownFunction]);
    });
    (0, node_test_1.it)("warns when a function ignores output modifiers", () => {
        const [problem] = (0, harness_1.lint)("$!if[true;hi]");
        strict_1.default.equal(problem.rule, __1.Rule.ignoredModifier);
        strict_1.default.equal(problem.severity, __1.Severity.warning);
        strict_1.default.equal(problem.message, "$! has no effect on $if (the function returns the original output)");
        strict_1.default.equal("$!if[true;hi]".slice(problem.start, problem.end), "$!");
        strict_1.default.match((0, harness_1.lint)("$@[,]switch[a;$case[a;x]]")[0].message, /^\$@\[,\] has no effect on \$switch \(/);
        strict_1.default.deepEqual((0, harness_1.rulesIn)("$#if[true;x] $!toUpperCase[x] $ifx[$if[false;x]$!else[y]]"), []);
    });
    (0, node_test_1.it)("suggests the correct modifier order", () => {
        const [problem] = (0, harness_1.lint)("$#!toUpperCase[a]");
        strict_1.default.equal(problem.rule, __1.Rule.modifierOrder);
        strict_1.default.equal(problem.severity, __1.Severity.error);
        strict_1.default.equal(problem.message, "$#!toUpperCase is printed as text (for the correct modifier order, write $!#toUpperCase)");
        strict_1.default.match((0, harness_1.lint)("$@[,]!toUpperCase[a]")[0].message, /write \$!@\[,\]toUpperCase\)$/);
        strict_1.default.match((0, harness_1.lint)("$!!ping")[0].message, /write \$!ping\)$/);
    });
    (0, node_test_1.it)("reports both incorrect order and a partial name match", () => {
        const problems = (0, harness_1.lint)("$#!getUserVar[x] $#!pingms");
        strict_1.default.deepEqual(problems.map((problem) => problem.rule), [__1.Rule.modifierOrder, __1.Rule.unknownFunction, __1.Rule.modifierOrder, __1.Rule.gluedName]);
        // Test a partial match when the extension is missing
        strict_1.default.match(problems[0].message, /^\$#!get is printed as text \(.* write \$!#get\)$/);
        strict_1.default.match(problems[2].message, /write \$!#ping\)$/);
    });
    (0, node_test_1.it)("warns when output suppression leaves nothing to count", () => {
        for (const code of ["$!@[,]toUpperCase[a,b]", "$!#@[,]toUpperCase[a,b]"]) {
            const [problem, ...rest] = (0, harness_1.lint)(code);
            strict_1.default.deepEqual(rest, [], code);
            strict_1.default.equal(problem.rule, __1.Rule.ignoredModifier, code);
            strict_1.default.equal(problem.message, "$@[,] has no effect because $! suppresses the output before counting");
            strict_1.default.equal(code.slice(problem.start, problem.end), "@[,]", code);
        }
    });
    (0, node_test_1.it)("requires a closing bracket and a function name on the same line", () => {
        for (const code of ["$@[\n]toUpperCase[a]", "$@[,toUpperCase[a]"]) {
            strict_1.default.match((0, harness_1.lint)(code)[0].message, /^\$@\[\.\.\.\] is printed as text/, code);
        }
    });
    (0, node_test_1.it)("ignores dollar signs in literal text", () => {
        strict_1.default.deepEqual((0, harness_1.rulesIn)("Wow $! and $# $#@[,]toUpperCase[a]"), []);
    });
    (0, node_test_1.it)("reports unknown names after misplaced modifiers", () => {
        strict_1.default.deepEqual((0, harness_1.rulesIn)("$#!sendMesage[hi]"), [__1.Rule.unknownFunction]);
        // Function names must start with a letter
        const custom = new __1.FunctionRegistry(harness_1.registry.functions);
        custom.add((0, __1.fromCustom)({ name: "_x", code: "" }, "test"));
        strict_1.default.deepEqual(new __1.Linter(custom).lint("$#!_x").map((problem) => problem.rule), [__1.Rule.modifierOrder]);
    });
});
(0, node_test_1.describe)("Function style", () => {
    (0, node_test_1.it)("warns about deprecated functions", () => {
        // Provide a deprecated function for older ForgeScript versions
        const old = { ...__1.FunctionRegistry.loose("old", "test"), deprecated: true };
        strict_1.default.deepEqual(new __1.Linter(new __1.FunctionRegistry([old])).lint("$old").map((problem) => problem.rule), [__1.Rule.deprecated]);
    });
    (0, node_test_1.it)("reports incorrect casing and restores the declared name", () => {
        const [problem] = (0, harness_1.lint)("$AUTHORID");
        strict_1.default.equal(problem.rule, __1.Rule.functionCase);
        strict_1.default.equal(problem.severity, __1.Severity.info);
        strict_1.default.equal(problem.message, "Write $authorID, not $AUTHORID");
    });
});
(0, node_test_1.describe)("$escapeCode", () => {
    const rules = (code, from = harness_1.registry) => new __1.Linter(from).lint(code).map((problem) => problem.rule);
    (0, node_test_1.it)("preserves compilation errors inside escaped code", () => {
        for (const code of [
            "$break",
            "$else[a]",
            "$if[a=b;c]",
            "$round[abc]",
            "$fooBar",
            "$stop x",
            "$get[x] $let[y;1]",
            "$if[a==a;$break]",
        ]) {
            strict_1.default.deepEqual(rules(`$escapeCode[${code}]`), [], code);
            strict_1.default.deepEqual(rules(`$esc[${code}]`), [], code);
        }
        strict_1.default.deepEqual(rules("$escapeCode[$get]"), [__1.Rule.missingBrackets]);
        strict_1.default.deepEqual(rules("$escapeCode[$get[a;b]]"), [__1.Rule.tooManyArguments]);
        // Surrounding code still runs
        strict_1.default.deepEqual(rules("$escapeCode[$break] $break"), [__1.Rule.misplacedStatement]);
    });
    (0, node_test_1.it)("ignores variable access and control flow inside escaped code", () => {
        strict_1.default.deepEqual(rules("$escapeCode[$let[a;1]] $get[a]"), [__1.Rule.undefinedVariable]);
        strict_1.default.deepEqual(rules("$escapeCode[$get[a]] $get[a]"), [__1.Rule.undefinedVariable]);
        strict_1.default.deepEqual(rules("$escapeCode[$get[a]] $let[a;1]"), [__1.Rule.unusedVariable]);
        strict_1.default.deepEqual(rules("$loop[3;$if[$escapeCode[$break]a=b;x]]"), [__1.Rule.invalidCondition]);
        strict_1.default.deepEqual(rules("$loop[3;$if[ $escapeCode[$break];x]]"), [__1.Rule.conditionSpaces]);
    });
    (0, node_test_1.it)("checks code executed by an extension override", () => {
        const replaced = new __1.FunctionRegistry(harness_1.registry.functions);
        replaced.add({ ...harness_1.registry.get("$escapeCode"), source: "forge.fake" }, true);
        strict_1.default.deepEqual(rules("$escapeCode[$round[abc]]", replaced), [__1.Rule.invalidArgument]);
    });
});
(0, node_test_1.describe)("Extension overrides", () => {
    (0, node_test_1.it)("skips built-in behavior checks for overridden functions", () => {
        const lintWith = (replaced, code) => {
            const functions = new __1.FunctionRegistry(harness_1.registry.functions);
            functions.add({ ...harness_1.registry.get(replaced), source: "forge.fake" }, true);
            return new __1.Linter(functions).lint(code);
        };
        for (const [replaced, code] of [
            ["$stop", "$stop more"],
            ["$else", "$else[x]"],
            ["$ifx", "$ifx[$scope[$else[x]]]"],
            ["$let", "$let[a;1] $get[b]"],
            ["$get", "$let[a;1] $get[b]"],
            ["$break", "$break"],
            ["$if", "$!if[true;x]"],
        ]) {
            strict_1.default.notDeepEqual((0, harness_1.rulesIn)(code), [], code);
            strict_1.default.deepEqual(lintWith(replaced, code), [], replaced);
        }
        strict_1.default.equal(lintWith("$loop", "$loop[2;$get[i];i]")[0].message, "Variable i is never set ($get returns nothing)");
    });
});
(0, node_test_1.describe)("Rule configuration", () => {
    (0, node_test_1.it)("disables rules and overrides default severities", () => {
        strict_1.default.deepEqual((0, harness_1.rulesIn)("$fooBar", { "unknown-function": "off" }), []);
        strict_1.default.equal((0, harness_1.lint)("$fooBar", { "unknown-function": "warning" })[0].severity, __1.Severity.warning);
    });
    (0, node_test_1.it)("rejects unknown rule names and severities", () => {
        strict_1.default.throws(() => new __1.Linter(harness_1.registry, { nope: "off" }), /Unknown rule with name nope/);
        strict_1.default.throws(() => new __1.Linter(harness_1.registry, { "unknown-function": "warn" }), /must be one of .* \(got "warn"\)/);
    });
    (0, node_test_1.it)("reports one-based line and column numbers", () => {
        const [problem] = (0, harness_1.lint)("Hi\n  $fooBar");
        strict_1.default.deepEqual([problem.line, problem.column, problem.start], [2, 3, 5]);
    });
});
//# sourceMappingURL=linter.test.js.map