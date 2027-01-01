/** Output formats supported by `$lintCode`. */
export enum LintOutput {
    /** An array of problems with the rule, severity, message, line and column. */
    json = "json",
    /** One line per problem, including the source position and rule name. */
    text = "text",
}
