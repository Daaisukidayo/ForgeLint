import { type IFunctionInfo, Rule } from "../types";
import type { FunctionRegistry } from "./FunctionRegistry";
/** A single argument field in a function call. */
export interface IField {
    start: number;
    /** The offset of the next separator, closing bracket or end of input. */
    end: number;
    /** Function calls nested directly in this field. */
    calls: ICall[];
    /** The decoded literal value, or `null` if the field contains a function call. */
    literal: string | null;
}
/** A parsed ForgeScript function call. */
export interface ICall {
    fn: IFunctionInfo;
    /** The name as declared, e.g. `$authorID` for `$AUTHORID`. */
    spelling: string;
    /** The offset of the leading dollar sign. */
    start: number;
    /** Whether `$!` suppresses the output. */
    negated: boolean;
    /** Whether `$#` suppresses errors. */
    silent: boolean;
    /** The count modifier as written, or `null` if omitted. */
    count: string | null;
    /** The first character of the function name after any modifiers. */
    nameStart: number;
    nameEnd: number;
    /** The opening bracket offset, or `null` for a call without brackets. */
    open: number | null;
    /** The closing bracket offset, or `null` if absent. */
    close: number | null;
    /** The offsets of the argument separators. */
    separators: number[];
    fields: IField[];
    /** The exclusive end offset of the call. */
    end: number;
}
/** A diagnostic before the linter applies rule settings and resolves source positions. */
export interface IFinding {
    rule: Rule;
    message: string;
    start: number;
    end: number;
    /** Whether this problem prevents ForgeScript from compiling the code. */
    fatal?: boolean;
}
/** The function calls and syntax problems found in a code block. */
export interface IParsed {
    /** Top-level calls. */
    calls: ICall[];
    /** Syntax problems found during parsing. */
    findings: IFinding[];
    /** The offset after the last top-level call. ForgeScript prints backslashes in the remaining text. */
    tail: number;
}
/** Returns all calls, including nested calls, in source order. */
export declare function flatten(calls: ICall[]): ICall[];
/** Parses ForgeScript and collects syntax problems without stopping at the first error. */
export declare class Parser {
    private readonly code;
    private readonly registry;
    private readonly escaped;
    private index;
    private tail;
    private noCountMatchBefore;
    private readonly findings;
    /** Keep one spelling suggestion per unknown name during parsing. */
    private readonly guesses;
    private constructor();
    /**
     * Parses a code block using the supplied function registry.
     * @param escaped The escape sequence to suggest for a literal closing bracket.
     * @returns The top-level calls and syntax problems.
     */
    static parse(code: string, registry: FunctionRegistry, escaped?: string): IParsed;
    private top;
    /** Parses a function call or advances past an unrecognized dollar sign. */
    private call;
    /** Reads an argument up to its separator or closing bracket. */
    private field;
    /** Reports incomplete or incorrectly ordered modifiers. */
    private misordered;
    /** ForgeScript ends the separator at the first ] followed by a registered name on the same line. */
    private countEnd;
    /** Flags excess fields before ForgeScript attempts to compile them. */
    private tooMany;
    /** Distinguishes partial matches such as `$pingms` from invalid calls that require brackets. */
    private glued;
    /**
     * Reports an unknown name with a spelling suggestion or extension hint.
     * @param read A registered prefix that would require brackets.
     * @param fatal Whether the call prevents compilation.
     */
    private unknown;
    private find;
}
//# sourceMappingURL=Parser.d.ts.map