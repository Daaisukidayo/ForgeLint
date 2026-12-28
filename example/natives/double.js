// ForgeLint validates the argument of this native function
const { Arg, ArgType, NativeFunction } = require("@tryforge/forgescript")

exports.default = new NativeFunction({
    name: "$double",
    description: "Doubles a number",
    unwrap: true,
    brackets: true,
    args: [Arg.requiredNumber("number", "The number to double")],
    output: ArgType.Number,
    execute(ctx, [number]) {
        return this.success(number * 2)
    },
})
