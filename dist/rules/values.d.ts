import type { FunctionRegistry } from "../structures/FunctionRegistry";
import { type ICall, type IField } from "../structures/Parser";
import type { IFunctionInfo } from "../types";
/** What a value can be. A `word` is known to be neither a number nor `true` or `false`. */
export type Kind = "boolean" | "number" | "word" | "text" | "empty";
/** All possible kinds of a value. The set is empty if the code never returns, and `null` means unknown. */
export type Kinds = Set<Kind> | null;
/** A part of the code with the calls inside it. */
export type Segment = Pick<IField, "start" | "end" | "calls">;
/** Returns the literal text before, between and after the calls. */
export declare function partsOf(code: string, { start, end, calls }: Segment): string[];
/** Infers what the values in a code block can be. */
export declare class Values {
    private readonly code;
    private readonly calls;
    private readonly registry;
    private readonly custom;
    private readonly version?;
    private readonly results;
    private assignments?;
    /** Variables being resolved. A variable that depends on itself is unknown. */
    private readonly busy;
    /**
     * @param custom Whether the block is a custom function body, which can read the caller's variables.
     * @param results Results of custom functions shared between blocks.
     */
    constructor(code: string, calls: ICall[], registry: FunctionRegistry, custom: boolean, version?: string | undefined, results?: Map<IFunctionInfo, Kinds>);
    /** Returns the possible kinds of an argument or a part of it. A missing argument is empty. */
    kindsOf(segment?: Segment): Kinds;
    private ofCall;
    /** Returns the possible kinds of a function's result before modifiers. */
    private resultOf;
    /** Combines all assignments. The variable may be empty unless one of them always runs before the read. */
    private ofVariable;
    private ofCustom;
    /** A custom function returns the argument of `$return` or the text of its whole body. */
    private result;
}
//# sourceMappingURL=values.d.ts.map