import { Formatter, IEdit } from "../structures/Formatter";
import { Linter } from "../structures/Linter";
import { ICommandName, IProblem } from "../types";
import { IEmbedded } from "./embedded";
export interface IScriptOptions {
    /**
     * Keys holding ForgeScript.
     * @default ["code"]
     */
    properties?: string[];
    /**
     * Indents code one level under its key.
     * @default true
     */
    alignToKey?: boolean;
}
/**
 * Lints and formats a file's codes. Offsets, lines and columns are the file's.
 * @param commands Every `messageCreate` command of the bot, in every file. Without them, duplicates aren't checked.
 */
export declare function checkText(text: string, codes: IEmbedded[], linter: Linter, formatter: Formatter, alignToKey?: boolean, commands?: readonly ICommandName[]): {
    problems: IProblem[];
    edits: IEdit[];
    /** The file with its codes formatted, if that changes something. */
    formatted: string | undefined;
};
/** Lints and formats the ForgeScript in a JavaScript or TypeScript file's text, saved or not, e.g. in an editor. */
export declare function checkScript(text: string, linter: Linter, formatter: Formatter, options?: IScriptOptions): {
    problems: IProblem[];
    edits: IEdit[];
    /** The file with its codes formatted, if that changes something. */
    formatted: string | undefined;
};
//# sourceMappingURL=check.d.ts.map