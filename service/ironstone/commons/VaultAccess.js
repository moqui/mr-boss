// Who uses the pages of the vault, and whose names they show (Commons › Vault, Settings › Vault key; mr-home plan/design-core-apps.md §6.5).
// For a business everybody who has Commons. In a household's request who holds HOUSEHOLD_VAULT_USE there: a member from the start, a child
// once an organizer turns it on, and no guest. The pages' transitions and services ask here, so the menu is not all that holds it. The
// framework's vault services (/rest/s1/vault) are every account's and know no household: they keep to a person's own vaults,
// which are the person's and of no organization. CC0 plus patent grant.
const households = ec.resource.script("component://mr-mantle/service/mantle/party/Households.js")
const access = ec.resource.script("component://mr-mantle/service/mantle/Access.js")

const USE = "HOUSEHOLD_VAULT_USE"
const isHome = () => !!households.mode()
const mayUse = () => !isHome() || access.hasIn(USE, households.mode().householdPartyId)
const offText = () =>
    ec.l10n.localize(
        "The vault is not turned on for you in this household. An organizer turns it on for a child; a guest has none."
    )
// With an error, and true, for who has no vault here
function refused() {
    if (mayUse()) return false
    ec.message.addError(offText())
    return true
}
// Of the users that this page's people search leaves out, those the person knows all the same: a vault is the person's own at home and at
// work, so somebody of a household of theirs has a name at work, and in a household's request somebody they reach at work
function knownElsewhere(userIds) {
    const partyId = ec.user.userAccount?.partyId
    if (!userIds.length || !partyId || !households.ids().length) return []
    const accounts = Array.from(
        ec.entity.find("moqui.security.UserAccount").condition("userId", "in", userIds).disableAuthz().list()
    ).filter(account => account.partyId)
    const atHome = households
        .membershipsOf(partyId)
        .filter(row => row.memberKindEnumId !== "HmkGuest")
        .flatMap(row => households.peopleOf(row.organizationPartyId, true))
    const atWork = !isHome()
        ? []
        : access.inBusiness(() =>
              Array.from(ec.user.context.userOrgIds || []).length
                  ? ec.resource.script("component://mr-mantle/service/mantle/party/PartyReach.js").visibleParties(
                        accounts.map(account => account.partyId),
                        false
                    )
                  : []
          )
    const known = new Set([...atHome, ...atWork])
    return accounts.filter(account => known.has(account.partyId)).map(account => account.userId)
}
// Of these users the guests of the household in use, whom a vault is not shared with there: they have no vault page in it
function guestsOf(userIds) {
    if (!userIds.length || !households.mode()?.householdPartyId) return new Set()
    const {householdPartyId} = households.mode()
    const accounts = ec.entity.find("moqui.security.UserAccount").condition("userId", "in", userIds).disableAuthz().list()
    const isGuest = ({partyId}) => households.membershipOf(householdPartyId, partyId)?.memberKindEnumId === "HmkGuest"
    return new Set(
        Array.from(accounts)
            .filter(isGuest)
            .map(account => account.userId)
    )
}
// What the terminal says in the place of the page, whose keys never reach the server
const tuiText = (id, text) => {
    const {vaultNote} = ec.resource.script("component://framework/service/org/moqui/ui/ScreenMount.js").state().words
    const lines = mayUse() ? [ec.l10n.localize(text), vaultNote].filter(Boolean) : [offText()]
    return lines.map((line, i) => ({t: "text", id: id + (i || ""), text: line}))
}

;({isHome, mayUse, offText, refused, knownElsewhere, guestsOf, tuiText})
