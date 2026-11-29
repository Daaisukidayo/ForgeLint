import assert from "node:assert/strict"
import { relative } from "node:path"
import { after, describe, it } from "node:test"
import { Compiler, ForgeClient, Interpreter, Logger } from "@tryforge/forgescript"
import { ForgeLint, Rule } from ".."
import { folder } from "./support/harness"

// discord.js grabs it as the default token, and we never log in for real
delete process.env.DISCORD_TOKEN

/**
 * A client with the extension. Each new one makes ForgeScript load its native functions again and list them all as overridden,
 * which is muted, like in the harness of ForgeClass. It listens to `messageCreate`, the commands' event, for ForgeScript not to warn.
 */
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

/** Runs code like a command would, minus Discord. */
const run = (code: string) =>
    Interpreter.run({ client, data: Compiler.compile(code), obj: {} as never, command: null, doNotSend: true })

describe("ForgeLint as an extension", () => {
    it("checks the client's commands and custom functions, with its rules", () => {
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

    it("puts problems on the lines of the command's file", () => {
        const root = folder({
            "ping.js":
                "module.exports = {\n    name: 'ping',\n    type: 'messageCreate',\n    code: `\n        $pnig\n    `,\n}\n",
        })
        // only loaded commands know their file
        client.commands.load(relative(process.cwd(), root))

        const report = lint.check(client).find((candidate) => candidate.file.endsWith("ping.js"))!
        assert.deepEqual(
            report.problems.map((problem) => [problem.line, problem.column]),
            [[5, 9]]
        )
    })

    it("finds a command with ${...} in its file and warns on the ${ instead of what it made", () => {
        const root = folder({
            "hole.js":
                "const x = 'abc'\nmodule.exports = {\n    name: 'hole',\n    type: 'messageCreate',\n    code: `${x} $pnig ${'$nope'}`,\n}\n",
        })
        client.commands.load(relative(process.cwd(), root))

        const report = lint.check(client).find((candidate) => candidate.file.endsWith("hole.js"))!
        assert.deepEqual(
            report.problems.map((problem) => [problem.rule, problem.line, problem.column]),
            [
                [Rule.unknownFunction, 5, 17],
                [Rule.interpolatedCode, 5, 23],
            ]
        )
    })

    it("gives a literal that matches exactly to its own command before ${...} literals", () => {
        const text =
            "const body = '$pnig'\nmodule.exports = [\n    { name: 'holeA', type: 'messageCreate', code: `${body}` },\n    { name: 'holeB', type: 'messageCreate', code: '$pnig' },\n]\n"
        const root = folder({ "holes.js": text })
        client.commands.load(relative(process.cwd(), root))

        const lines = text.split("\n")
        const report = lint.check(client).find((candidate) => candidate.file.endsWith("holes.js"))!
        assert.deepEqual(
            report.problems.map((problem) => [problem.line, problem.column]),
            [
                [3, lines[2].indexOf("${") + 1],
                [4, lines[3].indexOf("$pnig") + 1],
            ]
        )
    })

    it("knows which variables the client's custom functions read", () => {
        client.functions.add({ name: "readCoins", code: "$get[coins]" })
        client.commands.add({ name: "pay", type: "messageCreate", code: "$let[coins;1] $let[gems;1] $readCoins" })

        const report = lint.check(client).find((candidate) => candidate.file === "messageCreate command pay")!
        assert.deepEqual(
            report.problems.map((problem) => problem.message),
            ["Variable gems is set but never read"]
        )
    })

    it("finds a command whose unprefixed comes from a spread", () => {
        const root = folder({
            "spread.js":
                "const shared = { unprefixed: true }\nmodule.exports = { name: 'spread', type: 'messageCreate', ...shared, code: `$pnig` }\n",
        })
        client.commands.load(relative(process.cwd(), root))

        const report = lint.check(client).find((candidate) => candidate.file.endsWith("spread.js"))!
        assert.deepEqual(
            report.problems.map((problem) => problem.line),
            [2]
        )
    })

    it("knows which loaded functions are ForgeScript's own", () => {
        client.commands.add({ name: "flow", type: "messageCreate", code: "$break $!if[true;x] $scope[$else[y]]" })

        const report = lint.check(client).find((candidate) => candidate.file === "messageCreate command flow")!
        assert.deepEqual(
            report.problems.map((problem) => problem.rule),
            [Rule.misplacedStatement, Rule.ignoredModifier, Rule.misplacedElse]
        )
    })

    it("warns about messageCreate commands with one name", () => {
        client.commands.add(
            { name: "twin", type: "messageCreate", code: "a" },
            { name: "twin", type: "messageCreate", code: "b" }
        )

        const report = lint.check(client).find((candidate) => candidate.file === "messageCreate command twin")!
        assert.deepEqual(
            report.problems.map((problem) => problem.message),
            Array(2).fill("Another messageCreate command answers to twin too (a message runs all of them)")
        )
    })

    it("adds $lintCode, $formatCode and $isCodeValid", async () => {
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

    it("rejects an indent of $formatCode that isn't a positive whole number", async () => {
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

        // forgescript versions wrap it in different markdown
        assert.equal(errors.length, 2)
        for (const line of errors) assert.match(line, /argument\W+indent\W+is not of type/)
    })

    it("checks the code right before the bot logs in", async () => {
        const other = clientOf(new ForgeLint())
        other.commands.add({ name: "y", type: "messageCreate", code: "$fooBar" })
        Object.assign(other, { token: null })

        const lines: string[] = []
        const log = console.log
        console.log = (line: string) => lines.push(line)

        try {
            // fails, there's no token
            await other.login().catch(() => null)
        } finally {
            console.log = log
            await other.destroy()
        }

        assert.ok(lines.some((line) => /Unknown function with name \$fooBar/.test(line)))
    })

    it("won't log in with stopOnError when the code has errors, warnings don't count", async () => {
        const make = (code: string) => {
            const other = clientOf(new ForgeLint({ stopOnError: true }))
            other.commands.add({ name: "z", type: "messageCreate", code })
            Object.assign(other, { token: null })
            return other
        }
        const broken = make("$fooBar")
        // a glued name is only a warning: this one gets to the real login, which fails without a token
        const warned = make("$pingms")

        const log = console.log
        console.log = () => {}

        try {
            await assert.rejects(
                broken.login(),
                /ForgeLint \| Found 1 error \(stopOnError is true, the bot won't log in\)/
            )
            await assert.rejects(warned.login(), (error: Error) => !/ForgeLint/.test(error.message))
        } finally {
            console.log = log
            await broken.destroy()
            await warned.destroy()
        }
    })

    it("won't log in with stopOnError when the check itself fails", async () => {
        const extension = new ForgeLint({ stopOnError: true })
        const other = clientOf(extension)
        extension.check = () => {
            throw new Error("broken")
        }
        const error = Logger.error
        Logger.error = () => {}

        try {
            await assert.rejects(other.login(), /ForgeLint \| Could not check the code \(stopOnError is true/)
        } finally {
            Logger.error = error
            await other.destroy()
        }
    })

    it("warns that checks are disabled with check off", () => {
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

        assert.deepEqual(warnings, Array(2).fill("ForgeLint | Checks are disabled (check is false)"))
    })

    it("checks commands' events against what their manager listens to", async () => {
        const other = clientOf(new ForgeLint({ check: false }))
        // forgescript warns it isn't listening to it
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
