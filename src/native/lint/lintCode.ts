import { ArgType, NativeFunction } from "@tryforge/forgescript"
import { forgeVersion, loadedFunctions, rulesOf } from "../../functions/loadedFunctions"
import { brief } from "../../utils/text"
import { LintOutput } from "../../properties/output"
import { Linter } from "../../structures/Linter"

export default new NativeFunction({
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
            type: ArgType.String,
        },
        {
            name: "output",
            description: "The output format, defaults to JSON",
            rest: false,
            type: ArgType.Enum,
            enum: LintOutput,
        },
    ],
    output: [ArgType.Json, ArgType.String],
    execute(ctx, [code, output]) {
        const problems = new Linter(loadedFunctions(), rulesOf(ctx.client), undefined, forgeVersion).lint(code)

        if (output === LintOutput.text) {
            return this.success(
                problems.map((p) => `${p.line}:${p.column} ${p.severity} ${p.message} (${p.rule})`).join("\n")
            )
        }

        return this.successJSON(problems.map(brief))
    },
})
