import type { IEdit, IFormatOptions } from "../Formatter";
import type { ICall } from "../Parser";
/** Computes whitespace edits while preserving literal output. */
export declare class Layout {
    private readonly code;
    /** Offsets right after a `[`, `;`, `]` or a name without brackets. */
    private readonly after;
    /** Indentation tokens indexed by source offset. */
    private readonly tokens;
    /** Maps a line start to its indentation once formatted. */
    private readonly indents;
    private readonly isLineBreak;
    private readonly starts;
    /** The indentation of the opening line. */
    private readonly first;
    /** One indentation level. */
    private readonly unit;
    /** The indentation of top-level lines. */
    private readonly base;
    private readonly align;
    constructor(code: string, calls: ICall[], options: IFormatOptions, indent?: number | "tab");
    /** Collects whitespace edits between code lines. */
    edits(): IEdit[];
    /** @param isValue Whether the calls form a single value, such as a condition, and not a branch of code. */
    private collect;
    /**
     * Trims trailing whitespace and indents the next line.
     * Preserves whitespace adjacent to literal text because it affects the output.
     */
    private run;
    private indentFor;
    /** Returns the updated indentation of the line containing the offset. */
    private indentOf;
    /** @returns A line's indentation as written. */
    private written;
    private lineStart;
    /** Checks for spaces, tabs and physical line breaks, including CRLF. */
    private blank;
    /** Infers one indentation level from the gap between the property and its first code line. */
    private keyStep;
    /** Returns the indentation of the first nonblank line. */
    private guessBase;
    /** Estimates one indentation level from the most frequent difference between nested calls. */
    private guessUnit;
}
//# sourceMappingURL=Layout.d.ts.map