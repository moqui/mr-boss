// Sharing a note with a household (mr-home plan/design-core-apps.md §6.5): in a request of HOME a copy of it becomes a page of the household, and the
// note stays its writer's alone. For the screens of Notes, in the browser and in the terminal. CC0 plus patent grant.
const homePages = ec.resource.script("component://mr-mantle/service/mantle/party/HouseholdPages.js")
const KNOWLEDGE = "ironstone.commons.KnowledgeServices."
const call = (name, parameters) => ec.service.sync().name(KNOWLEDGE + name).parameters(parameters).call() || {}
// {shares: whether a note is shared by a copy and not moved, shareSpaceId: the household's space, null where there is none to share with}
const offer = () => (homePages.isHome() ? {shares: true, shareSpaceId: homePages.shared()} : {})
// The copy {wikiPageId, message, url}, or null with an error
function share({wikiPageId, toParentPath, toPageName}) {
    const toWikiSpaceId = homePages.shared()
    const note = call("get#PageRef", {wikiPageId: wikiPageId || ""})
    if (ec.message.hasError()) return null
    if (!note.isMyNotes || !toWikiSpaceId) {
        ec.message.addError(ec.l10n.localize(toWikiSpaceId ? "Note not found" : "There is no household to share it with"))
        return null
    }
    const made = call("duplicate#Page", {wikiPageId, toWikiSpaceId, toParentPath: toParentPath || "", toPageName: toPageName || note.pageName})
    if (ec.message.hasError()) return null
    return {
        wikiPageId: made.wikiPageId,
        message: ec.l10n.localize("A copy is with the household pages"),
        url: ec.resource.script("component://mr-boss/service/ironstone/shared/AppPaths.js").path("wiki", {wikiPageId: made.wikiPageId})
    }
}
;({offer, share})
