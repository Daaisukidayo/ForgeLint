"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const forgescript_1 = require("@tryforge/forgescript");
const loaded_1 = require("../../functions/loaded");
const text_1 = require("../../functions/text");
const output_1 = require("../../properties/output");
const Linter_1 = require("../../structures/Linter");
exports.default = new forgescript_1.NativeFunction({
    name: "$lintCode",
    version: "1.0.0",
    description: "Returns the problems found in the code",
    unwrap: true,
    brackets: true,
    args: [
        {
            name: "code",
            description: "The code to check",
            type: forgescript_1.ArgType.String,
            required: true,
            rest: false,
        },
        {
            name: "output",
            description: "The output format, json by default",
            type: forgescript_1.ArgType.Enum,
            enum: output_1.LintOutput,
            rest: false,
        },
    ],
    output: forgescript_1.ArgType.Json,
    execute(ctx, [code, output]) {
        const problems = new Linter_1.Linter((0, loaded_1.loadedFunctions)(), (0, loaded_1.rulesOf)(ctx.client), undefined, loaded_1.forgeVersion).lint(code);
        if (output === output_1.LintOutput.text) {
            return this.success(problems.map((p) => `${p.line}:${p.column} ${p.severity} ${p.message} (${p.rule})`).join("\n"));
        }
        return this.successJSON(problems.map(text_1.brief));
    },
});
//# sourceMappingURL=lintCode.js.map