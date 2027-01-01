import type { IForgeLintConfig } from "./types";
export * from "./structures";
export * from "./types";
export { LintOutput } from "./properties/output";
export { checkScript, checkText } from "./functions/checkScript";
export type { IScriptOptions } from "./functions/checkScript";
export { fromCustom, fromNative } from "./functions/convert";
export { fromMetadata } from "./functions/metadata";
export type { IFunctionMetadata } from "./functions/metadata";
export type { ArgTypes } from "./functions/convert";
export type { IEmbedded } from "./functions/embedded";
export { loadedFunctions } from "./functions/loadedFunctions";
/** Provides type checking and completion for a ForgeLint configuration file. */
export declare const defineConfig: (config: IForgeLintConfig) => IForgeLintConfig;
//# sourceMappingURL=index.d.ts.map