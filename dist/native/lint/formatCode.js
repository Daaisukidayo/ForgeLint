"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const forgescript_1 = require("@tryforge/forgescript");
const loaded_1 = require("../../functions/loaded");
const Formatter_1 = require("../../structures/Formatter");
exports.default = new forgescript_1.NativeFunction({
    name: "$formatCode",
    version: "1.0.0",
    description: "Returns the formatted code, with function names in their declared case and nested lines indented",
    unwrap: true,
    brackets: true,
    args: [
        {
            name: "code",
            description: "The code to format",
            type: forgescript_1.ArgType.String,
            required: true,
            rest: false,
        },
        {
            name: "indent",
            description: "Spaces per indent level, a positive whole number. Defaults to the indent the code uses, otherwise 4",
            type: forgescript_1.ArgType.Number,
            rest: false,
            check: (indent) => Number.isInteger(indent) && indent > 0,
        },
    ],
    output: forgescript_1.ArgType.String,
    execute(ctx, [code, indent]) {
        return this.success(new Formatter_1.Formatter((0, loaded_1.loadedFunctions)(), indent ?? undefined).format(code));
    },
});
//# sourceMappingURL=formatCode.js.map