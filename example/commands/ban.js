// two commands with one name, & a message after $stop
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
    {
        name: "ban",
        type: "messageCreate",
        code: `Banned again`,
    },
]
