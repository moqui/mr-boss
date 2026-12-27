// The Projects settings pages (screen/Projects/Settings/Index.xml, WorkItemTypes.xml, Workflows.xml, Labels.xml, Templates.xml;
// service/ironstone/projects/ProjectServices.xml; design-projects.md §12; impl-projects.md P2) on the Projects demo
// (data/demo/30Projects.xml, Biziwork Services' settings): the index; the work item types offered, their order and icons
// and a type of the organization's own, which QuickCreate then offers; a move of the Development flow added and removed and a
// status's color set and cleared; labels made, renamed, merged and deleted; templates listed and made. The team may change none.
// The spec puts back what it changes on the demo. Authorization stays on.
// Run: ./moq test mr-boss --spec ProjectsSettings
const webroot = "component://webroot/screen/webroot.xml"
const projectsRoot = "component://mr-boss/screen/Projects.xml"

function render(path, parameters, mode) {
    const str = ec.screen.makeTest().rootScreen(webroot).renderMode(mode || "qvt").withStaticData().render(path, Object.assign({ lastStandalone: "true" }, parameters || {}), null)
    const output = String(str.output || "")
    ec.message.clearErrors()
    return { status: str.status, errors: str.errorMessages.join(" | "), output, broken: /Error rendering|Exception in render/.test(output) }
}
function post(path, parameters) {
    const str = ec.screen.makeTest().rootScreen(projectsRoot).render(path, parameters || {}, "post")
    ec.message.clearErrors()
    return { status: str.status, errors: str.errorMessages.join(" | "), output: String(str.output || "") }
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
const types = (rootWorkEffortId) => sys(() => call("ironstone.projects.ProjectServices.get#WorkItemTypes", rootWorkEffortId ? { rootWorkEffortId } : {}))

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
        removeWorkEfforts(["BTIRON", "BTBLANK", "BTJOE"])
        sys(() => ec.entity.find("moqui.basic.Enumeration").condition("enumTypeId", "WorkEffortPurpose").condition("description", "like", "BOSS_TEST%").deleteAll())
    },
})

feature("the settings index and each page render for a manager; the team is denied them", {
    when() {
        const pages = {}
        for (const page of ["Index", "WorkItemTypes", "Workflows", "Labels", "Templates"]) pages[page] = render(`apps/Projects/Settings/${page}`, {})
        return { pages, joe: as("joe.developer", () => render("apps/Projects/Settings/Labels", {})) }
    },
    then({ pages, joe }) {
        Object.values(pages).every((page) => page.status == 200 && page.errors == "" && !page.broken)
        pages.Index.output.includes("Projects settings")
        pages.Index.output.includes("Work item types")
        pages.WorkItemTypes.output.includes("Bug Fix")
        pages.WorkItemTypes.output.includes("Stop offering")
        pages.Workflows.output.includes("In Review")
        pages.Workflows.output.includes("Work statuses")
        pages.Workflows.output.includes("Workflows/linkMove")
        pages.Workflows.output.includes("Workflows/Move")
        /<q-chip [^>]*class="q-ma-none m-tonal text-[a-z-]+"[^>]*>Services<\/q-chip>/.test(pages.Labels.output)
        pages.Templates.output.includes("Client web site")
        joe.status != 200 || joe.errors != "" || !joe.output.includes("Work item labels")
    },
})

feature("the work item types: stop offering one, move one up, set an icon and a description template and add a type of our own, which QuickCreate offers", {
    when() {
        const before = types().offeredList.map((row) => row.enumId)
        const stopped = post("Settings/WorkItemTypes/changeType", { enumId: "WepSupport", change: "stop" })
        const up = post("Settings/WorkItemTypes/changeType", { enumId: "WepDocument", change: "up" })
        const icon = post("Settings/WorkItemTypes/changeType", { enumId: "WepTask", change: "icon", icon: "sym_o_check_circle" })
        const made = post("Settings/WorkItemTypes/createType", { label: "BOSS_TEST Spike", icon: "sym_o_science" })
        const template = (text) => post("Settings/WorkItemTypes/saveTemplate", { enumId: "WepFix", template: text })
        const offered = (type) => post("WorkItems/NewItem/template", { type }).output
        const texts = [template("Steps:\n\n1. <first>\n").errors, offered("WepFix")]
        // another change of the types keeps it
        post("Settings/WorkItemTypes/changeType", { enumId: "WepTask", change: "icon", icon: "sym_o_check_circle" })
        texts.push(offered("WepFix"), offered("WepTask"), template("").errors, offered("WepFix"))
        const after = types()
        // QuickCreate is server-static (impl-projects.md P11): its qvt template holds every kind's form, so the offered types are
        // read from the server's merge (html)
        const quick = render("apps/Projects/QuickCreate", { kind: "workItem", rootWorkEffortId: "IRON" }, "html")
        const byJoe = as("joe.developer", () => sys(() => { try { call("ironstone.projects.ProjectServices.store#WorkItemTypes", { offered: ["WepTask"] }); return null }
            catch (e) { ec.message.clearErrors(); return String(e.message) } }))
        // back: the organization's setting as the demo had it (none)
        sys(() => call("mantle.work.ProjectPolicyServices.store#ProjectSetting", { organizationPartyId: "ORG_ZIZI_SERVICES", settingTypeId: "ProjWorkItemTypes", setting: {} }))
        return { texts, before, stopped, up, icon, made, after, quick, byJoe, restored: types().offeredList.map((row) => row.enumId) }
    },
    then({ texts, before, stopped, up, icon, made, after, quick, byJoe, restored }) {
        texts == ["", "Steps:\n\n1. <first>", "Steps:\n\n1. <first>", "", "", ""]
        before == ["WepTask", "WepFix", "WepNewFeature", "WepFeatureEnhance", "WepDocument", "WepSupport"]
        stopped.errors == ""
        up.errors == ""
        icon.errors == ""
        made.errors == ""
        const offered = after.offeredList.map((row) => row.enumId)
        offered.slice(0, 5) == ["WepTask", "WepFix", "WepNewFeature", "WepDocument", "WepFeatureEnhance"]
        !offered.includes("WepSupport")
        offered.length == 6
        offered[5].startsWith("WepOrg")
        after.offeredList[0].icon == "sym_o_check_circle"
        after.offeredList[5].label == "BOSS_TEST Spike"
        quick.output.includes("BOSS_TEST Spike")
        !quick.output.includes("Support")
        byJoe.includes("Only project managers")
        restored == before
    },
})

feature("a move of the Development flow added and removed, and a status's color set and cleared", {
    when() {
        const added = post("Settings/Workflows/storeTransition", { statusFlowId: "WorkEffortDevelopment", statusId: "WeInTesting", toStatusId: "WeOnHold", transitionName: "Park" })
        const row = one("moqui.basic.StatusFlowTransition", { statusFlowId: "WorkEffortDevelopment", statusId: "WeInTesting", toStatusId: "WeOnHold" })
        const page = render("apps/Projects/Settings/Workflows", { statusFlowId: "WorkEffortDevelopment" })
        const removed = post("Settings/Workflows/storeTransition", { statusFlowId: "WorkEffortDevelopment", statusId: "WeInTesting", toStatusId: "WeOnHold", remove: "Y" })
        const gone = one("moqui.basic.StatusFlowTransition", { statusFlowId: "WorkEffortDevelopment", statusId: "WeInTesting", toStatusId: "WeOnHold" }) == null
        // remove is a flag: true removes as Y does
        post("Settings/Workflows/storeTransition", { statusFlowId: "WorkEffortDevelopment", statusId: "WeInTesting", toStatusId: "WeOnHold", transitionName: "Park" })
        post("Settings/Workflows/storeTransition", { statusFlowId: "WorkEffortDevelopment", statusId: "WeInTesting", toStatusId: "WeOnHold", remove: true })
        const goneByFlag = one("moqui.basic.StatusFlowTransition", { statusFlowId: "WorkEffortDevelopment", statusId: "WeInTesting", toStatusId: "WeOnHold" }) == null
        const notWork = post("Settings/Workflows/storeTransition", { statusFlowId: "Default", statusId: "OrderOpen", toStatusId: "OrderApproved" })
        const before = one("moqui.basic.StatusItem", { statusId: "WeInTesting" })
        const colored = post("Settings/Workflows/updateStatus", { statusId: "WeInTesting", statusColor: "info" })
        const color = one("moqui.basic.StatusItem", { statusId: "WeInTesting" }).statusColor
        post("Settings/Workflows/updateStatus", { statusId: "WeInTesting", statusColor: before.statusColor || "" })
        return { added, row, page, removed, gone, goneByFlag, notWork, colored, color, back: one("moqui.basic.StatusItem", { statusId: "WeInTesting" }).statusColor ?? null,
            was: before.statusColor ?? null }
    },
    then({ added, row, page, removed, gone, goneByFlag, notWork, colored, color, back, was }) {
        added.errors == ""
        row.transitionName == "Park"
        page.output.includes("Park")
        removed.errors == ""
        gone
        goneByFlag
        notWork.errors.includes("work statuses")
        colored.errors == ""
        color == "info"
        back == was
    },
})

feature("a flow made for projects from another: its moves kept for roles, a status of its own, where new items start; and what is refused", {
    when() {
        const go = (transition, parameters) => post("Settings/Workflows/" + transition, parameters)
        const page = (statusFlowId) => sys(() => call("ironstone.projects.ProjectServices.get#Workflows", { statusFlowId }))
        const inSpanish = (body) => { ec.user.setLocale("es"); try { return body() } finally { ec.user.setLocale("en_US") } }
        const made = inSpanish(() => go("createFlow", { description: "BOSS_TEST Checked", fromFlowId: "WorkEffortDevelopment" }))
        const { statusFlowId } = sys(() => ec.entity.find("moqui.basic.StatusFlow").condition("description", "BOSS_TEST Checked").one())
        const waiting = go("updateStatus", { description: "BOSS_TEST Waiting", sequenceNum: "5", statusColor: "warning" }).errors
        const { statusId } = sys(() => ec.entity.find("moqui.basic.StatusItem").condition("description", "BOSS_TEST Waiting").one())
        const move = (from, to, more) => go("storeTransition", { statusFlowId, statusId: from, toStatusId: to, ...more })
        const errors = [move("WeInProgress", statusId, { transitionName: "Wait" }), move("WeInReview", "WeComplete", { withRoles: "Y", roles: ["WrrProject|QualityLead", "WrrItem|Reporter"] })]
            .map((answer) => answer.errors)
        const stops = page(statusFlowId).stopText
        errors.push(move(statusId, "WeInProgress", { transitionName: "Resume" }).errors, go("setFirst", { statusFlowId, statusId: "WeInPlanning", isFirst: "Y" }).errors)
        for (const id of ["WeApproved", "WeInProgress", "WeOnHold", "WeInReview", "WeInTesting", statusId]) errors.push(go("setFirst", { statusFlowId, statusId: id, isFirst: "N" }).errors)
        const shown = page(statusFlowId)
        const form = render("apps/Projects/Settings/Workflows/Move", { statusFlowId, statusId: "WeInReview", toStatusId: "WeComplete" })
        // whoever changes a flow is shown its names as they were typed, to write them back so
        const begin = { statusFlowId, statusId: "WeInPlanning", toStatusId: "WeInProgress" }
        const nameOf = (flowId) => page(flowId).transitionList.find((move) => move.statusId === begin.statusId && move.toStatusId === begin.toStatusId).transitionName
        const names = [one("moqui.basic.StatusFlowTransition", begin).transitionName, ...inSpanish(() => [nameOf(statusFlowId), sys(() => call("ironstone.projects.ProjectServices.get#FlowMove", begin)).transitionName])]
        // from the drawing: a move is added and taken out, and one kept for roles takes another name and stays theirs
        const link = (linkAction, from, to, transitionName) => go("linkMove", { linkAction, statusFlowId, statusId: from, toStatusId: to, ...(transitionName == null ? {} : { transitionName }) }).errors
        const drawn = { errors: [link("add", "WeInTesting", "WeOnHold", "Park"), link("update", "WeInReview", "WeComplete", "Finish")], flow: one("moqui.basic.StatusFlow", { statusFlowId }) }
        const drawnMove = (from, to) => page(statusFlowId).transitionList.find((move) => move.statusId === from && move.toStatusId === to)
        drawn.moves = [drawnMove("WeInTesting", "WeOnHold").transitionName, drawnMove("WeInReview", "WeComplete").transitionName, drawnMove("WeInReview", "WeComplete").whoText]
        drawn.errors.push(link("remove", "WeInTesting", "WeOnHold"))
        drawn.removed = drawnMove("WeInTesting", "WeOnHold") == null
        // the last move out of a status that an item is in: told before and after it is taken out, and the item goes on
        const waiting_ = sys(() => {
            call("create#mantle.work.effort.WorkTypeFlow", { workEffortId: "IRON", purposeEnumId: "WepResearch", statusFlowId })
            return call("mantle.work.TaskServices.create#Task", { rootWorkEffortId: "IRON", workEffortName: "BOSS_TEST Waits", purposeEnumId: "WepResearch", statusId }).workEffortId
        })
        const leftBefore = page(statusFlowId).transitionList.filter((move) => move.leftText).map((move) => move.statusId + " " + move.leftText)
        const last = sys(() => call("ironstone.projects.ProjectServices.store#FlowTransition", { statusFlowId, statusId, toStatusId: "WeInProgress", remove: true }).message)
        const goesOn = sys(() => { call("mantle.work.TaskServices.set#TaskStatus", { workEffortId: waiting_, statusId: "WeInProgress" }); return one("mantle.work.effort.WorkEffort", { workEffortId: waiting_ }).statusId })
        move(statusId, "WeInProgress", { transitionName: "Resume" })
        sys(() => {
            ec.entity.find("mantle.work.effort.WorkTypeFlow").condition("statusFlowId", statusFlowId).deleteAll()
            call("mantle.work.WorkEffortServices.delete#WorkEffort", { workEffortId: waiting_, deleteWorkEffortParties: true })
        })
        const statusForm = render("apps/Projects/Settings/Workflows/Status", { statusFlowId, statusId })
        const refused = {
            sameName: go("createFlow", { description: "boss_test checked" }).errors, markup: go("createFlow", { description: "A <b>" }).errors, from: go("createFlow", { description: "BOSS_TEST X", fromFlowId: "WorkEffortOther" }).errors,
            role: move("WeInReview", "WeComplete", { withRoles: "Y", roles: ["WrrProject|Customer"] }).errors,
            onDefault: go("storeTransition", { statusFlowId: "Default", statusId: "WeInProgress", toStatusId: "WeComplete", withRoles: "Y", roles: ["WrrItem|Reporter"] }).errors,
            last: go("setFirst", { statusFlowId, statusId: "WeInPlanning", isFirst: "N" }).errors, done: go("setFirst", { statusFlowId, statusId: "WeComplete", isFirst: "Y" }).errors,
            used: go("deleteStatus", { statusId }).errors, sequence: go("updateStatus", { statusId, sequenceNum: "x" }).errors,
        }
        // Joe manages projects in one of the demo's organizations: these are every organization's
        sys(() => call("create#moqui.security.UserGroupMember", { userGroupId: "BOSS_PROJECT_MANAGER", userId: "ORG_ZIZI_JD", fromDate: 0 }))
        let joe
        try {
            joe = as("joe.developer", () => ({ errors: [go("createFlow", { description: "BOSS_TEST Joe" }), go("updateFlow", { statusFlowId, ended: "Y" }), go("setFirst", { statusFlowId, statusId: "WeApproved", isFirst: "Y" }),
                go("updateStatus", { description: "BOSS_TEST Joe" }), go("deleteStatus", { statusId }), move("WeInReview", "WeComplete", { withRoles: "Y", roles: [] })].map((answer) => answer.errors),
                counts: Object.fromEntries(page("Default").flowList.map((flow) => [flow.statusFlowId, flow.projectCount])), page: render("apps/Projects/Settings/Workflows", { statusFlowId }) }))
        } finally {
            sys(() => ec.entity.find("moqui.security.UserGroupMember").condition({ userGroupId: "BOSS_PROJECT_MANAGER", userId: "ORG_ZIZI_JD" }).deleteAll())
        }
        // ended: offered no more, and there for the projects that have it
        const ended = [go("updateFlow", { statusFlowId, ended: "Y" }).errors, page(statusFlowId).flowEnded]
        // by a service call: true ends it as Y does, false offers it again, and neither given is a rename
        const setFlow = (parameters) => { sys(() => call("ironstone.projects.ProjectServices.update#WorkFlow", { statusFlowId, ...parameters })); return page(statusFlowId).flowEnded }
        ended.push([setFlow({ ended: false }), setFlow({ ended: true }), setFlow({ ended: "", description: "BOSS_TEST Checked" })])
        refused.fromEnded = go("createFlow", { description: "BOSS_TEST X", fromFlowId: statusFlowId }).errors
        const offered = sys(() => ec.resource.script("component://mr-mantle/service/mantle/work/WorkRules.js").choices().map((flow) => flow.statusFlowId))
        const taken = [move("WeInProgress", statusId, { remove: "Y" }), move(statusId, "WeInProgress", { remove: "Y" })].map((answer) => answer.errors)
        // the item's history has the status, which is then kept for its name; one that was never used goes
        taken.push(go("deleteStatus", { statusId }).errors.includes("of its history: it stays"))
        go("updateStatus", { description: "BOSS_TEST Unused" })
        const unused = sys(() => ec.entity.find("moqui.basic.StatusItem").condition("description", "BOSS_TEST Unused").one()).statusId
        taken.push(go("deleteStatus", { statusId: unused }).errors)
        const kept = sys(() => ec.entity.find("mantle.work.effort.WorkFlowMoveRole").condition("statusFlowId", statusFlowId).count())
        sys(() => {
            for (const entity of ["mantle.work.effort.WorkFlowMoveRole", "mantle.work.effort.WorkFlow", "moqui.basic.StatusFlowTransition", "moqui.basic.StatusFlowItem", "moqui.basic.StatusFlow"])
                ec.entity.find(entity).condition("statusFlowId", statusFlowId).deleteAll()
            ec.entity.find("moqui.basic.StatusItem").condition("statusId", statusId).deleteAll()
        })
        return { names, drawn, leftBefore, statusId, last, goesOn, made, statusFlowId, waiting, errors, stops, shown, form, statusForm, refused, joe, ended, offered, taken, kept, gone: one("moqui.basic.StatusItem", { statusId: unused }) == null }
    },
    then({ names, drawn, leftBefore, statusId, last, goesOn, made, statusFlowId, waiting, errors, stops, shown, form, statusForm, refused, joe, ended, offered, taken, kept, gone }) {
        made.errors == ""
        names == ["Begin", "Begin", "Begin"]
        waiting == ""
        errors.filter((error) => error) == []
        stops == "No move leads out of: BOSS_TEST Waiting"
        shown.stopText == null
        drawn.flow.managedBy == "mr-boss"
        drawn.errors == ["", "", ""]
        drawn.moves == ["Park", "Finish", "Quality Lead on the project, Reporter of the item"]
        drawn.removed
        leftBefore == [`${statusId} Open items in BOSS_TEST Waiting: 1. With no move out of it each can go to any open status of the flow`]
        last.includes("BOSS_TEST Waiting to In Progress taken out. Open items in BOSS_TEST Waiting: 1.")
        goesOn == "WeInProgress"
        shown.statusList.find((status) => status.statusId == statusId).colorText == "Amber"
        form.output.includes("Anyone who may change the item can also move it to Complete from: In Progress, In Testing")
        refused.fromEnded.includes("not a status flow that projects take")
        // Joe does not see every project
        joe.counts.Default.includes(" and others")
        shown.transitionList.find((move) => move.statusId == "WeInReview" && move.toStatusId == "WeComplete").whoText == "Quality Lead on the project, Reporter of the item"
        shown.transitionList.find((move) => move.statusId == "WeInPlanning" && move.toStatusId == "WeInProgress").whoText == "Anyone who may change the item"
        shown.statusList.filter((status) => status.isFirst).map((status) => status.statusId) == ["WeInPlanning"]
        [form, statusForm].every((render) => render.status == 200 && render.errors == "")
        form.output.includes("Quality Lead on the project")
        statusForm.output.includes("BOSS_TEST Waiting")
        refused.sameName.includes("is there already")
        refused.markup.includes("HTML not allowed")
        refused.from.includes("not a status flow that projects take")
        refused.role.includes("not a role that a move is kept for")
        refused.onDefault.includes("kept for no role")
        refused.last.includes("needs a status that new items start in")
        refused.done.includes("not an open status of the flow")
        refused.used.includes("it stays")
        refused.sequence.includes("whole number")
        joe.errors.every((error) => error.includes("All organizations share"))
        joe.page.output.includes("Your projects may take: Default")
        joe.page.output.includes("All organizations share the work statuses and flows")
        !joe.page.output.includes("New flow")
        // the page has it as ended, and so with its Offer again
        ended == ["", true, [false, true, true]]
        !offered.includes(statusFlowId)
        taken == ["", "", true, ""]
        kept == 2
        gone
    },
})

feature("rules of fields in a flow for projects: added and listed as sentences, one that does nothing or gives way says so, copied with the flow, deleted; and what is refused", {
    when() {
        const go = (transition, parameters) => post("Settings/Workflows/" + transition, parameters)
        const page = (statusFlowId) => sys(() => call("ironstone.projects.ProjectServices.get#Workflows", { statusFlowId }))
        const flowOf = (description) => sys(() => ec.entity.find("moqui.basic.StatusFlow").condition("description", description).one()).statusFlowId
        go("createFlow", { description: "BOSS_TEST Ruled", fromFlowId: "WorkEffortDevelopment" })
        const statusFlowId = flowOf("BOSS_TEST Ruled")
        sys(() => call("create#moqui.entity.CustomField", { customFieldId: "BOSS_TEST_CF", entityName: "mantle.work.effort.WorkEffort", fieldKey: "bossTestSeverity", label: "Severity", fieldTypeEnumId: "CftText" }))
        const add = (fieldName, ruleEnumId, more) => go("createFieldRule", { statusFlowId, fieldName, ruleEnumId, ...more }).errors
        const errors = [add("estimate", "WfrRequired", { statusId: "WeInReview", purposeEnumId: "WepFix", roles: ["WrrItem|Owner"] }), add("estimate", "WfrReadOnly"),
            add("custom:bossTestSeverity", "WfrReadOnly", { statusId: "WeInReview" }), add("points", "WfrReadOnly", { statusId: "WeInProgress" }), add("points", "WfrRequired", { statusId: "WeInReview" })]
        const custom = add("custom:bossTestSeverity", "WfrRequired", { statusId: "WeInProgress" })
        const form = render("apps/Projects/Settings/Workflows/FieldRule", { statusFlowId })
        sys(() => ec.entity.find("moqui.entity.CustomField").condition("customFieldId", "BOSS_TEST_CF").one().set("thruDate", ec.user.nowTimestamp).update())
        const all = Array.from(page(statusFlowId).fieldRuleList).map(({ text, note }) => [text, note])
        const [listed, [inProgress, points]] = [false, true].map((isPoints) => all.filter(([text]) => text.includes("Points") === isPoints))
        const refused = { custom, resolution: add("resolution", "WfrRequired", { statusId: "WeInProgress" }), again: add("estimate", "WfrReadOnly"), field: add("title", "WfrRequired"), status: add("due", "WfrRequired", { statusId: "OrderOpen" }), kind: add("due", "WfrOther"),
            type: add("due", "WfrRequired", { purposeEnumId: "WepProductionRun" }), role: add("due", "WfrRequired", { roles: ["WrrProject|Customer"] }), always: add("priority", "WfrRequired"),
            onDefault: go("createFieldRule", { statusFlowId: "Default", fieldName: "due", ruleEnumId: "WfrRequired" }).errors }
        const ruleId = page(statusFlowId).fieldRuleList[0].workFieldRuleId
        sys(() => call("create#moqui.security.UserGroupMember", { userGroupId: "BOSS_PROJECT_MANAGER", userId: "ORG_ZIZI_JD", fromDate: 0 }))
        let joe
        try {
            joe = as("joe.developer", () => [add("due", "WfrRequired"), go("deleteFieldRule", { workFieldRuleId: ruleId }).errors])
        } finally {
            sys(() => ec.entity.find("moqui.security.UserGroupMember").condition({ userGroupId: "BOSS_PROJECT_MANAGER", userId: "ORG_ZIZI_JD" }).deleteAll())
        }
        go("createFlow", { description: "BOSS_TEST Ruled too", fromFlowId: statusFlowId })
        const copy = flowOf("BOSS_TEST Ruled too")
        const copied = Array.from(page(copy).fieldRuleList).map(({ text }) => text)
        const deleted = go("deleteFieldRule", { workFieldRuleId: ruleId }).errors
        const left = page(statusFlowId).fieldRuleList.length
        sys(() => {
            const ids = Array.from(ec.entity.find("mantle.work.effort.WorkFieldRule").condition("statusFlowId", "in", [statusFlowId, copy]).list()).map((row) => row.workFieldRuleId)
            ec.entity.find("mantle.work.effort.WorkFieldRuleRole").condition("workFieldRuleId", "in", ids).deleteAll()
            for (const entity of ["mantle.work.effort.WorkFieldRule", "mantle.work.effort.WorkFlow", "moqui.basic.StatusFlowTransition", "moqui.basic.StatusFlowItem", "moqui.basic.StatusFlow"])
                ec.entity.find(entity).condition("statusFlowId", "in", [statusFlowId, copy]).deleteAll()
            ec.entity.find("moqui.entity.CustomField").condition("customFieldId", "BOSS_TEST_CF").deleteAll()
        })
        return { errors, form, listed, inProgress, points, refused, joe, copied, deleted, left }
    },
    then({ errors, form, listed, inProgress, points, refused, joe, copied, deleted, left }) {
        errors == ["", "", "", "", ""]
        !form.broken && form.output.includes("Hours budget") && form.output.includes("Severity") && form.output.includes("Owner of the item")
        listed == [["In every status, Estimate is read only", null], ["In Progress, Severity is required", "The field has ended, so this rule does nothing"], ["In Review (Bug Fix), Estimate is required, but not for Owner of the item", "Another rule has this field read only: where both hold, it is read only and not required"],
            ["In Review, Severity is read only", "The field has ended, so this rule does nothing"]]
        [inProgress, points] == [["In Progress, Points is read only", null],
            ["In Review, Points is required", "The field is read only in In Progress: an item that comes from there without it is given it in the move alone"]]
        refused.custom == ""
        refused.again.includes("There is such a rule")
        refused.field.includes("not a field that a rule is made for")
        refused.status.includes("is not a status of the flow")
        refused.kind.includes("required or read only")
        refused.type.includes("not a type of work item")
        refused.role.includes("not a role that a rule leaves out")
        refused.resolution.includes("has no resolution")
        refused.always.includes("Priority always has a value")
        refused.onDefault.includes("no rules of fields")
        joe.every((error) => error.includes("All organizations share"))
        copied.length == 6
        [deleted, left] == ["", 5]
    },
})

feature("statuses, flows and shared labels are changed by who is limited to no organization; the Default flow by an administrator, another app's flow in Tools", {
    when() {
        const move = (statusFlowId, more) => Object.assign({ statusFlowId, statusId: "WeInTesting", toStatusId: "WeOnHold", transitionName: "Park" }, more)
        const change = (parameters) => post("Settings/Workflows/storeTransition", parameters).errors
        const workflows = (statusFlowId) => sys(() => call("ironstone.projects.ProjectServices.get#Workflows", { statusFlowId }))
        const locked = (statusFlowId) => !!workflows(statusFlowId).lockedText
        const admin = { added: change(move("Default")), removed: change(move("Default", { remove: "Y" })), locked: locked("Default"),
            statuses: workflows("Default").canChangeStatuses, run: change(move("WorkEffortProduction")),
            kept: change({ statusFlowId: "Default", statusId: "WeApproved", toStatusId: "WeInPlanning" }) }
        sys(() => call("create#moqui.security.UserGroupMember", { userGroupId: "BOSS_PROJECT_MANAGER", userId: "ORG_ZIZI_JD", fromDate: 0 }))
        try {
            // Joe manages projects in one of the demo's organizations
            return as("joe.developer", () => ({ admin, locked: ["WorkEffortDevelopment", "Default", "WorkEffortProduction"].map(locked),
                statuses: workflows("Default").canChangeStatuses,
                own: post("Settings/Labels/changeLabel", { action: "create", description: "BOSS_TEST Own", colorName: "teal" }).errors }))
        } finally {
            sys(() => {
                ec.entity.find("mantle.work.effort.WorkEffortCategory").condition("description", "BOSS_TEST Own").deleteAll()
                ec.entity.find("moqui.security.UserGroupMember").condition({ userGroupId: "BOSS_PROJECT_MANAGER", userId: "ORG_ZIZI_JD" }).deleteAll()
            })
        }
    },
    then({ admin, locked, statuses, own }) {
        [admin.added, admin.removed, admin.locked, admin.statuses] == ["", "", false, true]
        admin.run.includes("not one of the projects' own")
        admin.kept.includes("kept for a permission")
        locked == [true, true, true]
        !statuses
        own == ""
    },
})

feature("labels: one made, renamed with another color, merged into another and deleted", {
    when() {
        const made = post("Settings/Labels/changeLabel", { action: "create", description: "BOSS_TEST Backend", colorName: "indigo" })
        const label = sys(() => ec.entity.find("mantle.work.effort.WorkEffortCategory").condition("description", "BOSS_TEST Backend").one())
        const renamed = post("Settings/Labels/changeLabel", { action: "update", workEffortCategoryId: label.workEffortCategoryId, description: "BOSS_TEST Server", colorName: "red" })
        const other = post("Settings/Labels/changeLabel", { action: "create", description: "BOSS_TEST Server side", colorName: "teal" })
        const otherLabel = sys(() => ec.entity.find("mantle.work.effort.WorkEffortCategory").condition("description", "BOSS_TEST Server side").one())
        sys(() => call("mantle.work.TaskServices.add#TaskLabel", { workEffortId: "IRON-10", workEffortCategoryId: label.workEffortCategoryId }))
        const merged = post("Settings/Labels/changeLabel", { action: "merge", fromCategoryId: label.workEffortCategoryId, intoCategoryId: otherLabel.workEffortCategoryId })
        const onItem = one("mantle.work.effort.WorkEffortCategoryAppl", { workEffortId: "IRON-10", workEffortCategoryId: otherLabel.workEffortCategoryId }) != null
        const deleted = post("Settings/Labels/changeLabel", { action: "delete", workEffortCategoryId: otherLabel.workEffortCategoryId })
        const notOurs = post("Settings/Labels/changeLabel", { action: "delete", workEffortCategoryId: "HolidayUsaFed" })
        return { made, label, renamed, renamedRow: one("mantle.work.effort.WorkEffortCategory", { workEffortCategoryId: label.workEffortCategoryId }),
            other, merged, onItem, deleted, gone: one("mantle.work.effort.WorkEffortCategory", { workEffortCategoryId: otherLabel.workEffortCategoryId }) == null,
            itemClean: one("mantle.work.effort.WorkEffortCategoryAppl", { workEffortId: "IRON-10", workEffortCategoryId: otherLabel.workEffortCategoryId }) == null, notOurs }
    },
    then({ made, label, renamed, renamedRow, other, merged, onItem, deleted, gone, itemClean, notOurs }) {
        made.errors == ""
        label.ownerPartyId == "ORG_ZIZI_SERVICES"
        label.colorName == "indigo"
        renamed.errors == ""
        merged.errors == ""
        renamedRow == null
        onItem
        deleted.errors == ""
        gone
        itemClean
        notOurs.errors.includes("not one of your labels")
    },
})

feature("templates: listed with their counts, one made as a copy of a project and a blank one", {
    when() {
        const list = sys(() => call("mantle.work.ProjectServices.get#ProjectTemplates", { organizationPartyId: "ORG_ZIZI_SERVICES" })).templateList
        const copy = post("Settings/Templates/createTemplate", { baseWorkEffortId: "IRON", workEffortId: "btiron", workEffortName: "BOSS_TEST Product template" })
        const blank = post("Settings/Templates/createTemplate", { workEffortId: "BTBLANK", workEffortName: "BOSS_TEST Blank template" })
        const page = render("apps/Projects/Settings/Templates", {})
        return { list, copy, blank, page, iron: one("mantle.work.effort.WorkEffort", { workEffortId: "BTIRON" }), blankRow: one("mantle.work.effort.WorkEffort", { workEffortId: "BTBLANK" }),
            ironItems: sys(() => ec.entity.find("mantle.work.effort.WorkEffort").condition("rootWorkEffortId", "BTIRON").condition("workEffortTypeEnumId", "WetTask").count()) }
    },
    then({ list, copy, blank, page, iron, blankRow, ironItems }) {
        const web = list.find((row) => row.workEffortId === "TPLWEB")
        web.itemCount == 4
        web.milestoneCount == 1
        web.memberCount >= 1
        copy.errors == ""
        iron.isTemplate == "Y"
        ironItems >= 10
        blank.errors == ""
        blankRow.isTemplate == "Y"
        page.output.includes("BOSS_TEST Product template")
    },
})
