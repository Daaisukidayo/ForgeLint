import type { IFunctionInfo } from "../types";
interface IEntry {
    fn: IFunctionInfo;
    /** The name or alias as declared, e.g. `$authorID`. */
    spelling: string;
}
/** A function or alias matched in a ForgeScript expression. */
export interface IFunctionMatch extends IEntry {
    /** The number of matched characters after the dollar sign. */
    length: number;
}
/** Resolves functions and aliases case-insensitively, preferring the longest match. */
export declare class FunctionRegistry {
    /** Maps a lowercased name or alias to its entry. */
    private readonly entries;
    /** Distinct name lengths in descending order. Rebuilt after registration changes. */
    private lengths;
    constructor(fns?: Iterable<IFunctionInfo>);
    /** Creates a registry entry without a known argument signature. */
    static loose(name: string, source: string, brackets?: boolean | undefined): IFunctionInfo;
    /**
     * Registers a function and its available aliases.
     * @param override Whether to replace an existing function with the same name.
     * @returns Whether the function was added to the registry.
     */
    add(fn: IFunctionInfo, override?: boolean): boolean;
    private remove;
    /** Looks up a name or alias with or without the leading dollar sign. */
    get(name: string): IFunctionInfo | undefined;
    /**
     * Finds the longest registered name or alias at the given position.
     * @param index The offset immediately after the dollar sign and any modifiers.
     */
    match(code: string, index: number): IFunctionMatch | null;
    /** All registered functions, with each function listed once. */
    get functions(): IFunctionInfo[];
    /** Suggests the closest name or alias when the input resembles a known function. */
    suggest(name: string): string | undefined;
}
export {};
//# sourceMappingURL=FunctionRegistry.d.ts.map