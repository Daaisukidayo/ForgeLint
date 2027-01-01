import assert from "node:assert/strict"
import { join, relative, sep } from "node:path"
import { after, describe, it } from "node:test"
import { Compiler, ForgeClient, Interpreter, Logger } from "@tryforge/forgescript"
import { ForgeLint, Rule } from ".."
import { folder } from "./support/harness"

// Prevent discord.js from using a token from the environment
delete process.env.DISCORD_TOKEN

/** Creates a test client and suppresses duplicate native registration warnings. */
function clientOf(extension: ForgeLint) {
    const warn = Logger.warn
    Logger.warn = (...args: unknown[]) => {
        if (!args.map(String).join(" ").includes("Attempted to override")) warn.apply(Logger, args)
    }

    try {
        return new ForgeClient({ intents: [], events: ["messageCreate"], extensions: [extension] })
    } finally {
        Logger.warn = warn
    }
}

const lint = new ForgeLint({ check: false, rules: { "function-case": "off" } })
const client = clientOf(lint)

after(() => client.destroy())

/** Runs code through the interpreter without connecting to Discord. */
const run = (code: string) =>
    Interpreter.run({ client, data: Compiler.compile(code), obj: {} as never, command: null, doNotSend: true })

describe("ForgeLint extension", () => {
    it("applies configured rules to commands and custom functions", () => {
        client.commands.add({ name: "x", type: "messageCreate", code: "$sendMesage[hi] $AUTHORID" })
        client.functions.add({ name: "greetUser", params: ["name"], code: "Hi $get" })

        assert.deepEqual(
            lint.check(client).map((report) => [report.file, report.problems.map((problem) => problem.rule)]),
            [
                ["messageCreate command x", [Rule.unknownFunction]],
                ["function $greetUser", [Rule.missingBrackets]],
            ]
        )
    })

    it("maps problems to the command source file", () => {
        const root = folder({
            "ping.js":
                "module.exports = {\n    name: 'ping',\n    type: 'messageCreate',\n    code: `\n        $pnig\n    `,\n}\n",
        })
        // Only commands loaded from disk provide a source path
        client.commands.load(relative(process.cwd(), root))

        const report = lint.check(client).find((candidate) => candidate.file.endsWith("ping.js"))!
        assert.deepEqual(
            report.problems.map((problem) => [problem.line, problem.column]),
            [[5, 9]]
        )
    })

    it("matches identical command bodies to separate literals on every check", () => {
        const root = folder({
            "twins.js": [
                "module.exports = [",
                "    { name: 'first', type: 'messageCreate', code: '$pnig' },",
                "    { name: 'second', type: 'messageCreate', code: '$pnig' },",
                "]",
            ].join("\n"),
        })
        client.commands.load(relative(process.cwd(), root))

        for (let i = 0; i < 2; i++) {
            const report = lint.check(client).find((candidate) => candidate.file.endsWith("twins.js"))!
            assert.equal(report.codes, 2)
            assert.deepEqual(
                report.problems.map((problem) => problem.line),
                [2, 3]
            )
        }
    })

    it("maps decoded commands back to JavaScript escapes", () => {
        const source = 'module.exports = { name: "encoded", type: "messageCreate", code: "\\u{1F44D} \\x24pnig \\x5D" }'
        const root = folder({ "encoded.js": source })
        client.commands.load(relative(process.cwd(), root))

        const report = lint.check(client).find((candidate) => candidate.file.endsWith("encoded.js"))!
        assert.deepEqual(
            report.problems.map(({ rule, start, end, fix }) => [rule, source.slice(start, end), fix]),
            [
                [Rule.unknownFunction, "\\x24pnig", undefined],
                [Rule.strayBracket, "\\x5D", undefined],
            ]
        )
    })

    it("suggests bracket fixes only where ForgeScript removes the backslash", () => {
        const source = 'module.exports = { name: "stray", type: "messageCreate", code: `a] $ping b]` }'
        const root = folder({ "stray.js": source })
        client.commands.load(relative(process.cwd(), root))

        const report = lint.check(client).find((candidate) => candidate.file.endsWith("stray.js"))!
        const at = source.indexOf("]")
        assert.deepEqual(
            report.problems.map(({ rule, fix }) => [rule, fix]),
            [
                [Rule.strayBracket, { start: at, end: at, text: "\\\\" }],
                [Rule.strayBracket, undefined],
            ]
        )
    })

    it("infers the results of registered custom functions", () => {
        client.functions.add({ name: "coinCount", code: "$return[$sum[1;2]]" })
        client.commands.add({ name: "coins", type: "messageCreate", code: "$if[$coinCount;yes]" })

        const report = lint.check(client).find((candidate) => candidate.file === "messageCreate command coins")!
        assert.deepEqual(
            report.problems.map((problem) => problem.rule),
            [Rule.invalidCondition]
        )
    })

    it("reports dynamically generated code under the command label and source path", () => {
        const root = folder({
            "built.js":
                "const x = 'abc'\nconst make = () => '$pnig'\nmodule.exports = [\n    { name: 'hole', type: 'messageCreate', code: `${x} $pnig` },\n    { name: 'made', type: 'messageCreate', code: make() },\n]\n",
        })
        client.commands.load(relative(process.cwd(), root))

        const reports = lint.check(client)
        const file = relative(process.cwd(), join(root, "built.js")).split(sep).join("/")
        for (const label of [`messageCreate command hole (${file})`, `messageCreate command made (${file})`]) {
            const report = reports.find((candidate) => candidate.file === label)!
            assert.deepEqual(
                report.problems.map((problem) => problem.rule),
                [Rule.unknownFunction],
                label
            )
        }
    })

    it("distinguishes unnamed commands from different files", () => {
        const command = "const x = 'abc'\nmodule.exports = { type: 'messageUpdate', code: `${x} $pnig` }\n"
        const root = folder({ "a.js": command, "b.js": command })
        client.commands.load(relative(process.cwd(), root))

        const reports = lint.check(client).filter((report) => report.file.startsWith("messageUpdate command"))
        assert.deepEqual(
            reports.map((report) => [report.file.replace(/\(.*\//, "("), report.codes]),
            [
                ["messageUpdate command (a.js)", 1],
                ["messageUpdate command (b.js)", 1],
            ]
        )
    })

    it("tracks variable reads in registered custom functions", () => {
        client.functions.add({ name: "readCoins", code: "$get[coins]" })
        client.commands.add({ name: "pay", type: "messageCreate", code: "$let[coins;1] $let[gems;1] $readCoins" })

        const report = lint.check(client).find((candidate) => candidate.file === "messageCreate command pay")!
        assert.deepEqual(
            report.problems.map((problem) => problem.message),
            ["Variable gems is declared but never used"]
        )
    })

    it("identifies built-in ForgeScript functions", () => {
        client.commands.add({ name: "flow", type: "messageCreate", code: "$break $!if[true;x] $scope[$else[y]]" })

        const report = lint.check(client).find((candidate) => candidate.file === "messageCreate command flow")!
        assert.deepEqual(
            report.problems.map((problem) => problem.rule),
            [Rule.misplacedStatement, Rule.ignoredModifier, Rule.misplacedElse]
        )
    })

    it("respects directives that disable event validation", () => {
        client.commands.add({ name: "meant", type: "messageCreat" as never, code: "$c[forgelint-disable]" })

        const report = lint.check(client).find((candidate) => candidate.file.endsWith(" meant"))!
        assert.deepEqual(report.problems, [])
    })

    it("registers $lintCode, $formatCode and $isCodeValid", async () => {
        assert.equal(
            await run("$lintCode[\\$sendMesage;text]"),
            "1:1 error Unknown function with name $sendMesage (did you mean $sendMessage?) (unknown-function)"
        )
        assert.deepEqual(JSON.parse((await run("$lintCode[\\$get]"))!), [
            {
                rule: "missing-brackets",
                severity: "error",
                message: "Function $get requires brackets (usage: $get[key])",
                line: 1,
                column: 1,
            },
        ])
        assert.equal(await run("$isCodeValid[\\$ping] $isCodeValid[\\$nope]"), "true false")
        assert.equal(await run("$formatCode[\\$AUTHORID]"), "$authorID")
    })

    it("uses default rules when another client has no ForgeLint extension", async () => {
        const other = new ForgeClient({ intents: [], events: ["messageCreate"] })
        try {
            const result = await Interpreter.run({
                client: other,
                data: Compiler.compile("$lintCode[\\$AUTHORID]"),
                obj: {} as never,
                command: null,
                doNotSend: true,
            })
            assert.equal(JSON.parse(result!)[0].rule, Rule.functionCase)
            assert.equal(await run("$lintCode[\\$AUTHORID]"), "[]")
        } finally {
            await other.destroy()
        }
    })

    it("accepts inline code through $escapeCode and $esc", async () => {
        assert.equal(await run("$isCodeValid[$escapeCode[$pnig]]"), "false")
        assert.equal(await run("$isCodeValid[$esc[$ping]]"), "true")
    })

    it("preserves whitespace between custom function outputs in $formatCode", async () => {
        client.functions.add({ name: "shout", params: ["text"], code: "$env[text]!" })
        const code = "$description[$shout[a]\n$shout[b]]"
        assert.equal(await run(`$formatCode[$escapeCode[${code}]]`), code)
    })

    it("requires a positive integer for the $formatCode indentation level", async () => {
        const errors: string[] = []
        const error = Logger.error
        Logger.error = (...args: unknown[]) => errors.push(args.map(String).join(" "))

        try {
            for (const indent of ["0", "2.5"]) {
                const ran = await Interpreter.run({
                    client,
                    data: Compiler.compile(`$formatCode[x;${indent}]`),
                    obj: {} as never,
                    command: null,
                    doNotSend: true,
                    redirectErrorsToConsole: true,
                })
                assert.equal(ran, null)
            }
        } finally {
            Logger.error = error
        }

        // ForgeScript versions use different Markdown wrappers
        assert.equal(errors.length, 2)
        for (const line of errors) assert.match(line, /argument\W+indent\W+is not of type/)
    })

    it("runs automatic checks immediately before login", async () => {
        const other = clientOf(new ForgeLint())
        other.commands.add({ name: "y", type: "messageCreate", code: "$fooBar" })
        Object.assign(other, { token: null })

        const lines: string[] = []
        const log = console.log
        console.log = (line: string) => lines.push(line)

        try {
            // Login fails without a token
            await other.login().catch(() => null)
        } finally {
            console.log = log
            await other.destroy()
        }

        assert.ok(lines.some((line) => /Unknown function with name \$fooBar/.test(line)))
    })

    it("blocks login on errors and allows warnings with stopOnError enabled", async () => {
        const make = (code: string) => {
            const other = clientOf(new ForgeLint({ stopOnError: true }))
            other.commands.add({ name: "z", type: "messageCreate", code })
            Object.assign(other, { token: null })
            return other
        }
        const broken = make("$fooBar")
        // Warnings allow the client to reach login, which fails without a token
        const warned = make("$pingms")

        const log = console.log
        console.log = () => {}

        try {
            await assert.rejects(broken.login(), /\[ForgeLint\] Login blocked due to 1 linting error$/)
            await assert.rejects(warned.login(), (error: Error) => !/ForgeLint/.test(error.message))
        } finally {
            console.log = log
            await broken.destroy()
            await warned.destroy()
        }
    })

    it("blocks login if linting fails with stopOnError enabled", async () => {
        const extension = new ForgeLint({ stopOnError: true })
        const other = clientOf(extension)
        extension.check = () => {
            throw new Error("broken")
        }
        const error = Logger.error
        Logger.error = () => {}

        try {
            await assert.rejects(other.login(), /\[ForgeLint\] Login blocked because linting failed$/)
        } finally {
            Logger.error = error
            await other.destroy()
        }
    })

    it("warns when automatic linting is disabled", () => {
        const warn = Logger.warn
        const warnings: string[] = []
        Logger.warn = (...args: unknown[]) => warnings.push(args.join(" "))

        try {
            new ForgeLint({ check: false })
            new ForgeLint({ check: false, stopOnError: true })
            new ForgeLint({ stopOnError: true })
        } finally {
            Logger.warn = warn
        }

        assert.deepEqual(warnings, Array(2).fill("[ForgeLint] Automatic linting is disabled"))
    })

    it("validates each event against its command manager", async () => {
        const other = clientOf(new ForgeLint({ check: false }))
        // Suppress the ForgeScript warning for the intentionally unknown event
        const log = console.log
        console.log = () => {}

        try {
            other.commands.add({ name: "w", type: "guildMemberAd" as never, code: "hi" })
        } finally {
            console.log = log
        }

        assert.deepEqual(
            lint.check(other).map((report) => [report.file, report.problems.map((problem) => problem.message)]),
            [["guildMemberAd command w", ["Unknown event with name guildMemberAd (did you mean guildMemberAdd?)"]]]
        )
        await other.destroy()
    })
})
