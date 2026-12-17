// Manufacturing's schedule (impl-manufacturing P12; design-manufacturing ProductionSchedule, Capacity), the checks of its
// fixed findings: the schedule a scheduler reads links its print snapshot as a screen path under the app's address
// (MFG-UI-003) and lets them move operations, a planner none; Capacity's date period shows its thru day as the last day
// (99e3f59e). P12's "usable when" through the screens (the drag, the Move form, the supervisor's approval, Capacity's
// figures, the terminal twin, Reschedule) is the acceptance ManufacturingScheduleUsable; the rules are mr-mantle's
// ProductionSchedule, the refusals ManufacturingAccess's P12 section.
// Run: ./moq test mr-boss --spec ManufacturingSchedule
const lib = ec.resource.script("component://mr-boss/test/Manufacturing/ManufacturingSpecLib.js")
const {ids, users, asUser, page} = lib
const webroot = "component://webroot/screen/webroot.xml"
const schedulePath = "apps/Manufacturing/Planning/ProductionSchedule/"

spec({
    cleanupSpec() {
        ec.message.clearErrors()
        login("john.doe")
        ec.artifactExecution.enableAuthz()
    }
})

// the schedule's JSON as the client reads it, as the user with artifact authorization on
function schedule(user, fromDay) {
    return asUser(user, () => {
        const result = ec.screen
            .makeTest()
            .rootScreen(webroot)
            .render(schedulePath + "schedule", {plantId: ids.plantId, fromDay, days: 7}, null)
        return JSON.parse(String(result.output || "null"))
    })
}
const today = () => asUser(users.schedule, () => ec.l10n.format(ec.user.nowTimestamp, "yyyy-MM-dd"))

feature("the schedule links its snapshot under the app's address; the scheduler may move operations, a planner none", {
    when() {
        return {scheduler: schedule(users.schedule, today()), planner: schedule(users.plan, today())}
    },
    then({scheduler, planner}) {
        // /qapps sends a print document on to /apps (MFG-UI-003)
        scheduler.resource.printUrl.match(/^\/q?apps\/Manufacturing\/Planning\/ScheduleSnapshot\?renderMode=html-print&/) != null
        scheduler.resource.printUrl.includes("plantId=" + ids.plantId)
        scheduler.schedule.canSchedule == true
        planner.schedule.canSchedule == false
        planner.schedule.operationList.every(row => row.canMove == false)
    }
})

feature("Capacity's date period shows its thru day as the last day", {
    when() {
        const from = today()
        const thru = new Date(Date.parse(from + "T12:00:00Z") + 4 * 86400000).toISOString().slice(0, 10)
        // the dates as the date-period field posts them
        const result = asUser(users.schedule, () =>
            page("Planning/Capacity", {plantId: ids.plantId, loadDate_from: from, loadDate_thru: thru, bucket: "day"}, "html")
        )
        return {result, from, thru}
    },
    then({result, from, thru}) {
        result.errors.length == 0
        result.output.includes(from + " to " + thru)
    }
})
