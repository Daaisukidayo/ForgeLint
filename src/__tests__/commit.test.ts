import assert from "node:assert/strict"
import { existsSync, mkdirSync, readFileSync, unlinkSync } from "node:fs"
import { join } from "node:path"
import { describe, it } from "node:test"
import { commit, parseMessage } from "../@build/commit"
import { folder } from "./support/harness"

describe("Commit message parsing", () => {
    it("removes --hide anywhere in the message", () => {
        assert.deepEqual(parseMessage("  Fixed X  --hide "), { message: "Fixed X", hide: true })
        assert.deepEqual(parseMessage("--HIDE Fixed X"), { message: "Fixed X", hide: true })
        assert.deepEqual(parseMessage("Fixed a -- b and x--y"), { message: "Fixed a -- b and x--y", hide: false })
    })

    it("rejects unknown flags and empty messages", () => {
        assert.throws(() => parseMessage("Fixed X --hdie"), /--hdie is not a valid flag\./)
        assert.throws(() => parseMessage("Fixed X --hide."), /--hide\. is not a valid flag\./)
        assert.throws(() => parseMessage(" --hide "), /Enter a commit message\./)
    })
})

/** Run the build script in a temporary project without starting Git or npm. */
function project() {
    const manifest = JSON.stringify({ version: "1", scripts: { compile: "tsc", generate: "docs" } })
    const log = "metadata/changelogs.json"
    const root = folder({ "package.json": manifest, [log]: "{}" })
    const calls: string[] = []
    const replies = new Map<string, string | null>([
        ["config", "name"],
        ["branch", "dev"],
        ["status", "M file"],
        ["rev-parse", "target"],
        ["show", manifest],
        ["write-tree", "saved"],
    ])
    const commands = {
        git(cmd: string, ...args: string[]) {
            calls.push([cmd, ...args].join(" "))
            if (cmd === "check-ref-format") return args[1]
            return replies.has(cmd) ? replies.get(cmd)! : ""
        },
        shown(...args: string[]) {
            calls.push(args.join(" "))
        },
        npm(script: string, branch: string) {
            calls.push(`${script} ${branch}`)
        },
    }

    function run(hide = false, branch = "main") {
        const cwd = process.cwd()
        try {
            process.chdir(root)
            commit(branch, "Update", hide, commands)
        } finally {
            process.chdir(cwd)
        }
    }
    return { calls, replies, commands, run, log: join(root, log) }
}

describe("Commit workflow", () => {
    it("stops before switching when the current branch is unknown or HEAD is detached", () => {
        for (const from of [null, ""]) {
            const { run, replies, calls } = project()
            replies.set("branch", from)
            assert.throws(run, /branch/)
            assert.equal(calls.at(-1), "branch --show-current")
        }
    })

    it("checks the target scripts before switching and keeps local manifest changes on the same branch", () => {
        const { run, replies, calls } = project()
        replies.set("diff", null)
        replies.set("show", "{}")
        assert.throws(run, /Missing npm script "compile" on main/)
        assert(!calls.includes("switch main"))
        run(false, "dev")
        assert.deepEqual(calls.slice(-4), ["generate dev", "add .", "commit -m Update", "push -u origin dev"])
    })

    it("returns to the original branch if the changelog cannot be read and skips it with --hide", () => {
        const { run, log, calls } = project()
        unlinkSync(log)
        mkdirSync(log)
        assert.throws(run, /EISDIR|EPERM|EACCES/)
        assert.equal(calls.at(-1), "switch dev")
        run(true)
        assert.equal(calls.at(-1), "push -u origin main")
    })

    for (const failure of ["compile", "generate", "add", "commit"]) {
        it(`restores the changelog, index and branch when ${failure} fails`, (t) => {
            const { run, commands, calls, log } = project()
            const { npm, shown } = commands
            t.mock.method(commands, "npm", (script: string, branch: string) => {
                npm(script, branch)
                if (script === failure) throw new Error(failure)
            })
            t.mock.method(commands, "shown", (...args: string[]) => {
                shown(...args)
                if (args[0] === failure) throw new Error(failure)
            })
            assert.throws(run, { message: failure })
            assert.equal(readFileSync(log, "utf8"), "{}")
            assert.deepEqual(calls.slice(-2), ["read-tree saved", "switch dev"])
        })
    }

    it("removes a changelog created by a failed commit", () => {
        const { run, commands, log } = project()
        unlinkSync(log)
        commands.shown = (cmd) => {
            if (cmd !== "commit") return
            assert(existsSync(log))
            throw new Error("Commit failed")
        }
        assert.throws(run, /Commit failed/)
        assert(!existsSync(log))
    })

    it("reports each recovery failure and preserves the original error", (t) => {
        const { run, commands, replies, log, calls } = project()
        const errors: string[] = []
        t.mock.method(console, "error", (message: string) => errors.push(message))
        replies.set("read-tree", null)
        replies.set("switch", null)
        commands.shown = (cmd) => {
            if (cmd !== "commit") return
            unlinkSync(log)
            mkdirSync(log)
            throw new Error("Commit failed")
        }
        assert.throws(run, /Commit failed/)
        assert.deepEqual(calls.slice(-2), ["read-tree saved", "switch dev"])
        assert.deepEqual(errors, [
            `Could not restore ${join("metadata", "changelogs.json")}.`,
            "Could not restore the Git index.",
            "Could not switch back to dev.",
        ])
    })

    it("keeps the commit and changelog if the push fails", () => {
        const { run, commands, log, calls } = project()
        const { shown } = commands
        commands.shown = (...args) => {
            shown(...args)
            if (args[0] === "push") throw new Error("Push failed")
        }
        assert.throws(run, /Run only the push again: git push -u origin main/)
        assert.equal(JSON.parse(readFileSync(log, "utf8"))["1"][0].message, "Update")
        assert.equal(calls.at(-1), "push -u origin main")
    })
})
