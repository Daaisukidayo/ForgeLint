import { type ForgeClient } from "@tryforge/forgescript";
/** A ForgeScript code block and its source. */
interface ISourcedCode {
    code: string;
    path: string | null;
    /** A display label for blocks without a source location. */
    label: string;
    /** The command type and the events loaded by its manager. */
    event?: {
        type: string;
        events: Set<string>;
    };
    /** Whether this block belongs to a custom function. */
    custom?: boolean;
}
/** Collects code from registered commands, slash commands and custom functions. */
export declare function collectClientCode(client: ForgeClient): ISourcedCode[];
export {};
//# sourceMappingURL=collectClientCode.d.ts.map