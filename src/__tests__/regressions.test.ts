import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import { join, relative, sep } from "node:path"
import { describe, it } from "node:test"
import { Project, Rule } from ".."
import { EXAMPLE, folder, rulesIn } from "./support/harness"

describe("Regression tests", () => {
    it("reports only compilation errors inside $c", () => {
        assert.deepEqual(rulesIn("$c[todo: $fooBar, $round[abc], $AUTHORID]"), [])
        assert.deepEqual(rulesIn("$c[$get[a;b]]"), [Rule.tooManyArguments])
        assert.deepEqual(rulesIn("$c[$getUserVar]"), [Rule.unknownFunction])
    })

    it("accepts a single string for list options", () => {
        const root = folder({
            "commands/a.js": "module.exports = { setup: `$runtime[x]`, code: `$nope` }",
        })
        const [report] = new Project({ known: "runtime", properties: "setup", extensions: "forge.nope" }, root).check()

        assert.deepEqual(report.problems, [])
    })

    it("excludes build directories only at the project root", () => {
        const root = folder({ "commands/docs/help.js": "", "docs/x.js": "" })
        const files = new Project({}, root).files().map((file) => relative(root, file).split(sep).join("/"))

        assert.deepEqual(files, ["commands/docs/help.js"])
    })

    it("rejects package names that resolve outside node_modules", () => {
        const root = folder({ "commands/a.js": "" })
        const project = new Project({ extensions: ["../../evil"] }, root)
        project.check()

        assert.match(project.notes[0], /\.\.\/\.\.\/evil is not installed/)
    })

    it("requires a file path for --config", () => {
        const run = spawnSync(process.execPath, [join(__dirname, "..", "cli.js"), "--config"], {
            cwd: EXAMPLE,
            encoding: "utf8",
        })

        assert.equal(run.status, 1)
        assert.match(run.stderr, /Option --config requires a file path/)
    })
})
