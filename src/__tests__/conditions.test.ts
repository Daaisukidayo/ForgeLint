import assert from "node:assert/strict"
import { describe, it } from "node:test"
import { Rule, Severity } from ".."
import { lint, rulesIn } from "./support/harness"

describe("Condition validation", () => {
    it("reports invalid expressions at the offending operator or value", () => {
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
            const code = `$if[${condition};x]`
            const [problem, ...rest] = lint(code)

            assert.deepEqual(rest, [], code)
            assert.equal(problem.rule, Rule.invalidCondition, code)
            assert.equal(problem.severity, Severity.error)
            assert.equal(problem.message, message)
            assert.equal(code.slice(problem.start, problem.end), at, code)
        }
    })

    it("warns about each group of spaces that affects equality", () => {
        const code = "$if[\n  1 == 1;x]"
        const problems = lint(code)

        assert.deepEqual(
            problems.map((problem) => [problem.rule, code.slice(problem.start, problem.end)]),
            [
                [Rule.conditionSpaces, "\n  "],
                [Rule.conditionSpaces, " "],
                [Rule.conditionSpaces, " "],
            ]
        )
        assert.equal(problems[0].severity, Severity.warning)
        assert.match(
            lint("$if[ true ;x]")[0].message,
            /must be exactly "true" to pass \(remove the spaces and line breaks around it\)$/
        )
    })

    it("accepts valid literals, escaped operators and numeric comparisons with spaces", () => {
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
            assert.deepEqual(rulesIn(code), [], code)
        }
    })

    it("skips a comparison interrupted by $return", () => {
        assert.deepEqual(rulesIn("$arraySome[a;e;\n  $return[true]\n]"), [])
        assert.deepEqual(rulesIn("$arraySome[a;e;\n  $if[$env[e]>1;$return[true];$return[false]]\n]"), [])
        // The return statement exits the array callback
        assert.deepEqual(rulesIn("$if[$arrayMap[a;x;$return[1]]&&b;yes]"), [Rule.invalidCondition])
        // A break statement can also interrupt evaluation
        assert.deepEqual(rulesIn("$loop[3;$if[ $break ;a]]"), [])
    })

    it("rejects empty conditions only for required arguments", () => {
        for (const condition of ["", "  "]) {
            const [problem] = lint(`$onlyIf[${condition};no]`)
            assert.equal(problem.rule, Rule.invalidCondition)
            assert.equal(
                problem.message,
                `A condition without an operator must be exactly "true" to pass (got ${JSON.stringify(condition)})`
            )
        }
        // The condition argument of $if is optional
        assert.deepEqual(rulesIn("$if[;x]"), [])
        assert.deepEqual(rulesIn("$if[  ;x]"), [Rule.conditionSpaces])
    })

    it("checks all condition arguments", () => {
        assert.deepEqual(rulesIn("$and[1==1;a=b] $onlyIf[1 == 1;no]"), [
            Rule.invalidCondition,
            Rule.conditionSpaces,
            Rule.conditionSpaces,
        ])
    })
})
