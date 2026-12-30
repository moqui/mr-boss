// People's attendance screens (impl-people P13; design-people §6 Attendance and TimeImport, §1.4 Quick create): a door file for Retail
// read by work email (Tomas in with no out, and a worker People does not know) through Time import; Attendance's one qvt render as
// the manager with Tomas's day open (the punch as it came, what is missing, the correction he asked waiting and Approve), approved
// from her Approvals (the tray's approve service); Time import's one html render as HR with the problem rows; Admin's Imports listing
// the run with People's owner place; and the Clock in quick create: the employee's shell offers it from Commons and a People user
// who does not clock is not offered it (its condition-service), and its screen's one html render shows him his clock. SelfService's
// clock is checked on PeopleSelfService's render; the rules are Mantle's Attendance; access is PeopleAccessLater's (the self-service
// clock, Time import HR's).
// Run: ./moq test mr-boss --spec PeopleAttendance
const lib = ec.resource.script("component://mr-boss/test/People/PeopleSpecLib.js")
const links = ec.resource.script("component://mr-boss/test/LinksLib.js")
const {ids, users, asUser, system, invoke, page} = lib
const A = "mantle.humanres.AttendanceServices."
const REASON = "Forgot to clock out at the till"
const DAY = "mantle.humanres.attendance.AttendanceDay"
const state = {}
// The manager's own employment is for a time that has not ended
function withManagerEmployed(work) {
    const employment = thruDate =>
        system(() =>
            ec.entity
                .find("mantle.party.PartyRelationship")
                .condition("relationshipTypeEnumId", "PrtEmployee")
                .condition("fromPartyId", asUser(users.manager, () => ec.user.userAccount.partyId))
                .updateAll({thruDate})
        )
    employment(new Date(Date.now() + 90 * 86400000))
    try {
        return work()
    } finally {
        employment(null)
    }
}

spec({
    stepwise: true,
    setupSpec() {
        login("john.doe")
        // HR reads a door file of Retail: Tomas in on a Monday with no out, and a worker People does not know
        state.preview = asUser(users.hr, () =>
            system(() =>
                invoke(A + "preview#Import", {
                    organizationPartyId: ids.organizationId,
                    importText:
                        "worker,time,direction,id\n" +
                        "tomas.lindqvist@biziwork.example,2026-10-05 08:02,in,DOOR-1\n" +
                        "nobody@biziwork.example,2026-10-05 08:10,in,DOOR-2\n",
                    fileName: "shop-door.csv",
                    sourceSystem: "Shop door",
                    timeZone: "America/Chicago",
                    workerIdKind: "workEmail"
                })
            )
        )
        state.imported = asUser(users.hr, () =>
            system(() => invoke(A + "import#Records", {attendanceImportId: state.preview.attendanceImportId}))
        )
        state.dayId = system(
            () =>
                Array.from(
                    ec.entity
                        .find("mantle.humanres.attendance.AttendanceDay")
                        .condition({partyRelationshipId: ids.employmentId, attendanceDay: "2026-10-05"})
                        .list()
                )[0]?.attendanceDayId
        )
        // Tomas asks to correct it, through Mantle's own checks (the screen's transition is the time area's grant)
        state.asked = asUser(users.employee, () =>
            system(() =>
                invoke(A + "request#Correction", {
                    attendanceDayId: state.dayId,
                    fromTime: "08:00",
                    thruTime: "16:30",
                    reason: REASON
                })
            )
        )
    },
    cleanupSpec() {
        ec.message.clearErrors()
        login("john.doe")
    }
})

feature(
    "Attendance as the manager: Tomas's day open with its punch as it came, what is missing, his correction and Approve; she approves it from Approvals",
    {
        when() {
            const rendered = withManagerEmployed(() =>
                asUser(users.manager, () => page("Time/Attendance", {attendanceDayId: state.dayId}))
            )
            // HR sees the day and does not decide it: Approve selected tells why not, in words
            const {recordRevision} = withManagerEmployed(() =>
                asUser(users.manager, () => system(() => invoke(A + "find#Attendance", {toDecide: true})))
            ).days.find(day => day.attendanceCorrectionId === state.asked.attendanceCorrectionId)
            const toldHr = asUser(users.hr, () => {
                ec.message.clearAll()
                page("Time/Attendance/approveSelected", {selectedIds: state.asked.attendanceCorrectionId + "@" + recordRevision})
                const told = Array.from(ec.message.messageInfos || []).map(info => String(info.message))
                ec.message.clearAll()
                return told
            })
            const notice = system(
                () =>
                    Array.from(
                        ec.entity
                            .find("moqui.security.user.NotificationMessage")
                            .condition({topic: "PeopleAttendanceApproval", recordId: state.asked.attendanceCorrectionId})
                            .list()
                    )[0]
            )
            const approved = asUser(users.manager, () =>
                system(() =>
                    invoke("org.moqui.ui.NotificationServices.approve#NotificationMessage", {
                        notificationMessageId: notice?.notificationMessageId
                    })
                )
            )
            const day = asUser(users.employee, () => system(() => invoke(A + "get#Day", {attendanceDayId: state.dayId})))
            return {rendered, toldHr, notice, approved, day}
        },
        then({rendered, toldHr, notice, approved, day}) {
            state.imported.importedCount == 1 && state.imported.errorCount == 1
            state.asked.statusId == "AcsRequested"
            rendered.status == 200 && rendered.errors.length == 0
            rendered.output.includes("Tomas Lindqvist: Mon 2026-10-05")
            rendered.output.includes("Correct a missed day")
            rendered.output.includes("Missing out-punch") &&
                rendered.output.includes("Shop door") &&
                rendered.output.includes("DOOR-1")
            rendered.output.includes(REASON) && rendered.output.includes("Approve") && rendered.output.includes("Refuse")
            toldHr.length == 1 && toldHr[0].startsWith("0 corrections approved; not approved: ")
            !toldHr[0].includes("changed since")
            !/server's log|Error|[A-Z]_[A-Z]+:/.test(toldHr[0])
            // Close goes back to the list, and not to the day again
            const closes = Array.from(rendered.output.matchAll(/<(?:a|m-link|q-btn)\b[^>]*href="([^"]*)"[^>]*>(?:(?!<\/(?:a|m-link|q-btn)>)[^])*?Close/g), found => found[1])
            closes.length > 0 && closes.every(href => !href.includes("attendanceDayId"))
            // the notice names the person and the day, never the reason
            String(notice.titleText).includes("Tomas Lindqvist on 2026-10-05") && !String(notice.titleText).includes(REASON)
            !String(notice.messageJson).includes(REASON)
            day.day.statusId == "AdsCorrected" && day.day.workedText == "8:30" && day.punches.length == 1
        }
    }
)

feature("corrections are approved as the approver's list showed them: one asked anew since is refused, the others selected are approved", {
    when() {
        const asEmployee = (service, parameters) => asUser(users.employee, () => system(() => invoke(A + service, parameters)))
        const imported = asUser(users.hr, () =>
            system(() => {
                const {attendanceImportId} = invoke(A + "preview#Import", {
                    organizationPartyId: ids.organizationId,
                    importText:
                        "worker,time,direction,id\n" +
                        "tomas.lindqvist@biziwork.example,2026-10-06 08:02,in,DOOR-3\n" +
                        "tomas.lindqvist@biziwork.example,2026-10-07 08:02,in,DOOR-4\n",
                    fileName: "shop-door-2.csv",
                    sourceSystem: "Shop door",
                    timeZone: "America/Chicago",
                    workerIdKind: "workEmail"
                })
                return invoke(A + "import#Records", {attendanceImportId})
            })
        )
        const ask = (attendanceDate, thruTime) => {
            const {attendanceDayId} = system(() =>
                ec.entity.find(DAY).condition({partyRelationshipId: ids.employmentId, attendanceDay: attendanceDate}).one()
            )
            const {attendanceCorrectionId} = asEmployee("request#Correction", {attendanceDayId, fromTime: "08:00", thruTime, reason: REASON})
            return {attendanceDayId, attendanceCorrectionId}
        }
        const status = attendanceDayId => system(() => ec.entity.find(DAY).condition({attendanceDayId}).one()).statusId
        const asked = [ask("2026-10-06", "12:00"), ask("2026-10-07", "16:30")]
        return withManagerEmployed(() => {
            const listed = () =>
                asUser(users.manager, () => system(() => invoke(A + "find#Attendance", {toDecide: true}))).days
            const approveListed = days =>
                asUser(users.manager, () =>
                    links.told("apps/People/Time/Attendance/approveSelected", {selectedIds: days.map(day => day.attendanceCorrectionId + "@" + day.recordRevision).join(",")})
                )
            const before = listed()
            asEmployee("decide#Correction", {attendanceCorrectionId: asked[0].attendanceCorrectionId, decision: "withdraw"})
            ask("2026-10-06", "23:00")
            const messages = approveListed(before)
            const together = asked.map(row => status(row.attendanceDayId))
            // looked at again, it is approved as it is now
            approveListed(listed())
            return {imported, count: before.length, messages, together, last: status(asked[0].attendanceDayId)}
        })
    },
    then({imported, count, messages, together, last}) {
        imported.importedCount == 2 && count == 2
        messages == ["1 correction approved; not approved: Tomas Lindqvist 2026-10-06: This correction changed since it was read; open it again"]
        together == ["AdsCorrectionAsked", "AdsCorrected"]
        last == "AdsCorrected"
    }
})

feature("Time import as HR shows the rows that were not imported and why; Admin's Imports lists the run with People's place", {
    when() {
        const rendered = asUser(users.hr, () =>
            page("Time/TimeImport", {attendanceImportId: state.preview.attendanceImportId, outcome: "problems"}, "html")
        )
        const listed = system(() => invoke("org.moqui.admin.DataTransferServices.find#ImportRuns", {}))
        return {rendered, listed}
    },
    then({rendered, listed}) {
        rendered.status == 200 && rendered.errors.length == 0
        rendered.output.includes("shop-door.csv: Biziwork Retail") && rendered.output.includes("Shop door")
        rendered.output.includes("nobody@biziwork.example") && rendered.output.includes("No person is nobody@biziwork.example")
        !rendered.output.includes("DOOR-1")
        const run = Array.from(listed.transferList || []).find(found => found.runId === state.preview.attendanceImportId)
        run.targetId == ids.timeImportTargetId && run.ownerApp == "People" && run.ownerRoute == "peopleTimeImport"
        run.appliedCount == 1 && run.errorCount == 1 && run.ownerParameters.attendanceImportId == state.preview.attendanceImportId
    }
})

// the quick create kinds the user's shell offers from Commons
const clockInOffered = username =>
    asUser(username, () => {
        const shell = JSON.parse(
            ec.screen.makeTest().rootScreen("component://webroot/screen/webroot.xml").render("shellData", {}, null).output
        )
        const commons = Array.from(shell.apps || []).find(app => app.name === "Commons")
        return Array.from(commons?.providers?.quickCreate || []).some(
            entry => entry.kind === "peopleClockIn" && String(entry.url).includes("People/Time/Clock")
        )
    })

feature(
    "the Clock in quick create: offered to the employee who clocks, not to a People user who does not; its screen shows his clock",
    {
        when() {
            const offered = clockInOffered(users.employee)
            // the reader's employment does not clock (no setting, and Retail's default is off): no Clock in in their + menu
            const notOffered = clockInOffered(users.reader)
            const rendered = asUser(users.employee, () => page("Time/Clock", {}, "html"))
            const reader = asUser(users.reader, () => system(() => invoke(A + "get#MyClock", {})))
            // the app bar's "clocked in" chip (Big-Reviews1 6.3, A1-7): his own while he is in, gone when he is out; none for the
            // reader, who does not clock
            const chip = user =>
                asUser(user, () => system(() => invoke("ironstone.people.ContextServices.get#ClockIndicator", {})))
            const wasIn = asUser(users.employee, () => system(() => invoke(A + "get#MyClock", {}))).employments.some(
                row => row.clockedIn
            )
            const punch = direction =>
                asUser(users.employee, () => system(() => invoke(A + "record#Punch", {directionEnumId: direction})))
            if (wasIn) punch("AtdOut")
            punch("AtdIn")
            const inChip = chip(users.employee)
            punch("AtdOut")
            const outChip = chip(users.employee)
            if (wasIn) punch("AtdIn")
            return {offered, notOffered, rendered, reader, inChip, outChip, readerChip: chip(users.reader)}
        },
        then({offered, notOffered, rendered, reader, inChip, outChip, readerChip}) {
            inChip.indicators.map(row => [row.key, row.url]) == [["peopleClock", "/qapps/Commons/People/SelfService"]]
            inChip.indicators[0].label.startsWith("In since ")
            outChip.indicators == []
            readerChip.indicators == []
            offered && !notOffered
            rendered.status == 200 && rendered.errors.length == 0
            rendered.output.includes("Clocked") && rendered.output.includes("Clock")
            !rendered.output.includes("Clocking is not on")
            // a People user whose employment has no clocking has no clock to show
            reader.clocking == false
        }
    }
)
