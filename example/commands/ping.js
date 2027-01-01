// Valid uses of a custom function, a native function and a known function
module.exports = {
    name: "ping",
    type: "messageCreate",
    code: `
        $greet[$username]
        Pong! Took $ping ms, twice that is $double[$ping]
        $dailyReward
    `,
}
