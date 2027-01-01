import type { IFunctionInfo, IProblem } from "../types";
/** Selects the problem fields exposed by the CLI and `$lintCode`. */
export declare function brief(problem: IProblem): {
    rule: import("../types").Rule;
    severity: import("../types").Severity;
    message: string;
    line: number;
    column: number;
};
/** Returns the zero-based start offset of every line. */
export declare function lineStarts(text: string, isLineBreak?: (index: number) => boolean): number[];
/**
 * Resolves a source offset to a one-based line and column.
 * @param starts Line offsets returned by `lineStarts`.
 */
export declare function locate(starts: number[], offset: number): {
    line: number;
    column: number;
};
/** Computes bounded edit distance with adjacent transpositions. Returns `max + 1` beyond the limit. */
export declare function distance(a: string, b: string, max: number): number;
/** Finds the nearest case-insensitive spelling within the suggestion threshold. */
export declare function closest(name: string, names: Iterable<string>): string | undefined;
/**
 * Builds the usage signature shown in diagnostics.
 * @param name The name or alias used in the call.
 */
export declare function signature(fn: IFunctionInfo, name?: string): string;
/** Only the built-in `$escapeCode` guarantees literal output. */
export declare const printsCode: (fn: IFunctionInfo) => boolean;
/** Formats a count with a singular or plural label. */
export declare const plural: (count: number, word: string) => string;
//# sourceMappingURL=text.d.ts.map