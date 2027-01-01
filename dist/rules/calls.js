"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.isInert = exports.isComment = exports.isBuiltIn = exports.RAW_OUTPUT = void 0;
const text_1 = require("../utils/text");
/** Functions that pass through their code output and ignore output modifiers. */
exports.RAW_OUTPUT = new Set(["$if", "$elseIf", "$ifx", "$scope", "$switch"]);
/** Checks that a function comes from ForgeScript itself. Extensions can override built-in names. */
const isBuiltIn = (call) => call.fn.source === "ForgeScript";
exports.isBuiltIn = isBuiltIn;
const isComment = (call) => (0, exports.isBuiltIn)(call) && call.fn.name === "$c";
exports.isComment = isComment;
/** Both `$c` and `$escapeCode` skip execution of their arguments. */
const isInert = (call) => (0, exports.isComment)(call) || (0, text_1.printsCode)(call.fn);
exports.isInert = isInert;
//# sourceMappingURL=calls.js.map