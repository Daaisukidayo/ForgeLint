import assert from "node:assert/strict"
import { describe, it } from "node:test"
import { Formatter, FunctionRegistry, Linter, Rule, Severity, checkScript, fromCustom, fromMetadata } from ".."
import { lint, registry, rulesIn } from "./support/harness"

describe("Variable analysis", () => {
    it("reports each unused variable once at its declaration", () => {
        const code = "$let[coins;1] $let[coins;2]"
        const [problem, ...rest] = lint(code)

        assert.deepEqual(rest, [])
        assert.equal(problem.rule, Rule.unusedVariable)
        assert.equal(problem.severity, Severity.warning)
        assert.equal(problem.message, "Variable coins is declared but never used")
        assert.equal(code.slice(problem.start, problem.end), "coins")
    })

    it("matches variable reads by case across access and arithmetic functions", () => {
        assert.deepEqual(rulesIn("$let[a;1] $get[a] $let[b;1] $has[b] $let[c;1] $letSub[c;1]"), [])
        assert.match(
            lint("$let[coins;1] $get[Coins]")[0].message,
            / \(Coins is a different variable, names are case-sensitive\)$/
        )
    })

    it("skips unused variable checks for dynamic access", () => {
        // A dynamic variable name or external call may hide a read
        for (const code of [
            "$let[a;1] $let[b;a] $get[$get[b]]",
            "$let[a;1] $greet[x]",
            "$let[a;1] $eval[x]",
            "$let[$get[b];1]",
        ]) {
            assert.deepEqual(rulesIn(code), [], code)
        }
    })

    it("treats an object with spread properties as a potential command", () => {
        const text = "module.exports = { ...base, name: 'p', code: '$return[x]' }"
        assert.deepEqual(
            checkScript(text, new Linter(registry), new Formatter(registry)).problems.map((problem) => problem.rule),
            [Rule.misplacedStatement]
        )
    })

    it("recognizes a command with a shorthand type property", () => {
        const text = "const type = 'messageCreate'\nmodule.exports = { name: 'p', type, code: '$return[x] $get[nope]' }"
        assert.deepEqual(
            checkScript(text, new Linter(registry), new Formatter(registry)).problems.map((problem) => problem.rule),
            [Rule.misplacedStatement, Rule.undefinedVariable]
        )
    })

    it("ignores variable references in comments", () => {
        assert.deepEqual(rulesIn("$let[a;1] $c[$get[a]]"), [Rule.unusedVariable])
        assert.deepEqual(rulesIn("$c[$let[a;1]]"), [])
    })

    it("reports each undefined variable once at its first reference", () => {
        const code = "Hi $get[name], $get[name]"
        const [problem, ...rest] = lint(code)

        assert.deepEqual(rest, [])
        assert.equal(problem.rule, Rule.undefinedVariable)
        assert.equal(problem.severity, Severity.warning)
        assert.equal(problem.message, "Variable name is never set ($get returns nothing)")
        assert.equal(code.slice(problem.start, problem.end), "name")
    })

    it("suggests $env or a matching variable with different casing", () => {
        assert.equal(
            lint("$loop[3;$get[i];i]")[0].message,
            "Variable i is never set ($get returns nothing, $loop stores it for $env[i])"
        )
        assert.match(lint("$let[Coins;1] $get[coins]")[1].message, /, Coins is set, names are case-sensitive\)$/)
    })

    it("recognizes the variable arguments of built-in $env setters", () => {
        for (const setter of [
            "$arrayLoad[items;,;a,b]",
            "$jsonLoad[items;{}]",
            "$loop[2;code;items]",
            "$try[code;catch;items]",
        ]) {
            const problem = lint(setter + "$get[items]").find((item) => item.rule === Rule.undefinedVariable)
            const fn = setter.slice(0, setter.indexOf("["))
            assert.equal(
                problem?.message,
                `Variable items is never set ($get returns nothing, ${fn} stores it for $env[items])`,
                setter
            )
        }
    })

    it("suggests $env for the $suppressErrors variable", () => {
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
        const [problem] = new Linter(functions).lint("$suppressErrors[$get[error];error]")
        assert.equal(
            problem.message,
            "Variable error is never set ($get returns nothing, $suppressErrors stores it for $env[error])"
        )
    })

    it("skips $env hints for extension overrides", () => {
        const functions = new FunctionRegistry(registry.functions)
        functions.add({ ...registry.get("$arrayLoad")!, source: "forge.test" }, true)
        const [problem] = new Linter(functions).lint("$arrayLoad[items;,;a,b]$get[items]")
        assert.equal(problem.message, "Variable items is never set ($get returns nothing)")
    })

    it("suggests $env only for the argument that names the variable", () => {
        for (const code of ["$arrayLoad[items;,;coins]$get[coins]", "$textSplit[coins;,]$get[coins]"]) {
            assert.equal(lint(code)[0].message, "Variable coins is never set ($get returns nothing)", code)
        }
    })

    it("recognizes variable assignments and skips unresolved writes", () => {
        for (const code of [
            "$letSum[n;1] $get[n]",
            "$let[$get[b];1] $get[a]",
            "$get[a] $eval[x]",
            "$djsEval[x] $get[a]",
            "$has[a]",
        ]) {
            assert.ok(!rulesIn(code).includes(Rule.undefinedVariable), code)
        }
    })

    it("distinguishes local function variables from parameters in $env", () => {
        // Supply local function definitions for versions before ForgeScript 2.3.0
        const local = new FunctionRegistry(registry.functions)
        local.add(
            fromMetadata(
                {
                    name: "$localFunction",
                    aliases: ["$fn"],
                    brackets: true,
                    args: [
                        { name: "name", type: "String", required: true },
                        { name: "code", type: "String", required: true },
                        { name: "params", type: "String", rest: true },
                    ],
                },
                "ForgeScript"
            )
        )
        local.add(
            fromMetadata(
                {
                    name: "$callLocalFunction",
                    brackets: true,
                    unwrap: true,
                    args: [
                        { name: "name", type: "String", required: true },
                        { name: "args", type: "String", rest: true },
                    ],
                },
                "ForgeScript"
            )
        )
        const messages = (code: string) => new Linter(local).lint(code).map((problem) => problem.message)

        assert.deepEqual(messages("$fn[g;$let[x;1]]$callLocalFunction[g]$get[x]"), [])
        assert.deepEqual(messages("$fn[p;$get[who];who]$callLocalFunction[p;Bob]"), [
            "Variable who is never set ($get returns nothing, $fn stores it for $env[who])",
        ])
    })

    it("allows custom functions to read inherited variables", () => {
        const text =
            "module.exports = [{ type: 'messageCreate', code: '$get[x]' }, { name: 'f', params: [], code: '$get[x]' }]"
        const { problems } = checkScript(text, new Linter(registry), new Formatter(registry))

        assert.deepEqual(
            problems.map((problem) => [problem.rule, problem.start]),
            [[Rule.undefinedVariable, text.indexOf("$get[x]") + 5]]
        )
        assert.deepEqual(new Linter(registry).lint("$get[x]", undefined, true), [])
    })

    it("tracks indirect reads through custom functions", () => {
        const custom = new FunctionRegistry(registry.functions)
        for (const [name, code] of [
            ["reader", "$get[coins]"],
            ["outer", "$reader $let[own;1]"],
            ["again", "$get[gems] $again"],
            ["anyName", "$get[$get[k]]"],
        ]) {
            custom.add(fromCustom({ name, code }, "test"))
        }
        const rules = (code: string) => new Linter(custom).lint(code).map((problem) => [problem.rule, problem.message])

        assert.deepEqual(rules("$let[coins;1] $let[other;1] $outer"), [
            [Rule.unusedVariable, "Variable other is declared but never used"],
        ])
        assert.deepEqual(rules("$let[gems;1] $again"), [])
        assert.deepEqual(rules("$let[coins;1] $anyName"), [])
        // Assignments affect only the copy inherited by the function
        assert.deepEqual(rules("$outer $get[own]"), [
            [Rule.undefinedVariable, "Variable own is never set ($get returns nothing)"],
        ])
        // An unavailable function body may access any variable
        assert.deepEqual(rules("$greet[x] $get[own]"), [])
    })

    it("handles recursive calls and repeated references", () => {
        const custom = new FunctionRegistry(registry.functions)
        custom.add(fromCustom({ name: "tick", code: "$get[x] $tock" }, "test"))
        custom.add(fromCustom({ name: "tock", code: "$get[y] $tick" }, "test"))
        // Each function calls the next two. Caching avoids exponential traversal
        for (let i = 0; i < 30; i++) custom.add(fromCustom({ name: `f${i}`, code: `$f${i + 1} $f${i + 2}` }, "test"))
        custom.add(fromCustom({ name: "f30", code: "$get[a]" }, "test"))
        custom.add(fromCustom({ name: "f31", code: "" }, "test"))
        const linter = new Linter(custom)

        assert.deepEqual(linter.lint("$let[x;1] $let[y;1] $tick"), [])
        // A recursive visit must not cache incomplete results for $tock
        assert.deepEqual(linter.lint("$let[x;1] $let[y;1] $tock"), [])
        assert.deepEqual(linter.lint("$let[a;1] $f0"), [])
    })

    it("invalidates cached reads when a function is replaced", () => {
        const custom = new FunctionRegistry(registry.functions)
        custom.add(fromCustom({ name: "inner", code: "$get[x]" }, "test"))
        custom.add(fromCustom({ name: "outer", code: "$inner" }, "test"))
        const linter = new Linter(custom)

        assert.deepEqual(linter.lint("$let[x;1] $outer"), [])
        custom.add(fromCustom({ name: "inner", code: "" }, "test"), true)
        assert.deepEqual(
            linter.lint("$let[x;1] $outer").map((problem) => problem.rule),
            [Rule.unusedVariable]
        )
    })
})
