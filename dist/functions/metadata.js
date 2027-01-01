"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.fromMetadata = fromMetadata;
/**
 * Converts a metadata entry into a function registry entry.
 * @param source The package or file that provides the function. Use `ForgeScript` for built-in functions.
 */
function fromMetadata(data, source) {
    const args = data.args ?? [];
    return {
        name: data.name,
        aliases: (data.aliases ?? []).filter((alias) => typeof alias === "string"),
        brackets: data.brackets,
        args: args.map((arg) => ({
            name: arg.name,
            required: !!arg.required,
            rest: !!arg.rest,
            condition: !!arg.condition,
            type: arg.type,
            enum: arg.enum,
        })),
        // ForgeScript disables argument unwrapping for functions without arguments
        unwrap: !!data.unwrap && args.length > 0,
        deprecated: !!data.deprecated,
        description: data.description ?? "",
        source,
        output: data.output,
    };
}
//# sourceMappingURL=metadata.js.map