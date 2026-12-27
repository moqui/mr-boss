// Commons Calendar/Schedules and Schedules/ResourceDetail (screen/Commons/Calendar/Schedules.xml and Schedules.qvue,
// ResourceDetail.xml, service/ironstone/commons/ScheduleServices.xml; impl-drawers-commons.md M7, design-drawers-commons.md §7): the
// meeting rooms and equipment john.doe may book, on the calendar demo (data/demo/12CalendarChatAndConsent.xml, loaded again here). The
// resources with their policy (Bob Developer approves the Board room and the video kit) and the type, text and seats filters, not the
// manufacturing equipment; the bookings of a week with their status; a booking made at once, one waiting for approval, a clash
// refused with no event left behind, a booking cancelled with the event made for it; ResourceDetail with its policy, the user's
// bookings and Book. Joe Developer may not cancel john.doe's booking. "Scheduling admin" is john.doe's, not Joe's (impl-maintenance
// P16). An event in a calendar john.doe edits shows its title with Cancel; in one he only sees, Busy and no Cancel (F357 review R2).
// Run: ./moq test mr-boss --spec Schedules
const webroot = "component://webroot/screen/webroot.xml"
const commons = "component://mr-boss/screen/Commons.xml"
let D

function call_(name, parameters, method, root) {
    const str = ec.screen.makeTest().rootScreen(root || commons).render(name, parameters || {}, method || null)
    let json = null
    try { json = JSON.parse(str.output) } catch (err) { json = null }
    ec.message.clearErrors()
    return { status: str.status, errors: str.errorMessages.join(" | "), json: json || {}, output: String(str.output || "") }
}
const get = (name, parameters) => call_(`Calendar/Schedules/${name}`, parameters, null)
const post = (name, parameters) => call_(`Calendar/Schedules/${name}`, parameters, "post")
function render(path, parameters) {
    const str = ec.screen.makeTest().rootScreen(webroot).renderMode("qvt").withStaticData().render(path, Object.assign({ lastStandalone: "true" }, parameters || {}), null)
    const output = String(str.output || "")
    ec.message.clearErrors()
    return { status: str.status, errors: str.errorMessages.join(" | "), output, broken: /Error rendering|Exception in render/.test(output) }
}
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
const keys = "room|BOSS_DEMO_ROOM_MAPLE,room|BOSS_DEMO_ROOM_BOARD,equipment|BOSS_DEMO_PROJECTOR,equipment|BOSS_DEMO_VC_KIT"
const of = (answer, key) => (answer.json.bookingList || []).filter((booking) => booking.resourceKey === key)
const made = {}

spec({
    setupSpec() {
        login("john.doe")
        sys(() => call("ironstone.commons.CalendarDemoServices.load#CalendarDemo", {}))
        D = ec.l10n.format(ec.user.nowTimestamp, "yyyy-MM-dd")
    },
    cleanup() { login("john.doe") },
})

feature("the bookable rooms and equipment with their policies; the type, text and seats filters; no manufacturing equipment", {
    when() {
        // a room or piece of equipment is listed only when bookable is Y; type alone does not make it bookable, and a closed room stays out
        sys(() => {
            const store = (entityName, fields) => {
                const row = ec.entity.makeValue(entityName)
                row.setFields(fields, true, null, null)
                row.createOrUpdate()
            }
            store("mantle.facility.Facility", { facilityId: "BOSS_TEST_ROOM_PLAIN", facilityTypeEnumId: "FcTpRoom", facilityName: "Storeroom", ownerPartyId: "ORG_ZIZI_SERVICES" })
            store("mantle.facility.Facility", { facilityId: "BOSS_TEST_ROOM_CLOSED", facilityTypeEnumId: "FcTpRoom", facilityName: "Old room", bookable: "Y",
                closedDate: ec.user.nowTimestamp, ownerPartyId: "ORG_ZIZI_SERVICES" })
            store("mantle.product.asset.Asset", { assetId: "BOSS_TEST_EQUIP_PLAIN", assetTypeEnumId: "AstTpEquipment", classEnumId: "AsClsComputerHard",
                assetName: "Spare monitor", ownerPartyId: "ORG_ZIZI_SERVICES" })
        })
        // from the webroot, as the shell asks it, so that the admin link's //Maintenance path resolves
        const everything = call_("apps/Commons/Calendar/Schedules/resources", {}, null, webroot)
        const rooms = get("resources", { type: "room" })
        const kit = get("resources", { text: "video" })
        // seats at least 10: the Board room (16) and not Maple (8) or a room without a capacity; equipment is not narrowed
        const seats = get("resources", { minCapacity: "10" })
        // "Scheduling admin" (impl-maintenance P16): Maintenance's Scheduling for john.doe, who has it; none for Joe Developer
        const joeAdminUrl = as("joe.developer", () => get("resources")).json.adminUrl ?? null
        const list = everything.json.resourceList || []
        // the terminal's search is the same
        const terminal = ec.screen.makeTest().rootScreen(commons).renderMode("tui").render("Calendar/SchedulesTui", { lastStandalone: "-2", text: "video", minCapacity: "10" }, null)
        ec.message.clearErrors()
        const options = get("resourceOptions", { term: "board" }).json
        return { terminal: String(terminal.output || ""), options, everything, joeAdminUrl, list, rooms: rooms.json.resourceList || [], kit: kit.json.resourceList || [], seats: seats.json.resourceList || [],
            board: list.find((item) => item.key === "room|BOSS_DEMO_ROOM_BOARD") || {}, maple: list.find((item) => item.key === "room|BOSS_DEMO_ROOM_MAPLE") || {} }
    },
    then({ terminal, options, everything, joeAdminUrl, list, rooms, kit, seats, board, maple }) {
        everything.status == 200
        everything.json.adminUrl == "/apps/Maintenance/Scheduling/Resources"
        joeAdminUrl == null
        everything.json.timeZone == "US/Central"
        list.some((item) => item.key === "equipment|BOSS_DEMO_PROJECTOR")
        !list.some((item) => item.resourceId === "EQUIP_AB4_1")
        !list.some((item) => item.resourceId === "BOSS_TEST_ROOM_PLAIN" || item.resourceId === "BOSS_TEST_ROOM_CLOSED" || item.resourceId === "BOSS_TEST_EQUIP_PLAIN")
        board.requiresApproval
        board.approverNames == ["Bob Developer"]
        board.site == "Main office"
        board.url == "/qapps/Commons/Calendar/Schedules/ResourceDetail?resourceType=room&resourceId=BOSS_DEMO_ROOM_BOARD"
        Number(board.capacity) == 16
        !maple.requiresApproval
        maple.policyText.startsWith("Booked at once")
        Number(maple.capacity) == 8
        rooms.every((item) => item.resourceType === "room")
        kit.map((item) => item.resourceId) == ["BOSS_DEMO_VC_KIT"]
        Number(kit[0].capacity) == 1
        seats.filter((item) => item.resourceType === "room").map((item) => item.resourceId) == ["BOSS_DEMO_ROOM_BOARD"]
        seats.some((item) => item.key === "equipment|BOSS_DEMO_PROJECTOR")
        terminal.includes("Video") && !terminal.includes("Board room")
        options.map((option) => option.value) == ["room|BOSS_DEMO_ROOM_BOARD"]
        options[0].label == "Board room · needs approval"
        options[0].policyText == board.policyText
    },
})

feature("a room or piece of equipment past the first 200 by name is found by its name and its site, and opens", {
    when() {
        const run = (statement) => ec.entity.runSqlStatement("transactional", statement, 1)
        const began = ec.transaction.begin(null)
        try {
            return sys(() => {
                run(`INSERT INTO facility (facility_id, facility_type_enum_id, facility_name, bookable, owner_party_id, last_updated_stamp)
                    SELECT 'BOSS_TEST_RM_' || i, 'FcTpRoom', '000 room ' || i, 'Y', 'ORG_ZIZI_SERVICES', now() FROM generate_series(1, 200) i`)
                run(`INSERT INTO facility (facility_id, facility_type_enum_id, facility_name, owner_party_id, last_updated_stamp)
                    VALUES ('BOSS_TEST_ANNEX', 'FcTpBuilding', 'Harbor annex', 'ORG_ZIZI_SERVICES', now())`)
                run(`INSERT INTO facility (facility_id, facility_type_enum_id, facility_name, bookable, capacity, parent_facility_id, owner_party_id, last_updated_stamp)
                    VALUES ('BOSS_TEST_RM_LATE', 'FcTpRoom', 'Zenith room', 'Y', 40, 'BOSS_TEST_ANNEX', 'ORG_ZIZI_SERVICES', now())`)
                run(`INSERT INTO asset (asset_id, asset_type_enum_id, class_enum_id, asset_name, bookable, owner_party_id, last_updated_stamp)
                    SELECT 'BOSS_TEST_EQ_' || i, 'AstTpEquipment', 'AsClsComputerHard', '000 kit ' || i, 'Y', 'ORG_ZIZI_SERVICES', now()
                    FROM generate_series(1, 200) i`)
                run(`INSERT INTO asset (asset_id, asset_type_enum_id, class_enum_id, asset_name, bookable, facility_id, owner_party_id, last_updated_stamp)
                    VALUES ('BOSS_TEST_EQ_LATE', 'AstTpEquipment', 'AsClsComputerHard', 'Zoom kit', 'Y', 'BOSS_TEST_ANNEX', 'ORG_ZIZI_SERVICES', now())`)
                const found = (parameters) => Array.from(call("ironstone.commons.ScheduleServices.get#Resources", parameters).resourceList || []).map((item) => item.resourceId)
                return { byName: found({ text: "zenith" }), bySite: found({ text: "harbor annex" }), both: found({ text: "zoom kit harbor" }),
                    seats: found({ resourceType: "room", minCapacity: 40 }),
                    detail: call("ironstone.commons.ScheduleServices.get#ResourceDetail", { resourceType: "equipment", resourceId: "BOSS_TEST_EQ_LATE" }).found }
            })
        } finally { ec.transaction.rollback(began, "Schedules spec: the rows past the limit", null) }
    },
    then({ byName, bySite, both, seats, detail }) {
        byName == ["BOSS_TEST_RM_LATE"]
        bySite == ["BOSS_TEST_RM_LATE", "BOSS_TEST_EQ_LATE"]
        both == ["BOSS_TEST_EQ_LATE"]
        seats == ["BOSS_TEST_RM_LATE"]
        detail
    },
})

feature("the bookings of the week: the sync, the planning and Bob's interview (busy) in Maple; the workshop waiting for the Board room, its projector booked", {
    when() {
        const week = get("bookings", { start: D, end: day(6), keys })
        return { week, maple: of(week, "room|BOSS_DEMO_ROOM_MAPLE"), board: of(week, "room|BOSS_DEMO_ROOM_BOARD"), projector: of(week, "equipment|BOSS_DEMO_PROJECTOR") }
    },
    then({ week, maple, board, projector }) {
        week.status == 200
        maple.some((booking) => booking.workEffortId === "BOSS_DEMO_EV_SYNC" && booking.start === D + " 10:00" && booking.mine)
        maple.some((booking) => booking.workEffortId === "BOSS_DEMO_EV_PLANNING" && booking.title === "Release planning" && !booking.mine)
        maple.find((booking) => booking.workEffortId === "BOSS_DEMO_EV_INTERVIEW").title == "Busy"
        board.length == 1
        board[0].workEffortId == "BOSS_DEMO_EV_WORKSHOP"
        board[0].statusLabel == "Pending approval"
        board[0].statusColor == "warning"
        board[0].canCancel
        projector[0].bookingStatusId == "WeaaAssigned"
    },
})

// impl-maintenance F357 review R2: Cancel is offered where cancel#MyBooking succeeds, and never on an item titled Busy
feature("Bob's interview in a calendar john.doe edits shows its title with Cancel; put there only to be seen it stays Busy with none", {
    when() {
        const link = { calendarId: "BOSS_DEMO_CAL_JD", workEffortId: "BOSS_DEMO_EV_INTERVIEW" }
        const interview = () => of(get("bookings", { start: D, end: day(6), keys }), "room|BOSS_DEMO_ROOM_MAPLE")
            .find((booking) => booking.workEffortId === "BOSS_DEMO_EV_INTERVIEW")
        sys(() => ec.entity.makeValue("mantle.work.calendar.CalendarWorkEffort").setAll(Object.assign({ viewOnly: "Y" }, link)).create())
        const seenOnly = interview()
        sys(() => ec.entity.find("mantle.work.calendar.CalendarWorkEffort").condition(link).one().set("viewOnly", "N").update())
        const editable = interview()
        sys(() => ec.entity.find("mantle.work.calendar.CalendarWorkEffort").condition(link).deleteAll())
        return { seenOnly, editable }
    },
    then({ seenOnly, editable }) {
        seenOnly.title == "Busy"
        !seenOnly.canCancel
        editable.canCancel
        editable.title != "Busy"
        editable.organizerName != null
        editable.url == "/qapps/Commons/Calendar/EventDetail?workEffortId=BOSS_DEMO_EV_INTERVIEW"
    },
})

feature("booking: Maple at once, the Board room and the video kit waiting for Bob, a clash refused and no event left; cancel takes the event made for it", {
    when() {
        const maple = post("bookSlot", { resource: "room|BOSS_DEMO_ROOM_MAPLE", date: day(4), from: "13:00", to: "14:00", purpose: "BOSS_TEST supplier call" })
        made.maple = maple.json.workEffortId
        const board = post("bookSlot", { resourceType: "room", resourceId: "BOSS_DEMO_ROOM_BOARD", start: day(4) + " 15:00", end: day(4) + " 16:00", notes: "Quarterly review" })
        const kit = post("bookSlot", { resource: "equipment|BOSS_DEMO_VC_KIT", date: day(4), from: "15:00", to: "16:00", purpose: "BOSS_TEST remote review" })
        const before = all("mantle.work.effort.WorkEffort", { workEffortName: "BOSS_TEST clash booking" }).length
        const clash = post("bookSlot", { resource: "room|BOSS_DEMO_ROOM_MAPLE", date: D, from: "10:00", to: "10:30", purpose: "BOSS_TEST clash booking" })
        const after = all("mantle.work.effort.WorkEffort", { workEffortName: "BOSS_TEST clash booking" }).length
        const event = one("mantle.work.effort.WorkEffort", { workEffortId: made.maple }) || {}
        const cancel = post("cancelBooking", { workEffortId: made.maple, resourceType: "room", resourceId: "BOSS_DEMO_ROOM_MAPLE" })
        const workshop = post("cancelBooking", { workEffortId: "BOSS_DEMO_EV_WORKSHOP", resourceType: "equipment",
            resourceId: "BOSS_DEMO_PROJECTOR", workEffortAssetAssignId: "BOSS_DEMO_EV_PROJECTOR" })
        return { maple, board, kit, clash, before, after, event, cancel, workshop,
            mapleRow: one("mantle.work.effort.WorkEffortFacility", { workEffortId: made.maple, facilityId: "BOSS_DEMO_ROOM_MAPLE" }),
            boardRow: one("mantle.work.effort.WorkEffortFacility", { workEffortId: board.json.workEffortId, facilityId: "BOSS_DEMO_ROOM_BOARD" }) || {},
            inCalendar: one("mantle.work.calendar.CalendarWorkEffort", { calendarId: "BOSS_DEMO_CAL_JD", workEffortId: made.maple }),
            cancelledEvent: one("mantle.work.effort.WorkEffort", { workEffortId: made.maple }), workshopEvent: one("mantle.work.effort.WorkEffort", { workEffortId: "BOSS_DEMO_EV_WORKSHOP" }) }
    },
    then({ maple, board, kit, clash, before, after, event, cancel, workshop, mapleRow, boardRow, inCalendar, cancelledEvent, workshopEvent }) {
        maple.errors == ""
        maple.json.statusId == "WefAssigned"
        !maple.json.requiresApproval
        event.workEffortName == "BOSS_TEST supplier call"
        event.sourceReferenceId == "BossBooking"
        inCalendar != null
        board.json.requiresApproval
        board.json.statusId == "WefRequested"
        boardRow.comments == "Quarterly review"
        kit.json.statusId == "WeaaRequested"
        clash.errors.includes("is booked then")
        after == before
        cancel.errors == ""
        cancel.json.eventCancelled
        mapleRow == null
        cancelledEvent.statusId == "WeCancelled"
        // the workshop has the Board room still: its event stays
        workshop.errors == ""
        !workshop.json.eventCancelled
        workshopEvent.statusId != "WeCancelled"
    },
})

feature("ResourceDetail: what the Board room is, its policy, john.doe's booking of it and Book; a bad id is not available", {
    when() {
        const board = render("apps/Commons/Calendar/Schedules/ResourceDetail", { resourceType: "room", resourceId: "BOSS_DEMO_ROOM_BOARD" })
        const bad = render("apps/Commons/Calendar/Schedules/ResourceDetail", { resourceType: "room", resourceId: "BOSS_DEMO_PROJECTOR" })
        const detail = sys(() => call("ironstone.commons.ScheduleServices.get#ResourceDetail", { resourceType: "room", resourceId: "BOSS_DEMO_ROOM_BOARD" }))
        const booked = call_("Calendar/Schedules/ResourceDetail/book", { resourceType: "equipment", resourceId: "BOSS_DEMO_PROJECTOR", date: day(5), from: "09:00",
            to: "10:00", purpose: "BOSS_TEST projector" }, "post")
        return { board, bad, detail, booked, projectorEvent: all("mantle.work.effort.WorkEffort", { workEffortName: "BOSS_TEST projector" })[0] || {} }
    },
    then({ board, bad, detail, booked, projectorEvent }) {
        board.status == 200
        !board.broken
        board.output.includes("Board room")
        board.output.includes("A booking waits for approval by Bob Developer")
        board.output.includes("Client workshop: Acme rollout")
        // See its week is a screen link to Schedules' week of rooms, not a literal /qapps URL
        // (the record's back link is a link to Schedules too, so the week's is found by its view)
        const weekLink = /<[^<>]*href="[^"?]*\/Calendar\/Schedules\?[^"]*view=week[^"]*"[^<>]*>/
        const week = (board.output.replace(/&amp;/g, "&").match(weekLink) || [""])[0]
        week.includes("type=room") && !week.includes("/qapps/")
        bad.output.includes("is not a room or equipment to book")
        detail.found
        detail.myBookingList.some((booking) => booking.workEffortId === "BOSS_DEMO_EV_WORKSHOP")
        detail.facts.some((fact) => fact.label === "Where" && fact.value === "Main office")
        detail.facts.some((fact) => fact.label === "Capacity" && String(fact.value).includes("16"))
        Number(detail.resource.capacity) == 16
        booked.errors == ""
        projectorEvent.sourceReferenceId == "BossBooking"
    },
})

feature("Schedules renders in qvue; Joe Developer may not cancel john.doe's booking, and Bob's own bookings of the Board room need no approval", {
    when() {
        const qvue = ec.screen.makeTest().rootScreen(commons).renderMode("qvue").render("Calendar/Schedules", { lastStandalone: "-2" }, null)
        const joe = as("joe.developer", () => post("cancelBooking", { workEffortId: "BOSS_DEMO_EV_WORKSHOP", resourceType: "room", resourceId: "BOSS_DEMO_ROOM_BOARD" }))
        const bob = as("bob.developer", () => post("bookSlot", { resource: "room|BOSS_DEMO_ROOM_BOARD", date: day(5), from: "14:00", to: "15:00", purpose: "BOSS_TEST Bob's review" }))
        return { qvue: String(qvue.output || ""), joe, bob, board: one("mantle.work.effort.WorkEffortFacility", { workEffortId: "BOSS_DEMO_EV_WORKSHOP", facilityId: "BOSS_DEMO_ROOM_BOARD" }) }
    },
    then({ qvue, joe, bob, board }) {
        qvue.includes("module.exports")
        joe.errors.includes("not found")
        board != null
        bob.errors == ""
        bob.json.statusId == "WefAssigned"
    },
})

// SEC-BAP-104: another organization's equipment is not listed or booked, manufacturing equipment not listed; the user's
// organization's equipment is booked (the video kit above)
feature("another organization's equipment is not listed or booked, and manufacturing equipment not listed or booked from Commons", {
    when() {
        const projector = one("mantle.product.asset.Asset", { assetId: "BOSS_DEMO_PROJECTOR" })
        sys(() => {
            for (const [assetId, ownerPartyId, classEnumId] of [["BOSS_TEST_OTHER_KIT", "ORG_ACME", "AsClsComputerHard"],
                    ["BOSS_TEST_MFG_KIT", projector.ownerPartyId, "AsClsMfgEquip"]]) {
                if (ec.entity.find("mantle.product.asset.Asset").condition("assetId", assetId).one() != null) continue
                ec.service.sync().name("create#mantle.product.asset.Asset").parameters({ assetId, assetTypeEnumId: "AstTpEquipment", classEnumId,
                    assetName: "BOSS_TEST " + assetId, ownerPartyId, bookable: "Y" }).call()
            }
        })
        const list = (get("resources", { type: "equipment" }).json.resourceList || []).map((item) => item.key)
        const other = post("bookSlot", { resource: "equipment|BOSS_TEST_OTHER_KIT", date: day(6), from: "09:00", to: "10:00", purpose: "BOSS_TEST other kit" })
        // from Commons' Schedules, manufacturing equipment is not booked either (listedOnly); Maintenance's calendar books it
        const mfg = post("bookSlot", { resource: "equipment|BOSS_TEST_MFG_KIT", date: day(6), from: "09:00", to: "10:00", purpose: "BOSS_TEST mfg kit" })
        return { list, other, mfg }
    },
    then({ list, other, mfg }) {
        mfg.errors.includes("is not a room or equipment to book")
        list.includes("equipment|BOSS_DEMO_PROJECTOR")
        // manufacturing equipment stays out of the list (Manufacturing schedules it); Maintenance books it under its policy
        !list.includes("equipment|BOSS_TEST_OTHER_KIT") && !list.includes("equipment|BOSS_TEST_MFG_KIT")
        other.errors.includes("is not a room or equipment to book")
    },
})
