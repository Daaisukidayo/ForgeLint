import type { FunctionRegistry } from "./FunctionRegistry";
import { type IParsed } from "./Parser";
/** A replacement for the half-open range from `start` to `end`. */
export interface IEdit {
    start: number;
    end: number;
    text: string;
}
/** Options for formatting a ForgeScript block embedded in a source file. */
export interface IFormatOptions {
    /** Identifies physical line breaks so escaped newlines remain unchanged. */
    isLineBreak?: (index: number) => boolean;
    /**
     * The indentation of the line containing the opening delimiter.
     * @default ""
     */
    indent?: string;
    /**
     * Indent top-level lines relative to the property and align the closing delimiter with it.
     * @default false
     */
    alignToKey?: boolean;
}
/**
 * Applies non-overlapping edits to the original text.
 * @returns The updated text.
 */
export declare function applyEdits(text: string, edits: IEdit[]): string;
/** Corrects function name casing and indentation while preserving literal output. */
export declare class Formatter {
    readonly registry: FunctionRegistry;
    private readonly indent?;
    /** @param indent Spaces per level or `"tab"`. Defaults to the detected indentation or four spaces. */
    constructor(registry: FunctionRegistry, indent?: number | "tab" | undefined);
    /** Returns the formatted ForgeScript code. */
    format(code: string, options?: IFormatOptions): string;
    /**
     * Computes formatting changes in source order.
     * @param parsed An optional parse result created with the same registry.
     */
    edits(code: string, options?: IFormatOptions, { calls, findings }?: IParsed): IEdit[];
}
//# sourceMappingURL=Formatter.d.ts.map