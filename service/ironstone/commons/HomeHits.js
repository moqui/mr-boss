// What a search of HOME says of what it found, in Commons' Search and in the palette (mr-home plan/design-core-apps.md §1.5): the kind of thing in
// a home's words, and one fact that tells it from another. No id, type or code: a home knows its things by name.
//
//     of({entityType, id})   {kindText, detailText} of a hit of mantle.search.UniversalSearchServices.search#Universal, or null at work
//
// It tells of what the search has found for the person and asks no right. CC0 plus patent grant.
const {one, toMillis} = ec.resource.script("component://framework/service/org/moqui/ScriptLib.js")
const script = name => ec.resource.script("component://mr-mantle/service/mantle/" + name)
const contacts = script("party/HouseholdContacts.js")
const L = text => ec.l10n.localize(text)

// Of a person of the household what they are there, of a contact whose it is
function party(partyId) {
    const kind = contacts.kindOf(partyId)
    if (kind === "mine") return [L("My contact")]
    if (kind === "household") return [L("Household contact")]
    if (partyId === contacts.household()) return [L("Household")]
    return [contacts.placeTexts([partyId]).get(partyId) || L("Person")]
}
function event(workEffortId) {
    const row = one("mantle.work.effort.WorkEffort", {workEffortId}) || {}
    const start = toMillis(row.actualStartDate || row.estimatedStartDate)
    if (start != null) return [L("Event"), ec.l10n.format(String(start), "EEE, MMM d, yyyy h:mm a")]
    const day = row.allDayStart == null ? null : script("ledger/EntityLib.js").calendarDateText(row.allDayStart)
    return [L("Event"), day && ec.l10n.format(day, "EEE, MMM d, yyyy")]
}
function task(workEffortId) {
    const {statusId} = one("mantle.work.effort.WorkEffort", {workEffortId}) || {}
    return [L("Task"), statusId && script("work/StatusWords.js").nameOf(statusId)]
}
const pageKind = wikiSpaceId => L(wikiSpaceId === script("party/HouseholdPages.js").notes() ? "My note" : "Household page")
const page = wikiPageId => [pageKind(one("moqui.resource.wiki.WikiPage", {wikiPageId})?.wikiSpaceId)]

const KINDS = {MantleParty: party, MantleTask: task, MantleEvent: event, MantleWikiPage: page}
function of({entityType, id}) {
    if (!contacts.isHome() || !KINDS[entityType]) return null
    const [kindText, detailText] = KINDS[entityType](id)
    return {kindText, detailText: detailText || null}
}
;({of, party, pageKind})
