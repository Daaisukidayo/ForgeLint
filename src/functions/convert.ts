import {
    ArgType,
    type IArg,
    type IForgeFunction,
    type IForgeFunctionParam,
    type INativeFunction,
} from "@tryforge/forgescript"
import { FunctionRegistry } from "../structures/FunctionRegistry"
import type { IFunctionArg, IFunctionInfo } from "../types"
import { fromMetadata } from "./metadata"
import type { IArgCall, IDefinition, IParam } from "./scanScript"

/** A mapping from numeric ForgeScript argument types to their names. */
export type ArgTypes = Record<number, string>

/** Resolves numeric and string argument types. */
const typeName = (type: unknown, argTypes: ArgTypes) =>
    (typeof type === "number" ? argTypes[type] : typeof type === "string" ? type : undefined) ?? "String"

/** Resolves the declared output types. An enum object has no type name. ForgeScript declares an array as `null`. */
const outputNames = (output: unknown, argTypes: ArgTypes) =>
    output === undefined
        ? undefined
        : [output].flat().map((type) => {
              if (type === null) return "Unknown[]"
              return typeof type === "number" ? (argTypes[type] ?? "Unknown") : "Enum"
          })

const fromArg = (arg: IArg, argTypes: ArgTypes): IFunctionArg => ({
    name: arg.name,
    required: !!arg.required,
    rest: !!arg.rest,
    condition: !!arg.condition,
    type: typeName(arg.type, argTypes),
    // ForgeScript resolves enum values by key
    enum: arg.enum ? Object.keys(arg.enum).filter((key) => arg.enum![key] !== undefined) : undefined,
})

/**
 * Evaluates a recognized argument helper with the project's ForgeScript implementation.
 * @returns The normalized argument, or `null` if the helper is unavailable or fails.
 */
function fromArgCall(call: IArgCall, Arg: Record<string, unknown>, argTypes: ArgTypes): IFunctionArg | null {
    const helper = Arg[call.method]
    if (typeof helper !== "function") return null

    try {
        // Skip enum validation when the helper arguments cannot be resolved
        return fromArg(helper.apply(Arg, call.values), argTypes)
    } catch {
        return null
    }
}

/**
 * Converts a native function definition into a registry entry.
 * @param argTypes The argument types of the ForgeScript version used by the provider.
 */
export function fromNative(data: INativeFunction<IArg[]>, source: string, argTypes: ArgTypes = ArgType): IFunctionInfo {
    const args = data.args?.map((arg) => fromArg(arg, argTypes))
    return fromMetadata({ ...data, args, output: outputNames(data.output, argTypes) }, source)
}

/**
 * Converts a custom function and its parameters into a registry entry.
 * @param argTypes The argument types of the ForgeScript version used by the provider.
 */
export function fromCustom(
    data: Pick<IForgeFunction, "name" | "brackets" | "firstParamCondition"> & {
        params?: Array<string | IForgeFunctionParam | IParam>
        code?: string | null
    },
    source: string,
    argTypes: ArgTypes = ArgType
): IFunctionInfo {
    const params = Array.isArray(data.params) ? data.params : []
    const condition = !!data.firstParamCondition

    return {
        name: `$${data.name}`,
        aliases: [],
        brackets: data.brackets ?? (params.length ? true : undefined),
        args: params.map((param, i) => {
            const { name, required, rest, type }: IForgeFunctionParam | IParam =
                typeof param === "string" ? { name: param } : param

            return {
                name,
                required: required ?? true,
                rest: !!rest,
                condition: i === 0 && condition,
                type: typeName(type, argTypes),
            }
        }),
        unwrap: params.length > 0 && !condition,
        deprecated: false,
        description: "Custom function",
        source,
        // Custom functions inherit a copy of the caller's variables
        opaque: true,
        code: typeof data.code === "string" ? data.code : undefined,
        output: ["Unknown"],
    }
}

/** Argument helpers from the project's installed version of ForgeScript. */
export interface IForgeArguments {
    Arg: Record<string, unknown>
    ArgType: ArgTypes
}

/** Registers a name without a signature when the arguments cannot be resolved. */
export function fromDefinition(definition: IDefinition, source: string, forge: IForgeArguments): IFunctionInfo {
    const { name, kind, brackets, params, firstParamCondition, code } = definition

    if (kind === "native") {
        const aliases = definition.aliases ?? []
        const args = definition.args?.map((arg) => ("method" in arg ? fromArgCall(arg, forge.Arg, forge.ArgType) : arg))
        if (brackets === null || !args || !args.every((arg) => arg !== null)) {
            return { ...FunctionRegistry.loose(name, source, brackets === null ? false : brackets), aliases }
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
        }
    }

    if (params === null || brackets === null) return FunctionRegistry.loose(name, source, brackets ?? false)

    return fromCustom(
        { name, params, brackets: brackets ?? undefined, firstParamCondition, code },
        source,
        forge.ArgType
    )
}
