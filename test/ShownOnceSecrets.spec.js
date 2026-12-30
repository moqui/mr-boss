// A secret that a screen of BOSS shows as text (a token, an app password, single use or registration codes made just now, the
// key of an authenticator, an invitation's link, a vault) is in an ai-opt-out section, or a data-ai-opt-out element of a .qvue, so
// neither the page that Assist reads in the browser nor its screen tool's render has it (mr-moqui docs/ai/Assist.md "AI opt-out").
// And what a page is given for one showing (template/ShownOnce.js), secret or not, is in an element of the class m-shown-once: a
// save that draws the page again in place takes it off, and offers what is marked to be copied (docs/ui/Qvt-Client.md).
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

const ONCE = [
    [SCREEN + "Commons/Settings/Account.xml", ["${singleUseCodeText}", "${newAccessToken}"]],
    [SCREEN + "Commons/Settings/Sync.xml", ["${newAppPassword}"]],
    [SCREEN + "Projects/Code/GitAccess.xml", ["${newAccessToken}"]],
    // what was read from a receipt, in the fields of a new line or of the line it is for
    [SCREEN + "People/Expenses/ExpenseClaimDetail.xml", ['name="AddLine"', 'name="EditLine_${invoiceItemSeqId}"']],
    // the rates that the carriers gave
    [SCREEN + "Shared/OrderDetail/Delivery.xml", ["${rateLabel}"]],
]
const OPT_OUT = /ai-opt-out="(true|section|field)"/
const SHOWN_ONCE = /(?:style|class)="[^"]*m-shown-once/

// the places of words in a screen that are in no element marked ai-opt-out (or data-ai-opt-out, in a .qvue), or with another mark
function unmarked(location, words, mark = OPT_OUT) {
    const text = ec.resource.getLocationText(location, false).replace(/<!--[\s\S]*?-->|<actions>[\s\S]*?<\/actions>|<script>[\s\S]*?<\/script>/g, "")
    const open = []
    let found = 0
    const bare = []
    // a tag with its quoted attributes, or the words
    const token = /<(\/?)([A-Za-z][\w:-]*)((?:"[^"]*"|[^">])*?)(\/?)>|[^<]+/g
    for (let match = token.exec(text); match; match = token.exec(text)) {
        if (match[0].includes(words)) {
            found++
            if (!open.some((one) => one.marked) && !mark.test(match[0])) bare.push(match[0].trim().slice(0, 80))
        }
        if (!match[2]) continue
        if (match[1]) { const at = open.map((one) => one.name).lastIndexOf(match[2]); if (at >= 0) open.splice(at) }
        else if (!match[4]) open.push({name: match[2], marked: mark.test(match[3])})
    }
    return found ? bare : [words + " is not in " + location]
}

feature("each secret that a BOSS screen shows as text is kept from AI", {
    expect() {
        SHOWN.flatMap(([location, list]) => list.flatMap((words) => unmarked(location, words))) == []
    },
})

feature("what a BOSS page shows once is marked, so that it is offered to be copied when a save draws the page again", {
    expect() {
        ONCE.flatMap(([location, list]) => list.flatMap((words) => unmarked(location, words, SHOWN_ONCE))).join("\n") == ""
    },
})
