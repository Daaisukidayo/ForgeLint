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
// discord.js grabs it as the default token, and we never log in for real
delete process.env.DISCORD_TOKEN;
/**
 * A client with the extension. Each new one makes ForgeScript load its native functions again and list them all as overridden,
 * which is muted, like in the harness of ForgeClass. It listens to `messageCreate`, the commands' event, for ForgeScript not to warn.
 */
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
/** Runs code like a command would, minus Discord. */
const run = (code) => forgescript_1.Interpreter.run({ client, data: forgescript_1.Compiler.compile(code), obj: {}, command: null, doNotSend: true });
(0, node_test_1.describe)("ForgeLint as an extension", () => {
    (0, node_test_1.it)("checks the client's commands and custom functions, with its rules", () => {
        client.commands.add({ name: "x", type: "messageCreate", code: "$sendMesage[hi] $AUTHORID" });
        client.functions.add({ name: "greetUser", params: ["name"], code: "Hi $get" });
        strict_1.default.deepEqual(lint.check(client).map((report) => [report.file, report.problems.map((problem) => problem.rule)]), [
            ["messageCreate command x", [__1.Rule.unknownFunction]],
            ["function $greetUser", [__1.Rule.missingBrackets]],
        ]);
    });
    (0, node_test_1.it)("puts problems on the lines of the command's file", () => {
        const root = (0, harness_1.folder)({
            "ping.js": "module.exports = {\n    name: 'ping',\n    type: 'messageCreate',\n    code: `\n        $pnig\n    `,\n}\n",
        });
        // only loaded commands know their file
        client.commands.load((0, node_path_1.relative)(process.cwd(), root));
        const report = lint.check(client).find((candidate) => candidate.file.endsWith("ping.js"));
        strict_1.default.deepEqual(report.problems.map((problem) => [problem.line, problem.column]), [[5, 9]]);
    });
    (0, node_test_1.it)("finds a command with ${...} in its file and warns on the ${ instead of what it made", () => {
        const root = (0, harness_1.folder)({
            "hole.js": "const x = 'abc'\nmodule.exports = {\n    name: 'hole',\n    type: 'messageCreate',\n    code: `${x} $pnig ${'$nope'}`,\n}\n",
        });
        client.commands.load((0, node_path_1.relative)(process.cwd(), root));
        const report = lint.check(client).find((candidate) => candidate.file.endsWith("hole.js"));
        strict_1.default.deepEqual(report.problems.map((problem) => [problem.rule, problem.line, problem.column]), [
            [__1.Rule.unknownFunction, 5, 17],
            [__1.Rule.interpolatedCode, 5, 23],
        ]);
    });
    (0, node_test_1.it)("gives a literal that matches exactly to its own command before ${...} literals", () => {
        const text = "const body = '$pnig'\nmodule.exports = [\n    { name: 'holeA', type: 'messageCreate', code: `${body}` },\n    { name: 'holeB', type: 'messageCreate', code: '$pnig' },\n]\n";
        const root = (0, harness_1.folder)({ "holes.js": text });
        client.commands.load((0, node_path_1.relative)(process.cwd(), root));
        const lines = text.split("\n");
        const report = lint.check(client).find((candidate) => candidate.file.endsWith("holes.js"));
        strict_1.default.deepEqual(report.problems.map((problem) => [problem.line, problem.column]), [
            [3, lines[2].indexOf("${") + 1],
            [4, lines[3].indexOf("$pnig") + 1],
        ]);
    });
    (0, node_test_1.it)("knows which variables the client's custom functions read", () => {
        client.functions.add({ name: "readCoins", code: "$get[coins]" });
        client.commands.add({ name: "pay", type: "messageCreate", code: "$let[coins;1] $let[gems;1] $readCoins" });
        const report = lint.check(client).find((candidate) => candidate.file === "messageCreate command pay");
        strict_1.default.deepEqual(report.problems.map((problem) => problem.message), ["Variable gems is set but never read"]);
    });
    (0, node_test_1.it)("finds a command whose unprefixed comes from a spread", () => {
        const root = (0, harness_1.folder)({
            "spread.js": "const shared = { unprefixed: true }\nmodule.exports = { name: 'spread', type: 'messageCreate', ...shared, code: `$pnig` }\n",
        });
        client.commands.load((0, node_path_1.relative)(process.cwd(), root));
        const report = lint.check(client).find((candidate) => candidate.file.endsWith("spread.js"));
        strict_1.default.deepEqual(report.problems.map((problem) => problem.line), [2]);
    });
    (0, node_test_1.it)("knows which loaded functions are ForgeScript's own", () => {
        client.commands.add({ name: "flow", type: "messageCreate", code: "$break $!if[true;x] $scope[$else[y]]" });
        const report = lint.check(client).find((candidate) => candidate.file === "messageCreate command flow");
        strict_1.default.deepEqual(report.problems.map((problem) => problem.rule), [__1.Rule.misplacedStatement, __1.Rule.ignoredModifier, __1.Rule.misplacedElse]);
    });
    (0, node_test_1.it)("warns about messageCreate commands with one name", () => {
        client.commands.add({ name: "twin", type: "messageCreate", code: "a" }, { name: "twin", type: "messageCreate", code: "b" });
        const report = lint.check(client).find((candidate) => candidate.file === "messageCreate command twin");
        strict_1.default.deepEqual(report.problems.map((problem) => problem.message), Array(2).fill("Another messageCreate command answers to twin too (a message runs all of them)"));
    });
    (0, node_test_1.it)("adds $lintCode, $formatCode and $isCodeValid", async () => {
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
    (0, node_test_1.it)("rejects an indent of $formatCode that isn't a positive whole number", async () => {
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
        // forgescript versions wrap it in different markdown
        strict_1.default.equal(errors.length, 2);
        for (const line of errors)
            strict_1.default.match(line, /argument\W+indent\W+is not of type/);
    });
    (0, node_test_1.it)("checks the code right before the bot logs in", async () => {
        const other = clientOf(new __1.ForgeLint());
        other.commands.add({ name: "y", type: "messageCreate", code: "$fooBar" });
        Object.assign(other, { token: null });
        const lines = [];
        const log = console.log;
        console.log = (line) => lines.push(line);
        try {
            // fails, there's no token
            await other.login().catch(() => null);
        }
        finally {
            console.log = log;
            await other.destroy();
        }
        strict_1.default.ok(lines.some((line) => /Unknown function with name \$fooBar/.test(line)));
    });
    (0, node_test_1.it)("won't log in with stopOnError when the code has errors, warnings don't count", async () => {
        const make = (code) => {
            const other = clientOf(new __1.ForgeLint({ stopOnError: true }));
            other.commands.add({ name: "z", type: "messageCreate", code });
            Object.assign(other, { token: null });
            return other;
        };
        const broken = make("$fooBar");
        // a glued name is only a warning: this one gets to the real login, which fails without a token
        const warned = make("$pingms");
        const log = console.log;
        console.log = () => { };
        try {
            await strict_1.default.rejects(broken.login(), /ForgeLint \| Found 1 error \(stopOnError is true, the bot won't log in\)/);
            await strict_1.default.rejects(warned.login(), (error) => !/ForgeLint/.test(error.message));
        }
        finally {
            console.log = log;
            await broken.destroy();
            await warned.destroy();
        }
    });
    (0, node_test_1.it)("won't log in with stopOnError when the check itself fails", async () => {
        const extension = new __1.ForgeLint({ stopOnError: true });
        const other = clientOf(extension);
        extension.check = () => {
            throw new Error("broken");
        };
        const error = forgescript_1.Logger.error;
        forgescript_1.Logger.error = () => { };
        try {
            await strict_1.default.rejects(other.login(), /ForgeLint \| Could not check the code \(stopOnError is true/);
        }
        finally {
            forgescript_1.Logger.error = error;
            await other.destroy();
        }
    });
    (0, node_test_1.it)("warns that checks are disabled with check off", () => {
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
        strict_1.default.deepEqual(warnings, Array(2).fill("ForgeLint | Checks are disabled (check is false)"));
    });
    (0, node_test_1.it)("checks commands' events against what their manager listens to", async () => {
        const other = clientOf(new __1.ForgeLint({ check: false }));
        // forgescript warns it isn't listening to it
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