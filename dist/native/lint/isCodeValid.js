"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const forgescript_1 = require("@tryforge/forgescript");
const loadedFunctions_1 = require("../../functions/loadedFunctions");
const Linter_1 = require("../../structures/Linter");
const types_1 = require("../../types");
exports.default = new forgescript_1.NativeFunction({
    name: "$isCodeValid",
    version: "1.0.0",
    aliases: ["$isValidCode"],
    description: "Returns whether the code is free of linting errors",
    unwrap: true,
    brackets: true,
    args: [
        {
            name: "code",
            description: "The ForgeScript code to validate",
            rest: false,
            required: true,
            type: forgescript_1.ArgType.String,
        },
    ],
    output: forgescript_1.ArgType.Boolean,
    execute(ctx, [code]) {
        const problems = new Linter_1.Linter((0, loadedFunctions_1.loadedFunctions)(), (0, loadedFunctions_1.rulesOf)(ctx.client), undefined, loadedFunctions_1.forgeVersion).lint(code);
        return this.success(!problems.some((problem) => problem.severity === types_1.Severity.error));
    },
});
//# sourceMappingURL=isCodeValid.js.map