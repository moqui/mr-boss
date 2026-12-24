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
const read = parameters =>
    ec.service.sync().name("mantle.work.ProjectServices.get#ProjectActivity").parameters(parameters).call() || {}
/* An entry with its icon, when it was, and the link to its item; the project itself has none. */
const shown = (entry, projectId, timeFormat) => ({
    ...entry,
    whenText: ec.l10n.format(new Date(entry.date), timeFormat),
    itemUrl:
        !entry.workEffortId || entry.workEffortId === projectId
            ? ""
            : "/qapps/Projects/WorkItems/WorkItemDetail?workEffortId=" + encodeURIComponent(entry.workEffortId),
    icon: KINDS[entry.kind]?.[1] || "sym_o_history"
})
/* The last entries of a project, for a box. */
const latest = (projectId, count) =>
    Array.from(read({workEffortId: projectId, pageSize: count}).activityList || [])
        .slice(0, count)
        .map(entry => shown(entry, projectId, "MMM d, h:mm a"))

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
    const client = ec.user.hasPermission("PROJECT_CLIENT")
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
    const entryList = Array.from(out.activityList || [], entry => {
        const dayText = ec.l10n.format(new Date(entry.date), "EEEE, MMMM d, yyyy")
        const first = dayText !== day
        day = dayText
        return {...shown(entry, projectId, "h:mm a"), dayText: first ? dayText : ""}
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
