import type { FunctionRegistry } from "../structures/FunctionRegistry";
import { type ICall, type IFinding } from "../structures/Parser";
/** Checks variable usage in a single block. Custom functions may inherit assignments from their caller. */
export declare function variableProblems(calls: ICall[], registry: FunctionRegistry, custom: boolean): IFinding[];
//# sourceMappingURL=variables.d.ts.map