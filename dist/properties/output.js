"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.LintOutput = void 0;
/** Output formats supported by `$lintCode`. */
var LintOutput;
(function (LintOutput) {
    /** An array of problems with the rule, severity, message, line and column. */
    LintOutput["json"] = "json";
    /** One line per problem, including the source position and rule name. */
    LintOutput["text"] = "text";
})(LintOutput || (exports.LintOutput = LintOutput = {}));
//# sourceMappingURL=output.js.map