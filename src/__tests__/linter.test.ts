import assert from "node:assert/strict"
import { describe, it } from "node:test"
import {
    Formatter,
    FunctionRegistry,
    ICommandName,
    Linter,
    Rule,
    Severity,
    checkScript,
    fromCustom,
    fromMetadata,
} from ".."
import { lint, registry, rulesIn } from "./support/harness"

describe("unknown functions", () => {
    it("are errors, with the closest name", () => {
        const [problem] = lint("$sendMesage[$channelID;hi]")

        assert.equal(problem.rule, Rule.unknownFunction)
        assert.equal(problem.severity, Severity.error)
        assert.equal(problem.message, "Unknown function with name $sendMesage (did you mean $sendMessage?)")
        assert.deepEqual([problem.start, problem.end], [0, 11])
    })

    it("say how ForgeScript reads them, and hint at a missing extension", () => {
        assert.deepEqual(rulesIn("$getUserVar[coins]"), [Rule.unknownFunction])
        assert.match(
            lint("$getUserVar[coins]")[0].message,
            /reads it as \$get followed by "UserVar", is the extension that adds it installed\?\)$/
        )
    })

    it("glued to text ForgeScript runs anyway are a warning", () => {
        const [problem] = lint("Took $pingms")

        assert.equal(problem.rule, Rule.gluedName)
        assert.equal(problem.severity, Severity.warning)
        assert.equal(problem.message.split(" (")[0], '$pingms reads as $ping followed by "ms"')
    })

    it("skip escaped $ and prices, and don't guess short names", () => {
        assert.deepEqual(rulesIn("Costs $5, \\$sendMesage stays text"), [])
        assert.equal(
            lint("$qz")[0].message,
            "Unknown function with name $qz (is the extension that adds it installed?)"
        )
    })

    it("don't include known ones: natives, aliases and custom functions", () => {
        assert.deepEqual(rulesIn("$authorID $!#authorID $@[,]authorID $greet[you]"), [])
    })
})

describe("argument counts", () => {
    it("too many: ForgeScript won't compile it", () => {
        const [problem] = lint("$get[a;b]", { "undefined-variable": "off" })

        assert.equal(problem.rule, Rule.tooManyArguments)
        assert.equal(problem.message, "Function $get takes at most 1 argument, got 2 (usage: $get[key])")
        assert.equal("$get[a;b]".slice(problem.start, problem.end), ";b")
    })

    it("too few", () => {
        assert.equal(
            lint("$addField[Coins]")[0].message,
            "Function $addField needs at least 2 arguments, got 1 (usage: $addField[name;value;inline?;index?])"
        )
    })

    it("count custom functions' params", () => {
        assert.deepEqual(rulesIn("$greet[a;b]"), [Rule.tooManyArguments])
        assert.deepEqual(rulesIn("$greet"), [Rule.missingBrackets])
    })

    it("let rest arguments take any number", () => {
        assert.deepEqual(rulesIn("$env[a;b;c;d]"), [])
    })

    it("skip functions whose arguments are unknown", () => {
        const linter = new Linter(new FunctionRegistry([FunctionRegistry.loose("runtime", "test")]))
        assert.deepEqual(linter.lint("$runtime[a;b;c] $runtime"), [])
    })
})

describe("brackets", () => {
    it("missing", () => {
        assert.equal(lint("$get")[0].message, "Function $get requires brackets (usage: $get[key])")
    })

    it("missing on a function with unknown arguments", () => {
        const linter = new Linter(new FunctionRegistry([FunctionRegistry.loose("isOneOf", "test", true)]))
        assert.equal(
            linter.lint("$isOneOf")[0].message,
            "Function $isOneOf requires brackets (usage: $isOneOf[...args])"
        )
    })

    it("after a function that takes none are text", () => {
        const [problem] = lint("$ping[x]")

        assert.equal(problem.rule, Rule.unexpectedBrackets)
        assert.equal(problem.severity, Severity.warning)
    })

    it("unclosed, at the function", () => {
        const [problem] = lint("Hi\n$if[$get[x]==1;yes")

        assert.equal(problem.rule, Rule.unclosedBracket)
        assert.deepEqual([problem.line, problem.column], [2, 1])
    })

    it("a ] meant for text closes the function", () => {
        assert.deepEqual(rulesIn("$description[[Docs](https://x.y)]"), [Rule.unescapedBracket, Rule.strayBracket])
    })

    it("an escaped ] closes a text [", () => {
        assert.deepEqual(rulesIn("$description[[Docs\\](https://x.y)]"), [])
        assert.deepEqual(rulesIn("[1] and [2]"), [])
    })

    it("a top-level ] closing nothing is stray", () => {
        const [problem] = lint("Done]")

        assert.equal(problem.rule, Rule.strayBracket)
        assert.equal(problem.column, 5)
        // plain code, like $lintCode gets: 1 `\`
        assert.ok(problem.message.endsWith("escape it: \\])"))
    })
})

describe("argument values", () => {
    it("check plain numbers, booleans and enums", () => {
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

    it("check times like ForgeScript's TimeParser", () => {
        // older forgescript has no Time argument in every version: bring our own
        const wait = fromMetadata(
            { name: "$wait", brackets: true, unwrap: true, args: [{ name: "duration", type: "Time", required: true }] },
            "test"
        )
        const linter = new Linter(new FunctionRegistry([wait]))

        assert.equal(
            linter.lint("$wait[1 hour]")[0].message,
            'Argument "duration" of $wait must be a time, e.g. 10s, 5m or 1h30m (got "1 hour")'
        )
        for (const time of ["1H", "1ms", "1.5h", "-5s", "h"])
            assert.equal(linter.lint(`$wait[${time}]`).length, 1, time)
        for (const time of ["10", "1.5", "1h30m", "1h30", "2w", "1M", "1y"])
            assert.deepEqual(linter.lint(`$wait[${time}]`), [], time)
    })

    it("skip what isn't plain text, empty optional arguments and functions reading their own", () => {
        assert.deepEqual(rulesIn("$let[x;1] $round[$get[x]] $addField[a;b;] $if[maybe==1;x]"), [])
    })
})

describe("variables", () => {
    it("set and never read warn, once, at the name", () => {
        const code = "$let[coins;1] $let[coins;2]"
        const [problem, ...rest] = lint(code)

        assert.deepEqual(rest, [])
        assert.equal(problem.rule, Rule.unusedVariable)
        assert.equal(problem.severity, Severity.warning)
        assert.equal(problem.message, "Variable coins is set but never read")
        assert.equal(code.slice(problem.start, problem.end), "coins")
    })

    it("are read by $get, $has, $letSum and the like, case-sensitively", () => {
        assert.deepEqual(rulesIn("$let[a;1] $get[a] $let[b;1] $has[b] $let[c;1] $letSub[c;1]"), [])
        assert.match(
            lint("$let[coins;1] $get[Coins]")[0].message,
            / \(Coins is another one, names are case-sensitive\)$/
        )
    })

    it("skip code that could read them unseen, and names built in code", () => {
        // any name, a custom function, code from a value, a name of its own
        for (const code of [
            "$let[a;1] $let[b;a] $get[$get[b]]",
            "$let[a;1] $greet[x]",
            "$let[a;1] $eval[x]",
            "$let[$get[b];1]",
        ]) {
            assert.deepEqual(rulesIn(code), [], code)
        }
    })

    it("skip a file's code with ${...}: it may set or read any of them", () => {
        for (const text of [
            "module.exports = { code: `${init}$get[user]` }",
            "module.exports = { code: `$let[user;1]${use}` }",
        ]) {
            assert.deepEqual(checkScript(text, new Linter(registry), new Formatter(registry)).problems, [], text)
        }
    })

    it("touching a ${...} become one warning on it", () => {
        const problems = (text: string, rules = {}) =>
            checkScript(text, new Linter(registry, rules), new Formatter(registry)).problems.map((problem) => [
                problem.rule,
                text.slice(problem.start, problem.end),
            ])

        // the value could hold the brackets, or close the ones before it
        assert.deepEqual(problems("module.exports = { code: `$get${x}` }"), [[Rule.interpolatedCode, "${x}"]])
        assert.deepEqual(problems("module.exports = { code: `$title[${x} $nope` }"), [
            [Rule.interpolatedCode, "${x}"],
            [Rule.unknownFunction, "$nope"],
        ])
        assert.equal(
            lint("$get" + String.fromCharCode(0xfffc))[0].message,
            "ForgeLint can't point at problems in code built with ${...}"
        )
        // off: the problems stay hidden
        assert.deepEqual(problems("module.exports = { code: `$get${x}` }", { "interpolated-code": "off" }), [])
        // right after it is no longer it
        assert.deepEqual(problems("module.exports = { code: `${x}$sendMesage[hi]` }"), [
            [Rule.unknownFunction, "$sendMesage"],
        ])
    })

    it("in a command with a ...spread aren't a custom function's: it may hold the type", () => {
        const text = "module.exports = { ...base, name: 'p', code: '$return[x]' }"
        assert.deepEqual(
            checkScript(text, new Linter(registry), new Formatter(registry)).problems.map((problem) => problem.rule),
            [Rule.misplacedStatement]
        )
    })

    it("don't count what $c comments out", () => {
        assert.deepEqual(rulesIn("$let[a;1] $c[$get[a]]"), [Rule.unusedVariable])
        assert.deepEqual(rulesIn("$c[$let[a;1]]"), [])
    })

    it("read and never set warn, once, at the name", () => {
        const code = "Hi $get[name], $get[name]"
        const [problem, ...rest] = lint(code)

        assert.deepEqual(rest, [])
        assert.equal(problem.rule, Rule.undefinedVariable)
        assert.equal(problem.severity, Severity.warning)
        assert.equal(problem.message, "Variable name is never set ($get returns nothing)")
        assert.equal(code.slice(problem.start, problem.end), "name")
    })

    it("read and never set hint at $env and case", () => {
        assert.equal(
            lint("$loop[3;$get[i];i]")[0].message,
            "Variable i is never set ($get returns nothing, $loop stores it for $env[i])"
        )
        assert.match(lint("$let[Coins;1] $get[coins]")[1].message, /, Coins is set, names are case-sensitive\)$/)
    })

    it("hint at $env only for the argument naming the variable", () => {
        for (const code of ["$arrayLoad[items;,;coins]$get[coins]", "$textSplit[coins;,]$get[coins]"]) {
            assert.equal(lint(code)[0].message, "Variable coins is never set ($get returns nothing)", code)
        }
    })

    it("are set by $let, $letSum and the like, or by code that could set them unseen", () => {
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

    it("in local functions are the code's, their params are in $env", () => {
        // $localFunction is forgescript 2.3.0+, older ones get these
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

    it("in custom functions may come from the caller", () => {
        const text =
            "module.exports = [{ type: 'messageCreate', code: '$get[x]' }, { name: 'f', params: [], code: '$get[x]' }]"
        const { problems } = checkScript(text, new Linter(registry), new Formatter(registry))

        assert.deepEqual(
            problems.map((problem) => [problem.rule, problem.start]),
            [[Rule.undefinedVariable, text.indexOf("$get[x]") + 5]]
        )
        assert.deepEqual(new Linter(registry).lint("$get[x]", undefined, true), [])
    })

    it("around a custom function with its code count what it reads, its own calls' too", () => {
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
            [Rule.unusedVariable, "Variable other is set but never read"],
        ])
        assert.deepEqual(rules("$let[gems;1] $again"), [])
        assert.deepEqual(rules("$let[coins;1] $anyName"), [])
        // its `$let` stays in its copy of the variables
        assert.deepEqual(rules("$outer $get[own]"), [
            [Rule.undefinedVariable, "Variable own is never set ($get returns nothing)"],
        ])
        // without its code it could do anything
        assert.deepEqual(rules("$greet[x] $get[own]"), [])
    })

    it("read through calling each other: in a cycle, and many times over", () => {
        const custom = new FunctionRegistry(registry.functions)
        custom.add(fromCustom({ name: "tick", code: "$get[x] $tock" }, "test"))
        custom.add(fromCustom({ name: "tock", code: "$get[y] $tick" }, "test"))
        // each calls the next two: 2^30 calls without remembering what each one reads
        for (let i = 0; i < 30; i++) custom.add(fromCustom({ name: `f${i}`, code: `$f${i + 1} $f${i + 2}` }, "test"))
        custom.add(fromCustom({ name: "f30", code: "$get[a]" }, "test"))
        custom.add(fromCustom({ name: "f31", code: "" }, "test"))
        const linter = new Linter(custom)

        assert.deepEqual(linter.lint("$let[x;1] $let[y;1] $tick"), [])
        // $tock was read inside the cycle above: it still reads both
        assert.deepEqual(linter.lint("$let[x;1] $let[y;1] $tock"), [])
        assert.deepEqual(linter.lint("$let[a;1] $f0"), [])
    })

    it("read what a custom function reads now, after it was replaced", () => {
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

describe("conditions", () => {
    it("never true or never false are errors, at what's wrong", () => {
        for (const [condition, at, message] of [
            ["1=1", "=", "= isn't an operator (use ==)"],
            ["1==1&&2==2", "&&", "&& isn't an operator (to combine conditions, use $and[a==b;c==d])"],
            ["a||b", "||", "|| isn't an operator (to combine conditions, use $or[a==b;c==d])"],
            ["1===1", "===", "=== isn't an operator (use ==)"],
            ["1=>0", "=>", "=> isn't an operator (use >=)"],
            ["1<>2", "<>", "<> isn't an operator (use !=)"],
            [
                "1==1==1",
                "==",
                "Only the first operator counts, this == is compared as text (to combine conditions, use $and[a==b;c==d])",
            ],
            ["!true", "!", "! doesn't negate, the condition is never true (write value!=true instead of !value)"],
            ["TRUE", "TRUE", 'A condition without an operator must be exactly "true" to pass (got "TRUE")'],
            ["abc>1", "abc", '> compares numbers, and "abc" isn\'t one (the condition is always false)'],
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

    it("with spaces that == compares warn, at each run", () => {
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

    it("skip what ForgeScript reads fine: numbers with spaces, escapes, functions, true and false", () => {
        for (const code of [
            "$if[ 10 > 9 ;x]",
            "$if[a\\ ==\\ b;x]",
            "$if[a\\=\\=b==c;x]",
            "$let[a;1] $if[$get[a]==;x]",
            "$if[$and[1==1;2==2];x]",
            "$if[true;x] $if[false;x] $if[ false ;x]",
            // text after or before the only operator
            "$if[$authorID==<@1>;x] $if[a!=<:emoji:1>;x]",
            "$if[a==||spoiler||;x] $if[||a||==b;x] $if[a==b&&c;x]",
        ]) {
            assert.deepEqual(rulesIn(code), [], code)
        }
    })

    it("empty is an error only where the condition is required", () => {
        for (const condition of ["", "  "]) {
            const [problem] = lint(`$onlyIf[${condition};no]`)
            assert.equal(problem.rule, Rule.invalidCondition)
            assert.equal(
                problem.message,
                `A condition without an operator must be exactly "true" to pass (got ${JSON.stringify(condition)})`
            )
        }
        // the condition of $if is optional
        assert.deepEqual(rulesIn("$if[;x]"), [])
        assert.deepEqual(rulesIn("$if[  ;x]"), [Rule.conditionSpaces])
    })

    it("in every condition argument", () => {
        assert.deepEqual(rulesIn("$and[1==1;a=b] $onlyIf[1 == 1;no]"), [
            Rule.invalidCondition,
            Rule.conditionSpaces,
            Rule.conditionSpaces,
        ])
    })
})

describe("$else and $elseIf", () => {
    it("outside $ifx are errors", () => {
        const [problem] = lint("$if[false;a]$else[b]")

        assert.equal(problem.rule, Rule.misplacedElse)
        assert.equal(problem.severity, Severity.error)
        assert.equal(
            problem.message,
            "$else outside $ifx always runs (use the third argument of $if, or $ifx[$if[...]$else[...]])"
        )
        assert.match(lint("$elseIf[true;c]")[0].message, /^\$elseIf outside \$ifx runs on its own/)
    })

    it("count only right in the first field of $ifx", () => {
        assert.deepEqual(rulesIn("$ifx[$if[false;a]$elseIf[true;c]$else[b]]"), [])
        assert.deepEqual(rulesIn("$ifx[$if[false;$else[b]]]"), [Rule.misplacedElse])
    })
})

describe("$stop", () => {
    it("code after it in the same field warns, from the first to the last that runs", () => {
        const code = "$onlyIf[1==1;x]\n$stop\n$sendMessage[$channelID;hi] $c[why]\n"
        const [problem, ...rest] = lint(code)

        assert.deepEqual(rest, [])
        assert.equal(problem.rule, Rule.unreachableCode)
        assert.equal(problem.severity, Severity.warning)
        assert.equal(problem.message, "Code after $stop never runs")
        assert.equal(code.slice(problem.start, problem.end), "$sendMessage[$channelID;hi]")
    })

    it("in a field, up to its end", () => {
        const code = "$if[1==1;no$stop more;yes]after"
        const [problem] = lint(code)
        assert.equal(code.slice(problem.start, problem.end), "more")
    })

    it("skip spaces and $c after it, and a $stop in $c", () => {
        assert.deepEqual(rulesIn("$stop\n  $c[note]\n"), [])
        assert.deepEqual(rulesIn("$c[$stop more]"), [])
    })
})

describe("$break, $continue and $return", () => {
    it("where nothing ends them are errors", () => {
        const [problem] = lint("Hi $break")

        assert.equal(problem.rule, Rule.misplacedStatement)
        assert.equal(problem.severity, Severity.error)
        assert.equal(problem.message, "$break works only in $loop and $while (here it stops the command with an error)")
        assert.match(
            lint("$return[x]")[0].message,
            / \(here it stops the command with an error, to end the command use \$stop\)$/
        )
        assert.match(lint("$#continue")[0].message, / \(here it stops the command, ForgeScript before 2\.0\.0 also/)
    })

    it("$return ends only in the argument with the code", () => {
        const misplaced = (code: string) => rulesIn(code).filter((rule) => rule === Rule.misplacedStatement).length

        assert.equal(misplaced("$arrayLoad[a;,;1]$arrayMap[a;e;$return[x]]"), 0)
        assert.equal(misplaced("$arrayLoad[a;,;1]$arrayMap[$return[a];e;x]"), 1)
        assert.equal(misplaced("$awaitMessage[1;m;$return[true];10s]"), 0)
        // a filter rejects the message on anything else, the command goes on
        assert.equal(misplaced("$awaitMessage[1;m;$break;10s]"), 0)
        assert.equal(misplaced("$awaitComponent[1;2;true;$return[x];10s]"), 1)
        // a rest argument
        assert.equal(misplaced("$function[a;$return[x]]"), 0)
    })

    it("$break and $continue end only in the argument with the code, like anything in $try, $async and $setTimeout", () => {
        const misplaced = (code: string) => rulesIn(code).filter((rule) => rule === Rule.misplacedStatement).length

        assert.equal(misplaced("$loop[2;$break;i]"), 0)
        assert.equal(misplaced("$loop[$break;x]"), 1)
        assert.equal(misplaced("$while[1==1;$continue]"), 0)
        assert.equal(misplaced("$while[$break;x]"), 1)
        assert.equal(misplaced("$try[$break;x]"), 0)
        // the catch code's result goes up as it is
        assert.equal(misplaced("$try[x;$break]"), 1)
        assert.equal(misplaced("$async[$break $return[x]]"), 0)
        // they drop the result, or read only its value
        assert.equal(misplaced("$setTimeout[$break $return[x];1s]"), 0)
        assert.equal(misplaced("$arrayLoad[a;,;2,1]$arrayAdvancedSort[a;x;y;$return[1]]"), 0)
    })

    it("depend on ForgeScript's version, if known", () => {
        const messages = (code: string, version: string) =>
            new Linter(registry, {}, undefined, version).lint(code).map((problem) => problem.message)

        assert.match(messages("$#break", "1.4.0")[0], /with an error\)$/)
        assert.match(messages("$#break", "2.0.0")[0], /\(here it stops the command\)$/)
        assert.match(messages("$loop[2;$return[x]]", "2.1.0")[0], /local functions, \$function and callbacks/)
        assert.match(messages("$return[x]", "2.2.0")[0], /\$function, \$loop and callbacks/)
        assert.deepEqual(messages("$loop[2;$return[x]]", "2.2.0"), [])
        assert.deepEqual(messages("$loop[2;$return[x]]", "10.0.0"), [])
    })

    it("are hidden by the $# of the top-level function, not their own", () => {
        assert.match(lint("$if[a==a;$#break]")[0].message, /with an error\)$/)
        assert.match(lint("$#if[a==a;$break]")[0].message, /stops the command, ForgeScript before 2\.0\.0 also/)
    })

    it("count only where ForgeScript ends them", () => {
        for (const code of ["$scope[$break]", "$arrayLoad[a;,;1]$arrayForEach[a;e;$continue]", "$function[$break]"]) {
            assert.deepEqual(rulesIn(code), [Rule.misplacedStatement], code)
        }
        // a field past the last argument ends nothing
        assert.ok(rulesIn("$let[a;b;$break]").includes(Rule.misplacedStatement))
        for (const code of [
            "$loop[2;$if[1==1;$continue];i]",
            "$while[1==1;$scope[$break]]",
            "$arrayLoad[a;,;1]$arrayMap[a;e;$return[x]]",
            "$function[$return[x]]",
            "$try[$break;c] $async[$return[x]]",
            // a custom function may end them itself
            "$greet[$break]",
            "$c[$break]",
        ]) {
            assert.deepEqual(rulesIn(code), [], code)
        }
    })

    it("a custom function's top level ends $return", () => {
        const problems = new Linter(registry).lint("$return[x] $break", undefined, true)
        assert.deepEqual(
            problems.map((problem) => [problem.rule, problem.start]),
            [[Rule.misplacedStatement, 11]]
        )

        // without `type` or `data` it's no command
        const text = "client.functions.add({ name: 'f', code: '$return[x]' })"
        assert.deepEqual(checkScript(text, new Linter(registry), new Formatter(registry)).problems, [])
    })
})

describe("modifiers", () => {
    it("$! and $@[...] on functions returning their code's output warn", () => {
        const [problem] = lint("$!if[true;hi]")

        assert.equal(problem.rule, Rule.ignoredModifier)
        assert.equal(problem.severity, Severity.warning)
        assert.equal(problem.message, "$! does nothing on $if (it returns its code's output as it is)")
        assert.equal("$!if[true;hi]".slice(problem.start, problem.end), "$!")
        assert.match(lint("$@[,]switch[a;$case[a;x]]")[0].message, /^\$@\[,\] does nothing on \$switch \(/)
        assert.deepEqual(rulesIn("$#if[true;x] $!toUpperCase[x] $ifx[$if[false;x]$!else[y]]"), [])
    })

    it("in another order are errors, with the right one", () => {
        const [problem] = lint("$#!toUpperCase[a]")

        assert.equal(problem.rule, Rule.modifierOrder)
        assert.equal(problem.severity, Severity.error)
        assert.equal(
            problem.message,
            "$#!toUpperCase is printed as text (ForgeScript reads $!, $# and $@[...] only in this order, write $!#toUpperCase)"
        )
        assert.match(lint("$@[,]!toUpperCase[a]")[0].message, /write \$!@\[,\]toUpperCase\)$/)
        assert.match(lint("$!!ping")[0].message, /write \$!ping\)$/)
    })

    it("in another order on a glued name report both", () => {
        const problems = lint("$#!getUserVar[x] $#!pingms")

        assert.deepEqual(
            problems.map((problem) => problem.rule),
            [Rule.modifierOrder, Rule.unknownFunction, Rule.modifierOrder, Rule.gluedName]
        )
        // what forgescript reads, the extension isn't installed
        assert.match(problems[0].message, /^\$#!get is printed as text \(.* write \$!#get\)$/)
        assert.match(problems[2].message, /write \$!#ping\)$/)
    })

    it("$@[...] with $! warns: nothing is left to count", () => {
        for (const code of ["$!@[,]toUpperCase[a,b]", "$!#@[,]toUpperCase[a,b]"]) {
            const [problem, ...rest] = lint(code)

            assert.deepEqual(rest, [], code)
            assert.equal(problem.rule, Rule.ignoredModifier, code)
            assert.equal(problem.message, "$@[,] does nothing with $! ($! drops the output, there's nothing to count)")
            assert.equal(code.slice(problem.start, problem.end), "@[,]", code)
        }
    })

    it("an @[ without its ] and a name after it on its line is an error", () => {
        for (const code of ["$@[\n]toUpperCase[a]", "$@[,toUpperCase[a]"]) {
            assert.match(lint(code)[0].message, /^\$@\[\.\.\.\] is printed as text/, code)
        }
    })

    it("skip a $ before other text", () => {
        assert.deepEqual(rulesIn("Wow $! and $# $#@[,]toUpperCase[a]"), [])
    })

    it("in another order before an unknown name report the name", () => {
        assert.deepEqual(rulesIn("$#!sendMesage[hi]"), [Rule.unknownFunction])
        // a name that doesn't start with a letter
        const custom = new FunctionRegistry(registry.functions)
        custom.add(fromCustom({ name: "_x", code: "" }, "test"))
        assert.deepEqual(
            new Linter(custom).lint("$#!_x").map((problem) => problem.rule),
            [Rule.modifierOrder]
        )
    })

    it("$@[...] counts by everything up to the ] a function name follows", () => {
        assert.deepEqual(rulesIn("$@[a]b]ping"), [])
    })
})

describe("style", () => {
    it("deprecated functions warn", () => {
        // older forgescript has no deprecated functions: bring our own
        const old = { ...FunctionRegistry.loose("old", "test"), deprecated: true }
        assert.deepEqual(
            new Linter(new FunctionRegistry([old])).lint("$old").map((problem) => problem.rule),
            [Rule.deprecated]
        )
    })

    it("names in another case are info, --fix fixes them", () => {
        const [problem] = lint("$AUTHORID")

        assert.equal(problem.rule, Rule.functionCase)
        assert.equal(problem.severity, Severity.info)
        assert.equal(problem.message, "Write $authorID, not $AUTHORID")
    })
})

describe("$c[forgelint-...]", () => {
    it("disable-next-line, for some rules or all", () => {
        const code = "$c[forgelint-disable-next-line unknown-function]\n$fooBar $get\n$bazQux"
        assert.deepEqual(rulesIn(code), [Rule.missingBrackets, Rule.unknownFunction])
        assert.deepEqual(rulesIn("$c[forgelint-disable-next-line]\n$fooBar $get"), [])
    })

    it("disable-line", () => {
        assert.equal(lint("$fooBar $c[forgelint-disable-line]\n$bazQux")[0].line, 2)
    })

    it("disable and enable a stretch", () => {
        const problems = lint("$c[forgelint-disable]$fooBar\n$bazQux$c[forgelint-enable] $quxFoo")
        assert.deepEqual(
            problems.map((problem) => problem.message.split(" (")[0]),
            ["Unknown function with name $quxFoo"]
        )
    })
})

describe("extensions", () => {
    it("replacing a function of ForgeScript turns off the rules about what it does", () => {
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

describe("rules", () => {
    it("can be turned off or changed", () => {
        assert.deepEqual(rulesIn("$fooBar", { "unknown-function": "off" }), [])
        assert.equal(lint("$fooBar", { "unknown-function": "warning" })[0].severity, Severity.warning)
    })

    it("refuse unknown names and settings", () => {
        assert.throws(() => new Linter(registry, { nope: "off" } as never), /Unknown rule with name nope/)
        assert.throws(
            () => new Linter(registry, { "unknown-function": "warn" } as never),
            /must be one of .* \(got "warn"\)/
        )
    })

    it("give 1-based lines and columns", () => {
        const [problem] = lint("Hi\n  $fooBar")
        assert.deepEqual([problem.line, problem.column, problem.start], [2, 3, 5])
    })
})

describe("messageCreate commands a message runs together", () => {
    const duplicate = (version: string, command: ICommandName, ...others: ICommandName[]) =>
        new Linter(registry, {}, undefined, version).lintDuplicate(command, [command, ...others])?.message ?? null
    const named = (name: string, aliases: string[] = [], caseInsensitive?: boolean) => ({
        name,
        aliases,
        caseInsensitive,
    })

    it("share a name or an alias", () => {
        assert.equal(
            duplicate("2.0.0", named("ping"), named("pong", ["ping"])),
            "Another messageCreate command answers to ping too (a message runs all of them)"
        )
        assert.equal(duplicate("2.0.0", named("ping"), named("pong")), null)
    })

    it("ignore case since ForgeScript 2.7.0, unless nameCaseInsensitive is false on both", () => {
        assert.equal(duplicate("2.6.0", named("Ping"), named("ping")), null)
        assert.match(duplicate("2.7.0", named("Ping"), named("ping"))!, /answers to Ping too/)
        assert.match(duplicate("2.7", named("Ping"), named("ping"))!, /answers to Ping too/)
        assert.match(duplicate("2.7.0", named("Ping", [], false), named("ping"))!, /answers to Ping too/)
        assert.equal(duplicate("2.7.0", named("Ping", [], false), named("ping", [], false)), null)
    })

    it("say the same with more of them", () => {
        assert.equal(
            duplicate("2.0.0", named("ping"), named("ping"), named("p", ["ping"])),
            "Another messageCreate command answers to ping too (a message runs all of them)"
        )
    })
})
