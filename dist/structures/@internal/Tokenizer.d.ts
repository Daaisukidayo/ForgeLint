/** A JavaScript or TypeScript token. */
export interface IToken {
    /** Interpolated templates are classified as dynamic expressions. */
    type: "name" | "string" | "punct" | "other";
    start: number;
    end: number;
    /** The source text, including any delimiters. */
    value: string;
}
/** Splits JavaScript or TypeScript into names, strings, templates and punctuation. Skips comments and regexes. */
export declare class Tokenizer {
    private readonly source;
    private index;
    constructor(source: string);
    all(): IToken[];
    /** Uses the preceding token to distinguish regular expressions from division. */
    private next;
    /** Skips whitespace, comments and the initial shebang. */
    private skipBlank;
    private quoted;
    /** Returns whether the template contains only literal text. */
    private template;
    /** Skips an interpolation, accounting for nested braces. */
    private expression;
    private regexAfter;
    private regex;
}
//# sourceMappingURL=Tokenizer.d.ts.map