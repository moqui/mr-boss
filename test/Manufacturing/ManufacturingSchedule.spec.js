// Manufacturing's schedule (impl-manufacturing P12; design-manufacturing ProductionSchedule): the schedule the scheduler
// reads links its print snapshot as a screen path under the app's address (MFG-UI-003) and lets them move operations. P12's
// "usable when" through the screens (the drag, the Move form, the supervisor's approval, Capacity, the terminal twin,
// Reschedule) is the acceptance ManufacturingScheduleUsable; the rules are mr-mantle's ProductionSchedule, the refusals
// ManufacturingAccess's P12 section.
// Run: ./moq test mr-boss --spec ManufacturingSchedule
const lib = ec.resource.script("component://mr-boss/test/Manufacturing/ManufacturingSpecLib.js")
const {ids, users, asUser} = lib
const webroot = "component://webroot/screen/webroot.xml"
const schedulePath = "apps/Manufacturing/Planning/ProductionSchedule/"

spec({
    cleanupSpec() {
        ec.message.clearErrors()
        login("john.doe")
        ec.artifactExecution.enableAuthz()
    }
})

feature("the schedule links its snapshot under the app's address, and the scheduler may move operations", {
    when() {
        return asUser(users.schedule, () => {
            const fromDay = ec.l10n.format(ec.user.nowTimestamp, "yyyy-MM-dd")
            const result = ec.screen
                .makeTest()
                .rootScreen(webroot)
                .render(schedulePath + "schedule", {plantId: ids.plantId, fromDay, days: 7}, null)
            return {status: result.status, json: JSON.parse(String(result.output || "null"))}
        })
    },
    then({json}) {
        // /qapps sends a print document on to /apps (MFG-UI-003)
        json.resource.printUrl.match(/^\/q?apps\/Manufacturing\/Planning\/ScheduleSnapshot\?renderMode=html-print&/) != null
        json.resource.printUrl.includes("plantId=" + ids.plantId)
        json.schedule.canSchedule == true
    }
})
