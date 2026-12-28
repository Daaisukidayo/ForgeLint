// The message after $stop is unreachable
module.exports = [
    {
        name: "ban",
        type: "messageCreate",
        code: `
            $if[$authorID==123;
                $stop
                You are banned
            ]
            Banned
        `,
    },
]
