// ProjectDetail and its tabs (screen/Projects/Projects/ProjectDetail.xml and ProjectDetail/, StatusReport.xml;
// service/ironstone/projects/ProjectServices.xml; design-projects.md §4 ProjectDetail, ProjectOverview, ProjectWorkItems, ProjectTeam,
// ProjectFiles, ProjectSettings, §14 the status report; impl-projects.md P2) on the Projects demo
// (data/demo/30Projects.xml): the header (status stages, health, numbers, the primary action by status), the overview's
// boxes, the Work items tab with the project fixed, a status update setting the health, the team's members, the settings boxes,
// the status report printed, the project the team may not see or manage, clone and save as template, and an empty project
// deleted. The spec makes its own projects (keys BT…) and moves back what it changes on the demo's. Authorization stays on.
// Run: ./moq test mr-boss --spec ProjectDetail
const webroot = "component://webroot/screen/webroot.xml"
const projectsRoot = "component://mr-boss/screen/Projects.xml"
const {linkTo} = ec.resource.script("component://mr-boss/test/LinksLib.js")

// a screen as the client fetches it (lastStandalone true: the last level alone, a tab; 2: the detail's own level, its header)
function render(path, parameters, mode, standalone) {
    const str = ec.screen.makeTest().rootScreen(webroot).renderMode(mode || "qvt").withStaticData().render(path,
            Object.assign({ lastStandalone: standalone || "true" }, parameters || {}), null)
    const output = String(str.output || "")
    ec.message.clearErrors()
    return { status: str.status, errors: str.errorMessages.join(" | "), output, broken: /Error rendering|Exception in render/.test(output) }
}
function post(path, parameters) {
    const str = ec.screen.makeTest().rootScreen(projectsRoot).render(path, parameters || {}, "post")
    const output = String(str.output || "")
    ec.message.clearErrors()
    return { status: str.status, errors: str.errorMessages.join(" | "), messages: str.messages ? str.messages.join(" | ") : "", output }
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
const current = (entityName, fields) => sys(() => Array.from(ec.entity.find(entityName).condition(fields)
        .condition(ec.entity.conditionFactory.makeConditionDate("fromDate", "thruDate", null)).list()))
// a status set as it was, past the flow (the framework checks a status change against the flows)
const setStatus = (workEffortId, statusId) => sys(() => { const row = ec.entity.find("mantle.work.effort.WorkEffort").condition("workEffortId", workEffortId).one(); row.statusId = statusId; row.update() })
const settingOf = (workEffortId, settingTypeEnumId) => one("mantle.work.effort.WorkEffortSetting", { workEffortId, settingTypeEnumId })?.settingValue ?? null
const profileOf = (workEffortId) => one("mantle.work.effort.ProjectProfile", { workEffortId }) || {}

// takes out what the spec made (projects with their items and links, or single items), so the specs after it (Commons' task
// lists, WorkItems) see the demo as it was
function removeWorkEfforts(projectIds, itemCondition) {
    sys(() => {
        const cf = ec.entity.conditionFactory
        const conds = projectIds.map((id) => cf.makeCondition([cf.makeCondition("workEffortId", "equals", id), cf.makeCondition("rootWorkEffortId", "equals", id)], "or"))
        if (itemCondition) conds.push(itemCondition)
        if (!conds.length) return
        const rows = Array.from(ec.entity.find("mantle.work.effort.WorkEffort").condition(cf.makeCondition(conds, "or")).list())
        const ids = rows.map((row) => row.workEffortId)
        if (!ids.length) return
        for (const entityName of ["mantle.work.effort.WorkEffortParty", "mantle.work.effort.ProjectProfile", "mantle.work.effort.WorkEffortSetting", "mantle.work.effort.WorkEffortCategoryAppl",
                "mantle.work.effort.WorkEffortUpdate", "mantle.work.effort.WorkEffortCommEvent", "mantle.work.effort.WorkEffortGitRepository",
                "mantle.humanres.rate.RateAmount", "mantle.work.effort.WorkEffortRecurrence"])
            ec.entity.find(entityName).condition("workEffortId", "in", ids).deleteAll()
        ec.entity.find("mantle.work.effort.WorkEffortAssoc").condition("workEffortId", "in", ids).deleteAll()
        ec.entity.find("mantle.work.effort.WorkEffortAssoc").condition("toWorkEffortId", "in", ids).deleteAll()
        for (const row of rows) if (row.parentWorkEffortId || row.rootWorkEffortId) { row.parentWorkEffortId = null; row.rootWorkEffortId = null; row.update() }
        ec.entity.find("mantle.work.effort.WorkEffort").condition("workEffortId", "in", ids).deleteAll()
        for (const id of projectIds) ec.entity.find("moqui.entity.SequenceValueItem").condition("seqName", "Project_" + id).deleteAll()
    })
}

spec({
    setupSpec() { login("john.doe") },
    cleanupSpec() {
        removeWorkEfforts(["BTCLONE", "BTTPL", "BTEMPTY", "BTJOE"], ec.entity.conditionFactory.makeCondition("workEffortName", "like", "BOSS_TEST From the project tab%"))
        // the status update posted on IRON
        sys(() => {
            const ids = Array.from(ec.entity.find("mantle.party.communication.CommunicationEvent").condition("communicationEventTypeId", "StatusUpdate")
                    .condition("body", "like", "BOSS_TEST%").list()).map((row) => row.communicationEventId)
            if (ids.length) for (const entityName of ["mantle.work.effort.WorkEffortUpdate", "mantle.work.effort.WorkEffortCommEvent"])
                ec.entity.find(entityName).condition("communicationEventId", "in", ids).deleteAll()
        })
    },
})

feature("the header of ACME: its status, health, client, manager and numbers, and in progress the status update is the primary action", {
    when() {
        const header = sys(() => call("ironstone.projects.ProjectServices.get#ProjectHeader", { workEffortId: "ACME" })).header
        const planning = sys(() => call("ironstone.projects.ProjectServices.get#ProjectHeader", { workEffortId: "HIRE" })).header
        const joe = as("joe.developer", () => sys(() => call("ironstone.projects.ProjectServices.get#ProjectHeader", { workEffortId: "HIRE" })))
        const joeAcme = as("joe.developer", () => sys(() => call("ironstone.projects.ProjectServices.get#ProjectHeader", { workEffortId: "ACME" })))
        // joe as a manager of ACME by his role on it, without the permission of money
        const role = { workEffortId: "ACME", partyId: "ORG_ZIZI_JD", roleTypeId: "Manager", fromDate: new Date(1000) }
        sys(() => call("create#mantle.work.effort.WorkEffortParty", role))
        const manager = as("joe.developer", () => sys(() => ({ header: call("ironstone.projects.ProjectServices.get#ProjectHeader", { workEffortId: "ACME" }).header,
            budget: call("ironstone.projects.ProjectServices.get#ProjectOverview", { workEffortId: "ACME" }).overview.timeBudget,
            milestone: call("ironstone.projects.PlanningServices.get#PlanItemAccess", { workEffortId: "ACME-MS-1" }).plan })))
        sys(() => ec.entity.find("mantle.work.effort.WorkEffortParty").condition(role).deleteAll())
        const budget = sys(() => call("ironstone.projects.ProjectServices.get#ProjectOverview", { workEffortId: "ACME" })).overview.timeBudget
        return { header, planning, joe, joeAcme, manager, budget }
    },
    then({ header, planning, joe, joeAcme, manager, budget }) {
        header.statusLabel == "In Progress"
        header.healthLabel == "At risk"
        header.healthDateText == "Oct 16"
        header.clientName == "Another Company Making Everything"
        header.managerName == "John Doe"
        header.openItems == 5
        header.nextMilestoneName == "Go live"
        header.hoursText == "32 of 160 h"
        header.canManage == true
        header.primaryAction.kind == "update"
        header.otherMoves.map((move) => move.statusId).sort() == ["WeCancelled", "WeComplete", "WeOnHold"]
        header.modules == ["requests", "time", "money", "client"]
        planning.primaryAction.kind == "status"
        planning.primaryAction.statusId == "WeApproved"
        planning.primaryAction.label == "Approve"
        joe.visible == false
        joeAcme.visible == true
        joeAcme.header.canManage == false
        joeAcme.header.budgetUsedText == ""
        // the hours for who manages the project, its money for who manages money too
        manager.header.canManage == true
        manager.header.hoursText == header.hoursText && manager.budget.actualText == budget.actualText
        header.budgetUsedText != "" && manager.header.budgetUsedText == ""
        budget.clientBudgetText != "" && manager.budget.clientBudgetText == ""
        manager.budget.clientUsedText == "" && manager.budget.profitText == ""
        manager.milestone.workEffortId == "ACME-MS-1" && !("actualCost" in manager.milestone) && !("totalClientCostAllowed" in manager.milestone)
    },
})

feature("ProjectDetail renders in qvt with its title row, numbers, tabs and the overview's boxes; the team sees no Settings tab", {
    when() {
        return { acme: render("apps/Projects/Projects/ProjectDetail", { workEffortId: "ACME" }, "qvt", "2"),
            acmeOverview: render("apps/Projects/Projects/ProjectDetail/Overview", { workEffortId: "ACME" }),
            iron: render("apps/Projects/Projects/ProjectDetail/Overview", { workEffortId: "IRON" }),
            menu: ec.screen.makeTest().rootScreen(webroot).render("menuData/apps/Projects/Projects/ProjectDetail/Overview", { workEffortId: "IRON" }, null).output,
            joeMenu: as("joe.developer", () => ec.screen.makeTest().rootScreen(webroot).render("menuData/apps/Projects/Projects/ProjectDetail/Overview", { workEffortId: "IRON" }, null).output),
            joe: as("joe.developer", () => render("apps/Projects/Projects/ProjectDetail", { workEffortId: "IRON" }, "qvt", "2")),
            joeOverview: as("joe.developer", () => render("apps/Projects/Projects/ProjectDetail/Overview", { workEffortId: "IRON" })),
            hidden: as("joe.developer", () => render("apps/Projects/Projects/ProjectDetail", { workEffortId: "HIRE" }, "qvt", "2")),
            joeSettings: as("joe.developer", () => render("apps/Projects/Projects/ProjectDetail/Settings", { workEffortId: "IRON" })) }
    },
    then({ acme, acmeOverview, iron, menu, joeMenu, joe, joeOverview, hidden, joeSettings }) {
        acme.status == 200
        acme.errors == ""
        !acme.broken
        acme.output.includes("Acme customer portal")
        acme.output.includes("ProjectStatusBar")
        acme.output.includes("Post update")
        acme.output.includes("Print status report")
        acme.output.includes("Open items")
        acme.output.includes("Budget used")
        // screen links, not literal /apps or /qapps paths (PPL-UI-001 class): the status report's print in a new window, and the
        // number cards to the WorkItems tab, the next milestone and the project's unbilled time
        linkTo(acme.output, "Projects/StatusReport").includes("renderMode=html-print") && linkTo(acme.output, "Projects/StatusReport").includes('target="_blank"')
        linkTo(acme.output, "ProjectDetail/WorkItems").includes("list=open") && linkTo(acme.output, "Projects/MilestoneDetail").includes("workEffortId=ACME-MS-")
        linkTo(acme.output, "Billing/Unbilled").includes("rootWorkEffortId=ACME")
        // the overview, the default tab, as the client loads it alone
        acmeOverview.status == 200
        acmeOverview.errors == ""
        !acmeOverview.broken
        acmeOverview.output.includes("Sign-in is late by a week")
        acmeOverview.output.includes("Go live")
        acmeOverview.output.includes("Customer sign-in")
        acmeOverview.output.includes("Time and budget")
        acmeOverview.output.includes("ProjectChatter")
        /data: \{labels: \[&quot;[^"']+&quot;\], datasets/.test(acmeOverview.output)
        iron.status == 200
        !iron.broken
        iron.output.includes("Sprint 2 started on time")
        iron.output.includes("Work items")
        iron.output.includes("Joe Developer")
        menu.includes("\"Team\"")
        menu.includes("\"Settings\"")
        menu.includes("\"Work items\"")
        joeMenu.includes("\"Team\"")
        !joeMenu.includes("\"Settings\"")
        joe.status == 200
        !joe.broken
        !joe.output.includes("Post update")
        !joe.output.includes("Budget used")
        // a member who does not manage it has the boxes too
        joeOverview.errors == ""
        joeOverview.output.includes("Next milestones and releases") && joeOverview.output.includes("Recent activity")
        !joeOverview.output.includes("Time and budget")
        hidden.output.includes("is not available")
        joeSettings.status != 200 || joeSettings.output.includes("not authorized") || joeSettings.errors != ""
    },
})

feature("the Work items tab is WorkItems with the project fixed, its links absolute, its quick add into the project", {
    when() {
        const tab = render("apps/Projects/Projects/ProjectDetail/WorkItems", { workEffortId: "IRON", list: "all" })
        const added = post("Projects/ProjectDetail/WorkItems/quickAdd", { workEffortId: "IRON", workEffortName: "BOSS_TEST From the project tab",
            projectId: "IRON", purposeEnumId: "WepTask", keep: "{\"list\":\"open\",\"rootWorkEffortId\":\"IRON\"}" })
        const made = sys(() => Array.from(ec.entity.find("mantle.work.effort.WorkEffort").condition("workEffortName", "BOSS_TEST From the project tab").list()))
        // what a form or a posting link of the tab posts has the project, without which ProjectDetail's page is not shown again
        const sends = (id) => (tab.output.match(new RegExp("<m-form[^>]*" + id + "[\\s\\S]*?</m-form>")) || [""])[0]
        return { tab, added, made, forms: ["WorkItemFindBar", "NewWorkItem", "rowTimer"].filter((id) => !/workEffortId\W+(value=")?IRON\W/.test(sends(id).replace(/&\w+;/g, "'"))) }
    },
    then({ tab, added, made, forms }) {
        forms == []
        tab.status == 200
        tab.errors == ""
        !tab.broken
        tab.output.includes("Expand and collapse rows")
        !tab.output.includes("Customer sign-in")
        tab.output.includes("/Projects/WorkItems/WorkItemDetail")
        added.errors == ""
        made.length == 1
        made[0].rootWorkEffortId == "IRON"
    },
})

feature("a status update by the manager sets the health, shows on the overview and tells the members", {
    when() {
        const posted = post("Projects/ProjectDetail/postUpdate", { workEffortId: "IRON", healthEnumId: "WehAtRisk", percentComplete: "25",
            body: "BOSS_TEST The timer needs another week." })
        const health = one("mantle.work.effort.WorkEffort", { workEffortId: "IRON" }).healthEnumId
        const overview = sys(() => call("ironstone.projects.ProjectServices.get#ProjectOverview", { workEffortId: "IRON" })).overview
        const notes = sys(() => Array.from(ec.entity.find("moqui.security.user.NotificationMessage").condition("topic", "ProjectStatusUpdate").list()))
                .filter((row) => { try { return JSON.parse(row.messageJson).workEffortId === "IRON" } catch (e) { return false } })
        // back: on track, as the demo has it
        sys(() => call("update#mantle.work.effort.WorkEffort", { workEffortId: "IRON", healthEnumId: "WehOnTrack" }))
        return { posted, health, overview, notes }
    },
    then({ posted, health, overview, notes }) {
        posted.errors == ""
        health == "WehAtRisk"
        overview.updateList[0].body == "BOSS_TEST The timer needs another week."
        overview.updateList[0].percentComplete == 25
        overview.updateList.length >= 2
        overview.activityList.some((entry) => entry.kind === "update")
        notes.length >= 1
    },
})

feature("the primary action moves a project along the Default flow, and a project the user does not manage is refused", {
    when() {
        const approved = post("Projects/ProjectDetail/changeStatus", { workEffortId: "HIRE", statusId: "WeApproved" })
        const status = one("mantle.work.effort.WorkEffort", { workEffortId: "HIRE" }).statusId
        setStatus("HIRE", "WeInPlanning")
        const joe = as("joe.developer", () => post("Projects/ProjectDetail/changeStatus", { workEffortId: "ACME", statusId: "WeOnHold" }))
        return { approved, status, joe, acme: one("mantle.work.effort.WorkEffort", { workEffortId: "ACME" }).statusId }
    },
    then({ approved, status, joe, acme }) {
        approved.errors == ""
        status == "WeApproved"
        joe.errors.includes("Only the managers of ACME")
        acme == "WeInProgress"
    },
})

feature("the Team tab: the members with their roles, the client contacts and the allocations; a member added and ended by the manager", {
    when() {
        const tab = render("apps/Projects/Projects/ProjectDetail/Team", { workEffortId: "ACME" })
        const team = sys(() => call("ironstone.projects.ProjectServices.get#ProjectTeam", { workEffortId: "ACME" }))
        const added = post("Projects/ProjectDetail/Team/addMember", { workEffortId: "ACME", partyId: "ORG_ZIZI_BD", roleTypeId: "QualityAnalyst" })
        const key = { workEffortId: "ACME", partyId: "ORG_ZIZI_BD", roleTypeId: "QualityAnalyst" }
        const currentAssignments = current("mantle.work.effort.WorkEffortParty", key)
        const after = currentAssignments.length
        const ended = post("Projects/ProjectDetail/Team/endMember", { ...key, workEffortPartyId: currentAssignments[0].workEffortPartyId })
        const left = current("mantle.work.effort.WorkEffortParty", { workEffortId: "ACME", partyId: "ORG_ZIZI_BD", roleTypeId: "QualityAnalyst" }).length
        return { tab, team, added, after, ended, left }
    },
    then({ tab, team, added, after, ended, left }) {
        tab.status == 200
        tab.errors == ""
        !tab.broken
        tab.output.includes("Add member")
        tab.output.includes("Client contacts")
        // the Allocations box on the resource demo (data/demo/35ProjectReportsAndResources.xml), with the placeholder to staff
        tab.output.includes("Allocations · 4") && tab.output.includes("Ana Designer") && tab.output.includes("To staff")
        tab.output.includes("Request allocation")
        linkTo(tab.output, "Resources/TeamPlanner").includes("rootWorkEffortId=ACME") && linkTo(tab.output, "Resources/Allocations").includes("list=unstaffed")
        team.memberList.map((row) => row.name).includes("Joe Developer")
        team.memberList.find((row) => row.name === "John Doe").roleText == "Project Manager"
        team.clientList.map((row) => row.roleTypeId).sort() == ["ClientBilling", "ClientManager", "Customer"]
        !team.memberList.some((row) => row.roleTypeId === "Vendor")
        team.roleOptions.some((option) => option.key === "Programmer")
        !team.roleOptions.some((option) => option.key === "Customer")
        added.errors == ""
        after == 1
        ended.errors == ""
        left == 0
    },
})

feature("the Activity tab has what moved in the project by day, filtered by kind, person and day, a page after the other", {
    when() {
        const tab = render("apps/Projects/Projects/ProjectDetail/Activity", { workEffortId: "IRON" })
        const { page, latest } = ec.resource.script("component://mr-boss/service/ironstone/projects/ProjectActivity.js")
        const of = (parameters) => sys(() => page({ projectId: "IRON", ...parameters }))
        const whole = of({ pageSize: 200 }).entryList.map((entry) => entry.key)
        const pages = [of({ pageSize: 5 })]
        while (pages[pages.length - 1].olderBefore && pages.length < 60) pages.push(of({ pageSize: 5, before: pages[pages.length - 1].olderBefore }))
        const all = pages.flatMap((found) => found.entryList)
        const some = all.find((entry) => entry.kind === "commit") || all[0]
        const day = ec.l10n.format(new Date(some.date), "yyyy-MM-dd")
        const until = of({ until: day }).entryList[0]
        const kinds = (found) => Array.from(new Set(found.entryList.map((entry) => entry.kind)))
        const joe = as("joe.developer", () => [render("apps/Projects/Projects/ProjectDetail/Activity", { workEffortId: "HIRE", lastStandalone: "true" }, "html").output])
        // what an entry is on opens where its reader may go: a component's page is the Settings, which only managers have
        const plans = sys(() => ["Milestone", "Component", "Sprint", "Release"].map((kind) => call("mantle.work.ProjectServices.create#" + kind, { rootWorkEffortId: "IRON", workEffortName: "BOSS_TEST moved " + kind,
            ...(kind === "Sprint" ? { estimatedStartDate: "2027-05-03 00:00:00", estimatedCompletionDate: "2027-05-14 00:00:00" } : {}) }).workEffortId))
        const links = () => plans.map((id) => (of({ kinds: "change", pageSize: 40 }).entryList.find((entry) => entry.workEffortId === id) || {}).itemUrl).map((url) => url && url.replace(/^.*\//, "").replace(/=.*/, ""))
        const [managerLinks, memberLinks] = [links(), as("joe.developer", links)]
        plans.forEach((workEffortId) => sys(() => call("update#mantle.work.effort.WorkEffort", { workEffortId, statusId: "WeCancelled" })))
        return { managerLinks, memberLinks, tab, all, whole, pageCount: pages.length, day, until: ec.l10n.format(new Date(until.date), "yyyy-MM-dd"), oneKind: kinds(of({ projectId: "ACME", kinds: "comment,nothing" })), twoKinds: of({ kinds: ["comment", "time"] }).find.kinds, joe,
            byJoe: Array.from(new Set(of({ partyId: "ORG_ZIZI_JD" }).entryList.map((entry) => entry.authorName))), box: sys(() => latest("IRON", 10)).length }
    },
    then({ managerLinks, memberLinks, tab, all, whole, pageCount, day, until, oneKind, twoKinds, byJoe, box, joe }) {
        [tab.status, tab.errors, tab.broken] == [200, "", false]
        ["ActivityFilter", "ActivityList"].filter((name) => !tab.output.includes(name)) == []
        pageCount > 1
        all.map((entry) => entry.key) == whole
        until == day
        oneKind == ["comment"]
        byJoe == ["Joe Developer"]
        box == 10
        joe[0].includes("ActivityList") == false
        managerLinks == ["MilestoneDetail?workEffortId", "Settings?workEffortId", "SprintDetail?workEffortId", "ReleaseDetail?workEffortId"]
        memberLinks == ["MilestoneDetail?workEffortId", "", "SprintDetail?workEffortId", "ReleaseDetail?workEffortId"]
        twoKinds == "comment,time"
    },
})

feature("a component of a project: added, changed in its place and closed by who manages it, and its lead gets a new item with no assignee", {
    when() {
        const at = "Projects/ProjectDetail/Settings/"
        const add = (more) => post(at + "addComponent", { workEffortId: "IRON", componentName: "BOSS_TEST Api", ...more })
        const byJoe = as("joe.developer", () => add({}).errors)
        const added = [add({ leadPartyId: "ORG_ZIZI_JD" }).errors, add({ componentName: "boss_test api" }).errors]
        const { workEffortId: componentId } = one("mantle.work.effort.WorkEffort", { workEffortName: "BOSS_TEST Api" })
        const make = (title, more) => sys(() => call("ironstone.projects.WorkItemServices.create#WorkItem",
            { rootWorkEffortId: "IRON", values: { title: "BOSS_TEST From the project tab " + title, component: componentId, ...more } }))
        const assignees = ({ workEffortId }) => current("mantle.work.effort.WorkEffortParty", { workEffortId, roleTypeId: "Assignee" }).map((row) => row.partyId)
        const items = [make("1"), make("2", { assignees: "EX_JOHN_DOE" })]
        // a copy without the people is a new item as well
        items.push(sys(() => call("ironstone.projects.WorkItemServices.copy#WorkItem", { workEffortId: items[1].workEffortId, parts: [] })))
        const to = items.map(assignees)
        const tab = render("apps/Projects/Projects/ProjectDetail/Settings", { workEffortId: "IRON" })
        const shown = () => sys(() => Array.from(call("ironstone.projects.PlanningServices.get#ProjectComponents", { workEffortId: "IRON" }).componentList)
            .filter((row) => row.componentId === componentId).map(({ name, description, leadText, openCount, closed }) => [name, description, leadText, openCount, closed])[0])
        const save = (field, value, currentValue) => { const { output, errors } = post(at + "saveComponent", { workEffortId: "IRON", componentId, field, value, currentValue }); return errors || JSON.parse(output).valueText }
        const lead = JSON.parse(post(at + "componentValue", { workEffortId: "IRON", componentId, field: "lead" }).output)
        const first = shown()
        const saves = [save("description", "What others call", ""), save("name", "BOSS_TEST Server", "BOSS_TEST Api"), save("lead", "", "ORG_ZIZI_JD"),
            save("description", "Late", "")]
        const second = shown()
        const offered = () => sys(() => Array.from(call("ironstone.projects.WorkItemServices.get#PlanItemOptions",
            { rootWorkEffortId: "IRON", workEffortTypeEnumId: "WetComponent" }).optionList).some((option) => Object.values(option).includes(componentId)))
        const toggled = ["Y", "N"].map((closed) => [post(at + "closeComponent", { workEffortId: "IRON", componentId, closed }).errors, offered(), shown()[4]])
        const joeSaves = as("joe.developer", () => save("name", "Mine", "BOSS_TEST Server"))
        removeWorkEfforts([], ec.entity.conditionFactory.makeCondition("workEffortId", "in", [componentId, ...items.map((item) => item.workEffortId)]))
        return { byJoe, added, messages: items.map((item) => item.message), to, tab, lead, first, second, saves, toggled, joeSaves }
    },
    then({ byJoe, added, messages, to, tab, lead, first, second, saves, toggled, joeSaves }) {
        byJoe != ""
        added[0] == ""
        added[1].includes("has a component boss_test api already")
        to == [["ORG_ZIZI_JD"], ["EX_JOHN_DOE"], ["ORG_ZIZI_JD"]]
        messages[0].includes("assigned to Joe Developer, who leads BOSS_TEST Api")
        [1, 2].map((index) => messages[index].includes("who leads")) == [false, true]
        [tab.status, tab.errors, tab.broken] == [200, "", false]
        ["Modules", "Client access", "Close or delete", "BOSS_TEST Api", "ComponentLead_"].filter((text) => !tab.output.includes(text)) == []
        lead.selected == "ORG_ZIZI_JD"
        lead.options.length > 1
        first == ["BOSS_TEST Api", "", "Joe Developer", 3, false]
        saves.slice(0, 3) == ["What others call", "BOSS_TEST Server", "–"]
        saves[3].includes("changed meanwhile")
        second == ["BOSS_TEST Server", "What others call", "", 3, false]
        toggled == [["", false, true], ["", true, false]]
        joeSaves != "Mine" && joeSaves != ""
    },
})

// the form's picker asks for the label of a client whom another who fills it in too has just chosen
feature("the client search of the Settings tab finds the organization whose partyId is asked for, and none that is disabled or another user's own", {
    when() {
        const parties = [["BOSS_TEST_CLIENT", {}], ["BOSS_TEST_CLIENT_OFF", { disabled: "Y" }], ["BOSS_TEST_CLIENT_OWN", { privateOwnerUserId: "ORG_ZIZI_JD" }]]
        sys(() => parties.forEach(([partyId, more]) => {
            ec.entity.makeValue("mantle.party.Party").setAll({ partyId, partyTypeEnumId: "PtyOrganization", ...more }).createOrUpdate()
            ec.entity.makeValue("mantle.party.Organization").setAll({ partyId, organizationName: "Zebrawood Clinic" }).createOrUpdate()
        }))
        const search = (term) => JSON.parse(String(ec.screen.makeTest().rootScreen(projectsRoot)
            .render("Projects/ProjectDetail/Settings/clientSearch", { workEffortId: "IRON", term, selected: term }, "get").output))
        try {
            return { byKey: parties.map(([partyId]) => search(partyId)), byName: search("zebrawood"), all: search("").length }
        } finally {
            sys(() => parties.forEach(([partyId]) => ["Organization", "Party"].forEach((name) => ec.entity.find("mantle.party." + name).condition("partyId", partyId).deleteAll())))
        }
    },
    then({ byKey, byName, all }) {
        byKey == [[{ value: "BOSS_TEST_CLIENT", label: "Zebrawood Clinic" }], [], []]
        byName == [{ value: "BOSS_TEST_CLIENT", label: "Zebrawood Clinic" }]
        all > 1
    },
})

feature("the Settings tab saves the general fields, the modules, the work item settings and the client access; Files and the status report render", {
    when() {
        const general = post("Projects/ProjectDetail/Settings/saveGeneral", { workEffortId: "HIRE", workEffortName: "Hiring plan 2027", purposeEnumId: "WepPrOrgMgmt",
            priority: "4", visibilityEnumId: "WevWorkGroup", estimatedStartDate: "2026-11-02", estimatedCompletionDate: "2027-01-29", description: "The roles to hire next year and when." })
        const circular = post("Projects/ProjectDetail/Settings/saveGeneral", { workEffortId: "ACME", workEffortName: "Acme customer portal", visibilityEnumId: "WevGeneral",
            parentWorkEffortId: "ACMEAPP" })
        const modules = post("Projects/ProjectDetail/Settings/saveValues", { workEffortId: "HIRE", box: "modules", modules: ["time", "docs"] })
        const items = post("Projects/ProjectDetail/Settings/saveValues", { workEffortId: "HIRE", box: "workItems", workItemTypes: ["WepTask", "WepDocument"],
            statusFlowId: "WorkEffortDevelopment", estimateUnit: "points", shareNewItems: "Y" })
        const client = post("Projects/ProjectDetail/Settings/saveValues", { workEffortId: "HIRE", box: "clientAccess", clientSignIn: "Y" })
        // a flow of a type, with an item left where its flow does not go; a flow of other work is no choice
        const tested = sys(() => call("mantle.work.TaskServices.create#Task", { rootWorkEffortId: "HIRE", workEffortName: "BOSS_TEST Tested", statusId: "WeInTesting" })).workEffortId
        const typeFlow = (purposeEnumId, value) => post("Projects/ProjectDetail/Settings/saveTypeFlow", { workEffortId: "HIRE", purposeEnumId, value })
        const flows = { stranded: JSON.parse(typeFlow("WepTask", "Default").output), editor: JSON.parse(post("Projects/ProjectDetail/Settings/typeFlowValue", { workEffortId: "HIRE", purposeEnumId: "WepTask" }).output),
            back: JSON.parse(typeFlow("WepTask", "").output), other: typeFlow("WepTask", "WorkEffortOther").errors, none: typeFlow("WepNone", "Default").errors,
            project: post("Projects/ProjectDetail/Settings/saveValues", { workEffortId: "HIRE", box: "workItems", workItemTypes: ["WepTask", "WepDocument"], statusFlowId: "WorkEffortProduction" }).errors,
            member: as("joe.developer", () => typeFlow("WepTask", "Default")).errors }
        sys(() => call("mantle.work.WorkEffortServices.delete#WorkEffort", { workEffortId: tested, deleteWorkEffortParties: true }))
        const types = sys(() => call("ironstone.projects.ProjectServices.get#WorkItemTypes", { rootWorkEffortId: "HIRE" })).offeredList.map((row) => row.enumId)
        const hire = one("mantle.work.effort.WorkEffort", { workEffortId: "HIRE" })
        const saved = { modules: profileOf("HIRE").modules, types: profileOf("HIRE").workItemTypesOffered, unit: settingOf("HIRE", "WstEstimateUnit"),
            share: settingOf("HIRE", "WstShareNewItems"), sprints: settingOf("HIRE", "WstSeveralSprints"), signIn: settingOf("HIRE", "WstClientSignIn"),
            repos: settingOf("HIRE", "WstShareRepositories") }
        // back: the demo has none of these
        sys(() => {
            for (const entityName of ["mantle.work.effort.ProjectProfile", "mantle.work.effort.WorkEffortSetting"])
                ec.entity.find(entityName).condition("workEffortId", "HIRE").deleteAll()
            call("update#mantle.work.effort.WorkEffort", { workEffortId: "HIRE", statusFlowId: null, estimatedCompletionDate: null, priority: 5 })
        })
        const files = render("apps/Projects/Projects/ProjectDetail/Files", { workEffortId: "IRON" })
        const report = render("apps/Projects/Projects/StatusReport", { workEffortId: "ACME" }, "html-print")
        const teamReport = as("joe.developer", () => render("apps/Projects/Projects/StatusReport", { workEffortId: "ACME" }, "html-print"))
        return { flows, general, circular, modules, items, client, types, hire, saved, files, report, teamReport }
    },
    then({ flows, general, circular, modules, items, client, types, hire, saved, files, report, teamReport }) {
        flows.stranded.valueText == "Default"
        flows.stranded.messageInfos[0].message.includes("Open items in a status that their flow does not have: 1.")
        flows.editor.selected == "Default"
        // a flow that another spec made is offered too
        const offered = flows.editor.options.map(({ value }) => value)
        offered[0] == ""
        offered.includes("Default")
        offered.includes("WorkEffortDevelopment")
        !offered.includes("WorkEffortProduction")
        !offered.includes("WorkEffortOther")
        flows.back.valueText == "The project's"
        flows.other.includes("WorkEffortOther is not a status flow that projects take")
        flows.none.includes("WepNone is not a type of work item")
        flows.project.includes("WorkEffortProduction is not a work item flow")
        flows.member != ""
        general.errors == ""
        hire.priority == 4
        hire.statusFlowId == "WorkEffortDevelopment"
        circular.errors.includes("cannot be under itself")
        modules.errors == ""
        items.errors == ""
        client.errors == ""
        saved.modules == "docs,time"
        saved.types == "WepTask,WepDocument"
        saved.unit == "points"
        saved.share == "Y"
        saved.sprints == "N"
        saved.signIn == "Y"
        saved.repos == "N"
        types == ["WepTask", "WepDocument"]
        files.status == 200
        !files.broken
        files.output.includes("ProjectFiles")
        report.status == 200
        report.output.includes("Acme customer portal (ACME)")
        report.output.includes("Sign-in is late by a week")
        report.output.includes("Go live")
        report.output.includes("Time and budget")
        !teamReport.output.includes("Time and budget")
    },
})

feature("clone and save as template make projects from ACME; an empty project is deleted, one with work items is not", {
    when() {
        const cloned = post("Projects/ProjectDetail/cloneProject", { workEffortId: "ACME", isTemplate: "N", newWorkEffortId: "btclone", newWorkEffortName: "BOSS_TEST Acme copy" })
        const copy = one("mantle.work.effort.WorkEffort", { workEffortId: "BTCLONE" })
        const copyItems = sys(() => ec.entity.find("mantle.work.effort.WorkEffort").condition("rootWorkEffortId", "BTCLONE").condition("workEffortTypeEnumId", "WetTask").count())
        const template = post("Projects/ProjectDetail/saveAsTemplate", { workEffortId: "ACME", templateWorkEffortId: "BTTPL", templateName: "BOSS_TEST Portal template" })
        const tpl = one("mantle.work.effort.WorkEffort", { workEffortId: "BTTPL" })
        const blank = sys(() => call("ironstone.projects.ProjectServices.create#NewProject", { workEffortId: "BTEMPTY", workEffortName: "BOSS_TEST Empty" }))
        const notEmpty = post("Projects/ProjectDetail/Settings/deleteProject", { workEffortId: "BTCLONE" })
        const deleted = post("Projects/ProjectDetail/Settings/deleteProject", { workEffortId: "BTEMPTY" })
        return { cloned, copy, copyItems, template, tpl, blank, notEmpty, deleted, gone: one("mantle.work.effort.WorkEffort", { workEffortId: "BTEMPTY" }) == null,
            still: one("mantle.work.effort.WorkEffort", { workEffortId: "BTCLONE" }) != null }
    },
    then({ cloned, copy, copyItems, template, tpl, blank, notEmpty, deleted, gone, still }) {
        cloned.errors == ""
        copy.isTemplate == "N"
        copy.statusId == "WeInPlanning"
        copyItems == 6
        template.errors == ""
        tpl.isTemplate == "Y"
        blank.projectId == "BTEMPTY"
        notEmpty.errors.includes("Only a project with no work items")
        still
        deleted.errors == ""
        gone
    },
})

feature("the Requirements tab shows a member the project's requirements with the work items that meet each, a restricted one only counted; one added there is linked from a work item", {
    when() {
        const REQUIREMENT = "mantle.request.requirement.Requirement", LINK = "mantle.request.requirement.WorkRequirementFulfillment"
        const added = post("Projects/ProjectDetail/Requirements/storeWorkRequirement", { workEffortId: "IRON", wrqSubject: "rootWorkEffortId:IRON",
            description: "BOSS_TEST The guide covers time", reason: "Support" })
        const made = one(REQUIREMENT, { rootWorkEffortId: "IRON", description: "BOSS_TEST The guide covers time" })
        const linked = post("WorkItems/WorkItemDetail/linkWorkRequirement", { workEffortId: "IRON-10", linkWorkEffortId: "IRON-10",
            requirementId: made?.requirementId, fulfillmentTypeEnumId: "WrfDelivers" })
        const links = sys(() => Array.from(ec.entity.find(LINK).condition("requirementId", made?.requirementId || "_NA_").list()))
            .map((row) => row.workEffortId + ":" + row.fulfillmentTypeEnumId)
        // joe is on the project's team, and neither its manager nor a party of the item
        const setVisibility = (visibilityEnumId) => sys(() => ec.entity.find("mantle.work.effort.WorkEffort").condition("workEffortId", "IRON-10")
            .updateAll({ visibilityEnumId }))
        setVisibility("WevRestricted")
        const tab = as("joe.developer", () => render("apps/Projects/Projects/ProjectDetail/Requirements", { workEffortId: "IRON" }))
        // the demo as it was
        setVisibility("WevWorkGroup")
        sys(() => {
            ec.entity.find(LINK).condition("requirementId", made?.requirementId || "_NA_").deleteAll()
            ec.entity.find(REQUIREMENT).condition("requirementId", made?.requirementId || "_NA_").deleteAll()
        })
        return { tab, added, made, linked, links }
    },
    then({ tab, added, made, linked, links }) {
        tab.status == 200
        tab.errors == ""
        !tab.broken
        tab.output.includes("Each work item shows the time logged on it")
        tab.output.includes("Time entry list on a work item (Implements, Complete)")
        tab.output.includes("Every screen works at phone width")
        tab.output.includes("Add requirement")
        tab.output.includes("BOSS_TEST The guide covers time")
        tab.output.includes("1 not shown to you")
        !tab.output.includes("Write the getting started guide")
        added.errors == ""
        made.statusId == "RqmtStApproved"
        made.requirementTypeEnumId == "RqTpWork"
        linked.errors == ""
        links == ["IRON-10:WrfDelivers"]
    },
})
