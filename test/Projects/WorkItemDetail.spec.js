// Projects WorkItemDetail (screen/Shared/WorkItemDetail.xml at Projects/WorkItems/WorkItemDetail, service/ironstone/projects/WorkItemServices.xml
// get#WorkItemPage; design-projects.md §5 WorkItemDetail) on the Projects demo (data/demo/30Projects.xml): the item's path, key and
// the stages of the development flow, the facts, sub-items and links, which app shows an item and what of it, its screens refused
// where the page has them not, Development on the code demo (IRON-3's branch and merge request !1, MergeRequests.spec.js's demo),
// an item that is a repository's issue; and the terminal. The page is rendered once here; what it shows of other items and in
// other apps is asked of its service. Its changes are WorkItemEdits' and WorkItemLinks' to test. Authorization stays on.
// Run: ./moq test mr-boss --spec WorkItemDetail
const {projectsRoot, render, detail, sys, as, asNobody, one, all, pageOf, postTo, stagesOf, in2026} = ec.resource.script("component://mr-boss/test/Projects/WorkItemSpecLib.js")
const {linkTo} = ec.resource.script("component://mr-boss/test/LinksLib.js")
const made = {}
// the facts a page has with no value, which it hides until all of them are shown
const emptyOf = (page) => page.factGroups.flatMap(({ facts }) => Array.from(facts)).filter(({ empty }) => empty).map(({ field }) => field)
// the sections and the actions a page has
const flags = (page) => [page.shows, page.may].map((map) => Object.keys(map || {}).filter((key) => map[key]).sort().join())
const rootOf = (app) => postTo(`component://mr-boss/screen/${app}.xml`)
const transitionsOf = (output) => Object.fromEntries(Array.from(output.matchAll(/'label':'((?:[^'\\]|\\.)*)','color':'[^']*','isNext':(true|false),'isDanger':(true|false)/g))
        .map((match) => [match[1], match[2] === "true" ? "next" : match[3] === "true" ? "danger" : "other"]))

spec({
    setupSpec() { login("john.doe") },
})

feature("a work item renders with its path, key, the development flow's stages, the facts and its sections; a repeated one and a parent say so", {
    when() {
        return { three: detail({ workEffortId: "IRON-3" }), page: pageOf("IRON-3"), two: pageOf("IRON-2"), acme: pageOf("ACME-6") }
    },
    then({ three, page, two, acme }) {
        three.status == 200
        three.errors == ""
        !three.broken
        // the path: the project, then the ancestors from the top
        three.output.includes("IronStone Projects")
        three.output.includes("IRON-1 Work items")
        three.output.includes("IRON-2 Work item tree view")
        three.output.includes("Expand and collapse rows")
        three.output.includes("m-workitem-key")
        // IRON is on the development flow: In Review is the current stage, In Testing next
        stagesOf(three.output).WeInReview == "current"
        stagesOf(three.output).WeInTesting == "todo"
        stagesOf(three.output).WeApproved == "done"
        Object.keys(transitionsOf(three.output)).includes("Test")
        page.texts == { ...page.texts, priority: "High (3)", assignees: "Joe Developer", milestone: "Beta", sprint: "Sprint 2", due: in2026("Nov 2"), start: in2026("Oct 19"), estimate: "6 h", points: "3" }
        // the sprint opens SprintDetail, from the resolver rather than a literal /qapps path (PPL-UI-001 class)
        linkTo(three.output, "WorkItems/SprintDetail").includes("workEffortId=")
        three.output.includes(">UI</q-chip>")
        three.output.includes("Assign to me")
        // each editor in place (the title, the facts) opens with the value as it is then
        Array.from(three.output.matchAll(/<m-editable\b[^>]*saveField[^>]*>/g), ([tag]) => tag).every((tag, at, tags) => tags.length > 8 && tag.includes("fieldValue"))
        // a section with nothing in it is a button; a fact with nothing in it is hidden until the user has all of them shown
        page.subItems.total == 0 && three.output.includes("WorkItemSubItemDialog") && !three.output.includes("WorkItemSubItemsBox")
        page.allFacts == { on: false, preferenceKey: "ironstone.workitem.facts", addLabels: false }
        three.output.includes('<m-show-all :all="false" preference-key="ironstone.workitem.facts">')
        emptyOf(page) == ["component", "budget", "repeats"]
        // the few that always show are not hidden, nor is what an open item cannot have there at all
        !emptyOf(two).some((field) => ["priority", "assignees", "milestone", "due", "estimate"].includes(field)) && two.texts.resolution === undefined
        page.links.map((link) => link.kindText + " " + link.otherId) == ["Blocks IRON-4"]
        three.output.includes("WorkItemLinkList")
        three.output.includes("WorkItemEditDialog")
        three.output.includes('<m-chatter id="TaskChatter" record-entity="mantle.work.effort.WorkEffort" record-id="IRON-3"')
        three.output.includes("_openDialog=LinkWorkRequirement")
        // a parent: how much of it is done, and the hours with its sub-items
        two.subItems == { ...two.subItems, total: 2, next: null, itemCount: 2, doneCount: 0 }
        two.subItems.hoursText.startsWith("14 h estimated")
        two.subItems.list.map((row) => row.subItemId) == ["IRON-3", "IRON-4"]
        // a project on the Default flow: its work effort stages only (the Default flow holds every status type's moves)
        acme.statusBar.stages == ["WeInPlanning", "WeApproved", "WeInProgress", "WeComplete"]
        acme.texts.repeats == "Every week on Friday; next made on completion"
    },
})

// The table of apps (WorkItemContexts.js): each shows an item of its own, and one that is not and one that does not exist alike
feature("an app shows its own items and the sections and actions it has; the screens under the page are refused where it has them not", {
    allowMessageErrors: true,
    when() {
        const inApp = (appRoot, id) => { const page = pageOf(id, appRoot); return page.available ? "shown" : String(page.missing?.text ?? page.errors).replaceAll(id, "it") }
        const apps = ["CustomerService", "Manufacturing", "Maintenance", "People", "Sales", "Insights", "Admin"]
        const open = (path, parameters) => { const shown = render(path, { workEffortId: "IRON-3", ...parameters }); return [shown.status, shown.output, shown.errors].join(" ") }
        const field = (root, path, parameters) => rootOf(root)(path + "/fieldValue", { workEffortId: "IRON-1", field: "due", ...parameters })
        const peeked = pageOf("IRON-3", "Projects", { peek: true })
        // the pane's timer button starts one, then stops it
        const timer = ["startTimer", "stopTimer"].map((name) => {
            const { errors } = rootOf("Projects")("WorkItems/WorkItemDetail/" + name, { workEffortId: "IRON-3" })
            return errors || !!pageOf("IRON-3", "Projects", { peek: true }).time.running
        })
        const acme = as("sheldon.acme", () => sys(() => call("ironstone.projects.WorkItemServices.get#WorkItemPage", { workEffortId: "ACME-1", appRoot: "Projects" })))
        return {
            projects: flags(pageOf("IRON-3")), peek: flags(peeked), timer, few: [peeked, acme].map((page) => [page.allFacts, emptyOf(page).length]), commons: flags(pageOf("IRON-3", "Commons")),
            client: as("sheldon.acme", () => [...flags(acme), inApp("Projects", "IRON-3")]),
            others: apps.map((app) => [inApp(app, "IRON-3"), inApp(app, "NOPE-1")]), none: inApp("Projects", "NOPE-1"),
            hidden: as("joe.developer", () => inApp("Projects", "HIRE-1")),
            // Commons has no development, no other app the item, and Insights no page of its own
            screens: ["Commons/Tasks/TaskDetail/Development", "Commons/Tasks/TaskDetail/Branch", "Sales/Pipeline/WorkItemDetail/Edit", "Insights/Records/WorkItemDetail/Edit",
                "Insights/Records/WorkItemDetail/AllTime"].map((path) => open("apps/" + path)),
            mine: open("apps/Projects/WorkItems/WorkItemDetail/AllTime"),
            fields: [{}, { itemId: "IRON-3" }, { itemId: "IRON-10" }].map((more) => field("Projects", "WorkItems/WorkItemDetail", more)).map(({ json, errors }) => json.value || errors),
        }
    },
    then({ projects, peek, timer, few, commons, client, others, none, hidden, screens, mine, fields }) {
        projects == ["activity,development,files,issue,links,path,people,records,requests,requirements,subItems,time", "addSubItem,branch,copy,delete,edit,link,logTime,move,repeat,request,timer,watch"]
        peek == ["activity,links,subItems", "edit,timer"]
        timer == [true, false]
        commons[0] == "activity,files,people,records,subItems,time"
        !commons[1].includes("branch") && !commons[1].includes("link") && !commons[1].includes("move")
        // neither the peek pane nor the client's view has the empty facts
        few == [[null, 0], [null, 0]]
        client == ["activity,path,subItems", "", none]
        others.every(([item, missing]) => item != "shown" && item == missing)
        none.includes("Task it is not available")
        hidden == none
        screens.slice(0, 3).every((text) => text.includes("IRON-3 is not available"))
        screens.slice(3).every((text) => text.includes("RECORD_READ_ONLY"))
        mine.startsWith("200") && !mine.includes("not available")
        // the due day of the item and of one under it, at any depth; one beside it is refused
        fields[0] == "" && fields[1] == "2026-11-02"
        fields[2].includes("IRON-1 is not available")
    },
})

feature("in the other apps an item has its row's sections and actions, one who may not change it has no action that does, and a change goes through", {
    when() {
        const partyOf = (username) => one("moqui.security.UserAccount", { username }).partyId
        const WORK = "mantle.work.effort.WorkEffort"
        const make = (name, fields) => asNobody(() => call("create#" + name, fields))
        // work of two cases, the first of which the agent may not see
        const agent = partyOf("customerservice.agent")
        const { workEffortId: caseTask } = asNobody(() => call("mantle.work.TaskServices.create#Task", { workEffortName: "BOSS_TEST work of two cases", ownerPartyId: agent, assignToPartyId: agent }))
        for (const requestId of ["BOSS_CS_CASE_PRIVACY", "BOSS_CS_CASE_THERMO"]) make("mantle.request.RequestWorkEffort", { workEffortId: caseTask, requestId })
        // Joe is on it too, and has no Customer Service: he may open it in Commons
        make(WORK + "Party", { workEffortId: caseTask, partyId: "ORG_ZIZI_JD", roleTypeId: "Assignee", statusId: "WeptAssigned", fromDate: Date.now() - 1000 })
        // a protected step of an employee's checklist, which HR reads and then is put on
        const step = "BOSS_TEST_CHK_1"
        make(WORK, { workEffortId: "BOSS_TEST_CHK", workEffortTypeEnumId: "WetTask", workEffortName: "BOSS_TEST checklist", statusId: "WeInProgress" })
        make("mantle.humanres.checklist.EmploymentChecklist", { workEffortId: "BOSS_TEST_CHK", partyRelationshipId: "BOSS_PPL_TOMAS_EMP", partyId: "BOSS_PPL_TOMAS",
            organizationPartyId: "ORG_ZIZI_RETAIL", lifecycleKindEnumId: "ClkOnboarding", startedDate: Date.now() })
        make(WORK, { workEffortId: step, rootWorkEffortId: "BOSS_TEST_CHK", parentWorkEffortId: "BOSS_TEST_CHK", workEffortTypeEnumId: "WetTask", workEffortName: "BOSS_TEST keys", statusId: "WeInPlanning" })
        make("mantle.humanres.checklist.ChecklistStep", { workEffortId: step, visibilityEnumId: "ChvEmployee", isProtected: "Y" })
        const reads = as("people.hr", () => pageOf(step, "People"))
        make(WORK + "Party", { workEffortId: step, partyId: partyOf("people.hr"), roleTypeId: "Assignee", statusId: "WeptAssigned", fromDate: Date.now() - 1000 })
        const { workEffortId: followUp } = asNobody(() => call("mantle.work.TaskServices.create#Task", { workEffortName: "BOSS_TEST follow-up", ownerPartyId: "EX_JOHN_DOE", assignToPartyId: "EX_JOHN_DOE" }))
        make(WORK + "Assoc", { workEffortId: followUp, toWorkEffortId: "BOSS_MNT_WO_AHU", workEffortAssocTypeEnumId: "WeatCausedBy", fromDate: Date.now() - 1000 })
        const save = (app, path, workEffortId) => {
            const { json, errors } = rootOf(app)(path + "/saveField", { workEffortId, field: "priority", value: "2", currentValue: String(one(WORK, { workEffortId }).priority ?? "") })
            return errors || json.messageInfos?.[0]?.type
        }
        // the employee may not open the step, so HR does not put them on it; nor is one put on it who is to be taken off
        const follow = (partyId, remove, app = "People", path = "Tasks", workEffortId = step) =>
            rootOf(app)(path + "/WorkItemDetail/changePerson", { workEffortId, partyId, roleTypeId: "Follower", remove }).errors
        return {
            follow: as("people.hr", () => [follow("BOSS_PPL_TOMAS"), follow(partyOf("people.hr")), follow(partyOf("people.hr"), "Y")]),
            joe: as("customerservice.agent", () => ["ORG_ZIZI_JD", "ORG_ZIZI_BD"].map((partyId) => follow(partyId, "", "CustomerService", "Cases", caseTask))),
            followers: all("mantle.record.RecordFollower", { recordEntityName: WORK, recordId: step }).map(({ userId }) => userId), hr: one("moqui.security.UserAccount", { username: "people.hr" }).userId,
            cases: as("customerservice.agent", () => [...flags(pageOf(caseTask, "CustomerService")), save("CustomerService", "Cases/WorkItemDetail", caseTask)]),
            // the agent and Joe are assigned
            two: as("customerservice.agent", () => [pageOf(caseTask, "CustomerService").factGroups.flatMap(({ facts }) => Array.from(facts)).find(({ field }) => field === "assignees").widget,
                rootOf("CustomerService")("Cases/WorkItemDetail/fieldValue", { workEffortId: caseTask, field: "assignees" }).errors]),
            sales: as("sales.rep", () => flags(pageOf("BOSS_SAL_ACT_WINGTIP", "Sales"))),
            reads: [reads.available, reads.readOnly, ...flags(reads)], does: as("people.hr", () => [...flags(pageOf(step, "People")), save("People", "Tasks/WorkItemDetail", step)]),
            watcher: flags(pageOf("BOSS_DEMO_TASK_WATCH", "Commons")),
            may: pageOf(followUp, "Maintenance").may, deleted: JSON.parse(String(ec.screen.makeTest().rootScreen("component://webroot/screen/webroot.xml").renderMode("qvt").header("Accept", "application/json")
                .render("apps/Maintenance/WorkOrders/WorkItemDetail/Delete/deleteItem", { workEffortId: followUp }, "post").output)), left: one(WORK, { workEffortId: followUp }),
            // an employee with no People is told no more of a panel than one whose item it is not
            panels: as("people.employee", () => ["Chatter/chatterData", "RecordFiles/filesData"].map((path) => render("apps/People/" + path, { recordEntity: WORK, recordId: step }).errors)),
            order: as("maint.tech", () => flags(pageOf("BOSS_MNT_TASK_AHU_GASKET", "Maintenance"))),
        }
    },
    then({ follow, joe, followers, hr, cases, two, sales, reads, does, watcher, may, deleted, left, panels, order }) {
        cases == ["activity,files,people,records,subItems,time", "addSubItem,copy,edit,logTime,request,timer,today,watch", "success"]
        // no one choice in the place of both
        two[0] == "form" && two[1].includes("Several people are assigned")
        sales == ["activity,files,people,records", "edit,watch"]
        reads == [false, true, "", ""]
        does == ["activity,files,people,records", "edit,today,watch", "success"]
        follow[0].includes("Not added, as they may not open this record: Tomas")
        follow[1] == "" && follow[2].includes("Follower")
        followers == [hr]
        joe[0] == "" && joe[1].includes("Bob Developer")
        panels.every((error) => error.includes("Notes and files of this record are not available") && !error.includes("authorized"))
        watcher == ["activity,files,people,records,subItems,time", "copy,request,watch"]
        // on the task, not its owner: no delete
        order == ["activity,files,people,records,subItems,time", "addSubItem,edit,logTime,request,timer,watch"]
        // its owner deletes a follow-up task, and the page of its work order then says so
        may.delete && !may.copy
        left == null
        deleted.screenUrl == "/apps/Maintenance/WorkOrders/WorkOrderDetail?workEffortId=BOSS_MNT_WO_AHU"
        deleted.messageInfos.some(({ message }) => message.includes("BOSS_TEST follow-up"))
    },
})

feature("Development on the code demo: IRON-3's branches and its merge request !1", {
    requires: ["git"],
    when() { return { development: render("apps/Projects/WorkItems/WorkItemDetail/Development", { workEffortId: "IRON-3" }), page: pageOf("IRON-3") } },
    then({ development, page }) {
        page.hasCode && page.may.branch
        development.status == 200
        !development.broken
        development.output.includes("IRON-3-expand-collapse")
        development.output.includes("!1 ")
        linkTo(development.output, "Code/RepositoryDetail/Files").includes("ref=")
    },
})

// A Smithy tracker for the issue features, made once: a site with a canonical host, a public repository with issues on (which
// makes its project), through Mantle's services as john.doe (the site's rows by its spec helpers, mr-mantle
// test/smithy/SmithySpecLib.js). An issue's task is a work item of that project.
function issueTracker() {
    if (made.tracker) return made.tracker
    const smithy = ec.resource.script("component://mr-mantle/test/smithy/SmithySpecLib.js")
    const key = Date.now().toString(36)
    const siteId = smithy.site("BWI" + key)
    smithy.make("mantle.public.PublicSiteHost", { hostname: "issues-" + key + ".boss.test", siteId, canonical: "Y" })
    smithy.make("mantle.public.PublicSiteParty", { siteId, partyId: ec.user.userAccount.partyId, statusId: "PspActive", roleEnumId: "PsroOwner", revision: 1 })
    const groupId = smithy.run("mantle.smithy.SmithyServices.create#Group", { siteId, pathSegment: "boss-issues", visibility: "public" }).groupId
    const repositoryId = smithy.run("mantle.smithy.SmithyServices.create#Repository", { siteId, groupId, slug: "code", visibility: "public", repositoryKind: "db" }).repositoryId
    smithy.run("mantle.smithy.SmithyServices.update#Repository", { input: { siteId, repositoryId, issuesEnabled: true,
        expectedRevision: Number(one("mantle.smithy.SmithyRepository", { repositoryId }).revision) } })
    const file = (title, more) => {
        const filed = smithy.run("mantle.smithy.SmithyIssueServices.create#Issue", { input: Object.assign({ siteId, repositoryId, title,
            body: "The text of " + title, operationId: "boss-wid-" + ec.user.randomString(12) }, more || {}) }).result
        return { issueNumber: filed.issueNumber, workEffortId: one("mantle.smithy.SmithyIssue", { repositoryId, issueNumber: filed.issueNumber }).workEffortId }
    }
    made.tracker = { smithy, siteId, repositoryId, file, projectId: one("mantle.smithy.SmithyRepository", { repositoryId }).workEffortId,
        url: "https://issues-" + key + ".boss.test/code/boss-issues/code/-/issues/" }
    return made.tracker
}

feature("a task that is an issue of a repository: its number with the public page's link, and the public conversation apart from Chatter", {
    requires: ["git"],
    when() {
        const tracker = issueTracker()
        const filed = tracker.file("Printer on fire")
        const edit = render("apps/Projects/WorkItems/WorkItemDetail/Edit", { workEffortId: filed.workEffortId, fields: "description" })
        return { filed, page: pageOf(filed.workEffortId), edit, url: tracker.url + filed.issueNumber }
    },
    then({ filed, page, edit, url }) {
        // beside the key: the number in the repository, linked to the public page
        page.issue == { ...page.issue, numberText: "#" + Number(filed.issueNumber), pageUrl: url, readable: true }
        // the outward conversation is its own box; Chatter stays for the internal notes
        page.issue.postList.some((post) => post.bodyHtml.includes("The text of Printer on fire"))
        // its text is the issue's first post, so the Edit dialog does not offer the description
        edit.output.includes("its text is the first post") && !edit.output.includes("WorkItemEditForm_description\"")
        page.rules.description.readOnly.includes("its text is the first post")
    },
})

feature("a confidential issue's task is nowhere for the tracker's project manager (the list, its detail, Today, a time entry by its id, a commit's links) and there for a Smithy Owner and an administrator", {
    requires: ["git"],
    when() {
        const tracker = issueTracker()
        const secret = tracker.file("A hole in the wall", { confidential: true }).workEffortId
        // Joe Developer manages the tracker's project: in Smithy a project role is a Maintainer's at most, never an Owner's, and
        // the confidential issue's task is in the companion project, whose members are the Owners alone
        const joe = one("moqui.security.UserAccount", { username: "joe.developer" }).partyId
        tracker.smithy.make("mantle.work.effort.WorkEffortParty", { workEffortId: tracker.projectId, partyId: joe, roleTypeId: "Manager", fromDate: Date.now() - 1000 })
        // the services as the screens call them: the rule under test is the services' own, by the user
        const call = (name, parameters) => {
            const out = ec.service.sync().name(name).parameters(parameters).disableAuthz().call() || {}
            ec.message.clearErrors()
            return out
        }
        const look = () => ({
            manages: Array.from(call("mantle.work.ProjectServices.get#VisibleProjectInfo", {}).managedProjectIds || []).includes(tracker.projectId),
            list: Array.from(call("ironstone.projects.WorkItemServices.find#WorkItems", { list: "all", text: "hole in the wall", withCounts: false }).rowList || [])
                .some((row) => row.workEffortId === secret),
            detail: !!call("mantle.work.TaskServices.get#TaskAccess", { workEffortId: secret, need: "check", app: "projects" }).visible,
            today: JSON.stringify(call("ironstone.commons.CommonsServices.get#TodayView", {})).includes(secret),
            // a time entry asked for the task by its id: the item is offered, with its name, only to one who sees it
            time: Array.from(call("ironstone.projects.TimeServices.get#TimeEntryEdit", { workEffortId: secret }).edit?.itemOptions || [])
                .some((option) => option.value === secret || String(option.label).includes("hole in the wall")),
            link: !!(call("ironstone.projects.CodeServices.get#VisibleWorkEfforts", { workEffortIdList: [secret] }).effortMap || {})[secret],
        })
        const manager = as("joe.developer", look)
        // the same user made an Owner of the repository, as its Members tab makes one: Mantle puts him on the companion project
        tracker.smithy.make("mantle.public.PublicSiteParty", { siteId: tracker.siteId, partyId: joe, statusId: "PspActive", roleEnumId: "PsroMember", revision: 1 })
        tracker.smithy.make("mantle.public.PublicSiteProfile", { siteId: tracker.siteId, partyId: joe, handle: "joedev", displayName: "Joe", discoverabilityEnumId: "PpdPublic", revision: 1 })
        tracker.smithy.run("mantle.smithy.SmithyServices.set#RepositoryMember", { input: { siteId: tracker.siteId, repositoryId: tracker.repositoryId, handle: "joedev", role: "owner" } })
        return { manager, owner: as("joe.developer", look), admin: look() }
    },
    then({ manager, owner, admin }) {
        // a manager of the tracker's project, and nothing of this task anywhere
        manager.manages == true
        manager.list == false
        manager.detail == false
        manager.today == false
        manager.time == false
        manager.link == false
        owner.list == true
        owner.detail == true
        owner.time == true
        owner.link == true
        admin.list == true
        admin.detail == true
        admin.link == true
    },
})

feature("in the terminal (tui) the work item, its Edit dialog and the work items list render as model documents with no error node", {
    when() {
        const tui = (path, parameters) => {
            const str = ec.screen.makeTest().rootScreen(projectsRoot).renderMode("tui").render(path, Object.assign({ lastStandalone: "-2" }, parameters || {}), null)
            const output = String(str.output || "")
            let doc = null
            try { doc = JSON.parse(output) } catch (err) { doc = null }
            ec.message.clearErrors()
            return { status: str.status, errors: str.errorMessages.join(" | "), v: doc ? doc.v : null, errorNodes: (output.match(/"t":\s*"error"/g) || []).length, output }
        }
        // a user who has the page show all of the facts has them here too
        ec.user.setPreference("ironstone.workitem.facts", "all")
        const detail = tui("WorkItems/WorkItemDetail", { workEffortId: "IRON-1" })
        ec.user.setPreference("ironstone.workitem.facts", "")
        return { detail, edit: tui("WorkItems/WorkItemDetail/Edit", { workEffortId: "IRON-3" }),
            list: tui("WorkItems/List", { rootWorkEffortId: "IRON" }) }
    },
    then({ detail, edit, list }) {
        detail.status == 200
        detail.errors == ""
        detail.v == 1
        detail.errorNodes == 0
        detail.output.includes("IRON-1") && detail.output.includes("Work item tree view") && detail.output.includes("Budget")
        edit.errors == "" && edit.errorNodes == 0
        list.v == 1
        list.errorNodes == 0
        list.output.includes("Write the getting started guide")
    },
})
