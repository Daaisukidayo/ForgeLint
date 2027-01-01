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
`;
(0, node_test_1.describe)("ForgeLint CLI", () => {
    (0, node_test_1.it)("lists supported flags and commands without checking files", () => {
        for (const flag of ["-h", "--help"]) {
            const run = forgelint([flag]);
            strict_1.default.equal(run.status, 0);
            for (const option of ["init", "--fix", "--fix-brackets", "--check", "--json", "--config", "--help"]) {
                strict_1.default.ok(run.stdout.includes(option));
            }
        }
    });
    (0, node_test_1.it)("checks configured paths and exits with status 1 on errors", () => {
        const run = forgelint([]);
        strict_1.default.equal(run.status, 1, run.stderr);
        strict_1.default.match(run.stdout, /13 code blocks in 11 files, \d+ registered functions/);
        strict_1.default.match(run.stdout, /Run forgelint --fix to correct function name casing/);
        strict_1.default.match(run.stdout, /commands\/typos\.js\n\s+6:16\s+error\s+Unknown function with name \$sendMesage \(did you mean \$sendMessage\?\)\s+unknown-function/);
        strict_1.default.match(run.stdout, /15 errors, 6 warnings, 2 info/);
        strict_1.default.match(run.stdout, /Unknown event with name guildMemberAd \(did you mean guildMemberAdd\?\)/);
        strict_1.default.match(run.stdout, /Variable bonus is declared but never used/);
        strict_1.default.match(run.stdout, /Argument "number" of \$double must be a number \(got "two"\)/);
        strict_1.default.doesNotMatch(run.stdout, /ping\.js/);
    });
    (0, node_test_1.it)("checks explicit paths and exits successfully without errors", () => {
        const run = forgelint(["commands/ping.js", "commands/messy.js"]);
        strict_1.default.equal(run.status, 0, run.stdout + run.stderr);
        strict_1.default.match(run.stdout, /2 info/);
    });
    (0, node_test_1.it)("prints structured problems with --json", () => {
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
    (0, node_test_1.it)("fails --check until --fix formats the file", () => {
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
    (0, node_test_1.it)("escapes premature closing brackets only with --fix-brackets", () => {
        const file = "module.exports = { code: `$description[[Docs](url)]` }";
        const root = (0, harness_1.folder)({ "a.js": file });
        strict_1.default.equal(forgelint(["--fix"], root).status, 1);
        strict_1.default.equal((0, node_fs_1.readFileSync)((0, node_path_1.join)(root, "a.js"), "utf8"), file);
        strict_1.default.equal(forgelint(["--fix-brackets"], root).status, 0);
        strict_1.default.equal((0, node_fs_1.readFileSync)((0, node_path_1.join)(root, "a.js"), "utf8"), "module.exports = { code: `$description[[Docs\\\\](url)]` }");
    });
    (0, node_test_1.it)("leaves an unmatched bracket after the last call unchanged", () => {
        const file = "module.exports = { code: `$ping Hello]` }";
        const root = (0, harness_1.folder)({ "a.js": file });
        strict_1.default.equal(forgelint(["--fix-brackets"], root).status, 0);
        strict_1.default.equal((0, node_fs_1.readFileSync)((0, node_path_1.join)(root, "a.js"), "utf8"), file);
    });
    (0, node_test_1.it)("completes a single backslash before a misplaced bracket", () => {
        for (const quote of ['"', "`"]) {
            const root = (0, harness_1.folder)({ "a.js": `module.exports = { code: ${quote}$description[[Docs\\](url)]${quote} }` });
            strict_1.default.equal(forgelint(["--fix-brackets"], root).status, 0);
            strict_1.default.equal((0, node_fs_1.readFileSync)((0, node_path_1.join)(root, "a.js"), "utf8"), `module.exports = { code: ${quote}$description[[Docs\\\\](url)]${quote} }`);
        }
    });
    (0, node_test_1.it)("preserves encoded brackets and fixes literal brackets after a Unicode escape", () => {
        const file = 'module.exports = { code: "\\u{1F44D} \\x5D $description[[Docs](url)] $PING" }';
        const root = (0, harness_1.folder)({ "a.js": file });
        const expected = file.replace("Docs]", "Docs\\\\]").replace("$PING", "$ping");
        for (let pass = 0; pass < 2; pass++) {
            const run = forgelint(["--fix-brackets", "--json"], root);
            const [report] = JSON.parse(run.stdout);
            strict_1.default.deepEqual(report.problems.map((p) => p.rule), ["stray-bracket"]);
            strict_1.default.equal((0, node_fs_1.readFileSync)((0, node_path_1.join)(root, "a.js"), "utf8"), expected);
        }
    });
    (0, node_test_1.it)("keeps count separators intact when fixing other brackets", () => {
        const file = 'module.exports = { code: "$@[a]b]ping $@[[]ping $@[]]ping $description[[Docs](url)]" }';
        const root = (0, harness_1.folder)({ "a.js": file });
        const expected = file.replace("Docs]", "Docs\\\\]");
        for (let pass = 0; pass < 2; pass++) {
            const run = forgelint(["--fix-brackets", "--json"], root);
            strict_1.default.equal(run.status, 0);
            strict_1.default.deepEqual(JSON.parse(run.stdout), []);
            strict_1.default.equal((0, node_fs_1.readFileSync)((0, node_path_1.join)(root, "a.js"), "utf8"), expected);
        }
    });
    (0, node_test_1.it)("creates a configuration file without overwriting an existing one", () => {
        const root = (0, harness_1.folder)({});
        strict_1.default.equal(forgelint(["init"], root).status, 0);
        strict_1.default.ok((0, node_fs_1.existsSync)((0, node_path_1.join)(root, "forgelint.config.js")));
        strict_1.default.match(forgelint(["init"], root).stdout, /already exists/);
    });
    (0, node_test_1.it)("creates and loads an ES module configuration", () => {
        const root = (0, harness_1.folder)({
            "package.json": `{ "type": "module" }`,
            "commands/a.js": "export default { code: `$pingms` }",
        });
        strict_1.default.equal(forgelint(["init"], root).status, 0);
        const config = (0, node_fs_1.readFileSync)((0, node_path_1.join)(root, "forgelint.config.js"), "utf8");
        strict_1.default.match(config, /^export default config$/m);
        strict_1.default.doesNotMatch(config, /module\.exports/);
        strict_1.default.equal(forgelint([], root).status, 0);
        // A nonzero exit confirms that the configuration overrode the default warning
        (0, node_fs_1.writeFileSync)((0, node_path_1.join)(root, "forgelint.config.js"), `export default { rules: { "glued-name": "error" } }`);
        strict_1.default.equal(forgelint([], root).status, 1);
    });
    (0, node_test_1.it)("discovers a CommonJS configuration", () => {
        const root = (0, harness_1.folder)({
            "forgelint.config.cjs": `module.exports = { rules: { "glued-name": "error" } }`,
            "commands/a.js": "module.exports = { code: `$pingms` }",
        });
        strict_1.default.equal(forgelint([], root).status, 1);
        strict_1.default.match(forgelint(["init"], root).stdout, /forgelint\.config\.cjs already exists/);
    });
    (0, node_test_1.it)("finds the configuration in a parent directory", () => {
        strict_1.default.match(forgelint([], (0, node_path_1.join)(harness_1.EXAMPLE, "commands")).stdout, /15 errors, 6 warnings, 2 info/);
    });
    (0, node_test_1.it)("accepts flags before init and selects the export syntax by file extension", () => {
        const root = (0, harness_1.folder)({});
        strict_1.default.equal(forgelint(["--json", "init"], root).status, 0);
        strict_1.default.ok((0, node_fs_1.existsSync)((0, node_path_1.join)(root, "forgelint.config.js")));
        strict_1.default.equal(forgelint(["init", "--config", "lint.config.mjs"], root).status, 0);
        strict_1.default.match((0, node_fs_1.readFileSync)((0, node_path_1.join)(root, "lint.config.mjs"), "utf8"), /^export default config$/m);
    });
    (0, node_test_1.it)("keeps stdout valid JSON and sends loading warnings to stderr", () => {
        const root = (0, harness_1.folder)({
            "forgelint.config.js": `module.exports = { extensions: ["forge.nope"] }`,
            "a.js": "module.exports = { code: `$ping` }",
        });
        const run = forgelint(["--json"], root);
        strict_1.default.deepEqual(JSON.parse(run.stdout), []);
        strict_1.default.match(run.stderr, /forge\.nope is not installed/);
    });
    (0, node_test_1.it)("exits after flushing output even when a loaded module starts a timer", () => {
        const root = (0, harness_1.folder)({
            "forgelint.config.js": `module.exports = { functions: "./functions" }`,
            "functions/tick.js": `setInterval(() => {}, 1000)\nmodule.exports = { name: "tick", code: "" }`,
            "a.js": "module.exports = { code: `$ping` }",
        });
        const run = (0, node_child_process_1.spawnSync)(process.execPath, [CLI], { cwd: root, encoding: "utf8", timeout: 20_000 });
        strict_1.default.equal(run.status, 0, "killed by the timeout");
    });
    (0, node_test_1.it)("rejects unknown options and missing configuration files", () => {
        strict_1.default.match(forgelint(["--watch"]).stderr, /Unknown option --watch/);
        strict_1.default.match(forgelint(["--config", "nope.js"]).stderr, /Configuration file .* does not exist$/m);
        strict_1.default.match(forgelint(["--config", "--json"]).stderr, /Option --config requires a file path/);
    });
});
//# sourceMappingURL=cli.test.js.map