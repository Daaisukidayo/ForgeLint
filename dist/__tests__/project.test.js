"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_fs_1 = require("node:fs");
const node_path_1 = require("node:path");
const node_test_1 = require("node:test");
const __1 = require("..");
const harness_1 = require("./support/harness");
/** A fake extension's native function: `$fakeHello[who]`. */
const NATIVE = `const { NativeFunction } = require("@tryforge/forgescript")
module.exports.default = new NativeFunction({
    name: "$fakeHello",
    version: "1.0.0",
    description: "",
    unwrap: true,
    brackets: true,
    args: [{ name: "who", description: "", rest: false, required: true, type: 1 }],
    execute() { return this.success() },
})`;
/** A fake extension's event handler. */
const EVENT = `class FakeEventHandler { constructor(data) { this.data = data } get name() { return this.data.name } register() {} }
module.exports.default = new FakeEventHandler({ name: "fakeEvent" })`;
(0, node_test_1.describe)("Project", () => {
    (0, node_test_1.it)("discovers source files and respects built-in and configured exclusions", () => {
        const root = (0, harness_1.folder)({
            "commands/a.js": "",
            "commands/b.ts": "",
            "commands/c.fs": "",
            "commands/d.d.ts": "",
            "commands/e.json": "",
            "dist/x.js": "",
            "node_modules/y/index.js": "",
            ".cache/z.js": "",
            "legacy/old.js": "",
            "src/legacy/old.js": "",
        });
        const files = new __1.Project({ exclude: ["src/legacy"] }, root).files();
        strict_1.default.deepEqual(files.map((file) => (0, node_path_1.relative)(root, file).split(node_path_1.sep).join("/")), ["commands/a.js", "commands/b.ts", "legacy/old.js"]);
    });
    (0, node_test_1.it)("discovers CommonJS and ES module sources and skips declaration files", () => {
        const files = ["a.js", "b.cjs", "c.mjs", "d.ts", "e.cts", "f.mts"];
        const root = (0, harness_1.folder)(Object.fromEntries([...files, "a.d.ts", "b.d.cts", "c.d.mts"].map((name) => [name, ""])));
        strict_1.default.deepEqual(new __1.Project({}, root).files().map((path) => (0, node_path_1.relative)(root, path)), files);
    });
    (0, node_test_1.it)("reports line and column numbers relative to the source file", () => {
        const root = (0, harness_1.folder)({
            "commands/a.js": "module.exports = {\n    code: `\n        $sendMesage[hi]\n    `,\n}\n",
        });
        const [a] = new __1.Project({}, root).check();
        strict_1.default.deepEqual(a.problems.map((p) => [p.rule, p.line, p.column]), [[__1.Rule.unknownFunction, 3, 9]]);
    });
    (0, node_test_1.it)("resolves relative project roots", () => {
        const root = (0, harness_1.folder)({ "a.js": "module.exports = { code: `$sendMesage[hi]` }\n" });
        const [a] = new __1.Project({}, (0, node_path_1.relative)(process.cwd(), root)).check();
        strict_1.default.deepEqual(a.problems.map((p) => p.rule), [__1.Rule.unknownFunction]);
    });
    (0, node_test_1.it)("suggests escape sequences appropriate for plain and raw strings", () => {
        const root = (0, harness_1.folder)({
            "commands/a.js": "module.exports = [{ code: `$title[[x](y)]` }, { code: String.raw`$title[[x](y)]` }]\n",
        });
        const [a] = new __1.Project({}, root).check();
        strict_1.default.deepEqual(a.problems
            .filter((p) => p.rule === __1.Rule.unescapedBracket)
            .map((p) => p.message.split(": ")[1].slice(0, -1)), ["\\\\]", "\\]"]);
    });
    (0, node_test_1.it)("recognizes functions declared in source files", () => {
        const root = (0, harness_1.folder)({
            "functions/give.ts": "export default new ForgeFunction({ name: 'give', params: ['user', 'amount'], code: `$ping` })",
            "natives/double.ts": "export default new NativeFunction({ name: '$double', unwrap: true, brackets: true, args: [Arg.requiredNumber('number')], execute() {} })",
            "natives/any.ts": "export default new NativeFunction({ name: '$any', aliases: ['$some'], brackets: true, args: ARGS, execute() {} })",
            "commands/a.js": "module.exports = { code: `$give[$authorID] $double[two] $double $any[1;2;3] $some[1] $any` }",
        });
        const report = new __1.Project({}, root).check().find((r) => r.file === "commands/a.js");
        strict_1.default.deepEqual(report.problems.map((p) => p.message.split(" (")[0]), [
            "Function $give needs at least 2 arguments, got 1",
            'Argument "number" of $double must be a number',
            "Function $double requires brackets",
            "Function $any requires brackets",
        ]);
        strict_1.default.match(report.problems[2].message, /\(usage: \$double\[number\]\)$/);
        strict_1.default.match(report.problems[3].message, /\(usage: \$any\[\.\.\.args\]\)$/);
    });
    (0, node_test_1.it)("infers parameterless custom functions only in configured function directories", () => {
        const root = (0, harness_1.folder)({
            "functions/hi.js": "module.exports = { name: 'hi', code: `$return[hi]` }",
            "langs.js": "module.exports = [{ name: 'English', code: 'en' }]",
            // The original source of a compiled custom function retains its function scope
            "src/double.ts": "export default { name: 'double', code: `$return[$get[n]]` }",
            "commands/a.js": "module.exports = { code: `$hi $English` }",
        });
        const reports = new __1.Project({ functions: "functions" }, root).check();
        strict_1.default.deepEqual(reports.flatMap((r) => r.problems.map((p) => [r.file, p.rule])), [["commands/a.js", __1.Rule.unknownFunction]]);
    });
    (0, node_test_1.it)("loads dependencies and configured custom functions", () => {
        const root = (0, harness_1.folder)({
            "package.json": JSON.stringify({ dependencies: { "forge.fake": "1.0.0" } }),
            "node_modules/forge.fake/package.json": JSON.stringify({
                name: "forge.fake",
                peerDependencies: { "@tryforge/forgescript": "*" },
            }),
            "node_modules/forge.fake/dist/native/hello.js": NATIVE,
            "functions/greet.js": "module.exports = { name: 'greet', params: ['who'], code: '' }",
            "commands/a.js": "module.exports = { code: `$fakeHello $greet[a;b] $runtime[x]` }",
        });
        const project = new __1.Project({ include: "commands", functions: "functions", known: ["runtime"] }, root);
        const [report] = project.check();
        strict_1.default.deepEqual(report.problems.map((p) => p.message.split(" (")[0]), ["Function $fakeHello requires brackets", "Function $greet takes at most 1 argument, got 2"]);
        strict_1.default.deepEqual(project.notes, []);
    });
    (0, node_test_1.it)("applies an open disable directive to the command event", () => {
        const rules = (code) => {
            const root = (0, harness_1.folder)({ "a.js": `x = { type: "messageCreat", code: "${code}" }` });
            return new __1.Project({}, root).check()[0].problems.map((problem) => problem.rule);
        };
        strict_1.default.deepEqual(rules("$c[forgelint-disable]"), []);
        strict_1.default.deepEqual(rules("$ping $c[forgelint-disable unknown-event]"), []);
        for (const code of [
            "$c[forgelint-disable glued-name]",
            "$c[forgelint-disable] $ping $c[forgelint-enable]",
            "$c[forgelint-disable-line]",
        ])
            strict_1.default.deepEqual(rules(code), [__1.Rule.unknownEvent], code);
    });
    (0, node_test_1.it)("checks the event when the code cannot be resolved", () => {
        const lines = [
            "module.exports = [",
            '    { name: "a", type: "messageCreat", code: `$title[${x}] $pnig` },',
            '    { name: "b", type: "messageCreat", code: "$title[" + x },',
            '    { name: "c", type: "messageCreate", code: "$title[" + x },',
            '    { type: "validation", code: error.code },',
            '    { type: "error", code: 404 },',
            '    { type: "error", message: "no code" },',
            "]",
        ];
        const root = (0, harness_1.folder)({ "a.js": lines.join("\n") });
        for (const brackets of [false, true]) {
            const [report] = new __1.Project({}, root).check(undefined, brackets);
            strict_1.default.deepEqual(report.problems.map((p) => [p.rule, p.line, p.column]), [
                [__1.Rule.unknownEvent, 2, 25],
                [__1.Rule.unknownEvent, 3, 25],
            ]);
            strict_1.default.equal(report.formatted, undefined);
            strict_1.default.equal(report.codes, 0);
        }
    });
    (0, node_test_1.it)("skips unused variable checks when an extension may access the calling context", () => {
        const rules = (helper) => {
            const root = (0, harness_1.folder)({
                "package.json": JSON.stringify({ dependencies: { "forge.fake": "1.0.0" } }),
                "node_modules/forge.fake/package.json": JSON.stringify({
                    name: "forge.fake",
                    peerDependencies: { "@tryforge/forgescript": "*" },
                }),
                "node_modules/forge.fake/dist/native/hello.js": NATIVE,
                // Check native functions that access the context through a helper
                "node_modules/forge.fake/dist/run.js": helper,
                "a.js": "module.exports = { code: `$let[a;1] $fakeHello[x]` }",
            });
            return new __1.Project({ include: "a.js" }, root).check()[0].problems.map((problem) => problem.rule);
        };
        strict_1.default.deepEqual(rules("module.exports = (ctx) => ctx"), [__1.Rule.unusedVariable]);
        strict_1.default.deepEqual(rules("module.exports = (ctx) => ctx.clone()"), []);
        strict_1.default.deepEqual(rules("module.exports = (ctx, name) => ctx.getKeyword(name)"), []);
    });
    (0, node_test_1.it)("validates built-in and extension events and skips slash command types", () => {
        const root = (0, harness_1.folder)({
            "package.json": JSON.stringify({ dependencies: { "forge.fake": "1.0.0" } }),
            "node_modules/forge.fake/package.json": JSON.stringify({
                name: "forge.fake",
                peerDependencies: { "@tryforge/forgescript": "*" },
            }),
            "node_modules/forge.fake/dist/events/fakeEvent.js": EVENT,
            "commands/a.js": [
                "module.exports = [",
                '    { type: "messageCreat", code: "hi" },',
                '    { type: "fakeEvent", code: "hi" },',
                '    { type: "messageCreate", code: "hi" },',
                '    { data: {}, type: "guild", code: "hi" },',
                "]",
            ].join("\n"),
        });
        const [report] = new __1.Project({ include: "commands" }, root).check();
        strict_1.default.deepEqual(report.problems.map((problem) => [problem.rule, problem.line, problem.column, problem.message]), [[__1.Rule.unknownEvent, 2, 14, "Unknown event with name messageCreat (did you mean messageCreate?)"]]);
    });
    (0, node_test_1.it)("escapes one closing bracket per block on each pass", () => {
        const root = (0, harness_1.folder)({
            "a.js": "module.exports = [{ code: `$title[[a](b) [c](d)]` }, { code: String.raw`$title[[x](y)] ] $ping` }, { code: `$title[[a]$description[[b](c)] d]` }]",
        });
        const [report] = new __1.Project({}, root).check(undefined, true);
        // Escaping one bracket exposes the next premature closing bracket
        strict_1.default.equal(report.formatted, "module.exports = [{ code: `$title[[a\\\\](b) [c\\\\](d)]` }, { code: String.raw`$title[[x\\](y)] \\] $ping` }, { code: `$title[[a\\\\]$description[[b\\\\](c)] d]` }]");
        strict_1.default.deepEqual(report.problems, []);
        strict_1.default.equal(new __1.Project({}, root).check()[0].formatted, undefined);
    });
    (0, node_test_1.it)("continues checking files after a module fails to load", () => {
        const root = (0, harness_1.folder)({ "commands/a.js": "module.exports = { code: `$ping` }" });
        const project = new __1.Project({ extensions: ["forge.nope"], natives: "missing" }, root);
        strict_1.default.deepEqual(project.check()[0].problems, []);
        strict_1.default.equal(project.notes.length, 2);
        strict_1.default.match(project.notes[0], /forge\.nope is not installed/);
        strict_1.default.match(project.notes[1], /^Failed to load missing/);
    });
    (0, node_test_1.it)("writes formatted source files", () => {
        const root = (0, harness_1.folder)({
            "a.js": "module.exports = { code: `\n    $AUTHORID   \n    $if[x==1;\n    $ping\n    ]\n` }\n",
        });
        const project = new __1.Project({ indent: 2 }, root);
        strict_1.default.equal(__1.Project.write(project.check()), 1);
        // Top-level calls start one level below the property
        strict_1.default.equal((0, node_fs_1.readFileSync)((0, node_path_1.join)(root, "a.js"), "utf8"), "module.exports = { code: `\n  $authorID\n  $if[x==1;\n    $ping\n  ]\n` }\n");
        strict_1.default.equal(project.check()[0].formatted, undefined);
    });
    (0, node_test_1.it)("preserves the base indentation when alignToKey is disabled", () => {
        const root = (0, harness_1.folder)({
            "a.js": "module.exports = { code: `\n      $ping\n      $if[x==1;\n      $ping\n      ]\n` }\n",
        });
        const [report] = new __1.Project({ indent: 2, alignToKey: false }, root).check();
        strict_1.default.equal(report.formatted, "module.exports = { code: `\n      $ping\n      $if[x==1;\n        $ping\n      ]\n` }\n");
        strict_1.default.throws(() => new __1.Project({ alignToKey: "yes" }), /Option alignToKey must be true or false/);
    });
    (0, node_test_1.it)("reports invalid function directories without aborting the check", () => {
        const root = (0, harness_1.folder)({ "a.js": "module.exports = { code: `$ping` }" });
        const project = new __1.Project({ functions: [5] }, root);
        strict_1.default.deepEqual(project.check()[0].problems, []);
        strict_1.default.equal(project.notes.length, 1);
    });
    (0, node_test_1.it)("rejects invalid configuration values", () => {
        strict_1.default.throws(() => new __1.Project({ indent: 0 }), /Option indent must be a positive integer or "tab"/);
        strict_1.default.throws(() => new __1.Project({ rules: { nope: "off" } }), {
            message: "Unknown rule with name nope",
        });
    });
    (0, node_test_1.it)("suggests the closest rule name in configuration files", () => {
        strict_1.default.throws(() => new __1.Project({ rules: { "unknwon-function": "off" } }), {
            message: "Unknown rule with name unknwon-function (did you mean unknown-function?)",
        });
    });
});
//# sourceMappingURL=project.test.js.map