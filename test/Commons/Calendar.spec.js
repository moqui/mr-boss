// Commons Calendar (screen/Commons/Calendar.xml and Calendar.qvue, service/ironstone/commons/CalendarServices.xml; impl-drawers-commons.md
// M7, design-drawers-commons.md §7): the JSON transitions the calendar calls under the Commons app root, as john.doe, on the
// calendar demo (data/demo/12CalendarChatAndConsent.xml, CalendarDemoServices.load#CalendarDemo, loaded again here so the dates are
// from today in john.doe's time zone). The rail's calendars and defaults; the events of a day, a week, a month and the
// agenda, with the calendars turned off, declined invitations and the tasks (the Tasks list's Calendar link, showTasks=Y);
// the quick event; a move and a resize, notifying the attendees; a move onto another booking of its room refused, then kept
// anyway; a recurring event changed as this event, this and following and all events (mantle.work.EventServices
// update#EventOccurrence), and cancelled the same ways (one instance as an EXDATE of its series); the answer to an
// invitation; the popover; the search and Find a time; Joe's planning put in john.doe's own calendar stays Joe's to change
// (Commons calendar editors). Joe
// Developer may not see john.doe's family event nor change john.doe's events (IronStone R5, R28). Authorization stays on.
// Run: ./moq test mr-boss --spec Calendar
const commons = "component://mr-boss/screen/Commons.xml"
const pattern = "yyyy-MM-dd HH:mm:ss.SSS"
let D, weekStart, weekEnd
const made = {}

function call_(name, parameters, method) {
    const str = ec.screen.makeTest().rootScreen(commons).render(`Calendar/${name}`, parameters || {}, method || null)
    let json = null
    try { json = JSON.parse(str.output) } catch (err) { json = null }
    ec.message.clearErrors()
    return { status: str.status, errors: str.errorMessages.join(" | "), json: json || {}, text: String(str.output || "").substring(0, 300) }
}
const get = (name, parameters) => call_(name, parameters, null)
const post = (name, parameters) => call_(name, parameters, "post")
function sys(run) {
    const wasDisabled = ec.artifactExecution.disableAuthz()
    try { return run() } finally { if (!wasDisabled) ec.artifactExecution.enableAuthz() }
}
function as(username, run) {
    login(username)
    try { return run() } finally { login("john.doe") }
}
const one = (entityName, fields) => sys(() => ec.entity.find(entityName).condition(fields).one())
const all = (entityName, fields) => sys(() => Array.from(ec.entity.find(entityName).condition(fields).list()))
const addDays = (text, days) => { const [y, m, d] = text.split("-").map(Number); return new Date(Date.UTC(y, m - 1, d + days)).toISOString().substring(0, 10) }
const day = (offset) => addDays(D, offset)
const message = (answer) => ((answer.json.messageInfos || [])[0] || {}).message || ""
const shownIds = (setup) => (setup.json.calendarList || []).filter((cal) => cal.shown).map((cal) => cal.calendarId).join(",")
const events = (start, end, extra) => get("calendarEvents", Object.assign({ start, end, calendarIds: "BOSS_DEMO_CAL_JD,BOSS_DEMO_CAL_FAMILY,BOSS_DEMO_CAL_TEAM,BOSS_DEMO_CAL_JOE,BOSS_DEMO_CAL_BOB,BOSS_DEMO_CAL_FEED" }, extra || {}))
const titles = (answer) => (answer.json.eventList || []).map((event) => event.title)
const byId = (answer, id) => (answer.json.eventList || []).filter((event) => event.workEffortId === id)
const millisOf = (text) => Number(String(ec.l10n.parseTimestamp(text.length === 10 ? text + " 00:00:00.000" : text + ":00.000", pattern)))
const userText = (value, format) => ec.l10n.format(value, format || "yyyy-MM-dd HH:mm")
// a date field reaches a script as yyyy-MM-dd text or the epoch millis of its UTC midnight
const dateOf = (value) => value == null ? null : (/^-?\d+$/.test(String(value)) ? new Date(Number(String(value))).toISOString().substring(0, 10) : String(value).substring(0, 10))
const notices = (userId, topic) => sys(() => Array.from(ec.entity.find("moqui.security.user.NotificationMessageUser").condition("userId", userId).list())
        .map((row) => ec.entity.find("moqui.security.user.NotificationMessage").condition("notificationMessageId", row.notificationMessageId).one())
        .filter((notice) => notice && notice.topic === topic))

spec({
    setupSpec() {
        login("john.doe")
        sys(() => call("ironstone.commons.CalendarDemoServices.load#CalendarDemo", {}))
        D = ec.l10n.format(ec.user.nowTimestamp, "yyyy-MM-dd")
        weekStart = D
        weekEnd = addDays(D, 6)
    },
    cleanup() { login("john.doe") },
    cleanupSpec() {
        // john.doe's answers to the planning are rows of their own (a reload of the demo puts back its row, not this): take them
        // off and load the demo again, so a spec after this one (EventDetail) finds the planning not answered
        sys(() => {
            ec.entity.find("mantle.work.effort.WorkEffortParty").condition({ workEffortId: "BOSS_DEMO_EV_PLANNING", partyId: "EX_JOHN_DOE" }).deleteAll()
            call("ironstone.commons.CalendarDemoServices.load#CalendarDemo", {})
        })
    },
})

feature("the rail has john.doe's calendars: his own, the subscription with its failed fetch, the Team, Joe's and Bob's; the defaults and his time zone", {
    when() {
        sys(() => call("ironstone.commons.CalendarServices.save#CalendarRailState", { hiddenCalendarIds: "", showTasks: "N", showDeclined: "N" }))
        const setup = get("calendarSetup")
        const of = (id) => (setup.json.calendarList || []).find((cal) => cal.calendarId === id) || {}
        const demoIds = ["BOSS_DEMO_CAL_JD", "BOSS_DEMO_CAL_FAMILY", "BOSS_DEMO_CAL_TEAM", "BOSS_DEMO_CAL_JOE", "BOSS_DEMO_CAL_BOB", "BOSS_DEMO_CAL_FEED"]
        return { setup, mine: of("BOSS_DEMO_CAL_JD"), family: of("BOSS_DEMO_CAL_FAMILY"), team: of("BOSS_DEMO_CAL_TEAM"), joe: of("BOSS_DEMO_CAL_JOE"),
            bob: of("BOSS_DEMO_CAL_BOB"), feed: of("BOSS_DEMO_CAL_FEED"), allShown: demoIds.every((id) => of(id).shown) }
    },
    then({ setup, mine, family, team, joe, bob, feed, allShown }) {
        setup.status == 200
        setup.json.defaultCalendarId == "BOSS_DEMO_CAL_JD"
        setup.json.timeZone == "US/Central"
        setup.json.todayText == D
        mine.group == "mine"
        mine.isDefault
        mine.canAdd
        mine.color == "#1e88e5"
        family.group == "mine"
        feed.group == "subscription"
        !feed.canAdd
        feed.warning.includes("404")
        team.group == "shared"
        team.permissionEnumId == "CalpManage"
        team.canAdd
        joe.permissionEnumId == "CalpView"
        !joe.canAdd
        bob.freeBusyOnly
        allShown
        setup.json.defaults.view == "week"
        setup.json.defaults.workStart == "09:00"
        setup.json.roomOptions.some((room) => room.value === "BOSS_DEMO_ROOM_MAPLE")
        setup.json.me.partyId == "EX_JOHN_DOE"
    },
})

feature("an event local to another zone shows its time there too; the second hour column follows the preference", {
    when() {
        const zones = ec.resource.script("component://mr-mantle/service/mantle/party/TimeZones.js")
        const board = () => sys(() => ec.entity.find("mantle.facility.Facility").condition("facilityId", "BOSS_DEMO_ROOM_BOARD").one())
        const before = board().timeZone || null
        sys(() => board().set("timeZone", "Europe/London").update())
        zones.forget()
        try {
            const week = events(weekStart, weekEnd)
            const workshop = byId(week, "BOSS_DEMO_EV_WORKSHOP")[0] || {}
            const sync = byId(week, "BOSS_DEMO_EV_SYNC")[0] || {}
            const workshopStart = sys(() => ec.entity.find("mantle.work.effort.WorkEffort").condition("workEffortId", "BOSS_DEMO_EV_WORKSHOP").one().estimatedStartDate)
            const expected = zones.wallIn(Number(String(workshopStart)), "Europe/London")
            const setupWith = (secondTimeZone) => {
                let refused = false
                try { sys(() => call("ironstone.commons.CalendarServices.set#CalendarDefaults", { secondTimeZone })) } catch (err) { refused = true }
                refused = refused || ec.message.hasError()
                ec.message.clearErrors()
                return { refused, setup: get("calendarSetup").json }
            }
            const tokyo = setupWith("Asia/Tokyo")
            const off = setupWith("none")
            const bad = setupWith("Mars/Olympus")
            // the default: the zone set for john.doe's organization, and the demo's organizations set none
            const auto = setupWith("")
            const rooms = auto.setup.roomOptions || []
            return { workshop, sync, expected, tokyo, off, bad, auto, boardLabel: (rooms.find((room) => room.value === "BOSS_DEMO_ROOM_BOARD") || {}).label,
                mapleLabel: (rooms.find((room) => room.value === "BOSS_DEMO_ROOM_MAPLE") || {}).label }
        } finally {
            sys(() => board().set("timeZone", before).update())
            zones.forget()
        }
    },
    then({ workshop, sync, expected, tokyo, off, bad, auto, boardLabel, mapleLabel }) {
        // the workshop books the Board room, now in London: its time there beside john.doe's own
        workshop.homeZone == "Europe/London"
        workshop.homeZoneLabel == "London"
        workshop.homeStart == expected
        workshop.homeEnd > workshop.homeStart
        // the sync repeats in john.doe's own zone: no second time
        sync.homeStart == null
        !tokyo.refused && tokyo.setup.secondTimeZone == "Asia/Tokyo" && tokyo.setup.secondTimeZoneLabel == "Tokyo"
        tokyo.setup.defaults.secondTimeZone == "Asia/Tokyo"
        !off.refused && off.setup.secondTimeZone == null
        bad.refused && bad.setup.defaults.secondTimeZone == "none"
        !auto.refused && auto.setup.secondTimeZone == null && auto.setup.defaults.secondTimeZone == ""
        // a room in another zone says where it is
        boardLabel == "Board room · London"
        mapleLabel == "Maple meeting room"
    },
})

feature("the week has the team sync, the invitation to answer, the closure, the workshop, Joe's dentist and Bob's interview as Busy; not the declined demo", {
    when() {
        const week = events(weekStart, weekEnd)
        const declined = events(weekStart, weekEnd, { showDeclined: "Y" })
        return { week, declined, sync: byId(week, "BOSS_DEMO_EV_SYNC"), planning: byId(week, "BOSS_DEMO_EV_PLANNING")[0] || {},
            closed: byId(week, "BOSS_DEMO_EV_CLOSED")[0] || {}, interview: byId(week, "BOSS_DEMO_EV_INTERVIEW")[0] || {},
            dentist: byId(week, "BOSS_DEMO_EV_DENTIST")[0] || {}, workshop: byId(week, "BOSS_DEMO_EV_WORKSHOP")[0] || {} }
    },
    then({ week, declined, sync, planning, closed, interview, dentist, workshop }) {
        week.status == 200
        // the weekly sync's instance today at 10:00, from the series; its owner may change it
        sync.length == 1
        sync[0].start == D + " 10:00"
        sync[0].end == D + " 10:30"
        sync[0].recurring
        sync[0].instanceStart == D + " 10:00"
        sync[0].color == "#1e88e5"
        sync[0].canEdit
        sync[0].hasAttendees
        sync[0].url.includes("instanceStart=")
        // Joe's planning: an invitation not answered, in Joe's calendar, which john.doe may not change
        planning.partyStatusId == "WeptOffered"
        planning.start == day(2) + " 13:00"
        !planning.canEdit
        planning.color == "#fb8c00"
        // all day on D+3 and D+4: the end the day after the last
        closed.allDay
        closed.start == day(3)
        closed.end == day(5)
        closed.canEdit
        interview.freeBusyOnly
        interview.title == "Busy"
        !interview.url
        dentist.title == "Dentist"
        workshop.start == day(2) + " 09:00"
        !titles(week).includes("Vendor demo: shared printers")
        titles(declined).includes("Vendor demo: shared printers")
        byId(declined, "BOSS_DEMO_EV_VENDOR")[0].partyStatusId == "WeptDeclined"
    },
})

// Commons calendar editors (Nov 12, 2026): an invitation john.doe puts in his own calendar is there to be seen; the grid, the
// popover and EventDetail's access still give him no change of Joe's planning, and a move of it is refused
feature("Joe's planning put in john.doe's own calendar shows there and stays Joe's to change: no drag, no edit, a move refused", {
    when() {
        const added = sys(() => call("mantle.work.CalendarServices.add#CalendarEvent", { calendarId: "BOSS_DEMO_CAL_JD", workEffortId: "BOSS_DEMO_EV_PLANNING" }))
        const week = events(weekStart, weekEnd)
        const popover = get("eventSummary", { workEffortId: "BOSS_DEMO_EV_PLANNING" })
        const moved = post("moveEvent", { workEffortId: "BOSS_DEMO_EV_PLANNING", start: day(2) + " 15:00", end: day(2) + " 16:00" })
        const planning = one("mantle.work.effort.WorkEffort", { workEffortId: "BOSS_DEMO_EV_PLANNING" })
        sys(() => call("mantle.work.CalendarServices.remove#CalendarEvent", { calendarId: "BOSS_DEMO_CAL_JD", workEffortId: "BOSS_DEMO_EV_PLANNING" }))
        return { added, shown: byId(week, "BOSS_DEMO_EV_PLANNING")[0] || {}, popover, moved, planning }
    },
    then({ added, shown, popover, moved, planning }) {
        added.added == true
        shown.workEffortId == "BOSS_DEMO_EV_PLANNING"
        !shown.canEdit
        popover.json.event && !popover.json.event.canEdit
        moved.errors.includes("Only the organizer")
        userText(planning.estimatedStartDate) == day(2) + " 13:00"
    },
})

feature("a day, a month and the agenda: the moved instance next week in place of its own, the cancelled one gone, the yearly birthday", {
    when() {
        const today = events(D, D)
        const month = events(day(-3), day(38))
        const agenda = events(D, day(30))
        return { today, month, agenda, syncs: byId(month, "BOSS_DEMO_EV_SYNC").map((event) => event.start),
            moved: byId(month, "BOSS_DEMO_EV_SYNC_MOVED")[0] || {}, birthday: byId(agenda, "BOSS_DEMO_EV_BIRTHDAY")[0] || {} }
    },
    then({ today, month, syncs, moved, birthday }) {
        titles(today).includes("Team sync")
        !titles(today).includes("Dentist")
        // the rule's instances: today and in three and four weeks; a week on moved to the next day at 15:00, two weeks on cancelled
        syncs.includes(D + " 10:00")
        !syncs.includes(day(7) + " 10:00")
        !syncs.includes(day(14) + " 10:00")
        syncs.includes(day(21) + " 10:00")
        moved.start == day(8) + " 15:00"
        moved.recurringEventId == "BOSS_DEMO_EV_SYNC"
        moved.instanceStart == day(7) + " 10:00"
        !byId(month, "BOSS_DEMO_EV_SYNC_OFF").length
        birthday.allDay
        birthday.start == day(5)
        birthday.recurring
    },
})

feature("a calendar turned off leaves the grid, and stays off; an invitation in it still shows", {
    when() {
        post("saveRailState", { hiddenCalendarIds: "BOSS_DEMO_CAL_JOE,BOSS_DEMO_CAL_TEAM" })
        const setup = get("calendarSetup")
        const week = get("calendarEvents", { start: weekStart, end: weekEnd, calendarIds: shownIds(setup), hiddenCalendarIds: "BOSS_DEMO_CAL_JOE,BOSS_DEMO_CAL_TEAM" })
        const pref = sys(() => ec.user.getPreference("CALENDAR_HIDDEN"))
        post("saveRailState", { hiddenCalendarIds: "" })
        return { setup, week, pref, joe: (setup.json.calendarList || []).find((cal) => cal.calendarId === "BOSS_DEMO_CAL_JOE") || {} }
    },
    then({ week, pref, joe }) {
        pref == "BOSS_DEMO_CAL_JOE,BOSS_DEMO_CAL_TEAM"
        !joe.shown
        !titles(week).includes("Dentist")
        !titles(week).includes("Office closed for training")
        // Joe's planning is an invitation to john.doe: it shows with Joe's calendar off
        titles(week).includes("Release planning")
        titles(week).includes("Team sync")
    },
})

feature("with showTasks (the Tasks list's Calendar link) john.doe's tasks come at their due time", {
    when() {
        sys(() => call("ironstone.commons.DemoServices.load#TasksDemo", {}))
        const withTasks = events(day(-1), day(8), { showTasks: "Y" })
        const without = events(day(-1), day(8))
        const tasks = (withTasks.json.eventList || []).filter((event) => event.kind === "task")
        return { tasks, withoutTasks: (without.json.eventList || []).filter((event) => event.kind === "task").length }
    },
    then({ tasks, withoutTasks }) {
        tasks.length > 0
        tasks.every((task) => task.url.startsWith("/qapps/Commons/Tasks/TaskDetail?workEffortId="))
        tasks.some((task) => task.workEffortId === "BOSS_DEMO_TASK_PLAN")
        withoutTasks == 0
    },
})

feature("the quick event: in the default calendar with an attendee invited, a weekly repeat, a reminder and the Maple room; More options opens it", {
    when() {
        const answer = post("createEvent", { workEffortName: "BOSS_TEST quick planning", start: day(4) + " 15:00", end: day(4) + " 16:00", allDay: "N",
            calendarId: "BOSS_DEMO_CAL_JD", attendeePartyIds: "ORG_ZIZI_JD", repeat: "weekly", reminderMinutes: "15", facilityId: "BOSS_DEMO_ROOM_MAPLE", andOpen: "Y" })
        made.quick = answer.json.workEffortId
        const id = made.quick
        return { answer, row: one("mantle.work.effort.WorkEffort", { workEffortId: id }) || {}, inCalendar: one("mantle.work.calendar.CalendarWorkEffort", { calendarId: "BOSS_DEMO_CAL_JD", workEffortId: id }),
            joe: all("mantle.work.effort.WorkEffortParty", { workEffortId: id, partyId: "ORG_ZIZI_JD" })[0] || {},
            recurrence: one("mantle.work.effort.WorkEffortRecurrence", { workEffortId: id }) || {},
            reminder: all("mantle.work.effort.WorkEffortReminder", { workEffortId: id, partyId: "EX_JOHN_DOE" })[0] || {},
            room: one("mantle.work.effort.WorkEffortFacility", { workEffortId: id, facilityId: "BOSS_DEMO_ROOM_MAPLE" }) || {},
            invited: notices("ORG_ZIZI_JD", "EventInvitation").filter((notice) => String(notice.messageJson || "").includes(id)).length,
            weekday: ["SU", "MO", "TU", "WE", "TH", "FR", "SA"][new Date(Date.UTC(...day(4).split("-").map((part, index) => index === 1 ? Number(part) - 1 : Number(part)))).getUTCDay()] }
    },
    then({ answer, row, inCalendar, joe, recurrence, reminder, room, invited, weekday }) {
        answer.status == 200
        answer.errors == ""
        message(answer).startsWith("Event created")
        answer.json.screenUrl == "/qapps/Commons/Calendar/EventDetail?workEffortId=" + row.workEffortId
        row.workEffortName == "BOSS_TEST quick planning"
        userText(row.estimatedStartDate) == day(4) + " 15:00"
        userText(row.estimatedCompletionDate) == day(4) + " 16:00"
        row.purposeEnumId == "WepMeeting"
        inCalendar != null
        joe.statusId == "WeptOffered"
        joe.invitationSentDate != null
        invited == 1
        recurrence.rrule == "FREQ=WEEKLY;BYDAY=" + weekday
        reminder.offsetMinutes == 15
        room.statusId == "WefAssigned"
    },
})

feature("the calendar fits its rail and search field to the room left by the app drawer", {
    expect() {
        const source = ec.resource.getLocationText("component://mr-boss/screen/Commons/Calendar.qvue")
        const script = source.slice(source.indexOf("<script>") + 8, source.lastIndexOf("</script>"))
        const { wide, compactHeader } = runInContext(script, { module: { exports: {} } }).computed
        const vm = { calendarWidth: 740, $q: { screen: { width: 1280, gt: { sm: true } } } }
        wide.call(vm) == false
        compactHeader.call(vm) == true
        vm.calendarWidth = 1040
        wide.call(vm) == true
        compactHeader.call(vm) == true
        vm.calendarWidth = 1240
        compactHeader.call(vm) == false
    },
})

feature("the quick event end rule permits a cleared date mask and checks timed and inclusive all-day ranges", {
    expect() {
        const source = ec.resource.getLocationText("component://mr-boss/screen/Commons/Calendar.qvue")
        const script = source.slice(source.indexOf("<script>") + 8, source.lastIndexOf("</script>"))
        const component = runInContext(script, { module: { exports: {} } })
        const rule = (value, allDay) => component.methods.quickEndRule.call({ t: (text) => text }, value, { start: "2026-11-12 10:00", allDay })
        rule("", "N") == true
        rule("____-__-__ __:__", "N") == true
        rule("____-__-__", "Y") == true
        rule("2026-11-__ __:__", "N") == "The end must be after the start"
        rule("2026-11-12 09:00", "N") == "The end must be after the start"
        rule("2026-11-12 10:00", "N") == "The end must be after the start"
        rule("2026-11-12 11:00", "N") == true
        rule("2026-11-11", "Y") == "The last day must be on or after the start day"
        rule("2026-11-12", "Y") == true
    },
})

feature("agenda summaries accept proxied selections and ignore superseded or closed selections' responses", {
    expect() {
        const pending = [], errors = []
        const moqui = { request: () => ({ then: (success, failure) => pending.push({ success, failure }) }), handleAjaxError: (error) => errors.push(error) }
        const source = ec.resource.getLocationText("component://mr-boss/screen/Commons/Calendar.qvue")
        const script = source.slice(source.indexOf("<script>") + 8, source.lastIndexOf("</script>"))
        const component = runInContext(script, { module: { exports: {} }, moqui, window: { innerWidth: 1920 } })
        const point = {}
        component.methods.setAnchor.call(point, { getBoundingClientRect: () => ({ left: 269, top: 734, width: 1635, height: 52, right: 1904 }) })
        // A 400px summary and 420px editor can fit beside a full-width agenda row at a 1920px viewport.
        Math.max(point.anchorRect.left - 8, 1920 - point.anchorRect.left - point.anchorRect.width - 8) >= 420
        // A week chip leaves room beside it, so the popover opens beside the whole chip rather than over it.
        component.methods.setAnchor.call(point, { getBoundingClientRect: () => ({ left: 600, top: 300, width: 120, height: 40, right: 720 }) })
        point.anchorRect.width == 120
        component.methods.popupBindings.call({ phone: true }, "Event") == { title: "Event", width: "440" }
        const vm = Object.assign(component.data(), { setAnchor() {}, $nextTick: (run) => run(), url: (name) => name, scoped: (fields) => fields })
        let pop = vm.pop
        Object.defineProperty(vm, "pop", { get: () => pop, set(value) {
            // Vue wraps a raw computed agenda item when it enters reactive component data.
            pop = Object.assign({}, value, { item: value.item ? new Proxy(value.item, {}) : null })
        } })
        const a = { kind: "event", key: "series|2026-11-14 14:00", workEffortId: "series", recurringEventId: "series", instanceStart: "2026-11-14 14:00" }
        const b = Object.assign({}, a, { key: "series|2026-11-15 14:00", instanceStart: "2026-11-15 14:00" })
        const open = (item) => component.methods.openItem.call(vm, {}, item)
        const answer = (name) => ({ json: { visible: true, event: { name, calendar: null } } })
        open(a)
        vm.pop.item !== a
        pending[0].success(answer("Saturday"))
        vm.pop.event.name == "Saturday"
        vm.pop.loading == false
        open(a)
        open(b)
        pending[1].success(answer("Stale Saturday"))
        vm.pop.event == null
        vm.pop.loading == true
        pending[2].success(answer("Sunday"))
        vm.pop.event.name == "Sunday"
        open(a)
        open(a)
        pending[3].failure("stale error on the same occurrence")
        errors.length == 0
        vm.pop.loading == true
        pending[4].failure("current error")
        errors == ["current error"]
        vm.pop.loading == false
        open(b)
        vm.pop.open = false
        pending[5].success(answer("Closed Sunday"))
        vm.pop.event == null
    },
})

feature("the shared project calendar sends mutation scope in the body and keeps read scope in the URL", {
    expect() {
        const calls = []
        const moqui = { objToSearch: (fields) => "workEffortId=" + encodeURIComponent(fields.workEffortId),
            request: (url, options) => { calls.push({ url, options }); return { then() {} } } }
        const source = ec.resource.getLocationText("component://mr-boss/screen/Commons/Calendar.qvue")
        const script = source.slice(source.indexOf("<script>") + 8, source.lastIndexOf("</script>"))
        const component = runInContext(script, { module: { exports: {} }, moqui })
        const vm = Object.assign(component.data(), component.methods, { screenPath: "/qapps/Projects/Projects/ProjectDetail/Plan/Calendar",
            pathList: ["Projects", "Projects", "ProjectDetail", "Plan", "Calendar"], $root: { appRootPath: "/qapps", currentParameters: { workEffortId: "IRON" } },
            project: { canUpdate: true }, calendarOptions: [], setAnchor() {}, $nextTick() {} })
        vm.url("eventSummary") == vm.screenPath + "/eventSummary?workEffortId=IRON"
        vm.scoped({ workEffortId: "meeting" }) == { eventWorkEffortId: "meeting" }
        vm.action("createEvent") == "/Projects/Projects/ProjectDetail/Plan/Calendar/createEvent"
        vm.openQuick({ start: "2026-11-12 14:00", end: "2026-11-12 15:00" })
        vm.quick.initial.workEffortId == "IRON"
        const payload = { workEffortId: "meeting", start: "2026-11-12 16:00" }
        vm.post("moveEvent", payload)
        payload.workEffortId == "meeting"
        vm.saveRail({ hiddenCalendarIds: "cal" })
        vm.pop.event = { workEffortId: "meeting" }
        vm.respond("accept")
        vm.doChange("cancel", { workEffortId: "meeting" }, "this", "N")
        // a drag asks to keep the event's length, and a drag of its edge does not
        const asked = []
        vm.askMove = (item, values) => asked.push(values.keepLength)
        vm.unlisten = () => {}
        for (const mode of ["move", "resize"]) {
            vm.drag = { mode, started: true, item: { sAbs: 0, eAbs: 60 } }
            vm.preview = { day: "2027-11-07", start: 60, end: 150 }
            vm.onPointerUp({})
        }
        vm.drag = { mode: "moveDays", started: true, item: { sAbs: 0, eAbs: 60 } }
        vm.chipPreview = { delta: 1 }
        vm.onPointerUp({})
        asked == ["Y", "N", "Y"]
        calls.length == 4
        calls.every((call) => call.options.method === "POST" && !call.url.includes("?") && call.options.params.workEffortId === "IRON")
        calls[0].options.params.eventWorkEffortId == "meeting"
        calls[1].options.params.hiddenCalendarIds == "cal"
        !calls[1].options.params.eventWorkEffortId
        calls[2].options.params.eventWorkEffortId == "meeting"
        calls[3].options.params.eventWorkEffortId == "meeting"
        vm.pathList = ["Commons", "Calendar"]
        vm.screenPath = "/qapps/Commons/Calendar"
        vm.project = null
        vm.post("moveEvent", payload)
        calls[4].url == "/qapps/Commons/Calendar/moveEvent"
        calls[4].options.params.workEffortId == "meeting"
        !calls[4].options.params.eventWorkEffortId
        vm.openQuick({ start: "2026-11-12 14:00", end: "2026-11-12 15:00" })
        !vm.quick.initial.workEffortId
    },
})

feature("quick event range: #label", {
    where: [
        { label: "earlier end is refused", end: "09:00", allDay: "N", refused: true },
        { label: "equal end is refused", end: "10:00", allDay: "N", refused: true },
        { label: "earlier last day is refused", end: "previous", allDay: "Y", refused: true },
        { label: "blank end defaults to one hour", end: null, allDay: "N", refused: false },
        { label: "same-day all-day event is valid", end: "same", allDay: "Y", refused: false },
    ],
    when({ label, end, allDay, refused }) {
        const name = "BOSS_TEST quick range " + label
        const parameters = { workEffortName: name, start: day(4) + (allDay === "Y" ? "" : " 10:00"), allDay, calendarId: "BOSS_DEMO_CAL_JD" }
        if (end != null) parameters.end = end === "previous" ? day(3) : end === "same" ? day(4) : day(4) + " " + end
        const answer = post("createEvent", parameters)
        return { answer, row: one("mantle.work.effort.WorkEffort", { workEffortName: name }), refused, allDay }
    },
    then({ answer, row, refused, allDay }) {
        refused ? answer.errors.includes(allDay === "Y" ? "last day must be on or after" : "end must be after") : answer.errors == ""
        refused ? row == null : row != null
        refused ? !answer.json.workEffortId : !!answer.json.workEffortId
        refused || allDay === "Y" || userText(row.estimatedCompletionDate) == day(4) + " 11:00"
        refused || allDay !== "Y" || dateOf(row.allDayStart) == day(4)
        refused || allDay !== "Y" || dateOf(row.allDayEnd) == day(4)
    },
})

feature("a single event moves and resizes; with notify the attendee gets the update", {
    when() {
        const created = post("createEvent", { workEffortName: "BOSS_TEST one-off", start: day(5) + " 09:00", end: day(5) + " 10:00", attendeePartyIds: "ORG_ZIZI_JD" })
        made.single = created.json.workEffortId
        const before = notices("ORG_ZIZI_JD", "EventInvitation").length
        const moved = post("moveEvent", { workEffortId: made.single, start: day(6) + " 13:30", end: day(6) + " 14:30", allDay: "N", notify: "Y" })
        const afterMove = one("mantle.work.effort.WorkEffort", { workEffortId: made.single })
        const resized = post("moveEvent", { workEffortId: made.single, start: day(6) + " 13:30", end: day(6) + " 15:00", allDay: "N", notify: "N" })
        const afterResize = one("mantle.work.effort.WorkEffort", { workEffortId: made.single })
        const allDay = post("moveEvent", { workEffortId: made.single, start: day(7), end: day(8), allDay: "Y" })
        const afterAllDay = one("mantle.work.effort.WorkEffort", { workEffortId: made.single })
        const backTimed = post("moveEvent", { workEffortId: made.single, start: day(6) + " 13:30", end: day(6) + " 15:00", allDay: "N" })
        // dragged into the night that the clocks go back: the page's end is by the wall, and the event keeps its hour and a half
        const clocks = (() => {
            const own = ec.user.timeZone
            ec.user.setTimeZone("America/Chicago")
            try {
                const dragged = post("moveEvent", { workEffortId: made.single, start: "2027-11-07 01:00", end: "2027-11-07 02:30", allDay: "N", keepLength: "Y" })
                const row = one("mantle.work.effort.WorkEffort", { workEffortId: made.single })
                const [start, end] = [row.estimatedStartDate, row.estimatedCompletionDate].map(ec.resource.script("component://framework/service/org/moqui/ScriptLib.js").toMillis)
                return { errors: dragged.errors, length: (end - start) / 60000, start: new Date(start).toISOString() }
            } finally { ec.user.setTimeZone(own) }
        })()
        post("moveEvent", { workEffortId: made.single, start: day(6) + " 13:30", end: day(6) + " 15:00", allDay: "N" })
        return { moved, resized, allDay, backTimed, clocks, afterMove, afterResize, afterAllDay, updates: notices("ORG_ZIZI_JD", "EventInvitation").length - before,
            week: byId(events(day(5), day(9)), made.single) }
    },
    then({ moved, resized, allDay, backTimed, clocks, afterMove, afterResize, afterAllDay, updates, week }) {
        moved.errors == ""
        message(moved).includes("1 attendees told")
        userText(afterMove.estimatedStartDate) == day(6) + " 13:30"
        userText(afterMove.estimatedCompletionDate) == day(6) + " 14:30"
        updates == 1
        resized.errors == ""
        userText(afterResize.estimatedCompletionDate) == day(6) + " 15:00"
        allDay.errors == ""
        dateOf(afterAllDay.allDayStart) == day(7)
        dateOf(afterAllDay.allDayEnd) == day(8)
        afterAllDay.estimatedStartDate == null
        backTimed.errors == ""
        clocks == { errors: "", length: 90, start: "2027-11-07T06:00:00.000Z" }
        week.length == 1
        week[0].start == day(6) + " 13:30"
        week[0].end == day(6) + " 15:00"
        !week[0].allDay
    },
})

feature("a move onto another booking of its room is refused and offered to keep anyway; kept, the booking stays and the clash is named", {
    when() {
        // the Maple room is the planning's on D+2 from 13:00 to 14:00
        const created = post("createEvent", { workEffortName: "BOSS_TEST room clash", start: day(5) + " 13:00", end: day(5) + " 14:00",
            facilityId: "BOSS_DEMO_ROOM_MAPLE" })
        const id = created.json.workEffortId
        const refused = post("moveEvent", { workEffortId: id, start: day(2) + " 13:30", end: day(2) + " 14:30", allDay: "N" })
        const afterRefused = one("mantle.work.effort.WorkEffort", { workEffortId: id })
        // a room whose name begins as a refusal's code does is named whole
        const called = (facilityName) => sys(() => call("update#mantle.facility.Facility", { facilityId: "BOSS_DEMO_ROOM_MAPLE", facilityName }))
        called("CLOSED: Maple meeting room")
        const named = (() => {
            try {
                return post("moveEvent", { workEffortId: id, start: day(2) + " 13:30", end: day(2) + " 14:30", allDay: "N" }).json
            } finally { called("Maple meeting room") }
        })()
        const kept = post("moveEvent", { workEffortId: id, start: day(2) + " 13:30", end: day(2) + " 14:30", allDay: "N", allowConflicts: "Y" })
        const warnings = (kept.json.messageInfos || []).filter((info) => info.type === "warning").map((info) => info.message)
        return { created, refused, afterRefused, named, kept, warnings, after: one("mantle.work.effort.WorkEffort", { workEffortId: id }),
            room: one("mantle.work.effort.WorkEffortFacility", { workEffortId: id, facilityId: "BOSS_DEMO_ROOM_MAPLE" }) || {} }
    },
    then({ created, refused, afterRefused, named, kept, warnings, after, room }) {
        String(named.errors).startsWith("CLOSED: Maple meeting room is booked then: ") && named.reasonCodes == ["RESOURCE_BOOKED"]
        created.errors == ""
        refused.status == 400
        refused.json.bookingClash == true
        refused.errors.includes("Maple meeting room is booked then: Release planning")
        userText(afterRefused.estimatedStartDate) == day(5) + " 13:00"
        kept.errors == ""
        warnings.some((text) => text.includes("Maple meeting room (Release planning)"))
        userText(after.estimatedStartDate) == day(2) + " 13:30"
        room.statusId == "WefAssigned"
    },
})

feature("a weekly series changes as this event, this and following, and all events", {
    when() {
        const created = post("createEvent", { workEffortName: "BOSS_TEST weekly review", start: day(1) + " 09:00", end: day(1) + " 09:30", repeat: "weekly",
            attendeePartyIds: "ORG_ZIZI_JD", reminderMinutes: "" })
        const series = created.json.workEffortId
        made.series = series
        // this event: the second instance two hours later
        const thisOne = post("moveEvent", { workEffortId: series, instanceStart: day(8) + " 09:00", scope: "this", start: day(8) + " 11:00", end: day(8) + " 11:30" })
        const override = thisOne.json.targetWorkEffortId
        const assoc = all("mantle.work.effort.WorkEffortRecurrenceInstance", { seriesWorkEffortId: series, workEffortId: override })[0] || {}
        const afterThis = events(day(0), day(30)).json.eventList || []
        // this and following: from the fourth instance at 14:00
        const following = post("moveEvent", { workEffortId: series, instanceStart: day(22) + " 09:00", scope: "following", start: day(22) + " 14:00", end: day(22) + " 14:30" })
        const next = following.json.targetWorkEffortId
        const afterFollowing = events(day(0), day(36)).json.eventList || []
        // all events of the new series: a day later
        const allMove = post("moveEvent", { workEffortId: next, instanceStart: day(29) + " 14:00", scope: "all", start: day(30) + " 14:00", end: day(30) + " 14:30" })
        const afterAll = events(day(0), day(40)).json.eventList || []
        const startsOf = (list, id) => list.filter((event) => event.workEffortId === id || event.recurringEventId === id).map((event) => event.start)
        return { thisOne, override, assoc, afterThis: startsOf(afterThis, series), following, next, afterFollowing: startsOf(afterFollowing, series),
            nextStarts: startsOf(afterFollowing, next), allMove, afterAllNext: startsOf(afterAll, next),
            seriesRule: (one("mantle.work.effort.WorkEffortRecurrence", { workEffortId: series }) || {}).rrule,
            nextRule: (one("mantle.work.effort.WorkEffortRecurrence", { workEffortId: next }) || {}).rrule,
            nextJoe: all("mantle.work.effort.WorkEffortParty", { workEffortId: next, partyId: "ORG_ZIZI_JD" }).length,
            overrideJoe: all("mantle.work.effort.WorkEffortParty", { workEffortId: override, partyId: "ORG_ZIZI_JD" }).length }
    },
    then({ thisOne, override, assoc, afterThis, following, next, afterFollowing, nextStarts, allMove, afterAllNext, seriesRule, nextRule, nextJoe, overrideJoe }) {
        thisOne.errors == ""
        override != made.series
        userText(assoc.recurrenceDate) == day(8) + " 09:00"
        overrideJoe == 1
        afterThis.includes(day(1) + " 09:00")
        afterThis.includes(day(8) + " 11:00")
        !afterThis.includes(day(8) + " 09:00")
        afterThis.includes(day(15) + " 09:00")
        following.errors == ""
        next != made.series
        seriesRule.includes("UNTIL=")
        // the old series ends before the fourth instance; its changed one stays
        afterFollowing.includes(day(15) + " 09:00")
        afterFollowing.includes(day(8) + " 11:00")
        !afterFollowing.includes(day(22) + " 09:00")
        nextStarts.includes(day(22) + " 14:00")
        nextStarts.includes(day(29) + " 14:00")
        nextJoe == 1
        allMove.errors == ""
        // the whole new series a day later, its weekday with it
        afterAllNext.includes(day(23) + " 14:00")
        afterAllNext.includes(day(30) + " 14:00")
        !afterAllNext.includes(day(22) + " 14:00")
        nextRule != null
    },
})

feature("an instance, the following ones and a whole series cancel; the attendees are told", {
    when() {
        const series = made.series
        const before = notices("ORG_ZIZI_JD", "EventInvitation").length
        const one_ = post("cancelEvent", { workEffortId: series, instanceStart: day(15) + " 09:00", scope: "this", notify: "Y" })
        const afterOne = events(day(0), day(20)).json.eventList || []
        // one instance is left out of the series (an EXDATE, UTC), not made an event of its own
        const exdate = new Date(millisOf(day(15) + " 09:00")).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "")
        const exdates = String((one("mantle.work.effort.WorkEffortRecurrence", { workEffortId: series }) || {}).exdates || "")
        const instanceRows = all("mantle.work.effort.WorkEffortRecurrenceInstance", { seriesWorkEffortId: series })
                .filter((assoc) => userText(assoc.recurrenceDate) === day(15) + " 09:00").length
        const quick = made.quick
        const whole = post("cancelEvent", { workEffortId: quick, instanceStart: day(4) + " 15:00", scope: "all", notify: "Y" })
        const quickRow = one("mantle.work.effort.WorkEffort", { workEffortId: quick })
        return { one_, whole, starts: afterOne.filter((event) => event.recurringEventId === series || event.workEffortId === series).map((event) => event.start),
            quickRow, told: notices("ORG_ZIZI_JD", "EventInvitation").length - before,
            quickShown: byId(events(day(0), day(20)), quick).length, exdate, exdates, instanceRows }
    },
    then({ one_, whole, starts, quickRow, told, quickShown, exdate, exdates, instanceRows }) {
        one_.errors == ""
        message(one_).startsWith("Event cancelled")
        !starts.includes(day(15) + " 09:00")
        exdates.split(",").includes(exdate)
        instanceRows == 0
        starts.includes(day(1) + " 09:00")
        whole.errors == ""
        quickRow.statusId == "WeCancelled"
        quickShown == 0
        told >= 2
    },
})

feature("the answer to an invitation: accepted, then declined and off the grid; the organizer hears of it", {
    when() {
        const before = notices("ORG_ZIZI_JD", "EventInvitationResponse").length
        const accept = post("respond", { workEffortId: "BOSS_DEMO_EV_PLANNING", response: "accept" })
        const accepted = all("mantle.work.effort.WorkEffortParty", { workEffortId: "BOSS_DEMO_EV_PLANNING", partyId: "EX_JOHN_DOE" })[0]
        const decline = post("respond", { workEffortId: "BOSS_DEMO_EV_PLANNING", response: "decline", message: "On leave that day" })
        const declined = all("mantle.work.effort.WorkEffortParty", { workEffortId: "BOSS_DEMO_EV_PLANNING", partyId: "EX_JOHN_DOE" })[0]
        const week = events(weekStart, weekEnd)
        post("respond", { workEffortId: "BOSS_DEMO_EV_PLANNING", response: "tentative" })
        const notOn = post("respond", { workEffortId: "BOSS_DEMO_EV_DENTIST", response: "accept" })
        return { accept, accepted, decline, declined, week, told: notices("ORG_ZIZI_JD", "EventInvitationResponse").length - before, notOn }
    },
    then({ accept, accepted, decline, declined, week, told, notOn }) {
        accept.errors == ""
        message(accept) == "You accepted"
        accepted.statusId == "WeptAssigned"
        decline.errors == ""
        declined.statusId == "WeptDeclined"
        declined.comments == "On leave that day"
        !titles(week).includes("Release planning")
        told >= 2
        notOn.errors.includes("not invited")
    },
})

feature("the popover: the sync's time, repeat, room, join link and the answers; a moved instance; a free/busy event seen by ADMIN through the record rule", {
    when() {
        return { sync: get("eventSummary", { workEffortId: "BOSS_DEMO_EV_SYNC", instanceStart: D + " 10:00" }),
            moved: get("eventSummary", { workEffortId: "BOSS_DEMO_EV_SYNC_MOVED" }),
            interview: get("eventSummary", { workEffortId: "BOSS_DEMO_EV_INTERVIEW" }) }
    },
    then({ sync, moved, interview }) {
        sync.json.visible
        sync.json.event.name == "Team sync"
        sync.json.event.startText == D + " 10:00"
        sync.json.event.endText == D + " 10:30"
        sync.json.event.recurrenceText.startsWith("Weekly on")
        sync.json.event.joinUrl == "https://meet.example.com/team-sync"
        sync.json.event.canEdit
        !sync.json.event.canRsvp
        sync.json.event.rooms[0].statusLabel == "Booked"
        sync.json.event.attendees.find((party) => party.partyId === "ORG_ZIZI_BD").statusLabel == "Maybe"
        sync.json.event.attendees.find((party) => party.partyId === "ORG_ZIZI_BD").optional
        sync.json.event.attendees.find((party) => party.partyId === "ORG_ZIZI_JD").statusLabel == "Accepted"
        sync.json.event.url.includes("instanceStart=")
        moved.json.event.isInstance
        moved.json.event.recurrenceText.startsWith("Weekly on")
        moved.json.event.startText == day(8) + " 15:00"
        // Bob's interview is in a calendar john.doe sees as free/busy only, and he is not on it; ADMIN sees it by the record rule
        interview.json.visible
    },
})

feature("the search finds john.doe's events by name and place, an all day one with its day", {
    when() {
        return { sync: get("searchEvents", { text: "sync" }).json.resultList || [], acme: get("searchEvents", { text: "Acme", calendarIds: "BOSS_DEMO_CAL_JD" }).json.resultList || [],
            short: get("searchEvents", { text: "s" }).json.resultList || [], wholeDay: get("searchEvents", { text: "quick range same-day" }).json.resultList || [] }
    },
    then({ sync, acme, short, wholeDay }) {
        sync.some((result) => result.workEffortId === "BOSS_DEMO_EV_SYNC" && result.recurring)
        acme.some((result) => result.workEffortId === "BOSS_DEMO_EV_WORKSHOP")
        short.length == 0
        wholeDay.length == 1 && wholeDay[0].dayText == day(4) && wholeDay[0].whenText == ec.l10n.format(day(4), "EEE, MMM d, yyyy")
    },
})

feature("Find a time suggests slots when john.doe and Joe are both free, in working hours", {
    when() {
        const answer = get("findTime", { partyIds: "ORG_ZIZI_JD", durationMinutes: "60", fromDay: day(1), dayCount: "3", workingHoursOnly: "Y" })
        return { answer, slots: answer.json.slotList || [] }
    },
    then({ answer, slots }) {
        answer.status == 200
        slots.length > 0
        answer.json.partyIds.includes("EX_JOHN_DOE")
        // Joe's dentist is at 08:00 on D+1, before working hours anyway; no slot is at the time of the closure-free planning hour
        slots.every((slot) => slot.start.substring(11) >= "09:00" && slot.end.substring(11) <= "17:00")
        !slots.some((slot) => slot.start === day(2) + " 13:00")
    },
})

feature("Joe Developer may not see john.doe's family birthday, nor change his events", {
    when() {
        return as("joe.developer", () => ({
            summary: get("eventSummary", { workEffortId: "BOSS_DEMO_EV_BIRTHDAY" }),
            move: post("moveEvent", { workEffortId: "BOSS_DEMO_EV_WORKSHOP", start: day(2) + " 10:00", end: day(2) + " 12:00" }),
            week: get("calendarEvents", { start: day(-1), end: day(8), calendarIds: "BOSS_DEMO_CAL_FAMILY,BOSS_DEMO_CAL_JD" }),
            respond: post("respond", { workEffortId: "BOSS_DEMO_EV_BIRTHDAY", response: "accept" })
        }))
    },
    then({ summary, move, week, respond }) {
        !summary.json.visible
        move.errors.includes("not available") || move.errors.includes("Only the organizer")
        !titles(week).includes("Mary's birthday")
        week.json.skippedCalendarIdList.includes("BOSS_DEMO_CAL_FAMILY")
        respond.errors.includes("not available")
    },
})

// Big-Reviews1 6.7 (Joins C2-2): the projected calendars in the rail are those whose owner admits the user, each its own
// app's check (People's shifts and absence, Maintenance's work, Marketing's campaigns), on by default for My shifts, My
// interviews and My work orders; their events come read only, with the link of the owner's record where it names one, and a
// user the owner does not admit asks for them in vain
feature("the rail lists the projected calendars the user's apps admit them to; their events come read only, and none to a user not admitted", {
    when() {
        const projected = (username) => as(username, () => {
            const setup = get("calendarSetup")
            const events = get("calendarEvents", { start: addDays(D, -30), end: addDays(D, 60), calendarIds: "", projectionIds: "MarketingCampaigns" })
            return { list: setup.json.projectionList || [], events: (events.json.eventList || []).filter((row) => row.kind === "projection") }
        })
        return { john: projected("john.doe"), employee: projected("people.employee"), tech: projected("maint.tech"), joe: projected("joe.developer") }
    },
    then({ john, employee, tech, joe }) {
        john.list.map((row) => row.projectionId).includes("MarketingCampaigns")
        john.list.find((row) => row.projectionId === "PeopleMyShifts").shown
        !john.list.find((row) => row.projectionId === "MarketingCampaigns").shown
        john.events.length > 0
        john.events.every((row) => row.projectionId === "MarketingCampaigns" && row.canEdit === false && row.start && row.end)
        // a campaign opens its page in Marketing, the owner's record for a user who may open it (small faults 7); the rest has no link
        john.events.some((row) => /\/Marketing\/.*marketingCampaignId=/.test(row.url || ""))
        john.events.every((row) => !row.url || row.url.includes("marketingCampaignId="))
        employee.list.map((row) => row.projectionId).sort().join(",") == "PeopleMyShifts,PeopleTeamAbsence"
        employee.events.length == 0
        tech.list.map((row) => row.projectionId).join(",") == "MaintenanceMyWork"
        joe.list.length == 0
        joe.events.length == 0
    },
})

// small faults 6: the terminal's agenda (CalendarTui) has the projected calendars the user has on as read-only rows, named by
// their calendar, a campaign opening its page; one tui render, with Marketing's campaigns on
feature("the terminal's agenda has the projected calendars' events, read only, with the owner's link", {
    when() {
        const before = ec.user.getPreference("CALENDAR_PROJECTIONS")
        ec.user.setPreference("CALENDAR_PROJECTIONS", "MarketingCampaigns")
        try {
            const events = get("calendarEvents", { start: addDays(D, -30), end: addDays(D, 60), calendarIds: "", projectionIds: "MarketingCampaigns" })
            const campaign = (events.json.eventList || []).find((row) => row.kind === "projection" && row.url)
            const out = ec.screen.makeTest().rootScreen(commons).renderMode("tui").render("CalendarTui", { date: String(campaign.start).substring(0, 10) }, null)
            ec.message.clearErrors()
            return { campaign, status: out.status, output: String(out.output || "") }
        } finally { ec.user.setPreference("CALENDAR_PROJECTIONS", before == null ? null : before) }
    },
    then({ campaign, status, output }) {
        status == 200
        !output.includes("Error rendering") && !output.includes("Exception in render")
        output.includes(JSON.stringify(campaign.title).slice(1, -1))
        output.includes("Campaign calendar · read only")
        output.includes(JSON.stringify(campaign.url).slice(1, -1))
    },
})
