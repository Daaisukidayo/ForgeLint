import { ArgType, NativeFunction } from "@tryforge/forgescript"
import { loadedFunctions } from "../../functions/loaded"
import { Formatter } from "../../structures/Formatter"

export default new NativeFunction({
    name: "$formatCode",
    version: "1.0.0",
    description: "Returns the formatted code, with function names in their declared case and nested lines indented",
    unwrap: true,
    brackets: true,
    args: [
        {
            name: "code",
            description: "The code to format",
            type: ArgType.String,
            required: true,
            rest: false,
        },
        {
            name: "indent",
            description:
                "Spaces per indent level, a positive whole number. Defaults to the indent the code uses, otherwise 4",
            type: ArgType.Number,
            rest: false,
            check: (indent: number) => Number.isInteger(indent) && indent > 0,
        },
    ],
    output: ArgType.String,
    execute(ctx, [code, indent]) {
        return this.success(new Formatter(loadedFunctions(), indent ?? undefined).format(code))
    },
})
