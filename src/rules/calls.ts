import type { ICall } from "../structures/Parser"
import { printsCode } from "../utils/text"

/** Functions that pass through their code output and ignore output modifiers. */
export const RAW_OUTPUT = new Set(["$if", "$elseIf", "$ifx", "$scope", "$switch"])

/** Checks that a function comes from ForgeScript itself. Extensions can override built-in names. */
export const isBuiltIn = (call: ICall) => call.fn.source === "ForgeScript"

export const isComment = (call: ICall) => isBuiltIn(call) && call.fn.name === "$c"

/** Both `$c` and `$escapeCode` skip execution of their arguments. */
export const isInert = (call: ICall) => isComment(call) || printsCode(call.fn)
