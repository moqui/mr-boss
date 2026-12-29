/* The activity of a project (Mantle's get#ProjectActivity) as Projects' screens show it: the box on Overview and on Home, and the
 * Activity tab, which filters it by kind, person and day and reads it a page at a time. CC0 plus patent grant. */
const {partyName} = ec.resource.script("component://mr-boss/service/ironstone/projects/WorkItemEdit.js")
const {toMillis} = ec.resource.script("component://framework/service/org/moqui/ScriptLib.js")
const L = text => ec.l10n.localize(text)
// each kind as the filter names it, and its icon
const KINDS = {
    change: ["Changes", "sym_o_edit_note"],
    comment: ["Comments", "sym_o_chat_bubble"],
    update: ["Updates", "sym_o_campaign"],
    commit: ["Commits", "sym_o_commit"],
    time: ["Time", "sym_o_schedule"]
}
// where a work effort of a type has a page, which whoever sees the project may open; a component is on the project's Settings,
// which its managers have
const PAGES = {
    WetTask: "/qapps/Projects/WorkItems/WorkItemDetail",
    WetSprint: "/qapps/Projects/WorkItems/SprintDetail",
    WetMilestone: "/qapps/Projects/Projects/MilestoneDetail",
    WetRelease: "/qapps/Projects/Projects/ReleaseDetail"
}
const SETTINGS = "/qapps/Projects/Projects/ProjectDetail/Settings"
const urlOf = (page, workEffortId) => page + "?workEffortId=" + encodeURIComponent(workEffortId)
const read = parameters =>
    ec.service.sync().name("mantle.work.ProjectServices.get#ProjectActivity").parameters(parameters).call() || {}
const manages = projectId =>
    ec.resource.script("component://mr-mantle/service/mantle/Access.js").holds("PROJECT_MANAGE") &&
    !!ec.service
        .sync()
        .name("mantle.work.ProjectServices.get#ProjectAccess")
        .parameters({workEffortId: projectId, need: "none"})
        .call()?.canManage
/* The function that gives an entry of a project its icon, when it was, and what it is on: itemKey (a work item's id, a plan item's
 * name), itemText (with the name) and itemUrl, where the user may open it; the project itself has none of these. */
function shownOf(projectId, timeFormat) {
    const settingsUrl = manages(projectId) ? urlOf(SETTINGS, projectId) : ""
    return entry => {
        const {workEffortId, workEffortName, workEffortTypeEnumId} = entry
        const isItem = !!workEffortId && workEffortId !== projectId
        const isTask = workEffortTypeEnumId === "WetTask"
        const page = isItem ? PAGES[workEffortTypeEnumId] : null
        return {
            ...entry,
            whenText: ec.l10n.format(new Date(entry.date), timeFormat),
            itemKey: !isItem ? "" : isTask ? workEffortId : workEffortName,
            itemText: !isItem ? "" : isTask ? workEffortId + " " + workEffortName : workEffortName,
            itemUrl: page ? urlOf(page, workEffortId) : isItem && workEffortTypeEnumId === "WetComponent" ? settingsUrl : "",
            icon: KINDS[entry.kind]?.[1] || "sym_o_history"
        }
    }
}
/* The last entries of a project, for a box. */
const latest = (projectId, count) =>
    Array.from(read({workEffortId: projectId, pageSize: count}).activityList || [])
        .slice(0, count)
        .map(shownOf(projectId, "MMM d, h:mm a"))

const DAY = /^\d{4}-\d{2}-\d{2}$/
/* The end of a day of the user's, yyyy-MM-dd: the start of the next. */
function endOf(day) {
    const start = text => ec.l10n.parseTimestamp(text + " 00:00:00.000", "yyyy-MM-dd HH:mm:ss.SSS")
    const first = DAY.test(day) ? start(day) : null
    // the middle of the next day, whatever its hours
    return first == null ? null : start(ec.l10n.format(new Date(toMillis(first) + 36 * 3600000), "yyyy-MM-dd"))
}
/* The people a project has or had, for the filter. */
function people(projectId) {
    const rows = ec.entity
        .find("mantle.work.effort.WorkEffortParty")
        .condition("workEffortId", projectId)
        .selectField("partyId")
        .distinct(true)
    return Array.from(rows.limit(500).disableAuthz().list(), ({partyId}) => ({key: partyId, text: partyName(partyId)})).sort(
        (left, right) => left.text.localeCompare(right.text)
    )
}
/* A page of the Activity tab. kinds is a comma list, until a day and before the time that the page before ended at. Each entry
 * that is the first of its day has dayText. find has the filters as the page's links keep them, olderBefore the next page's
 * before. */
function page({projectId, kinds, partyId, until, before, pageSize = 50}) {
    const client = ec.resource.script("component://mr-mantle/service/mantle/Access.js").projectClient()
    const offered = Object.keys(KINDS).filter(kind => !client || ["change", "update"].includes(kind))
    const chosen = String(kinds || "")
        .split(",")
        .filter(kind => offered.includes(kind))
    const end = endOf(String(until || ""))
    const from = /^\d+$/.test(String(before || "")) ? new Date(Number(before)) : null
    const find = {kinds: chosen.join(), partyId: client ? "" : partyId || "", until: end == null ? "" : until}
    const out = read({
        workEffortId: projectId,
        kinds: chosen.length ? find.kinds : offered.join(),
        partyId: find.partyId || null,
        before: from != null && (end == null || toMillis(from) < toMillis(end)) ? from : end,
        pageSize
    })
    let day = null
    const shown = shownOf(projectId, "h:mm a")
    const entryList = Array.from(out.activityList || [], entry => {
        const dayText = ec.l10n.format(new Date(entry.date), "EEEE, MMMM d, yyyy")
        const first = dayText !== day
        day = dayText
        return {...shown(entry), dayText: first ? dayText : ""}
    })
    return {
        entryList,
        find,
        filtered: Object.values(find).some(Boolean),
        olderBefore: out.nextBefore == null ? null : String(toMillis(out.nextBefore)),
        isOlder: from != null,
        failedText: Array.from(out.failedSources || [], kind => L(KINDS[kind][0])).join(", "),
        kindOptions: offered.map(key => ({key, text: L(KINDS[key][0])})),
        peopleOptions: client ? [] : people(projectId)
    }
}

;({latest, page})
