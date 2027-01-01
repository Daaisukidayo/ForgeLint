import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import { describe, it } from "node:test"
import { Formatter, FunctionRegistry, Linter, Parser, Rule, checkScript, fromMetadata } from "../core"
import { ROOT } from "./support/harness"

/** In the format of ForgeScript's `metadata/functions.json`. */
const METADATA = [
    {
        name: "$sendMessage",
        aliases: ["$channelSendMessage"],
        brackets: true,
        unwrap: true,
        args: [
            { name: "channel ID", type: "Channel", required: true, rest: false },
            { name: "content", type: "String", rest: false },
        ],
    },
    { name: "$authorID", unwrap: false },
    {
        name: "$arraySort",
        brackets: true,
        unwrap: true,
        args: [{ name: "order", type: "Enum", required: true, rest: false, enum: ["asc", "desc"] }],
    },
    {
        name: "$username",
        output: ["String"],
    },
    {
        name: "$description",
        brackets: true,
        unwrap: true,
        args: [{ name: "text", type: "String", required: true, rest: false }],
    },
]

const registry = new FunctionRegistry(METADATA.map((fn) => fromMetadata(fn, "ForgeScript")))

describe("forge.lint/core", () => {
    it("loads without ForgeScript and prevents access to internal modules", () => {
        // Use package self-references to exercise the published entry points
        const run = (code: string) => spawnSync(process.execPath, ["-e", code], { cwd: ROOT, encoding: "utf8" })

        const loaded = run(`require("forge.lint/core")
console.log(String(Object.keys(require.cache).filter((path) => /forgescript|discord\\.js/.test(path)).length))`)
        assert.equal(loaded.stdout.trim(), "0")
        assert.match(run(`require("forge.lint/dist/structures/Linter")`).stderr, /ERR_PACKAGE_PATH_NOT_EXPORTED/)
    })

    it("converts function metadata into registry entries", () => {
        assert.deepEqual(fromMetadata(METADATA[2], "ForgeScript"), {
            name: "$arraySort",
            aliases: [],
            brackets: true,
            args: [
                { name: "order", required: true, rest: false, condition: false, type: "Enum", enum: ["asc", "desc"] },
            ],
            unwrap: true,
            deprecated: false,
            description: "",
            source: "ForgeScript",
            output: undefined,
        })
        // ForgeScript disables argument unwrapping for functions without arguments
        assert.equal(fromMetadata({ name: "$x", unwrap: true }, "test").unwrap, false)
    })

    it("maps problems to source file positions", () => {
        const text = "module.exports = {\n    code: `$sendMesage[hi] $AUTHORID $arraySort[up]`,\n}\n"
        const { problems, edits } = checkScript(text, new Linter(registry), new Formatter(registry))

        // Casing problems start after the dollar sign. Invalid arguments start at the value
        assert.deepEqual(
            problems.map(({ rule, line, column }) => [rule, line, column]),
            [
                [Rule.unknownFunction, 2, 12],
                [Rule.functionCase, 2, 29],
                [Rule.invalidArgument, 2, 49],
            ]
        )
        assert.match(problems[0].message, /did you mean \$sendMessage\?/)
        assert.deepEqual(
            edits.map((edit) => [text.slice(edit.start, edit.end), edit.text]),
            [["AUTHORID", "authorID"]]
        )
    })

    it("maps escaped names and brackets without editing the escape sequences", () => {
        const text = 'x = { code: "\\u{1F44D} \\x24nope \\x5d $\\u{41}UTHORID $AUTHORID" }'
        const check = (source: string) => checkScript(source, new Linter(registry), new Formatter(registry))
        const { problems, formatted } = check(text)
        assert.deepEqual(
            problems.map(({ rule, start, end }) => [rule, text.slice(start, end)]),
            [
                [Rule.unknownFunction, "\\x24nope"],
                [Rule.strayBracket, "\\x5d"],
                [Rule.functionCase, "\\u{41}UTHORID"],
                [Rule.functionCase, "AUTHORID"],
            ]
        )
        assert.equal(problems[0].column, text.indexOf("\\x24") + 1)
        assert.equal(problems[1].fix, undefined)
        assert.equal(formatted, text.replace("$AUTHORID", "$authorID"))
        assert.equal(check(formatted!).formatted, undefined)
    })

    it("suggests bracket fixes and validates events from the linter", () => {
        const text = 'module.exports = { type: "messageCreat", code: `$sendMessage[1;[x](y)]` }'
        const linter = new Linter(registry, {}, new Set(["messageCreate"]))
        const { problems } = checkScript(text, linter, new Formatter(registry))

        // Insert the JavaScript escape prefix before each closing bracket
        const fix = (at: number) => ({ start: at, end: at, text: "\\\\" })
        assert.deepEqual(
            problems.map((problem) => [problem.rule, problem.fix]),
            [
                [Rule.unknownEvent, undefined],
                [Rule.unescapedBracket, fix(text.indexOf("](y)"))],
                // ForgeScript prints a backslash after the last call
                [Rule.strayBracket, undefined],
            ]
        )

        // Preserve a line continuation immediately after the bracket
        const continued = 'module.exports = { code: "$sendMessage[1;a]]\\\n$authorID" }'
        assert.deepEqual(
            checkScript(continued, linter, new Formatter(registry)).problems.map((problem) => problem.fix),
            [fix(continued.lastIndexOf("]"))]
        )
    })

    it("accepts numeric enum values because metadata lists only names", () => {
        const problems = (code: string) => new Linter(registry).lint(code).map((problem) => problem.rule)

        assert.deepEqual(problems("$arraySort[1]"), [])
        for (const value of ["up", "1a", "1.5"])
            assert.deepEqual(problems(`$arraySort[${value}]`), [Rule.invalidArgument])
    })

    it("reads function outputs from metadata when checking conditions", () => {
        const forge = [
            { name: "$if", brackets: true, args: [{ name: "condition", type: "String", condition: true }] },
            { name: "$isBot", output: ["Boolean"] },
            { name: "$ping", output: ["Number"] },
        ]
        const linter = new Linter(new FunctionRegistry(forge.map((fn) => fromMetadata(fn, "ForgeScript"))))
        assert.deepEqual(linter.lint("$if[$isBot]"), [])
        assert.equal(linter.lint("$if[$ping]")[0].rule, Rule.invalidCondition)
    })

    it("reads function outputs from metadata when formatting", () => {
        const text = "$description[$username\n$username]"
        assert.equal(new Formatter(registry, 4).format(text), text)
    })

    it("parses each block once when the linter and formatter share a registry", () => {
        const text = "module.exports = [{ code: `$authorID` }, { code: `$AUTHORID` }]"
        const parse = Parser.parse
        const parses = (formatter: Formatter) => {
            let count = 0
            Parser.parse = (...args: Parameters<typeof parse>) => (count++, parse(...args))
            try {
                checkScript(text, new Linter(registry), formatter)
            } finally {
                Parser.parse = parse
            }
            return count
        }

        assert.equal(parses(new Formatter(registry)), 2)
        assert.equal(parses(new Formatter(new FunctionRegistry(registry.functions))), 4)
    })

    it("supports custom code property names", () => {
        const text = "module.exports = { setup: `$nope`, code: `$nope` }"
        const { problems } = checkScript(text, new Linter(registry), new Formatter(registry), { properties: ["setup"] })

        assert.deepEqual(
            problems.map((problem) => problem.start),
            [text.indexOf("$nope")]
        )
    })
})
