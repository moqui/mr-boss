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
