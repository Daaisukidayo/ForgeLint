"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_child_process_1 = require("node:child_process");
const node_fs_1 = require("node:fs");
const node_path_1 = require("node:path");
const node_test_1 = require("node:test");
const harness_1 = require("./support/harness");
const CLI = (0, node_path_1.join)(__dirname, "..", "cli.js");
/** Runs the CLI without colors, in the example bot by default. */
const forgelint = (args, cwd = harness_1.EXAMPLE) => (0, node_child_process_1.spawnSync)(process.execPath, [CLI, ...args], { cwd, encoding: "utf8", env: { ...process.env, NO_COLOR: "1" } });
/** `example/commands/messy.js`, formatted. */
const TIDY = `// works, but npx forgelint --fix tidies it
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
`;
(0, node_test_1.describe)("forgelint", () => {
    (0, node_test_1.it)("checks the config's files and exits with 1 on errors", () => {
        const run = forgelint([]);
        strict_1.default.equal(run.status, 1, run.stderr);
        strict_1.default.match(run.stdout, /commands\/typos\.js\n\s+6:16\s+error\s+Unknown function with name \$sendMesage \(did you mean \$sendMessage\?\)\s+unknown-function/);
        strict_1.default.match(run.stdout, /15 errors, 8 warnings, 2 info/);
        strict_1.default.match(run.stdout, /Unknown event with name guildMemberAd \(did you mean guildMemberAdd\?\)/);
        strict_1.default.match(run.stdout, /Variable bonus is set but never read/);
        strict_1.default.match(run.stdout, /Argument "number" of \$double must be a number \(got "two"\)/);
        strict_1.default.doesNotMatch(run.stdout, /ping\.js/);
    });
    (0, node_test_1.it)("takes paths, and exits with 0 without errors", () => {
        const run = forgelint(["commands/ping.js", "commands/messy.js"]);
        strict_1.default.equal(run.status, 0, run.stdout + run.stderr);
        strict_1.default.match(run.stdout, /2 info/);
    });
    (0, node_test_1.it)("prints JSON", () => {
        const files = JSON.parse(forgelint(["--json"]).stdout);
        const typos = files.find((file) => file.file === "commands/typos.js");
        strict_1.default.deepEqual(typos.problems[0], {
            rule: "unknown-function",
            severity: "error",
            message: "Unknown function with name $sendMesage (did you mean $sendMessage?)",
            line: 6,
            column: 16,
        });
    });
    (0, node_test_1.it)("--check fails on unformatted files, --fix formats them", () => {
        const root = (0, harness_1.folder)({});
        (0, node_fs_1.cpSync)(harness_1.EXAMPLE, root, { recursive: true });
        const check = forgelint(["commands/messy.js", "--check"], root);
        strict_1.default.equal(check.status, 1);
        strict_1.default.match(check.stdout, /not formatted/);
        const fix = forgelint(["commands/messy.js", "--fix"], root);
        strict_1.default.equal(fix.status, 0, fix.stdout + fix.stderr);
        strict_1.default.match(fix.stdout, /Formatted 1 file/);
        strict_1.default.equal((0, node_fs_1.readFileSync)((0, node_path_1.join)(root, "commands", "messy.js"), "utf8"), TIDY);
        strict_1.default.equal(forgelint(["commands/messy.js", "--check"], root).status, 0);
    });
    (0, node_test_1.it)("--fix-brackets escapes a ] that closes a function too early, --fix leaves it", () => {
        const file = "module.exports = { code: `$description[[Docs](url)]` }";
        const root = (0, harness_1.folder)({ "a.js": file });
        strict_1.default.equal(forgelint(["--fix"], root).status, 1);
        strict_1.default.equal((0, node_fs_1.readFileSync)((0, node_path_1.join)(root, "a.js"), "utf8"), file);
        strict_1.default.equal(forgelint(["--fix-brackets"], root).status, 0);
        strict_1.default.equal((0, node_fs_1.readFileSync)((0, node_path_1.join)(root, "a.js"), "utf8"), "module.exports = { code: `$description[[Docs\\\\](url)]` }");
    });
    (0, node_test_1.it)("init creates a config, and keeps it after", () => {
        const root = (0, harness_1.folder)({});
        strict_1.default.equal(forgelint(["init"], root).status, 0);
        strict_1.default.ok((0, node_fs_1.existsSync)((0, node_path_1.join)(root, "forgelint.config.js")));
        strict_1.default.match(forgelint(["init"], root).stdout, /kept/);
    });
    (0, node_test_1.it)("init writes export default in an ESM bot, and that config loads", () => {
        const root = (0, harness_1.folder)({
            "package.json": `{ "type": "module" }`,
            "commands/a.js": "export default { code: `$pingms` }",
        });
        strict_1.default.equal(forgelint(["init"], root).status, 0);
        const config = (0, node_fs_1.readFileSync)((0, node_path_1.join)(root, "forgelint.config.js"), "utf8");
        strict_1.default.match(config, /^export default config$/m);
        strict_1.default.doesNotMatch(config, /module\.exports/);
        strict_1.default.equal(forgelint([], root).status, 0);
        // glued-name is a warning by default: failing means the rules got read
        (0, node_fs_1.writeFileSync)((0, node_path_1.join)(root, "forgelint.config.js"), `export default { rules: { "glued-name": "error" } }`);
        strict_1.default.equal(forgelint([], root).status, 1);
    });
    (0, node_test_1.it)("finds forgelint.config.cjs", () => {
        const root = (0, harness_1.folder)({
            "forgelint.config.cjs": `module.exports = { rules: { "glued-name": "error" } }`,
            "commands/a.js": "module.exports = { code: `$pingms` }",
        });
        strict_1.default.equal(forgelint([], root).status, 1);
        strict_1.default.match(forgelint(["init"], root).stdout, /kept {4}forgelint\.config\.cjs/);
    });
    (0, node_test_1.it)("finds the config in a folder above", () => {
        strict_1.default.match(forgelint([], (0, node_path_1.join)(harness_1.EXAMPLE, "commands")).stdout, /15 errors, 8 warnings, 2 info/);
    });
    (0, node_test_1.it)("init takes flags before it and --config, and picks the export by extension", () => {
        const root = (0, harness_1.folder)({});
        strict_1.default.equal(forgelint(["--json", "init"], root).status, 0);
        strict_1.default.ok((0, node_fs_1.existsSync)((0, node_path_1.join)(root, "forgelint.config.js")));
        strict_1.default.equal(forgelint(["init", "--config", "lint.config.mjs"], root).status, 0);
        strict_1.default.match((0, node_fs_1.readFileSync)((0, node_path_1.join)(root, "lint.config.mjs"), "utf8"), /^export default config$/m);
    });
    (0, node_test_1.it)("with --json, prints only JSON to stdout and notes to stderr", () => {
        const root = (0, harness_1.folder)({
            "forgelint.config.js": `module.exports = { extensions: ["forge.nope"] }`,
            "a.js": "module.exports = { code: `$ping` }",
        });
        const run = forgelint(["--json"], root);
        strict_1.default.deepEqual(JSON.parse(run.stdout), []);
        strict_1.default.match(run.stderr, /forge\.nope isn't installed/);
    });
    (0, node_test_1.it)("exits even when a loaded file keeps the process alive", () => {
        const root = (0, harness_1.folder)({
            "forgelint.config.js": `module.exports = { functions: "./functions" }`,
            "functions/tick.js": `setInterval(() => {}, 1000)\nmodule.exports = { name: "tick", code: "" }`,
            "a.js": "module.exports = { code: `$ping` }",
        });
        const run = (0, node_child_process_1.spawnSync)(process.execPath, [CLI], { cwd: root, encoding: "utf8", timeout: 20_000 });
        strict_1.default.equal(run.status, 0, "killed by the timeout");
    });
    (0, node_test_1.it)("refuses unknown options and a missing config", () => {
        strict_1.default.match(forgelint(["--watch"]).stderr, /Unknown option with name --watch/);
        strict_1.default.match(forgelint(["--config", "nope.js"]).stderr, /Config file .* does not exist/);
        strict_1.default.match(forgelint(["--config", "--json"]).stderr, /Option --config is missing its file/);
    });
});
//# sourceMappingURL=cli.test.js.map