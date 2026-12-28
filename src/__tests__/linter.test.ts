import assert from "node:assert/strict"
import { describe, it } from "node:test"
import { FunctionRegistry, Linter, Rule, Severity, fromCustom } from ".."
import { lint, registry, rulesIn } from "./support/harness"

describe("Function resolution", () => {
    it("suggests the closest name for an unknown function", () => {
        const [problem] = lint("$sendMesage[$channelID;hi]")

        assert.equal(problem.rule, Rule.unknownFunction)
        assert.equal(problem.severity, Severity.error)
        assert.equal(problem.message, "Unknown function with name $sendMesage (did you mean $sendMessage?)")
        assert.deepEqual([problem.start, problem.end], [0, 11])
    })

    it("explains partial matches and suggests checking installed extensions", () => {
        assert.deepEqual(rulesIn("$getUserVar[coins]"), [Rule.unknownFunction])
        assert.match(
            lint("$getUserVar[coins]")[0].message,
            /reads it as \$get followed by "UserVar", is the extension that adds it installed\?\)$/
        )
    })

    it("warns when literal text follows a recognized function name", () => {
        const [problem] = lint("Took $pingms")

        assert.equal(problem.rule, Rule.gluedName)
        assert.equal(problem.severity, Severity.warning)
        assert.equal(problem.message.split(" (")[0], '$pingms reads as $ping followed by "ms"')
    })

    it("ignores escaped dollar signs and prices and skips suggestions for short names", () => {
        assert.deepEqual(rulesIn("Costs $5, \\$sendMesage stays text"), [])
        assert.equal(
            lint("$qz")[0].message,
            "Unknown function with name $qz (is the extension that adds it installed?)"
        )
    })

    it("recognizes native functions, aliases and custom functions", () => {
        assert.deepEqual(rulesIn("$authorID $!#authorID $@[,]authorID $greet[you]"), [])
    })
})

describe("Function modifiers", () => {
    it("accepts square brackets in a count separator without treating them as syntax", () => {
        for (const separator of ["[", "]", "[]", "a[b", "a]b", "a][b", "a\\]b"]) {
            assert.deepEqual(rulesIn(`$#@[${separator}]toUpperCase[a,b]`), [], separator)
        }
    })

    it("preserves count boundaries and continues checking arguments and later calls", () => {
        assert.deepEqual(rulesIn("$@[]ping $@[,]ping $@[ | ]toUpperCase[hi]"), [])
        assert.deepEqual(rulesIn("$@[a]ping]"), [Rule.strayBracket])
        assert.deepEqual(rulesIn("$toUpperCase[$@[a]b]ping] $fooBar"), [Rule.unknownFunction])
        assert.deepEqual(rulesIn("$@[]]toUpperCase[x;$get]"), [Rule.missingBrackets])
        assert.deepEqual(rulesIn("$@[a]b]pnig"), [Rule.unknownFunction])
        assert.deepEqual(rulesIn("$toUpperCase[$@[,]pnig]text"), [Rule.unknownFunction])
    })

    it("warns when a function ignores output modifiers", () => {
        const [problem] = lint("$!if[true;hi]")

        assert.equal(problem.rule, Rule.ignoredModifier)
        assert.equal(problem.severity, Severity.warning)
        assert.equal(problem.message, "$! has no effect on $if (the function returns the original output)")
        assert.equal("$!if[true;hi]".slice(problem.start, problem.end), "$!")
        assert.match(lint("$@[,]switch[a;$case[a;x]]")[0].message, /^\$@\[,\] has no effect on \$switch \(/)
        assert.deepEqual(rulesIn("$#if[true;x] $!toUpperCase[x] $ifx[$if[false;x]$!else[y]]"), [])
    })

    it("suggests the correct modifier order", () => {
        const [problem] = lint("$#!toUpperCase[a]")

        assert.equal(problem.rule, Rule.modifierOrder)
        assert.equal(problem.severity, Severity.error)
        assert.equal(
            problem.message,
            "$#!toUpperCase is printed as text (for the correct modifier order, write $!#toUpperCase)"
        )
        assert.match(lint("$@[,]!toUpperCase[a]")[0].message, /write \$!@\[,\]toUpperCase\)$/)
        assert.match(lint("$!!ping")[0].message, /write \$!ping\)$/)
    })

    it("reports both incorrect order and a partial name match", () => {
        const problems = lint("$#!getUserVar[x] $#!pingms")

        assert.deepEqual(
            problems.map((problem) => problem.rule),
            [Rule.modifierOrder, Rule.unknownFunction, Rule.modifierOrder, Rule.gluedName]
        )
        // Test a partial match when the extension is missing
        assert.match(problems[0].message, /^\$#!get is printed as text \(.* write \$!#get\)$/)
        assert.match(problems[2].message, /write \$!#ping\)$/)
    })

    it("warns when output suppression leaves nothing to count", () => {
        for (const code of ["$!@[,]toUpperCase[a,b]", "$!#@[,]toUpperCase[a,b]"]) {
            const [problem, ...rest] = lint(code)

            assert.deepEqual(rest, [], code)
            assert.equal(problem.rule, Rule.ignoredModifier, code)
            assert.equal(problem.message, "$@[,] has no effect because $! suppresses the output before counting")
            assert.equal(code.slice(problem.start, problem.end), "@[,]", code)
        }
    })

    it("requires a closing bracket and a function name on the same line", () => {
        for (const code of ["$@[\n]toUpperCase[a]", "$@[,toUpperCase[a]"]) {
            assert.match(lint(code)[0].message, /^\$@\[\.\.\.\] is printed as text/, code)
        }
    })

    it("ignores dollar signs in literal text", () => {
        assert.deepEqual(rulesIn("Wow $! and $# $#@[,]toUpperCase[a]"), [])
    })

    it("reports unknown names after misplaced modifiers", () => {
        assert.deepEqual(rulesIn("$#!sendMesage[hi]"), [Rule.unknownFunction])
        // Function names must start with a letter
        const custom = new FunctionRegistry(registry.functions)
        custom.add(fromCustom({ name: "_x", code: "" }, "test"))
        assert.deepEqual(
            new Linter(custom).lint("$#!_x").map((problem) => problem.rule),
            [Rule.modifierOrder]
        )
    })
})

describe("Function style", () => {
    it("warns about deprecated functions", () => {
        // Provide a deprecated function for older ForgeScript versions
        const old = { ...FunctionRegistry.loose("old", "test"), deprecated: true }
        assert.deepEqual(
            new Linter(new FunctionRegistry([old])).lint("$old").map((problem) => problem.rule),
            [Rule.deprecated]
        )
    })

    it("reports incorrect casing and restores the declared name", () => {
        const [problem] = lint("$AUTHORID")

        assert.equal(problem.rule, Rule.functionCase)
        assert.equal(problem.severity, Severity.info)
        assert.equal(problem.message, "Write $authorID, not $AUTHORID")
    })
})

describe("$escapeCode", () => {
    const rules = (code: string, from = registry) => new Linter(from).lint(code).map((problem) => problem.rule)

    it("preserves compilation errors inside escaped code", () => {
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
            assert.deepEqual(rules(`$escapeCode[${code}]`), [], code)
            assert.deepEqual(rules(`$esc[${code}]`), [], code)
        }
        assert.deepEqual(rules("$escapeCode[$get]"), [Rule.missingBrackets])
        assert.deepEqual(rules("$escapeCode[$get[a;b]]"), [Rule.tooManyArguments])
        // Surrounding code still runs
        assert.deepEqual(rules("$escapeCode[$break] $break"), [Rule.misplacedStatement])
    })

    it("ignores variable access and control flow inside escaped code", () => {
        assert.deepEqual(rules("$escapeCode[$let[a;1]] $get[a]"), [Rule.undefinedVariable])
        assert.deepEqual(rules("$escapeCode[$get[a]] $get[a]"), [Rule.undefinedVariable])
        assert.deepEqual(rules("$escapeCode[$get[a]] $let[a;1]"), [Rule.unusedVariable])
        assert.deepEqual(rules("$loop[3;$if[$escapeCode[$break]a=b;x]]"), [Rule.invalidCondition])
        assert.deepEqual(rules("$loop[3;$if[ $escapeCode[$break];x]]"), [Rule.conditionSpaces])
    })

    it("checks code executed by an extension override", () => {
        const replaced = new FunctionRegistry(registry.functions)
        replaced.add({ ...registry.get("$escapeCode")!, source: "forge.fake" }, true)
        assert.deepEqual(rules("$escapeCode[$round[abc]]", replaced), [Rule.invalidArgument])
    })
})

describe("Extension overrides", () => {
    it("skips built-in behavior checks for overridden functions", () => {
        const lintWith = (replaced: string, code: string) => {
            const functions = new FunctionRegistry(registry.functions)
            functions.add({ ...registry.get(replaced)!, source: "forge.fake" }, true)
            return new Linter(functions).lint(code)
        }

        for (const [replaced, code] of [
            ["$stop", "$stop more"],
            ["$else", "$else[x]"],
            ["$ifx", "$ifx[$scope[$else[x]]]"],
            ["$let", "$let[a;1] $get[b]"],
            ["$get", "$let[a;1] $get[b]"],
            ["$break", "$break"],
            ["$if", "$!if[true;x]"],
        ]) {
            assert.notDeepEqual(rulesIn(code), [], code)
            assert.deepEqual(lintWith(replaced, code), [], replaced)
        }
        assert.equal(
            lintWith("$loop", "$loop[2;$get[i];i]")[0].message,
            "Variable i is never set ($get returns nothing)"
        )
    })
})

describe("Rule configuration", () => {
    it("disables rules and overrides default severities", () => {
        assert.deepEqual(rulesIn("$fooBar", { "unknown-function": "off" }), [])
        assert.equal(lint("$fooBar", { "unknown-function": "warning" })[0].severity, Severity.warning)
    })

    it("rejects unknown rule names and severities", () => {
        assert.throws(() => new Linter(registry, { nope: "off" } as never), /Unknown rule with name nope/)
        assert.throws(
            () => new Linter(registry, { "unknown-function": "warn" } as never),
            /must be one of .* \(got "warn"\)/
        )
    })

    it("reports one-based line and column numbers", () => {
        const [problem] = lint("Hi\n  $fooBar")
        assert.deepEqual([problem.line, problem.column, problem.start], [2, 3, 5])
    })
})
