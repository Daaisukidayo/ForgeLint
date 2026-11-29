"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.parseMessage = parseMessage;
const child_process_1 = require("child_process");
const fs_1 = require("fs");
const path_1 = require("path");
const process_1 = require("process");
const promises_1 = require("readline/promises");
const path = "./metadata";
const fileName = (0, path_1.join)(path, "changelogs.json");
async function prompt(question) {
    const rl = (0, promises_1.createInterface)({ input: process_1.stdin, output: process_1.stdout });
    const answer = await rl.question(question);
    rl.close();
    return answer;
}
function git(...args) {
    const run = (0, child_process_1.spawnSync)("git", args, { encoding: "utf8" });
    return run.status === 0 ? run.stdout.trim() : null;
}
const shown = (...args) => (0, child_process_1.execFileSync)("git", args, { stdio: "inherit" });
function parseMessage(input) {
    let hide = false;
    const message = input
        .trim()
        .split(/\s+/)
        .filter((word) => {
        if (!/^--\w/.test(word))
            return true;
        if (word.toLowerCase() !== "--hide")
            throw new Error(`Unknown flag with name ${word} (only --hide is allowed)`);
        hide = true;
        return false;
    })
        .join(" ");
    if (!message)
        throw new Error("Commit message is empty");
    return { message, hide };
}
async function main() {
    const { message, hide } = parseMessage(await prompt("Please write the commit message: "));
    const input = (await prompt("Write the branch name to push to (defaults to dev): ")).trim() || "dev";
    const branch = git("check-ref-format", "--branch", input);
    if (!branch)
        throw new Error(`Branch name ${input} is not valid`);
    const author = git("config", "user.name");
    if (!author)
        throw new Error("Git option user.name is not set");
    const status = git("status", "--porcelain");
    if (status === null)
        throw new Error("Command git status failed");
    if (!status)
        throw new Error("There is nothing to commit");
    if (git("fetch", "origin") === null)
        throw new Error("Could not fetch origin");
    const local = git("rev-parse", "--verify", "--quiet", `refs/heads/${branch}`);
    const remote = git("rev-parse", "--verify", "--quiet", `refs/remotes/origin/${branch}`);
    if (local && remote && git("merge-base", "--is-ancestor", remote, local) === null) {
        throw new Error(`Branch ${branch} is behind origin/${branch} (pull it first)`);
    }
    const from = git("branch", "--show-current");
    shown("switch", ...(local || remote ? [branch] : ["-c", branch]));
    // where it started, without the branch this run made. `-d` keeps it if it has commits after all
    const back = () => {
        if (!from || from === branch)
            return;
        shown("switch", from);
        if (!local && !remote)
            git("branch", "-d", branch);
    };
    const old = (0, fs_1.existsSync)(fileName) ? (0, fs_1.readFileSync)(fileName, "utf8") : null;
    let json;
    try {
        json = old === null ? {} : JSON.parse(old);
    }
    catch (error) {
        back();
        throw error;
    }
    if (!hide) {
        const { version } = require("../../package.json");
        json[version] = [{ message, timestamp: new Date(), author }, ...(json[version] ?? [])];
        (0, fs_1.mkdirSync)(path, { recursive: true });
        (0, fs_1.writeFileSync)(fileName, JSON.stringify(json), "utf-8");
    }
    try {
        shown("add", ".");
        shown("commit", "-m", message);
    }
    catch (error) {
        if (!hide && old === null)
            (0, fs_1.rmSync)(fileName);
        else if (!hide)
            (0, fs_1.writeFileSync)(fileName, old, "utf-8");
        if (!hide)
            git("reset", "-q", "--", fileName);
        back();
        throw error;
    }
    try {
        shown("push", "-u", "origin", branch);
    }
    catch {
        throw new Error(`Push to origin/${branch} failed (the commit is made, run only the push again: git push -u origin ${branch})`);
    }
}
if (require.main === module) {
    main().catch((error) => {
        console.error(error instanceof Error ? error.message : error);
        process.exitCode = 1;
    });
}
//# sourceMappingURL=commit.js.map