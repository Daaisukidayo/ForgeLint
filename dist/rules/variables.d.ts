import type { FunctionRegistry } from "../structures/FunctionRegistry";
import { type ICall, type IFinding } from "../structures/Parser";
/** Collects executable calls and skips the contents of comments and escaped code. */
export declare const running: (calls: ICall[]) => ICall[];
/** Functions that set a variable for `$get`. */
export declare const SETS: Set<string>;
/**
 * Returns all assignments, or `null` if external code or a dynamic name may set any variable.
 * @param functions The functions that count as assignments.
 */
export declare function assignmentsIn(live: ICall[], functions?: Set<string>): ICall[] | null;
/** Checks variable usage in a single block. Custom functions may inherit assignments from their caller. */
export declare function variableProblems(calls: ICall[], registry: FunctionRegistry, custom: boolean): IFinding[];
//# sourceMappingURL=variables.d.ts.map