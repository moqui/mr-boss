// The internal notes of a support case outside Customer Service (Mantle's request/CaseNotes.js, ironstone.customerservice
// AccessServices.check#CaseAccess): in Commons who may open the case reads the whole conversation; a colleague of the same organization
// without Customer Service, who sees the request since its queue is open to the organization, reads what was said with the customer,
// their own notes and the messages sent to them, on a page that is whole.
// The search's document of the case has what was said with the customer.
// Run: ./moq test mr-boss --spec CaseNotes
const lib = ec.resource.script("component://mr-boss/test/CustomerService/CustomerServiceSpecLib.js")
const {ids, users, asUser, system, invoke} = lib
const REQUEST = "mantle.request.Request"
const EVENT = "mantle.party.communication.CommunicationEvent"
const caseId = ids.thermostatCaseId
const reply = "BOSS_CS_CE_THERMO_REPLY",
    note = "BOSS_CS_CE_THERMO_NOTE"
// a user of the case's organization without Customer Service
const colleague = "catalog.method",
    colleagueId = "BOSS_PRD_METHOD"
const queue = {serviceQueueId: "BOSS_CS_SQ_SUPPORT"}
let queueVisibility
const setVisibility = visibilityEnumId =>
    system(() => invoke("update#mantle.request.support.ServiceQueue", Object.assign({visibilityEnumId}, queue)))
const made = {}
const followers = {[users.agentWarehouse]: "BOSS_CS_AGENT_WH", [colleague]: colleagueId}
// what a follower was told of the case's notes, with the record or without it
const told = userId =>
    system(
        () =>
            ec.entity
                .find("moqui.security.user.NotificationMessageByUser")
                .condition("userId", userId)
                .condition("topic", "in", ["RecordFollow", "RecordFollowHidden"])
                .count()
    )

function panel(name, parameters = {}, method = null) {
    const rendered = ec.screen
        .makeTest()
        .rootScreen("component://mr-boss/screen/Commons.xml")
        .render("Chatter/" + name, Object.assign({recordEntity: REQUEST, recordId: caseId}, parameters), method)
    const errors = Array.from(rendered.errorMessages || []).join(" | ")
    ec.message.clearErrors()
    return Object.assign({errors, status: rendered.status}, JSON.parse(rendered.output || "{}"))
}
const conversation = (user, parameters = {}) =>
    asUser(user, () => panel("timeline", Object.assign({kinds: "notes,messages", pageSize: 20}, parameters)))
// the notes and messages of the page; a save's changes come with them
const eventIds = data =>
    Array.from(data.entryList || [], entry => entry.communicationEventId).filter(Boolean)

spec({
    setupSpec() {
        queueVisibility = system(() => ec.entity.find("mantle.request.support.ServiceQueue").condition(queue).one().visibilityEnumId)
        setVisibility("SqvOrganization")
        asUser(colleague, () => (made.own = panel("logNote", {body: "<p>The colleague's own note</p>"}, "post").communicationEventId))
        asUser(users.agent, () => {
            made.message = panel("sendMessage", {body: "<p>For the colleague</p>", toUserIds: colleagueId}, "post").communicationEventId
        })
    },
    cleanupSpec() {
        for (const user of Object.keys(followers)) asUser(user, () => panel("unfollow", {}, "post"))
        system(() => {
            for (const communicationEventId of Object.values(made).filter(Boolean))
                invoke("mantle.party.CommunicationServices.delete#CommunicationEventRows", {communicationEventId})
        })
        setVisibility(queueVisibility)
        ec.message.clearErrors()
        login("john.doe")
    }
})

const same = (found, expected) => found.slice().sort().join() === expected.slice().sort().join()

feature("who may open the case reads its whole conversation in Commons", {
    when() {
        const data = conversation(users.agent)
        return {errors: data.errors, found: eventIds(data)}
    },
    then({errors, found}) {
        errors === ""
        ;[reply, note, made.own, made.message].filter(id => !found.includes(id)).length === 0
    }
})

feature("a colleague without the case reads the customer's side, their own note and the message sent to them", {
    when() {
        const all = conversation(colleague)
        const page = conversation(colleague, {pageSize: 2})
        return {errors: all.errors, hasMore: all.hasMore, found: eventIds(all), first: Array.from(page.entryList).length}
    },
    then({errors, hasMore, found, first}) {
        errors === ""
        same(found, [reply, made.own, made.message])
        !hasMore
        first >= 2
    }
})

feature("a note's page and its card follow the same rule", {
    when() {
        const visible = (user, recordId) =>
            asUser(
                user,
                () =>
                    invoke("mantle.party.CommunicationServices.get#RecordLinkInfo", {
                        recordEntityName: EVENT,
                        recordId,
                        checkOnly: true
                    }).recordVisible,
                false
            )
        return {
            agentSeesNote: visible(users.agent, note),
            colleagueSees: [note, reply, made.own, made.message].map(id => visible(colleague, id))
        }
    },
    then({agentSeesNote, colleagueSees}) {
        agentSeesNote === true
        colleagueSees == [false, true, true, true]
    }
})

feature("the case's search document has what was said with the customer", {
    when() {
        const {document} = system(() =>
            invoke("mantle.request.PeopleCaseServices.get#CaseDocumentData", {
                dataDocumentId: "MantleRequest",
                document: {
                    requestId: caseId,
                    name: "Thermostat",
                    communicationEvents: [reply, note].map(communicationEventId => ({communicationEventId, comBody: "text"}))
                }
            })
        )
        return {name: document.name, found: Array.from(document.communicationEvents, event => event.communicationEventId)}
    },
    then({name, found}) {
        name === "Thermostat"
        found == [reply]
    }
})

feature("a note of the case tells the followers who may open it", {
    when() {
        for (const user of Object.keys(followers)) asUser(user, () => panel("follow", {kinds: "notes"}, "post"))
        const before = Object.values(followers).map(told)
        asUser(users.agent, () => (made.followed = panel("logNote", {body: "<p>For who works the case</p>"}, "post").communicationEventId))
        return {added: Object.values(followers).map((userId, i) => told(userId) - before[i])}
    },
    then({added}) {
        added == [1, 0]
    }
})
