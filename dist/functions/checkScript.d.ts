import { type Formatter, type IEdit } from "../structures/Formatter";
import type { Linter } from "../structures/Linter";
import type { IProblem } from "../types";
import { type IEmbedded } from "./embedded";
/** Options for checking ForgeScript embedded in JavaScript and TypeScript. */
export interface IScriptOptions {
    /**
     * Object properties that contain ForgeScript code.
     * @default ["code"]
     */
    properties?: string[];
    /**
     * Indent top-level code one level below its property.
     * @default true
     */
    alignToKey?: boolean;
}
/**
 * Checks decoded blocks and maps problems and edits to their original file positions.
 * @returns Problems, edits and the updated text if formatting changes the file.
 */
export declare function checkText(text: string, codes: IEmbedded[], linter: Linter, formatter: Formatter, alignToKey?: boolean): {
    problems: IProblem[];
    edits: IEdit[];
    formatted: string | undefined;
};
/**
 * Checks ForgeScript in JavaScript or TypeScript source text, including unsaved editor buffers.
 * @returns File-relative problems, formatting edits and the updated text if it changed.
 */
export declare function checkScript(text: string, linter: Linter, formatter: Formatter, options?: IScriptOptions): {
    problems: IProblem[];
    edits: IEdit[];
    formatted: string | undefined;
};
//# sourceMappingURL=checkScript.d.ts.map