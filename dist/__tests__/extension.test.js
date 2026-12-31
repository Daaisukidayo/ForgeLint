"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_path_1 = require("node:path");
const node_test_1 = require("node:test");
const forgescript_1 = require("@tryforge/forgescript");
const __1 = require("..");
const harness_1 = require("./support/harness");
// Prevent discord.js from using a token from the environment
delete process.env.DISCORD_TOKEN;
/** Creates a test client and suppresses duplicate native registration warnings. */
function clientOf(extension) {
    const warn = forgescript_1.Logger.warn;
    forgescript_1.Logger.warn = (...args) => {
        if (!args.map(String).join(" ").includes("Attempted to override"))
            warn.apply(forgescript_1.Logger, args);
    };
    try {
        return new forgescript_1.ForgeClient({ intents: [], events: ["messageCreate"], extensions: [extension] });
    }
    finally {
        forgescript_1.Logger.warn = warn;
    }
}
const lint = new __1.ForgeLint({ check: false, rules: { "function-case": "off" } });
const client = clientOf(lint);
(0, node_test_1.after)(() => client.destroy());
/** Runs code through the interpreter without connecting to Discord. */
const run = (code) => forgescript_1.Interpreter.run({ client, data: forgescript_1.Compiler.compile(code), obj: {}, command: null, doNotSend: true });
(0, node_test_1.describe)("ForgeLint extension", () => {
    (0, node_test_1.it)("applies configured rules to commands and custom functions", () => {
        client.commands.add({ name: "x", type: "messageCreate", code: "$sendMesage[hi] $AUTHORID" });
        client.functions.add({ name: "greetUser", params: ["name"], code: "Hi $get" });
        strict_1.default.deepEqual(lint.check(client).map((report) => [report.file, report.problems.map((problem) => problem.rule)]), [
            ["messageCreate command x", [__1.Rule.unknownFunction]],
            ["function $greetUser", [__1.Rule.missingBrackets]],
        ]);
    });
    (0, node_test_1.it)("maps problems to the command source file", () => {
        const root = (0, harness_1.folder)({
            "ping.js": "module.exports = {\n    name: 'ping',\n    type: 'messageCreate',\n    code: `\n        $pnig\n    `,\n}\n",
        });
        // Only commands loaded from disk provide a source path
        client.commands.load((0, node_path_1.relative)(process.cwd(), root));
        const report = lint.check(client).find((candidate) => candidate.file.endsWith("ping.js"));
        strict_1.default.deepEqual(report.problems.map((problem) => [problem.line, problem.column]), [[5, 9]]);
    });
    (0, node_test_1.it)("matches identical command bodies to separate literals on every check", () => {
        const root = (0, harness_1.folder)({
            "twins.js": [
                "module.exports = [",
                "    { name: 'first', type: 'messageCreate', code: '$pnig' },",
                "    { name: 'second', type: 'messageCreate', code: '$pnig' },",
                "]",
            ].join("\n"),
        });
        client.commands.load((0, node_path_1.relative)(process.cwd(), root));
        for (let i = 0; i < 2; i++) {
            const report = lint.check(client).find((candidate) => candidate.file.endsWith("twins.js"));
            strict_1.default.equal(report.codes, 2);
            strict_1.default.deepEqual(report.problems.map((problem) => problem.line), [2, 3]);
        }
    });
    (0, node_test_1.it)("maps decoded commands back to JavaScript escapes", () => {
        const source = 'module.exports = { name: "encoded", type: "messageCreate", code: "\\u{1F44D} \\x24pnig \\x5D" }';
        const root = (0, harness_1.folder)({ "encoded.js": source });
        client.commands.load((0, node_path_1.relative)(process.cwd(), root));
        const report = lint.check(client).find((candidate) => candidate.file.endsWith("encoded.js"));
        strict_1.default.deepEqual(report.problems.map(({ rule, start, end, fix }) => [rule, source.slice(start, end), fix]), [
            [__1.Rule.unknownFunction, "\\x24pnig", undefined],
            [__1.Rule.strayBracket, "\\x5D", undefined],
        ]);
    });
    (0, node_test_1.it)("suggests bracket fixes only where ForgeScript removes the backslash", () => {
        const source = 'module.exports = { name: "stray", type: "messageCreate", code: `a] $ping b]` }';
        const root = (0, harness_1.folder)({ "stray.js": source });
        client.commands.load((0, node_path_1.relative)(process.cwd(), root));
        const report = lint.check(client).find((candidate) => candidate.file.endsWith("stray.js"));
        const at = source.indexOf("]");
        strict_1.default.deepEqual(report.problems.map(({ rule, fix }) => [rule, fix]), [
            [__1.Rule.strayBracket, { start: at, end: at, text: "\\\\" }],
            [__1.Rule.strayBracket, undefined],
        ]);
    });
    (0, node_test_1.it)("infers the results of registered custom functions", () => {
        client.functions.add({ name: "coinCount", code: "$return[$sum[1;2]]" });
        client.commands.add({ name: "coins", type: "messageCreate", code: "$if[$coinCount;yes]" });
        const report = lint.check(client).find((candidate) => candidate.file === "messageCreate command coins");
        strict_1.default.deepEqual(report.problems.map((problem) => problem.rule), [__1.Rule.invalidCondition]);
    });
    (0, node_test_1.it)("reports dynamically generated code under the command label and source path", () => {
        const root = (0, harness_1.folder)({
            "built.js": "const x = 'abc'\nconst make = () => '$pnig'\nmodule.exports = [\n    { name: 'hole', type: 'messageCreate', code: `${x} $pnig` },\n    { name: 'made', type: 'messageCreate', code: make() },\n]\n",
        });
        client.commands.load((0, node_path_1.relative)(process.cwd(), root));
        const reports = lint.check(client);
        const file = (0, node_path_1.relative)(process.cwd(), (0, node_path_1.join)(root, "built.js")).split(node_path_1.sep).join("/");
        for (const label of [`messageCreate command hole (${file})`, `messageCreate command made (${file})`]) {
            const report = reports.find((candidate) => candidate.file === label);
            strict_1.default.deepEqual(report.problems.map((problem) => problem.rule), [__1.Rule.unknownFunction], label);
        }
    });
    (0, node_test_1.it)("distinguishes unnamed commands from different files", () => {
        const command = "const x = 'abc'\nmodule.exports = { type: 'messageUpdate', code: `${x} $pnig` }\n";
        const root = (0, harness_1.folder)({ "a.js": command, "b.js": command });
        client.commands.load((0, node_path_1.relative)(process.cwd(), root));
        const reports = lint.check(client).filter((report) => report.file.startsWith("messageUpdate command"));
        strict_1.default.deepEqual(reports.map((report) => [report.file.replace(/\(.*\//, "("), report.codes]), [
            ["messageUpdate command (a.js)", 1],
            ["messageUpdate command (b.js)", 1],
        ]);
    });
    (0, node_test_1.it)("tracks variable reads in registered custom functions", () => {
        client.functions.add({ name: "readCoins", code: "$get[coins]" });
        client.commands.add({ name: "pay", type: "messageCreate", code: "$let[coins;1] $let[gems;1] $readCoins" });
        const report = lint.check(client).find((candidate) => candidate.file === "messageCreate command pay");
        strict_1.default.deepEqual(report.problems.map((problem) => problem.message), ["Variable gems is declared but never used"]);
    });
    (0, node_test_1.it)("identifies built-in ForgeScript functions", () => {
        client.commands.add({ name: "flow", type: "messageCreate", code: "$break $!if[true;x] $scope[$else[y]]" });
        const report = lint.check(client).find((candidate) => candidate.file === "messageCreate command flow");
        strict_1.default.deepEqual(report.problems.map((problem) => problem.rule), [__1.Rule.misplacedStatement, __1.Rule.ignoredModifier, __1.Rule.misplacedElse]);
    });
    (0, node_test_1.it)("respects directives that disable event validation", () => {
        client.commands.add({ name: "meant", type: "messageCreat", code: "$c[forgelint-disable]" });
        const report = lint.check(client).find((candidate) => candidate.file.endsWith(" meant"));
        strict_1.default.deepEqual(report.problems, []);
    });
    (0, node_test_1.it)("registers $lintCode, $formatCode and $isCodeValid", async () => {
        strict_1.default.equal(await run("$lintCode[\\$sendMesage;text]"), "1:1 error Unknown function with name $sendMesage (did you mean $sendMessage?) (unknown-function)");
        strict_1.default.deepEqual(JSON.parse((await run("$lintCode[\\$get]"))), [
            {
                rule: "missing-brackets",
                severity: "error",
                message: "Function $get requires brackets (usage: $get[key])",
                line: 1,
                column: 1,
            },
        ]);
        strict_1.default.equal(await run("$isCodeValid[\\$ping] $isCodeValid[\\$nope]"), "true false");
        strict_1.default.equal(await run("$formatCode[\\$AUTHORID]"), "$authorID");
    });
    (0, node_test_1.it)("uses default rules when another client has no ForgeLint extension", async () => {
        const other = new forgescript_1.ForgeClient({ intents: [], events: ["messageCreate"] });
        try {
            const result = await forgescript_1.Interpreter.run({
                client: other,
                data: forgescript_1.Compiler.compile("$lintCode[\\$AUTHORID]"),
                obj: {},
                command: null,
                doNotSend: true,
            });
            strict_1.default.equal(JSON.parse(result)[0].rule, __1.Rule.functionCase);
            strict_1.default.equal(await run("$lintCode[\\$AUTHORID]"), "[]");
        }
        finally {
            await other.destroy();
        }
    });
    (0, node_test_1.it)("accepts inline code through $escapeCode and $esc", async () => {
        strict_1.default.equal(await run("$isCodeValid[$escapeCode[$pnig]]"), "false");
        strict_1.default.equal(await run("$isCodeValid[$esc[$ping]]"), "true");
    });
    (0, node_test_1.it)("preserves whitespace between custom function outputs in $formatCode", async () => {
        client.functions.add({ name: "shout", params: ["text"], code: "$env[text]!" });
        const code = "$description[$shout[a]\n$shout[b]]";
        strict_1.default.equal(await run(`$formatCode[$escapeCode[${code}]]`), code);
    });
    (0, node_test_1.it)("requires a positive integer for the $formatCode indentation level", async () => {
        const errors = [];
        const error = forgescript_1.Logger.error;
        forgescript_1.Logger.error = (...args) => errors.push(args.map(String).join(" "));
        try {
            for (const indent of ["0", "2.5"]) {
                const ran = await forgescript_1.Interpreter.run({
                    client,
                    data: forgescript_1.Compiler.compile(`$formatCode[x;${indent}]`),
                    obj: {},
                    command: null,
                    doNotSend: true,
                    redirectErrorsToConsole: true,
                });
                strict_1.default.equal(ran, null);
            }
        }
        finally {
            forgescript_1.Logger.error = error;
        }
        // ForgeScript versions use different Markdown wrappers
        strict_1.default.equal(errors.length, 2);
        for (const line of errors)
            strict_1.default.match(line, /argument\W+indent\W+is not of type/);
    });
    (0, node_test_1.it)("runs automatic checks immediately before login", async () => {
        const other = clientOf(new __1.ForgeLint());
        other.commands.add({ name: "y", type: "messageCreate", code: "$fooBar" });
        Object.assign(other, { token: null });
        const lines = [];
        const log = console.log;
        console.log = (line) => lines.push(line);
        try {
            // Login fails without a token
            await other.login().catch(() => null);
        }
        finally {
            console.log = log;
            await other.destroy();
        }
        strict_1.default.ok(lines.some((line) => /Unknown function with name \$fooBar/.test(line)));
    });
    (0, node_test_1.it)("blocks login on errors and allows warnings with stopOnError enabled", async () => {
        const make = (code) => {
            const other = clientOf(new __1.ForgeLint({ stopOnError: true }));
            other.commands.add({ name: "z", type: "messageCreate", code });
            Object.assign(other, { token: null });
            return other;
        };
        const broken = make("$fooBar");
        // Warnings allow the client to reach login, which fails without a token
        const warned = make("$pingms");
        const log = console.log;
        console.log = () => { };
        try {
            await strict_1.default.rejects(broken.login(), /\[ForgeLint\] Login blocked due to 1 linting error$/);
            await strict_1.default.rejects(warned.login(), (error) => !/ForgeLint/.test(error.message));
        }
        finally {
            console.log = log;
            await broken.destroy();
            await warned.destroy();
        }
    });
    (0, node_test_1.it)("blocks login if linting fails with stopOnError enabled", async () => {
        const extension = new __1.ForgeLint({ stopOnError: true });
        const other = clientOf(extension);
        extension.check = () => {
            throw new Error("broken");
        };
        const error = forgescript_1.Logger.error;
        forgescript_1.Logger.error = () => { };
        try {
            await strict_1.default.rejects(other.login(), /\[ForgeLint\] Login blocked because linting failed$/);
        }
        finally {
            forgescript_1.Logger.error = error;
            await other.destroy();
        }
    });
    (0, node_test_1.it)("warns when automatic linting is disabled", () => {
        const warn = forgescript_1.Logger.warn;
        const warnings = [];
        forgescript_1.Logger.warn = (...args) => warnings.push(args.join(" "));
        try {
            new __1.ForgeLint({ check: false });
            new __1.ForgeLint({ check: false, stopOnError: true });
            new __1.ForgeLint({ stopOnError: true });
        }
        finally {
            forgescript_1.Logger.warn = warn;
        }
        strict_1.default.deepEqual(warnings, Array(2).fill("[ForgeLint] Automatic linting is disabled"));
    });
    (0, node_test_1.it)("validates each event against its command manager", async () => {
        const other = clientOf(new __1.ForgeLint({ check: false }));
        // Suppress the ForgeScript warning for the intentionally unknown event
        const log = console.log;
        console.log = () => { };
        try {
            other.commands.add({ name: "w", type: "guildMemberAd", code: "hi" });
        }
        finally {
            console.log = log;
        }
        strict_1.default.deepEqual(lint.check(other).map((report) => [report.file, report.problems.map((problem) => problem.message)]), [["guildMemberAd command w", ["Unknown event with name guildMemberAd (did you mean guildMemberAdd?)"]]]);
        await other.destroy();
    });
});
//# sourceMappingURL=extension.test.js.map