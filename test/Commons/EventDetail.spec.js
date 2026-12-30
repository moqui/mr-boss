// Commons Calendar/EventDetail (screen/Commons/Calendar/EventDetail.xml, service/ironstone/commons/EventServices.xml; impl-drawers-commons.md
// M7, design-drawers-commons.md §7 EventDetail): one event as john.doe sees and changes it, on the calendar demo
// (data/demo/12CalendarChatAndConsent.xml, loaded again here). The screen renders the weekly sync's instance with its header, repeat and
// tabs, and Joe Developer's planning with john.doe's RSVP; When and Overview save by scope, a changed instance shows itself; the
// repeat editor writes the RRULE; attendees are invited (a user by notification, an outside address as a new personal contact by
// email), made optional and removed (the removed outside address told by email); the user's reminders; meeting rooms and
// equipment booked at once or requested by the policy, a booking cancelled; a new time that clashes with a
// booking of its room refused, then kept anyway; Duplicate and Export .ics; Cancel event telling the attendees, one instance
// cancelled and restored; an answer with
// a note; a link to a changed instance by its series and start opens the instance; the linked records as record cards, linked by
// an id (lookup#ById) and taken off, a record the user may not see left out, and Joe Developer may not change them.
// Joe Developer gets "not available" for john.doe's family birthday and may not change john.doe's events (IronStone R5, R28).
// A People training session john.doe organizes is read-only but he books and cancels its room there; Joe, on it, may not (F356 R1).
// Run: ./moq test mr-boss --spec EventDetail
const webroot = "component://webroot/screen/webroot.xml"
const {linkTo} = ec.resource.script("component://mr-boss/test/LinksLib.js")
const commons = "component://mr-boss/screen/Commons.xml"
let D
const made = {}

function render(path, parameters) {
    const str = ec.screen.makeTest().rootScreen(webroot).renderMode("qvt").withStaticData().render(path, Object.assign({ lastStandalone: "true" }, parameters || {}), null)
    const output = String(str.output || "")
    ec.message.clearErrors()
    return { status: str.status, errors: str.errorMessages.join(" | "), output, broken: /Error rendering|Exception in render/.test(output) }
}
function post(path, parameters, jsonRedirect) {
    const test = ec.screen.makeTest().rootScreen(commons)
    if (jsonRedirect) test.header("Accept", "application/json")
    const str = test.render(path, parameters || {}, "post")
    const output = String(str.output || "")
    let json = null
    try { json = JSON.parse(output) } catch (err) { json = null }
    ec.message.clearErrors()
    return { status: str.status, errors: str.errorMessages.join(" | "), json: json || {}, output, messages: (json && json.messageInfos ? json.messageInfos.map((info) => info.message || info).join(" | ") : "") }
}
const detailPost = (name, parameters) => post(`Calendar/EventDetail/${name}`, parameters)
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
const current = (entityName, fields) => sys(() => Array.from(ec.entity.find(entityName).condition(fields)
        .condition(ec.entity.conditionFactory.makeConditionDate("fromDate", "thruDate", null)).list()))
const addDays = (text, days) => { const [y, m, d] = text.split("-").map(Number); return new Date(Date.UTC(y, m - 1, d + days)).toISOString().substring(0, 10) }
const day = (offset) => addDays(D, offset)
const userText = (value) => ec.l10n.format(value, "yyyy-MM-dd HH:mm")
const notices = (userId, topic) => sys(() => Array.from(ec.entity.find("moqui.security.user.NotificationMessageUser").condition("userId", userId).list())
        .map((row) => ec.entity.find("moqui.security.user.NotificationMessage").condition("notificationMessageId", row.notificationMessageId).one())
        .filter((notice) => notice && notice.topic === topic))
const detail = (id, extra) => sys(() => call("ironstone.commons.EventServices.get#EventDetail", Object.assign({ workEffortId: id }, extra || {})))
function quickEvent(name, start, end, extra) {
    const answer = post("Calendar/createEvent", Object.assign({ workEffortName: name, start, end, calendarId: "BOSS_DEMO_CAL_JD" }, extra || {}))
    return answer.json.workEffortId
}

spec({
    setupSpec() {
        login("john.doe")
        sys(() => call("ironstone.commons.CalendarDemoServices.load#CalendarDemo", {}))
        login("john.doe")
        D = ec.l10n.format(ec.user.nowTimestamp, "yyyy-MM-dd")
    },
    cleanup() { login("john.doe") },
})

feature("EventDetail shows the sync's instance with its calendar, repeat, room and tabs, and the planning with john.doe's RSVP", {
    when() {
        return { sync: render("apps/Commons/Calendar/EventDetail", { workEffortId: "BOSS_DEMO_EV_SYNC", instanceStart: day(7) + " 10:00" }),
            attendees: render("apps/Commons/Calendar/EventDetail", { workEffortId: "BOSS_DEMO_EV_SYNC", tab: "attendees" }),
            planning: render("apps/Commons/Calendar/EventDetail", { workEffortId: "BOSS_DEMO_EV_PLANNING" }),
            facts: detail("BOSS_DEMO_EV_SYNC", { instanceStart: D + " 10:00" }) }
    },
    then({ sync, attendees, planning, facts }) {
        sync.status == 200
        !sync.broken
        sync.output.includes("Team sync")
        sync.output.includes("Weekly on")
        sync.output.includes("Maple meeting room")
        sync.output.includes("Send again")
        sync.output.includes("Cancel event")
        sync.output.includes("data-tab=\"attendees\"")
        // a tab opens the same instance, here the one that was moved
        sync.output.includes("?workEffortId=BOSS_DEMO_EV_SYNC_MOVED&amp;tab=attendees')")
        attendees.output.includes("Bob Developer")
        attendees.output.includes("Optional")
        planning.output.includes("Going?")
        planning.output.includes("Not answered yet")
        !planning.output.includes("Save repeat")
        facts.visible
        facts.canEdit
        facts.pendingInvites == 0
        facts.edit.startDate == D
        facts.edit.startTime == "10:00"
        facts.edit.endTime == "10:30"
        facts.recurrence.freq == "WEEKLY"
        facts.event.attendees.find((party) => party.partyId === "ORG_ZIZI_JD").freeBusyText != null
        // a user among the attendees carries the user id, so the avatar shows the user's photo
        facts.event.attendees.find((party) => party.partyId === "EX_JOHN_DOE").userId == "EX_JOHN_DOE"
        facts.roomOptions.some((room) => room.value === "BOSS_DEMO_ROOM_BOARD")
    },
})

feature("When and Overview save: the series renamed for all, one instance moved for itself, a new place and link", {
    when() {
        made.series = quickEvent("BOSS_TEST detail series", day(2) + " 08:00", day(2) + " 08:30", { repeat: "daily", attendeePartyIds: "ORG_ZIZI_JD" })
        const renamed = detailPost("saveOverview", { workEffortId: made.series, scope: "all", workEffortName: "BOSS_TEST detail standup" })
        const before = notices("ORG_ZIZI_JD", "EventInvitation").length
        const moved = detailPost("saveOverview", { workEffortId: made.series, instanceStart: day(3) + " 08:00", scope: "this", workEffortName: "BOSS_TEST detail standup",
            allDay: "N", startDate: day(3), startTime: "09:15", endDate: day(3), endTime: "09:45", notify: "Y" })
        const override = all("mantle.work.effort.WorkEffortRecurrenceInstance", { seriesWorkEffortId: made.series })[0] || {}
        const place = detailPost("saveOverview", { workEffortId: made.series, scope: "all", location: "Room 2", infoUrl: "https://meet.example.com/standup",
            description: "Fifteen minutes", visibilityEnumId: "WevAllUsers", calendarId: "BOSS_DEMO_CAL_FAMILY" })
        const badLink = detailPost("saveOverview", { workEffortId: made.series, scope: "all", infoUrl: "meet.example.com" })
        return { renamed, moved, override, place, badLink, series: one("mantle.work.effort.WorkEffort", { workEffortId: made.series }),
            overrideRow: one("mantle.work.effort.WorkEffort", { workEffortId: override.workEffortId }) || {}, told: notices("ORG_ZIZI_JD", "EventInvitation").length - before,
            calendars: all("mantle.work.calendar.CalendarWorkEffort", { workEffortId: made.series }).map((row) => row.calendarId) }
    },
    then({ renamed, moved, override, place, badLink, series, overrideRow, told, calendars }) {
        renamed.errors == ""
        moved.errors == ""
        userText(override.recurrenceDate) == day(3) + " 08:00"
        overrideRow.workEffortName == "BOSS_TEST detail standup"
        userText(overrideRow.estimatedStartDate) == day(3) + " 09:15"
        told == 1
        place.errors == ""
        series.workEffortName == "BOSS_TEST detail standup"
        series.location == "Room 2"
        series.infoUrl == "https://meet.example.com/standup"
        series.visibilityEnumId == "WevAllUsers"
        calendars == ["BOSS_DEMO_CAL_FAMILY"]
        userText(series.estimatedStartDate) == day(2) + " 08:00"
        badLink.errors.includes("web address")
    },
})

feature("recurrence save redirects follow the changed occurrence and consecutive saves keep the requested time", {
    when() {
        const save = (parameters) => post("Calendar/EventDetail/saveOverview", parameters, true)
        const series = quickEvent("BOSS_TEST redirect series", day(10) + " 14:00", day(10) + " 15:00", { repeat: "daily" })
        const first = save({ workEffortId: series, instanceStart: day(10) + " 14:00", scope: "this",
            allDay: "N", startDate: day(10), startTime: "15:00", endDate: day(10), endTime: "16:00" })
        const following = save({ workEffortId: series, instanceStart: day(11) + " 14:00", scope: "following",
            allDay: "N", startDate: day(11), startTime: "16:00", endDate: day(11), endTime: "17:00" })
        const route = following.json.screenParameters || {}
        const target = route.workEffortId
        const afterSplit = detail(target, { instanceStart: route.instanceStart || null })
        const allMoved = save({ workEffortId: target, instanceStart: route.instanceStart || null, scope: "all",
            allDay: "N", startDate: day(11), startTime: "17:00", endDate: day(11), endTime: "18:00" })
        const later = save({ workEffortId: target, instanceStart: day(12) + " 17:00", scope: "all",
            allDay: "N", startDate: day(12), startTime: "18:00", endDate: day(12), endTime: "19:00" })
        const laterRoute = later.json.screenParameters || {}
        const afterLater = detail(target, { instanceStart: laterRoute.instanceStart })
        const again = save({ workEffortId: target, instanceStart: laterRoute.instanceStart, scope: "all",
            allDay: "N", startDate: day(12), startTime: "19:00", endDate: day(12), endTime: "20:00" })
        const failed = save({ workEffortId: target, instanceStart: day(12) + " 19:00", scope: "all",
            allDay: "N", startDate: day(12), startTime: "20:00", endDate: day(12), endTime: "19:00" })
        return { series, target, first, following, route, afterSplit, allMoved, later, laterRoute, afterLater, again, failed,
            original: one("mantle.work.effort.WorkEffort", { workEffortId: series }),
            saved: one("mantle.work.effort.WorkEffort", { workEffortId: target }) }
    },
    then({ series, target, first, following, route, afterSplit, allMoved, later, laterRoute, afterLater, again, failed, original, saved }) {
        first.errors == ""
        !first.json.screenUrl.includes("instanceStart=")
        following.errors == ""
        target != series
        !route.instanceStart
        !following.json.screenUrl.includes("instanceStart=")
        afterSplit.edit.startTime == "16:00"
        allMoved.errors == ""
        later.errors == ""
        laterRoute.instanceStart == day(12) + " 18:00"
        afterLater.edit.startDate == day(12)
        afterLater.edit.startTime == "18:00"
        again.errors == ""
        userText(saved.estimatedStartDate) == day(11) + " 19:00"
        userText(original.estimatedStartDate) == day(10) + " 14:00"
        failed.errors.includes("An event ends after it starts")
        failed.json.screenParameters.instanceStart == day(12) + " 19:00"
    },
})

feature("the repeat editor: weekly on Monday and Wednesday until a day, then five times monthly on the same weekday, then none; an all day event on its own day", {
    when() {
        const id = quickEvent("BOSS_TEST repeat", day(1) + " 07:00", day(1) + " 07:30")
        const weekly = detailPost("saveRecurrence", { workEffortId: id, freq: "WEEKLY", interval: "2", byDay: ["MO", "WE"], ends: "until", untilDate: day(60) })
        const weeklyRule = (one("mantle.work.effort.WorkEffortRecurrence", { workEffortId: id }) || {}).rrule
        const parsed = sys(() => call("ironstone.commons.CalendarServices.parse#RRule", { rrule: weeklyRule })).fields
        const weeklyText = sys(() => call("ironstone.commons.CalendarServices.describe#RRule", { rrule: weeklyRule, startText: day(1) })).text
        const monthly = detailPost("saveRecurrence", { workEffortId: id, freq: "MONTHLY", monthlyBy: "weekday", ends: "count", count: "5" })
        const monthlyRule = (one("mantle.work.effort.WorkEffortRecurrence", { workEffortId: id }) || {}).rrule
        const none = detailPost("saveRecurrence", { workEffortId: id, freq: "NONE" })
        const bad = detailPost("saveRecurrence", { workEffortId: id, freq: "WEEKLY", ends: "count", count: "0" })
        const wholeDay = quickEvent("BOSS_TEST repeat all day", day(1), day(1), { allDay: "Y" })
        const ofDay = [{ freq: "WEEKLY" }, { freq: "MONTHLY", monthlyBy: "day" }].map((repeat) => {
            const saved = detailPost("saveRecurrence", { workEffortId: wholeDay, ...repeat })
            return saved.errors || one("mantle.work.effort.WorkEffortRecurrence", { workEffortId: wholeDay }).rrule
        })
        return { ofDay, weekly, weeklyRule, weeklyText, parsed, monthly, monthlyRule, none, bad, after: one("mantle.work.effort.WorkEffortRecurrence", { workEffortId: id }),
            nth: Math.ceil(Number(day(1).substring(8, 10)) / 7) }
    },
    then({ ofDay, weekly, weeklyRule, weeklyText, parsed, monthly, monthlyRule, none, bad, after, nth }) {
        weekly.errors == ""
        weeklyText.startsWith("Every 2 weeks on Monday and Wednesday until")
        weeklyRule.startsWith("FREQ=WEEKLY;INTERVAL=2;BYDAY=MO,WE;UNTIL=")
        parsed.freq == "WEEKLY"
        parsed.byDay == ["MO", "WE"]
        parsed.ends == "until"
        parsed.untilDate == day(60)
        monthly.errors == ""
        monthlyRule.startsWith("FREQ=MONTHLY;BYDAY=" + nth)
        monthlyRule.endsWith(";COUNT=5")
        none.errors == ""
        after == null
        bad.errors.includes("1 to 999")
        const [year, month, date] = day(1).split("-").map(Number)
        ofDay[0] == "FREQ=WEEKLY;BYDAY=" + ["SU", "MO", "TU", "WE", "TH", "FR", "SA"][new Date(Date.UTC(year, month - 1, date)).getUTCDay()]
        ofDay[1] == "FREQ=MONTHLY;BYMONTHDAY=" + date
    },
})

feature("a series that repeats until a day, moved to a later hour, another zone and all day and back, still ends on that day when its repeat is saved as shown", {
    when() {
        const id = quickEvent("BOSS_TEST until", day(1) + " 10:00", day(1) + " 10:30"), own = ec.user.timeZone
        detailPost("saveRecurrence", { workEffortId: id, freq: "DAILY", ends: "until", untilDate: day(5) })
        const ruleOf = () => one("mantle.work.effort.WorkEffortRecurrence", { workEffortId: id }).rrule
        const first = ruleOf()
        // the repeat form as the event's page shows it, saved with nothing changed
        const saveAsShown = () => {
            const { freq, interval, byDay, monthlyBy, ends, untilDate, count } = detail(id).recurrence
            const saved = detailPost("saveRecurrence", { workEffortId: id, freq, interval, byDay: Array.from(byDay || []), monthlyBy, ends, untilDate, count })
            const starts = sys(() => call("mantle.work.EventServices.get#EventInstances", { workEffortList: [one("mantle.work.effort.WorkEffort", { workEffortId: id }).getMap()],
                rangeStart: new Date(Number(ec.user.nowTimestamp) - 86400000), rangeEnd: new Date(Number(ec.user.nowTimestamp) + 12 * 86400000) })).instanceList
            return [saved.errors, untilDate, starts.length, /until (.*)$/.exec(detail(id).event.recurrenceText)[1]]
        }
        const move = (instanceStart, startDate, startTime, endTime) => detailPost("saveOverview", { workEffortId: id, instanceStart, scope: "all", allDay: startTime ? "N" : "Y",
            startDate, startTime, endDate: startDate, endTime }).errors
        const steps = [move(day(1) + " 10:00", day(1), "11:00", "11:30"), saveAsShown(), ruleOf() === first,
            move(day(1) + " 11:00", day(1)), saveAsShown().concat(detail(id).event.whenText.includes(ec.l10n.format(day(1), "EEE, MMM d, yyyy"))), move(day(1), day(1), "10:00", "10:30"), saveAsShown(), ruleOf() === first]
        // seen from Berlin the last day ends on the next morning, and 10:00 there is another hour here
        let away
        try {
            ec.user.setTimeZone("Europe/Berlin")
            const seen = userText(one("mantle.work.effort.WorkEffort", { workEffortId: id }).estimatedStartDate)
            away = [saveAsShown(), move(seen, seen.substring(0, 10), "10:00", "10:30"), saveAsShown()]
        } finally { ec.user.setTimeZone(own) }
        return { steps, away, last: ec.l10n.format(day(5), "MMM d, yyyy"),
            yearly: sys(() => call("ironstone.commons.CalendarServices.describe#RRule", { rrule: "FREQ=YEARLY", startText: "2027-03-04 10:00" })).text }
    },
    then({ steps, away, last, yearly }) {
        steps[0] == ""
        steps[1] == ["", day(5), 5, last]
        steps[2]
        steps[3] == ""
        steps[4] == ["", day(5), 5, last, true]
        steps[5] == ""
        steps[6] == ["", day(5), 5, last]
        steps[7]
        away[0] == ["", day(5), 5, last]
        away[1] == ""
        away[2] == ["", day(5), 5, last]
        yearly == "Yearly on Mar 4"
    },
})

feature("a title and a description with a less-than sign are saved from the event's page and shown as text", {
    when() {
        const id = quickEvent("BOSS_TEST fridays", day(4) + " 15:00", day(4) + " 15:30", { description: "Under < 5 minutes" })
        const made = one("mantle.work.effort.WorkEffort", { workEffortId: id }) || {}
        const saved = detailPost("saveOverview", { workEffortId: id, scope: "all", workEffortName: "BOSS_TEST We <3 <b>Fridays</b>", description: "Over > 1 and < 5 <img src=x>" })
        detailPost("addAttendees", { workEffortId: id, partyIds: "ORG_ZIZI_JD", optional: "N", sendNow: "Y" })
        // the places that show it: the event's page, and the notice of the invited on their Notifications page and panel
        const pages = [render("apps/Commons/Calendar/EventDetail", { workEffortId: id })].concat(as("joe.developer", () => ["Notifications", "Panel/Notifications"]
            .map((name) => render("apps/Commons/" + name, {}))))
        return { made, saved, row: one("mantle.work.effort.WorkEffort", { workEffortId: id }), shown: pages.map(({ output, broken }) => [broken, output.includes("Fridays"), /<b>Fridays|<img src=x/.test(output)]) }
    },
    then({ made, saved, row, shown }) {
        made.description == "Under < 5 minutes"
        saved.errors == ""
        row.workEffortName == "BOSS_TEST We <3 <b>Fridays</b>"
        row.description == "Over > 1 and < 5 <img src=x>"
        shown == [[false, true, false], [false, true, false], [false, true, false]]
    },
})

feature("attendees: Joe invited at once by notification, an outside address made a personal contact and emailed, optional, removed", {
    when() {
        made.meeting = quickEvent("BOSS_TEST detail meeting", day(3) + " 15:00", day(3) + " 16:00")
        const before = notices("ORG_ZIZI_JD", "EventInvitation").length
        const added = detailPost("addAttendees", { workEffortId: made.meeting, partyIds: "ORG_ZIZI_JD", emails: "pat.outside@example.org", optional: "N", sendNow: "Y" })
        const outside = sys(() => {
            const mech = ec.entity.find("mantle.party.contact.ContactMech").condition("infoString", "pat.outside@example.org").one()
            const pcm = mech ? ec.entity.find("mantle.party.contact.PartyContactMech").condition("contactMechId", mech.contactMechId).one() : null
            return pcm ? ec.entity.find("mantle.party.Party").condition("partyId", pcm.partyId).one() : null
        })
        // the address alone, or with the contact's name ("pat.outside" <pat.outside@example.org>)
        const email = sys(() => Array.from(ec.entity.find("moqui.basic.email.EmailMessage").condition("toAddresses", "like", "%pat.outside@example.org%").list())[0] || null)
        const optional = detailPost("setOptional", { workEffortId: made.meeting, partyId: outside.partyId, optional: "Y" })
        const optionalRow = current("mantle.work.effort.WorkEffortParty", { workEffortId: made.meeting, partyId: outside.partyId })[0] || {}
        const again = detailPost("sendInvitations", { workEffortId: made.meeting })
        const emailsBefore = sys(() => ec.entity.find("moqui.basic.email.EmailMessage").condition("toAddresses", "like", "%pat.outside@example.org%").count())
        const removed = detailPost("removeAttendee", { workEffortId: made.meeting, partyId: outside.partyId })
        const cancelEmails = sys(() => ec.entity.find("moqui.basic.email.EmailMessage").condition("toAddresses", "like", "%pat.outside@example.org%").count()) - emailsBefore
        const bad = detailPost("addAttendees", { workEffortId: made.meeting, emails: "not-an-address" })
        return { added, outside, email, optional, optionalRow, again, removed, cancelEmails, bad, told: notices("ORG_ZIZI_JD", "EventInvitation").length - before,
            joe: current("mantle.work.effort.WorkEffortParty", { workEffortId: made.meeting, partyId: "ORG_ZIZI_JD" })[0] || {},
            outsideRows: current("mantle.work.effort.WorkEffortParty", { workEffortId: made.meeting, partyId: outside.partyId }).length }
    },
    then({ added, outside, email, optional, optionalRow, again, removed, cancelEmails, bad, told, joe, outsideRows }) {
        added.errors == ""
        told == 1
        joe.statusId == "WeptOffered"
        joe.expectationEnumId == "WepeInvRequired"
        joe.invitationSentDate != null
        outside.privateOwnerUserId == "EX_JOHN_DOE"
        email != null
        email.subject.startsWith("Invitation: BOSS_TEST detail meeting")
        optional.errors == ""
        optionalRow.expectationEnumId == "WepeInvRequested"
        again.errors == ""
        removed.errors == ""
        cancelEmails == 1
        outsideRows == 0
        bad.errors.includes("not an email address")
    },
})

feature("reminders: john.doe's own, added by email and by notification and removed", {
    when() {
        const id = made.meeting
        detailPost("addReminder", { workEffortId: id, offsetMinutes: "30", methodEnumId: "WermEmail" })
        detailPost("addReminder", { workEffortId: id, offsetMinutes: "1440", methodEnumId: "WermNotification" })
        const two = all("mantle.work.effort.WorkEffortReminder", { workEffortId: id, partyId: "EX_JOHN_DOE" })
        const shown = detail(id).reminderList
        const removed = detailPost("removeReminder", { workEffortId: id, reminderSeqId: two.find((row) => Number(String(row.offsetMinutes)) === 30).reminderSeqId })
        const notOn = as("joe.developer", () => detailPost("addReminder", { workEffortId: "BOSS_DEMO_EV_WORKSHOP", offsetMinutes: "10" }))
        return { two, shown, removed, left: all("mantle.work.effort.WorkEffortReminder", { workEffortId: id, partyId: "EX_JOHN_DOE" }), notOn }
    },
    then({ two, shown, removed, left, notOn }) {
        two.length == 2
        shown.map((row) => row.offsetText) == ["30 minutes before", "1 day(s) before"]
        shown[0].methodText == "Email"
        removed.errors == ""
        left.length == 1
        left[0].offsetMinutes == 1440
        notOn.errors != ""
    },
})

feature("rooms and equipment: Maple booked at once, the Board room requested (Bob approves it), a booking cancelled", {
    when() {
        const id = made.meeting
        const maple = detailPost("bookResource", { workEffortId: id, facilityId: "BOSS_DEMO_ROOM_MAPLE" })
        const board = detailPost("bookResource", { workEffortId: id, facilityId: "BOSS_DEMO_ROOM_BOARD", comments: "For the client" })
        const projector = detailPost("bookResource", { workEffortId: id, assetId: "BOSS_DEMO_PROJECTOR" })
        // a booking that clashes is Mantle's rule (and a new time that clashes, the next feature)
        const cancel = detailPost("cancelBooking", { workEffortId: id, facilityId: "BOSS_DEMO_ROOM_MAPLE" })
        return { maple, board, projector, cancel, boardRow: one("mantle.work.effort.WorkEffortFacility", { workEffortId: id, facilityId: "BOSS_DEMO_ROOM_BOARD" }) || {},
            mapleRow: one("mantle.work.effort.WorkEffortFacility", { workEffortId: id, facilityId: "BOSS_DEMO_ROOM_MAPLE" }),
            projectorRow: current("mantle.work.effort.WorkEffortAssetAssign", { workEffortId: id, assetId: "BOSS_DEMO_PROJECTOR" })[0] || {},
            facts: detail(id).event }
    },
    then({ maple, board, projector, cancel, boardRow, mapleRow, projectorRow, facts }) {
        maple.errors == ""
        board.errors == ""
        boardRow.statusId == "WefRequested"
        boardRow.comments == "For the client"
        projector.errors == ""
        projectorRow.statusId == "WeaaAssigned"
        cancel.errors == ""
        mapleRow == null
        facts.rooms.find((room) => room.facilityId === "BOSS_DEMO_ROOM_BOARD").statusLabel == "Pending approval"
        facts.equipment[0].statusLabel == "Booked"
    },
})

// SEC-BAP-104: an event books equipment of the user's organizations only, never manufacturing equipment, and lists only those;
// the projector above (john.doe's organization's) is booked
feature("an event does not book another organization's equipment or manufacturing equipment, nor list them", {
    when() {
        const projector = one("mantle.product.asset.Asset", { assetId: "BOSS_DEMO_PROJECTOR" })
        sys(() => {
            for (const [assetId, ownerPartyId, classEnumId] of [["BOSS_TEST_EVT_OTHER_KIT", "ORG_ACME", "AsClsComputerHard"],
                    ["BOSS_TEST_EVT_MFG_KIT", projector.ownerPartyId, "AsClsMfgEquip"]]) {
                if (ec.entity.find("mantle.product.asset.Asset").condition("assetId", assetId).one() != null) continue
                ec.service.sync().name("create#mantle.product.asset.Asset").parameters({ assetId, assetTypeEnumId: "AstTpEquipment", classEnumId,
                    assetName: "BOSS_TEST " + assetId, ownerPartyId, bookable: "Y" }).call()
            }
        })
        const id = made.meeting
        const other = detailPost("bookResource", { workEffortId: id, assetId: "BOSS_TEST_EVT_OTHER_KIT" })
        const mfg = detailPost("bookResource", { workEffortId: id, assetId: "BOSS_TEST_EVT_MFG_KIT" })
        const options = (detail(id).equipmentOptions || []).map((row) => row.value || row.assetId)
        return { other, mfg, options, rows: current("mantle.work.effort.WorkEffortAssetAssign", { workEffortId: id, assetId: "BOSS_TEST_EVT_OTHER_KIT" }) }
    },
    then({ other, mfg, options, rows }) {
        other.errors.includes("is not available to book")
        mfg.errors.includes("is not a room or equipment to book")
        rows.length == 0
        !options.includes("BOSS_TEST_EVT_OTHER_KIT") && !options.includes("BOSS_TEST_EVT_MFG_KIT")
    },
})

// SEC-BOS-270: a move keeps equipment that can no longer be booked, and the page says so once, by its name
feature("an event whose equipment can no longer be booked moves, by a drag and in its When, with one warning each; a save of its other fields has none", {
    when() {
        const bookable = (value) => sys(() => call("update#mantle.product.asset.Asset", { assetId: "BOSS_DEMO_PROJECTOR", bookable: value }))
        const id = quickEvent("BOSS_TEST kept projector", day(9) + " 10:00", day(9) + " 11:00")
        const booked = detailPost("bookResource", { workEffortId: id, assetId: "BOSS_DEMO_PROJECTOR" })
        const save = (startTime, endTime) => post("Calendar/EventDetail/saveOverview", { workEffortId: id, workEffortName: "BOSS_TEST kept projector", allDay: "N",
            startDate: day(9), startTime, endDate: day(9), endTime, location: "Room 9" }, true)
        bookable("N")
        try {
            const dragged = post("Calendar/moveEvent", { workEffortId: id, start: day(9) + " 12:00", end: day(9) + " 13:00" })
            return { id, booked, dragged, same: save("12:00", "13:00"), moved: save("14:00", "15:00"),
                rows: current("mantle.work.effort.WorkEffortAssetAssign", { workEffortId: id, assetId: "BOSS_DEMO_PROJECTOR" }) }
        } finally { bookable("Y") }
    },
    then({ id, booked, dragged, same, moved, rows }) {
        [booked.errors, dragged.errors, same.errors, moved.errors] == ["", "", "", ""]
        dragged.messages.split("No longer available to book: ").length == 2
        !same.messages.includes("No longer available to book")
        moved.messages.split("No longer available to book: ").length == 2
        userText(one("mantle.work.effort.WorkEffort", { workEffortId: id }).estimatedStartDate) == day(9) + " 14:00"
        rows.length == 1 && rows[0].statusId == "WeaaAssigned"
    },
})

feature("a new time that clashes with another booking of its room is refused; with allowConflicts it is kept and the booking stays", {
    when() {
        // the planning has the Maple room on D+2 from 13:00
        const id = quickEvent("BOSS_TEST detail room move", day(5) + " 10:00", day(5) + " 11:00")
        const booked = detailPost("bookResource", { workEffortId: id, facilityId: "BOSS_DEMO_ROOM_MAPLE" })
        const shown = render("apps/Commons/Calendar/EventDetail", { workEffortId: id })
        const move = { workEffortId: id, scope: "all", workEffortName: "BOSS_TEST detail room move", allDay: "N", startDate: day(2), startTime: "13:00",
            endDate: day(2), endTime: "14:00", moquiFormName: "EventWhen" }
        const refused = detailPost("saveOverview", move)
        const afterRefused = one("mantle.work.effort.WorkEffort", { workEffortId: id })
        const kept = detailPost("saveOverview", Object.assign({ allowConflicts: "Y" }, move))
        return { booked, shown, refused, afterRefused, kept, after: one("mantle.work.effort.WorkEffort", { workEffortId: id }),
            room: one("mantle.work.effort.WorkEffortFacility", { workEffortId: id, facilityId: "BOSS_DEMO_ROOM_MAPLE" }) || {} }
    },
    then({ booked, shown, refused, afterRefused, kept, after, room }) {
        booked.errors == ""
        shown.output.includes("Change it even when a room or equipment is booked then")
        refused.errors.includes("Maple meeting room is booked then")
        userText(afterRefused.estimatedStartDate) == day(5) + " 10:00"
        kept.errors == ""
        userText(after.estimatedStartDate) == day(2) + " 13:00"
        room.statusId == "WefAssigned"
    },
})

// impl-maintenance F356 review R1: an event an application keeps (here a People training session john.doe organizes) is read-only
// on EventDetail, but its organizer books and cancels its rooms and equipment there (canBook); an attendee does not
feature("a kept event's organizer books and cancels its room on EventDetail, while its place and details stay read-only", {
    when() {
        const id = quickEvent("BOSS_TEST kept session", day(9) + " 15:00", day(9) + " 16:00")
        sys(() => {
            ec.entity.find("mantle.work.effort.WorkEffort").condition("workEffortId", id).one().set("purposeEnumId", "WepTraining").update()
            ec.entity.makeValue("mantle.humanres.ability.TrainingSession").setAll({ workEffortId: id, capacity: 4 }).create()
            call("create#mantle.work.effort.WorkEffortParty", { workEffortId: id, partyId: "ORG_ZIZI_JD", roleTypeId: "Assignee",
                fromDate: ec.user.nowTimestamp, statusId: "WeptAssigned" })
        })
        const booked = detailPost("bookResource", { workEffortId: id, facilityId: "BOSS_DEMO_ROOM_MAPLE" })
        const shown = render("apps/Commons/Calendar/EventDetail", { workEffortId: id })
        const joe = as("joe.developer", () => detailPost("bookResource", { workEffortId: id, assetId: "BOSS_DEMO_PROJECTOR" }))
        const cancelled = detailPost("cancelBooking", { workEffortId: id, facilityId: "BOSS_DEMO_ROOM_MAPLE" })
        return { booked, shown, joe, cancelled, facts: detail(id),
            room: one("mantle.work.effort.WorkEffortFacility", { workEffortId: id, facilityId: "BOSS_DEMO_ROOM_MAPLE" }) }
    },
    then({ booked, shown, joe, cancelled, facts, room }) {
        facts.managedBy == "its People training session"
        !facts.canEdit
        facts.canBook
        booked.errors == ""
        shown.output.includes("is changed on its People training session")
        shown.output.includes("Book a room")
        shown.output.includes("Book equipment")
        shown.output.includes("Cancel the booking")
        !shown.output.includes("Video call link")
        !shown.output.includes("Cancel event")
        joe.errors.includes("Only the organizer of BOSS_TEST kept session books its rooms and equipment")
        cancelled.errors == ""
        room == null
    },
})

feature("a link to a changed instance, by its series and the instance's start, opens the instance", {
    when() {
        return { moved: render("apps/Commons/Calendar/EventDetail", { workEffortId: "BOSS_DEMO_EV_SYNC", instanceStart: day(7) + " 10:00" }),
            generated: render("apps/Commons/Calendar/EventDetail", { workEffortId: "BOSS_DEMO_EV_SYNC", instanceStart: day(21) + " 10:00" }) }
    },
    then({ moved, generated }) {
        moved.errors == ""
        moved.output.includes("Changed instance")
        moved.output.includes("Open the series")
        // a screen link to this screen with the series, the instance's start left out, not a literal /qapps URL
        const series = linkTo(moved.output, "Calendar/EventDetail")
        series.includes("workEffortId=BOSS_DEMO_EV_SYNC") && !series.includes("instanceStart") && !series.includes("/qapps/")
        !generated.output.includes("Changed instance")
        generated.output.includes("Team sync")
    },
})

feature("Quick create refuses an attendee the user may not reach, and an export names no address of one (SEC-BOS-88)", {
    allowMessageErrors: true,
    when() {
        // Joe Developer's personal contact Sam Secret: never john.doe's to invite or to read
        const refused = post("Calendar/createEvent", { workEffortName: "BOSS_TEST unreachable guest", start: day(6) + " 09:00", end: day(6) + " 10:00",
            calendarId: "BOSS_DEMO_CAL_JD", attendeePartyIds: "BOSS_DEMO_PC_SAM" })
        const madeAnyway = all("mantle.work.effort.WorkEffort", { workEffortName: "BOSS_TEST unreachable guest" }).length
        // an event with Sam on it all the same (written as the system): the export gives Joe's address, not Sam's
        const id = quickEvent("BOSS_TEST guest addresses", day(6) + " 11:00", day(6) + " 12:00", { attendeePartyIds: "ORG_ZIZI_JD" })
        sys(() => call("create#mantle.work.effort.WorkEffortParty", { workEffortId: id, partyId: "BOSS_DEMO_PC_SAM", roleTypeId: "Assignee",
            statusId: "WeptOffered", fromDate: ec.user.nowTimestamp }))
        const str = ec.screen.makeTest().rootScreen(commons).render("Calendar/EventDetail/exportIcs", { workEffortId: id }, "post")
        const ics = String(str.output || "")
        ec.message.clearErrors()
        return { refused, madeAnyway, ics }
    },
    then({ refused, madeAnyway, ics }) {
        refused.errors.includes("Party BOSS_DEMO_PC_SAM not found")
        madeAnyway == 0
        ics.includes("BEGIN:VEVENT")
        ics.includes("joe.developer@test.com")
        !ics.includes("pat.quinn@quinnco.example")
    },
})

feature("Duplicate makes a planned copy with the attendees to invite again; Export .ics answers the file", {
    when() {
        const copy = detailPost("duplicateEvent", { workEffortId: made.meeting })
        const copies = sys(() => Array.from(ec.entity.find("mantle.work.effort.WorkEffort").condition("workEffortName", "BOSS_TEST detail meeting")
                .condition("workEffortId", "not-equals", made.meeting).list()))
        const copyId = copies.length ? copies[0].workEffortId : null
        const str = ec.screen.makeTest().rootScreen(commons).render("Calendar/EventDetail/exportIcs", { workEffortId: "BOSS_DEMO_EV_SYNC" }, "post")
        const ics = String(str.output || "")
        ec.message.clearErrors()
        return { copy, copyId, copyRow: copies[0] || {}, joe: current("mantle.work.effort.WorkEffortParty", { workEffortId: copyId, partyId: "ORG_ZIZI_JD" })[0] || {},
            inCalendar: one("mantle.work.calendar.CalendarWorkEffort", { calendarId: "BOSS_DEMO_CAL_JD", workEffortId: copyId }), ics }
    },
    then({ copy, copyId, copyRow, joe, inCalendar, ics }) {
        copy.errors == ""
        copyId != null
        copyRow.statusId == "WeInPlanning"
        copyRow.ownerPartyId == "EX_JOHN_DOE"
        joe.statusId == "WeptOffered"
        joe.invitationSentDate == null
        inCalendar != null
        ics.includes("BEGIN:VCALENDAR")
        ics.includes("SUMMARY:Team sync")
        ics.includes("RRULE:FREQ=WEEKLY")
    },
})

feature("Cancel event tells the attendees; an attendee answers with a note", {
    when() {
        const before = notices("ORG_ZIZI_JD", "EventInvitation").length
        const cancelled = detailPost("cancelEvent", { workEffortId: made.meeting, scope: "all", notify: "Y" })
        const answer = as("joe.developer", () => detailPost("respond", { workEffortId: "BOSS_DEMO_EV_SYNC", response: "tentative", message: "Late by ten minutes" }))
        return { cancelled, answer, row: one("mantle.work.effort.WorkEffort", { workEffortId: made.meeting }), told: notices("ORG_ZIZI_JD", "EventInvitation").length - before,
            joe: current("mantle.work.effort.WorkEffortParty", { workEffortId: "BOSS_DEMO_EV_SYNC", partyId: "ORG_ZIZI_JD" })[0] || {} }
    },
    then({ cancelled, answer, row, told, joe }) {
        cancelled.errors == ""
        row.statusId == "WeCancelled"
        told == 1
        answer.errors == ""
        joe.statusId == "WeptTentative"
        joe.comments == "Late by ten minutes"
    },
})

feature("one instance of the sync cancelled shows as cancelled (its EXDATE) and Restore this event brings it back", {
    when() {
        const at = { workEffortId: "BOSS_DEMO_EV_SYNC", instanceStart: day(21) + " 10:00" }
        const cancelled = detailPost("cancelEvent", Object.assign({ scope: "this" }, at))
        const off = detail("BOSS_DEMO_EV_SYNC", at).event
        const restored = detailPost("restoreEvent", at)
        return { cancelled, off, restored, back: detail("BOSS_DEMO_EV_SYNC", at).event,
            exdates: one("mantle.work.effort.WorkEffortRecurrence", { workEffortId: "BOSS_DEMO_EV_SYNC" }).exdates }
    },
    then({ cancelled, off, restored, back, exdates }) {
        cancelled.errors == ""
        off.cancelled == true
        off.excluded == true
        off.statusLabel == "Cancelled"
        restored.errors == ""
        back.cancelled == false
        back.excluded == false
        exdates == null
    },
})

feature("linked records: the sync linked to a request found by its id and to Mary, shown as record cards with who linked them; Joe sees neither and changes nothing", {
    when() {
        sys(() => {
            if (!one("mantle.request.Request", { requestId: "BOSS_TEST_EVENT_LINK" })) call("create#mantle.request.Request", { requestId: "BOSS_TEST_EVENT_LINK",
                requestTypeEnumId: "RqtSupport", statusId: "ReqSubmitted", requestName: "Book the sync room", filedByPartyId: "EX_JOHN_DOE", requestDate: ec.user.nowTimestamp })
        })
        const str = ec.screen.makeTest().rootScreen(commons).render("Calendar/EventDetail/searchRecords", { workEffortId: "BOSS_DEMO_EV_SYNC", term: "BOSS_TEST_EVENT_LINK" }, null)
        let options = []
        try { options = JSON.parse(String(str.output || "[]")) } catch (err) { options = [] }
        ec.message.clearErrors()
        const linkRequest = detailPost("linkRecord", { workEffortId: "BOSS_DEMO_EV_SYNC", record: "mantle.request.Request|BOSS_TEST_EVENT_LINK" })
        const linkMary = detailPost("linkRecord", { workEffortId: "BOSS_DEMO_EV_SYNC", recordEntityName: "mantle.party.Party", recordId: "BOSS_DEMO_PC_MARY" })
        // Joe Developer's personal contact is not john.doe's to link
        const linkSam = detailPost("linkRecord", { workEffortId: "BOSS_DEMO_EV_SYNC", recordEntityName: "mantle.party.Party", recordId: "BOSS_DEMO_PC_SAM" })
        const self = detailPost("linkRecord", { workEffortId: "BOSS_DEMO_EV_SYNC", recordEntityName: "mantle.work.effort.WorkEffort", recordId: "BOSS_DEMO_EV_SYNC" })
        const list = detail("BOSS_DEMO_EV_SYNC").linkedRecordList
        const shown = render("apps/Commons/Calendar/EventDetail", { workEffortId: "BOSS_DEMO_EV_SYNC" })
        const joe = as("joe.developer", () => ({ shown: render("apps/Commons/Calendar/EventDetail", { workEffortId: "BOSS_DEMO_EV_SYNC" }),
            unlink: detailPost("unlinkRecord", { workEffortId: "BOSS_DEMO_EV_SYNC", recordEntityName: "mantle.party.Party", recordId: "BOSS_DEMO_PC_MARY" }) }))
        const unlinkMary = detailPost("unlinkRecord", { workEffortId: "BOSS_DEMO_EV_SYNC", recordEntityName: "mantle.party.Party", recordId: "BOSS_DEMO_PC_MARY" })
        const unlinkRequest = detailPost("unlinkRecord", { workEffortId: "BOSS_DEMO_EV_SYNC", recordEntityName: "mantle.request.Request", recordId: "BOSS_TEST_EVENT_LINK" })
        return { options, linkRequest, linkMary, linkSam, self, list, shown, joe, unlinkMary, unlinkRequest,
            requestJoin: one("mantle.request.RequestWorkEffort", { requestId: "BOSS_TEST_EVENT_LINK", workEffortId: "BOSS_DEMO_EV_SYNC" }),
            records: all("mantle.work.effort.WorkEffortRecord", { workEffortId: "BOSS_DEMO_EV_SYNC", recordEntityName: "mantle.party.Party" }) }
    },
    then({ options, linkRequest, linkMary, linkSam, self, list, shown, joe, unlinkMary, unlinkRequest, requestJoin, records }) {
        options.some((option) => option.value === "mantle.request.Request|BOSS_TEST_EVENT_LINK" && option.label.includes("Book the sync room"))
        linkRequest.errors == ""
        linkMary.errors == ""
        linkSam.errors != ""
        self.errors.includes("not linked to itself")
        list.some((item) => item.recordEntityName === "mantle.request.Request" && item.recordId === "BOSS_TEST_EVENT_LINK" && item.canRemove
            && item.linkEntityName === "mantle.request.RequestWorkEffort")
        list.find((item) => item.recordId === "BOSS_DEMO_PC_MARY").linkedText.endsWith("by John Doe")
        !list.some((item) => item.recordId === "BOSS_DEMO_PC_SAM")
        shown.errors == ""
        !shown.broken
        shown.output.includes('<m-record-card record-entity="mantle.request.Request" record-id="BOSS_TEST_EVENT_LINK" card-url="/apps/Commons/Chatter/recordCard"')
        shown.output.includes('record-id="BOSS_DEMO_PC_MARY"')
        shown.output.includes("Linked records")
        shown.output.includes("Link to a record")
        !joe.shown.output.includes("BOSS_DEMO_PC_MARY")
        !joe.shown.output.includes("BOSS_TEST_EVENT_LINK")
        !joe.shown.output.includes("Link to a record")
        joe.unlink.errors != ""
        unlinkMary.errors == ""
        unlinkRequest.errors == ""
        requestJoin == null
        records.length == 0
    },
})

feature("Joe Developer: john.doe's family birthday is not available, and john.doe's workshop is not his to change", {
    when() {
        return as("joe.developer", () => ({
            birthday: render("apps/Commons/Calendar/EventDetail", { workEffortId: "BOSS_DEMO_EV_BIRTHDAY" }),
            workshop: render("apps/Commons/Calendar/EventDetail", { workEffortId: "BOSS_DEMO_EV_SYNC" }),
            // a change of the event (saveOverview) and of its repeat (saveRecurrence); attendees and bookings are Mantle's organizer rule
            save: detailPost("saveOverview", { workEffortId: "BOSS_DEMO_EV_WORKSHOP", scope: "all", workEffortName: "Taken over" }),
            repeat: detailPost("saveRecurrence", { workEffortId: "BOSS_DEMO_EV_SYNC", freq: "DAILY" }),
        }))
    },
    then({ birthday, workshop, save, repeat }) {
        birthday.output.includes("is not available")
        !birthday.output.includes("Mary's birthday")
        // on the sync Joe is an attendee: he sees it read-only, with his answer
        workshop.output.includes("Team sync")
        workshop.output.includes("Going?")
        !workshop.output.includes("Save repeat")
        // nor books for it (canBook, impl-maintenance F356 review R1)
        !workshop.output.includes("Book a room")
        save.errors != ""
        one("mantle.work.effort.WorkEffort", { workEffortId: "BOSS_DEMO_EV_WORKSHOP" }).workEffortName == "Client workshop: Acme rollout"
        repeat.errors.includes("Only the organizer")
    },
})

feature("an editor of john.doe's calendar, who is not on his meeting, invites an attendee to it", {
    when() {
        const workEffortId = quickEvent("BOSS_TEST editor's meeting", day(4) + " 09:00", day(4) + " 10:00")
        const share = {calendarId: "BOSS_DEMO_CAL_JD", userId: "ORG_ZIZI_JD"}
        sys(() => call("mantle.work.CalendarServices.share#Calendar", {...share, permissionEnumId: "CalpEdit"}))
        try {
            const added = as("joe.developer", () => detailPost("addAttendees", {workEffortId, partyIds: "ORG_ZIZI_BD"}))
            return {added, rows: current("mantle.work.effort.WorkEffortParty", {workEffortId, partyId: "ORG_ZIZI_BD"})}
        } finally {
            sys(() => call("mantle.work.CalendarServices.unshare#Calendar", share))
        }
    },
    then({added, rows}) {
        added.errors == ""
        rows.length == 1
        rows[0].statusId == "WeptOffered"
    }
})
