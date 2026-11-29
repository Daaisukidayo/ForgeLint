import { IFunctionInfo, Rule } from "../types";
import { FunctionRegistry } from "./FunctionRegistry";
/** A call's argument. */
export interface IField {
    start: number;
    /** The offset of the `;` or `]` after it, or the code's length if unclosed. */
    end: number;
    /** The functions right inside it. */
    calls: ICall[];
    /** Its text with escapes resolved, `null` if a function is inside. */
    literal: string | null;
}
/** A function call in code. */
export interface ICall {
    fn: IFunctionInfo;
    /** The name as declared, e.g. `$authorID` for `$AUTHORID`. */
    spelling: string;
    /** The `$`. */
    start: number;
    /** `$!`: no output. */
    negated: boolean;
    /** `$#`: no error. */
    silent: boolean;
    /** `$@[...]`, as written. */
    count: string | null;
    /** The name without `!`, `#` and `@[...]`. */
    nameStart: number;
    nameEnd: number;
    /** The `[`, `null` without brackets. */
    open: number | null;
    /** The `]`, `null` without brackets or when unclosed. */
    close: number | null;
    /** The `;`s between fields. */
    separators: number[];
    fields: IField[];
    /** Right after it. */
    end: number;
}
/** A problem before it gets a severity and a position. */
export interface IFinding {
    rule: Rule;
    message: string;
    start: number;
    end: number;
    /** ForgeScript won't compile the code. */
    fatal?: boolean;
}
export interface IParsed {
    /** Top-level calls. */
    calls: ICall[];
    /** Syntax problems. */
    findings: IFinding[];
}
/** @returns The calls and all calls nested in them, in code order. */
export declare function flatten(calls: ICall[]): ICall[];
/**
 * Reads ForgeScript and doesn't stop at the first problem.
 * Code that compiles comes out as the calls and fields the ForgeScript compiler makes.
 */
export declare class Parser {
    private readonly code;
    private readonly registry;
    private readonly escaped;
    private index;
    private readonly findings;
    /** `suggest` is the slow part: a name gets it once. */
    private readonly guesses;
    private constructor();
    /** @param escaped How an escaped `]` is written where the code lives, e.g. `\\]` in a JavaScript string. */
    static parse(code: string, registry: FunctionRegistry, escaped?: string): IParsed;
    private top;
    /** At a `$`: reads the call, or reports an unknown name and steps over the `$`. */
    private call;
    /** Reads a field up to its `;` or `]` and stops there. */
    private field;
    /**
     * At a `$` with no function right after `!`, `#` and `@[...]` in that order.
     * Reports them in another order, or an `@[` without a `]` and a function name after it on its line.
     */
    private misordered;
    /**
     * ForgeScript's `@\[(.*?)\]` grows up to the first `]` on the line with a function name right after it: `$@[a]b]ping` counts by `a]b`.
     * @returns Right after that `]`, else after the first one on the line. `-1` if there's none on the line.
     */
    private countEnd;
    /** ForgeScript won't compile fields past the last argument. */
    private tooMany;
    /**
     * At a name longer than the function it starts with. `$getUserVar` without ForgeDB is `$get` and `UserVar`, which won't compile
     * (`$get` needs brackets). `$pingms` is `$ping` and `ms`, and runs fine, probably on purpose.
     * @param fatal Whether ForgeScript compiles it as a function. Modifiers in the wrong order make it text.
     */
    private glued;
    /**
     * @param read The function ForgeScript reads instead, glued to the rest. It needs brackets.
     * @param fatal Whether ForgeScript won't compile it.
     */
    private unknown;
    private find;
}
//# sourceMappingURL=Parser.d.ts.map