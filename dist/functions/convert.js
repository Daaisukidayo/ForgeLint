"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.fromNative = fromNative;
exports.fromCustom = fromCustom;
exports.fromDefinition = fromDefinition;
const forgescript_1 = require("@tryforge/forgescript");
const FunctionRegistry_1 = require("../structures/FunctionRegistry");
const metadata_1 = require("./metadata");
/** Resolves numeric and string argument types. */
const typeName = (type, argTypes) => (typeof type === "number" ? argTypes[type] : typeof type === "string" ? type : undefined) ?? "String";
const fromArg = (arg, argTypes) => ({
    name: arg.name,
    required: !!arg.required,
    rest: !!arg.rest,
    condition: !!arg.condition,
    type: typeName(arg.type, argTypes),
    // ForgeScript resolves enum values by key
    enum: arg.enum ? Object.keys(arg.enum).filter((key) => arg.enum[key] !== undefined) : undefined,
});
/**
 * Evaluates a recognized argument helper with the project's ForgeScript implementation.
 * @returns The normalized argument, or `null` if the helper is unavailable or fails.
 */
function fromArgCall(call, Arg, argTypes) {
    const helper = Arg[call.method];
    if (typeof helper !== "function")
        return null;
    try {
        // Skip enum validation when the helper arguments cannot be resolved
        return fromArg(helper.apply(Arg, call.values), argTypes);
    }
    catch {
        return null;
    }
}
/**
 * Converts a native function definition into a registry entry.
 * @param argTypes The argument types of the ForgeScript version used by the provider.
 */
function fromNative(data, source, argTypes = forgescript_1.ArgType) {
    return (0, metadata_1.fromMetadata)({ ...data, args: data.args?.map((arg) => fromArg(arg, argTypes)) }, source);
}
/**
 * Converts a custom function and its parameters into a registry entry.
 * @param argTypes The argument types of the ForgeScript version used by the provider.
 */
function fromCustom(data, source, argTypes = forgescript_1.ArgType) {
    const params = Array.isArray(data.params) ? data.params : [];
    const condition = !!data.firstParamCondition;
    return {
        name: `$${data.name}`,
        aliases: [],
        brackets: data.brackets ?? (params.length ? true : undefined),
        args: params.map((param, i) => {
            const { name, required, rest, type } = typeof param === "string" ? { name: param } : param;
            return {
                name,
                required: required ?? true,
                rest: !!rest,
                condition: i === 0 && condition,
                type: typeName(type, argTypes),
            };
        }),
        unwrap: params.length > 0 && !condition,
        deprecated: false,
        description: "Custom function",
        source,
        // Custom functions inherit a copy of the caller's variables
        opaque: true,
        code: typeof data.code === "string" ? data.code : undefined,
    };
}
/** Registers a name without a signature when the arguments cannot be resolved. */
function fromDefinition(definition, source, forge) {
    const { name, kind, brackets, params, firstParamCondition, code } = definition;
    if (kind === "native") {
        const aliases = definition.aliases ?? [];
        const args = definition.args?.map((arg) => ("method" in arg ? fromArgCall(arg, forge.Arg, forge.ArgType) : arg));
        if (brackets === null || !args || !args.every((arg) => arg !== null)) {
            return { ...FunctionRegistry_1.FunctionRegistry.loose(name, source, brackets === null ? false : brackets), aliases };
        }
        return {
            name,
            aliases,
            brackets,
            args,
            // ForgeScript disables argument unwrapping for functions without arguments
            unwrap: !!definition.unwrap && args.length > 0,
            deprecated: !!definition.deprecated,
            description: "",
            source,
        };
    }
    if (params === null || brackets === null)
        return FunctionRegistry_1.FunctionRegistry.loose(name, source, brackets ?? false);
    return fromCustom({ name, params, brackets: brackets ?? undefined, firstParamCondition, code }, source, forge.ArgType);
}
//# sourceMappingURL=convert.js.map