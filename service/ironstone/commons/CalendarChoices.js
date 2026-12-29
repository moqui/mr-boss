// The calendars that the form of an event offers, of get#UserCalendars' answer (the quick event, EventDetail, an import): those whose
// events the user may change, but no subscription. In a household's request none of a business or of another household; in a business's
// the household's is there under the household's name, as "Household" says nothing beside calendars of work (mr-home
// plan/design-core-apps.md §6.2). An event in a household's calendar is seen by all of its people, which the form says before it is
// saved, and is on nobody more than on the others. CC0 plus patent grant.
const households = ec.resource.script("component://mr-mantle/service/mantle/party/Households.js")
const {one, partyName} = ec.resource.script("component://mr-mantle/service/mantle/ledger/EntityLib.js")
const isHousehold = calendar => households.isHousehold(calendar.ownerPartyId)
const isOffered = calendar =>
    ["CalpEdit", "CalpManage"].includes(calendar.permissionEnumId) &&
    calendar.calendarKindEnumId !== "CalkSubscription" &&
    !(households.mode() && calendar.isElsewhere)
const nameOf = calendar => (calendar.isElsewhere && isHousehold(calendar) && calendar.ownerName) || calendar.calendarName
// Who sees an event of the calendar: of a household's in every request, of one's own only in a household's; null where the form says nothing
function seenBy(calendar) {
    if (isHousehold(calendar))
        return ec.resource.expand("Everyone in ${householdName} sees it", "", {
            householdName: calendar.ownerName || partyName(calendar.ownerPartyId, {stored: true})
        })
    if (!households.mode()) return null
    const isAlone = calendar.isOwner && !calendar.shareCount && !calendar.hasPublishLink
    return ec.l10n.localize(isAlone ? "Only you see it" : "Others see it too")
}
// Whether an event may be put in the calendar in this request: not in one that the forms do not offer. Whether the user may change it is
// add#CalendarEvent's to say.
function isTakenHere(calendarId) {
    if (!households.mode()) return true
    const row = one("mantle.work.calendar.Calendar", {calendarId})
    return !!row && !households.elsewhere(row.ownerPartyId)
}
// The same of one that was chosen, with an error for one that is not
function mayTake(calendarId) {
    if (!calendarId || isTakenHere(calendarId)) return true
    ec.message.addError(ec.l10n.localize("Choose a calendar of yours or of the household"))
    return false
}
const isOfHousehold = calendarId =>
    !!calendarId && isHousehold({ownerPartyId: one("mantle.work.calendar.Calendar", {calendarId})?.ownerPartyId})

;({isHousehold, isOffered, nameOf, seenBy, isTakenHere, mayTake, isOfHousehold})
