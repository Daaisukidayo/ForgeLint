import assert from "node:assert/strict"
import { describe, it } from "node:test"
import { FunctionRegistry, Linter, Rule, Severity } from ".."
import { lint, rulesIn } from "./support/harness"

describe("Argument counts", () => {
    it("reports excess arguments as compilation errors", () => {
        const [problem] = lint("$get[a;b]", { "undefined-variable": "off" })

        assert.equal(problem.rule, Rule.tooManyArguments)
        assert.equal(problem.message, "Function $get takes at most 1 argument, got 2 (usage: $get[key])")
        assert.equal("$get[a;b]".slice(problem.start, problem.end), ";b")
    })

    it("reports missing required arguments", () => {
        assert.equal(
            lint("$addField[Coins]")[0].message,
            "Function $addField needs at least 2 arguments, got 1 (usage: $addField[name;value;inline?;index?])"
        )
    })

    it("validates required parameters of custom functions", () => {
        assert.deepEqual(rulesIn("$greet[a;b]"), [Rule.tooManyArguments])
        assert.deepEqual(rulesIn("$greet"), [Rule.missingBrackets])
    })

    it("accepts any number of rest arguments", () => {
        assert.deepEqual(rulesIn("$env[a;b;c;d]"), [])
    })

    it("skips functions without a known signature", () => {
        const linter = new Linter(new FunctionRegistry([FunctionRegistry.loose("runtime", "test")]))
        assert.deepEqual(linter.lint("$runtime[a;b;c] $runtime"), [])
    })
})

describe("Brackets", () => {
    it("reports missing required brackets", () => {
        assert.equal(lint("$get")[0].message, "Function $get requires brackets (usage: $get[key])")
    })

    it("requires brackets even when the argument list is unknown", () => {
        const linter = new Linter(new FunctionRegistry([FunctionRegistry.loose("isOneOf", "test", true)]))
        assert.equal(
            linter.lint("$isOneOf")[0].message,
            "Function $isOneOf requires brackets (usage: $isOneOf[...args])"
        )
    })

    it("warns when brackets following an argumentless function become text", () => {
        const [problem] = lint("$ping[x]")

        assert.equal(problem.rule, Rule.unexpectedBrackets)
        assert.equal(problem.severity, Severity.warning)
    })

    it("reports an unclosed call at the function name", () => {
        const [problem] = lint("Hi\n$if[$get[x]==1;yes")

        assert.equal(problem.rule, Rule.unclosedBracket)
        assert.equal(problem.message, "Function $if is missing a closing bracket ]")
        assert.deepEqual([problem.line, problem.column], [2, 1])
    })

    it("detects a literal bracket that closes the function prematurely", () => {
        assert.deepEqual(rulesIn("$description[[Docs](https://x.y)]"), [Rule.unescapedBracket, Rule.strayBracket])
    })

    it("matches an escaped closing bracket to literal text", () => {
        assert.deepEqual(rulesIn("$description[[Docs\\](https://x.y)]"), [])
        assert.deepEqual(rulesIn("[1] and [2]"), [])
    })

    it("warns about unmatched top-level closing brackets", () => {
        const [problem] = lint("Done] $ping")

        assert.equal(problem.rule, Rule.strayBracket)
        assert.equal(problem.column, 5)
        // Direct ForgeScript input requires a single escape character
        assert.ok(problem.message.endsWith("escape it: \\])"))
    })

    it("does not suggest an escape after the last call because ForgeScript prints the backslash", () => {
        for (const code of ["Done]", "$ping]"]) {
            const [problem] = lint(code)
            assert.equal(problem.rule, Rule.strayBracket)
            assert.equal(problem.message, "Unmatched ] is printed as text (remove it if it is not intended)")
        }
    })
})

describe("Argument values", () => {
    it("validates numeric, boolean and enum literals", () => {
        assert.equal(lint("$round[abc]")[0].message, 'Argument "number" of $round must be a number (got "abc")')
        assert.equal(
            lint("$addField[a;b;maybe]")[0].message,
            'Argument "inline" of $addField must be true or false (got "maybe")'
        )
        assert.match(
            lint("$addButton[id;label;Big]")[0].message,
            /^Argument "style" of \$addButton must be one of Primary, /
        )
        assert.equal(lint("$sendMessage[]")[0].message, 'Argument "channel ID" of $sendMessage is required but empty')
    })

    it("validates durations using ForgeScript time units", () => {
        assert.equal(
            lint("$wait[1 hour]")[0].message,
            'Argument "duration" of $wait must be a time, e.g. 10s, 5m or 1h30m (got "1 hour")'
        )
        for (const time of ["1H", "1ms", "1.5h", "-5s", "h"]) assert.equal(lint(`$wait[${time}]`).length, 1, time)
        for (const time of ["10", "1.5", "1h30m", "1h30", "2w", "1M", "1y"])
            assert.deepEqual(lint(`$wait[${time}]`), [], time)
    })

    it("skips dynamic values, empty optional arguments and manually resolved arguments", () => {
        assert.deepEqual(rulesIn("$let[x;1] $round[$get[x]] $addField[a;b;] $if[maybe==1;x]"), [])
    })
})
