// conditions & modifiers ForgeScript reads differently than they look
module.exports = {
    name: "rank",
    type: "messageCreate",
    code: `
        $let[level;$randomNumber[1;10]]
        $if[$get[level]==10 ;VIP]
        $if[$get[level]>=5&&$get[level]<10;Regular]
        $if[$get[level]<5;Newcomer]$else[Member]
        $#!sendMessage[$channelID;Level $get[levl]]
    `,
}
