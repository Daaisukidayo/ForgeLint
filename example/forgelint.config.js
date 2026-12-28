// In a separate project, import the configuration type from forge.lint
/** @type {import("../src").IForgeLintConfig} */
const config = {
    include: ["commands", "functions"],

    // Load custom functions from the same directory as ForgeClient
    functions: "./functions",

    // Load native functions to validate their arguments
    natives: "./natives",

    // Register functions generated at runtime
    known: ["$dailyReward"],
}

module.exports = config
