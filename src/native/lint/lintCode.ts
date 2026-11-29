import { ArgType, NativeFunction } from "@tryforge/forgescript"
import { forgeVersion, loadedFunctions, rulesOf } from "../../functions/loaded"
import { brief } from "../../functions/text"
import { LintOutput } from "../../properties/output"
import { Linter } from "../../structures/Linter"

export default new NativeFunction({
    name: "$lintCode",
    version: "1.0.0",
    description: "Returns the problems found in the code",
    unwrap: true,
    brackets: true,
    args: [
        {
            name: "code",
            description: "The code to check",
            type: ArgType.String,
            required: true,
            rest: false,
        },
        {
            name: "output",
            description: "The output format, json by default",
            type: ArgType.Enum,
            enum: LintOutput,
            rest: false,
        },
    ],
    output: ArgType.Json,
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
