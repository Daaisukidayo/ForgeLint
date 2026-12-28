"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const node_child_process_1 = require("node:child_process");
const node_fs_1 = require("node:fs");
const node_path_1 = require("node:path");
const prompt_1 = __importDefault(require("./prompt"));
async function main() {
    const branch = process.env.DOCS_BRANCH ??
        (process.stdin.isTTY ? await (0, prompt_1.default)("Write the branch name to use for docs (defaults to dev): ") : "");
    const typedoc = (0, node_path_1.join)((0, node_path_1.dirname)(require.resolve("typedoc/package.json")), "bin", "typedoc");
    const revision = branch.trim() || "dev";
    (0, node_child_process_1.execFileSync)(process.execPath, [typedoc, "--gitRevision", revision], { stdio: "inherit" });
    (0, node_fs_1.writeFileSync)("docs/revision.txt", revision + "\n");
}
main().catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
});
//# sourceMappingURL=docs.js.map