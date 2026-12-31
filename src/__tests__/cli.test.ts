import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import { cpSync, existsSync, readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { describe, it } from "node:test"
import { EXAMPLE, folder } from "./support/harness"

const CLI = join(__dirname, "..", "cli.js")

/** Runs the CLI without colors, in the example bot by default. */
const forgelint = (args: string[], cwd = EXAMPLE) =>
    spawnSync(process.execPath, [CLI, ...args], { cwd, encoding: "utf8", env: { ...process.env, NO_COLOR: "1" } })

/** `example/commands/messy.js`, formatted. */
const TIDY = `// Run npx forgelint --fix to format this command
module.exports = {
    name: "dice",
    type: "messageCreate",
    code: \`
        $let[roll;$randomNumber[1;7]]
        $if[$get[roll]==6;
            $title[Six!]
            $color[Gold]
        ;
            $title[You rolled $get[roll]]
        ]
    \`,
}
`

describe("ForgeLint CLI", () => {
    it("lists supported flags and commands without checking files", () => {
        for (const flag of ["-h", "--help"]) {
            const run = forgelint([flag])
            assert.equal(run.status, 0)
            for (const option of ["init", "--fix", "--fix-brackets", "--check", "--json", "--config", "--help"]) {
                assert.ok(run.stdout.includes(option))
            }
        }
    })

    it("checks configured paths and exits with status 1 on errors", () => {
        const run = forgelint([])

        assert.equal(run.status, 1, run.stderr)
        assert.match(run.stdout, /13 code blocks in 11 files, \d+ registered functions/)
        assert.match(run.stdout, /Run forgelint --fix to correct function name casing/)
        assert.match(
            run.stdout,
            /commands\/typos\.js\n\s+6:16\s+error\s+Unknown function with name \$sendMesage \(did you mean \$sendMessage\?\)\s+unknown-function/
        )
        assert.match(run.stdout, /15 errors, 6 warnings, 2 info/)
        assert.match(run.stdout, /Unknown event with name guildMemberAd \(did you mean guildMemberAdd\?\)/)
        assert.match(run.stdout, /Variable bonus is declared but never used/)
        assert.match(run.stdout, /Argument "number" of \$double must be a number \(got "two"\)/)
        assert.doesNotMatch(run.stdout, /ping\.js/)
    })

    it("checks explicit paths and exits successfully without errors", () => {
        const run = forgelint(["commands/ping.js", "commands/messy.js"])

        assert.equal(run.status, 0, run.stdout + run.stderr)
        assert.match(run.stdout, /2 info/)
    })

    it("prints structured problems with --json", () => {
        const files = JSON.parse(forgelint(["--json"]).stdout)
        const typos = files.find((file: { file: string }) => file.file === "commands/typos.js")

        assert.deepEqual(typos.problems[0], {
            rule: "unknown-function",
            severity: "error",
            message: "Unknown function with name $sendMesage (did you mean $sendMessage?)",
            line: 6,
            column: 16,
        })
    })

    it("fails --check until --fix formats the file", () => {
        const root = folder({})
        cpSync(EXAMPLE, root, { recursive: true })

        const check = forgelint(["commands/messy.js", "--check"], root)
        assert.equal(check.status, 1)
        assert.match(check.stdout, /not formatted/)

        const fix = forgelint(["commands/messy.js", "--fix"], root)
        assert.equal(fix.status, 0, fix.stdout + fix.stderr)
        assert.match(fix.stdout, /Formatted 1 file/)
        assert.equal(readFileSync(join(root, "commands", "messy.js"), "utf8"), TIDY)

        assert.equal(forgelint(["commands/messy.js", "--check"], root).status, 0)
    })

    it("escapes premature closing brackets only with --fix-brackets", () => {
        const file = "module.exports = { code: `$description[[Docs](url)]` }"
        const root = folder({ "a.js": file })

        assert.equal(forgelint(["--fix"], root).status, 1)
        assert.equal(readFileSync(join(root, "a.js"), "utf8"), file)

        assert.equal(forgelint(["--fix-brackets"], root).status, 0)
        assert.equal(
            readFileSync(join(root, "a.js"), "utf8"),
            "module.exports = { code: `$description[[Docs\\\\](url)]` }"
        )
    })

    it("leaves an unmatched bracket after the last call unchanged", () => {
        const file = "module.exports = { code: `$ping Hello]` }"
        const root = folder({ "a.js": file })

        assert.equal(forgelint(["--fix-brackets"], root).status, 0)
        assert.equal(readFileSync(join(root, "a.js"), "utf8"), file)
    })

    it("completes a single backslash before a misplaced bracket", () => {
        for (const quote of ['"', "`"]) {
            const root = folder({ "a.js": `module.exports = { code: ${quote}$description[[Docs\\](url)]${quote} }` })

            assert.equal(forgelint(["--fix-brackets"], root).status, 0)
            assert.equal(
                readFileSync(join(root, "a.js"), "utf8"),
                `module.exports = { code: ${quote}$description[[Docs\\\\](url)]${quote} }`
            )
        }
    })

    it("preserves encoded brackets and fixes literal brackets after a Unicode escape", () => {
        const file = 'module.exports = { code: "\\u{1F44D} \\x5D $description[[Docs](url)] $PING" }'
        const root = folder({ "a.js": file })
        const expected = file.replace("Docs]", "Docs\\\\]").replace("$PING", "$ping")

        for (let pass = 0; pass < 2; pass++) {
            const run = forgelint(["--fix-brackets", "--json"], root)
            const [report] = JSON.parse(run.stdout)
            assert.deepEqual(
                report.problems.map((p: { rule: string }) => p.rule),
                ["stray-bracket"]
            )
            assert.equal(readFileSync(join(root, "a.js"), "utf8"), expected)
        }
    })

    it("keeps count separators intact when fixing other brackets", () => {
        const file = 'module.exports = { code: "$@[a]b]ping $@[[]ping $@[]]ping $description[[Docs](url)]" }'
        const root = folder({ "a.js": file })
        const expected = file.replace("Docs]", "Docs\\\\]")

        for (let pass = 0; pass < 2; pass++) {
            const run = forgelint(["--fix-brackets", "--json"], root)
            assert.equal(run.status, 0)
            assert.deepEqual(JSON.parse(run.stdout), [])
            assert.equal(readFileSync(join(root, "a.js"), "utf8"), expected)
        }
    })

    it("creates a configuration file without overwriting an existing one", () => {
        const root = folder({})

        assert.equal(forgelint(["init"], root).status, 0)
        assert.ok(existsSync(join(root, "forgelint.config.js")))
        assert.match(forgelint(["init"], root).stdout, /already exists/)
    })

    it("creates and loads an ES module configuration", () => {
        const root = folder({
            "package.json": `{ "type": "module" }`,
            "commands/a.js": "export default { code: `$pingms` }",
        })

        assert.equal(forgelint(["init"], root).status, 0)
        const config = readFileSync(join(root, "forgelint.config.js"), "utf8")
        assert.match(config, /^export default config$/m)
        assert.doesNotMatch(config, /module\.exports/)
        assert.equal(forgelint([], root).status, 0)

        // A nonzero exit confirms that the configuration overrode the default warning
        writeFileSync(join(root, "forgelint.config.js"), `export default { rules: { "glued-name": "error" } }`)
        assert.equal(forgelint([], root).status, 1)
    })

    it("discovers a CommonJS configuration", () => {
        const root = folder({
            "forgelint.config.cjs": `module.exports = { rules: { "glued-name": "error" } }`,
            "commands/a.js": "module.exports = { code: `$pingms` }",
        })

        assert.equal(forgelint([], root).status, 1)
        assert.match(forgelint(["init"], root).stdout, /forgelint\.config\.cjs already exists/)
    })

    it("finds the configuration in a parent directory", () => {
        assert.match(forgelint([], join(EXAMPLE, "commands")).stdout, /15 errors, 6 warnings, 2 info/)
    })

    it("accepts flags before init and selects the export syntax by file extension", () => {
        const root = folder({})

        assert.equal(forgelint(["--json", "init"], root).status, 0)
        assert.ok(existsSync(join(root, "forgelint.config.js")))

        assert.equal(forgelint(["init", "--config", "lint.config.mjs"], root).status, 0)
        assert.match(readFileSync(join(root, "lint.config.mjs"), "utf8"), /^export default config$/m)
    })

    it("keeps stdout valid JSON and sends loading warnings to stderr", () => {
        const root = folder({
            "forgelint.config.js": `module.exports = { extensions: ["forge.nope"] }`,
            "a.js": "module.exports = { code: `$ping` }",
        })
        const run = forgelint(["--json"], root)

        assert.deepEqual(JSON.parse(run.stdout), [])
        assert.match(run.stderr, /forge\.nope is not installed/)
    })

    it("exits after flushing output even when a loaded module starts a timer", () => {
        const root = folder({
            "forgelint.config.js": `module.exports = { functions: "./functions" }`,
            "functions/tick.js": `setInterval(() => {}, 1000)\nmodule.exports = { name: "tick", code: "" }`,
            "a.js": "module.exports = { code: `$ping` }",
        })
        const run = spawnSync(process.execPath, [CLI], { cwd: root, encoding: "utf8", timeout: 20_000 })

        assert.equal(run.status, 0, "killed by the timeout")
    })

    it("rejects unknown options and missing configuration files", () => {
        assert.match(forgelint(["--watch"]).stderr, /Unknown option --watch/)
        assert.match(forgelint(["--config", "nope.js"]).stderr, /Configuration file .* does not exist$/m)
        assert.match(forgelint(["--config", "--json"]).stderr, /Option --config requires a file path/)
    })
})
