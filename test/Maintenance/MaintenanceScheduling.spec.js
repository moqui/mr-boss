// Maintenance scheduling in BOSS (impl-maintenance P15; design-maintenance §7.1, Resources, ResourcePolicyDetail, Blackouts):
// Resources' one qvt render (Room 101 managed and approved by the resource approver, Room 103 not managed, Bookability),
// ResourcePolicyDetail's one (Room 101's policy, approver and availability), Blackouts' one (the carpet replacement over Room 101,
// Plan blackout), EquipmentDetail's Schedule tab's and FacilityDetail's Schedules tab's under Maintenance; and Admin's lifecycle
// participant listing the resources a leaver approves, handed over through store#ResourceApprover. The rules are Mantle's
// ResourceBookingPolicy; the "usable when" is the acceptance MaintenanceResourcePolicyWalk. P16: BookingRequests' one qvt render for
// Room 101's approver (the shift handover waiting, its purpose not shared, Approve and the bulk decision) and ResourceCalendarTui's
// (the terminal twin of ResourceCalendar, whose .qvue is Commons' Schedules component); the decisions are Mantle's
// ResourceBookingDecisions and the booking walk the acceptance MaintenanceBookingWalk.
// Run: ./moq test mr-boss --spec MaintenanceScheduling
const lib = ec.resource.script("component://mr-boss/test/Maintenance/MaintenanceSpecLib.js")
const {ids, users, asUser, invoke, page} = lib

spec({
    setupSpec() {
        login("john.doe")
    },
    cleanupSpec() {
        ec.message.clearErrors()
        login("john.doe")
    }
})

feature("Resources, a resource's policy and Blackouts render for the resource administrator with the demo's rooms and blackout", {
    when() {
        return asUser(users.resources, () => ({
            resources: page("Scheduling/Resources", {facilityId: ids.floorId}),
            policy: page("Scheduling/ResourcePolicyDetail", {facilityId: ids.managedRoomId}),
            blackouts: page("Scheduling/Blackouts", {show: "all"})
        }))
    },
    then({resources, policy, blackouts}) {
        resources.errors.length == 0
        resources.output.includes("Room 101 Huddle")
        resources.output.includes("Managed: approved by Maintenance Resource approver, at most 2 hours, up to 90 days ahead")
        resources.output.includes("Room 103 Focus")
        resources.output.includes("Not managed: booked at once")
        resources.output.includes("Bookability")
        policy.errors.length == 0
        policy.output.includes("Save policy")
        policy.output.includes("Add approver")
        policy.output.includes("Maintenance Resource approver")
        policy.output.includes("Availability in the next two weeks")
        blackouts.errors.length == 0
        blackouts.output.includes("Plan blackout")
        blackouts.output.includes("Carpet replacement on floor 1")
        blackouts.output.includes("Closed (blackout)")
    }
})

feature("EquipmentDetail's Schedule and FacilityDetail's Schedules show a resource's policy and availability under Maintenance", {
    when() {
        return asUser(users.supervisor, () => ({
            equipment: page("Equipment/EquipmentDetail/Schedule", {assetId: ids.compressorId, lastStandalone: "true"}),
            facility: page("Facilities/FacilityDetail/Schedules", {facilityId: ids.managedRoomId, lastStandalone: "true"})
        }))
    },
    then({equipment, facility}) {
        equipment.errors.length == 0
        equipment.output.includes("Availability in the next two weeks")
        equipment.output.includes("Not managed")
        facility.errors.length == 0
        facility.output.includes("Managed: approved by")
    }
})

feature(
    "BookingRequests renders for Room 101's approver with the shift handover waiting; the calendar's terminal twin lists its day",
    {
        when() {
            return asUser(users.booking, () => ({
                // from the demo's week, so the handover (Nov 18, 2026) is listed after its day has passed too, through its day:
                // the thru day is in the period
                requests: page("Scheduling/BookingRequests", {bookingDate_from: "2026-11-12", bookingDate_thru: "2026-11-18"}),
                calendar: page("Scheduling/ResourceCalendarTui", {date: "2026-11-17"})
            }))
        },
        then({requests, calendar}) {
            requests.errors.length == 0
            requests.output.includes("Room 101 Huddle")
            requests.output.includes("Maintenance Technician")
            requests.output.includes("Six of us, and the screen for the dashboards")
            requests.output.includes("Approve")
            requests.output.includes("Decide selected")
            // the approver may not open the meeting itself: its purpose is not shown
            requests.output.includes("Not shared with you")
            !requests.output.includes("Shift handover")
            calendar.errors.length == 0
            calendar.output.includes("Room 101 Huddle")
            calendar.output.includes("Blocked")
            calendar.output.includes("Not available: closed (blackout)")
            // the vendor walkthrough the approver may not open is Busy
            calendar.output.includes("Busy")
            !calendar.output.includes("HVAC vendor walkthrough")
        }
    }
)

feature("ResourceCalendar finds a room past its first 100 by name, site and seats, and lets it be booked; Book's picker offers it", {
    when() {
        const answer = (name, parameters) => asUser(users.resources, () => page("Scheduling/ResourceCalendar/" + name, parameters))
        const key = "room|" + ids.managedRoomId
        // a key that is no resource of the calendar is left out of the bookings, and refused as one to book
        const bookings = JSON.parse(answer("bookings", {start: "2026-11-17", end: "2026-11-17", keys: key + ",room|" + ids.floorId}).output)
        const refused = answer("bookSlot", {resource: "room|" + ids.floorId, date: "2026-11-17", from: "09:00", to: "10:00"}).errors
        const found = asUser(users.resources, () => {
            const began = ec.transaction.begin(null)
            const wasDisabled = ec.artifactExecution.disableAuthz()
            try {
                const run = statement => ec.entity.runSqlStatement("transactional", statement, 1)
                run(`INSERT INTO facility (facility_id, facility_type_enum_id, facility_name, bookable, parent_facility_id, last_updated_stamp)
                    SELECT 'BOSS_TEST_MR_' || i, 'FcTpRoom', '000 room ' || i, 'Y', '${ids.floorId}', now() FROM generate_series(1, 100) i`)
                run(`INSERT INTO facility (facility_id, facility_type_enum_id, facility_name, parent_facility_id, last_updated_stamp)
                    VALUES ('BOSS_TEST_MR_WING', 'FcTpFloor', 'Harbor wing', '${ids.floorId}', now())`)
                run(`INSERT INTO facility (facility_id, facility_type_enum_id, facility_name, bookable, capacity, parent_facility_id, last_updated_stamp)
                    VALUES ('BOSS_TEST_MR_LATE', 'FcTpRoom', 'Zenith room', 'Y', 400, 'BOSS_TEST_MR_WING', now())`)
                const calendar = ec.resource.script("component://mr-boss/service/ironstone/maintenance/Maintenance.js")
                const found = parameters => Array.from(calendar.execute("calendarResources", parameters).resourceList).map(row => row.key)
                return {
                    byName: found({text: "zenith"}),
                    bySite: found({text: "harbor room"}),
                    seats: found({resourceType: "room", minCapacity: 400}),
                    // as bookings and bookSlot ask what of the keys sent is the calendar's
                    byKey: found({keys: ["room|BOSS_TEST_MR_LATE", "room|BOSS_TEST_MR_WING"]}),
                    options: Array.from(calendar.execute("calendarResourceOptions", {term: "zenith"}))
                }
            } finally {
                if (!wasDisabled) ec.artifactExecution.enableAuthz()
                ec.transaction.rollback(began, "MaintenanceScheduling spec: the rooms past the calendar's page", null)
            }
        })
        return Object.assign({key, bookings, refused}, found)
    },
    then({key, bookings, refused, byName, bySite, seats, byKey, options}) {
        bookings.bookingList.length > 0 && bookings.bookingList.every(booking => booking.resourceKey === key)
        refused.join(" ").includes("This resource is not on your calendar")
        byName == ["room|BOSS_TEST_MR_LATE"]
        bySite == ["room|BOSS_TEST_MR_LATE"]
        seats == ["room|BOSS_TEST_MR_LATE"]
        byKey == ["room|BOSS_TEST_MR_LATE"]
        options.map(option => option.value) == ["room|BOSS_TEST_MR_LATE"]
        options[0].label == "Zenith room"
    }
})

feature("a ResourceBooking card in Commons' inbox opens BookingRequests; a card that is no approval opens its record as before", {
    when() {
        // the user's call (P16 review R8): an approval topic's card opens the topic's own link before the record's
        const link = "/qapps/Maintenance/Scheduling/BookingRequests?facilityId=" + ids.managedRoomId
        const row = (id, fields) =>
            Object.assign(
                {
                    notificationMessageId: id,
                    topic: "ResourceBooking",
                    recordEntityName: "mantle.work.effort.WorkEffort",
                    recordId: ids.requestedEventId,
                    linkText: link,
                    message: {}
                },
                fields
            )
        const rows = asUser(users.booking, () => {
            ec.artifactExecution.disableAuthz()
            return invoke("ironstone.commons.CommonsServices.decorate#Notifications", {
                notificationList: [
                    row("A", {canApprove: true}),
                    row("B", {canApprove: false, topic: "ResourceBookingNotice"}),
                    row("C", {canApprove: true, linkText: null})
                ],
                appTitles: {}
            }).rows
        })
        return {rows}
    },
    then({rows}) {
        rows[0].openUrl == "/qapps/Maintenance/Scheduling/BookingRequests?facilityId=" + ids.managedRoomId
        rows[0].openIsScreen == true
        rows[1].openUrl == "/qapps/Commons/Calendar/EventDetail?workEffortId=" + ids.requestedEventId
        rows[2].openUrl == "/qapps/Commons/Calendar/EventDetail?workEffortId=" + ids.requestedEventId
    }
})

feature("Admin's lifecycle participant lists the rooms a leaver approves; the resource administrator hands them over", {
    when() {
        const listed = asUser("john.doe", () => {
            ec.artifactExecution.disableAuthz()
            return (
                invoke("ironstone.maintenance.LifecycleServices.find#Assignments", {userId: "BOSS_MNT_BOOKING"}).resourceList ||
                []
            )
        })
        const moved = asUser(users.resources, () => {
            ec.artifactExecution.disableAuthz()
            ec.message.pushErrors()
            try {
                ec.service
                    .sync()
                    .name("mantle.work.ResourceBookingServices.store#ResourceApprover")
                    .parameters({
                        facilityId: ids.managedRoomId,
                        partyId: "BOSS_MNT_BOOKING",
                        end: "Y",
                        replacementPartyId: "BOSS_MNT_RESOURCES"
                    })
                    .requireNewTransaction(true)
                    .call()
                return ec.message.hasError() ? ec.message.getErrorsString() : ""
            } finally {
                ec.message.clearErrors()
                ec.message.popErrors()
            }
        })
        const after = asUser(users.resources, () => {
            ec.artifactExecution.disableAuthz()
            return invoke("mantle.work.ResourceBookingServices.get#ResourceBookingPolicy", {facilityId: ids.managedRoomId})
        })
        return {listed, moved, after}
    },
    then({listed, moved, after}) {
        listed.some(row => row.resourceId == "bookingApprovals" && row.resourceName.startsWith("Resources approved (1)"))
        moved == ""
        after.approverList.filter(row => row.current).map(row => row.partyId) == ["BOSS_MNT_RESOURCES"]
    }
})
