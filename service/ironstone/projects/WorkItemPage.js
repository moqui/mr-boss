/* What the page of a work item shows (WorkItemServices.xml get#WorkItemPage; screen/Shared/WorkItemDetail.xml), in the app that
 * WorkItemContexts.js admits the item to: the header, the facts, and each section with what is in it, so that the screen draws
 * no box for a section that is empty. What takes a request of its own is not here: the values and options of a field, the Edit
 * form, all time and Development are read when they are opened.
 *
 * Not inert: it asks what the user may see of each call. CC0 plus patent grant. */
const {find, one, blank, unique, toMillis, nowMillis, enumText, statusText} = ec.resource.script(
    "component://framework/service/org/moqui/ScriptLib.js"
)
const {openable, visibleProjects, DONE} = ec.resource.script("component://mr-mantle/service/mantle/work/WorkItems.js")
const contexts = ec.resource.script("component://mr-boss/service/ironstone/projects/WorkItemContexts.js")
const edit = ec.resource.script("component://mr-boss/service/ironstone/projects/WorkItemEdit.js")
const customs = ec.resource.script("component://mr-boss/service/ironstone/projects/WorkItemCustom.js")
const WORK = "mantle.work.effort.WorkEffort"
const L = text => ec.l10n.localize(text)
const appPaths = ec.resource.script("component://mr-boss/service/ironstone/shared/AppPaths.js")
const pageUrl = (app, workEffortId) =>
    app === "projects"
        ? "/qapps/Projects/WorkItems/WorkItemDetail?workEffortId=" + encodeURIComponent(workEffortId)
        : appPaths.path("task", {workEffortId})
const call = (name, parameters = {}) => ec.service.sync().name(name).parameters(parameters).call() || {}

// The facts of the page, group by group, by the field names of WorkItemEdit.js and a few that are only read.
const FACTS = {
    projects: [
        ["priority", "assignees", "percentDone", "points", "resolution", "visibility"],
        ["milestone", "sprint", "release", "component"],
        ["due", "start", "estimate", "remaining", "spent", "budget", "repeats"]
    ],
    commons: [
        ["priority", "assignees", "resolution"],
        ["due", "completed"],
        ["project", "parent"]
    ]
}
// The facts that are shown when they are empty; any other once the user has the page show all of them, a choice kept as their
// preference.
const ALWAYS = ["priority", "assignees", "milestone", "due", "estimate"]
const ALL_FACTS = "ironstone.workitem.facts"
// The widget that edits a fact in its place; one with none is only read there.
const WIDGETS = {
    priority: "select",
    assignees: "select",
    resolution: "select",
    visibility: "select",
    milestone: "select",
    sprint: "select",
    release: "select",
    component: "select",
    due: "date",
    start: "date",
    points: "text",
    estimate: "text",
    remaining: "text",
    budget: "text"
}
const LABELS = {
    percentDone: "% done",
    spent: "Spent",
    repeats: "Repeats",
    completed: "Completed",
    project: "Project",
    parent: "Part of",
    start: "Start",
    budget: "Budget"
}
const homeTasks = ec.resource.script("component://mr-mantle/service/mantle/work/HouseholdTasks.js")
const households = ec.resource.script("component://mr-mantle/service/mantle/party/Households.js")
const {refOf} = ec.resource.script("component://mr-mantle/service/mantle/work/StatusWords.js")
const isHome = () => !!households.mode()
const labelOf = field => L(LABELS[field] || edit.FIELDS[field][0])
// The most sub-items a page opens with, and the user's own time entries.
const SUB_ITEMS = 10
const SUB_ITEMS_MORE = 100
const ENTRIES = 3

const hours = value => (blank(value) || Number(String(value)) === 0 ? "" : ec.l10n.format(toDecimal(value), "#,##0.##") + " h")
const count = (entity, conditions) => find(entity, conditions).count()
// A time as one says it: 5 min ago, 3 h ago, 2 d ago, then its day.
function agoText(value) {
    const millis = toMillis(value)
    if (millis == null) return ""
    const minutes = Math.floor((nowMillis() - millis) / 60000)
    if (minutes < 1) return L("just now")
    if (minutes < 60) return ec.resource.expand("${minutes} min ago", "", {minutes})
    if (minutes < 1440) return ec.resource.expand("${hours} h ago", "", {hours: Math.floor(minutes / 60)})
    if (minutes < 10080) return ec.resource.expand("${days} d ago", "", {days: Math.floor(minutes / 1440)})
    return edit.shortDay(millis)
}

// Which of the work efforts (rows) the user may see. What get#VisibleProjectInfo (vis) settles is not asked again.
function visibleOf(list, vis) {
    const [visible, managed, restricted, hidden] = ["visibleProjectIds", "managedProjectIds", "restrictedItemIds", "hiddenItemIds"].map(
        name => new Set(Array.from(vis?.[name] || []))
    )
    const kinds = vis?.itemVisibilityIds && Array.from(vis.itemVisibilityIds)
    const known = row =>
        !!vis?.hiddenItemIds &&
        row.workEffortTypeEnumId === "WetTask" &&
        !hidden.has(row.workEffortId) &&
        !!row.rootWorkEffortId &&
        (vis.allProjects ||
            (visible.has(row.rootWorkEffortId) &&
                (!kinds || kinds.includes(row.visibilityEnumId)) &&
                (!["WevRestricted", "WevConfidential"].includes(row.visibilityEnumId) ||
                    managed.has(row.rootWorkEffortId) ||
                    restricted.has(row.workEffortId))))
    const asked = openable(list.filter(row => !known(row)).map(row => row.workEffortId))
    return list.filter(row => known(row) || asked.has(row.workEffortId))
}
// Another item as it is named, in a home without its id; null for one the user may not see.
function nameOf(workEffortId, vis) {
    const row = one(WORK, {workEffortId})
    if (!row || !visibleOf([row], vis).length) return null
    return isHome() ? edit.textOf("parent", workEffortId) : workEffortId + " " + (row.workEffortName || "")
}
// The items right under the item, in their rank, each with the roll-up of what is under it (Projects).
function subItems(item, app, vis) {
    if (app === "projects")
        return Array.from(
            call("mantle.work.ProjectServices.get#WorkItemTree", {parentWorkEffortId: item.workEffortId}).workItemList || []
        )
    const hidden = ec.resource.script("component://mr-boss/service/ironstone/projects/HiddenItems.js")
    const query = find(WORK, {parentWorkEffortId: item.workEffortId, workEffortTypeEnumId: "WetTask"})
    const list = Array.from(hidden.without(query, vis).orderBy("estimatedCompletionDate,priority").list(), row => row.getMap())
    const guarded = list.filter(row => ["WevRestricted", "WevConfidential"].includes(row.visibilityEnumId))
    const seen = new Set(visibleOf(guarded, vis))
    return list.filter(row => !guarded.includes(row) || seen.has(row))
}
// The item's own roll-up, from its sub-items: as get#WorkItemTree sums one, without a second read of the project.
function rollUp(item, list) {
    const counted = list.filter(row => row.statusId !== "WeCancelled")
    const sum = (own, total) =>
        counted.reduce((all, row) => all + Number(String(row[total] ?? 0)), Number(String(item[own] ?? 0)))
    const [estimated, remaining, actual] = [
        ["estimatedWorkTime", "totalEstimatedWorkTime"],
        ["remainingWorkTime", "totalRemainingWorkTime"],
        ["actualWorkTime", "totalActualWorkTime"]
    ].map(([own, total]) => Math.round(sum(own, total) * 100) / 100)
    return {
        childCount: list.length,
        totalEstimatedWorkTime: estimated,
        totalRemainingWorkTime: remaining,
        totalActualWorkTime: actual,
        itemCount: counted.reduce((all, row) => all + 1 + (row.itemCount || 0), 0),
        doneCount: counted.reduce(
            (all, row) => all + (["WeComplete", "WeClosed"].includes(row.statusId) ? 1 : 0) + (row.doneCount || 0),
            0
        ),
        percentDone:
            estimated > 0 ? Math.max(0, Math.min(100, Math.round(((estimated - remaining) / estimated) * 100))) : null
    }
}

// The links of the item to others, both ways, in the words of this item; none to an item the user may not see. rows has the
// other item of each.
const LINKS = {
    WeatDependsOn: [["Blocked by", "blockedBy"], ["Blocks", "blocks"]],
    WeatRelatesTo: [["Relates to"], ["Relates to"]],
    WeatDuplicates: [["Duplicates"], ["Duplicated by"]],
    WeatCausedBy: [["Caused by"], ["Causes"]],
    WeatClone: [["Clones"], ["Cloned by"]],
    WeatBasedOn: [["Based on"], ["Basis of"]],
    WeatIndependentOf: [["Independent of"], ["Independent of"]]
}
function linksOf(workEffortId, vis) {
    const assocs = [
        ["workEffortId", "toWorkEffortId"],
        ["toWorkEffortId", "workEffortId"]
    ].flatMap(([own, other], way) =>
        Array.from(
            find(WORK + "Assoc", {[own]: workEffortId})
                .condition("workEffortAssocTypeEnumId", "in", Object.keys(LINKS))
                .conditionDate("fromDate", "thruDate", null)
                .orderBy("workEffortAssocTypeEnumId,fromDate")
                .list(),
            assoc => ({assoc, otherId: assoc[other], kind: LINKS[assoc.workEffortAssocTypeEnumId][way]})
        )
    )
    const ids = unique(assocs.map(({otherId}) => otherId))
    if (!ids.length) return {links: [], rows: []}
    const rows = visibleOf(
        Array.from(find(WORK).condition("workEffortId", "in", ids).list(), row => row.getMap()),
        vis
    )
    const byId = new Map(rows.map(row => [row.workEffortId, row]))
    return {
        rows,
        links: assocs
            .filter(({otherId}) => byId.has(otherId))
            .map(({assoc, otherId, kind: [text, dependency]}) => ({
                workEffortAssocId: assoc.workEffortAssocId,
                // not workEffortId, which would stand in for the screen's own item in the links of a row
                fromWorkEffortId: assoc.workEffortId,
                toWorkEffortId: assoc.toWorkEffortId,
                workEffortAssocTypeEnumId: assoc.workEffortAssocTypeEnumId,
                kindText: L(text),
                dependency: dependency || null,
                lagDays: blank(assoc.lagDays) ? "" : String(Number(String(assoc.lagDays))),
                lagText: dependency ? lagText(assoc.lagDays) : "",
                otherId
            }))
    }
}
const lagText = days => (blank(days) ? "" : ec.resource.expand("${days} d", "", {days: String(Number(String(days)))}))

// The way to the item: its project, then each item above it that the user may see, from the top.
function pathOf(item, projectName, vis) {
    const above = []
    let at = item.parentWorkEffortId && one(WORK, {workEffortId: item.parentWorkEffortId})
    for (let guard = 0; at && guard < 200; guard++) {
        above.unshift(at)
        at = at.parentWorkEffortId && one(WORK, {workEffortId: at.parentWorkEffortId})
    }
    const project = item.rootWorkEffortId && {
        isProject: true,
        label: projectName,
        url: "/qapps/Projects/Projects/ProjectDetail?workEffortId=" + encodeURIComponent(item.rootWorkEffortId)
    }
    return [
        ...(project ? [project] : []),
        ...visibleOf(above, vis).map(row => ({
            label: row.workEffortId + " " + (row.workEffortName || ""),
            url: pageUrl("projects", row.workEffortId)
        }))
    ]
}

// The names and the users of parties: {name, userId, disabled} by partyId; one whose record is private is named by the id alone, and in a home
// nobody is.
function peopleOf(partyIds) {
    const ids = unique(partyIds)
    const known = isHome() ? Object.fromEntries(ids.map(id => [id, {name: edit.partyName(id)}])) : {}
    if (!ids.length) return known
    for (const party of isHome() ? [] : find("mantle.party.PartyDetail").condition("partyId", "in", ids).list())
        known[party.partyId] = {
            name:
                party.privateOwnerUserId && party.privateOwnerUserId !== ec.user.userId
                    ? party.partyId
                    : party.organizationName || [party.firstName, party.lastName].filter(Boolean).join(" ") || party.partyId
        }
    for (const account of find("moqui.security.UserAccount").condition("partyId", "in", ids).selectField("partyId,userId").list())
        if (known[account.partyId]) known[account.partyId].userId = account.userId
    return known
}
// Those on the item, a group a role: the owner, the assignees, any other role, then who follows it. Each may be taken off by one
// who may change the item, and a follower by themselves.
function people(item, canUpdate, mayAssign) {
    const me = ec.user.userAccount?.partyId
    const {workEffortId, ownerPartyId} = item
    const seen = new Set()
    const parties = Array.from(
        find(WORK + "Party", {workEffortId}).conditionDate("fromDate", "thruDate", null).orderBy("roleTypeId,-fromDate").list()
    ).filter(({partyId, roleTypeId}) => !seen.has(roleTypeId + partyId) && seen.add(roleTypeId + partyId))
    const followers = Array.from(
        find("mantle.record.RecordFollower", {recordEntityName: WORK, recordId: workEffortId}).orderBy("fromDate").list()
    )
    const accounts = followers.length
        ? Array.from(
              find("moqui.security.UserAccount")
                  .condition("userId", "in", followers.map(({userId}) => userId))
                  .selectField("userId,partyId,userFullName,username")
                  .list()
          )
        : []
    const known = peopleOf([ownerPartyId, ...parties.map(({partyId}) => partyId), ...accounts.map(({partyId}) => partyId)])
    const person = (partyId, more) => ({partyId, name: partyId, userId: null, isMe: partyId === me, ...known[partyId], ...more})
    const groups = []
    // whose a home's task is, is said beside its name
    if (ownerPartyId && !isHome()) groups.push({key: "Owner", label: L("Owner"), list: [person(ownerPartyId, {canRemove: false})]})
    const order = {Assignee: 0, Watcher: 2}
    for (const roleTypeId of unique(parties.map(party => party.roleTypeId)).sort((a, b) => (order[a] ?? 1) - (order[b] ?? 1)))
        groups.push({
            key: roleTypeId,
            label: L(one("mantle.party.RoleType", {roleTypeId})?.description || roleTypeId),
            list: parties
                .filter(party => party.roleTypeId === roleTypeId)
                .map(({partyId, statusId}) => {
                    const away = ["WeptDeclined", "WeptUnassigned"].includes(statusId)
                    return person(partyId, {
                        roleTypeId,
                        away,
                        statusText: away ? statusText(statusId) : "",
                        canRemove: canUpdate && !away && (mayAssign || roleTypeId !== "Assignee")
                    })
                })
        })
    if (accounts.length)
        groups.push({
            key: "Followers",
            label: L("Followers"),
            list: accounts.map(({userId, partyId, userFullName, username}) => ({
                ...person(partyId),
                name: known[partyId]?.name || userFullName || username,
                followerUserId: userId,
                userId,
                canRemove: canUpdate || userId === ec.user.userId
            }))
        })
    const own = followers.find(({userId}) => userId === ec.user.userId)
    return {
        groups,
        isFollowing: !!own,
        followKinds: ["Messages", "Notes", "Activities", "Changes"].filter(kind => own?.["notify" + kind] === "Y").map(kind => kind.toLowerCase())
    }
}

// The user's time: an entry that runs, here or on another item, their last entries on the item, and how many it has (in Commons
// how many are theirs).
function time(workEffortId, app, vis) {
    const partyId = ec.user.userAccount?.partyId
    const ENTRY = "mantle.work.time.TimeEntry"
    const answer = {running: null, elsewhere: null, entries: [], count: 0}
    const fmt = (value, pattern) => ec.l10n.format(new Date(toMillis(value)), pattern)
    if (partyId) {
        const open = Array.from(find(ENTRY, {partyId}).condition("thruDate", "is-null", null).orderBy("-fromDate").limit(20).list())
        const here = open.find(entry => entry.workEffortId === workEffortId)
        const other = here ? null : open.find(entry => entry.workEffortId)
        if (here) answer.running = {fromDate: toMillis(here.fromDate), sinceText: fmt(here.fromDate, "MMM d, HH:mm")}
        if (other)
            answer.elsewhere = {
                text: nameOf(other.workEffortId, vis) || L("an item you may not see"),
                url: pageUrl(app, other.workEffortId),
                sinceText: fmt(other.fromDate, "MMM d, HH:mm")
            }
        answer.entries = Array.from(
            find(ENTRY, {partyId, workEffortId}).condition("thruDate", "is-not-null", null).orderBy("-fromDate").limit(ENTRIES).list(),
            entry => ({
                timeEntryId: entry.timeEntryId,
                dayText: edit.shortDay(entry.fromDate),
                hoursText: hours(entry.hours) || "0 h",
                text: [entry.workTypeEnumId && enumText(entry.workTypeEnumId), entry.comments].filter(Boolean).join(" · ")
            })
        )
    }
    answer.count = count(ENTRY, app === "projects" ? {workEffortId} : {workEffortId, partyId: partyId || "_NONE_"})
    return answer
}

// The requests the item serves, of those the user may open (RequestScope.js visible); a confidential case is not shown on its task.
function requestsOf(workEffortId) {
    const ids = unique(Array.from(find("mantle.request.RequestWorkEffort", {workEffortId}).list(), link => link.requestId))
    if (!ids.length) return []
    const cases = ec.resource.script("component://mr-mantle/service/mantle/request/PeopleCases.js").caseIds(ids)
    const scope = ec.resource.script("component://mr-mantle/service/mantle/request/RequestScope.js")
    return Array.from(find("mantle.request.Request").condition("requestId", "in", ids).orderBy("requestId").list())
        .filter(row => !cases.includes(row.requestId) && scope.visible(row))
        .map(({requestId, requestName, statusId}) => ({
            requestId,
            text: requestId + " " + (requestName || ""),
            statusText: L(statusText(statusId)),
            url: "/qapps/Projects/Requests/RequestDetail?requestId=" + encodeURIComponent(requestId)
        }))
}
// The other records the item is on, each shown by its card.
function recordsOf(workEffortId, requests) {
    const records = [
        ...requests.map(({requestId}) => ["mantle.request.Request", requestId]),
        ...Array.from(find("mantle.work.effort.WikiPageWorkEffort", {workEffortId}).list(), row => [
            "moqui.resource.wiki.WikiPage",
            row.wikiPageId
        ]),
        ...Array.from(find("mantle.work.effort.WorkEffortRecord", {workEffortId}).orderBy("linkedDate").list(), row => [
            row.recordEntityName,
            row.recordId
        ])
    ]
    const known = new Set()
    return records
        .filter(([entity, id]) => !known.has(entity + "|" + id) && known.add(entity + "|" + id))
        .map(([recordEntityName, recordId]) => ({recordEntityName, recordId}))
}
// The repeat rule of the item, or of the series it is one of.
function recurrenceOf(workEffortId) {
    const rule =
        one(WORK + "Recurrence", {workEffortId}) ||
        Array.from(find(WORK + "RecurrenceInstance", {workEffortId}).list(), link =>
            one(WORK + "Recurrence", {workEffortId: link.seriesWorkEffortId})
        )[0]
    if (!rule?.rrule) return null
    const {rrule, recurFromCompletion} = rule
    const parts = Object.fromEntries(rrule.split(";").map(part => part.split("=")))
    const {text} = call("ironstone.projects.WorkItemServices.describe#RepeatRule", {rrule, recurFromCompletion})
    return {
        text: text || rrule,
        frequency: parts.FREQ,
        interval: parts.INTERVAL || "1",
        byDay: parts.BYDAY || "",
        byMonthDay: parts.BYMONTHDAY || "",
        count: parts.COUNT || "",
        until: (parts.UNTIL || "").replace(/^(\d{4})(\d\d)(\d\d).*$/, "$1-$2-$3"),
        fromCompletion: recurFromCompletion === "Y" ? "Y" : "N"
    }
}
// An issue of a repository (mr-pass design-smithy §8.1): its number, its public page and what the forum lets the user read of its
// public conversation.
function issueOf(taskIssue) {
    if (!taskIssue.issueNumber) return null
    const {siteId, rootCommEventId, repositoryPath, confidential, publicUrl} = taskIssue
    const issue = {
        numberText: "#" + Number(taskIssue.issueNumber),
        repositoryPath,
        confidential: !!confidential,
        pageUrl: publicUrl || null,
        postList: [],
        hasMore: false,
        readable: false
    }
    ec.message.pushErrors()
    try {
        const posts = call("mantle.forum.ForumServices.get#Posts", {input: {siteId, rootCommEventId, limit: 50}}).result
        if (ec.message.hasError() || !posts) return issue
        issue.readable = true
        issue.hasMore = !!posts.nextCursor
        issue.postList = Array.from(posts.postList || [], ({author, entryDate, postKind, visibility, hasHistory, body}) => ({
            authorName: author?.displayName || (author?.handle ? "@" + author.handle : L("Community member")),
            dateText: entryDate ? ec.l10n.format(entryDate, "yyyy-MM-dd HH:mm") : "",
            markText:
                postKind === "event"
                    ? L("state change")
                    : visibility === "staff"
                      ? L("Owners only")
                      : visibility === "pending"
                        ? L("waiting for review")
                        : hasHistory
                          ? L("edited")
                          : "",
            bodyHtml: body || ""
        }))
        return issue
    } catch (error) {
        return issue
    } finally {
        ec.message.clearErrors()
        ec.message.popErrors()
    }
}

// The facts, group by group: {field, label, text, empty, url, warn, widget}. One that is empty (and not always shown) is there only
// for a page that may show all of them (mayShowAll); allFacts, null when none is, has the user's choice, on, and its preference.
// row is the item as its lists decorate it.
function factsOf({item, row, app, rules, may, recurrence, isMe, mayShowAll, vis, place}) {
    const text = {
        priority: row.priorityText,
        assignees: row.assigneeText,
        percentDone: row.percentDone == null ? "" : row.percentDone + "%",
        points: row.pointsText,
        resolution: DONE.includes(item.statusId) ? enumText(item.resolutionEnumId) : "",
        visibility: edit.textOf("visibility", item.visibilityEnumId),
        milestone: row.milestoneName,
        sprint: row.sprintName,
        release: row.releaseName,
        component: row.componentName,
        due: row.dueText,
        start: edit.shortDay(item.estimatedStartDate),
        estimate: hours(item.estimatedWorkTime),
        remaining: hours(item.remainingWorkTime),
        spent: hours(row.actualWorkTime),
        budget: row.hoursShared === false ? "" : hours(item.totalTimeAllowed),
        repeats: recurrence?.text,
        completed: row.completedText,
        project: row.projectName,
        // Projects has it in the path
        parent: app === "commons" && item.parentWorkEffortId ? nameOf(item.parentWorkEffortId, vis) : ""
    }
    const url = {
        sprint: row.sprintId && "/qapps/Projects/WorkItems/SprintDetail?workEffortId=" + encodeURIComponent(row.sprintId),
        parent: text.parent && pageUrl("commons", item.parentWorkEffortId)
    }
    const mayEdit = field => !!may.edit && !!rules[field]?.shown && !rules[field].readOnly
    const isEmpty = field => blank(text[field]) && !ALWAYS.includes(field)
    // an open item has no resolution
    const offered = field => !isEmpty(field) || (mayShowAll && (field !== "resolution" || DONE.includes(item.statusId)))
    const factGroups = FACTS[app]
        .map(group => {
            const facts = group
                .filter(field => !rules[field] || rules[field].shown)
                .filter(offered)
                .map(field => ({
                    field,
                    label: labelOf(field),
                    text: text[field] || "–",
                    empty: isEmpty(field),
                    readOnly: (may.edit && rules[field]?.readOnly) || null,
                    url: url[field] || null,
                    warn: field === "due" && !!row.overdue,
                    // one choice would take the place of several assignees: they are changed in the Edit form
                    widget: (mayEdit(field) && (field === "assignees" && row.assigneeCount > 1 ? "form" : WIDGETS[field])) || null,
                    assignMe: field === "assignees" && mayEdit(field) && !isMe
                }))
            return {facts, empty: facts.every(({empty}) => empty)}
        })
        .filter(({facts}) => facts.length)
    const custom = customs.facts(item, {place, mayEdit: !!may.edit, mayShowAll})
    if (custom.length) factGroups.push({facts: custom, empty: custom.every(({empty}) => empty)})
    const addLabels = mayShowAll && mayEdit("labels") && !row.labelList?.length
    const allFacts =
        addLabels || factGroups.some(({facts}) => facts.some(({empty}) => empty))
            ? {on: ec.user.getPreference(ALL_FACTS) === "all", preferenceKey: ALL_FACTS, addLabels}
            : null
    return {factGroups, allFacts}
}

// What get#WorkItemPage answers.
function page({workEffortId, appRoot, peek, shownSubItems}) {
    const vis = visibleProjects()
    const context = contexts.open(workEffortId, appRoot, {peek, visibleProjectInfo: vis})
    const {available, access, app, client, shows, may} = context
    if (!available) return context
    const item = access.workEffort
    const canUpdate = !!access.canUpdate
    const taskIssue = call("mantle.smithy.SmithyIssueServices.get#TaskIssue", {workEffortId})
    const rules = edit.fieldRules(item, app, taskIssue)
    // the item, the sub-items shown and the linked items are decorated together
    const under = shows.subItems ? subItems(item, app, vis) : []
    const isOpen = row => !DONE.includes(row.statusId)
    const most = Math.max(SUB_ITEMS, Number(shownSubItems) || 0)
    const shown = under.length <= most ? under : [...under.filter(isOpen), ...under.filter(row => !isOpen(row))].slice(0, most)
    const nextSubItems = under.length > most ? Math.floor(most / SUB_ITEMS_MORE + 1) * SUB_ITEMS_MORE : null
    const {links, rows: linked} = shows.links && app === "projects" ? linksOf(workEffortId, vis) : {links: [], rows: []}
    const total = rollUp(item, under)
    const plain = linked.filter(row => row.workEffortTypeEnumId === "WetTask").map(row => ({...row, childCount: 0}))
    const taskList = [{...item, ...total}, ...shown, ...plain]
    const {rowList} =
        app === "projects"
            ? call("ironstone.projects.WorkItemServices.decorate#WorkItemRows", {taskList, visibleInfo: vis})
            : call("ironstone.commons.TaskServices.decorate#TaskRows", {taskList})
    const [row, ...others] = Array.from(rowList)
    const recurrence = app === "projects" && row.isRecurring ? recurrenceOf(workEffortId) : null
    const onIt = people(item, canUpdate && !client, !rules.assignees.readOnly)
    const me = ec.user.userAccount?.partyId
    const isMe = !me || onIt.groups.some(({key, list}) => key === "Assignee" && list.some(({partyId, away}) => partyId === me && !away))
    const requests = shows.requests || shows.records ? requestsOf(workEffortId) : []
    const added = Array.from(
        find("moqui.entity.EntityAuditLog", {changedEntityName: WORK, pkPrimaryValue: workEffortId, changedFieldName: "statusId"})
            .orderBy("changedDate")
            .limit(1)
            .list()
    )[0]
    const adder = added?.changedByUserId && one("moqui.security.UserAccount", {userId: added.changedByUserId})
    const code =
        shows.development && ec.resource.script("component://mr-boss/service/ironstone/projects/WorkItemCommits.js")
    const usesCode = !!code && code.usesCode(item.rootWorkEffortId)
    may.branch &&= usesCode
    may.today &&= !!row.canAddToToday
    may.timer &&= isOpen(item)
    const shares = row.hoursShared !== false
    return {
        ...context,
        item: {
            workEffortId,
            name: item.workEffortName || workEffortId,
            description: item.description || "",
            typeIcon: row.typeIcon || "sym_o_task_alt",
            typeText: row.purposeLabel,
            statusId: item.statusId,
            isDone: !isOpen(item),
            onToday: !!row.onToday,
            rootWorkEffortId: item.rootWorkEffortId || null,
            addedText: added
                ? ec.resource.expand(adder ? "Added by ${name}, ${day}" : "Added ${day}", "", {
                      name: adder && (adder.partyId ? edit.partyName(adder.partyId) : adder.userFullName || adder.username),
                      day: edit.shortDay(added.changedDate)
                  })
                : "",
            updatedText: ec.resource.expand("Updated ${ago}", "", {ago: agoText(item.lastUpdatedStamp)}),
            // in a home: who sees it, and whether it may be given to somebody else
            seenByText: isHome() ? homeTasks.seenByText(item) : "",
            isGiven: isHome() && homeTasks.choices(item).length > 1
        },
        statusBar: edit.statusBar(item, app, canUpdate && !client),
        path: shows.path ? pathOf(item, row.projectName, vis) : [],
        rules,
        ...factsOf({item, row, app, rules, may, recurrence, isMe, mayShowAll: !peek && !client, vis, place: customs.placeIn(appRoot)}),
        labels: app === "projects" ? row.labelList : [],
        people: onIt.groups,
        isFollowing: onIt.isFollowing,
        followKinds: onIt.followKinds,
        subItems: {
            total: under.length,
            // how many Show more shows, null when all of them are
            next: nextSubItems,
            moreText:
                nextSubItems &&
                ec.resource.expand(nextSubItems >= under.length ? "Show all ${total}" : "Show ${next} of ${total}", "", {
                    total: under.length,
                    next: nextSubItems
                }),
            itemCount: total.itemCount,
            doneCount: total.doneCount,
            hoursText: [
                ["${hours} estimated", total.totalEstimatedWorkTime],
                ["${hours} remaining", total.totalRemainingWorkTime],
                ["${hours} spent", shares ? total.totalActualWorkTime : 0]
            ]
                .filter(([, value]) => app === "projects" && hours(value))
                .map(([text, value]) => ec.resource.expand(text, "", {hours: hours(value)}))
                .join(", "),
            // subItemId, not workEffortId, which would stand in for the screen's own item in the links of a row
            list: others.slice(0, shown.length).map(({workEffortId: subItemId, ...child}) => ({
                ...child,
                subItemId,
                parentWorkEffortId: ""
            }))
        },
        links: links.map(link => {
            const other = linked.find(({workEffortId: id}) => id === link.otherId)
            const task = others.slice(shown.length).find(({workEffortId: id}) => id === link.otherId)
            return {
                ...link,
                text: link.otherId + " " + (other.workEffortName || ""),
                url: task?.url || null,
                statusId: other.statusId,
                statusLabel: task?.statusLabel || L(statusText(other.statusId)),
                statusColor: task?.statusColor || "grey-7",
                isDone: DONE.includes(other.statusId)
            }
        }),
        // the peek pane has no Time box, but its timer button says whether one runs
        time: shows.time || may.timer ? time(workEffortId, app, vis) : null,
        requests: shows.requests ? requests : [],
        records: shows.records ? recordsOf(workEffortId, shows.requests ? [] : requests) : [],
        hasRequirements:
            !!shows.requirements && count("mantle.request.requirement.WorkRequirementFulfillment", {workEffortId}) > 0,
        hasFiles: !!shows.files && count(WORK + "Content", {workEffortId}) > 0,
        hasCode:
            usesCode &&
            ["GitRef", "GitCommit", "GitMergeRequest"].some(name => find(WORK + name, {workEffortId}).limit(1).count() > 0),
        recurrence,
        issue: shows.issue ? issueOf(taskIssue) : null
    }
}

// A field of a work item (item) as it is edited in its place: its value, whether it may be cleared, and the options of one that has
// them. A status is one that it may be moved to. Several assignees are no one value, so are not edited so.
function fieldValue(item, field, app) {
    const {workEffortId} = item
    const rule = edit.isField(field) ? edit.fieldRules(item, app)[field] : null
    if (!rule?.shown) {
        ec.message.addError(ec.resource.expand("${field} is not a field of a work item", "", {field}))
        return {}
    }
    const value = edit.values(workEffortId)[field]
    if (field === "assignees" && edit.listOf(value).length > 1) {
        ec.message.addError(ec.resource.expand("Several people are assigned to ${workEffortId}: change them with Edit", "", {workEffortId: refOf(item)}))
        return {}
    }
    if (WIDGETS[field] !== "select" && field !== "status") return {value, allowEmpty: !rule.required}
    const options = edit.optionsOf(field, item, app, value)
    return {
        selected: value,
        options: (rule.required ? options : [{key: "", text: L("None")}, ...options]).map(({key, text}) => ({value: key, label: text}))
    }
}

;({page, visibleOf, pageUrl, fieldValue, factText: (field, value) => edit.textOf(field, value) || "–"})
