"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const forgescript_1 = require("@tryforge/forgescript");
const loadedFunctions_1 = require("../../functions/loadedFunctions");
const text_1 = require("../../utils/text");
const output_1 = require("../../properties/output");
const Linter_1 = require("../../structures/Linter");
exports.default = new forgescript_1.NativeFunction({
    name: "$lintCode",
    version: "1.0.0",
    description: "Returns the linting problems found in ForgeScript code",
    unwrap: true,
    brackets: true,
    args: [
        {
            name: "code",
            description: "The ForgeScript code to lint",
            rest: false,
            required: true,
            type: forgescript_1.ArgType.String,
        },
        {
            name: "output",
            description: "The output format, defaults to JSON",
            rest: false,
            type: forgescript_1.ArgType.Enum,
            enum: output_1.LintOutput,
        },
    ],
    output: [forgescript_1.ArgType.Json, forgescript_1.ArgType.String],
    execute(ctx, [code, output]) {
        const problems = new Linter_1.Linter((0, loadedFunctions_1.loadedFunctions)(), (0, loadedFunctions_1.rulesOf)(ctx.client), undefined, loadedFunctions_1.forgeVersion).lint(code);
        if (output === output_1.LintOutput.text) {
            return this.success(problems.map((p) => `${p.line}:${p.column} ${p.severity} ${p.message} (${p.rule})`).join("\n"));
        }
        return this.successJSON(problems.map(text_1.brief));
    },
});
//# sourceMappingURL=lintCode.js.map