import assert from "node:assert/strict"
import { describe, it } from "node:test"
import { Formatter, FunctionRegistry } from ".."
import { format, registry } from "./support/harness"

const code = (...lines: string[]) => lines.join("\n")

describe("Formatter", () => {
    it("restores the declared casing of function names", () => {
        assert.equal(format("$AUTHORID $Get[x]"), "$authorID $get[x]")
    })

    it("indents nested calls and aligns separators and closing brackets", () => {
        const messy = code(
            "",
            "    $if[$get[x]==1;",
            "    $title[Yes]",
            "        ;",
            "            $title[No]",
            "              ]",
            ""
        )

        assert.equal(
            format(messy, 4),
            code("", "    $if[$get[x]==1;", "        $title[Yes]", "    ;", "        $title[No]", "    ]", "")
        )
    })

    it("uses the most common indentation step or defaults to four spaces", () => {
        assert.equal(
            format(code("$if[x==1;", "  $title[a]", "    $color[Red]", "]")),
            code("$if[x==1;", "  $title[a]", "  $color[Red]", "]")
        )
        assert.equal(format(code("$if[x==1;", "$title[a]", "]")), code("$if[x==1;", "    $title[a]", "]"))
        assert.equal(format(code("$if[x==1;", "$title[a]", "]"), "tab"), code("$if[x==1;", "\t$title[a]", "]"))
    })

    it("preserves whitespace adjacent to literal text", () => {
        const text = code(
            "$title[Hi]",
            "   Some text",
            "      $username",
            "$description[",
            "  line one",
            "  $get[x]",
            "]"
        )
        assert.equal(format(text), text)
    })

    it("preserves whitespace between outputs in an argument", () => {
        for (const text of [
            code("$description[$username", "$userTag]"),
            code("$let[x;$message[0]  ", "", "$message[1]]"),
            code("$title[$greet[a]", "$greet[b]]"),
            code("$description[$mentioned[0]", "$userTag]"),
            // ForgeScript ignores $! here
            code("$let[x;$!if[true;Bot;Member]", "$sum[1;2]]"),
        ])
            assert.equal(format(text, 4), text)
    })

    it("preserves whitespace between outputs in a condition", () => {
        for (const text of [
            code("$if[$message==$get[first]", "$get[second];Y;N]"),
            code("$and[1==1;$message==$get[first]", "$get[second]]"),
        ])
            assert.equal(format(text, 4), text)
        assert.equal(
            format(code("$if[$message==$get[first]", "$get[second];", "$username", "$userTag", "]"), 4),
            code("$if[$message==$get[first]", "$get[second];", "    $username", "    $userTag", "]")
        )
    })

    it("indents calls without output in an argument and all calls in a branch", () => {
        assert.equal(
            format(code("$sendMessage[$channelID;", "$title[a]", "$username", "$!userTag", "]"), 4),
            code("$sendMessage[$channelID;", "    $title[a]", "    $username", "    $!userTag", "]")
        )
        assert.equal(
            format(code("$if[1==1;", "$if[2==2;a]", "$if[3==3;b]", "]"), 4),
            code("$if[1==1;", "    $if[2==2;a]", "    $if[3==3;b]", "]")
        )
    })

    it("removes trailing whitespace after code and clears blank lines", () => {
        assert.equal(format("$let[a;1]   \n    \n$let[b;2]"), "$let[a;1]\n\n$let[b;2]")
    })

    it("produces the same result on subsequent passes", () => {
        const once = format(code("$IF[x==1;", "      $title[a]", "   ;", "$title[b]", "  ]"), 2)
        assert.equal(format(once, 2), once)
    })

    it("ignores calls after text when inferring the indentation step", () => {
        for (const call of ["$ping", "$esc[$ping]"]) {
            const text = code("", "  $description[", "    Your ping:", `      ${call}`, "  ]", "")
            const formatter = new Formatter(registry)
            assert.equal(formatter.format(text, { alignToKey: true, indent: "" }), text)
        }
    })

    it("only corrects function names when brackets are invalid", () => {
        assert.equal(format("$AUTHORID\n      $if[x;"), "$authorID\n      $if[x;")
    })

    it("preserves escaped line breaks", () => {
        // Simulate an escaped newline in a JavaScript string
        const same = "$if[x==1;\n$title[a]]"
        assert.equal(new Formatter(registry, 4).format(same, { isLineBreak: () => false }), same)
    })

    it("preserves code inside $escapeCode", () => {
        const escape = registry.get("$escapeCode")!
        const formatWith = (source: string, text: string) => {
            const functions = new FunctionRegistry(registry.functions)
            functions.add({ ...escape, source }, true)
            return new Formatter(functions, 4).format(text)
        }

        for (const inside of ["$PING", "\n$PING  \n  $if[a==a;\n$PING\n  ]\n", "\n  $PING\n  "])
            assert.equal(formatWith("ForgeScript", `$ESC[${inside}] $PING`), `$esc[${inside}] $ping`)
        // Code surrounding the escaped block still receives formatting
        assert.equal(
            formatWith("ForgeScript", "$if[a==a;\n$escapeCode[\n$PING\n]\n$PING\n  ]"),
            "$if[a==a;\n    $escapeCode[\n$PING\n]\n    $ping\n]"
        )
        // An extension override can execute its arguments
        assert.equal(formatWith("forge.fake", "$escapeCode[$PING]"), "$escapeCode[$ping]")
    })

    it("uses the indentation of the source line", () => {
        assert.equal(
            new Formatter(registry, 2).format("$if[x==1;\n$title[a]\n]", { indent: "    " }),
            "$if[x==1;\n      $title[a]\n    ]"
        )
    })

    it("aligns top-level code and the closing line with the property", () => {
        assert.equal(
            new Formatter(registry, 2).format("\n$if[x==1;\n$title[a]\n]\n", { indent: "    ", alignToKey: true }),
            "\n      $if[x==1;\n        $title[a]\n      ]\n    "
        )
        // Reduce excessive indentation to the configured depth
        assert.equal(
            new Formatter(registry).format("\n        $if[x==1;\n          $ping\n        ]\n  ", {
                indent: "  ",
                alignToKey: true,
            }),
            "\n    $if[x==1;\n      $ping\n    ]\n  "
        )
    })

    it("infers indentation from the property and preserves literal text", () => {
        // The literal text starts at column one even when the property is indented
        const code = "\n    $addTextDisplay[text===========\ntext---------------]\n  "
        assert.equal(new Formatter(registry).format(code, { indent: "  ", alignToKey: true }), code)
    })
})
