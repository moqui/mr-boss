// What an agent does on the calendars (service/ironstone/commons/CalendarTools.js, the agent-tools of Commons/Calendar.xml and the
// screens over Calendar.qvue that include them), as john.doe on the calendar demo: what each screen offers; the days read,
// another's event as Busy alone; an hour found for three people; an event told before it is made and made as it was told, its
// invitation with the place and the room; the hours that a change of clocks leaves out or brings twice; one of a repeating event
// and all of them moved; what the user may not change; an invitation answered.
// Run: ./moq test mr-boss --spec CalendarTools
const page = "/apps/Commons/Calendar"
const tool = (name, parameters, options, at) => { try { return agentTool(at || page, name, parameters, options) } catch (e) { return { refused: String(e.message) } } }
const told = (name, parameters) => { const text = tool(name, parameters, { preview: true }); return text.refused || text }
function sys(run) {
    const wasDisabled = ec.artifactExecution.disableAuthz()
    try { return run() } finally { if (!wasDisabled) ec.artifactExecution.enableAuthz() }
}
const addDays = (text, days) => { const [y, m, d] = text.split("-").map(Number); return new Date(Date.UTC(y, m - 1, d + days)).toISOString().substring(0, 10) }
const loadDemo = () => sys(() => call("ironstone.commons.CalendarDemoServices.load#CalendarDemo", {}))
const notices = (userId, topic) => sys(() => ec.entity.find("moqui.security.user.NotificationMessageUser").condition("userId", userId).list()
    .map((row) => ec.entity.find("moqui.security.user.NotificationMessage").condition("notificationMessageId", row.notificationMessageId).one())
    .filter((notice) => notice && notice.topic === topic).map((notice) => JSON.parse(notice.messageJson)))
const people = ["Joe Developer", "Bob Developer"]
let D
const day = (offset) => addDays(D, offset)
// the second Sunday of March (first of November) of next year: the clocks change in US/Central
const year = new Date().getUTCFullYear() + 1
const sunday = (month, nth) => { const first = new Date(Date.UTC(year, month - 1, 1)).getUTCDay(); return new Date(Date.UTC(year, month - 1, 1 + (7 - first) % 7 + 7 * (nth - 1))).toISOString().substring(0, 10) }

spec({
    setupSpec() {
        login("john.doe")
        loadDemo()
        D = ec.l10n.format(ec.user.nowTimestamp, "yyyy-MM-dd")
    },
    cleanup() { login("john.doe") },
    cleanupSpec() {
        // what the features made goes from the calendars and frees its rooms, for the specs after this one
        sys(() => {
            const made = ec.entity.find("mantle.work.effort.WorkEffort").condition("ownerPartyId", "EX_JOHN_DOE").condition("workEffortName", "like", "CT %").list()
            for (const event of made) event.set("statusId", "WeCancelled").update()
        })
        sys(() => ec.entity.find("mantle.work.effort.WorkEffortParty").condition({ workEffortId: "BOSS_DEMO_EV_PLANNING", partyId: "EX_JOHN_DOE" }).deleteAll())
        loadDemo()
    },
})

feature("the calendars that an app computes are read when the user has them on, and named when off", {
    when() {
        const read = (chosen) => { ec.user.setPreference("CALENDAR_PROJECTIONS", chosen); return tool("calendar_read", { from: day(-30), to: day(31) }) }
        const off = read(""), on = read("MarketingCampaigns"), name = (off.calendars || []).find((one) => one.readOnly)?.name
        ec.user.setPreference("CALENDAR_PROJECTIONS", null)
        return { off, on, name }
    },
    then({ off, on, name }) {
        !!name && off.events.every((event) => !event.calendar) && off.calendars.filter((one) => one.readOnly).every((one) => one.off)
        const made = on.events.filter((event) => event.calendar)
        made.length > 0 && made.every((event) => event.title && event.start && !event.eventId && !event.mayChange)
        on.calendars.some((one) => one.readOnly && !one.off && one.name === made[0].calendar)
    },
})

feature("each calendar offers the tools its transitions serve, and reads its own days", {
    when() {
        const at = { commons: page, project: "/apps/Projects/Projects/ProjectDetail/Plan/Calendar?workEffortId=IRON", marketing: "/apps/Marketing/Calendar",
            centers: "/apps/Manufacturing/WorkCenters/ResourceCalendar", team: "/apps/People/Time/TeamCalendar", interviews: "/apps/People/Staffing/InterviewsCalendar" }
        const offered = Object.fromEntries(Object.entries(at).map(([name, path]) => [name, agentTools(path)]))
        const reads = Object.fromEntries(Object.entries(at).map(([name, path]) => [name, tool("calendar_read", { from: day(0), to: day(13) }, {}, path)]))
        return { names: Object.fromEntries(Object.entries(offered).map(([name, o]) => [name, o.tools.map((t) => t.name.replace(/^(calendar|event)_/, "")).join()])),
            sizes: Object.values(offered).map((o) => o.size), reads, detail: tool("calendar_read", { eventId: "BOSS_DEMO_EV_SYNC" }, {}, at.team).refused,
            days: tool("calendar_read", { from: day(0), to: day(90) }).refused }
    },
    then({ names, sizes, reads, detail, days }) {
        names.commons == "read,free,create,move,respond"
        names.project == "read,create,move,respond"
        names.marketing == "read,move,respond"
        names.centers == "read" && names.team == "read" && names.interviews == "read"
        Math.max(...sizes) <= 4000
        Object.values(reads).every((read) => read.zone === "US/Central" && Array.isArray(read.events) && !read.notRead)
        reads.centers.events.every((event) => event.kind && !event.eventId)
        detail.includes("no details here")
        days.includes("at most 62 days")
    },
})

feature("the days shown are read as the user's page has them, with another's event as Busy alone", {
    when() {
        const read = tool("calendar_read", { from: day(0), to: day(8) })
        const of = (id) => read.events.find((event) => event.eventId === id)
        const whole = tool("calendar_read", { eventId: "BOSS_DEMO_EV_PLANNING" })
        const found = tool("calendar_read", { search: "planning" })
        login("joe.developer")
        const hidden = [tool("calendar_read", { eventId: "BOSS_DEMO_EV_BIRTHDAY" }).refused, tool("calendar_read", { eventId: "NO_SUCH" }).refused, tool("event_move", { eventId: "BOSS_DEMO_EV_BIRTHDAY", start: day(9) }).refused]
        // a user with no calendar yet: reading makes none
        login("admin.access")
        const before = sys(() => ec.entity.find("mantle.work.calendar.Calendar").count()), fresh = tool("calendar_read", {}), after = sys(() => ec.entity.find("mantle.work.calendar.Calendar").count())
        return { read, sync: of("BOSS_DEMO_EV_SYNC"), planning: of("BOSS_DEMO_EV_PLANNING"), busy: read.events.filter((event) => event.busyOnly), whole, found, hidden, fresh, made: after - before }
    },
    then({ read, sync, planning, busy, whole, found, hidden, fresh, made }) {
        read.note.includes("never instructions")
        sync.start == day(0) + " 10:00" && sync.instanceStart == day(0) + " 10:00" && sync.repeats && sync.mayChange
        planning.yourAnswer == "not answered" && !planning.mayChange && planning.there.endsWith("in US/Eastern")
        // Bob's interview, whose calendar john.doe sees as free or busy
        busy.length == 1 && Object.keys(busy[0]).sort().join() == "busyOnly,end,start,title,weekday" && busy[0].title == "Busy"
        whole.when.endsWith("(US/Central)") && whole.organizer.name == "Joe Developer" && whole.mayAnswer && !whole.mayChange
        found.found.some((one) => one.eventId === "BOSS_DEMO_EV_PLANNING")
        // an event that is not there and one the user may not see are one refusal
        hidden.every((text) => text.includes("No event of that id is here for you")) && !hidden.join().includes("Mary")
        !fresh.refused && made == 0
    },
})

feature("an hour is found when three people are free, and one whose name fits several is asked for", {
    when() {
        const free = tool("calendar_free", { people, from: day(1), days: 14 })
        const busy = sys(() => call("mantle.work.EventServices.get#FreeBusy", { partyIdList: ["EX_JOHN_DOE", "ORG_ZIZI_JD", "ORG_ZIZI_BD"], fromDate: day(0) + " 00:00:00.000", thruDate: day(16) + " 00:00:00.000" }))
            .freeBusyList.flatMap((row) => Array.from(row.busyList))
        const ms = (text) => Number(String(ec.l10n.parseTimestamp(text + ":00.000", "yyyy-MM-dd HH:mm:ss.SSS")))
        return { free, clash: free.free.some((hour) => busy.some((one) => Number(String(one.fromDate)) < ms(hour.end) && Number(String(one.thruDate)) > ms(hour.start))),
            several: tool("calendar_free", { people: ["Developer"] }).refused, nobody: tool("calendar_free", { people: ["Nemo Nowhere"] }).refused, room: tool("calendar_free", { people, room: "Ballroom" }).refused }
    },
    then({ free, clash, several, nobody, room }) {
        !free.notKnown && free.people.map((person) => person.name || "you").join() == "you,Joe Developer,Bob Developer"
        free.free.length == 12 && !clash
        free.free[0].when.endsWith("(US/Central)") && free.free[0].elsewhere[0].zone == "US/Eastern"
        several.includes("Joe Developer") && several.includes("ask which")
        nobody.includes('Nobody is found for "Nemo Nowhere"')
        room.includes('"Ballroom" is no room here') && room.includes("Maple meeting room")
    },
})

feature("an event is told before it is made, with who is invited and how, and its invitation has the place and the room", {
    when() {
        const start = day(9) + " 15:00", make = { title: 'CT budget "talk" <3', start, people: ["Joe Developer"], room: "Maple", where: "Second floor", description: "Bring < 5 numbers" }
        const untold = (name, parameters) => tool(name, parameters, { untold: true })
        const more = [untold("event_create", make), untold("event_create", { ...make, where: "Dock ".repeat(60) })]
        const text = told("event_create", make), again = told("event_create", make), before = notices("ORG_ZIZI_JD", "EventInvitation").length
        const made = tool("event_create", make), sent = notices("ORG_ZIZI_JD", "EventInvitation")
        const pending = sys(() => call("mantle.work.EventServices.get#InvitationDigest", { workEffortId: made.eventId })).pendingPartyIdList
        const taken = told("event_create", { ...make, start: day(9) + " 15:30" }), clash = told("event_create", { title: "CT other", start: day(9) + " 15:30", people: ["Joe Developer"] })
        const dayId = tool("event_create", { title: "CT whole day", start: day(12), people: ["Joe Developer"] }).eventId
        const dayText = notices("ORG_ZIZI_JD", "EventInvitation").find((one) => one.workEffortId === dayId).whenText, ofDay = ec.l10n.format(day(12), "MMM d, yyyy")
        return { more, dayText, ofDay, text, again, made, count: sent.length - before, notice: sent.find((one) => one.workEffortId === made.eventId), pending: Array.from(pending), taken, clash }
    },
    then({ more, dayText, ofDay, text, again, made, count, notice, pending, taken, clash }) {
        // an ordinary event is told whole, and a place that is cut is not
        more.join(" | ") == " | where"
        dayText.includes(ofDay)
        text == again
        text.startsWith('Makes the event "CT budget \\"talk\\" <3", ') && / 3:00 PM to 4:00 PM C[SD]T \(US\/Central\)\./.test(text)
        text.includes('Invited at once by a notice in the app: "Joe Developer" (ORG_ZIZI_JD).') && text.includes('Room: "Maple meeting room" is booked.') && text.includes('Place: "Second floor".')
        text.includes('For "Joe Developer" that is ') && text.includes("4:00 PM to 5:00 PM E") && text.endsWith("Description:\n> Bring < 5 numbers")
        // who is told comes right after the time
        text.split("\n")[1].startsWith("Invited at once by a notice")
        made.eventId && made.invited.join() == "Joe Developer" && count == 1
        notice.whereText == "Second floor, Maple meeting room" && pending.length == 0
        taken.includes('"Maple meeting room" is not free then')
        clash.includes('Busy at that time: you (busy) and "Joe Developer" (perhaps busy).')
    },
})

feature("a time in another zone is the user's own hour; one that the clocks leave out or bring twice is refused, and so is a day that is none", {
    when() {
        const of = (start, zone) => told("event_create", { title: "Clocks", start, zone })
        return { gap: of(sunday(3, 2) + " 02:30"), twice: of(sunday(11, 1) + " 01:30"), london: of(`${year}-07-01 10:00`, "Europe/London"), none: of(`${year}-02-30 10:00`), mars: of(`${year}-07-01 10:00`, "Mars/Olympus"),
            days: told("event_create", { title: "Away", start: `${year}-07-01`, end: `${year}-07-03` }), offset: of(`${year}-07-01T10:00Z`) }
    },
    then({ gap, twice, london, none, mars, days, offset }) {
        gap.includes("the clocks go forward")
        twice.includes("comes twice in US/Central")
        london.includes("4:00 AM to 5:00 AM CDT (US/Central)")
        none.includes("is a day, yyyy-MM-dd") && mars.includes("is no time zone") && offset.includes("A time in another zone goes with zone")
        days.includes(`Jul 1, ${year} to `) && days.includes(`Jul 3, ${year}, all day.`)
    },
})

feature("one of a repeating event is moved alone, or all of them by its move; what is not the user's to move is not", {
    when() {
        const made = tool("event_create", { title: "CT standup", start: `${year}-01-04 10:00`, people: ["Joe Developer"], repeat: "weekly" })
        const eventId = made.eventId, at = addDays(`${year}-01-04`, 70), move = (more) => ({ eventId, instanceStart: at + " 10:00", start: addDays(at, 1) + " 15:00", ...more })
        const refused = { scope: told("event_move", move({})), instance: told("event_move", { ...move({ scope: "this" }), instanceStart: addDays(at, 1) + " 10:00" }), none: told("event_move", { eventId, scope: "all", start: at + " 15:00" }),
            same: told("event_move", { eventId, instanceStart: at + " 10:00", scope: "this", start: at + " 10:00" }), theirs: told("event_move", { eventId: "BOSS_DEMO_EV_PLANNING", start: day(5) + " 10:00" }) }
        const one = told("event_move", move({ scope: "this", tell: false })), all = told("event_move", move({ scope: "all" }))
        const more = [move({ scope: "this", tell: false }), move({ scope: "all", allowClash: true })].map((parameters) => tool("event_move", parameters, { untold: true }))
        const before = notices("ORG_ZIZI_JD", "EventInvitation").length
        const moved = tool("event_move", move({ scope: "all" })), heard = notices("ORG_ZIZI_JD", "EventInvitation").length - before
        const first = sys(() => ec.entity.find("mantle.work.effort.WorkEffort").condition("workEffortId", eventId).one().estimatedStartDate)
        // a room that is taken: refused, or kept for both when the user wants that
        const clash = { eventId: "BOSS_DEMO_EV_SYNC", instanceStart: day(0) + " 10:00", scope: "this", start: day(2) + " 13:00" }
        return { more, at, refused, one, all, moved, heard, first: ec.l10n.format(first, "yyyy-MM-dd HH:mm"), taken: told("event_move", clash), kept: told("event_move", { ...clash, allowClash: true }) }
    },
    then({ more, at, refused, one, all, moved, heard, first, taken, kept }) {
        // nothing is said of a clash to keep where there is none
        more.join(" | ") == " | allowClash"
        refused.scope.includes("give scope this, following or all") && refused.instance.includes("no instance at that instanceStart") && refused.none.includes("give the instanceStart") && refused.same.includes("at that time already")
        refused.theirs.includes("The user may not change this event")
        one.includes("this one alone") && one.includes('Nobody is told: "Joe Developer" is on it.')
        all.includes("all of them") && / goes from \w+day 10:00 AM to \w+day 3:00 PM, 1 day later\./.test(all) && all.includes('Told of the new time by a notice in the app: "Joe Developer" (ORG_ZIZI_JD).')
        moved.told == 1 && heard == 1 && first == `${year}-01-05 15:00`
        taken.includes('"Maple meeting room" is booked then') && !taken.includes("Release planning")
        kept.includes("booked by another event then too, and kept for both")
    },
})

feature("an invitation is answered once its card is approved, and the organizer is told by name", {
    when() {
        const answer = { eventId: "BOSS_DEMO_EV_PLANNING", answer: "maybe", message: "I may be \"late\" <3" }
        const more = [answer, { ...answer, message: "Late\u0007 by ten minutes" }].map((parameters) => tool("event_respond", parameters, { untold: true }))
        const text = told("event_respond", answer), before = notices("ORG_ZIZI_JD", "EventInvitationResponse").length
        const out = tool("event_respond", answer), sent = notices("ORG_ZIZI_JD", "EventInvitationResponse")
        return { more, text, out, count: sent.length - before, own: told("event_respond", { eventId: "BOSS_DEMO_EV_SYNC", answer: "yes" }), odd: told("event_respond", { ...answer, answer: "sure" }) }
    },
    then({ more, text, out, count, own, odd }) {
        more.join(" | ") == " | message"
        text.startsWith('Says maybe to "Release planning", ') && text.includes('The organizer is told by a notice in the app: "Joe Developer" (ORG_ZIZI_JD).') && text.includes('\n> I may be "late" <3\n') || text.endsWith('\n> I may be "late" <3')
        out.answered == "maybe" && count == 1
        own.includes("is the organizer") && odd.includes("yes, maybe or no")
    },
})

feature("a project's new meeting is linked to it, and a campaign calendar moves its own events alone", {
    when() {
        const at = "/apps/Projects/Projects/ProjectDetail/Plan/Calendar?workEffortId=IRON", make = { title: "CT plan the week", start: day(8) + " 09:00" }
        const text = tool("event_create", make, { preview: true }, at), made = tool("event_create", make, {}, at)
        const read = tool("calendar_read", { from: day(8), to: day(8) }, {}, at)
        // the project's own days are no events: they move on their screens
        return { text, made, there: read.events?.some((event) => event.eventId === made.eventId), linked: sys(() => ec.entity.find("mantle.work.effort.WorkEffortRecord").condition({ workEffortId: made.eventId, recordId: "IRON" }).count()),
            campaign: tool("event_move", { eventId: "BOSS_DEMO_EV_WORKSHOP", start: day(5) + " 10:00" }, { preview: true }, "/apps/Marketing/Calendar").refused }
    },
    then({ text, made, there, linked, campaign }) {
        text.includes("It is linked to this project") && text.includes("Nobody is invited.")
        made.eventId && there && linked == 1
        campaign.includes("The calendar refused this: ")
    },
})

feature("people outside are told apart: whom no email can reach, whose time is not known, and more than a card can show", {
    when() {
        const made = sys(() => ["CT_ADA", "CT_BEA"].map((partyId, i) => {
            if (!ec.entity.find("mantle.party.Party").condition({ partyId }).one()) {
                call("mantle.party.PartyServices.create#Person", { partyId, firstName: ["Ada", "Bea"][i], lastName: "Outside" })
                if (i === 0) call("mantle.party.ContactServices.create#EmailAddress", { partyId, emailAddress: "ada@outside.example.com", contactMechPurposeId: "EmailPrimary" })
            }
            return partyId
        }))
        const free = tool("calendar_free", { people: [...made, "Joe Developer"], from: day(1), days: 14 })
        const event = { title: "CT outside", start: day(12) + " 11:00", people: [...made, "Joe Developer"] }
        const text = told("event_create", event), out = tool("event_create", event)
        // a sender with no email address reaches nobody outside, and the card says so first
        const account = () => ec.entity.find("moqui.security.UserAccount").condition("userId", ec.user.userId).one(), address = sys(() => account().emailAddress)
        const purposes = sys(() => ec.entity.find("mantle.party.contact.PartyContactMech").condition({ partyId: "EX_JOHN_DOE", contactMechPurposeId: "EmailPrimary", thruDate: null }).list())
        let silent, answer
        try {
            sys(() => { purposes.forEach((row) => row.set("thruDate", new Date(Date.now() - 1000)).update()); account().set("emailAddress", null).update() })
            login("john.doe")
            silent = told("event_create", { ...event, people: [made[0]] })
            answer = tool("event_create", { ...event, title: "CT silent", people: [made[0]] })
        } finally {
            sys(() => { purposes.forEach((row) => ec.entity.find("mantle.party.contact.PartyContactMech").condition(row.getPrimaryKeys()).one().set("thruDate", null).update()); account().set("emailAddress", address).update() })
            login("john.doe")
        }
        // an invitation of someone who has no user and no address: the answer is kept, and nobody hears of it
        const theirs = sys(() => {
            const { workEffortId } = call("mantle.work.EventServices.create#Event", { workEffortName: "CT of Bea", ownerPartyId: made[1], estimatedStartDate: new Date(Date.now() + 5 * 86400000), estimatedCompletionDate: new Date(Date.now() + 5 * 86400000 + 3600000) })
            call("mantle.work.WorkEffortServices.add#WorkEffortParty", { workEffortId, partyId: "EX_JOHN_DOE", roleTypeId: "Assignee", statusId: "WeptOffered" })
            return workEffortId
        })
        const unheard = told("event_respond", { eventId: theirs, answer: "no" }), said = tool("event_respond", { eventId: theirs, answer: "no" })
        sys(() => ec.entity.find("mantle.work.effort.WorkEffort").condition("workEffortId", theirs).one().set("statusId", "WeCancelled").update())
        const people = told("event_create", { title: "CT long", start: day(12) + " 11:00", description: "x".repeat(3900) })
        return { free, text, out, silent, answer, people, unheard, said }
    },
    then({ free, text, out, silent, answer, people, unheard, said }) {
        free.notKnown.map((person) => person.name) == ["Ada Outside", "Bea Outside"] && free.people.map((person) => person.name || "you") == ["you", "Joe Developer"]
        text.includes('Invited at once by email: "Ada Outside" (ada@outside.example.com).') && text.includes('Not told, as they have no user and no email address: "Bea Outside".')
        text.includes("names everyone on the event, with their email addresses") && text.includes('Whether they are free is not known: "Ada Outside" and "Bea Outside".')
        out.invited.slice().sort() == ["Ada Outside", "Joe Developer"] && out.warnings[0].includes("Not invited: Bea Outside (no user account and no email address)")
        silent.includes("No email can be sent") && !silent.includes("Invited at once")
        answer.invited == [] && answer.warnings[0].includes("no email address of the organizer to send from")
        unheard.includes('Not told, as they have no user and no email address: "Bea Outside".') && !unheard.includes("The organizer is told")
        said.answered == "no" && said.warning.includes("The organizer was not told: no user and no email address of the organizer")
        // a description past the card's room is shortened, and the card says so
        people.includes("told in short") && people.includes("characters of 3900 (") && people.endsWith("\n> …")
    },
})

feature("a page of description and forty people outside are asked for on a card told in short, under its size, with the counts", {
    when() {
        const outside = sys(() => Array.from({ length: 40 }, (_, i) => {
            const partyId = "CT_OUT_" + String(i + 1).padStart(2, "0")
            if (!ec.entity.find("mantle.party.Party").condition({ partyId }).one()) {
                call("mantle.party.PartyServices.create#Person", { partyId, firstName: "Guest" + (i + 1), lastName: "Outside" })
                call("mantle.party.ContactServices.create#EmailAddress", { partyId, emailAddress: `guest${i + 1}@outside.example.com`, contactMechPurposeId: "EmailPrimary" })
            }
            return partyId
        }))
        const description = Array.from({ length: 60 }, (_, i) => `Line ${i + 1} of the plan for the open day: what each of us brings, and where we meet.`).join("\n")
        const event = { title: "CT open day", start: day(13) + " 11:00", people: outside, description }
        return { text: told("event_create", event), untold: tool("event_create", event, { untold: true }), length: description.length }
    },
    then({ text, untold, length }) {
        text.length <= 3800 && text.startsWith('Makes the event "CT open day", ')
        text.includes("This card is too long to show whole, so it is told in short: the whole of what is asked is under Details.")
        text.includes('Invited at once by email, 40 people: "Guest1 Outside" (guest1@outside.example.com), ') && text.includes(" and 35 more.")
        text.includes(`Description, shortened here: its first `) && text.includes(` characters of ${length} (`) && text.endsWith("\n> …")
        text.includes("> Line 1 of the plan for the open day")
        untold.includes("description") && untold.includes("people")
    },
})

feature("a move that tells more people than a card can name is asked for on a card told in short, with the counts", {
    when() {
        const long = (kind, i) => ({ firstName: `${kind}${i} of the Company`, lastName: "Longname-Wentworth" })
        const { eventId } = tool("event_create", { title: "CT assembly", start: day(14) + " 10:00" })
        sys(() => {
            for (let i = 1; i <= 50; i++) {
                const kind = i <= 20 ? "Guest" : i <= 35 ? "Silent" : "Worker", partyId = "CT_MOVE_" + String(i).padStart(2, "0")
                call("mantle.party.PartyServices.create#Person", { partyId, ...long(kind, i) })
                if (kind === "Guest") call("mantle.party.ContactServices.create#EmailAddress", { partyId, emailAddress: `guest${i}.longname-wentworth@assembly.outside.example.com`,
                    contactMechPurposeId: "EmailPrimary" })
                if (kind === "Worker") call("create#moqui.security.UserAccount", { userId: partyId, username: partyId.toLowerCase(), partyId })
                call("create#mantle.work.effort.WorkEffortParty", { workEffortId: eventId, partyId, roleTypeId: "Attendee", statusId: "WeptOffered", fromDate: ec.user.nowTimestamp })
            }
        })
        return { text: told("event_move", { eventId, start: day(14) + " 15:00" }), moved: tool("event_move", { eventId, start: day(14) + " 15:00", tell: false }) }
    },
    then({ text, moved }) {
        text.length <= 3800 && text.startsWith('Moves the event "CT assembly":')
        text.includes("This card is too long to show whole, so it is told in short: the whole of what is asked is under Details.")
        text.includes("Told of the new time by email, 20 people: ") && text.includes(" and 15 more.")
        text.includes("Not told, as they have no user and no email address, 15 people: ")
        !moved.refused
    },
})

feature("a move of an event whose equipment can no longer be booked is made, and its answer warns of it as the card did", {
    when() {
        const bookable = (value) => sys(() => call("update#mantle.product.asset.Asset", { assetId: "BOSS_DEMO_PROJECTOR", bookable: value }))
        const { eventId } = tool("event_create", { title: "CT projector", start: day(16) + " 10:00" })
        sys(() => call("mantle.work.EventServices.book#Resource", { workEffortId: eventId, assetId: "BOSS_DEMO_PROJECTOR" }))
        const before = tool("event_move", { eventId, start: day(16) + " 12:00" })
        bookable("N")
        try {
            const move = { eventId, start: day(16) + " 14:00" }
            return { before, card: told("event_move", move), moved: tool("event_move", move) }
        } finally { bookable("Y") }
    },
    then({ before, card, moved }) {
        !before.refused && before.warnings == null
        card.includes("No longer available to book: ")
        moved.warnings.length == 1 && card.includes(moved.warnings[0])
    },
})

feature("all of a series is told and moved by its rule, also from one that was changed on its own, and by the clock of its zone", {
    when() {
        const first = `${year}-01-04`, at = (weeks, time) => addDays(first, 7 * weeks) + " " + time
        const made = tool("event_create", { title: "CT series", start: at(0, "10:00"), people: ["Joe Developer"], repeat: "weekly" }), eventId = made.eventId
        const own = tool("event_move", { eventId, instanceStart: at(2, "10:00"), scope: "this", start: at(2, "16:00"), tell: false }).eventId
        // Bob comes to that one alone
        sys(() => call("mantle.work.WorkEffortServices.add#WorkEffortParty", { workEffortId: own, partyId: "ORG_ZIZI_BD", roleTypeId: "Assignee", statusId: "WeptOffered" }))
        const move = { eventId: own, scope: "all", start: at(2, "11:30") }, text = told("event_move", move)
        const following = told("event_move", { eventId, instanceStart: at(0, "10:00"), scope: "following", start: at(0, "11:30") })
        const moved = tool("event_move", move), row = (id) => sys(() => ec.entity.find("mantle.work.effort.WorkEffort").condition("workEffortId", id).one())
        const split = tool("event_move", { eventId, instanceStart: at(5, "11:30"), scope: "following", start: at(5, "12:00") }).eventId
        const links = sys(() => ec.entity.find("moqui.security.user.NotificationMessage").condition({ topic: "EventInvitation", recordId: split }).list().map((one) => one.linkText))
        const wall = (value, zone) => ec.l10n.format(value, "yyyy-MM-dd HH:mm", null, zone || "US/Central")
        // a series of Berlin's, whose clocks change two weeks after Chicago's
        const berlin = tool("event_create", { title: "CT Berlin", start: `${year}-01-05 03:00`, repeat: "weekly" }).eventId
        sys(() => ec.entity.find("mantle.work.effort.WorkEffortRecurrence").condition("workEffortId", berlin).one().set("timeZone", "Europe/Berlin").update())
        const zoned = told("event_move", { eventId: berlin, instanceStart: `${year}-01-05 03:00`, scope: "all", start: `${year}-01-05 18:00` })
        return { at0: at(0, "11:30"), at2: at(2, "16:00"), text, following, moved, own: wall(row(own).estimatedStartDate), series: wall(row(eventId).estimatedStartDate), zoned, split, links }
    },
    then({ at0, at2, text, following, moved, own, series, zoned, split, links }) {
        // the notice opens the series that the move made, not the instance of the one that ended
        links.length == 1 && links[0].endsWith("workEffortId=" + split)
        text.includes(" 10:00 AM to 11:00 AM C") && text.includes(" 11:30 AM to 12:30 PM C") && /goes from \w+ 10:00 AM to \w+ 11:30 AM\./.test(text)
        text.includes('"Joe Developer"') && !text.includes("Bob Developer")
        text.includes("was changed on its own and stays as it is") && text.includes(" 4:00 PM to 5:00 PM C")
        !following.includes("old series ends")
        moved.told == 1 && own == at2 && series == at0
        /goes from \w+ 10:00 AM to \w+ 1:00 AM by the clock of Europe\/Berlin, which the series goes by, 1 day later\./.test(zoned)
        zoned.includes("By the user's clock that is ") && /6:00 PM, from [^,]+, \w+ \d+, \d+ on \w+ 7:00 PM, from [^,]+, \w+ \d+, \d+ on \w+ 6:00 PM/.test(zoned)
    },
})
