import type { ICall } from "../structures/Parser";
/** Functions that pass through their code output and ignore output modifiers. */
export declare const RAW_OUTPUT: Set<string>;
/** Checks that a function comes from ForgeScript itself. Extensions can override built-in names. */
export declare const isBuiltIn: (call: ICall) => boolean;
export declare const isComment: (call: ICall) => boolean;
/** Both `$c` and `$escapeCode` skip execution of their arguments. */
export declare const isInert: (call: ICall) => boolean;
//# sourceMappingURL=calls.d.ts.map