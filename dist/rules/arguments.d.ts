import type { IField } from "../structures/Parser";
import type { IFunctionArg, IFunctionInfo } from "../types";
export declare const minimumArgs: (fn: IFunctionInfo) => number;
/** Resolves every field at or beyond the rest parameter to the same argument. */
export declare function getArg(fn: IFunctionInfo, index: number): IFunctionArg | undefined;
/**
 * Checks literal values using the runtime argument rules.
 * @returns A diagnostic suffix for an invalid value, or `undefined` if the value is valid or dynamic.
 */
export declare function invalidLiteral(arg: IFunctionArg, field: IField): string | undefined;
//# sourceMappingURL=arguments.d.ts.map