"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.fromMetadata = fromMetadata;
/** @param source Who adds it, e.g. `ForgeScript`. Rules about what ForgeScript's own functions do, e.g. `$break` outside a loop, need `ForgeScript`, case-sensitive. */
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
        // forgescript turns it off without arguments
        unwrap: !!data.unwrap && args.length > 0,
        deprecated: !!data.deprecated,
        description: data.description ?? "",
        source,
    };
}
//# sourceMappingURL=metadata.js.map