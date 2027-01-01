import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { join, relative, sep } from "node:path"
import { describe, it } from "node:test"
import { Project, Rule } from ".."
import { folder } from "./support/harness"

/** A fake extension's native function: `$fakeHello[who]`. */
const NATIVE = `const { NativeFunction } = require("@tryforge/forgescript")
module.exports.default = new NativeFunction({
    name: "$fakeHello",
    version: "1.0.0",
    description: "",
    unwrap: true,
    brackets: true,
    args: [{ name: "who", description: "", rest: false, required: true, type: 1 }],
    execute() { return this.success() },
})`

/** A fake extension's event handler. */
const EVENT = `class FakeEventHandler { constructor(data) { this.data = data } get name() { return this.data.name } register() {} }
module.exports.default = new FakeEventHandler({ name: "fakeEvent" })`

describe("Project", () => {
    it("discovers source files and respects built-in and configured exclusions", () => {
        const root = folder({
            "commands/a.js": "",
            "commands/b.ts": "",
            "commands/c.fs": "",
            "commands/d.d.ts": "",
            "commands/e.json": "",
            "dist/x.js": "",
            "node_modules/y/index.js": "",
            ".cache/z.js": "",
            "legacy/old.js": "",
            "src/legacy/old.js": "",
        })

        const files = new Project({ exclude: ["src/legacy"] }, root).files()
        assert.deepEqual(
            files.map((file) => relative(root, file).split(sep).join("/")),
            ["commands/a.js", "commands/b.ts", "legacy/old.js"]
        )
    })

    it("discovers CommonJS and ES module sources and skips declaration files", () => {
        const files = ["a.js", "b.cjs", "c.mjs", "d.ts", "e.cts", "f.mts"]
        const root = folder(Object.fromEntries([...files, "a.d.ts", "b.d.cts", "c.d.mts"].map((name) => [name, ""])))
        assert.deepEqual(
            new Project({}, root).files().map((path) => relative(root, path)),
            files
        )
    })

    it("reports line and column numbers relative to the source file", () => {
        const root = folder({
            "commands/a.js": "module.exports = {\n    code: `\n        $sendMesage[hi]\n    `,\n}\n",
        })

        const [a] = new Project({}, root).check()
        assert.deepEqual(
            a.problems.map((p) => [p.rule, p.line, p.column]),
            [[Rule.unknownFunction, 3, 9]]
        )
    })

    it("resolves relative project roots", () => {
        const root = folder({ "a.js": "module.exports = { code: `$sendMesage[hi]` }\n" })

        const [a] = new Project({}, relative(process.cwd(), root)).check()
        assert.deepEqual(
            a.problems.map((p) => p.rule),
            [Rule.unknownFunction]
        )
    })

    it("suggests escape sequences appropriate for plain and raw strings", () => {
        const root = folder({
            "commands/a.js": "module.exports = [{ code: `$title[[x](y)]` }, { code: String.raw`$title[[x](y)]` }]\n",
        })

        const [a] = new Project({}, root).check()
        assert.deepEqual(
            a.problems
                .filter((p) => p.rule === Rule.unescapedBracket)
                .map((p) => p.message.split(": ")[1].slice(0, -1)),
            ["\\\\]", "\\]"]
        )
    })

    it("recognizes functions declared in source files", () => {
        const root = folder({
            "functions/give.ts":
                "export default new ForgeFunction({ name: 'give', params: ['user', 'amount'], code: `$ping` })",
            "natives/double.ts":
                "export default new NativeFunction({ name: '$double', unwrap: true, brackets: true, args: [Arg.requiredNumber('number')], execute() {} })",
            "natives/any.ts":
                "export default new NativeFunction({ name: '$any', aliases: ['$some'], brackets: true, args: ARGS, execute() {} })",
            "commands/a.js":
                "module.exports = { code: `$give[$authorID] $double[two] $double $any[1;2;3] $some[1] $any` }",
        })

        const report = new Project({}, root).check().find((r) => r.file === "commands/a.js")!
        assert.deepEqual(
            report.problems.map((p) => p.message.split(" (")[0]),
            [
                "Function $give needs at least 2 arguments, got 1",
                'Argument "number" of $double must be a number',
                "Function $double requires brackets",
                "Function $any requires brackets",
            ]
        )
        assert.match(report.problems[2].message, /\(usage: \$double\[number\]\)$/)
        assert.match(report.problems[3].message, /\(usage: \$any\[\.\.\.args\]\)$/)
    })

    it("infers parameterless custom functions only in configured function directories", () => {
        const root = folder({
            "functions/hi.js": "module.exports = { name: 'hi', code: `$return[hi]` }",
            "langs.js": "module.exports = [{ name: 'English', code: 'en' }]",
            // The original source of a compiled custom function retains its function scope
            "src/double.ts": "export default { name: 'double', code: `$return[$get[n]]` }",
            "commands/a.js": "module.exports = { code: `$hi $English` }",
        })

        const reports = new Project({ functions: "functions" }, root).check()
        assert.deepEqual(
            reports.flatMap((r) => r.problems.map((p) => [r.file, p.rule])),
            [["commands/a.js", Rule.unknownFunction]]
        )
    })

    it("loads dependencies and configured custom functions", () => {
        const root = folder({
            "package.json": JSON.stringify({ dependencies: { "forge.fake": "1.0.0" } }),
            "node_modules/forge.fake/package.json": JSON.stringify({
                name: "forge.fake",
                peerDependencies: { "@tryforge/forgescript": "*" },
            }),
            "node_modules/forge.fake/dist/native/hello.js": NATIVE,
            "functions/greet.js": "module.exports = { name: 'greet', params: ['who'], code: '' }",
            "commands/a.js": "module.exports = { code: `$fakeHello $greet[a;b] $runtime[x]` }",
        })

        const project = new Project({ include: "commands", functions: "functions", known: ["runtime"] }, root)
        const [report] = project.check()

        assert.deepEqual(
            report.problems.map((p) => p.message.split(" (")[0]),
            ["Function $fakeHello requires brackets", "Function $greet takes at most 1 argument, got 2"]
        )
        assert.deepEqual(project.notes, [])
    })

    it("applies an open disable directive to the command event", () => {
        const rules = (code: string) => {
            const root = folder({ "a.js": `x = { type: "messageCreat", code: "${code}" }` })
            return new Project({}, root).check()[0].problems.map((problem) => problem.rule)
        }

        assert.deepEqual(rules("$c[forgelint-disable]"), [])
        assert.deepEqual(rules("$ping $c[forgelint-disable unknown-event]"), [])
        for (const code of [
            "$c[forgelint-disable glued-name]",
            "$c[forgelint-disable] $ping $c[forgelint-enable]",
            "$c[forgelint-disable-line]",
        ])
            assert.deepEqual(rules(code), [Rule.unknownEvent], code)
    })

    it("checks the event when the code cannot be resolved", () => {
        const lines = [
            "module.exports = [",
            '    { name: "a", type: "messageCreat", code: `$title[${x}] $pnig` },',
            '    { name: "b", type: "messageCreat", code: "$title[" + x },',
            '    { name: "c", type: "messageCreate", code: "$title[" + x },',
            '    { type: "validation", code: error.code },',
            '    { type: "error", code: 404 },',
            '    { type: "error", message: "no code" },',
            "]",
        ]
        const root = folder({ "a.js": lines.join("\n") })

        for (const brackets of [false, true]) {
            const [report] = new Project({}, root).check(undefined, brackets)
            assert.deepEqual(
                report.problems.map((p) => [p.rule, p.line, p.column]),
                [
                    [Rule.unknownEvent, 2, 25],
                    [Rule.unknownEvent, 3, 25],
                ]
            )
            assert.equal(report.formatted, undefined)
            assert.equal(report.codes, 0)
        }
    })

    it("skips unused variable checks when an extension may access the calling context", () => {
        const rules = (helper: string) => {
            const root = folder({
                "package.json": JSON.stringify({ dependencies: { "forge.fake": "1.0.0" } }),
                "node_modules/forge.fake/package.json": JSON.stringify({
                    name: "forge.fake",
                    peerDependencies: { "@tryforge/forgescript": "*" },
                }),
                "node_modules/forge.fake/dist/native/hello.js": NATIVE,
                // Check native functions that access the context through a helper
                "node_modules/forge.fake/dist/run.js": helper,
                "a.js": "module.exports = { code: `$let[a;1] $fakeHello[x]` }",
            })
            return new Project({ include: "a.js" }, root).check()[0].problems.map((problem) => problem.rule)
        }

        assert.deepEqual(rules("module.exports = (ctx) => ctx"), [Rule.unusedVariable])
        assert.deepEqual(rules("module.exports = (ctx) => ctx.clone()"), [])
        assert.deepEqual(rules("module.exports = (ctx, name) => ctx.getKeyword(name)"), [])
    })

    it("validates built-in and extension events and skips slash command types", () => {
        const root = folder({
            "package.json": JSON.stringify({ dependencies: { "forge.fake": "1.0.0" } }),
            "node_modules/forge.fake/package.json": JSON.stringify({
                name: "forge.fake",
                peerDependencies: { "@tryforge/forgescript": "*" },
            }),
            "node_modules/forge.fake/dist/events/fakeEvent.js": EVENT,
            "commands/a.js": [
                "module.exports = [",
                '    { type: "messageCreat", code: "hi" },',
                '    { type: "fakeEvent", code: "hi" },',
                '    { type: "messageCreate", code: "hi" },',
                '    { data: {}, type: "guild", code: "hi" },',
                "]",
            ].join("\n"),
        })

        const [report] = new Project({ include: "commands" }, root).check()
        assert.deepEqual(
            report.problems.map((problem) => [problem.rule, problem.line, problem.column, problem.message]),
            [[Rule.unknownEvent, 2, 14, "Unknown event with name messageCreat (did you mean messageCreate?)"]]
        )
    })

    it("escapes one closing bracket per block on each pass", () => {
        const root = folder({
            "a.js": "module.exports = [{ code: `$title[[a](b) [c](d)]` }, { code: String.raw`$title[[x](y)] ] $ping` }, { code: `$title[[a]$description[[b](c)] d]` }]",
        })
        const [report] = new Project({}, root).check(undefined, true)

        // Escaping one bracket exposes the next premature closing bracket
        assert.equal(
            report.formatted,
            "module.exports = [{ code: `$title[[a\\\\](b) [c\\\\](d)]` }, { code: String.raw`$title[[x\\](y)] \\] $ping` }, { code: `$title[[a\\\\]$description[[b\\\\](c)] d]` }]"
        )
        assert.deepEqual(report.problems, [])
        assert.equal(new Project({}, root).check()[0].formatted, undefined)
    })

    it("continues checking files after a module fails to load", () => {
        const root = folder({ "commands/a.js": "module.exports = { code: `$ping` }" })
        const project = new Project({ extensions: ["forge.nope"], natives: "missing" }, root)

        assert.deepEqual(project.check()[0].problems, [])
        assert.equal(project.notes.length, 2)
        assert.match(project.notes[0], /forge\.nope is not installed/)
        assert.match(project.notes[1], /^Failed to load missing/)
    })

    it("writes formatted source files", () => {
        const root = folder({
            "a.js": "module.exports = { code: `\n    $AUTHORID   \n    $if[x==1;\n    $ping\n    ]\n` }\n",
        })
        const project = new Project({ indent: 2 }, root)

        assert.equal(Project.write(project.check()), 1)
        // Top-level calls start one level below the property
        assert.equal(
            readFileSync(join(root, "a.js"), "utf8"),
            "module.exports = { code: `\n  $authorID\n  $if[x==1;\n    $ping\n  ]\n` }\n"
        )
        assert.equal(project.check()[0].formatted, undefined)
    })

    it("preserves the base indentation when alignToKey is disabled", () => {
        const root = folder({
            "a.js": "module.exports = { code: `\n      $ping\n      $if[x==1;\n      $ping\n      ]\n` }\n",
        })
        const [report] = new Project({ indent: 2, alignToKey: false }, root).check()

        assert.equal(
            report.formatted,
            "module.exports = { code: `\n      $ping\n      $if[x==1;\n        $ping\n      ]\n` }\n"
        )
        assert.throws(() => new Project({ alignToKey: "yes" as never }), /Option alignToKey must be true or false/)
    })

    it("reports invalid function directories without aborting the check", () => {
        const root = folder({ "a.js": "module.exports = { code: `$ping` }" })
        const project = new Project({ functions: [5 as never] }, root)

        assert.deepEqual(project.check()[0].problems, [])
        assert.equal(project.notes.length, 1)
    })

    it("rejects invalid configuration values", () => {
        assert.throws(() => new Project({ indent: 0 }), /Option indent must be a positive integer or "tab"/)
        assert.throws(() => new Project({ rules: { nope: "off" } as never }), {
            message: "Unknown rule with name nope",
        })
    })

    it("suggests the closest rule name in configuration files", () => {
        assert.throws(() => new Project({ rules: { "unknwon-function": "off" } as never }), {
            message: "Unknown rule with name unknwon-function (did you mean unknown-function?)",
        })
    })
})
