"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_test_1 = require("node:test");
const embedded_1 = require("../functions/embedded");
const scanScript_1 = require("../functions/scanScript");
const CODE = new Set(["code"]);
const codesOf = (source, keys = CODE) => (0, scanScript_1.scanScript)(source, keys).literals.map((literal) => (0, embedded_1.cook)(source, literal).code);
(0, node_test_1.describe)("JavaScript and TypeScript sources", () => {
    (0, node_test_1.it)("extracts literal values from code properties", () => {
        const source = [
            "module.exports = [",
            "    { name: 'a', code: `$ping` },",
            '    { name: "b", \'code\': "$authorID" },',
            "    { code: 'it\\'s' },",
            "]",
        ].join("\n");
        strict_1.default.deepEqual(codesOf(source), ["$ping", "$authorID", "it's"]);
    });
    (0, node_test_1.it)("decodes JavaScript escape sequences", () => {
        strict_1.default.deepEqual(codesOf("x = { code: `$get[a\\\\]] \\` \\${x} \\n\\u0041` }"), ["$get[a\\]] ` ${x} \nA"]);
    });
    (0, node_test_1.it)("preserves raw template contents", () => {
        strict_1.default.deepEqual(codesOf("x = { code: String.raw`$get[a\\]]` }"), ["$get[a\\]]"]);
    });
    (0, node_test_1.it)("skips dynamic code expressions", () => {
        for (const code of ["code: `$title[${`${a}]`}] ${b}`", "code: '$title[' + a + ']'", "code: makeCode()", "code"])
            strict_1.default.deepEqual(codesOf(`x = [{ ${code} }, { code: '$ping' }]`), ["$ping"], code);
    });
    (0, node_test_1.it)("decodes hexadecimal escapes, Unicode code points and null characters", () => {
        const source = "x = { type: 'message\\x43reate', 'co\\u{64}e': '\\0\\x24ping\\u{1F44D}\\u{10ffff}' }";
        const [literal] = (0, scanScript_1.scanScript)(source, CODE).literals;
        strict_1.default.equal(literal.event?.name, "messageCreate");
        const { code, map } = (0, embedded_1.cook)(source, literal);
        strict_1.default.equal(code, "\0$ping\u{1F44D}\u{10ffff}");
        strict_1.default.equal(map.length, code.length + 1);
        const at = source.indexOf("\\u{1F44D}");
        strict_1.default.deepEqual(map.slice(6, 9), [at, at, source.indexOf("\\u{10ffff}")]);
        strict_1.default.equal(map.at(-1), literal.end);
        strict_1.default.deepEqual(codesOf("x = { code: '\\\\\\x41' }"), ["\\A"]);
    });
    (0, node_test_1.it)("skips malformed escapes in code and event names", () => {
        for (const text of [
            "'\\u{}'",
            "'\\u{110000}'",
            "'\\u{z}'",
            "'\\u{1'",
            "'\\u12'",
            "'\\xG0'",
            "'\\x4'",
            "'\\01'",
        ]) {
            strict_1.default.deepEqual(codesOf(`x = { code: ${text} }`), [], text);
            const [{ event }] = (0, scanScript_1.scanScript)(`x = { type: ${text}, code: '' }`, CODE).literals;
            strict_1.default.equal(event, undefined, text);
        }
        // An escaped backslash or raw template preserves the literal sequence
        strict_1.default.deepEqual(codesOf("x = [{ code: 'a\\\\x41' }, { code: String.raw`\\x41` }]"), ["a\\x41", "\\x41"]);
    });
    (0, node_test_1.it)("extracts string literals from the command type", () => {
        const typeOf = (type) => (0, scanScript_1.scanScript)(`x = { type: ${type}, code: '' }`, CODE).literals[0].event?.name;
        strict_1.default.equal(typeOf("'messageCreate'"), "messageCreate");
        strict_1.default.equal(typeOf("'messageCreate' as const"), "messageCreate");
        strict_1.default.equal(typeOf("'message' + type"), undefined);
    });
    (0, node_test_1.it)("ignores comments, type declarations, regular expressions and unrelated keys", () => {
        const source = [
            "// { code: `$commented` }",
            "/* { code: `$blocked` } */",
            "interface Cmd { code: string }",
            "const re = /`{ code: `/g",
            "const pick = ok ? code : `$ternary`",
            "export default { code: `$real` }",
        ].join("\n");
        strict_1.default.deepEqual(codesOf(source), ["$real"]);
    });
    (0, node_test_1.it)("supports configured code properties", () => {
        strict_1.default.deepEqual(codesOf("x = { setup: `$ping`, code: `$authorID` }", new Set(["setup"])), ["$ping"]);
    });
    (0, node_test_1.it)("maps decoded characters to source offsets across CRLF line endings", () => {
        const source = "x = { code: `a\\n\r\n  $ping` }";
        const embedded = (0, embedded_1.cook)(source, (0, scanScript_1.scanScript)(source, CODE).literals[0]);
        strict_1.default.equal(embedded.code, "a\n\n  $ping");
        strict_1.default.equal(source[embedded.map[embedded.code.indexOf("$")]], "$");
        // An escaped newline does not start a new source line
        strict_1.default.equal(embedded.isLineBreak(1), false);
        strict_1.default.equal(embedded.isLineBreak(2), true);
    });
});
(0, node_test_1.describe)("Function declarations", () => {
    (0, node_test_1.it)("extracts custom function parameters", () => {
        const source = `
            export default new ForgeFunction({
                name: "give",
                params: ["user", { name: "amount", type: ArgType.Number, required: false }],
                code: \`$ping\`,
            })
            module.exports = { name: "plain", params: [], brackets: false, code: "" }
            module.exports = { name: "English", code: "en" }
        `;
        strict_1.default.deepEqual((0, scanScript_1.scanScript)(source, CODE).definitions, [
            {
                name: "give",
                kind: "custom",
                brackets: undefined,
                params: ["user", { name: "amount", type: "Number", required: false }],
                firstParamCondition: false,
                code: "$ping",
            },
            { name: "plain", kind: "custom", brackets: false, params: [], firstParamCondition: false, code: "" },
        ]);
    });
    (0, node_test_1.it)("infers parameterless functions in configured directories", () => {
        const source = 'module.exports = { name: "English", code: "en" }';
        strict_1.default.deepEqual((0, scanScript_1.scanScript)(source, CODE).definitions, []);
        strict_1.default.deepEqual((0, scanScript_1.scanScript)(source, CODE, true).definitions, [
            {
                name: "English",
                kind: "custom",
                brackets: undefined,
                params: [],
                firstParamCondition: false,
                code: "en",
            },
        ]);
    });
    (0, node_test_1.it)("ignores concatenated names and function bodies", () => {
        const { definitions } = (0, scanScript_1.scanScript)("x = [{ name: 'a', params: [], code: 'a' + b }, { name: 'a' + c, params: [], code: '' }]", CODE);
        strict_1.default.deepEqual(definitions.map(({ name, code }) => [name, code]), [["a", null]]);
    });
    (0, node_test_1.it)("reads native arguments from objects and Arg helpers", () => {
        const source = `export default new NativeFunction({
            name: "$isOneOf",
            aliases: ["$oneOf"],
            unwrap: true,
            brackets: true,
            deprecated: true,
            args: [
                { name: "string", description: "x", type: ArgType.String, required: true, rest: false, check: (v) => !!v },
                Arg.restString("matches", "y", true),
                forgescript_1.Arg.optionalEnum(Style, "style"),
            ],
            execute() {},
        })`;
        strict_1.default.deepEqual((0, scanScript_1.scanScript)(source, CODE).definitions, [
            {
                name: "$isOneOf",
                kind: "native",
                brackets: true,
                params: null,
                firstParamCondition: false,
                args: [
                    { name: "string", type: "String", required: true, rest: false, condition: false },
                    { method: "restString", values: ["matches", "y", true] },
                    { method: "optionalEnum", values: [undefined, "style"] },
                ],
                unwrap: true,
                aliases: ["$oneOf"],
                deprecated: true,
            },
        ]);
    });
    (0, node_test_1.it)("marks dynamic native arguments as unknown", () => {
        for (const args of ["ARGS", "[...ARGS]", "[makeArg()]", "[{ name }]"]) {
            const source = `new NativeFunction({ name: "$x", brackets: true, args: ${args} })`;
            strict_1.default.equal((0, scanScript_1.scanScript)(source, CODE).definitions[0].args, null, args);
        }
    });
    (0, node_test_1.it)("treats shorthand properties as unresolved", () => {
        const native = "new NativeFunction({ name: '$x', brackets, unwrap, deprecated, args: [] })";
        strict_1.default.equal((0, scanScript_1.scanScript)(native, CODE).definitions[0].brackets, null);
    });
    (0, node_test_1.it)("marks dynamic custom parameters as unknown", () => {
        const source = "new ForgeFunction({ name: 'x', params: PARAMS, code: '' })";
        strict_1.default.equal((0, scanScript_1.scanScript)(source, CODE).definitions[0].params, null);
    });
});
//# sourceMappingURL=sources.test.js.map