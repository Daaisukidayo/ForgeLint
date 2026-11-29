import type { IEdit } from "./structures/Formatter";
/** How bad a problem is. */
export declare enum Severity {
    /** It won't compile, errors at runtime, or does something other than what is written. */
    error = "error",
    /** Probably a mistake. */
    warning = "warning",
    /** Style issues. `--fix` handles them. */
    info = "info"
}
/** Rule names, as configs and `$c[forgelint-disable ...]` use them. */
export declare enum Rule {
    unknownFunction = "unknown-function",
    /** A command's `type` that is no event: the command never runs. */
    unknownEvent = "unknown-event",
    /** Two `messageCreate` commands with one name: a message runs both. */
    duplicateCommand = "duplicate-command",
    /** `$pingms` is `$ping` followed by `ms`. */
    gluedName = "glued-name",
    tooFewArguments = "too-few-arguments",
    tooManyArguments = "too-many-arguments",
    missingBrackets = "missing-brackets",
    /** `[...]` after a function that takes no arguments, which gets printed. */
    unexpectedBrackets = "unexpected-brackets",
    unclosedBracket = "unclosed-bracket",
    /** A `]` meant for a text `[` closes the function instead. */
    unescapedBracket = "unescaped-bracket",
    /** A top-level `]` that closes nothing. */
    strayBracket = "stray-bracket",
    /** `$#!fn` instead of `$!#fn`, or `$@[` without a `]` on its line: it gets printed. */
    modifierOrder = "modifier-order",
    /** A literal that can't be the argument's type, e.g. `$round[abc]`. */
    invalidArgument = "invalid-argument",
    /** `1=1`, `a==b&&c==d` and other conditions that are never true or never false. */
    invalidCondition = "invalid-condition",
    /** Spaces that `==` or `!=` compare too, e.g. in `$get[x] == 1`. */
    conditionSpaces = "condition-spaces",
    /** `$else` or `$elseIf` outside `$ifx`: it runs on its own. */
    misplacedElse = "misplaced-else",
    /** Code after `$stop` in the same argument, or at the top level. */
    unreachableCode = "unreachable-code",
    /** Problems around a `${...}`. They're hidden: ForgeLint can't point at them in its text. */
    interpolatedCode = "interpolated-code",
    /** `$break` outside `$loop` or `$while`, or `$return` outside a function or a callback: the command stops with an error. */
    misplacedStatement = "misplaced-statement",
    /** `$!if[...]`: `$!` and `$@[...]` do nothing on a function that returns its code's output as is. `$!@[,]fn`: `$!` drops what `$@[...]` would count. */
    ignoredModifier = "ignored-modifier",
    /** A `$let` that nothing reads. */
    unusedVariable = "unused-variable",
    /** A `$get` of a variable no `$let` sets. */
    undefinedVariable = "undefined-variable",
    deprecated = "deprecated",
    /** `$authorid` instead of `$authorID`. */
    functionCase = "function-case"
}
export type RuleSetting = `${Severity}` | "off";
export type RuleSettings = Partial<Record<`${Rule}`, RuleSetting>>;
/** What a message must start with to run a `messageCreate` command. */
export interface ICommandName {
    name: string;
    aliases: string[];
    /** Its `nameCaseInsensitive`. Without it, case doesn't count since ForgeScript 2.7.0. */
    caseInsensitive?: boolean;
}
export interface IProblem {
    rule: Rule;
    severity: Severity;
    message: string;
    /** The offset in the code, or in the file once mapped. */
    start: number;
    end: number;
    /** Starts at 1. */
    line: number;
    /** Starts at 1. */
    column: number;
    /** An escape for the `]`, on a bracket problem in a file. */
    fix?: IEdit;
}
export interface IFunctionArg {
    name: string;
    required: boolean;
    /** Takes every field from here on. */
    rest: boolean;
    /** Parsed as a condition, e.g. `a==b`. */
    condition: boolean;
    /** The `ArgType` name: `String`, `Number`, `Enum` and others. */
    type: string;
    /** The valid enum keys. */
    enum?: string[];
}
/** A function code can call, with the parts ForgeLint needs. */
export interface IFunctionInfo {
    /** With the `$`. */
    name: string;
    /** With the `$`. */
    aliases: string[];
    /** `undefined` means no brackets at all, `false` optional ones, `true` required ones. */
    brackets?: boolean;
    args: IFunctionArg[];
    /** Its arguments are resolved before it runs, and a bad literal causes an error. */
    unwrap: boolean;
    deprecated: boolean;
    description: string;
    /** Who adds it: `ForgeScript`, a package or a file. Rules about what ForgeScript's own functions do apply only to `ForgeScript`. */
    source: string;
    /** Its arguments are unknown, it was found by name only. They aren't checked. */
    loose?: boolean;
    /** It may run code ForgeLint can't see with the caller's variables: a custom function, or a function of an extension that runs code with the caller's context or reads or sets its variables. `unused-variable` and `undefined-variable` skip code that calls it, unless it has its `code`. */
    opaque?: boolean;
    /** A custom function's code. `unused-variable` reads which of the caller's variables it reads, instead of skipping the code calling it. */
    code?: string;
}
/** `forgelint.config.js`. Paths in it are relative to it. */
export interface IForgeLintConfig {
    /**
     * Files and folders to check.
     * @default "."
     */
    include?: string | string[];
    /**
     * File or folder names to skip anywhere, or paths from the config's folder, e.g. `"tests"` or `"src/legacy"`.
     * `node_modules` and folders whose names start with a dot are always skipped, as are `dist`, `build`, `docs` and `coverage` at the top level.
     */
    exclude?: string | string[];
    /**
     * Keys holding ForgeScript in JavaScript and TypeScript files.
     * @default ["code"]
     */
    properties?: string | string[];
    /** Folders with custom functions. ForgeLint runs their `.js` files and reads the `.ts` ones in `include`. */
    functions?: string | string[];
    /** Folders with your own `NativeFunction`s. ForgeLint runs their `.js` files and reads the `.ts` ones in `include`. */
    natives?: string | string[];
    /** Extensions to load functions and events from, by package name. Defaults to every dependency that depends on ForgeScript. */
    extensions?: string | string[];
    /** Functions ForgeLint can't find in your files, e.g. ones whose names are built in code. They are never reported as unknown. The `$` is optional. */
    known?: string | string[];
    rules?: RuleSettings;
    /** Spaces per indent level, or `"tab"`. Defaults to the indent the code already uses, otherwise 4. */
    indent?: number | "tab";
    /**
     * Top-level code lines go one level deeper than their `code:` line, and the closing `` ` `` lines up with it.
     * With `false`, top-level lines get the indent of the first code line.
     * @default true
     */
    alignToKey?: boolean;
}
/** The options of `new ForgeLint({ ... })`. */
export interface IForgeLintOptions {
    /**
     * Lints every command, slash command and custom function right before the bot logs in.
     * @default true
     */
    check?: boolean;
    /**
     * With `check` on, errors keep the bot from logging in: `login()` rejects.
     * @default false
     */
    stopOnError?: boolean;
    rules?: RuleSettings;
}
//# sourceMappingURL=types.d.ts.map