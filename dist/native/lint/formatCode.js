"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const forgescript_1 = require("@tryforge/forgescript");
const loadedFunctions_1 = require("../../functions/loadedFunctions");
const Formatter_1 = require("../../structures/Formatter");
exports.default = new forgescript_1.NativeFunction({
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
            type: forgescript_1.ArgType.String,
        },
        {
            name: "indent",
            description: "The number of spaces per indentation level, detected from the code if omitted",
            rest: false,
            type: forgescript_1.ArgType.Number,
            check: (indent) => Number.isInteger(indent) && indent > 0,
        },
    ],
    output: forgescript_1.ArgType.String,
    execute(ctx, [code, indent]) {
        return this.success(new Formatter_1.Formatter((0, loadedFunctions_1.loadedFunctions)(), indent ?? undefined).format(code));
    },
});
//# sourceMappingURL=formatCode.js.map