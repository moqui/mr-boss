// QuickCreate (screen/Commons/QuickCreate.xml, impl-drawers-commons.md M2): each kind renders in qvt, with the record of the
// screen context as a chip; each kind's transition creates its record through service/ironstone/commons/QuickCreateServices.xml and
// answers JSON messageInfos (so the shell's dialog closes) with the record's screen: a task (on a record), an activity on the
// demo request (a call, and a meeting), an event with an attendee, a note on a record (its Chatter) and one without (the
// user's notes space), a personal and a directory contact, and a request. A record the user may not see is refused.
// Run: ./moq test mr-boss --spec QuickCreate
const webroot = "component://webroot/screen/webroot.xml"
const commons = "component://mr-boss/screen/Commons.xml"
const request = { recordEntity: "mantle.request.Request", recordId: "BOSS_DEMO_REQUEST", recordTitle: "Set up the shared team calendar" }

function render(parameters) {
    const str = ec.screen.makeTest().rootScreen(webroot).renderMode("qvt").withStaticData().render("apps/Commons/QuickCreate", Object.assign({ lastStandalone: "true" }, parameters || {}), null)
    const output = String(str.output || "")
    ec.message.clearErrors()
    return { status: str.status, errors: str.errorMessages.join(" | "), output, broken: /Error rendering|Exception in render/.test(output) }
}
function post(name, parameters) {
    const str = ec.screen.makeTest().rootScreen(commons).render(`QuickCreate/${name}`, parameters || {}, "post")
    let json = null
    try { json = JSON.parse(str.output) } catch (err) { json = null }
    ec.message.clearErrors()
    return { status: str.status, errors: str.errorMessages.join(" | "), json: json || {}, text: String(str.output || "").substring(0, 300) }
}
function sys(run) {
    const wasDisabled = ec.artifactExecution.disableAuthz()
    try { return run() } finally { if (!wasDisabled) ec.artifactExecution.enableAuthz() }
}
const one = (entityName, fields) => sys(() => ec.entity.find(entityName).condition(fields).one())
const list = (entityName, fields) => sys(() => Array.from(ec.entity.find(entityName).condition(fields).list()))
const message = (answer) => ((answer.json.messageInfos || [])[0] || {}).message || ""

spec({
    setupSpec() { login("john.doe") },
})

feature("the #kind form renders in qvt (#label)", {
    where: [
        // a web page the desktop app handed over (mr-moqui plans/Autofill-Tools.md §3.10): its title names the task, its address
        // and selection fill the notes
        { kind: "task", label: "Due", parameters: { pageUrl: "https://example.com/plan", pageTitle: "The launch plan", pageText: "Ship it on Friday." },
          also: ["The launch plan", "https://example.com/plan", "Ship it on Friday."] },
        // the server-static form composes "Linked to <record>" in the browser: the record's title is in its data
        { kind: "task", label: "Set up the shared team calendar", parameters: request },
        { kind: "activity", label: "An activity is always on a record", parameters: {} },
        { kind: "activity", label: "Meeting", parameters: request },
        { kind: "event", label: "Attendees", parameters: {} },
        { kind: "note", label: "Saved in your notes", parameters: {} },
        { kind: "note", label: "A note on", parameters: request },
        { kind: "note", label: "rich-light", parameters: request },
        { kind: "contact", label: "Directory (everyone)", parameters: {} },
        { kind: "request", label: "Customer", parameters: {} },
    ],
    expect({ kind, label, parameters, also }) {
        const shown = render(Object.assign({ kind }, parameters))
        shown.status == 200
        shown.errors == ""
        !shown.broken
        shown.output.includes(label)
        (also || []).every((text) => shown.output.includes(text))
        // server-static qvt returns compiled vnode props, not an HTML input; a bare Boolean prop compiles to "".
        kind !== "task" || /\bid:\s*["']QuickTask_workEffortName["'][^}]{0,600}\brequired:\s*(?:true|["']["'])/.test(shown.output)
    },
})

feature("a task on the record in context, assigned to john.doe and due on the day given", {
    when() {
        const created = post("createTask", Object.assign({ workEffortName: "Order the calendar subscription", estimatedCompletionDate: "2026-11-02", priority: "2" },
            { recordEntity: "mantle.party.Party", recordId: "ORG_ACME_BA" }))
        const id = created.json.workEffortId
        return { created, task: one("mantle.work.effort.WorkEffort", { workEffortId: id }),
            assignee: one("mantle.work.effort.WorkEffortParty", { workEffortId: id, partyId: "EX_JOHN_DOE", roleTypeId: "Assignee" }),
            link: one("mantle.work.effort.WorkEffortRecord", { workEffortId: id, recordEntityName: "mantle.party.Party", recordId: "ORG_ACME_BA" }) }
    },
    then({ created, task, assignee, link }) {
        created.errors == ""
        message(created) == "Task created: Order the calendar subscription"
        created.json.url == `/qapps/Commons/Tasks/TaskDetail?workEffortId=${task.workEffortId}`
        created.json.messageInfos[0].link == created.json.url
        !created.json.screenUrl
        task.workEffortTypeEnumId == "WetTask"
        task.priority == 2
        ec.l10n.format(task.estimatedCompletionDate, "yyyy-MM-dd") == "2026-11-02"
        assignee != null
        link != null
    },
})

feature("More options makes the #label and opens it; Create stays on the page", {
    where: [
        { label: "task", transition: "createTask", fields: { workEffortName: "Book the van" }, opens: json => "workEffortId=" + json.workEffortId },
        { label: "event", transition: "createEvent", fields: { workEffortName: "Van day", estimatedStartDate: "2026-11-03 09:00", estimatedCompletionDate: "2026-11-03 10:00" },
          opens: json => "workEffortId=" + json.workEffortId },
        { label: "note", transition: "createNote", fields: { title: "Van", noteText: "Keys are at the desk" }, opens: json => json.wikiPageId },
        { label: "contact", transition: "createContact", fields: { contactName: "Van Rental" }, opens: json => "partyId=" + json.partyId },
    ],
    expect({ transition, fields, opens }) {
        const opened = post(transition, Object.assign({ moreOptions: "More options" }, fields))
        const stayed = post(transition, fields)
        opened.errors == ""
        opened.json.screenUrl.includes(opens(opened.json))
        stayed.errors == ""
        stayed.json.screenUrl == null
    },
})

feature("an activity on the demo request: a call is a task, a meeting an event, both on the request", {
    when() {
        const callMade = post("createActivity", Object.assign({ activityType: "call", workEffortName: "Call about the calendar invoice",
            dueDate: "2026-11-03 10:00" }, request))
        const meetingMade = post("createActivity", Object.assign({ activityType: "meeting", workEffortName: "Walk through the calendar",
            dueDate: "2026-11-03 14:00", endDate: "2026-11-03 15:00" }, request))
        return { callMade, meetingMade,
            call_: one("mantle.work.effort.WorkEffort", { workEffortId: callMade.json.workEffortId }),
            meeting: one("mantle.work.effort.WorkEffort", { workEffortId: meetingMade.json.workEffortId }),
            links: list("mantle.request.RequestWorkEffort", { requestId: "BOSS_DEMO_REQUEST" }).map((row) => row.workEffortId) }
    },
    then({ callMade, meetingMade, call_, meeting, links }) {
        callMade.errors == ""
        message(callMade) == "Activity scheduled: Call about the calendar invoice"
        call_.workEffortTypeEnumId == "WetTask"
        call_.purposeEnumId == "WepPhoneCall"
        meetingMade.errors == ""
        meeting.workEffortTypeEnumId == "WetEvent"
        meeting.purposeEnumId == "WepMeeting"
        ec.l10n.format(meeting.estimatedCompletionDate, "HH:mm") == "15:00"
        links.includes(call_.workEffortId)
        links.includes(meeting.workEffortId)
        meetingMade.json.url == `/qapps/Commons/Calendar/EventDetail?workEffortId=${meeting.workEffortId}`
    },
})

feature("an event with an attendee, in john.doe's default calendar", {
    when() {
        const created = post("createEvent", { workEffortName: "Calendar training", estimatedStartDate: "2026-11-04 09:00",
            estimatedCompletionDate: "2026-11-04 10:30", attendeePartyIds: "ORG_ZIZI_JD" })
        const id = created.json.workEffortId
        return { created, event: one("mantle.work.effort.WorkEffort", { workEffortId: id }),
            attendee: one("mantle.work.effort.WorkEffortParty", { workEffortId: id, partyId: "ORG_ZIZI_JD", roleTypeId: "Assignee" }),
            mine: one("mantle.work.effort.WorkEffortParty", { workEffortId: id, partyId: "EX_JOHN_DOE", roleTypeId: "Assignee" }),
            calendars: list("mantle.work.calendar.CalendarWorkEffort", { workEffortId: id }).length }
    },
    then({ created, event, attendee, mine, calendars }) {
        created.errors == ""
        message(created) == "Event created: Calendar training"
        event.workEffortTypeEnumId == "WetEvent"
        event.purposeEnumId == "WepMeeting"
        attendee.statusId == "WeptOffered"
        mine.statusId == "WeptAssigned"
        calendars == 1
    },
})

feature("an all-day event has its days and no time", {
    when() {
        const created = post("createEvent", { workEffortName: "Team offsite", estimatedStartDate: "2026-11-05 00:00", estimatedCompletionDate: "2026-11-06 00:00", allDay: "Y" })
        return { created, event: one("mantle.work.effort.WorkEffort", { workEffortId: created.json.workEffortId }) }
    },
    then({ created, event }) {
        created.errors == ""
        event.estimatedStartDate == null
        // a date field reaches a script as the epoch millis of its UTC midnight
        new Date(Number(String(event.allDayStart))).toISOString().substring(0, 10) == "2026-11-05"
        new Date(Number(String(event.allDayEnd))).toISOString().substring(0, 10) == "2026-11-06"
    },
})

feature("event range: #label", {
    where: [
        { label: "earlier end is refused", end: "2026-11-05 09:00", allDay: "N", refused: true },
        { label: "equal end is refused", end: "2026-11-05 10:00", allDay: "N", refused: true },
        { label: "earlier last day is refused", end: "2026-11-04 00:00", allDay: "Y", refused: true },
        { label: "blank end defaults to one hour", end: null, allDay: "N", refused: false },
        { label: "same-day all-day event is valid", end: "2026-11-05 00:00", allDay: "Y", refused: false },
    ],
    when({ label, end, allDay, refused }) {
        const name = "Quick create range " + label
        const parameters = { workEffortName: name, estimatedStartDate: "2026-11-05 " + (allDay === "Y" ? "00:00" : "10:00"), allDay }
        if (end != null) parameters.estimatedCompletionDate = end
        const created = post("createEvent", parameters)
        return { created, event: one("mantle.work.effort.WorkEffort", { workEffortName: name }), refused, allDay }
    },
    then({ created, event, refused, allDay }) {
        refused ? created.errors.includes(allDay === "Y" ? "last day must be on or after" : "end must be after") : created.errors == ""
        refused ? event == null : event != null
        refused ? !created.json.workEffortId : !!created.json.workEffortId
        refused || allDay === "Y" || ec.l10n.format(event.estimatedCompletionDate, "yyyy-MM-dd HH:mm") == "2026-11-05 11:00"
        refused || allDay !== "Y" || new Date(Number(String(event.allDayStart))).toISOString().substring(0, 10) == "2026-11-05"
        refused || allDay !== "Y" || new Date(Number(String(event.allDayEnd))).toISOString().substring(0, 10) == "2026-11-05"
    },
})

feature("a note on the demo request is a rich text comment on its timeline, its mention notified", {
    when() {
        // joe.developer may not open the demo request, so he is told without it (SH-UI-009)
        const mentions = () => list("moqui.security.user.NotificationMessageByUser", { userId: "ORG_ZIZI_JD", topic: "ChatterMentionHidden" }).length
        const before = mentions()
        const body = '<p>Contractors get <strong>view</strong> access only, <span data-mention-id="ORG_ZIZI_JD">@Joe Developer</span>.</p>'
        const created = post("createNote", Object.assign({ title: "Access", noteText: body }, request))
        const id = created.json.communicationEventId
        return { created, before, after: mentions(), comm: one("mantle.party.communication.CommunicationEvent", { communicationEventId: id }),
            link: one("mantle.request.RequestCommEvent", { requestId: "BOSS_DEMO_REQUEST", communicationEventId: id }) }
    },
    then({ created, before, after, comm, link }) {
        created.errors == ""
        message(created) == "Note added to Set up the shared team calendar"
        created.json.url == "/qapps/Commons/Requests/RequestDetail?requestId=BOSS_DEMO_REQUEST"
        comm.communicationEventTypeId == "Comment"
        comm.contentType == "text/html"
        comm.body.includes("<strong>view</strong>")
        comm.body.includes('data-mention-id="ORG_ZIZI_JD"')
        link != null
        after == before + 1
    },
})

feature("a note without a record goes in john.doe's notes space, made on first use", {
    when() {
        const created = post("createNote", { title: "Gift ideas", noteText: "A shared calendar for the family." })
        const again = post("createNote", { title: "Gift ideas", noteText: "A second note with the same title." })
        const chinese = post("createNote", { title: "礼物 想法!", noteText: "Letters of any script name the page." })
        // a decomposed (NFD) Thai and accented title is saved composed; a mark with no letter before it is left out
        const marks = post("createNote", { title: "\u0301ภาษาไทย cafe\u0301", noteText: "Combining marks name the page." })
        return { created, again, page: one("moqui.resource.wiki.WikiPage", { wikiPageId: created.json.wikiPageId }),
            secondPage: one("moqui.resource.wiki.WikiPage", { wikiPageId: again.json.wikiPageId }),
            chinese, chinesePage: one("moqui.resource.wiki.WikiPage", { wikiPageId: chinese.json.wikiPageId }),
            marks, marksPage: one("moqui.resource.wiki.WikiPage", { wikiPageId: marks.json.wikiPageId }) }
    },
    then({ created, again, page, secondPage, chinese, chinesePage, marks, marksPage }) {
        created.errors == ""
        message(created) == "Note saved in your notes: Gift ideas"
        page.wikiSpaceId == "NOTES_EX_JOHN_DOE"
        page.pagePath == "Gift ideas"
        created.json.url == `/qapps/Commons/Notes?wikiPageId=${page.wikiPageId}`
        again.errors == ""
        secondPage.pagePath != "Gift ideas"
        secondPage.pagePath.startsWith("Gift ideas (")
        chinese.errors == "" && chinesePage.pagePath.startsWith("礼物 想法!")
        marks.errors == "" && marksPage.pagePath.startsWith("ภาษาไทย café")
    },
})

feature("a contact is personal by default, in john.doe's default book; or a directory contact", {
    when() {
        const personal = post("createContact", { partyTypeEnumId: "PtyPerson", contactName: "Mary Ann Smith", emailAddress: "mary.smith@example.com", phone: "(801) 555-0134" })
        const directory = post("createContact", { partyTypeEnumId: "PtyOrganization", contactName: "Calendar Experts Inc", contactBookId: "DIRECTORY" })
        const person = one("mantle.party.Person", { partyId: personal.json.partyId })
        return { personal, directory, party: one("mantle.party.Party", { partyId: personal.json.partyId }), person,
            inBook: one("mantle.party.contact.ContactBookParty", { contactBookId: personal.json.contactBookId, partyId: personal.json.partyId }),
            org: one("mantle.party.Party", { partyId: directory.json.partyId }), orgRole: one("mantle.party.PartyRole", { partyId: directory.json.partyId, roleTypeId: "Account" }) }
    },
    then({ personal, directory, party, person, inBook, org, orgRole }) {
        personal.errors == ""
        message(personal) == "Contact added: Mary Ann Smith"
        party.privateOwnerUserId == "EX_JOHN_DOE"
        person.firstName == "Mary Ann"
        person.lastName == "Smith"
        inBook != null
        personal.json.url == `/qapps/Commons/Contacts/ContactDetail?partyId=${party.partyId}`
        directory.errors == ""
        message(directory) == "Contact added to the directory: Calendar Experts Inc"
        org.privateOwnerUserId == null
        org.partyTypeEnumId == "PtyOrganization"
        orgRole != null
    },
})

feature("a request with the party in context as its customer", {
    when() {
        const created = post("createRequest", { requestName: "Calendar access for Bob", requestTypeEnumId: "RqtSupport", priority: "5",
            recordEntity: "mantle.party.Party", recordId: "ORG_ACME_BA" })
        const id = created.json.requestId
        const onTask = post("createRequest", { requestName: "Follow up the call", recordEntity: "mantle.work.effort.WorkEffort", recordId: "BOSS_DEMO_TODAY_CALL" })
        return { created, req: one("mantle.request.Request", { requestId: id }),
            customer: one("mantle.request.RequestParty", { requestId: id, partyId: "ORG_ACME_BA", roleTypeId: "Customer" }),
            partyLink: one("mantle.request.RequestRecord", { requestId: id, recordEntityName: "mantle.party.Party", recordId: "ORG_ACME_BA" }),
            onTask, taskLink: one("mantle.request.RequestWorkEffort", { requestId: onTask.json.requestId, workEffortId: "BOSS_DEMO_TODAY_CALL" }),
            taskGeneric: one("mantle.request.RequestRecord", { requestId: onTask.json.requestId, recordEntityName: "mantle.work.effort.WorkEffort", recordId: "BOSS_DEMO_TODAY_CALL" }) }
    },
    then({ created, req, customer, partyLink, onTask, taskLink, taskGeneric }) {
        created.errors == ""
        message(created) == "Request created: Calendar access for Bob"
        created.json.url == `/qapps/Commons/Requests/RequestDetail?requestId=${req.requestId}`
        req.statusId == "ReqSubmitted"
        customer != null
        partyLink != null
        onTask.errors == ""
        taskLink != null
        taskGeneric == null
    },
})

feature("an activity on another user's personal contact is refused and makes nothing", {
    allowMessageErrors: true,
    when() {
        sys(() => call("create#mantle.party.Party", { partyId: "BOSS_TEST_PRIVATE", partyTypeEnumId: "PtyPerson", privateOwnerUserId: "ORG_ZIZI_JD" }))
        const before = list("mantle.work.effort.WorkEffort", { workEffortName: "Call a private contact" }).length
        const refused = post("createActivity", { activityType: "call", workEffortName: "Call a private contact", dueDate: "2026-11-03 10:00",
            recordEntity: "mantle.party.Party", recordId: "BOSS_TEST_PRIVATE" })
        return { refused, before, after: list("mantle.work.effort.WorkEffort", { workEffortName: "Call a private contact" }).length }
    },
    then({ refused, before, after }) {
        refused.status == 400
        after == before
    },
})

// SEC-BOS-113: a request's customer passes raise#Request's party check: another user's personal contact is refused
feature("a request whose customer is another user's personal contact is refused and makes nothing (SEC-BOS-113)", {
    allowMessageErrors: true,
    when() {
        sys(() => { if (!one("mantle.party.Party", { partyId: "BOSS_TEST_PRIVATE" })) call("create#mantle.party.Party", { partyId: "BOSS_TEST_PRIVATE",
            partyTypeEnumId: "PtyPerson", privateOwnerUserId: "ORG_ZIZI_JD" }) })
        const refused = post("createRequest", { requestName: "BOSS_TEST Request for a private contact", customerPartyId: "BOSS_TEST_PRIVATE" })
        return { refused, made: list("mantle.request.Request", { requestName: "BOSS_TEST Request for a private contact" }).length }
    },
    then({ refused, made }) {
        refused.errors.includes("Customer BOSS_TEST_PRIVATE is not available")
        made == 0
    },
})

// SEC-BOS-113 (review): a task's or an activity's assignee and a request's customer are parties the user may reach
// (PartyReach.js visibleParties): another top-level organization's staff is refused to joe, though the person's party is shared
feature("another organization's staff is no assignee or customer for joe's quick create (SEC-BOS-113)", {
    allowMessageErrors: true,
    when() {
        sys(() => {
            if (one("mantle.party.Party", { partyId: "BOSS_TEST_OTHERCO" })) return
            call("create#mantle.party.Party", { partyId: "BOSS_TEST_OTHERCO", partyTypeEnumId: "PtyOrganization", ownerPartyId: "BOSS_TEST_OTHERCO" })
            call("create#mantle.party.Organization", { partyId: "BOSS_TEST_OTHERCO", organizationName: "BOSS_TEST Other Company" })
            call("create#mantle.party.PartyRole", { partyId: "BOSS_TEST_OTHERCO", roleTypeId: "OrgInternal" })
            call("create#mantle.party.Party", { partyId: "BOSS_TEST_OTHER_STAFF", partyTypeEnumId: "PtyPerson", ownerPartyId: "_NA_" })
            call("create#mantle.party.Person", { partyId: "BOSS_TEST_OTHER_STAFF", firstName: "Olga", lastName: "Othercompany" })
            call("create#mantle.party.PartyRelationship", { relationshipTypeEnumId: "PrtEmployee", fromPartyId: "BOSS_TEST_OTHER_STAFF", fromRoleTypeId: "Employee",
                toPartyId: "BOSS_TEST_OTHERCO", toRoleTypeId: "OrgEmployer", fromDate: new Date(0) })
        })
        login("joe.developer")
        try {
            return {
                task: post("createTask", { workEffortName: "BOSS_TEST Task for another company", assignToPartyId: "BOSS_TEST_OTHER_STAFF" }),
                request: post("createRequest", { requestName: "BOSS_TEST Request for another company", customerPartyId: "BOSS_TEST_OTHER_STAFF" }),
                tasks: list("mantle.work.effort.WorkEffort", { workEffortName: "BOSS_TEST Task for another company" }).length,
                requests: list("mantle.request.Request", { requestName: "BOSS_TEST Request for another company" }).length,
            }
        } finally { login("john.doe") }
    },
    then({ task, request, tasks, requests }) {
        task.errors.includes("Party BOSS_TEST_OTHER_STAFF not found")
        request.errors.includes("Customer BOSS_TEST_OTHER_STAFF is not available")
        tasks == 0
        requests == 0
    },
})

// SEC-BOS-87: a screen's context record of a registered type takes a quick create by its registration's rule (a store by its
// organization, a container by its facility, a pay run by People's payroll read); another organization's store and an entity
// that is no registered record type are refused
feature("quick create on a registered record type of an app's screen, by its rule; another organization's store and an unregistered type refused (SEC-BOS-87)", {
    allowMessageErrors: true,
    when() {
        const task = (name, recordEntity, recordId) => post("createTask", { workEffortName: name, estimatedCompletionDate: "2026-11-02", recordEntity, recordId })
        const store = task("Check the store's hours", "mantle.product.store.ProductStore", "POPC_DEFAULT")
        const container = task("Relabel the tote", "mantle.product.asset.Container", "BOSS_WH_TOTE_E1")
        const unregistered = task("Not a record", "moqui.basic.Enumeration", "RqtSupport")
        const joeStore = (() => { login("joe.developer"); try { return task("Joe on the retail store", "mantle.product.store.ProductStore", "POPC_DEFAULT") } finally { login("john.doe") } })()
        return { store, container, unregistered, joeStore,
            storeLink: one("mantle.work.effort.WorkEffortRecord", { workEffortId: store.json.workEffortId || "_NA_", recordEntityName: "mantle.product.store.ProductStore", recordId: "POPC_DEFAULT" }),
            joeTasks: list("mantle.work.effort.WorkEffort", { workEffortName: "Joe on the retail store" }).length }
    },
    then({ store, container, unregistered, joeStore, storeLink, joeTasks }) {
        store.errors == ""
        storeLink != null
        container.errors == ""
        unregistered.status == 400
        joeStore.status == 400
        joeTasks == 0
    },
})

// SEC-BOS-87 review: a registered type's rule is its owning app's own check, narrower than its organization: a user of Retail who
// is no Commerce staff gets no store's card and files nothing on it; a survey form is its purpose's readers' (not every Commons
// user's under the entity filters)
feature("a Retail user who is no Commerce staff is refused a store's card and quick create; a survey form is its readers' (SEC-BOS-87)", {
    allowMessageErrors: true,
    when() {
        const card = (recordEntity, recordId) => {
            const str = ec.screen.makeTest().rootScreen(commons).render("Chatter/recordCard", { recordEntity, recordId }, null)
            let json = null
            try { json = JSON.parse(str.output) } catch (err) { json = null }
            ec.message.clearErrors()
            return { status: str.status, json: json || {}, errors: str.errorMessages.join(" | ") }
        }
        const task = (name, recordEntity, recordId) => post("createTask", { workEffortName: name, estimatedCompletionDate: "2026-11-02", recordEntity, recordId })
        const johnStoreCard = card("mantle.product.store.ProductStore", "POPC_DEFAULT")
        const johnFormCard = card("moqui.screen.form.DbForm", "BOSS_MKT_FORM_VISIT")
        login("customerservice.agent")
        try {
            return {
                johnStoreCard,
                johnFormCard,
                storeCard: card("mantle.product.store.ProductStore", "POPC_DEFAULT"),
                storeTask: task("Agent on the retail store", "mantle.product.store.ProductStore", "POPC_DEFAULT"),
                formCard: card("moqui.screen.form.DbForm", "BOSS_MKT_FORM_VISIT"),
                formTask: task("Agent on the visit survey", "moqui.screen.form.DbForm", "BOSS_MKT_FORM_VISIT"),
                agentTasks: list("mantle.work.effort.WorkEffort", { workEffortName: "Agent on the retail store" }).length
                    + list("mantle.work.effort.WorkEffort", { workEffortName: "Agent on the visit survey" }).length
            }
        } finally { login("john.doe") }
    },
    then({ johnStoreCard, johnFormCard, storeCard, storeTask, formCard, formTask, agentTasks }) {
        // a card the user may not see names the id alone, with no type
        !!johnStoreCard.json.typeLabel && !!johnFormCard.json.typeLabel
        !storeCard.json.typeLabel && storeCard.json.title == "POPC_DEFAULT"
        storeTask.status == 400
        !formCard.json.typeLabel && formCard.json.title == "BOSS_MKT_FORM_VISIT"
        formTask.status == 400
        agentTasks == 0
    },
})

// a site is its organizations' (the internal organizations its apps mount, its shop's stores'), not public content every user
// files notes on (SEC-BOS-87 review)
feature("a site's card and notes are its organizations' users': Retail's shop site for Retail's agent, not Services' (SEC-BOS-87)", {
    allowMessageErrors: true,
    when() {
        const card = (user) => {
            login(user)
            try {
                const str = ec.screen.makeTest().rootScreen(commons).render("Chatter/recordCard", { recordEntity: "mantle.public.PublicSite", recordId: "ZIZI_SHOP" }, null)
                let json = null
                try { json = JSON.parse(str.output) } catch (err) { json = null }
                ec.message.clearErrors()
                return json || {}
            } finally { login("john.doe") }
        }
        const servicesTask = (() => { login("customerservice.services"); try {
            return post("createTask", { workEffortName: "Services on Retail's site", estimatedCompletionDate: "2026-11-02", recordEntity: "mantle.public.PublicSite", recordId: "ZIZI_SHOP" })
        } finally { login("john.doe") } })()
        return { retail: card("customerservice.agent"), services: card("customerservice.services"), servicesTask }
    },
    then({ retail, services, servicesTask }) {
        !!retail.typeLabel
        !services.typeLabel
        servicesTask.status == 400
    },
})
