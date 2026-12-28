// Unknown functions and a directive for a runtime function
module.exports = [
    {
        name: "hello",
        type: "messageCreate",
        code: `$sendMesage[$channelID;Hi, $username!]`,
    },
    {
        name: "coins",
        type: "messageCreate",
        // This example does not load ForgeDB, which provides $getUserVar
        code: `You have $getUserVar[coins] coins`,
    },
    {
        name: "legacy",
        type: "messageCreate",
        code: `
            $c[forgelint-disable-next-line unknown-function]
            $oldFunction
        `,
    },
]
