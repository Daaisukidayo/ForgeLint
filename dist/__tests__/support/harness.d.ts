import { FunctionRegistry, type RuleSettings } from "../..";
/** The repository root containing the ForgeScript installation used by tests. */
export declare const ROOT: string;
export declare const EXAMPLE: string;
/** ForgeScript's functions plus a custom `$greet[name]`. */
export declare const registry: FunctionRegistry;
export declare const lint: (code: string, rules?: RuleSettings) => import("../..").IProblem[];
/** @returns Rule identifiers in source order. */
export declare const rulesIn: (code: string, rules?: RuleSettings) => import("../..").Rule[];
export declare const format: (code: string, indent?: number | "tab") => string;
/**
 * @param files Maps a path to its content.
 * @returns A temporary project inside the repository so it can resolve ForgeScript.
 */
export declare function folder(files: Record<string, string>): string;
//# sourceMappingURL=harness.d.ts.map