import type { IEdit } from "../structures/Formatter";
import { type IProblem } from "../types";
import type { ILiteral } from "./scanScript";
/** A decoded ForgeScript string with a mapping to the original source file. */
export interface IEmbedded {
    code: string;
    /** Source offsets for each decoded UTF-16 code unit and the exclusive end of the block. */
    map: number[];
    /** Identifies physical line breaks in the original file. */
    isLineBreak: (index: number) => boolean;
    /** The indentation of the source line containing the block. */
    indent: string;
    /** The escape sequence for a literal closing bracket in this string. */
    escapedBracket: string;
    /** The command event name and its source range, when available. */
    event?: ILiteral["event"];
    /** Whether this block belongs to a custom function or an object that does not identify a command. */
    custom?: boolean;
}
/** Returns whether the text has no malformed or legacy octal escapes. */
export declare function validEscapes(text: string): boolean;
/** Returns the indentation of the line containing the given offset. */
export declare function indentAt(source: string, offset: number): string;
/** Decodes a string literal and records the source offsets for each character. */
export declare function cook(source: string, literal: ILiteral): IEmbedded;
/**
 * Maps problems to file positions and attaches available bracket fixes.
 * @param tail The offset after the last top-level call.
 */
export declare function problemsInFile(problems: IProblem[], embedded: IEmbedded, starts: number[], source: string, tail: number): IProblem[];
/** Maps formatting edits to file positions and skips edits that would modify an escape sequence. */
export declare function editsInFile(source: string, embedded: IEmbedded, edits: IEdit[]): IEdit[];
//# sourceMappingURL=embedded.d.ts.map