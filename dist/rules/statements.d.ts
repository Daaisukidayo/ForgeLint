import type { ICall, IFinding } from "../structures/Parser";
/**
 * Finds branches outside the first argument of `$ifx`.
 * @param foreign Whether an extension controls the enclosing expression.
 */
export declare function misplacedElses(calls: ICall[], inIfx?: boolean, foreign?: boolean): IFinding[];
/** Finds unreachable code after `$stop` within the same field, excluding comments and whitespace. */
export declare function afterStop(code: string, calls: ICall[], end: number): IFinding[];
/**
 * Finds control flow statements outside supported scopes.
 * @param ends The statements handled by the enclosing scope.
 */
export declare function misplacedStatements(calls: ICall[], ends: {
    loop: boolean;
    return: boolean;
}, version: string | undefined): IFinding[];
//# sourceMappingURL=statements.d.ts.map