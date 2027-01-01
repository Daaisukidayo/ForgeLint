import type { IEdit } from "./structures/Formatter";
/** The severity of a linting problem. */
export declare enum Severity {
    /** Causes the CLI to exit with status 1. */
    error = "error",
    /** Highlights a likely mistake without failing the check. */
    warning = "warning",
    /** Provides a style suggestion. */
    info = "info"
}
/** Rule identifiers used in configuration files and inline directives. */
export declare enum Rule {
    /** The function name does not match a registered function or alias. */
    unknownFunction = "unknown-function",
    /** The command type does not match an available event. */
    unknownEvent = "unknown-event",
    /** ForgeScript reads a function name followed by literal text, as in `$pingms`. */
    gluedName = "glued-name",
    /** The call omits a required argument. */
    tooFewArguments = "too-few-arguments",
    /** The call supplies more arguments than the function accepts. */
    tooManyArguments = "too-many-arguments",
    /** The function requires square brackets. */
    missingBrackets = "missing-brackets",
    /** Brackets following a function without arguments become literal text. */
    unexpectedBrackets = "unexpected-brackets",
    /** A function call is missing its closing bracket. */
    unclosedBracket = "unclosed-bracket",
    /** A literal closing bracket ends a function call prematurely. */
    unescapedBracket = "unescaped-bracket",
    /** A closing bracket has no matching opening bracket. */
    strayBracket = "stray-bracket",
    /** A modifier is incomplete or appears in the wrong order. */
    modifierOrder = "modifier-order",
    /** A literal value does not match the argument type. */
    invalidArgument = "invalid-argument",
    /** A condition contains an invalid operator or operand, or its result never changes. */
    invalidCondition = "invalid-condition",
    /** A condition without an operator depends on text that may not be `true`. */
    textCondition = "text-condition",
    /** Whitespace affects the result of a comparison. */
    conditionSpaces = "condition-spaces",
    /** An `$else` or `$elseIf` branch appears outside the first argument of `$ifx`. */
    misplacedElse = "misplaced-else",
    /** Code follows `$stop` in the same scope. */
    unreachableCode = "unreachable-code",
    /** A control flow statement appears outside a supported scope. */
    misplacedStatement = "misplaced-statement",
    /** An output modifier has no effect on the call. */
    ignoredModifier = "ignored-modifier",
    /** A variable declared with `$let` is never read. */
    unusedVariable = "unused-variable",
    /** A variable referenced by `$get` has no known assignment. */
    undefinedVariable = "undefined-variable",
    /** The function provider marks the function as deprecated. */
    deprecated = "deprecated",
    /** An inline directive contains an unknown directive or rule name. */
    invalidDirective = "invalid-directive",
    /** The function name or alias differs from its declared casing. */
    functionCase = "function-case"
}
/** A severity or `"off"` to disable the rule. */
export type RuleSetting = `${Severity}` | "off";
/** Overrides for the default rule severities. */
export type RuleSettings = Partial<Record<`${Rule}`, RuleSetting>>;
/** A linting problem with a position in a code block or source file. */
export interface IProblem {
    /** The rule that reported the problem. */
    rule: Rule;
    /** The effective severity after applying rule settings. */
    severity: Severity;
    /** A description of the problem and any suggested correction. */
    message: string;
    /** The zero-based start offset. */
    start: number;
    /** The exclusive end offset. */
    end: number;
    /** The one-based line number. */
    line: number;
    /** The one-based column number. */
    column: number;
    /** An optional edit that escapes a closing bracket in the source file. */
    fix?: IEdit;
}
/** An argument in a registered function signature. */
export interface IFunctionArg {
    /** The argument name displayed in signatures and diagnostics. */
    name: string;
    /** Whether the caller must supply the argument. */
    required: boolean;
    /** Whether the argument accepts all remaining fields. */
    rest: boolean;
    /** Whether ForgeScript parses the argument as a condition. */
    condition: boolean;
    /** The ForgeScript argument type, such as `Number`. */
    type: string;
    /** The accepted keys for an enum argument. */
    enum?: string[];
}
/** The signature and behavior of a function available to the linter. */
export interface IFunctionInfo {
    /** The declared function name, including the leading dollar sign. */
    name: string;
    /** Alternative names, including the leading dollar sign. */
    aliases: string[];
    /** Brackets are required for `true`, optional for `false` and unsupported for `undefined`. */
    brackets?: boolean;
    /** The arguments in declaration order. */
    args: IFunctionArg[];
    /** Whether ForgeScript resolves the arguments before executing the function. */
    unwrap: boolean;
    /** Whether the provider has deprecated this function. */
    deprecated: boolean;
    /** The description supplied by the function provider. */
    description: string;
    /** The provider, such as `ForgeScript`, an extension package or a source file. */
    source: string;
    /** Whether to skip argument validation because the signature is unknown. */
    loose?: boolean;
    /** Whether the function may access the caller's variables. If `code` is available, the linter reads it instead. */
    opaque?: boolean;
    /** The body of a custom function, when available. */
    code?: string;
    /**
     * The declared output types, such as `Boolean`. An omitted value means that the provider declares no output.
     * An array from an installed package is `Unknown[]` because its element type is not available at runtime.
     */
    output?: string[];
}
/** Project settings for the CLI. Relative paths resolve from the configuration directory. */
export interface IForgeLintConfig {
    /**
     * Files and directories to check.
     * @default "."
     */
    include?: string | string[];
    /** File or directory names to skip anywhere, or paths relative to the project root. */
    exclude?: string | string[];
    /**
     * Object properties that contain ForgeScript code.
     * @default ["code"]
     */
    properties?: string | string[];
    /** Custom function directories. ForgeLint loads JavaScript modules and scans included TypeScript sources. */
    functions?: string | string[];
    /** Native function directories. ForgeLint loads JavaScript modules and scans included TypeScript sources. */
    natives?: string | string[];
    /** Extension packages that provide functions and events. Defaults to dependencies that use ForgeScript. */
    extensions?: string | string[];
    /** Additional function names to recognize without a signature. The leading dollar sign is optional. */
    known?: string | string[];
    /** Overrides for individual linting rules. */
    rules?: RuleSettings;
    /** Spaces per indentation level or `"tab"`. ForgeLint infers the default from the source and falls back to four spaces. */
    indent?: number | "tab";
    /**
     * Indent top-level code one level below its property and align the closing delimiter with the property.
     * Set to `false` to preserve the indentation of the first code line.
     * @default true
     */
    alignToKey?: boolean;
}
/** Options for the ForgeLint extension. */
export interface IForgeLintOptions {
    /**
     * Whether to check commands, slash commands and custom functions before the client logs in.
     * @default true
     */
    check?: boolean;
    /**
     * Whether to reject login when automatic linting fails or reports errors.
     * @default false
     */
    stopOnError?: boolean;
    /** Overrides for individual linting rules. */
    rules?: RuleSettings;
}
//# sourceMappingURL=types.d.ts.map