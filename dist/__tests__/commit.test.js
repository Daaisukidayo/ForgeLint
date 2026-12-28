"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_fs_1 = require("node:fs");
const node_path_1 = require("node:path");
const node_test_1 = require("node:test");
const commit_1 = require("../@build/commit");
const harness_1 = require("./support/harness");
(0, node_test_1.describe)("Commit message parsing", () => {
    (0, node_test_1.it)("removes --hide anywhere in the message", () => {
        strict_1.default.deepEqual((0, commit_1.parseMessage)("  Fixed X  --hide "), { message: "Fixed X", hide: true });
        strict_1.default.deepEqual((0, commit_1.parseMessage)("--HIDE Fixed X"), { message: "Fixed X", hide: true });
        strict_1.default.deepEqual((0, commit_1.parseMessage)("Fixed a -- b and x--y"), { message: "Fixed a -- b and x--y", hide: false });
    });
    (0, node_test_1.it)("rejects unknown flags and empty messages", () => {
        strict_1.default.throws(() => (0, commit_1.parseMessage)("Fixed X --hdie"), /--hdie is not a valid flag\./);
        strict_1.default.throws(() => (0, commit_1.parseMessage)("Fixed X --hide."), /--hide\. is not a valid flag\./);
        strict_1.default.throws(() => (0, commit_1.parseMessage)(" --hide "), /Enter a commit message\./);
    });
});
/** Run the build script in a temporary project without starting Git or npm. */
function project() {
    const manifest = JSON.stringify({ version: "1", scripts: { compile: "tsc", generate: "docs" } });
    const log = "metadata/changelogs.json";
    const root = (0, harness_1.folder)({ "package.json": manifest, [log]: "{}" });
    const calls = [];
    const replies = new Map([
        ["config", "name"],
        ["branch", "dev"],
        ["status", "M file"],
        ["rev-parse", "target"],
        ["show", manifest],
        ["write-tree", "saved"],
    ]);
    const commands = {
        git(cmd, ...args) {
            calls.push([cmd, ...args].join(" "));
            if (cmd === "check-ref-format")
                return args[1];
            return replies.has(cmd) ? replies.get(cmd) : "";
        },
        shown(...args) {
            calls.push(args.join(" "));
        },
        npm(script, branch) {
            calls.push(`${script} ${branch}`);
        },
    };
    function run(hide = false, branch = "main") {
        const cwd = process.cwd();
        try {
            process.chdir(root);
            (0, commit_1.commit)(branch, "Update", hide, commands);
        }
        finally {
            process.chdir(cwd);
        }
    }
    return { calls, replies, commands, run, log: (0, node_path_1.join)(root, log) };
}
(0, node_test_1.describe)("Commit workflow", () => {
    (0, node_test_1.it)("stops before switching when the current branch is unknown or HEAD is detached", () => {
        for (const from of [null, ""]) {
            const { run, replies, calls } = project();
            replies.set("branch", from);
            strict_1.default.throws(run, /branch/);
            strict_1.default.equal(calls.at(-1), "branch --show-current");
        }
    });
    (0, node_test_1.it)("checks the target scripts before switching and keeps local manifest changes on the same branch", () => {
        const { run, replies, calls } = project();
        replies.set("diff", null);
        replies.set("show", "{}");
        strict_1.default.throws(run, /Missing npm script "compile" on main/);
        (0, strict_1.default)(!calls.includes("switch main"));
        run(false, "dev");
        strict_1.default.deepEqual(calls.slice(-4), ["generate dev", "add .", "commit -m Update", "push -u origin dev"]);
    });
    (0, node_test_1.it)("returns to the original branch if the changelog cannot be read and skips it with --hide", () => {
        const { run, log, calls } = project();
        (0, node_fs_1.unlinkSync)(log);
        (0, node_fs_1.mkdirSync)(log);
        strict_1.default.throws(run, /EISDIR|EPERM|EACCES/);
        strict_1.default.equal(calls.at(-1), "switch dev");
        run(true);
        strict_1.default.equal(calls.at(-1), "push -u origin main");
    });
    for (const failure of ["compile", "generate", "add", "commit"]) {
        (0, node_test_1.it)(`restores the changelog, index and branch when ${failure} fails`, (t) => {
            const { run, commands, calls, log } = project();
            const { npm, shown } = commands;
            t.mock.method(commands, "npm", (script, branch) => {
                npm(script, branch);
                if (script === failure)
                    throw new Error(failure);
            });
            t.mock.method(commands, "shown", (...args) => {
                shown(...args);
                if (args[0] === failure)
                    throw new Error(failure);
            });
            strict_1.default.throws(run, { message: failure });
            strict_1.default.equal((0, node_fs_1.readFileSync)(log, "utf8"), "{}");
            strict_1.default.deepEqual(calls.slice(-2), ["read-tree saved", "switch dev"]);
        });
    }
    (0, node_test_1.it)("removes a changelog created by a failed commit", () => {
        const { run, commands, log } = project();
        (0, node_fs_1.unlinkSync)(log);
        commands.shown = (cmd) => {
            if (cmd !== "commit")
                return;
            (0, strict_1.default)((0, node_fs_1.existsSync)(log));
            throw new Error("Commit failed");
        };
        strict_1.default.throws(run, /Commit failed/);
        (0, strict_1.default)(!(0, node_fs_1.existsSync)(log));
    });
    (0, node_test_1.it)("reports each recovery failure and preserves the original error", (t) => {
        const { run, commands, replies, log, calls } = project();
        const errors = [];
        t.mock.method(console, "error", (message) => errors.push(message));
        replies.set("read-tree", null);
        replies.set("switch", null);
        commands.shown = (cmd) => {
            if (cmd !== "commit")
                return;
            (0, node_fs_1.unlinkSync)(log);
            (0, node_fs_1.mkdirSync)(log);
            throw new Error("Commit failed");
        };
        strict_1.default.throws(run, /Commit failed/);
        strict_1.default.deepEqual(calls.slice(-2), ["read-tree saved", "switch dev"]);
        strict_1.default.deepEqual(errors, [
            `Could not restore ${(0, node_path_1.join)("metadata", "changelogs.json")}.`,
            "Could not restore the Git index.",
            "Could not switch back to dev.",
        ]);
    });
    (0, node_test_1.it)("keeps the commit and changelog if the push fails", () => {
        const { run, commands, log, calls } = project();
        const { shown } = commands;
        commands.shown = (...args) => {
            shown(...args);
            if (args[0] === "push")
                throw new Error("Push failed");
        };
        strict_1.default.throws(run, /Run only the push again: git push -u origin main/);
        strict_1.default.equal(JSON.parse((0, node_fs_1.readFileSync)(log, "utf8"))["1"][0].message, "Update");
        strict_1.default.equal(calls.at(-1), "push -u origin main");
    });
});
//# sourceMappingURL=commit.test.js.map