import { type ForgeClient, ForgeExtension } from "@tryforge/forgescript";
import type { IForgeLintOptions } from "../types";
import type { IFileReport } from "./Project";
/**
 * Checks registered commands, slash commands and custom functions before the client logs in.
 * @example
 * ```ts
 * const lint = new ForgeLint({ stopOnError: true })
 * ```
 */
export declare class ForgeLint extends ForgeExtension {
    readonly options: IForgeLintOptions;
    name: string;
    description: string;
    version: string;
    private static loaded;
    /** @throws If a rule name or severity is invalid. */
    constructor(options?: IForgeLintOptions);
    /**
     * Returns the ForgeLint extension registered on the client.
     * @param client The client to inspect.
     * @throws If ForgeLint is not registered on the client.
     */
    static of(client: ForgeClient): ForgeLint;
    /** Registers the native functions and enables automatic linting when configured. */
    init(client: ForgeClient): void;
    /**
     * Checks the registered commands, slash commands and custom functions.
     * @param client The client whose code to check.
     * @returns Reports grouped by source file or by command label for generated code.
     */
    check(client: ForgeClient): IFileReport[];
    /** Prints the reports and returns the error count, or `null` if linting failed. */
    private report;
}
//# sourceMappingURL=ForgeLint.d.ts.map