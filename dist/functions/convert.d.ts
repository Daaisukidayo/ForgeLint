import { type IArg, type IForgeFunction, type IForgeFunctionParam, type INativeFunction } from "@tryforge/forgescript";
import type { IFunctionInfo } from "../types";
import type { IDefinition, IParam } from "./scanScript";
/** A mapping from numeric ForgeScript argument types to their names. */
export type ArgTypes = Record<number, string>;
/**
 * Converts a native function definition into a registry entry.
 * @param argTypes The argument types of the ForgeScript version used by the provider.
 */
export declare function fromNative(data: INativeFunction<IArg[]>, source: string, argTypes?: ArgTypes): IFunctionInfo;
/**
 * Converts a custom function and its parameters into a registry entry.
 * @param argTypes The argument types of the ForgeScript version used by the provider.
 */
export declare function fromCustom(data: Pick<IForgeFunction, "name" | "brackets" | "firstParamCondition"> & {
    params?: Array<string | IForgeFunctionParam | IParam>;
    code?: string | null;
}, source: string, argTypes?: ArgTypes): IFunctionInfo;
/** Argument helpers from the project's installed version of ForgeScript. */
export interface IForgeArguments {
    Arg: Record<string, unknown>;
    ArgType: ArgTypes;
}
/** Registers a name without a signature when the arguments cannot be resolved. */
export declare function fromDefinition(definition: IDefinition, source: string, forge: IForgeArguments): IFunctionInfo;
//# sourceMappingURL=convert.d.ts.map