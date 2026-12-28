"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.parseMessage = parseMessage;
exports.commit = commit;
const node_child_process_1 = require("node:child_process");
const node_fs_1 = require("node:fs");
const node_path_1 = require("node:path");
const prompt_1 = __importDefault(require("./prompt"));
const path = "./metadata";
const fileName = (0, node_path_1.join)(path, "changelogs.json");
function git(...args) {
    const run = (0, node_child_process_1.spawnSync)("git", args, { encoding: "utf8" });
    return run.status === 0 ? run.stdout.trim() : null;
}
const shown = (...args) => {
    (0, node_child_process_1.execFileSync)("git", args, { stdio: "inherit" });
};
const npm = (script, branch) => {
    (0, node_child_process_1.execFileSync)(process.execPath, [process.env.npm_execpath, "run", script], {
        stdio: "inherit",
        env: { ...process.env, DOCS_BRANCH: branch },
    });
};
const commands = { git, shown, npm };
function parseMessage(input) {
    let hide = false;
    const message = input
        .trim()
        .split(/\s+/)
        .filter((word) => {
        if (!/^--\w/.test(word))
            return true;
        if (word.toLowerCase() !== "--hide")
            throw new Error(`${word} is not a valid flag.`);
        hide = true;
        return false;
    })
        .join(" ");
    if (!message)
        throw new Error("Enter a commit message.");
    return { message, hide };
}
async function main() {
    if (!process.env.npm_execpath)
        throw new Error("Run this script through npm.");
    const { message, hide } = parseMessage(await (0, prompt_1.default)("Please write the commit message: "));
    const input = (await (0, prompt_1.default)("Write the branch name to push to (defaults to dev): ")).trim() || "dev";
    commit(input, message, hide);
}
function commit(input, message, hide, { git, shown, npm } = commands) {
    const branch = git("check-ref-format", "--branch", input);
    if (!branch)
        throw new Error(`${input} is not a valid branch name.`);
    const author = git("config", "user.name");
    if (!author)
        throw new Error("Set user.name in the Git config.");
    const from = git("branch", "--show-current");
    if (from === null)
        throw new Error("Could not read the current branch.");
    if (!from)
        throw new Error("Switch to a branch before committing.");
    const status = git("status", "--porcelain");
    if (status === null)
        throw new Error("Could not read the Git status.");
    if (!status)
        throw new Error("There is nothing to commit.");
    if (git("fetch", "origin") === null)
        throw new Error("Could not fetch origin.");
    const local = git("rev-parse", "--verify", "--quiet", `refs/heads/${branch}`);
    const remote = git("rev-parse", "--verify", "--quiet", `refs/remotes/origin/${branch}`);
    if (local && remote && git("merge-base", "--is-ancestor", remote, local) === null) {
        throw new Error(`Branch ${branch} is behind origin/${branch}. Pull it first.`);
    }
    // A switch keeps local package.json edits when both branches have the same manifest
    const target = local || remote;
    const manifest = from !== branch && target && git("diff", "--quiet", "HEAD", target, "--", "package.json") === null
        ? git("show", `${target}:package.json`)
        : (0, node_fs_1.readFileSync)("package.json", "utf8");
    if (!manifest)
        throw new Error(`Could not read package.json on ${branch}.`);
    const { scripts, version } = JSON.parse(manifest);
    for (const script of from === branch ? ["generate"] : ["compile", "generate"]) {
        if (!scripts?.[script])
            throw new Error(`Missing npm script "${script}" on ${branch}.`);
    }
    if (from !== branch)
        shown("switch", ...(local || remote ? [branch] : ["-c", branch]));
    let index = null;
    let restoreChangelog;
    try {
        index = git("write-tree");
        if (!index)
            throw new Error("Resolve the merge conflicts first.");
        const changelog = !hide && (0, node_fs_1.existsSync)(fileName) ? (0, node_fs_1.readFileSync)(fileName, "utf8") : undefined;
        const json = JSON.parse(changelog ?? "{}");
        if (from !== branch)
            npm("compile", branch);
        npm("generate", branch);
        if (!hide) {
            restoreChangelog = () => {
                if (changelog === undefined)
                    (0, node_fs_1.rmSync)(fileName, { force: true });
                else
                    (0, node_fs_1.writeFileSync)(fileName, changelog, "utf8");
            };
            json[version] = [{ message, timestamp: new Date(), author }, ...(json[version] ?? [])];
            (0, node_fs_1.mkdirSync)(path, { recursive: true });
            (0, node_fs_1.writeFileSync)(fileName, JSON.stringify(json), "utf8");
        }
        shown("add", ".");
        shown("commit", "-m", message);
    }
    catch (error) {
        try {
            restoreChangelog?.();
        }
        catch (failure) {
            console.error(`Could not restore ${fileName}.`, failure);
        }
        if (index && git("read-tree", index) === null)
            console.error("Could not restore the Git index.");
        if (from !== branch) {
            if (git("switch", from) === null)
                console.error(`Could not switch back to ${from}.`);
            else if (!local && git("branch", "-d", branch) === null)
                console.error(`Could not delete branch ${branch}.`);
        }
        throw error;
    }
    try {
        shown("push", "-u", "origin", branch);
    }
    catch {
        throw new Error(`The commit is made, but the push to origin/${branch} failed. Run only the push again: git push -u origin ${branch}`);
    }
}
if (require.main === module) {
    main().catch((error) => {
        console.error(error instanceof Error ? error.message : error);
        process.exitCode = 1;
    });
}
//# sourceMappingURL=commit.js.map