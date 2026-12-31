import type { IFunctionInfo } from "../types";
/** A function entry in a ForgeScript or extension metadata file. */
export interface IFunctionMetadata {
    name: string;
    aliases?: string[];
    brackets?: boolean;
    unwrap?: boolean;
    deprecated?: boolean;
    description?: string;
    /** The names of the output types. */
    output?: string[];
    args?: Array<{
        name: string;
        type: string;
        required?: boolean;
        rest?: boolean;
        condition?: boolean;
        enum?: string[];
    }>;
}
/**
 * Converts a metadata entry into a function registry entry.
 * @param source The package or file that provides the function. Use `ForgeScript` for built-in functions.
 */
export declare function fromMetadata(data: IFunctionMetadata, source: string): IFunctionInfo;
//# sourceMappingURL=metadata.d.ts.map