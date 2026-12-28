import type { ICall } from "../structures/Parser"
import { printsCode } from "../utils/text"

/** Checks that a function comes from ForgeScript itself. Extensions can override built-in names. */
export const isBuiltIn = (call: ICall) => call.fn.source === "ForgeScript"

export const isComment = (call: ICall) => isBuiltIn(call) && call.fn.name === "$c"

/** Both `$c` and `$escapeCode` skip execution of their arguments. */
export const isInert = (call: ICall) => isComment(call) || printsCode(call.fn)
