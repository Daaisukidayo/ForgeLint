"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_test_1 = require("node:test");
const __1 = require("..");
const harness_1 = require("./support/harness");
(0, node_test_1.describe)("Conditional branches", () => {
    (0, node_test_1.it)("rejects $else and $elseIf outside $ifx", () => {
        const [problem] = (0, harness_1.lint)("$if[false;a]$else[b]");
        strict_1.default.equal(problem.rule, __1.Rule.misplacedElse);
        strict_1.default.equal(problem.severity, __1.Severity.error);
        strict_1.default.equal(problem.message, "$else outside $ifx always runs (use the third argument of $if, or $ifx[$if[...]$else[...]])");
        strict_1.default.match((0, harness_1.lint)("$elseIf[true;c]")[0].message, /^\$elseIf outside \$ifx runs independently/);
    });
    (0, node_test_1.it)("requires branches in the first argument of $ifx", () => {
        strict_1.default.deepEqual((0, harness_1.rulesIn)("$ifx[$if[false;a]$elseIf[true;c]$else[b]]"), []);
        strict_1.default.deepEqual((0, harness_1.rulesIn)("$ifx[$if[false;$else[b]]]"), [__1.Rule.misplacedElse]);
    });
});
(0, node_test_1.describe)("Unreachable code", () => {
    (0, node_test_1.it)("reports the executable range after $stop", () => {
        const code = "$onlyIf[1==1;x]\n$stop\n$sendMessage[$channelID;hi] $c[why]\n";
        const [problem, ...rest] = (0, harness_1.lint)(code);
        strict_1.default.deepEqual(rest, []);
        strict_1.default.equal(problem.rule, __1.Rule.unreachableCode);
        strict_1.default.equal(problem.severity, __1.Severity.warning);
        strict_1.default.equal(problem.message, "Code after $stop never runs");
        strict_1.default.equal(code.slice(problem.start, problem.end), "$sendMessage[$channelID;hi]");
    });
    (0, node_test_1.it)("limits the warning to the current argument", () => {
        const code = "$if[1==1;no$stop more;yes]after";
        const [problem] = (0, harness_1.lint)(code);
        strict_1.default.equal(code.slice(problem.start, problem.end), "more");
    });
    (0, node_test_1.it)("ignores whitespace, comments and commented calls to $stop", () => {
        strict_1.default.deepEqual((0, harness_1.rulesIn)("$stop\n  $c[note]\n"), []);
        strict_1.default.deepEqual((0, harness_1.rulesIn)("$c[$stop more]"), []);
    });
});
(0, node_test_1.describe)("Control flow", () => {
    (0, node_test_1.it)("rejects statements outside their supported scopes", () => {
        const [problem] = (0, harness_1.lint)("Hi $break");
        strict_1.default.equal(problem.rule, __1.Rule.misplacedStatement);
        strict_1.default.equal(problem.severity, __1.Severity.error);
        strict_1.default.equal(problem.message, "$break is not allowed in outer scopes");
        strict_1.default.equal((0, harness_1.lint)("$continue")[0].message, "$continue is not allowed in outer scopes");
        strict_1.default.equal((0, harness_1.lint)("$return[x]")[0].message, "$return is not allowed in outer scopes");
    });
    (0, node_test_1.it)("allows $return only in the callback argument", () => {
        const misplaced = (code) => (0, harness_1.rulesIn)(code).filter((rule) => rule === __1.Rule.misplacedStatement).length;
        strict_1.default.equal(misplaced("$arrayLoad[a;,;1]$arrayMap[a;e;$return[x]]"), 0);
        strict_1.default.equal(misplaced("$arrayLoad[a;,;1]$arrayMap[$return[a];e;x]"), 1);
        strict_1.default.equal(misplaced("$awaitMessage[1;m;$return[true];10s]"), 0);
        // A rejected filter allows the command to continue
        strict_1.default.equal(misplaced("$awaitMessage[1;m;$break;10s]"), 0);
        strict_1.default.equal(misplaced("$awaitComponent[1;2;true;$return[x];10s]"), 1);
        // This callback uses a rest argument
        strict_1.default.equal(misplaced("$function[a;$return[x]]"), 0);
    });
    (0, node_test_1.it)("allows control flow in the $awaitModalSubmit filter", () => {
        // Supply the definition for versions before ForgeScript 2.9.0
        const functions = new __1.FunctionRegistry(harness_1.registry.functions);
        functions.add((0, __1.fromMetadata)({
            name: "$awaitModalSubmit",
            brackets: true,
            args: [
                { name: "custom ID", type: "String", required: true },
                { name: "success code", type: "String", required: true },
                { name: "time", type: "Time", required: true },
                { name: "filter", type: "String", condition: true },
            ],
        }, "ForgeScript"), true);
        const rules = (code) => new __1.Linter(functions).lint(code).map((problem) => problem.rule);
        strict_1.default.deepEqual(rules("$awaitModalSubmit[id;ok;1m;$return[true]]"), []);
        strict_1.default.deepEqual(rules("$awaitModalSubmit[id;ok;1m;$break]"), []);
        // The success code propagates its result
        strict_1.default.deepEqual(rules("$awaitModalSubmit[id;$return[x];1m]"), [__1.Rule.misplacedStatement]);
    });
    (0, node_test_1.it)("allows control flow in the $suppressErrors code", () => {
        // Supply the definition for versions before ForgeScript 2.9.0
        const functions = new __1.FunctionRegistry(harness_1.registry.functions);
        functions.add((0, __1.fromMetadata)({
            name: "$suppressErrors",
            aliases: ["$disableErrors"],
            brackets: false,
            args: [
                { name: "code", type: "String", required: true },
                { name: "variable", type: "String" },
            ],
        }, "ForgeScript"), true);
        const rules = (code) => new __1.Linter(functions).lint(code).map((problem) => problem.rule);
        strict_1.default.deepEqual(rules("$suppressErrors[$return[x]]"), []);
        strict_1.default.deepEqual(rules("$disableErrors[Oops $break]"), []);
        // The variable name propagates its result
        strict_1.default.deepEqual(rules("$suppressErrors[code;$return[x]]"), [__1.Rule.misplacedStatement]);
    });
    (0, node_test_1.it)("restricts loop control to executable arguments", () => {
        const misplaced = (code) => (0, harness_1.rulesIn)(code).filter((rule) => rule === __1.Rule.misplacedStatement).length;
        strict_1.default.equal(misplaced("$loop[2;$break;i]"), 0);
        strict_1.default.equal(misplaced("$loop[$break;x]"), 1);
        strict_1.default.equal(misplaced("$while[1==1;$continue]"), 0);
        strict_1.default.equal(misplaced("$while[$break;x]"), 1);
        strict_1.default.equal(misplaced("$try[$break;x]"), 0);
        // The catch block propagates its result
        strict_1.default.equal(misplaced("$try[x;$break]"), 1);
        strict_1.default.equal(misplaced("$async[$break $return[x]]"), 0);
        // These functions discard the result or consume only its value
        strict_1.default.equal(misplaced("$setTimeout[$break $return[x];1s]"), 0);
        strict_1.default.equal(misplaced("$arrayLoad[a;,;2,1]$arrayAdvancedSort[a;x;y;$return[1]]"), 0);
    });
    (0, node_test_1.it)("respects the installed ForgeScript version", () => {
        const messages = (code, version) => new __1.Linter(harness_1.registry, {}, undefined, version).lint(code).map((problem) => problem.message);
        strict_1.default.match(messages("$loop[2;$return[x]]", "2.1.0")[0], /^\$return is not allowed in outer scopes/);
        strict_1.default.deepEqual(messages("$loop[2;$return[x]]", "2.2.0"), []);
        strict_1.default.deepEqual(messages("$loop[2;$return[x]]", "10.0.0"), []);
    });
    (0, node_test_1.it)("recognizes the scopes handled by ForgeScript", () => {
        for (const code of ["$scope[$break]", "$arrayLoad[a;,;1]$arrayForEach[a;e;$continue]", "$function[$break]"]) {
            strict_1.default.deepEqual((0, harness_1.rulesIn)(code), [__1.Rule.misplacedStatement], code);
        }
        // Excess fields cannot handle control flow statements
        strict_1.default.ok((0, harness_1.rulesIn)("$let[a;b;$break]").includes(__1.Rule.misplacedStatement));
        for (const code of [
            "$loop[2;$if[1==1;$continue];i]",
            "$while[1==1;$scope[$break]]",
            "$arrayLoad[a;,;1]$arrayMap[a;e;$return[x]]",
            "$function[$return[x]]",
            "$try[$break;c] $async[$return[x]]",
            // Custom functions can handle these statements internally
            "$greet[$break]",
            "$c[$break]",
        ]) {
            strict_1.default.deepEqual((0, harness_1.rulesIn)(code), [], code);
        }
    });
    (0, node_test_1.it)("allows $return at the top level of a custom function", () => {
        const problems = new __1.Linter(harness_1.registry).lint("$return[x] $break", undefined, true);
        strict_1.default.deepEqual(problems.map((problem) => [problem.rule, problem.start]), [[__1.Rule.misplacedStatement, 11]]);
        // Objects without type or data can represent methods or custom functions
        for (const object of ["{ name: 'f', code: '$return[x]' }", "{ get: { params: ['a'], code: '$return[x]' } }"]) {
            const { problems } = (0, __1.checkScript)(`add(${object})`, new __1.Linter(harness_1.registry), new __1.Formatter(harness_1.registry));
            strict_1.default.deepEqual(problems, [], object);
        }
        const command = "add({ type: 'messageCreate', code: '$return[x]' })";
        strict_1.default.equal((0, __1.checkScript)(command, new __1.Linter(harness_1.registry), new __1.Formatter(harness_1.registry)).problems.length, 1);
    });
});
//# sourceMappingURL=statements.test.js.map