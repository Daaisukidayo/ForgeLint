// $break outside a loop, & $! on a function that ignores it
module.exports = {
    name: "hi",
    type: "messageCreate",
    code: `
        $if[$message==;$break]
        $!if[$message==hi;Hello]
    `,
}
