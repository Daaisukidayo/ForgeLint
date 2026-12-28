"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_test_1 = require("node:test");
const __1 = require("..");
const harness_1 = require("./support/harness");
(0, node_test_1.describe)("Condition validation", () => {
    (0, node_test_1.it)("reports invalid expressions at the offending operator or value", () => {
        for (const [condition, at, message] of [
            ["1=1", "=", "= is not a valid condition operator (use ==)"],
            ["1==1&&2==2", "&&", "&& is not a valid condition operator (to combine conditions, use $and[a==b;c==d])"],
            ["a||b", "||", "|| is not a valid condition operator (to combine conditions, use $or[a==b;c==d])"],
            ["1===1", "===", "=== is not a valid condition operator (use ==)"],
            ["1=>0", "=>", "=> is not a valid condition operator (use >=)"],
            ["1<>2", "<>", "<> is not a valid condition operator (use !=)"],
            ["1==1==1", "==", "ForgeScript treats the second == as text (use $and[a==b;c==d] to combine conditions)"],
            ["!true", "!", "! cannot negate a condition (use value!=true to test for a value other than true)"],
            ["TRUE", "TRUE", 'A condition without an operator must be exactly "true" to pass (got "TRUE")'],
            ["abc>1", "abc", 'Operator > requires numbers (got "abc", so the condition is always false)'],
        ]) {
            const code = `$if[${condition};x]`;
            const [problem, ...rest] = (0, harness_1.lint)(code);
            strict_1.default.deepEqual(rest, [], code);
            strict_1.default.equal(problem.rule, __1.Rule.invalidCondition, code);
            strict_1.default.equal(problem.severity, __1.Severity.error);
            strict_1.default.equal(problem.message, message);
            strict_1.default.equal(code.slice(problem.start, problem.end), at, code);
        }
    });
    (0, node_test_1.it)("warns about each group of spaces that affects equality", () => {
        const code = "$if[\n  1 == 1;x]";
        const problems = (0, harness_1.lint)(code);
        strict_1.default.deepEqual(problems.map((problem) => [problem.rule, code.slice(problem.start, problem.end)]), [
            [__1.Rule.conditionSpaces, "\n  "],
            [__1.Rule.conditionSpaces, " "],
            [__1.Rule.conditionSpaces, " "],
        ]);
        strict_1.default.equal(problems[0].severity, __1.Severity.warning);
        strict_1.default.match((0, harness_1.lint)("$if[ true ;x]")[0].message, /must be exactly "true" to pass \(remove the spaces and line breaks around it\)$/);
    });
    (0, node_test_1.it)("accepts valid literals, escaped operators and numeric comparisons with spaces", () => {
        for (const code of [
            "$if[ 10 > 9 ;x]",
            "$if[a\\ ==\\ b;x]",
            "$if[a\\=\\=b==c;x]",
            "$let[a;1] $if[$get[a]==;x]",
            "$if[$and[1==1;2==2];x]",
            "$if[true;x] $if[false;x] $if[ false ;x]",
            // Operator-like text can appear on either side of the comparison
            "$if[$authorID==<@1>;x] $if[a!=<:emoji:1>;x]",
            "$if[a==||spoiler||;x] $if[||a||==b;x] $if[a==b&&c;x]",
        ]) {
            strict_1.default.deepEqual((0, harness_1.rulesIn)(code), [], code);
        }
    });
    (0, node_test_1.it)("skips a comparison interrupted by $return", () => {
        strict_1.default.deepEqual((0, harness_1.rulesIn)("$arraySome[a;e;\n  $return[true]\n]"), []);
        strict_1.default.deepEqual((0, harness_1.rulesIn)("$arraySome[a;e;\n  $if[$env[e]>1;$return[true];$return[false]]\n]"), []);
        // The return statement exits the array callback
        strict_1.default.deepEqual((0, harness_1.rulesIn)("$if[$arrayMap[a;x;$return[1]]&&b;yes]"), [__1.Rule.invalidCondition]);
        // A break statement can also interrupt evaluation
        strict_1.default.deepEqual((0, harness_1.rulesIn)("$loop[3;$if[ $break ;a]]"), []);
    });
    (0, node_test_1.it)("rejects empty conditions only for required arguments", () => {
        for (const condition of ["", "  "]) {
            const [problem] = (0, harness_1.lint)(`$onlyIf[${condition};no]`);
            strict_1.default.equal(problem.rule, __1.Rule.invalidCondition);
            strict_1.default.equal(problem.message, `A condition without an operator must be exactly "true" to pass (got ${JSON.stringify(condition)})`);
        }
        // The condition argument of $if is optional
        strict_1.default.deepEqual((0, harness_1.rulesIn)("$if[;x]"), []);
        strict_1.default.deepEqual((0, harness_1.rulesIn)("$if[  ;x]"), [__1.Rule.conditionSpaces]);
    });
    (0, node_test_1.it)("checks all condition arguments", () => {
        strict_1.default.deepEqual((0, harness_1.rulesIn)("$and[1==1;a=b] $onlyIf[1 == 1;no]"), [
            __1.Rule.invalidCondition,
            __1.Rule.conditionSpaces,
            __1.Rule.conditionSpaces,
        ]);
    });
});
//# sourceMappingURL=conditions.test.js.map