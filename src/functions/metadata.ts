import type { IFunctionInfo } from "../types"

/** A function entry in a ForgeScript or extension metadata file. */
export interface IFunctionMetadata {
    name: string
    aliases?: string[]
    brackets?: boolean
    unwrap?: boolean
    deprecated?: boolean
    description?: string
    /** The names of the output types. */
    output?: string[]
    args?: Array<{
        name: string
        type: string
        required?: boolean
        rest?: boolean
        condition?: boolean
        enum?: string[]
    }>
}

/**
 * Converts a metadata entry into a function registry entry.
 * @param source The package or file that provides the function. Use `ForgeScript` for built-in functions.
 */
export function fromMetadata(data: IFunctionMetadata, source: string): IFunctionInfo {
    const args = data.args ?? []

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
    }
}
