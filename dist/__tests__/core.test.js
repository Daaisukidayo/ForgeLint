"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_child_process_1 = require("node:child_process");
const node_test_1 = require("node:test");
const core_1 = require("../core");
const harness_1 = require("./support/harness");
/** In the format of ForgeScript's `metadata/functions.json`. */
const METADATA = [
    {
        name: "$sendMessage",
        aliases: ["$channelSendMessage"],
        brackets: true,
        unwrap: true,
        args: [
            { name: "channel ID", type: "Channel", required: true, rest: false },
            { name: "content", type: "String", rest: false },
        ],
    },
    { name: "$authorID", unwrap: false },
    {
        name: "$arraySort",
        brackets: true,
        unwrap: true,
        args: [{ name: "order", type: "Enum", required: true, rest: false, enum: ["asc", "desc"] }],
    },
    {
        name: "$username",
        output: ["String"],
    },
    {
        name: "$description",
        brackets: true,
        unwrap: true,
        args: [{ name: "text", type: "String", required: true, rest: false }],
    },
];
const registry = new core_1.FunctionRegistry(METADATA.map((fn) => (0, core_1.fromMetadata)(fn, "ForgeScript")));
(0, node_test_1.describe)("forge.lint/core", () => {
    (0, node_test_1.it)("loads without ForgeScript and prevents access to internal modules", () => {
        // Use package self-references to exercise the published entry points
        const run = (code) => (0, node_child_process_1.spawnSync)(process.execPath, ["-e", code], { cwd: harness_1.ROOT, encoding: "utf8" });
        const loaded = run(`require("forge.lint/core")
console.log(String(Object.keys(require.cache).filter((path) => /forgescript|discord\\.js/.test(path)).length))`);
        strict_1.default.equal(loaded.stdout.trim(), "0");
        strict_1.default.match(run(`require("forge.lint/dist/structures/Linter")`).stderr, /ERR_PACKAGE_PATH_NOT_EXPORTED/);
    });
    (0, node_test_1.it)("converts function metadata into registry entries", () => {
        strict_1.default.deepEqual((0, core_1.fromMetadata)(METADATA[2], "ForgeScript"), {
            name: "$arraySort",
            aliases: [],
            brackets: true,
            args: [
                { name: "order", required: true, rest: false, condition: false, type: "Enum", enum: ["asc", "desc"] },
            ],
            unwrap: true,
            deprecated: false,
            description: "",
            source: "ForgeScript",
            output: undefined,
        });
        // ForgeScript disables argument unwrapping for functions without arguments
        strict_1.default.equal((0, core_1.fromMetadata)({ name: "$x", unwrap: true }, "test").unwrap, false);
    });
    (0, node_test_1.it)("maps problems to source file positions", () => {
        const text = "module.exports = {\n    code: `$sendMesage[hi] $AUTHORID $arraySort[up]`,\n}\n";
        const { problems, edits } = (0, core_1.checkScript)(text, new core_1.Linter(registry), new core_1.Formatter(registry));
        // Casing problems start after the dollar sign. Invalid arguments start at the value
        strict_1.default.deepEqual(problems.map(({ rule, line, column }) => [rule, line, column]), [
            [core_1.Rule.unknownFunction, 2, 12],
            [core_1.Rule.functionCase, 2, 29],
            [core_1.Rule.invalidArgument, 2, 49],
        ]);
        strict_1.default.match(problems[0].message, /did you mean \$sendMessage\?/);
        strict_1.default.deepEqual(edits.map((edit) => [text.slice(edit.start, edit.end), edit.text]), [["AUTHORID", "authorID"]]);
    });
    (0, node_test_1.it)("maps escaped names and brackets without editing the escape sequences", () => {
        const text = 'x = { code: "\\u{1F44D} \\x24nope \\x5d $\\u{41}UTHORID $AUTHORID" }';
        const check = (source) => (0, core_1.checkScript)(source, new core_1.Linter(registry), new core_1.Formatter(registry));
        const { problems, formatted } = check(text);
        strict_1.default.deepEqual(problems.map(({ rule, start, end }) => [rule, text.slice(start, end)]), [
            [core_1.Rule.unknownFunction, "\\x24nope"],
            [core_1.Rule.strayBracket, "\\x5d"],
            [core_1.Rule.functionCase, "\\u{41}UTHORID"],
            [core_1.Rule.functionCase, "AUTHORID"],
        ]);
        strict_1.default.equal(problems[0].column, text.indexOf("\\x24") + 1);
        strict_1.default.equal(problems[1].fix, undefined);
        strict_1.default.equal(formatted, text.replace("$AUTHORID", "$authorID"));
        strict_1.default.equal(check(formatted).formatted, undefined);
    });
    (0, node_test_1.it)("suggests bracket fixes and validates events from the linter", () => {
        const text = 'module.exports = { type: "messageCreat", code: `$sendMessage[1;[x](y)]` }';
        const linter = new core_1.Linter(registry, {}, new Set(["messageCreate"]));
        const { problems } = (0, core_1.checkScript)(text, linter, new core_1.Formatter(registry));
        // Insert the JavaScript escape prefix before each closing bracket
        const fix = (at) => ({ start: at, end: at, text: "\\\\" });
        strict_1.default.deepEqual(problems.map((problem) => [problem.rule, problem.fix]), [
            [core_1.Rule.unknownEvent, undefined],
            [core_1.Rule.unescapedBracket, fix(text.indexOf("](y)"))],
            // ForgeScript prints a backslash after the last call
            [core_1.Rule.strayBracket, undefined],
        ]);
        // Preserve a line continuation immediately after the bracket
        const continued = 'module.exports = { code: "$sendMessage[1;a]]\\\n$authorID" }';
        strict_1.default.deepEqual((0, core_1.checkScript)(continued, linter, new core_1.Formatter(registry)).problems.map((problem) => problem.fix), [fix(continued.lastIndexOf("]"))]);
    });
    (0, node_test_1.it)("accepts numeric enum values because metadata lists only names", () => {
        const problems = (code) => new core_1.Linter(registry).lint(code).map((problem) => problem.rule);
        strict_1.default.deepEqual(problems("$arraySort[1]"), []);
        for (const value of ["up", "1a", "1.5"])
            strict_1.default.deepEqual(problems(`$arraySort[${value}]`), [core_1.Rule.invalidArgument]);
    });
    (0, node_test_1.it)("reads function outputs from metadata when checking conditions", () => {
        const forge = [
            { name: "$if", brackets: true, args: [{ name: "condition", type: "String", condition: true }] },
            { name: "$isBot", output: ["Boolean"] },
            { name: "$ping", output: ["Number"] },
        ];
        const linter = new core_1.Linter(new core_1.FunctionRegistry(forge.map((fn) => (0, core_1.fromMetadata)(fn, "ForgeScript"))));
        strict_1.default.deepEqual(linter.lint("$if[$isBot]"), []);
        strict_1.default.equal(linter.lint("$if[$ping]")[0].rule, core_1.Rule.invalidCondition);
    });
    (0, node_test_1.it)("reads function outputs from metadata when formatting", () => {
        const text = "$description[$username\n$username]";
        strict_1.default.equal(new core_1.Formatter(registry, 4).format(text), text);
    });
    (0, node_test_1.it)("parses each block once when the linter and formatter share a registry", () => {
        const text = "module.exports = [{ code: `$authorID` }, { code: `$AUTHORID` }]";
        const parse = core_1.Parser.parse;
        const parses = (formatter) => {
            let count = 0;
            core_1.Parser.parse = (...args) => (count++, parse(...args));
            try {
                (0, core_1.checkScript)(text, new core_1.Linter(registry), formatter);
            }
            finally {
                core_1.Parser.parse = parse;
            }
            return count;
        };
        strict_1.default.equal(parses(new core_1.Formatter(registry)), 2);
        strict_1.default.equal(parses(new core_1.Formatter(new core_1.FunctionRegistry(registry.functions))), 4);
    });
    (0, node_test_1.it)("supports custom code property names", () => {
        const text = "module.exports = { setup: `$nope`, code: `$nope` }";
        const { problems } = (0, core_1.checkScript)(text, new core_1.Linter(registry), new core_1.Formatter(registry), { properties: ["setup"] });
        strict_1.default.deepEqual(problems.map((problem) => problem.start), [text.indexOf("$nope")]);
    });
});
//# sourceMappingURL=core.test.js.map