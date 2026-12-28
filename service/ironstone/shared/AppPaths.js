// The addresses that Commons' and Comms' services put in their answers, in one place (mr-home plan/design-core-apps.md §6.1). For a business
// each is a page of Commons or Comms. HOME mounts the same screens under roots of its own and calls the same services, so in a household's
// request each is HOME's page, by its registered route (Mantle's record/RecordRoutes.js), or null where the person has none: the name
// is then plain text. No service or shared screen writes such an address itself.
//
// path(name, parameters): the page to go to now. A parameter that is null is left out.
// stored(name, parameters): the link of a mail, a push or a stored notice. A household's names the record, and is resolved as it is opened.
// open(record): where a stored link leads the signed-in person, as Commons' openRecord does.
// commonsOf(appRoot): the app that has Contacts, Notes and Commons' other pages, for a screen that several apps mount. CC0 plus patent grant.
const households = ec.resource.script("component://mr-mantle/service/mantle/party/Households.js")
const access = ec.resource.script("component://mr-mantle/service/mantle/Access.js")

const [WORK, PARTY, PAGE] = ["mantle.work.effort.WorkEffort", "mantle.party.Party", "moqui.resource.wiki.WikiPage"]
const REQUEST = "mantle.request.Request"
const MESSAGE = "mantle.party.communication.CommunicationEvent"
// name: [the business's page, and of a record's page its entity and the parameter with its id]. The key of HOME's route is page.<name>.
const PAGES = {
    contact: ["Commons/Contacts/ContactDetail", PARTY, "partyId"],
    contacts: ["Commons/Contacts"],
    contactImport: ["Commons/Contacts/Import"],
    task: ["Commons/Tasks/TaskDetail", WORK, "workEffortId"],
    tasks: ["Commons/Tasks"],
    event: ["Commons/Calendar/EventDetail", WORK, "workEffortId"],
    calendar: ["Commons/Calendar"],
    calendars: ["Commons/Settings/Calendars"],
    resource: ["Commons/Calendar/Schedules/ResourceDetail"],
    request: ["Commons/Requests/RequestDetail", REQUEST, "requestId"],
    note: ["Commons/Notes", PAGE, "wikiPageId"],
    wiki: ["Commons/Knowledge", PAGE, "wikiPageId"],
    files: ["Commons/Files", "moqui.resource.ResourceDrive", "drive"],
    search: ["Commons/Search"],
    quickCreate: ["Commons/QuickCreate"],
    notifications: ["Commons/Notifications"],
    preferences: ["Commons/Settings/Preferences"],
    notificationSettings: ["Commons/Settings/Notifications"],
    devices: ["Commons/Settings/Sync"],
    chat: ["Comms/Chat"],
    inbox: ["Comms/Inbox"],
    message: ["Comms/Inbox/MessageDetail", MESSAGE, "communicationEventId"],
    compose: ["Comms/Inbox/Compose"],
    calls: ["Comms/Calls/History"],
    mailAccounts: ["Comms/Settings/MailAccounts"],
    mailAccount: ["Comms/Settings/MailAccounts/Account"]
}
// The records that get#RecordLink also takes by the type of their search document
const DOCUMENTS = {
    MantleParty: PARTY,
    MantleRequest: REQUEST,
    MantleWorkEffort: WORK,
    MantleTask: WORK,
    MantleEvent: WORK,
    MantleProject: WORK,
    MantleWikiPage: PAGE,
    MantleCommunicationEvent: MESSAGE
}
const entityOf = ({recordEntityName, docType}) => recordEntityName || DOCUMENTS[docType] || null
let loaded = null
const routes = () => (loaded ||= ec.resource.script("component://mr-mantle/service/mantle/record/RecordRoutes.js"))
const query = parameters =>
    Object.entries(parameters)
        .filter(([, value]) => value != null)
        .map(([name, value]) => encodeURIComponent(name) + "=" + encodeURIComponent(value))
        .join("&")

function path(name, parameters = {}) {
    if (!households.mode()) {
        const asked = query(parameters)
        return "/qapps/" + PAGES[name][0] + (asked && "?" + asked)
    }
    // somebody of the household has a page of their own there
    const pages = name === "contact" ? routes().personPages(parameters.partyId) : [["page." + name, parameters]]
    for (const [key, given] of pages) {
        const found = routes().page(key, given)
        if (found) return found.url
    }
    return null
}
function stored(name, parameters = {}) {
    const [, entity, field] = PAGES[name]
    if (!households.mode()) return path(name, parameters)
    const {[field]: id, ...further} = parameters
    return storedRecord(entity, id, further)
}
// A household's link to any record, or null in a business's request, whose services have the page they came from
const storedRecord = (recordEntityName, id, further = {}) =>
    households.mode() ? routes().openUrl(recordEntityName, id, further) : null

// What get#RecordLink answers in a household's request
const recordRoute = record => routes().recordRoute({recordEntityName: entityOf(record), recordId: record.id})

// Whether the person's own grants open the app of an address: what a link leads to from another app, which may not be theirs
function appOpens(url) {
    const app = /^\/q?apps\/([^/?#]+)/.exec(url)?.[1]
    const location = app && ec.screen.pathLocation("", "apps/" + app)
    return !app || (!!location && !!ec.artifactExecution.isPermittedOwn(location, "AT_XML_SCREEN", "view"))
}
// open({recordEntityName or docType, id, parameters}): {url, inHousehold}. A household's record opens in HOME, in its household, and a
// business's in the business's apps, whichever of the two the request is of. Without a right to it, as for a record that is not there, url is null.
function open(record) {
    const recordEntityName = entityOf(record)
    if (recordEntityName && (households.mode() || households.ids().length)) {
        const found = routes().openRecord({recordEntityName, recordId: record.id, parameters: record.parameters})
        if (found.url || found.householdPartyId) return {url: found.url, inHousehold: true}
    }
    const fromHome = !!households.mode()
    const url = access.inBusiness(() => {
        const {recordEntityName, docType, id} = record
        const link = ec.service
            .sync()
            .name("ironstone.commons.PaletteServices.get#RecordLink")
            .parameters({recordEntityName: recordEntityName || null, docType: docType || null, id})
            .call()
        return link?.url && (!fromHome || appOpens(link.url)) ? link.url : null
    })
    return {url, inHousehold: false}
}
const inHousehold = () => !!households.mode()
const commonsOf = appRoot => (inHousehold() ? appRoot : "Commons")

;({names: Object.keys(PAGES), path, stored, storedRecord, recordRoute, open, commonsOf, inHousehold})
