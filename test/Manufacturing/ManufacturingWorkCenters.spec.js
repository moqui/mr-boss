// Manufacturing's work centers (impl-manufacturing P3), the checks of its fixed findings as the demo operator: Centers shows
// New work center disabled with the access it needs, with no dialog (edd77f0b); FacilityDetail's tab bar draws
// Manufacturing's tabs, not the Warehouse ones the menu also lists (36183ccb). P3's "usable when" is the acceptance
// ManufacturingWorkCentersUsable; the rules are mr-mantle's WorkCenters, the refusals ManufacturingAccess's.
// Run: ./moq test mr-boss --spec ManufacturingWorkCenters
const lib = ec.resource.script("component://mr-boss/test/Manufacturing/ManufacturingSpecLib.js")
const {ids, users, asUser, page} = lib

spec({
    cleanupSpec() {
        ec.message.clearErrors()
        login("john.doe")
        ec.artifactExecution.enableAuthz()
    }
})

feature("New work center is shown to an operator disabled with its reason; FacilityDetail draws Manufacturing's tabs", {
    when() {
        return asUser(users.operate, () => ({
            centers: page("WorkCenters/Centers"),
            facility: page("WorkCenters/FacilityDetail", {facilityId: ids.lineId})
        }))
    },
    then({centers, facility}) {
        centers.errors == []
        !centers.output.includes('id="NewCenterDialog"')
        centers.output.includes("New work center: Needs")
        facility.errors == []
        facility.output.includes('q-tab name="WorkCenter"')
        facility.output.includes('q-tab name="Files"')
        !facility.output.includes('q-tab name="Locations"')
        !facility.output.includes('q-tab name="BoxTypes"')
    }
})

feature("A planned offline time that was applied is no longer previewed: the answer names its From and Through with nothing in them", {
    // the page drawn in place keeps the parameters an answer does not name, so it would offer the same time again
    when() {
        const from = new Date()
        from.setFullYear(from.getFullYear() + 1)
        const day = from.toISOString().slice(0, 10)
        return asUser("john.doe", () => {
            const saved = ec.screen.makeTest().rootScreen("component://webroot/screen/webroot.xml").renderMode("tui")
                .render("apps/Manufacturing/WorkCenters/FacilityDetail/WorkCenter/applyOffline", {
                    facilityId: ids.lineId, offlineFrom: day + " 08:00", offlineThru: day + " 09:00", offlineReason: "Offline spec",
                    moveOperations: "N", operationKey: "offline-spec-" + ec.user.randomString(12)
                }, "post")
            return {status: saved.status, given: JSON.parse(String(saved.output)).screenParameters || {}}
        })
    },
    then({status, given}) {
        status == 200
        given.facilityId == ids.lineId
        given.offlineFrom === ""
        given.offlineThru === ""
    },
    cleanup() {
        asUser("john.doe", () => ec.entity.find("mantle.work.effort.ResourceUnavailability").condition({facilityId: ids.lineId, description: "Offline spec"})
            .disableAuthz().deleteAll())
    }
})
