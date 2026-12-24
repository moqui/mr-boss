// A secret that a screen of BOSS shows as text (a token, an app password, single use or registration codes made just now, the
// key of an authenticator, an invitation's link, a vault) is in an ai-opt-out section, or a data-ai-opt-out element of a .qvue, so
// neither the page that Assist reads in the browser nor its screen tool's render has it (mr-moqui docs/ai/Assist.md "AI opt-out").
// Run: ./moq test mr-boss --spec ShownOnceSecrets
const SCREEN = "component://mr-boss/screen/"
const SHOWN = [
    [SCREEN + "Commons/Settings/Account.xml", ["${singleUseCodeText}", "${newAccessToken}"]],
    [SCREEN + "Commons/Settings/Sync.xml", ["${newAppPassword}"]],
    [SCREEN + "Projects/Code/GitAccess.xml", ["${newAccessToken}"]],
    [SCREEN + "AcceptInvitation.xml", ["${summary.factor?.qrSecret}", "${summary.factor?.qrUri}"]],
    [SCREEN + "Admin/Security/Devices.xml", ["encodeHtml(revealed.registrationCode)"]],
    [SCREEN + "Admin/Users/UserDetail.xml", ["encodeHtml(shownCode.recoveryCode)"]],
    [SCREEN + "Admin/Users/Invitations.xml", ["encodeHtml(revealed.acceptUrl)"]],
    [SCREEN + "Commons/Vault.qvue", ["<m-dialog"]],
    [SCREEN + "Commons/Contacts/VaultContacts.qvue", ["boss-vault-contact\""]],
]

// the places of words in a screen that are in no element marked ai-opt-out (or data-ai-opt-out, in a .qvue)
function unmarked(location, words) {
    const text = ec.resource.getLocationText(location, false).replace(/<!--[\s\S]*?-->|<actions>[\s\S]*?<\/actions>|<script>[\s\S]*?<\/script>/g, "")
    const open = []
    let found = 0
    const bare = []
    // a tag with its quoted attributes, or the words
    const token = /<(\/?)([A-Za-z][\w:-]*)((?:"[^"]*"|[^">])*?)(\/?)>|[^<]+/g
    for (let match = token.exec(text); match; match = token.exec(text)) {
        if (match[0].includes(words)) {
            found++
            if (!open.some((one) => one.marked) && !/ai-opt-out="(true|section|field)"/.test(match[0])) bare.push(match[0].trim().slice(0, 80))
        }
        if (!match[2]) continue
        if (match[1]) { const at = open.map((one) => one.name).lastIndexOf(match[2]); if (at >= 0) open.splice(at) }
        else if (!match[4]) open.push({name: match[2], marked: /ai-opt-out="(true|section|field)"/.test(match[3])})
    }
    return found ? bare : [words + " is not in " + location]
}

feature("each secret that a BOSS screen shows as text is kept from AI", {
    expect() {
        SHOWN.flatMap(([location, list]) => list.flatMap((words) => unmarked(location, words))) == []
    },
})
