"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_child_process_1 = require("node:child_process");
const node_path_1 = require("node:path");
const node_test_1 = require("node:test");
const __1 = require("..");
const harness_1 = require("./support/harness");
(0, node_test_1.describe)("Regression tests", () => {
    (0, node_test_1.it)("reports only compilation errors inside $c", () => {
        strict_1.default.deepEqual((0, harness_1.rulesIn)("$c[todo: $fooBar, $round[abc], $AUTHORID]"), []);
        strict_1.default.deepEqual((0, harness_1.rulesIn)("$c[$get[a;b]]"), [__1.Rule.tooManyArguments]);
        strict_1.default.deepEqual((0, harness_1.rulesIn)("$c[$getUserVar]"), [__1.Rule.unknownFunction]);
    });
    (0, node_test_1.it)("accepts a single string for list options", () => {
        const root = (0, harness_1.folder)({
            "commands/a.js": "module.exports = { setup: `$runtime[x]`, code: `$nope` }",
        });
        const [report] = new __1.Project({ known: "runtime", properties: "setup", extensions: "forge.nope" }, root).check();
        strict_1.default.deepEqual(report.problems, []);
    });
    (0, node_test_1.it)("excludes build directories only at the project root", () => {
        const root = (0, harness_1.folder)({ "commands/docs/help.js": "", "docs/x.js": "" });
        const files = new __1.Project({}, root).files().map((file) => (0, node_path_1.relative)(root, file).split(node_path_1.sep).join("/"));
        strict_1.default.deepEqual(files, ["commands/docs/help.js"]);
    });
    (0, node_test_1.it)("rejects package names that resolve outside node_modules", () => {
        const root = (0, harness_1.folder)({ "commands/a.js": "" });
        const project = new __1.Project({ extensions: ["../../evil"] }, root);
        project.check();
        strict_1.default.match(project.notes[0], /\.\.\/\.\.\/evil is not installed/);
    });
    (0, node_test_1.it)("requires a file path for --config", () => {
        const run = (0, node_child_process_1.spawnSync)(process.execPath, [(0, node_path_1.join)(__dirname, "..", "cli.js"), "--config"], {
            cwd: harness_1.EXAMPLE,
            encoding: "utf8",
        });
        strict_1.default.equal(run.status, 1);
        strict_1.default.match(run.stderr, /Option --config requires a file path/);
    });
});
//# sourceMappingURL=regressions.test.js.map