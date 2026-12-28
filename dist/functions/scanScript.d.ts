/** A string literal in a file. */
export interface ILiteral {
    /** The offset immediately after the opening delimiter. */
    start: number;
    end: number;
    /** Whether `String.raw` preserves escape sequences. */
    raw: boolean;
    /** The event name and source range of the corresponding command. */
    event?: {
        name: string;
        start: number;
        end: number;
    };
    /** Whether this block belongs to a custom function or an object that does not identify a command. */
    custom?: boolean;
}
/**
 * A custom function parameter extracted from source.
 * @inline
 */
export interface IParam {
    name: string;
    required?: boolean;
    rest?: boolean;
    type?: string;
}
/** A native function's argument written as an object, without its `enum`. */
export interface IArgObject {
    name: string;
    required: boolean;
    rest: boolean;
    condition: boolean;
    type: string;
}
/** An argument helper call evaluated later with the installed ForgeScript version. */
export interface IArgCall {
    method: string;
    /** Literal argument values, with `undefined` for unresolved expressions. */
    values: Array<string | boolean | undefined>;
}
/** A function definition extracted without evaluating the module. */
export interface IDefinition {
    /** Native names include the leading dollar sign. Custom names omit it. */
    name: string;
    kind: "native" | "custom";
    /** Whether brackets are required, or `null` for a dynamic value. */
    brackets: boolean | undefined | null;
    /** Custom function parameters, or `null` if unresolved. */
    params: Array<string | IParam> | null;
    firstParamCondition: boolean;
    /** Native function arguments, or `null` if unresolved. */
    args?: Array<IArgObject | IArgCall> | null;
    /** The native argument resolution flag, or `null` if unresolved. */
    unwrap?: boolean | null;
    aliases?: string[];
    deprecated?: boolean;
    /** The literal custom function body, or `null` if generated dynamically. */
    code?: string | null;
}
export interface IScriptScan {
    /** String literals belonging to the configured code properties. */
    literals: ILiteral[];
    definitions: IDefinition[];
}
/**
 * Finds ForgeScript code and function definitions without executing the source file.
 * @param keys Object properties containing ForgeScript.
 * @param functions Whether to recognize parameterless custom functions in a configured function directory.
 */
export declare function scanScript(source: string, keys: Set<string>, functions?: boolean): IScriptScan;
//# sourceMappingURL=scanScript.d.ts.map