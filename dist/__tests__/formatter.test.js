"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_test_1 = require("node:test");
const __1 = require("..");
const harness_1 = require("./support/harness");
const code = (...lines) => lines.join("\n");
(0, node_test_1.describe)("Formatter", () => {
    (0, node_test_1.it)("restores the declared casing of function names", () => {
        strict_1.default.equal((0, harness_1.format)("$AUTHORID $Get[x]"), "$authorID $get[x]");
    });
    (0, node_test_1.it)("indents nested calls and aligns separators and closing brackets", () => {
        const messy = code("", "    $if[$get[x]==1;", "    $title[Yes]", "        ;", "            $title[No]", "              ]", "");
        strict_1.default.equal((0, harness_1.format)(messy, 4), code("", "    $if[$get[x]==1;", "        $title[Yes]", "    ;", "        $title[No]", "    ]", ""));
    });
    (0, node_test_1.it)("uses the most common indentation step or defaults to four spaces", () => {
        strict_1.default.equal((0, harness_1.format)(code("$if[x==1;", "  $title[a]", "    $color[Red]", "]")), code("$if[x==1;", "  $title[a]", "  $color[Red]", "]"));
        strict_1.default.equal((0, harness_1.format)(code("$if[x==1;", "$title[a]", "]")), code("$if[x==1;", "    $title[a]", "]"));
        strict_1.default.equal((0, harness_1.format)(code("$if[x==1;", "$title[a]", "]"), "tab"), code("$if[x==1;", "\t$title[a]", "]"));
    });
    (0, node_test_1.it)("preserves whitespace adjacent to literal text", () => {
        const text = code("$title[Hi]", "   Some text", "      $username", "$description[", "  line one", "  $get[x]", "]");
        strict_1.default.equal((0, harness_1.format)(text), text);
    });
    (0, node_test_1.it)("preserves whitespace between outputs in an argument", () => {
        for (const text of [
            code("$description[$username", "$userTag]"),
            code("$let[x;$message[0]  ", "", "$message[1]]"),
            code("$title[$greet[a]", "$greet[b]]"),
            code("$description[$mentioned[0]", "$userTag]"),
            // ForgeScript ignores $! here
            code("$let[x;$!if[true;Bot;Member]", "$sum[1;2]]"),
        ])
            strict_1.default.equal((0, harness_1.format)(text, 4), text);
    });
    (0, node_test_1.it)("preserves whitespace between outputs in a condition", () => {
        for (const text of [
            code("$if[$message==$get[first]", "$get[second];Y;N]"),
            code("$and[1==1;$message==$get[first]", "$get[second]]"),
        ])
            strict_1.default.equal((0, harness_1.format)(text, 4), text);
        strict_1.default.equal((0, harness_1.format)(code("$if[$message==$get[first]", "$get[second];", "$username", "$userTag", "]"), 4), code("$if[$message==$get[first]", "$get[second];", "    $username", "    $userTag", "]"));
    });
    (0, node_test_1.it)("indents calls without output in an argument and all calls in a branch", () => {
        strict_1.default.equal((0, harness_1.format)(code("$sendMessage[$channelID;", "$title[a]", "$username", "$!userTag", "]"), 4), code("$sendMessage[$channelID;", "    $title[a]", "    $username", "    $!userTag", "]"));
        strict_1.default.equal((0, harness_1.format)(code("$if[1==1;", "$if[2==2;a]", "$if[3==3;b]", "]"), 4), code("$if[1==1;", "    $if[2==2;a]", "    $if[3==3;b]", "]"));
    });
    (0, node_test_1.it)("removes trailing whitespace after code and clears blank lines", () => {
        strict_1.default.equal((0, harness_1.format)("$let[a;1]   \n    \n$let[b;2]"), "$let[a;1]\n\n$let[b;2]");
    });
    (0, node_test_1.it)("produces the same result on subsequent passes", () => {
        const once = (0, harness_1.format)(code("$IF[x==1;", "      $title[a]", "   ;", "$title[b]", "  ]"), 2);
        strict_1.default.equal((0, harness_1.format)(once, 2), once);
    });
    (0, node_test_1.it)("ignores calls after text when inferring the indentation step", () => {
        for (const call of ["$ping", "$esc[$ping]"]) {
            const text = code("", "  $description[", "    Your ping:", `      ${call}`, "  ]", "");
            const formatter = new __1.Formatter(harness_1.registry);
            strict_1.default.equal(formatter.format(text, { alignToKey: true, indent: "" }), text);
        }
    });
    (0, node_test_1.it)("only corrects function names when brackets are invalid", () => {
        strict_1.default.equal((0, harness_1.format)("$AUTHORID\n      $if[x;"), "$authorID\n      $if[x;");
    });
    (0, node_test_1.it)("preserves escaped line breaks", () => {
        // Simulate an escaped newline in a JavaScript string
        const same = "$if[x==1;\n$title[a]]";
        strict_1.default.equal(new __1.Formatter(harness_1.registry, 4).format(same, { isLineBreak: () => false }), same);
    });
    (0, node_test_1.it)("preserves code inside $escapeCode", () => {
        const escape = harness_1.registry.get("$escapeCode");
        const formatWith = (source, text) => {
            const functions = new __1.FunctionRegistry(harness_1.registry.functions);
            functions.add({ ...escape, source }, true);
            return new __1.Formatter(functions, 4).format(text);
        };
        for (const inside of ["$PING", "\n$PING  \n  $if[a==a;\n$PING\n  ]\n", "\n  $PING\n  "])
            strict_1.default.equal(formatWith("ForgeScript", `$ESC[${inside}] $PING`), `$esc[${inside}] $ping`);
        // Code surrounding the escaped block still receives formatting
        strict_1.default.equal(formatWith("ForgeScript", "$if[a==a;\n$escapeCode[\n$PING\n]\n$PING\n  ]"), "$if[a==a;\n    $escapeCode[\n$PING\n]\n    $ping\n]");
        // An extension override can execute its arguments
        strict_1.default.equal(formatWith("forge.fake", "$escapeCode[$PING]"), "$escapeCode[$ping]");
    });
    (0, node_test_1.it)("uses the indentation of the source line", () => {
        strict_1.default.equal(new __1.Formatter(harness_1.registry, 2).format("$if[x==1;\n$title[a]\n]", { indent: "    " }), "$if[x==1;\n      $title[a]\n    ]");
    });
    (0, node_test_1.it)("aligns top-level code and the closing line with the property", () => {
        strict_1.default.equal(new __1.Formatter(harness_1.registry, 2).format("\n$if[x==1;\n$title[a]\n]\n", { indent: "    ", alignToKey: true }), "\n      $if[x==1;\n        $title[a]\n      ]\n    ");
        // Reduce excessive indentation to the configured depth
        strict_1.default.equal(new __1.Formatter(harness_1.registry).format("\n        $if[x==1;\n          $ping\n        ]\n  ", {
            indent: "  ",
            alignToKey: true,
        }), "\n    $if[x==1;\n      $ping\n    ]\n  ");
    });
    (0, node_test_1.it)("infers indentation from the property and preserves literal text", () => {
        // The literal text starts at column one even when the property is indented
        const code = "\n    $addTextDisplay[text===========\ntext---------------]\n  ";
        strict_1.default.equal(new __1.Formatter(harness_1.registry).format(code, { indent: "  ", alignToKey: true }), code);
    });
});
//# sourceMappingURL=formatter.test.js.map