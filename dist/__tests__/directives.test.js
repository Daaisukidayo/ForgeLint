"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_test_1 = require("node:test");
const __1 = require("..");
const harness_1 = require("./support/harness");
(0, node_test_1.describe)("Lint directives", () => {
    (0, node_test_1.it)("ignores directives inside comments and escaped code, including event directives", () => {
        const linter = new __1.Linter(harness_1.registry, {}, new Set(["messageCreate"]));
        const rules = (code) => linter.lint(code).map((problem) => problem.rule);
        for (const fn of ["$c", "$escapeCode", "$esc"]) {
            const wrap = (kind) => `${fn}[$c[forgelint-${kind}]]`;
            strict_1.default.deepEqual(rules(wrap("disable") + "$fooBar"), [__1.Rule.unknownFunction]);
            strict_1.default.deepEqual(rules("$c[forgelint-disable]" + wrap("enable") + "$fooBar"), []);
            strict_1.default.deepEqual(rules("$fooBar " + wrap("disable-line")), [__1.Rule.unknownFunction]);
            strict_1.default.deepEqual(rules(wrap("disable-next-line") + "\n$fooBar"), [__1.Rule.unknownFunction]);
            strict_1.default.deepEqual(rules(`${fn}[$get[a;b]]`), [__1.Rule.tooManyArguments]);
            strict_1.default.equal(linter.lintEvent("typo", undefined, wrap("disable unknown-event"))?.rule, __1.Rule.unknownEvent);
        }
    });
    (0, node_test_1.it)("keeps directives in ordinary calls and extension overrides", () => {
        const disable = "$c[forgelint-disable unknown-function]";
        strict_1.default.deepEqual((0, harness_1.rulesIn)(`$if[false;${disable}]$fooBar`), []);
        const functions = new __1.FunctionRegistry(harness_1.registry.functions);
        functions.add({ ...harness_1.registry.get("$toUpperCase"), name: "$escapeCode", source: "forge.test" }, true);
        const linter = new __1.Linter(functions);
        strict_1.default.deepEqual(linter.lint(`$escapeCode[${disable}]$fooBar`), []);
        functions.add({ ...harness_1.registry.get("$c"), source: "forge.test" }, true);
        strict_1.default.equal(linter.lint(disable + "$fooBar")[0].rule, __1.Rule.unknownFunction);
    });
    (0, node_test_1.it)("disables selected rules or all rules on the next line", () => {
        const code = "$c[forgelint-disable-next-line unknown-function]\n$fooBar $get\n$bazQux";
        strict_1.default.deepEqual((0, harness_1.rulesIn)(code), [__1.Rule.missingBrackets, __1.Rule.unknownFunction]);
        strict_1.default.deepEqual((0, harness_1.rulesIn)("$c[forgelint-disable-next-line]\n$fooBar $get"), []);
    });
    (0, node_test_1.it)("disables a rule on the current line", () => {
        strict_1.default.equal((0, harness_1.lint)("$fooBar $c[forgelint-disable-line]\n$bazQux")[0].line, 2);
    });
    (0, node_test_1.it)("disables and restores rules across a range", () => {
        const problems = (0, harness_1.lint)("$c[forgelint-disable]$fooBar\n$bazQux$c[forgelint-enable] $quxFoo");
        strict_1.default.deepEqual(problems.map((problem) => problem.message.split(" (")[0]), ["Unknown function with name $quxFoo"]);
    });
    (0, node_test_1.it)("ignores a directive without a closing bracket", () => {
        for (const note of ["", " -- Later"]) {
            strict_1.default.deepEqual((0, harness_1.rulesIn)(`$pingms $c[forgelint-disable-line${note}`), [
                __1.Rule.gluedName,
                __1.Rule.unclosedBracket,
            ]);
        }
    });
    (0, node_test_1.it)("reports unknown directives and rule names", () => {
        const messages = (code) => (0, harness_1.lint)(code)
            .filter((problem) => problem.rule === __1.Rule.invalidDirective)
            .map((problem) => problem.message);
        strict_1.default.deepEqual(messages("$c[forgelint-disable-nextline]\n$fooBar"), [
            "Unknown directive with name forgelint-disable-nextline (did you mean forgelint-disable-next-line?)",
        ]);
        strict_1.default.deepEqual(messages("$c[forgelint-disable-next-line unknwon-function, glued-name]\n$fooBar"), [
            "Unknown rule with name unknwon-function (did you mean unknown-function?)",
        ]);
        strict_1.default.deepEqual(messages("$c[forgelint-off]"), [
            "Unknown directive with name forgelint-off (the directives are forgelint-disable, forgelint-enable, forgelint-disable-line, forgelint-disable-next-line)",
        ]);
        strict_1.default.deepEqual(messages("$c[forgelint-disable xyz] $c[just a comment] $c[forgelint-enable]"), [
            "Unknown rule with name xyz",
        ]);
        strict_1.default.deepEqual(messages("$c[forgelint disable-next-line] $c[forgelint_enable] $c[forgelint is great]"), [
            "Unknown directive with name forgelint disable-next-line (did you mean forgelint-disable-next-line?)",
            "Unknown directive with name forgelint_enable (did you mean forgelint-enable?)",
        ]);
    });
    (0, node_test_1.it)("allows a reason after --", () => {
        strict_1.default.deepEqual((0, harness_1.rulesIn)("$pingms $c[forgelint-disable-line glued-name -- on purpose]"), []);
        strict_1.default.deepEqual((0, harness_1.rulesIn)("$c[forgelint-disable -- legacy]\n$fooBar"), []);
        // A reason may contain function calls
        strict_1.default.deepEqual((0, harness_1.rulesIn)("$pingms $c[forgelint-disable-line glued-name -- $pingms is meant]"), []);
        strict_1.default.deepEqual((0, harness_1.rulesIn)("$break $c[forgelint-disable-line misplaced-statement -- $get[x] is set]"), []);
        // A function within the directive can change its meaning
        strict_1.default.deepEqual((0, harness_1.rulesIn)("$pingms $c[forgelint-disable-line $get[x] -- note]"), [__1.Rule.gluedName]);
    });
});
//# sourceMappingURL=directives.test.js.map