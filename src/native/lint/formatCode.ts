import { ArgType, NativeFunction } from "@tryforge/forgescript"
import { loadedFunctions } from "../../functions/loadedFunctions"
import { Formatter } from "../../structures/Formatter"

export default new NativeFunction({
    name: "$formatCode",
    version: "1.0.0",
    description: "Returns the formatted ForgeScript code",
    unwrap: true,
    brackets: true,
    args: [
        {
            name: "code",
            description: "The ForgeScript code to format",
            rest: false,
            required: true,
            type: ArgType.String,
        },
        {
            name: "indent",
            description: "The number of spaces per indentation level, detected from the code if omitted",
            rest: false,
            type: ArgType.Number,
            check: (indent: number) => Number.isInteger(indent) && indent > 0,
        },
    ],
    output: ArgType.String,
    execute(ctx, [code, indent]) {
        return this.success(new Formatter(loadedFunctions(), indent ?? undefined).format(code))
    },
})
