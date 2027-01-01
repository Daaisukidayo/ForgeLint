"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_test_1 = require("node:test");
const __1 = require("..");
const harness_1 = require("./support/harness");
(0, node_test_1.describe)("Variable analysis", () => {
    (0, node_test_1.it)("reports each unused variable once at its declaration", () => {
        const code = "$let[coins;1] $let[coins;2]";
        const [problem, ...rest] = (0, harness_1.lint)(code);
        strict_1.default.deepEqual(rest, []);
        strict_1.default.equal(problem.rule, __1.Rule.unusedVariable);
        strict_1.default.equal(problem.severity, __1.Severity.warning);
        strict_1.default.equal(problem.message, "Variable coins is declared but never used");
        strict_1.default.equal(code.slice(problem.start, problem.end), "coins");
    });
    (0, node_test_1.it)("matches variable reads by case across access and arithmetic functions", () => {
        strict_1.default.deepEqual((0, harness_1.rulesIn)("$let[a;1] $get[a] $let[b;1] $has[b] $let[c;1] $letSub[c;1]"), []);
        strict_1.default.match((0, harness_1.lint)("$let[coins;1] $get[Coins]")[0].message, / \(Coins is a different variable, names are case-sensitive\)$/);
    });
    (0, node_test_1.it)("skips unused variable checks for dynamic access", () => {
        // A dynamic variable name or external call may hide a read
        for (const code of [
            "$let[a;1] $let[b;a] $get[$get[b]]",
            "$let[a;1] $greet[x]",
            "$let[a;1] $eval[x]",
            "$let[$get[b];1]",
        ]) {
            strict_1.default.deepEqual((0, harness_1.rulesIn)(code), [], code);
        }
    });
    (0, node_test_1.it)("treats an object with spread properties as a potential command", () => {
        const text = "module.exports = { ...base, name: 'p', code: '$return[x]' }";
        strict_1.default.deepEqual((0, __1.checkScript)(text, new __1.Linter(harness_1.registry), new __1.Formatter(harness_1.registry)).problems.map((problem) => problem.rule), [__1.Rule.misplacedStatement]);
    });
    (0, node_test_1.it)("recognizes a command with a shorthand type property", () => {
        const text = "const type = 'messageCreate'\nmodule.exports = { name: 'p', type, code: '$return[x] $get[nope]' }";
        strict_1.default.deepEqual((0, __1.checkScript)(text, new __1.Linter(harness_1.registry), new __1.Formatter(harness_1.registry)).problems.map((problem) => problem.rule), [__1.Rule.misplacedStatement, __1.Rule.undefinedVariable]);
    });
    (0, node_test_1.it)("ignores variable references in comments", () => {
        strict_1.default.deepEqual((0, harness_1.rulesIn)("$let[a;1] $c[$get[a]]"), [__1.Rule.unusedVariable]);
        strict_1.default.deepEqual((0, harness_1.rulesIn)("$c[$let[a;1]]"), []);
    });
    (0, node_test_1.it)("reports each undefined variable once at its first reference", () => {
        const code = "Hi $get[name], $get[name]";
        const [problem, ...rest] = (0, harness_1.lint)(code);
        strict_1.default.deepEqual(rest, []);
        strict_1.default.equal(problem.rule, __1.Rule.undefinedVariable);
        strict_1.default.equal(problem.severity, __1.Severity.warning);
        strict_1.default.equal(problem.message, "Variable name is never set ($get returns nothing)");
        strict_1.default.equal(code.slice(problem.start, problem.end), "name");
    });
    (0, node_test_1.it)("suggests $env or a matching variable with different casing", () => {
        strict_1.default.equal((0, harness_1.lint)("$loop[3;$get[i];i]")[0].message, "Variable i is never set ($get returns nothing, $loop stores it for $env[i])");
        strict_1.default.match((0, harness_1.lint)("$let[Coins;1] $get[coins]")[1].message, /, Coins is set, names are case-sensitive\)$/);
    });
    (0, node_test_1.it)("recognizes the variable arguments of built-in $env setters", () => {
        for (const setter of [
            "$arrayLoad[items;,;a,b]",
            "$jsonLoad[items;{}]",
            "$loop[2;code;items]",
            "$try[code;catch;items]",
        ]) {
            const problem = (0, harness_1.lint)(setter + "$get[items]").find((item) => item.rule === __1.Rule.undefinedVariable);
            const fn = setter.slice(0, setter.indexOf("["));
            strict_1.default.equal(problem?.message, `Variable items is never set ($get returns nothing, ${fn} stores it for $env[items])`, setter);
        }
    });
    (0, node_test_1.it)("suggests $env for the $suppressErrors variable", () => {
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
        const [problem] = new __1.Linter(functions).lint("$suppressErrors[$get[error];error]");
        strict_1.default.equal(problem.message, "Variable error is never set ($get returns nothing, $suppressErrors stores it for $env[error])");
    });
    (0, node_test_1.it)("skips $env hints for extension overrides", () => {
        const functions = new __1.FunctionRegistry(harness_1.registry.functions);
        functions.add({ ...harness_1.registry.get("$arrayLoad"), source: "forge.test" }, true);
        const [problem] = new __1.Linter(functions).lint("$arrayLoad[items;,;a,b]$get[items]");
        strict_1.default.equal(problem.message, "Variable items is never set ($get returns nothing)");
    });
    (0, node_test_1.it)("suggests $env only for the argument that names the variable", () => {
        for (const code of ["$arrayLoad[items;,;coins]$get[coins]", "$textSplit[coins;,]$get[coins]"]) {
            strict_1.default.equal((0, harness_1.lint)(code)[0].message, "Variable coins is never set ($get returns nothing)", code);
        }
    });
    (0, node_test_1.it)("recognizes variable assignments and skips unresolved writes", () => {
        for (const code of [
            "$letSum[n;1] $get[n]",
            "$let[$get[b];1] $get[a]",
            "$get[a] $eval[x]",
            "$djsEval[x] $get[a]",
            "$has[a]",
        ]) {
            strict_1.default.ok(!(0, harness_1.rulesIn)(code).includes(__1.Rule.undefinedVariable), code);
        }
    });
    (0, node_test_1.it)("distinguishes local function variables from parameters in $env", () => {
        // Supply local function definitions for versions before ForgeScript 2.3.0
        const local = new __1.FunctionRegistry(harness_1.registry.functions);
        local.add((0, __1.fromMetadata)({
            name: "$localFunction",
            aliases: ["$fn"],
            brackets: true,
            args: [
                { name: "name", type: "String", required: true },
                { name: "code", type: "String", required: true },
                { name: "params", type: "String", rest: true },
            ],
        }, "ForgeScript"));
        local.add((0, __1.fromMetadata)({
            name: "$callLocalFunction",
            brackets: true,
            unwrap: true,
            args: [
                { name: "name", type: "String", required: true },
                { name: "args", type: "String", rest: true },
            ],
        }, "ForgeScript"));
        const messages = (code) => new __1.Linter(local).lint(code).map((problem) => problem.message);
        strict_1.default.deepEqual(messages("$fn[g;$let[x;1]]$callLocalFunction[g]$get[x]"), []);
        strict_1.default.deepEqual(messages("$fn[p;$get[who];who]$callLocalFunction[p;Bob]"), [
            "Variable who is never set ($get returns nothing, $fn stores it for $env[who])",
        ]);
    });
    (0, node_test_1.it)("allows custom functions to read inherited variables", () => {
        const text = "module.exports = [{ type: 'messageCreate', code: '$get[x]' }, { name: 'f', params: [], code: '$get[x]' }]";
        const { problems } = (0, __1.checkScript)(text, new __1.Linter(harness_1.registry), new __1.Formatter(harness_1.registry));
        strict_1.default.deepEqual(problems.map((problem) => [problem.rule, problem.start]), [[__1.Rule.undefinedVariable, text.indexOf("$get[x]") + 5]]);
        strict_1.default.deepEqual(new __1.Linter(harness_1.registry).lint("$get[x]", undefined, true), []);
    });
    (0, node_test_1.it)("tracks indirect reads through custom functions", () => {
        const custom = new __1.FunctionRegistry(harness_1.registry.functions);
        for (const [name, code] of [
            ["reader", "$get[coins]"],
            ["outer", "$reader $let[own;1]"],
            ["again", "$get[gems] $again"],
            ["anyName", "$get[$get[k]]"],
        ]) {
            custom.add((0, __1.fromCustom)({ name, code }, "test"));
        }
        const rules = (code) => new __1.Linter(custom).lint(code).map((problem) => [problem.rule, problem.message]);
        strict_1.default.deepEqual(rules("$let[coins;1] $let[other;1] $outer"), [
            [__1.Rule.unusedVariable, "Variable other is declared but never used"],
        ]);
        strict_1.default.deepEqual(rules("$let[gems;1] $again"), []);
        strict_1.default.deepEqual(rules("$let[coins;1] $anyName"), []);
        // Assignments affect only the copy inherited by the function
        strict_1.default.deepEqual(rules("$outer $get[own]"), [
            [__1.Rule.undefinedVariable, "Variable own is never set ($get returns nothing)"],
        ]);
        // An unavailable function body may access any variable
        strict_1.default.deepEqual(rules("$greet[x] $get[own]"), []);
    });
    (0, node_test_1.it)("handles recursive calls and repeated references", () => {
        const custom = new __1.FunctionRegistry(harness_1.registry.functions);
        custom.add((0, __1.fromCustom)({ name: "tick", code: "$get[x] $tock" }, "test"));
        custom.add((0, __1.fromCustom)({ name: "tock", code: "$get[y] $tick" }, "test"));
        // Each function calls the next two. Caching avoids exponential traversal
        for (let i = 0; i < 30; i++)
            custom.add((0, __1.fromCustom)({ name: `f${i}`, code: `$f${i + 1} $f${i + 2}` }, "test"));
        custom.add((0, __1.fromCustom)({ name: "f30", code: "$get[a]" }, "test"));
        custom.add((0, __1.fromCustom)({ name: "f31", code: "" }, "test"));
        const linter = new __1.Linter(custom);
        strict_1.default.deepEqual(linter.lint("$let[x;1] $let[y;1] $tick"), []);
        // A recursive visit must not cache incomplete results for $tock
        strict_1.default.deepEqual(linter.lint("$let[x;1] $let[y;1] $tock"), []);
        strict_1.default.deepEqual(linter.lint("$let[a;1] $f0"), []);
    });
    (0, node_test_1.it)("invalidates cached reads when a function is replaced", () => {
        const custom = new __1.FunctionRegistry(harness_1.registry.functions);
        custom.add((0, __1.fromCustom)({ name: "inner", code: "$get[x]" }, "test"));
        custom.add((0, __1.fromCustom)({ name: "outer", code: "$inner" }, "test"));
        const linter = new __1.Linter(custom);
        strict_1.default.deepEqual(linter.lint("$let[x;1] $outer"), []);
        custom.add((0, __1.fromCustom)({ name: "inner", code: "" }, "test"), true);
        strict_1.default.deepEqual(linter.lint("$let[x;1] $outer").map((problem) => problem.rule), [__1.Rule.unusedVariable]);
    });
});
//# sourceMappingURL=variables.test.js.map