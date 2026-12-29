// The addresses that Commons' and Comms' services put in their answers, in one place (mr-home plan/design-core-apps.md §6.1). For a business
// each is a page of Commons or Comms. HOME mounts the same screens under roots of its own and calls the same services, so in a household's
// request each is HOME's page, by its registered route (Mantle's record/RecordRoutes.js), or null where the person has none: the name
// is then plain text. No service or shared screen writes such an address itself.
//
// path(name, parameters): the page to go to now. A parameter that is null is left out.
// stored(name, parameters): the link of a mail, a push or a stored notice, always the business's: the page, or for a household's record
// Commons' openRecord, which resolves it as it is opened. It says nothing of who sends it. Who has HOME alone gets HOME's own beside it, as the
// notice is sent (noticeLinks of Mantle's RecordRoutes.js).
// open(record): where a stored link leads the signed-in person, as the openRecord of Commons and of HOME do.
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
    account: ["Commons/Settings/Account"],
    vault: ["Commons/Vault"],
    vaultKey: ["Commons/Settings/VaultKey"],
    chat: ["Comms/Chat", "moqui.chat.ChatRoom", "chatRoomId"],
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
// The records whose page get#RecordLink does not know
const APART = ["files", "chat"]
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
    const {[field]: id, ...further} = parameters
    return storedRecord(entity, id, further) || path(name, parameters)
}
// The link to any record of a household, and to every record in a household's request, whose pages are no business's. Null for any other: its
// services have the page they came from
const storedRecord = (recordEntityName, id, further = {}) =>
    id && (households.mode() || routes().householdOf(recordEntityName, id))
        ? "/apps/Commons/openRecord?" + query({recordEntityName, id, ...further})
        : null

// What get#RecordLink answers in a household's request
const recordRoute = record => routes().recordRoute({recordEntityName: entityOf(record), recordId: record.id})

// Whether the person's own grants open the app of an address: what a link leads to from another app, which may not be theirs
function appOpens(url) {
    const app = /^\/q?apps\/([^/?#]+)/.exec(url)?.[1]
    const location = app && ec.screen.pathLocation("", "apps/" + app)
    return !app || (!!location && !!ec.artifactExecution.isPermittedOwn(location, "AT_XML_SCREEN", "view"))
}
// An address with what a stored link says of the page beside it
function withFurther(url, parameters = {}) {
    const [address, ...anchor] = url.split("#")
    const there = (address.split("?")[1] || "").split("&").map(pair => decodeURIComponent(pair.split("=")[0]))
    const further = query(Object.fromEntries(Object.entries(parameters || {}).filter(([name]) => !there.includes(name))))
    return [address + (further && (address.includes("?") ? "&" : "?") + further), ...anchor].join("#")
}
// The business's page of a record, for who sees it, or null
function businessPage(record) {
    const {recordEntityName, docType, id, parameters} = record
    const apart = APART.find(name => PAGES[name][1] === recordEntityName)
    if (apart)
        return routes().sees(recordEntityName, id, parameters || {}) ? path(apart, {[PAGES[apart][2]]: id, ...parameters}) : null
    const link = ec.service
        .sync()
        .name("ironstone.commons.PaletteServices.get#RecordLink")
        .parameters({recordEntityName: recordEntityName || null, docType: docType || null, id})
        .call()
    if (ec.message.hasError()) throw new Error(ec.message.getErrorsString())
    return link?.url ? withFurther(link.url, parameters) : null
}
// open({recordEntityName or docType, id, parameters}): {url, inHousehold}. A household's record opens in HOME, in its household, and a
// business's in the business's apps, whichever of the two the request is of. Without a right to it, as for a record that is not there, url is
// null. What fails is logged and leaves no error: the caller has one answer for everything that does not open.
function open(record) {
    ec.message.pushErrors()
    try {
        return opened(record)
    } catch (err) {
        ec.logger.warn(`No link for ${record.recordEntityName || record.docType} ${record.id}: ${err?.message ?? err}`)
        return {url: null, inHousehold: false}
    } finally {
        ec.message.clearErrors()
        ec.message.popErrors()
    }
}
function opened(record) {
    const recordEntityName = entityOf(record)
    if (recordEntityName && (households.mode() || households.ids().length)) {
        const found = routes().openRecord({recordEntityName, recordId: record.id, parameters: record.parameters})
        if (found.url || found.householdPartyId) return {url: found.url, inHousehold: true}
    }
    const fromHome = !!households.mode()
    const url = access.inBusiness(() => {
        const page = businessPage(record)
        return page && (!fromHome || appOpens(page)) ? page : null
    })
    return {url, inHousehold: false}
}
const inHousehold = () => !!households.mode()
const commonsOf = appRoot => (inHousehold() ? appRoot : "Commons")

;({names: Object.keys(PAGES), path, stored, storedRecord, recordRoute, open, commonsOf, inHousehold})
