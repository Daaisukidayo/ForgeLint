import { ArgType, NativeFunction } from "@tryforge/forgescript"
import { forgeVersion, loadedFunctions, rulesOf } from "../../functions/loadedFunctions"
import { Linter } from "../../structures/Linter"
import { Severity } from "../../types"

export default new NativeFunction({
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
            type: ArgType.String,
        },
    ],
    output: ArgType.Boolean,
    execute(ctx, [code]) {
        const problems = new Linter(loadedFunctions(), rulesOf(ctx.client), undefined, forgeVersion).lint(code)
        return this.success(!problems.some((problem) => problem.severity === Severity.error))
    },
})
