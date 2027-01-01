"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_test_1 = require("node:test");
const __1 = require("..");
const harness_1 = require("./support/harness");
(0, node_test_1.describe)("Argument counts", () => {
    (0, node_test_1.it)("reports excess arguments as compilation errors", () => {
        const [problem] = (0, harness_1.lint)("$get[a;b]", { "undefined-variable": "off" });
        strict_1.default.equal(problem.rule, __1.Rule.tooManyArguments);
        strict_1.default.equal(problem.message, "Function $get takes at most 1 argument, got 2 (usage: $get[key])");
        strict_1.default.equal("$get[a;b]".slice(problem.start, problem.end), ";b");
    });
    (0, node_test_1.it)("reports missing required arguments", () => {
        strict_1.default.equal((0, harness_1.lint)("$addField[Coins]")[0].message, "Function $addField needs at least 2 arguments, got 1 (usage: $addField[name;value;inline?;index?])");
    });
    (0, node_test_1.it)("validates required parameters of custom functions", () => {
        strict_1.default.deepEqual((0, harness_1.rulesIn)("$greet[a;b]"), [__1.Rule.tooManyArguments]);
        strict_1.default.deepEqual((0, harness_1.rulesIn)("$greet"), [__1.Rule.missingBrackets]);
    });
    (0, node_test_1.it)("accepts any number of rest arguments", () => {
        strict_1.default.deepEqual((0, harness_1.rulesIn)("$env[a;b;c;d]"), []);
    });
    (0, node_test_1.it)("skips functions without a known signature", () => {
        const linter = new __1.Linter(new __1.FunctionRegistry([__1.FunctionRegistry.loose("runtime", "test")]));
        strict_1.default.deepEqual(linter.lint("$runtime[a;b;c] $runtime"), []);
    });
});
(0, node_test_1.describe)("Brackets", () => {
    (0, node_test_1.it)("reports missing required brackets", () => {
        strict_1.default.equal((0, harness_1.lint)("$get")[0].message, "Function $get requires brackets (usage: $get[key])");
    });
    (0, node_test_1.it)("requires brackets even when the argument list is unknown", () => {
        const linter = new __1.Linter(new __1.FunctionRegistry([__1.FunctionRegistry.loose("isOneOf", "test", true)]));
        strict_1.default.equal(linter.lint("$isOneOf")[0].message, "Function $isOneOf requires brackets (usage: $isOneOf[...args])");
    });
    (0, node_test_1.it)("warns when brackets following an argumentless function become text", () => {
        const [problem] = (0, harness_1.lint)("$ping[x]");
        strict_1.default.equal(problem.rule, __1.Rule.unexpectedBrackets);
        strict_1.default.equal(problem.severity, __1.Severity.warning);
    });
    (0, node_test_1.it)("reports an unclosed call at the function name", () => {
        const [problem] = (0, harness_1.lint)("Hi\n$if[$get[x]==1;yes");
        strict_1.default.equal(problem.rule, __1.Rule.unclosedBracket);
        strict_1.default.equal(problem.message, "Function $if is missing a closing bracket ]");
        strict_1.default.deepEqual([problem.line, problem.column], [2, 1]);
    });
    (0, node_test_1.it)("detects a literal bracket that closes the function prematurely", () => {
        strict_1.default.deepEqual((0, harness_1.rulesIn)("$description[[Docs](https://x.y)]"), [__1.Rule.unescapedBracket, __1.Rule.strayBracket]);
    });
    (0, node_test_1.it)("matches an escaped closing bracket to literal text", () => {
        strict_1.default.deepEqual((0, harness_1.rulesIn)("$description[[Docs\\](https://x.y)]"), []);
        strict_1.default.deepEqual((0, harness_1.rulesIn)("[1] and [2]"), []);
    });
    (0, node_test_1.it)("warns about unmatched top-level closing brackets", () => {
        const [problem] = (0, harness_1.lint)("Done] $ping");
        strict_1.default.equal(problem.rule, __1.Rule.strayBracket);
        strict_1.default.equal(problem.column, 5);
        // Direct ForgeScript input requires a single escape character
        strict_1.default.ok(problem.message.endsWith("escape it: \\])"));
    });
    (0, node_test_1.it)("does not suggest an escape after the last call because ForgeScript prints the backslash", () => {
        for (const code of ["Done]", "$ping]"]) {
            const [problem] = (0, harness_1.lint)(code);
            strict_1.default.equal(problem.rule, __1.Rule.strayBracket);
            strict_1.default.equal(problem.message, "Unmatched ] is printed as text (remove it if it is not intended)");
        }
    });
});
(0, node_test_1.describe)("Argument values", () => {
    (0, node_test_1.it)("validates numeric, boolean and enum literals", () => {
        strict_1.default.equal((0, harness_1.lint)("$round[abc]")[0].message, 'Argument "number" of $round must be a number (got "abc")');
        strict_1.default.equal((0, harness_1.lint)("$addField[a;b;maybe]")[0].message, 'Argument "inline" of $addField must be true or false (got "maybe")');
        strict_1.default.match((0, harness_1.lint)("$addButton[id;label;Big]")[0].message, /^Argument "style" of \$addButton must be one of Primary, /);
        strict_1.default.equal((0, harness_1.lint)("$sendMessage[]")[0].message, 'Argument "channel ID" of $sendMessage is required but empty');
    });
    (0, node_test_1.it)("validates durations using ForgeScript time units", () => {
        strict_1.default.equal((0, harness_1.lint)("$wait[1 hour]")[0].message, 'Argument "duration" of $wait must be a time, e.g. 10s, 5m or 1h30m (got "1 hour")');
        for (const time of ["1H", "1ms", "1.5h", "-5s", "h"])
            strict_1.default.equal((0, harness_1.lint)(`$wait[${time}]`).length, 1, time);
        for (const time of ["10", "1.5", "1h30m", "1h30", "2w", "1M", "1y"])
            strict_1.default.deepEqual((0, harness_1.lint)(`$wait[${time}]`), [], time);
    });
    (0, node_test_1.it)("skips dynamic values, empty optional arguments and manually resolved arguments", () => {
        strict_1.default.deepEqual((0, harness_1.rulesIn)("$let[x;1] $round[$get[x]] $addField[a;b;] $if[maybe==1;x]"), []);
    });
});
//# sourceMappingURL=arguments.test.js.map