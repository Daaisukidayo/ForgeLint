// A misplaced $break and an ignored output modifier
module.exports = {
    name: "hi",
    type: "messageCreate",
    code: `
        $if[$message==;$break]
        $!if[$message==hi;Hello]
    `,
}
