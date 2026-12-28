import assert from "node:assert/strict"
import { describe, it } from "node:test"
import { FunctionRegistry, Linter, Rule } from ".."
import { lint, registry, rulesIn } from "./support/harness"

describe("Lint directives", () => {
    it("ignores directives inside comments and escaped code, including event directives", () => {
        const linter = new Linter(registry, {}, new Set(["messageCreate"]))
        const rules = (code: string) => linter.lint(code).map((problem) => problem.rule)

        for (const fn of ["$c", "$escapeCode", "$esc"]) {
            const wrap = (kind: string) => `${fn}[$c[forgelint-${kind}]]`
            assert.deepEqual(rules(wrap("disable") + "$fooBar"), [Rule.unknownFunction])
            assert.deepEqual(rules("$c[forgelint-disable]" + wrap("enable") + "$fooBar"), [])
            assert.deepEqual(rules("$fooBar " + wrap("disable-line")), [Rule.unknownFunction])
            assert.deepEqual(rules(wrap("disable-next-line") + "\n$fooBar"), [Rule.unknownFunction])
            assert.deepEqual(rules(`${fn}[$get[a;b]]`), [Rule.tooManyArguments])
            assert.equal(linter.lintEvent("typo", undefined, wrap("disable unknown-event"))?.rule, Rule.unknownEvent)
        }
    })

    it("keeps directives in ordinary calls and extension overrides", () => {
        const disable = "$c[forgelint-disable unknown-function]"
        assert.deepEqual(rulesIn(`$if[false;${disable}]$fooBar`), [])
        const functions = new FunctionRegistry(registry.functions)
        functions.add({ ...registry.get("$toUpperCase")!, name: "$escapeCode", source: "forge.test" }, true)
        const linter = new Linter(functions)
        assert.deepEqual(linter.lint(`$escapeCode[${disable}]$fooBar`), [])
        functions.add({ ...registry.get("$c")!, source: "forge.test" }, true)
        assert.equal(linter.lint(disable + "$fooBar")[0].rule, Rule.unknownFunction)
    })

    it("disables selected rules or all rules on the next line", () => {
        const code = "$c[forgelint-disable-next-line unknown-function]\n$fooBar $get\n$bazQux"
        assert.deepEqual(rulesIn(code), [Rule.missingBrackets, Rule.unknownFunction])
        assert.deepEqual(rulesIn("$c[forgelint-disable-next-line]\n$fooBar $get"), [])
    })

    it("disables a rule on the current line", () => {
        assert.equal(lint("$fooBar $c[forgelint-disable-line]\n$bazQux")[0].line, 2)
    })

    it("disables and restores rules across a range", () => {
        const problems = lint("$c[forgelint-disable]$fooBar\n$bazQux$c[forgelint-enable] $quxFoo")
        assert.deepEqual(
            problems.map((problem) => problem.message.split(" (")[0]),
            ["Unknown function with name $quxFoo"]
        )
    })

    it("ignores a directive without a closing bracket", () => {
        for (const note of ["", " -- Later"]) {
            assert.deepEqual(rulesIn(`$pingms $c[forgelint-disable-line${note}`), [
                Rule.gluedName,
                Rule.unclosedBracket,
            ])
        }
    })

    it("reports unknown directives and rule names", () => {
        const messages = (code: string) =>
            lint(code)
                .filter((problem) => problem.rule === Rule.invalidDirective)
                .map((problem) => problem.message)

        assert.deepEqual(messages("$c[forgelint-disable-nextline]\n$fooBar"), [
            "Unknown directive with name forgelint-disable-nextline (did you mean forgelint-disable-next-line?)",
        ])
        assert.deepEqual(messages("$c[forgelint-disable-next-line unknwon-function, glued-name]\n$fooBar"), [
            "Unknown rule with name unknwon-function (did you mean unknown-function?)",
        ])
        assert.deepEqual(messages("$c[forgelint-off]"), [
            "Unknown directive with name forgelint-off (the directives are forgelint-disable, forgelint-enable, forgelint-disable-line, forgelint-disable-next-line)",
        ])
        assert.deepEqual(messages("$c[forgelint-disable xyz] $c[just a comment] $c[forgelint-enable]"), [
            "Unknown rule with name xyz",
        ])
        assert.deepEqual(messages("$c[forgelint disable-next-line] $c[forgelint_enable] $c[forgelint is great]"), [
            "Unknown directive with name forgelint disable-next-line (did you mean forgelint-disable-next-line?)",
            "Unknown directive with name forgelint_enable (did you mean forgelint-enable?)",
        ])
    })

    it("allows a reason after --", () => {
        assert.deepEqual(rulesIn("$pingms $c[forgelint-disable-line glued-name -- on purpose]"), [])
        assert.deepEqual(rulesIn("$c[forgelint-disable -- legacy]\n$fooBar"), [])
        // A reason may contain function calls
        assert.deepEqual(rulesIn("$pingms $c[forgelint-disable-line glued-name -- $pingms is meant]"), [])
        assert.deepEqual(rulesIn("$break $c[forgelint-disable-line misplaced-statement -- $get[x] is set]"), [])
        // A function within the directive can change its meaning
        assert.deepEqual(rulesIn("$pingms $c[forgelint-disable-line $get[x] -- note]"), [Rule.gluedName])
    })
})
