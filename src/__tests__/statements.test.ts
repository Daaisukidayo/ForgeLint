import assert from "node:assert/strict"
import { describe, it } from "node:test"
import { Formatter, FunctionRegistry, Linter, Rule, Severity, checkScript, fromMetadata } from ".."
import { lint, registry, rulesIn } from "./support/harness"

describe("Conditional branches", () => {
    it("rejects $else and $elseIf outside $ifx", () => {
        const [problem] = lint("$if[false;a]$else[b]")

        assert.equal(problem.rule, Rule.misplacedElse)
        assert.equal(problem.severity, Severity.error)
        assert.equal(
            problem.message,
            "$else outside $ifx always runs (use the third argument of $if, or $ifx[$if[...]$else[...]])"
        )
        assert.match(lint("$elseIf[true;c]")[0].message, /^\$elseIf outside \$ifx runs independently/)
    })

    it("requires branches in the first argument of $ifx", () => {
        assert.deepEqual(rulesIn("$ifx[$if[false;a]$elseIf[true;c]$else[b]]"), [])
        assert.deepEqual(rulesIn("$ifx[$if[false;$else[b]]]"), [Rule.misplacedElse])
    })
})

describe("Unreachable code", () => {
    it("reports the executable range after $stop", () => {
        const code = "$onlyIf[1==1;x]\n$stop\n$sendMessage[$channelID;hi] $c[why]\n"
        const [problem, ...rest] = lint(code)

        assert.deepEqual(rest, [])
        assert.equal(problem.rule, Rule.unreachableCode)
        assert.equal(problem.severity, Severity.warning)
        assert.equal(problem.message, "Code after $stop never runs")
        assert.equal(code.slice(problem.start, problem.end), "$sendMessage[$channelID;hi]")
    })

    it("limits the warning to the current argument", () => {
        const code = "$if[1==1;no$stop more;yes]after"
        const [problem] = lint(code)
        assert.equal(code.slice(problem.start, problem.end), "more")
    })

    it("ignores whitespace, comments and commented calls to $stop", () => {
        assert.deepEqual(rulesIn("$stop\n  $c[note]\n"), [])
        assert.deepEqual(rulesIn("$c[$stop more]"), [])
    })
})

describe("Control flow", () => {
    it("rejects statements outside their supported scopes", () => {
        const [problem] = lint("Hi $break")

        assert.equal(problem.rule, Rule.misplacedStatement)
        assert.equal(problem.severity, Severity.error)
        assert.equal(problem.message, "$break is not allowed in outer scopes")
        assert.equal(lint("$continue")[0].message, "$continue is not allowed in outer scopes")
        assert.equal(lint("$return[x]")[0].message, "$return is not allowed in outer scopes")
    })

    it("allows $return only in the callback argument", () => {
        const misplaced = (code: string) => rulesIn(code).filter((rule) => rule === Rule.misplacedStatement).length

        assert.equal(misplaced("$arrayLoad[a;,;1]$arrayMap[a;e;$return[x]]"), 0)
        assert.equal(misplaced("$arrayLoad[a;,;1]$arrayMap[$return[a];e;x]"), 1)
        assert.equal(misplaced("$awaitMessage[1;m;$return[true];10s]"), 0)
        // A rejected filter allows the command to continue
        assert.equal(misplaced("$awaitMessage[1;m;$break;10s]"), 0)
        assert.equal(misplaced("$awaitComponent[1;2;true;$return[x];10s]"), 1)
        // This callback uses a rest argument
        assert.equal(misplaced("$function[a;$return[x]]"), 0)
    })

    it("allows control flow in the $awaitModalSubmit filter", () => {
        // Supply the definition for versions before ForgeScript 2.9.0
        const functions = new FunctionRegistry(registry.functions)
        functions.add(
            fromMetadata(
                {
                    name: "$awaitModalSubmit",
                    brackets: true,
                    args: [
                        { name: "custom ID", type: "String", required: true },
                        { name: "success code", type: "String", required: true },
                        { name: "time", type: "Time", required: true },
                        { name: "filter", type: "String", condition: true },
                    ],
                },
                "ForgeScript"
            ),
            true
        )
        const rules = (code: string) => new Linter(functions).lint(code).map((problem) => problem.rule)

        assert.deepEqual(rules("$awaitModalSubmit[id;ok;1m;$return[true]]"), [])
        assert.deepEqual(rules("$awaitModalSubmit[id;ok;1m;$break]"), [])
        // The success code propagates its result
        assert.deepEqual(rules("$awaitModalSubmit[id;$return[x];1m]"), [Rule.misplacedStatement])
    })

    it("allows control flow in the $suppressErrors code", () => {
        // Supply the definition for versions before ForgeScript 2.9.0
        const functions = new FunctionRegistry(registry.functions)
        functions.add(
            fromMetadata(
                {
                    name: "$suppressErrors",
                    aliases: ["$disableErrors"],
                    brackets: false,
                    args: [
                        { name: "code", type: "String", required: true },
                        { name: "variable", type: "String" },
                    ],
                },
                "ForgeScript"
            ),
            true
        )
        const rules = (code: string) => new Linter(functions).lint(code).map((problem) => problem.rule)

        assert.deepEqual(rules("$suppressErrors[$return[x]]"), [])
        assert.deepEqual(rules("$disableErrors[Oops $break]"), [])
        // The variable name propagates its result
        assert.deepEqual(rules("$suppressErrors[code;$return[x]]"), [Rule.misplacedStatement])
    })

    it("restricts loop control to executable arguments", () => {
        const misplaced = (code: string) => rulesIn(code).filter((rule) => rule === Rule.misplacedStatement).length

        assert.equal(misplaced("$loop[2;$break;i]"), 0)
        assert.equal(misplaced("$loop[$break;x]"), 1)
        assert.equal(misplaced("$while[1==1;$continue]"), 0)
        assert.equal(misplaced("$while[$break;x]"), 1)
        assert.equal(misplaced("$try[$break;x]"), 0)
        // The catch block propagates its result
        assert.equal(misplaced("$try[x;$break]"), 1)
        assert.equal(misplaced("$async[$break $return[x]]"), 0)
        // These functions discard the result or consume only its value
        assert.equal(misplaced("$setTimeout[$break $return[x];1s]"), 0)
        assert.equal(misplaced("$arrayLoad[a;,;2,1]$arrayAdvancedSort[a;x;y;$return[1]]"), 0)
    })

    it("respects the installed ForgeScript version", () => {
        const messages = (code: string, version: string) =>
            new Linter(registry, {}, undefined, version).lint(code).map((problem) => problem.message)

        assert.match(messages("$loop[2;$return[x]]", "2.1.0")[0], /^\$return is not allowed in outer scopes/)
        assert.deepEqual(messages("$loop[2;$return[x]]", "2.2.0"), [])
        assert.deepEqual(messages("$loop[2;$return[x]]", "10.0.0"), [])
    })

    it("recognizes the scopes handled by ForgeScript", () => {
        for (const code of ["$scope[$break]", "$arrayLoad[a;,;1]$arrayForEach[a;e;$continue]", "$function[$break]"]) {
            assert.deepEqual(rulesIn(code), [Rule.misplacedStatement], code)
        }
        // Excess fields cannot handle control flow statements
        assert.ok(rulesIn("$let[a;b;$break]").includes(Rule.misplacedStatement))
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
            assert.deepEqual(rulesIn(code), [], code)
        }
    })

    it("allows $return at the top level of a custom function", () => {
        const problems = new Linter(registry).lint("$return[x] $break", undefined, true)
        assert.deepEqual(
            problems.map((problem) => [problem.rule, problem.start]),
            [[Rule.misplacedStatement, 11]]
        )

        // Objects without type or data can represent methods or custom functions
        for (const object of ["{ name: 'f', code: '$return[x]' }", "{ get: { params: ['a'], code: '$return[x]' } }"]) {
            const { problems } = checkScript(`add(${object})`, new Linter(registry), new Formatter(registry))
            assert.deepEqual(problems, [], object)
        }
        const command = "add({ type: 'messageCreate', code: '$return[x]' })"
        assert.equal(checkScript(command, new Linter(registry), new Formatter(registry)).problems.length, 1)
    })
})
