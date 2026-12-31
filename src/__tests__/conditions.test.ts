import assert from "node:assert/strict"
import { describe, it } from "node:test"
import { FunctionRegistry, Linter, Rule, Severity, fromCustom } from ".."
import { lint, registry, rulesIn } from "./support/harness"

describe("Condition validation", () => {
    it("reports invalid expressions at the offending operator or value", () => {
        for (const [condition, at, message] of [
            ["1=1", "=", "= is not a valid condition operator (use ==)"],
            ["a||b", "a||b", 'A condition without an operator must be exactly "true" to pass (got "a||b")'],
            ["1===1", "===", "=== is not a valid condition operator (use ==)"],
            ["1=>0", "=>", "=> is not a valid condition operator (use >=)"],
            ["1<>2", "<>", "<> is not a valid condition operator (use !=)"],
            ["1==1==1", "==", "ForgeScript treats the second == as text (use $and[a==b;c==d] to combine conditions)"],
            ["1==2||2==2", "==", "ForgeScript treats the second == as text (use $or[a==b;c==d] to combine conditions)"],
            ["!true", "!", "! cannot negate a condition (use value!=true to test for a value other than true)"],
            ["TRUE", "TRUE", 'A condition without an operator must be exactly "true" to pass (got "TRUE")'],
            ["abc>1", "abc", 'Operator > requires numbers (got "abc", so the condition is always false)'],
            [
                "$message[0]==hello&&$message[1]>5",
                "&&",
                "ForgeScript treats && as text (use $and[a==b;c==d] to combine conditions)",
            ],
            [
                "$message != $username || $isBot",
                "||",
                "ForgeScript treats || as text (use $or[a==b;c==d] to combine conditions)",
            ],
            [
                "$isBot==true&&$isNumber[5]",
                "&&",
                "ForgeScript treats && as text (use $and[a==b;c==d] to combine conditions)",
            ],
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

    it("reports conditions without an operator that are never true", () => {
        for (const [code, got] of [
            ["$let[smt;hello]$if[$get[smt];x]", "text"],
            ["$let[smt;5]$if[$get[smt];x]", "a number"],
            ["$let[smt;]$if[$get[smt];x]", "nothing"],
            ["$let[a;$sum[1;2]]$let[b;$get[a]]$if[$get[b];x]", "a number"],
            ["$let[n;1]$letSum[n;1]$if[$get[n];x]", "a number"],
            ["$if[$sum[1;2];x]", "a number"],
            ["$if[$!isBot;x]", "nothing"],
            ["$if[$@[;]message;x]", "a number"],
            ["$if[$default[$sum[1;2];0];x]", "a number"],
            ["$if[$if[1==1;yes;5];x]", "text or a number"],
            ["$if[$isNumber[5]&&$isBot;x]", '"$isNumber[5]&&$isBot"'],
        ]) {
            const problems = lint(code, { "unused-variable": "off" })
            assert.deepEqual(
                problems.map(({ rule, message }) => [rule, message]),
                [
                    [
                        Rule.invalidCondition,
                        `A condition without an operator must be exactly "true" to pass (got ${got})`,
                    ],
                ],
                code
            )
        }
    })

    it("warns about text that passes only as true", () => {
        for (const code of [
            "$if[$message;x]",
            "$let[smt;$username]$if[$get[smt];x]",
            "$onlyIf[ $channelType ;x]",
            "$if[$mentioned[0];x]",
        ]) {
            const [problem, ...rest] = lint(code)
            assert.deepEqual(rest, [], code)
            assert.equal(problem.rule, Rule.textCondition, code)
            assert.equal(problem.severity, Severity.warning)
            assert.equal(
                problem.message,
                'A condition without an operator passes only if the text is exactly "true" (use == to compare the value)'
            )
        }
    })

    it("reports comparisons with values that never match", () => {
        for (const [condition, message] of [
            ["$isBot==yes", 'Operator == compares true or false with "yes" (the condition is always false)'],
            ["$isBot==True", 'Operator == compares true or false with "True" (the condition is always false)'],
            ["1!=$isBot", 'Operator != compares "1" with true or false (the condition is always true)'],
            ["$sum[1;2]==three", 'Operator == compares a number with "three" (the condition is always false)'],
            ["$isBot==$sum[1;2]", "Operator == compares true or false with a number (the condition is always false)"],
            ["$isBot&&$message==a", 'Operator == compares "$isBot&&$message" with "a" (the condition is always false)'],
        ]) {
            const code = `$if[${condition};x]`
            const [problem, ...rest] = lint(code)
            assert.deepEqual(rest, [], code)
            assert.deepEqual([problem.rule, problem.message], [Rule.invalidCondition, message])
            assert.equal(code.slice(problem.start, problem.end), condition)
        }
    })

    it("reports numeric operators with values that are never numbers", () => {
        for (const [code, at, got] of [
            ["$if[$isBot>0;x]", "$isBot", "true or false"],
            ["$let[n;abc]$if[5<=$get[n];x]", "$get[n]", "text"],
            ["$if[$message>0&&$message<5;x]", "0&&$message<5", '"0&&$message<5"'],
            [
                "$if[$isNumber[$message]&&$message>0;x]",
                "$isNumber[$message]&&$message",
                '"$isNumber[$message]&&$message"',
            ],
            ["$if[$sum[1;2]+1>2;x]", "$sum[1;2]+1", '"$sum[1;2]+1"'],
        ]) {
            const [problem, ...rest] = lint(code)
            assert.deepEqual(rest, [], code)
            assert.equal(problem.rule, Rule.invalidCondition, code)
            assert.match(problem.message, /^Operator \S+ requires numbers /)
            assert.ok(problem.message.endsWith(`(got ${got}, so the condition is always false)`), problem.message)
            assert.equal(code.slice(problem.start, problem.end), at)
        }
    })

    it("infers the results of custom functions", () => {
        const functions = new FunctionRegistry(registry.functions)
        const define = (name: string, code: string, params?: string[]) =>
            functions.add(fromCustom({ name, code, params }, "test"))
        define("isBig", "\n  $let[r;$isNumber[$env[x]]]\n  $return[$get[r]]\n", ["x"])
        define("isSmall", "$if[$env[x]>5;$return[false]]\n$return[true]", ["x"])
        define("answer", "$if[1==1;$return[yes];$return[no]]")
        define("total", "$let[r;$sum[1;2]]$return[$get[r]]")
        define("indirect", "$return[$total]")
        define("shown", "\n  $isNumber[5]\n")
        define("echo", "$return[$env[x]]", ["x"])
        define("callback", "$return[$arraySome[a;e;$return[yes]]]")
        define("loops", "$return[$loops]")
        define("inherited", "$return[$get[outer]]")

        const check = (code: string) => new Linter(functions).lint(code).map((problem) => problem.rule)
        for (const [code, rules] of [
            ["$if[$isBig[1];x]", []],
            ["$if[$isSmall[1];x]", []],
            ["$if[$isSmall[1]==yes;x]", [Rule.invalidCondition]],
            ["$if[$isSmall[1]>5;x]", [Rule.invalidCondition]],
            ["$if[$answer;x]", [Rule.invalidCondition]],
            ["$if[$answer==yes;x]", []],
            ["$if[$total;x]", [Rule.invalidCondition]],
            ["$if[$indirect;x]", [Rule.invalidCondition]],
            ["$if[$indirect>2;x]", []],
            // Line breaks around the value become part of the result
            ["$if[$shown;x]", [Rule.textCondition]],
            // The result depends on an argument, the caller or recursion
            ["$if[$echo[1];x]", []],
            ["$if[$loops;x]", []],
            ["$let[outer;1]$if[$inherited;x]", []],
            // $return inside a callback does not end the function
            ["$if[$callback;x]", []],
        ] as Array<[string, Rule[]]>)
            assert.deepEqual(check(code), rules, code)
    })

    it("applies modifiers to custom functions starting with ForgeScript 2.7.0", () => {
        const functions = new FunctionRegistry(registry.functions)
        functions.add(fromCustom({ name: "isReady", code: "$isNumber[5]" }, "test"))
        const check = (version: string) =>
            new Linter(functions, {}, undefined, version).lint("$if[$!isReady;x]").map((problem) => problem.rule)

        assert.deepEqual(check("2.6.0"), [])
        assert.deepEqual(check("2.7.0"), [Rule.invalidCondition])
    })

    it("considers variables that may have no value", () => {
        for (const [code, rules] of [
            // A missing value is 0 in a numeric comparison
            ["$if[1==1;$let[x;done]]$if[$get[x]<=0;a]", []],
            ["$if[1==1;$let[x;done];$if[$get[x]<=0;a]]", []],
            ["$let[x;done]$if[1==1;$!delete[x]]$if[$get[x]<=0;a]", []],
            // The assignment always runs first
            ["$let[x;done]$if[1==1;$if[$get[x]<=0;a]]", [Rule.invalidCondition]],
            // A missing value is never true or equal to a literal
            ["$if[1==1;$let[x;done]]$if[$get[x];a]", [Rule.invalidCondition]],
            ["$if[1==1;$let[x;done]]$if[$get[x]==true;a]", [Rule.invalidCondition]],
            ["$if[1==1;$let[x;done]]$if[$get[x]==;a]", []],
        ] as Array<[string, Rule[]]>)
            assert.deepEqual(rulesIn(code), rules, code)
    })

    it("accepts conditions with unknown or matching values", () => {
        for (const code of [
            "$if[$isBot;x] $if[$and[$isBot;$isNumber[5]];x] $if[$env[a];x]",
            "$let[a;true]$if[$get[a];x]",
            "$let[b;false]$if[1==1;$let[b;$isBot]]$if[$get[b];x]",
            "$let[c;no]$if[1==1;$let[c;$env[x]]]$if[$get[c];x]",
            "$let[d;$get[d]]$if[$get[d];x]",
            "$if[$if[1==1;true;false];x] $if[$default[$env[a];no];x] $if[$randomText[true;false];x]",
            // Functions without a declared output may return a value and ignore modifiers
            "$if[$!try[$sum[$message;1];true];x]",
            // Only text is counted
            "$if[$@[;]isNumber[$message];x]",
            // Some supported ForgeScript versions declare these outputs as numbers
            "$if[$isFile[a];x] $if[$base[$message;16]==ff;x]",
            "$if[$isBot==true;x] $if[$isBot!=;x] $if[$sum[1;2]==3;x] $if[$sum[1;2]==NaN;x]",
            "$if[$message>5;x] $if[-$message<0;x] $if[$authorID==1;x]",
            "$let[mode;easy]$if[$get[mode]==hard;x]",
            "$if[$username#$message==a#b;x]",
            "$if[1==2;x] $if[a==1;x]",
        ]) {
            assert.deepEqual(rulesIn(code, { "undefined-variable": "off" }), [], code)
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
        // The compared value may contain the same space
        for (const code of ["$let[x; true]$if[$get[x]== true;a]", "$if[$message[0] $message[1]==hello ;a]"])
            assert.deepEqual(rulesIn(code), [Rule.conditionSpaces], code)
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
            "$if[$message==||$username||;x] $if[||$username||==$message;x]",
            "$if[$message==a\\&&$username;x]",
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
