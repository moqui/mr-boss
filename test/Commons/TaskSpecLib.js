// What the specs of Commons' tasks share: the screens posted to as the app does, a smart list's rows, a task made by the
// quick-add row, and the days they are due. The specs run as john.doe on the Commons demo (data/demo/18Commons.xml) and change
// only the tasks they make (BOSS_TEST names), so the demo stays for the others.
const {render, postTo, sys, as, asNobody, one, all, current, dayOf} = ec.resource.script(
    "component://mr-boss/test/Projects/WorkItemSpecLib.js"
)
const commonsRoot = "component://mr-boss/screen/Commons.xml"
const post = postTo(commonsRoot)
// a smart list as the screen asks for it, every row on one page
const rows = (list, parameters) =>
    sys(() => call("ironstone.commons.TaskServices.find#TaskRows", {list, pageSize: 200, ...parameters}))
const idsOf = out => (out.rowList || []).map(row => row.workEffortId)
// what a form of the list keeps: the find it was opened with
const keep = map => JSON.stringify(map || {list: "all"})
// a task of john.doe's made through the quick-add row, by its name
function quickAdd(name, dueDate, list = "all") {
    const added = post("Tasks/List/quickAdd", {workEffortName: name, dueDate: dueDate || "", list, keep: keep({list})})
    const task = all("mantle.work.effort.WorkEffort", {workEffortName: name})[0] || null
    return {added, task, id: task ? task.workEffortId : null}
}
// the start in millis of the day so many days from today, and that day as text
function dayStart(offset) {
    const start = text => Number(String(ec.l10n.parseTimestamp(text + " 00:00:00.000", "yyyy-MM-dd HH:mm:ss.SSS")))
    return start(dayOf(String(start(dayOf(ec.user.nowTimestamp)) + offset * 86400000 + 6 * 3600000)))
}
const dayText = offset => dayOf(String(dayStart(offset) + 6 * 3600000))

;({commonsRoot, render, post, sys, as, asNobody, one, all, current, rows, idsOf, dayOf, keep, quickAdd, dayStart, dayText})
