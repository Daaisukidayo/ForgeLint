"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_test_1 = require("node:test");
const __1 = require("..");
const harness_1 = require("./support/harness");
(0, node_test_1.describe)("unknown functions", () => {
    (0, node_test_1.it)("are errors, with the closest name", () => {
        const [problem] = (0, harness_1.lint)("$sendMesage[$channelID;hi]");
        strict_1.default.equal(problem.rule, __1.Rule.unknownFunction);
        strict_1.default.equal(problem.severity, __1.Severity.error);
        strict_1.default.equal(problem.message, "Unknown function with name $sendMesage (did you mean $sendMessage?)");
        strict_1.default.deepEqual([problem.start, problem.end], [0, 11]);
    });
    (0, node_test_1.it)("say how ForgeScript reads them, and hint at a missing extension", () => {
        strict_1.default.deepEqual((0, harness_1.rulesIn)("$getUserVar[coins]"), [__1.Rule.unknownFunction]);
        strict_1.default.match((0, harness_1.lint)("$getUserVar[coins]")[0].message, /reads it as \$get followed by "UserVar", is the extension that adds it installed\?\)$/);
    });
    (0, node_test_1.it)("glued to text ForgeScript runs anyway are a warning", () => {
        const [problem] = (0, harness_1.lint)("Took $pingms");
        strict_1.default.equal(problem.rule, __1.Rule.gluedName);
        strict_1.default.equal(problem.severity, __1.Severity.warning);
        strict_1.default.equal(problem.message.split(" (")[0], '$pingms reads as $ping followed by "ms"');
    });
    (0, node_test_1.it)("skip escaped $ and prices, and don't guess short names", () => {
        strict_1.default.deepEqual((0, harness_1.rulesIn)("Costs $5, \\$sendMesage stays text"), []);
        strict_1.default.equal((0, harness_1.lint)("$qz")[0].message, "Unknown function with name $qz (is the extension that adds it installed?)");
    });
    (0, node_test_1.it)("don't include known ones: natives, aliases and custom functions", () => {
        strict_1.default.deepEqual((0, harness_1.rulesIn)("$authorID $!#authorID $@[,]authorID $greet[you]"), []);
    });
});
(0, node_test_1.describe)("argument counts", () => {
    (0, node_test_1.it)("too many: ForgeScript won't compile it", () => {
        const [problem] = (0, harness_1.lint)("$get[a;b]", { "undefined-variable": "off" });
        strict_1.default.equal(problem.rule, __1.Rule.tooManyArguments);
        strict_1.default.equal(problem.message, "Function $get takes at most 1 argument, got 2 (usage: $get[key])");
        strict_1.default.equal("$get[a;b]".slice(problem.start, problem.end), ";b");
    });
    (0, node_test_1.it)("too few", () => {
        strict_1.default.equal((0, harness_1.lint)("$addField[Coins]")[0].message, "Function $addField needs at least 2 arguments, got 1 (usage: $addField[name;value;inline?;index?])");
    });
    (0, node_test_1.it)("count custom functions' params", () => {
        strict_1.default.deepEqual((0, harness_1.rulesIn)("$greet[a;b]"), [__1.Rule.tooManyArguments]);
        strict_1.default.deepEqual((0, harness_1.rulesIn)("$greet"), [__1.Rule.missingBrackets]);
    });
    (0, node_test_1.it)("let rest arguments take any number", () => {
        strict_1.default.deepEqual((0, harness_1.rulesIn)("$env[a;b;c;d]"), []);
    });
    (0, node_test_1.it)("skip functions whose arguments are unknown", () => {
        const linter = new __1.Linter(new __1.FunctionRegistry([__1.FunctionRegistry.loose("runtime", "test")]));
        strict_1.default.deepEqual(linter.lint("$runtime[a;b;c] $runtime"), []);
    });
});
(0, node_test_1.describe)("brackets", () => {
    (0, node_test_1.it)("missing", () => {
        strict_1.default.equal((0, harness_1.lint)("$get")[0].message, "Function $get requires brackets (usage: $get[key])");
    });
    (0, node_test_1.it)("missing on a function with unknown arguments", () => {
        const linter = new __1.Linter(new __1.FunctionRegistry([__1.FunctionRegistry.loose("isOneOf", "test", true)]));
        strict_1.default.equal(linter.lint("$isOneOf")[0].message, "Function $isOneOf requires brackets (usage: $isOneOf[...args])");
    });
    (0, node_test_1.it)("after a function that takes none are text", () => {
        const [problem] = (0, harness_1.lint)("$ping[x]");
        strict_1.default.equal(problem.rule, __1.Rule.unexpectedBrackets);
        strict_1.default.equal(problem.severity, __1.Severity.warning);
    });
    (0, node_test_1.it)("unclosed, at the function", () => {
        const [problem] = (0, harness_1.lint)("Hi\n$if[$get[x]==1;yes");
        strict_1.default.equal(problem.rule, __1.Rule.unclosedBracket);
        strict_1.default.deepEqual([problem.line, problem.column], [2, 1]);
    });
    (0, node_test_1.it)("a ] meant for text closes the function", () => {
        strict_1.default.deepEqual((0, harness_1.rulesIn)("$description[[Docs](https://x.y)]"), [__1.Rule.unescapedBracket, __1.Rule.strayBracket]);
    });
    (0, node_test_1.it)("an escaped ] closes a text [", () => {
        strict_1.default.deepEqual((0, harness_1.rulesIn)("$description[[Docs\\](https://x.y)]"), []);
        strict_1.default.deepEqual((0, harness_1.rulesIn)("[1] and [2]"), []);
    });
    (0, node_test_1.it)("a top-level ] closing nothing is stray", () => {
        const [problem] = (0, harness_1.lint)("Done]");
        strict_1.default.equal(problem.rule, __1.Rule.strayBracket);
        strict_1.default.equal(problem.column, 5);
        // plain code, like $lintCode gets: 1 `\`
        strict_1.default.ok(problem.message.endsWith("escape it: \\])"));
    });
});
(0, node_test_1.describe)("argument values", () => {
    (0, node_test_1.it)("check plain numbers, booleans and enums", () => {
        strict_1.default.equal((0, harness_1.lint)("$round[abc]")[0].message, 'Argument "number" of $round must be a number (got "abc")');
        strict_1.default.equal((0, harness_1.lint)("$addField[a;b;maybe]")[0].message, 'Argument "inline" of $addField must be true or false (got "maybe")');
        strict_1.default.match((0, harness_1.lint)("$addButton[id;label;Big]")[0].message, /^Argument "style" of \$addButton must be one of Primary, /);
        strict_1.default.equal((0, harness_1.lint)("$sendMessage[]")[0].message, 'Argument "channel ID" of $sendMessage is required but empty');
    });
    (0, node_test_1.it)("check times like ForgeScript's TimeParser", () => {
        // older forgescript has no Time argument in every version: bring our own
        const wait = (0, __1.fromMetadata)({ name: "$wait", brackets: true, unwrap: true, args: [{ name: "duration", type: "Time", required: true }] }, "test");
        const linter = new __1.Linter(new __1.FunctionRegistry([wait]));
        strict_1.default.equal(linter.lint("$wait[1 hour]")[0].message, 'Argument "duration" of $wait must be a time, e.g. 10s, 5m or 1h30m (got "1 hour")');
        for (const time of ["1H", "1ms", "1.5h", "-5s", "h"])
            strict_1.default.equal(linter.lint(`$wait[${time}]`).length, 1, time);
        for (const time of ["10", "1.5", "1h30m", "1h30", "2w", "1M", "1y"])
            strict_1.default.deepEqual(linter.lint(`$wait[${time}]`), [], time);
    });
    (0, node_test_1.it)("skip what isn't plain text, empty optional arguments and functions reading their own", () => {
        strict_1.default.deepEqual((0, harness_1.rulesIn)("$let[x;1] $round[$get[x]] $addField[a;b;] $if[maybe==1;x]"), []);
    });
});
(0, node_test_1.describe)("variables", () => {
    (0, node_test_1.it)("set and never read warn, once, at the name", () => {
        const code = "$let[coins;1] $let[coins;2]";
        const [problem, ...rest] = (0, harness_1.lint)(code);
        strict_1.default.deepEqual(rest, []);
        strict_1.default.equal(problem.rule, __1.Rule.unusedVariable);
        strict_1.default.equal(problem.severity, __1.Severity.warning);
        strict_1.default.equal(problem.message, "Variable coins is set but never read");
        strict_1.default.equal(code.slice(problem.start, problem.end), "coins");
    });
    (0, node_test_1.it)("are read by $get, $has, $letSum and the like, case-sensitively", () => {
        strict_1.default.deepEqual((0, harness_1.rulesIn)("$let[a;1] $get[a] $let[b;1] $has[b] $let[c;1] $letSub[c;1]"), []);
        strict_1.default.match((0, harness_1.lint)("$let[coins;1] $get[Coins]")[0].message, / \(Coins is another one, names are case-sensitive\)$/);
    });
    (0, node_test_1.it)("skip code that could read them unseen, and names built in code", () => {
        // any name, a custom function, code from a value, a name of its own
        for (const code of [
            "$let[a;1] $let[b;a] $get[$get[b]]",
            "$let[a;1] $greet[x]",
            "$let[a;1] $eval[x]",
            "$let[$get[b];1]",
        ]) {
            strict_1.default.deepEqual((0, harness_1.rulesIn)(code), [], code);
        }
    });
    (0, node_test_1.it)("skip a file's code with ${...}: it may set or read any of them", () => {
        for (const text of [
            "module.exports = { code: `${init}$get[user]` }",
            "module.exports = { code: `$let[user;1]${use}` }",
        ]) {
            strict_1.default.deepEqual((0, __1.checkScript)(text, new __1.Linter(harness_1.registry), new __1.Formatter(harness_1.registry)).problems, [], text);
        }
    });
    (0, node_test_1.it)("touching a ${...} become one warning on it", () => {
        const problems = (text, rules = {}) => (0, __1.checkScript)(text, new __1.Linter(harness_1.registry, rules), new __1.Formatter(harness_1.registry)).problems.map((problem) => [
            problem.rule,
            text.slice(problem.start, problem.end),
        ]);
        // the value could hold the brackets, or close the ones before it
        strict_1.default.deepEqual(problems("module.exports = { code: `$get${x}` }"), [[__1.Rule.interpolatedCode, "${x}"]]);
        strict_1.default.deepEqual(problems("module.exports = { code: `$title[${x} $nope` }"), [
            [__1.Rule.interpolatedCode, "${x}"],
            [__1.Rule.unknownFunction, "$nope"],
        ]);
        strict_1.default.equal((0, harness_1.lint)("$get" + String.fromCharCode(0xfffc))[0].message, "ForgeLint can't point at problems in code built with ${...}");
        // off: the problems stay hidden
        strict_1.default.deepEqual(problems("module.exports = { code: `$get${x}` }", { "interpolated-code": "off" }), []);
        // right after it is no longer it
        strict_1.default.deepEqual(problems("module.exports = { code: `${x}$sendMesage[hi]` }"), [
            [__1.Rule.unknownFunction, "$sendMesage"],
        ]);
    });
    (0, node_test_1.it)("in a command with a ...spread aren't a custom function's: it may hold the type", () => {
        const text = "module.exports = { ...base, name: 'p', code: '$return[x]' }";
        strict_1.default.deepEqual((0, __1.checkScript)(text, new __1.Linter(harness_1.registry), new __1.Formatter(harness_1.registry)).problems.map((problem) => problem.rule), [__1.Rule.misplacedStatement]);
    });
    (0, node_test_1.it)("don't count what $c comments out", () => {
        strict_1.default.deepEqual((0, harness_1.rulesIn)("$let[a;1] $c[$get[a]]"), [__1.Rule.unusedVariable]);
        strict_1.default.deepEqual((0, harness_1.rulesIn)("$c[$let[a;1]]"), []);
    });
    (0, node_test_1.it)("read and never set warn, once, at the name", () => {
        const code = "Hi $get[name], $get[name]";
        const [problem, ...rest] = (0, harness_1.lint)(code);
        strict_1.default.deepEqual(rest, []);
        strict_1.default.equal(problem.rule, __1.Rule.undefinedVariable);
        strict_1.default.equal(problem.severity, __1.Severity.warning);
        strict_1.default.equal(problem.message, "Variable name is never set ($get returns nothing)");
        strict_1.default.equal(code.slice(problem.start, problem.end), "name");
    });
    (0, node_test_1.it)("read and never set hint at $env and case", () => {
        strict_1.default.equal((0, harness_1.lint)("$loop[3;$get[i];i]")[0].message, "Variable i is never set ($get returns nothing, $loop stores it for $env[i])");
        strict_1.default.match((0, harness_1.lint)("$let[Coins;1] $get[coins]")[1].message, /, Coins is set, names are case-sensitive\)$/);
    });
    (0, node_test_1.it)("hint at $env only for the argument naming the variable", () => {
        for (const code of ["$arrayLoad[items;,;coins]$get[coins]", "$textSplit[coins;,]$get[coins]"]) {
            strict_1.default.equal((0, harness_1.lint)(code)[0].message, "Variable coins is never set ($get returns nothing)", code);
        }
    });
    (0, node_test_1.it)("are set by $let, $letSum and the like, or by code that could set them unseen", () => {
        for (const code of [
            "$letSum[n;1] $get[n]",
            "$let[$get[b];1] $get[a]",
            "$get[a] $eval[x]",
            "$djsEval[x] $get[a]",
            "$has[a]",
        ]) {
            strict_1.default.ok(!(0, harness_1.rulesIn)(code).includes(__1.Rule.undefinedVariable), code);
        }
    });
    (0, node_test_1.it)("in local functions are the code's, their params are in $env", () => {
        // $localFunction is forgescript 2.3.0+, older ones get these
        const local = new __1.FunctionRegistry(harness_1.registry.functions);
        local.add((0, __1.fromMetadata)({
            name: "$localFunction",
            aliases: ["$fn"],
            brackets: true,
            args: [
                { name: "name", type: "String", required: true },
                { name: "code", type: "String", required: true },
                { name: "params", type: "String", rest: true },
            ],
        }, "ForgeScript"));
        local.add((0, __1.fromMetadata)({
            name: "$callLocalFunction",
            brackets: true,
            unwrap: true,
            args: [
                { name: "name", type: "String", required: true },
                { name: "args", type: "String", rest: true },
            ],
        }, "ForgeScript"));
        const messages = (code) => new __1.Linter(local).lint(code).map((problem) => problem.message);
        strict_1.default.deepEqual(messages("$fn[g;$let[x;1]]$callLocalFunction[g]$get[x]"), []);
        strict_1.default.deepEqual(messages("$fn[p;$get[who];who]$callLocalFunction[p;Bob]"), [
            "Variable who is never set ($get returns nothing, $fn stores it for $env[who])",
        ]);
    });
    (0, node_test_1.it)("in custom functions may come from the caller", () => {
        const text = "module.exports = [{ type: 'messageCreate', code: '$get[x]' }, { name: 'f', params: [], code: '$get[x]' }]";
        const { problems } = (0, __1.checkScript)(text, new __1.Linter(harness_1.registry), new __1.Formatter(harness_1.registry));
        strict_1.default.deepEqual(problems.map((problem) => [problem.rule, problem.start]), [[__1.Rule.undefinedVariable, text.indexOf("$get[x]") + 5]]);
        strict_1.default.deepEqual(new __1.Linter(harness_1.registry).lint("$get[x]", undefined, true), []);
    });
    (0, node_test_1.it)("around a custom function with its code count what it reads, its own calls' too", () => {
        const custom = new __1.FunctionRegistry(harness_1.registry.functions);
        for (const [name, code] of [
            ["reader", "$get[coins]"],
            ["outer", "$reader $let[own;1]"],
            ["again", "$get[gems] $again"],
            ["anyName", "$get[$get[k]]"],
        ]) {
            custom.add((0, __1.fromCustom)({ name, code }, "test"));
        }
        const rules = (code) => new __1.Linter(custom).lint(code).map((problem) => [problem.rule, problem.message]);
        strict_1.default.deepEqual(rules("$let[coins;1] $let[other;1] $outer"), [
            [__1.Rule.unusedVariable, "Variable other is set but never read"],
        ]);
        strict_1.default.deepEqual(rules("$let[gems;1] $again"), []);
        strict_1.default.deepEqual(rules("$let[coins;1] $anyName"), []);
        // its `$let` stays in its copy of the variables
        strict_1.default.deepEqual(rules("$outer $get[own]"), [
            [__1.Rule.undefinedVariable, "Variable own is never set ($get returns nothing)"],
        ]);
        // without its code it could do anything
        strict_1.default.deepEqual(rules("$greet[x] $get[own]"), []);
    });
    (0, node_test_1.it)("read through calling each other: in a cycle, and many times over", () => {
        const custom = new __1.FunctionRegistry(harness_1.registry.functions);
        custom.add((0, __1.fromCustom)({ name: "tick", code: "$get[x] $tock" }, "test"));
        custom.add((0, __1.fromCustom)({ name: "tock", code: "$get[y] $tick" }, "test"));
        // each calls the next two: 2^30 calls without remembering what each one reads
        for (let i = 0; i < 30; i++)
            custom.add((0, __1.fromCustom)({ name: `f${i}`, code: `$f${i + 1} $f${i + 2}` }, "test"));
        custom.add((0, __1.fromCustom)({ name: "f30", code: "$get[a]" }, "test"));
        custom.add((0, __1.fromCustom)({ name: "f31", code: "" }, "test"));
        const linter = new __1.Linter(custom);
        strict_1.default.deepEqual(linter.lint("$let[x;1] $let[y;1] $tick"), []);
        // $tock was read inside the cycle above: it still reads both
        strict_1.default.deepEqual(linter.lint("$let[x;1] $let[y;1] $tock"), []);
        strict_1.default.deepEqual(linter.lint("$let[a;1] $f0"), []);
    });
    (0, node_test_1.it)("read what a custom function reads now, after it was replaced", () => {
        const custom = new __1.FunctionRegistry(harness_1.registry.functions);
        custom.add((0, __1.fromCustom)({ name: "inner", code: "$get[x]" }, "test"));
        custom.add((0, __1.fromCustom)({ name: "outer", code: "$inner" }, "test"));
        const linter = new __1.Linter(custom);
        strict_1.default.deepEqual(linter.lint("$let[x;1] $outer"), []);
        custom.add((0, __1.fromCustom)({ name: "inner", code: "" }, "test"), true);
        strict_1.default.deepEqual(linter.lint("$let[x;1] $outer").map((problem) => problem.rule), [__1.Rule.unusedVariable]);
    });
});
(0, node_test_1.describe)("conditions", () => {
    (0, node_test_1.it)("never true or never false are errors, at what's wrong", () => {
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
            const code = `$if[${condition};x]`;
            const [problem, ...rest] = (0, harness_1.lint)(code);
            strict_1.default.deepEqual(rest, [], code);
            strict_1.default.equal(problem.rule, __1.Rule.invalidCondition, code);
            strict_1.default.equal(problem.severity, __1.Severity.error);
            strict_1.default.equal(problem.message, message);
            strict_1.default.equal(code.slice(problem.start, problem.end), at, code);
        }
    });
    (0, node_test_1.it)("with spaces that == compares warn, at each run", () => {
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
    (0, node_test_1.it)("skip what ForgeScript reads fine: numbers with spaces, escapes, functions, true and false", () => {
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
            strict_1.default.deepEqual((0, harness_1.rulesIn)(code), [], code);
        }
    });
    (0, node_test_1.it)("empty is an error only where the condition is required", () => {
        for (const condition of ["", "  "]) {
            const [problem] = (0, harness_1.lint)(`$onlyIf[${condition};no]`);
            strict_1.default.equal(problem.rule, __1.Rule.invalidCondition);
            strict_1.default.equal(problem.message, `A condition without an operator must be exactly "true" to pass (got ${JSON.stringify(condition)})`);
        }
        // the condition of $if is optional
        strict_1.default.deepEqual((0, harness_1.rulesIn)("$if[;x]"), []);
        strict_1.default.deepEqual((0, harness_1.rulesIn)("$if[  ;x]"), [__1.Rule.conditionSpaces]);
    });
    (0, node_test_1.it)("in every condition argument", () => {
        strict_1.default.deepEqual((0, harness_1.rulesIn)("$and[1==1;a=b] $onlyIf[1 == 1;no]"), [
            __1.Rule.invalidCondition,
            __1.Rule.conditionSpaces,
            __1.Rule.conditionSpaces,
        ]);
    });
});
(0, node_test_1.describe)("$else and $elseIf", () => {
    (0, node_test_1.it)("outside $ifx are errors", () => {
        const [problem] = (0, harness_1.lint)("$if[false;a]$else[b]");
        strict_1.default.equal(problem.rule, __1.Rule.misplacedElse);
        strict_1.default.equal(problem.severity, __1.Severity.error);
        strict_1.default.equal(problem.message, "$else outside $ifx always runs (use the third argument of $if, or $ifx[$if[...]$else[...]])");
        strict_1.default.match((0, harness_1.lint)("$elseIf[true;c]")[0].message, /^\$elseIf outside \$ifx runs on its own/);
    });
    (0, node_test_1.it)("count only right in the first field of $ifx", () => {
        strict_1.default.deepEqual((0, harness_1.rulesIn)("$ifx[$if[false;a]$elseIf[true;c]$else[b]]"), []);
        strict_1.default.deepEqual((0, harness_1.rulesIn)("$ifx[$if[false;$else[b]]]"), [__1.Rule.misplacedElse]);
    });
});
(0, node_test_1.describe)("$stop", () => {
    (0, node_test_1.it)("code after it in the same field warns, from the first to the last that runs", () => {
        const code = "$onlyIf[1==1;x]\n$stop\n$sendMessage[$channelID;hi] $c[why]\n";
        const [problem, ...rest] = (0, harness_1.lint)(code);
        strict_1.default.deepEqual(rest, []);
        strict_1.default.equal(problem.rule, __1.Rule.unreachableCode);
        strict_1.default.equal(problem.severity, __1.Severity.warning);
        strict_1.default.equal(problem.message, "Code after $stop never runs");
        strict_1.default.equal(code.slice(problem.start, problem.end), "$sendMessage[$channelID;hi]");
    });
    (0, node_test_1.it)("in a field, up to its end", () => {
        const code = "$if[1==1;no$stop more;yes]after";
        const [problem] = (0, harness_1.lint)(code);
        strict_1.default.equal(code.slice(problem.start, problem.end), "more");
    });
    (0, node_test_1.it)("skip spaces and $c after it, and a $stop in $c", () => {
        strict_1.default.deepEqual((0, harness_1.rulesIn)("$stop\n  $c[note]\n"), []);
        strict_1.default.deepEqual((0, harness_1.rulesIn)("$c[$stop more]"), []);
    });
});
(0, node_test_1.describe)("$break, $continue and $return", () => {
    (0, node_test_1.it)("where nothing ends them are errors", () => {
        const [problem] = (0, harness_1.lint)("Hi $break");
        strict_1.default.equal(problem.rule, __1.Rule.misplacedStatement);
        strict_1.default.equal(problem.severity, __1.Severity.error);
        strict_1.default.equal(problem.message, "$break works only in $loop and $while (here it stops the command with an error)");
        strict_1.default.match((0, harness_1.lint)("$return[x]")[0].message, / \(here it stops the command with an error, to end the command use \$stop\)$/);
        strict_1.default.match((0, harness_1.lint)("$#continue")[0].message, / \(here it stops the command, ForgeScript before 2\.0\.0 also/);
    });
    (0, node_test_1.it)("$return ends only in the argument with the code", () => {
        const misplaced = (code) => (0, harness_1.rulesIn)(code).filter((rule) => rule === __1.Rule.misplacedStatement).length;
        strict_1.default.equal(misplaced("$arrayLoad[a;,;1]$arrayMap[a;e;$return[x]]"), 0);
        strict_1.default.equal(misplaced("$arrayLoad[a;,;1]$arrayMap[$return[a];e;x]"), 1);
        strict_1.default.equal(misplaced("$awaitMessage[1;m;$return[true];10s]"), 0);
        // a filter rejects the message on anything else, the command goes on
        strict_1.default.equal(misplaced("$awaitMessage[1;m;$break;10s]"), 0);
        strict_1.default.equal(misplaced("$awaitComponent[1;2;true;$return[x];10s]"), 1);
        // a rest argument
        strict_1.default.equal(misplaced("$function[a;$return[x]]"), 0);
    });
    (0, node_test_1.it)("$break and $continue end only in the argument with the code, like anything in $try, $async and $setTimeout", () => {
        const misplaced = (code) => (0, harness_1.rulesIn)(code).filter((rule) => rule === __1.Rule.misplacedStatement).length;
        strict_1.default.equal(misplaced("$loop[2;$break;i]"), 0);
        strict_1.default.equal(misplaced("$loop[$break;x]"), 1);
        strict_1.default.equal(misplaced("$while[1==1;$continue]"), 0);
        strict_1.default.equal(misplaced("$while[$break;x]"), 1);
        strict_1.default.equal(misplaced("$try[$break;x]"), 0);
        // the catch code's result goes up as it is
        strict_1.default.equal(misplaced("$try[x;$break]"), 1);
        strict_1.default.equal(misplaced("$async[$break $return[x]]"), 0);
        // they drop the result, or read only its value
        strict_1.default.equal(misplaced("$setTimeout[$break $return[x];1s]"), 0);
        strict_1.default.equal(misplaced("$arrayLoad[a;,;2,1]$arrayAdvancedSort[a;x;y;$return[1]]"), 0);
    });
    (0, node_test_1.it)("depend on ForgeScript's version, if known", () => {
        const messages = (code, version) => new __1.Linter(harness_1.registry, {}, undefined, version).lint(code).map((problem) => problem.message);
        strict_1.default.match(messages("$#break", "1.4.0")[0], /with an error\)$/);
        strict_1.default.match(messages("$#break", "2.0.0")[0], /\(here it stops the command\)$/);
        strict_1.default.match(messages("$loop[2;$return[x]]", "2.1.0")[0], /local functions, \$function and callbacks/);
        strict_1.default.match(messages("$return[x]", "2.2.0")[0], /\$function, \$loop and callbacks/);
        strict_1.default.deepEqual(messages("$loop[2;$return[x]]", "2.2.0"), []);
        strict_1.default.deepEqual(messages("$loop[2;$return[x]]", "10.0.0"), []);
    });
    (0, node_test_1.it)("are hidden by the $# of the top-level function, not their own", () => {
        strict_1.default.match((0, harness_1.lint)("$if[a==a;$#break]")[0].message, /with an error\)$/);
        strict_1.default.match((0, harness_1.lint)("$#if[a==a;$break]")[0].message, /stops the command, ForgeScript before 2\.0\.0 also/);
    });
    (0, node_test_1.it)("count only where ForgeScript ends them", () => {
        for (const code of ["$scope[$break]", "$arrayLoad[a;,;1]$arrayForEach[a;e;$continue]", "$function[$break]"]) {
            strict_1.default.deepEqual((0, harness_1.rulesIn)(code), [__1.Rule.misplacedStatement], code);
        }
        // a field past the last argument ends nothing
        strict_1.default.ok((0, harness_1.rulesIn)("$let[a;b;$break]").includes(__1.Rule.misplacedStatement));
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
            strict_1.default.deepEqual((0, harness_1.rulesIn)(code), [], code);
        }
    });
    (0, node_test_1.it)("a custom function's top level ends $return", () => {
        const problems = new __1.Linter(harness_1.registry).lint("$return[x] $break", undefined, true);
        strict_1.default.deepEqual(problems.map((problem) => [problem.rule, problem.start]), [[__1.Rule.misplacedStatement, 11]]);
        // without `type` or `data` it's no command
        const text = "client.functions.add({ name: 'f', code: '$return[x]' })";
        strict_1.default.deepEqual((0, __1.checkScript)(text, new __1.Linter(harness_1.registry), new __1.Formatter(harness_1.registry)).problems, []);
    });
});
(0, node_test_1.describe)("modifiers", () => {
    (0, node_test_1.it)("$! and $@[...] on functions returning their code's output warn", () => {
        const [problem] = (0, harness_1.lint)("$!if[true;hi]");
        strict_1.default.equal(problem.rule, __1.Rule.ignoredModifier);
        strict_1.default.equal(problem.severity, __1.Severity.warning);
        strict_1.default.equal(problem.message, "$! does nothing on $if (it returns its code's output as it is)");
        strict_1.default.equal("$!if[true;hi]".slice(problem.start, problem.end), "$!");
        strict_1.default.match((0, harness_1.lint)("$@[,]switch[a;$case[a;x]]")[0].message, /^\$@\[,\] does nothing on \$switch \(/);
        strict_1.default.deepEqual((0, harness_1.rulesIn)("$#if[true;x] $!toUpperCase[x] $ifx[$if[false;x]$!else[y]]"), []);
    });
    (0, node_test_1.it)("in another order are errors, with the right one", () => {
        const [problem] = (0, harness_1.lint)("$#!toUpperCase[a]");
        strict_1.default.equal(problem.rule, __1.Rule.modifierOrder);
        strict_1.default.equal(problem.severity, __1.Severity.error);
        strict_1.default.equal(problem.message, "$#!toUpperCase is printed as text (ForgeScript reads $!, $# and $@[...] only in this order, write $!#toUpperCase)");
        strict_1.default.match((0, harness_1.lint)("$@[,]!toUpperCase[a]")[0].message, /write \$!@\[,\]toUpperCase\)$/);
        strict_1.default.match((0, harness_1.lint)("$!!ping")[0].message, /write \$!ping\)$/);
    });
    (0, node_test_1.it)("in another order on a glued name report both", () => {
        const problems = (0, harness_1.lint)("$#!getUserVar[x] $#!pingms");
        strict_1.default.deepEqual(problems.map((problem) => problem.rule), [__1.Rule.modifierOrder, __1.Rule.unknownFunction, __1.Rule.modifierOrder, __1.Rule.gluedName]);
        // what forgescript reads, the extension isn't installed
        strict_1.default.match(problems[0].message, /^\$#!get is printed as text \(.* write \$!#get\)$/);
        strict_1.default.match(problems[2].message, /write \$!#ping\)$/);
    });
    (0, node_test_1.it)("$@[...] with $! warns: nothing is left to count", () => {
        for (const code of ["$!@[,]toUpperCase[a,b]", "$!#@[,]toUpperCase[a,b]"]) {
            const [problem, ...rest] = (0, harness_1.lint)(code);
            strict_1.default.deepEqual(rest, [], code);
            strict_1.default.equal(problem.rule, __1.Rule.ignoredModifier, code);
            strict_1.default.equal(problem.message, "$@[,] does nothing with $! ($! drops the output, there's nothing to count)");
            strict_1.default.equal(code.slice(problem.start, problem.end), "@[,]", code);
        }
    });
    (0, node_test_1.it)("an @[ without its ] and a name after it on its line is an error", () => {
        for (const code of ["$@[\n]toUpperCase[a]", "$@[,toUpperCase[a]"]) {
            strict_1.default.match((0, harness_1.lint)(code)[0].message, /^\$@\[\.\.\.\] is printed as text/, code);
        }
    });
    (0, node_test_1.it)("skip a $ before other text", () => {
        strict_1.default.deepEqual((0, harness_1.rulesIn)("Wow $! and $# $#@[,]toUpperCase[a]"), []);
    });
    (0, node_test_1.it)("in another order before an unknown name report the name", () => {
        strict_1.default.deepEqual((0, harness_1.rulesIn)("$#!sendMesage[hi]"), [__1.Rule.unknownFunction]);
        // a name that doesn't start with a letter
        const custom = new __1.FunctionRegistry(harness_1.registry.functions);
        custom.add((0, __1.fromCustom)({ name: "_x", code: "" }, "test"));
        strict_1.default.deepEqual(new __1.Linter(custom).lint("$#!_x").map((problem) => problem.rule), [__1.Rule.modifierOrder]);
    });
    (0, node_test_1.it)("$@[...] counts by everything up to the ] a function name follows", () => {
        strict_1.default.deepEqual((0, harness_1.rulesIn)("$@[a]b]ping"), []);
    });
});
(0, node_test_1.describe)("style", () => {
    (0, node_test_1.it)("deprecated functions warn", () => {
        // older forgescript has no deprecated functions: bring our own
        const old = { ...__1.FunctionRegistry.loose("old", "test"), deprecated: true };
        strict_1.default.deepEqual(new __1.Linter(new __1.FunctionRegistry([old])).lint("$old").map((problem) => problem.rule), [__1.Rule.deprecated]);
    });
    (0, node_test_1.it)("names in another case are info, --fix fixes them", () => {
        const [problem] = (0, harness_1.lint)("$AUTHORID");
        strict_1.default.equal(problem.rule, __1.Rule.functionCase);
        strict_1.default.equal(problem.severity, __1.Severity.info);
        strict_1.default.equal(problem.message, "Write $authorID, not $AUTHORID");
    });
});
(0, node_test_1.describe)("$c[forgelint-...]", () => {
    (0, node_test_1.it)("disable-next-line, for some rules or all", () => {
        const code = "$c[forgelint-disable-next-line unknown-function]\n$fooBar $get\n$bazQux";
        strict_1.default.deepEqual((0, harness_1.rulesIn)(code), [__1.Rule.missingBrackets, __1.Rule.unknownFunction]);
        strict_1.default.deepEqual((0, harness_1.rulesIn)("$c[forgelint-disable-next-line]\n$fooBar $get"), []);
    });
    (0, node_test_1.it)("disable-line", () => {
        strict_1.default.equal((0, harness_1.lint)("$fooBar $c[forgelint-disable-line]\n$bazQux")[0].line, 2);
    });
    (0, node_test_1.it)("disable and enable a stretch", () => {
        const problems = (0, harness_1.lint)("$c[forgelint-disable]$fooBar\n$bazQux$c[forgelint-enable] $quxFoo");
        strict_1.default.deepEqual(problems.map((problem) => problem.message.split(" (")[0]), ["Unknown function with name $quxFoo"]);
    });
});
(0, node_test_1.describe)("extensions", () => {
    (0, node_test_1.it)("replacing a function of ForgeScript turns off the rules about what it does", () => {
        const lintWith = (replaced, code) => {
            const functions = new __1.FunctionRegistry(harness_1.registry.functions);
            functions.add({ ...harness_1.registry.get(replaced), source: "forge.fake" }, true);
            return new __1.Linter(functions).lint(code);
        };
        for (const [replaced, code] of [
            ["$stop", "$stop more"],
            ["$else", "$else[x]"],
            ["$ifx", "$ifx[$scope[$else[x]]]"],
            ["$let", "$let[a;1] $get[b]"],
            ["$get", "$let[a;1] $get[b]"],
            ["$break", "$break"],
            ["$if", "$!if[true;x]"],
        ]) {
            strict_1.default.notDeepEqual((0, harness_1.rulesIn)(code), [], code);
            strict_1.default.deepEqual(lintWith(replaced, code), [], replaced);
        }
        strict_1.default.equal(lintWith("$loop", "$loop[2;$get[i];i]")[0].message, "Variable i is never set ($get returns nothing)");
    });
});
(0, node_test_1.describe)("rules", () => {
    (0, node_test_1.it)("can be turned off or changed", () => {
        strict_1.default.deepEqual((0, harness_1.rulesIn)("$fooBar", { "unknown-function": "off" }), []);
        strict_1.default.equal((0, harness_1.lint)("$fooBar", { "unknown-function": "warning" })[0].severity, __1.Severity.warning);
    });
    (0, node_test_1.it)("refuse unknown names and settings", () => {
        strict_1.default.throws(() => new __1.Linter(harness_1.registry, { nope: "off" }), /Unknown rule with name nope/);
        strict_1.default.throws(() => new __1.Linter(harness_1.registry, { "unknown-function": "warn" }), /must be one of .* \(got "warn"\)/);
    });
    (0, node_test_1.it)("give 1-based lines and columns", () => {
        const [problem] = (0, harness_1.lint)("Hi\n  $fooBar");
        strict_1.default.deepEqual([problem.line, problem.column, problem.start], [2, 3, 5]);
    });
});
(0, node_test_1.describe)("messageCreate commands a message runs together", () => {
    const duplicate = (version, command, ...others) => new __1.Linter(harness_1.registry, {}, undefined, version).lintDuplicate(command, [command, ...others])?.message ?? null;
    const named = (name, aliases = [], caseInsensitive) => ({
        name,
        aliases,
        caseInsensitive,
    });
    (0, node_test_1.it)("share a name or an alias", () => {
        strict_1.default.equal(duplicate("2.0.0", named("ping"), named("pong", ["ping"])), "Another messageCreate command answers to ping too (a message runs all of them)");
        strict_1.default.equal(duplicate("2.0.0", named("ping"), named("pong")), null);
    });
    (0, node_test_1.it)("ignore case since ForgeScript 2.7.0, unless nameCaseInsensitive is false on both", () => {
        strict_1.default.equal(duplicate("2.6.0", named("Ping"), named("ping")), null);
        strict_1.default.match(duplicate("2.7.0", named("Ping"), named("ping")), /answers to Ping too/);
        strict_1.default.match(duplicate("2.7", named("Ping"), named("ping")), /answers to Ping too/);
        strict_1.default.match(duplicate("2.7.0", named("Ping", [], false), named("ping")), /answers to Ping too/);
        strict_1.default.equal(duplicate("2.7.0", named("Ping", [], false), named("ping", [], false)), null);
    });
    (0, node_test_1.it)("say the same with more of them", () => {
        strict_1.default.equal(duplicate("2.0.0", named("ping"), named("ping"), named("p", ["ping"])), "Another messageCreate command answers to ping too (a message runs all of them)");
    });
});
//# sourceMappingURL=linter.test.js.map