import assert from "node:assert/strict"
import { describe, it } from "node:test"
import { cook } from "../functions/embedded"
import { scanScript } from "../functions/scanScript"

const CODE = new Set(["code"])

const codesOf = (source: string, keys = CODE) =>
    scanScript(source, keys).literals.map((literal) => cook(source, literal).code)

describe("JavaScript and TypeScript sources", () => {
    it("extracts literal values from code properties", () => {
        const source = [
            "module.exports = [",
            "    { name: 'a', code: `$ping` },",
            '    { name: "b", \'code\': "$authorID" },',
            "    { code: 'it\\'s' },",
            "]",
        ].join("\n")

        assert.deepEqual(codesOf(source), ["$ping", "$authorID", "it's"])
    })

    it("decodes JavaScript escape sequences", () => {
        assert.deepEqual(codesOf("x = { code: `$get[a\\\\]] \\` \\${x} \\n\\u0041` }"), ["$get[a\\]] ` ${x} \nA"])
    })

    it("preserves raw template contents", () => {
        assert.deepEqual(codesOf("x = { code: String.raw`$get[a\\]]` }"), ["$get[a\\]]"])
    })

    it("skips dynamic code expressions", () => {
        for (const code of ["code: `$title[${`${a}]`}] ${b}`", "code: '$title[' + a + ']'", "code: makeCode()", "code"])
            assert.deepEqual(codesOf(`x = [{ ${code} }, { code: '$ping' }]`), ["$ping"], code)
    })

    it("decodes hexadecimal escapes, Unicode code points and null characters", () => {
        const source = "x = { type: 'message\\x43reate', 'co\\u{64}e': '\\0\\x24ping\\u{1F44D}\\u{10ffff}' }"
        const [literal] = scanScript(source, CODE).literals
        assert.equal(literal.event?.name, "messageCreate")
        const { code, map } = cook(source, literal)
        assert.equal(code, "\0$ping\u{1F44D}\u{10ffff}")
        assert.equal(map.length, code.length + 1)
        const at = source.indexOf("\\u{1F44D}")
        assert.deepEqual(map.slice(6, 9), [at, at, source.indexOf("\\u{10ffff}")])
        assert.equal(map.at(-1), literal.end)
        assert.deepEqual(codesOf("x = { code: '\\\\\\x41' }"), ["\\A"])
    })

    it("skips malformed escapes in code and event names", () => {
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
            assert.deepEqual(codesOf(`x = { code: ${text} }`), [], text)
            const [{ event }] = scanScript(`x = { type: ${text}, code: '' }`, CODE).literals
            assert.equal(event, undefined, text)
        }

        // An escaped backslash or raw template preserves the literal sequence
        assert.deepEqual(codesOf("x = [{ code: 'a\\\\x41' }, { code: String.raw`\\x41` }]"), ["a\\x41", "\\x41"])
    })

    it("extracts string literals from the command type", () => {
        const typeOf = (type: string) => scanScript(`x = { type: ${type}, code: '' }`, CODE).literals[0].event?.name

        assert.equal(typeOf("'messageCreate'"), "messageCreate")
        assert.equal(typeOf("'messageCreate' as const"), "messageCreate")
        assert.equal(typeOf("'message' + type"), undefined)
    })

    it("ignores comments, type declarations, regular expressions and unrelated keys", () => {
        const source = [
            "// { code: `$commented` }",
            "/* { code: `$blocked` } */",
            "interface Cmd { code: string }",
            "const re = /`{ code: `/g",
            "const pick = ok ? code : `$ternary`",
            "export default { code: `$real` }",
        ].join("\n")

        assert.deepEqual(codesOf(source), ["$real"])
    })

    it("supports configured code properties", () => {
        assert.deepEqual(codesOf("x = { setup: `$ping`, code: `$authorID` }", new Set(["setup"])), ["$ping"])
    })

    it("maps decoded characters to source offsets across CRLF line endings", () => {
        const source = "x = { code: `a\\n\r\n  $ping` }"
        const embedded = cook(source, scanScript(source, CODE).literals[0])

        assert.equal(embedded.code, "a\n\n  $ping")
        assert.equal(source[embedded.map[embedded.code.indexOf("$")]], "$")
        // An escaped newline does not start a new source line
        assert.equal(embedded.isLineBreak(1), false)
        assert.equal(embedded.isLineBreak(2), true)
    })
})

describe("Function declarations", () => {
    it("extracts custom function parameters", () => {
        const source = `
            export default new ForgeFunction({
                name: "give",
                params: ["user", { name: "amount", type: ArgType.Number, required: false }],
                code: \`$ping\`,
            })
            module.exports = { name: "plain", params: [], brackets: false, code: "" }
            module.exports = { name: "English", code: "en" }
        `

        assert.deepEqual(scanScript(source, CODE).definitions, [
            {
                name: "give",
                kind: "custom",
                brackets: undefined,
                params: ["user", { name: "amount", type: "Number", required: false }],
                firstParamCondition: false,
                code: "$ping",
            },
            { name: "plain", kind: "custom", brackets: false, params: [], firstParamCondition: false, code: "" },
        ])
    })

    it("infers parameterless functions in configured directories", () => {
        const source = 'module.exports = { name: "English", code: "en" }'

        assert.deepEqual(scanScript(source, CODE).definitions, [])
        assert.deepEqual(scanScript(source, CODE, true).definitions, [
            {
                name: "English",
                kind: "custom",
                brackets: undefined,
                params: [],
                firstParamCondition: false,
                code: "en",
            },
        ])
    })

    it("ignores concatenated names and function bodies", () => {
        const { definitions } = scanScript(
            "x = [{ name: 'a', params: [], code: 'a' + b }, { name: 'a' + c, params: [], code: '' }]",
            CODE
        )
        assert.deepEqual(
            definitions.map(({ name, code }) => [name, code]),
            [["a", null]]
        )
    })

    it("reads native arguments from objects and Arg helpers", () => {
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
        })`

        assert.deepEqual(scanScript(source, CODE).definitions, [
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
        ])
    })

    it("marks dynamic native arguments as unknown", () => {
        for (const args of ["ARGS", "[...ARGS]", "[makeArg()]", "[{ name }]"]) {
            const source = `new NativeFunction({ name: "$x", brackets: true, args: ${args} })`
            assert.equal(scanScript(source, CODE).definitions[0].args, null, args)
        }
    })

    it("treats shorthand properties as unresolved", () => {
        const native = "new NativeFunction({ name: '$x', brackets, unwrap, deprecated, args: [] })"
        assert.equal(scanScript(native, CODE).definitions[0].brackets, null)
    })

    it("marks dynamic custom parameters as unknown", () => {
        const source = "new ForgeFunction({ name: 'x', params: PARAMS, code: '' })"
        assert.equal(scanScript(source, CODE).definitions[0].params, null)
    })
})
