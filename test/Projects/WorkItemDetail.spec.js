// Projects WorkItemDetail (screen/Shared/WorkItemDetail.xml at Projects/WorkItems/WorkItemDetail, service/ironstone/projects/WorkItemServices.xml
// get#WorkItemDetail; design-projects.md §5 WorkItemDetail; impl-projects.md P2) on the Projects demo
// (data/demo/30Projects.xml): the item's path, key and the stages of the development flow, the facts with the roll-up,
// plan items and labels, the tabs, the Development tab on the code demo (IRON-3's branch and merge request !1, MergeRequests.spec.js's
// demo), an item that is a repository's issue; the peek pane and the terminal. The same screen in Commons keeps the Commons
// layout (Tasks.spec.js). Its changes are WorkItemEdits' and WorkItemLinks' to test. Authorization stays on.
// Run: ./moq test mr-boss --spec WorkItemDetail
const {projectsRoot, render, detail, as, one, stagesOf} = ec.resource.script("component://mr-boss/test/Projects/WorkItemSpecLib.js")
const {linkTo} = ec.resource.script("component://mr-boss/test/LinksLib.js")
const made = {}
const transitionsOf = (output) => Object.fromEntries(Array.from(output.matchAll(/'label':'((?:[^'\\]|\\.)*)','color':'[^']*','isNext':(true|false),'isDanger':(true|false)/g))
        .map((match) => [match[1], match[2] === "true" ? "next" : match[3] === "true" ? "danger" : "other"]))

spec({
    setupSpec() { login("john.doe") },
})

feature("a work item renders with its path, key, the development flow's stages, the facts with the roll-up and its tabs", {
    when() {
        // Commons asked for the Development tab: it has none, so it opens on its overview
        return { three: detail({ workEffortId: "IRON-3" }), two: detail({ workEffortId: "IRON-2" }),
            commons: render("apps/Commons/Tasks/TaskDetail", { workEffortId: "IRON-3", tab: "development" }), acme: detail({ workEffortId: "ACME-6" }) }
    },
    then({ three, two, commons, acme }) {
        // a project on the Default flow: its work effort stages only (the Default flow holds every status type's moves)
        Object.keys(stagesOf(acme.output)).sort() == ["WeApproved", "WeComplete", "WeInPlanning", "WeInProgress"]
        acme.output.includes("Every week on Friday; next made on completion")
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
        // facts: the milestone, sprint, labels and the estimate
        three.output.includes("Beta")
        three.output.includes("Sprint 2")
        // the sprint opens SprintDetail beside the screen and the tabs reload the screen at its own path, in Projects and in
        // Commons, from the resolver rather than literal /qapps paths (PPL-UI-001 class)
        linkTo(three.output, "WorkItems/SprintDetail").includes("workEffortId=")
        three.output.includes("Projects/WorkItems/WorkItemDetail?workEffortId=IRON-3&amp;tab=links")
        three.output.includes(">UI</q-chip>")
        three.output.includes("Assign to me")
        three.output.includes("Sub-items")
        three.output.includes("Links")
        three.output.includes('<m-chatter id="TaskChatter" record-entity="mantle.work.effort.WorkEffort" record-id="IRON-3"')
        three.output.includes('data-tab="development"')
        // the project's requirements it meets: none, with Link requirement
        three.output.includes("meets none of the project")
        three.output.includes("Link requirement")
        // a parent: its own estimate and the one with its sub-items
        two.output.includes("With sub-items")
        two.output.includes("14 h · 0/2 done")
        // the same item in Commons: the Commons layout, no path
        commons.status == 200
        commons.output.includes("TaskStatusBar")
        !commons.output.includes("m-workitem-key")
        !commons.output.includes("WorkItemBranches")
        commons.output.includes("Commons/Tasks/TaskDetail?workEffortId=IRON-3&amp;tab=files")
    },
})

feature("the Development tab on the code demo: IRON-3's branches and its merge request !1", {
    requires: ["git"],
    when() { return { development: detail({ workEffortId: "IRON-3", tab: "development" }) } },
    then({ development }) {
        development.status == 200
        !development.broken
        development.output.includes("WorkItemBranches")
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
        return { filed, page: detail({ workEffortId: filed.workEffortId }), url: tracker.url + filed.issueNumber }
    },
    then({ filed, page, url }) {
        page.status == 200
        page.errors == ""
        !page.broken
        // beside the key: the number in the repository, linked to the public page
        page.output.includes("m-workitem-key")
        page.output.includes("#" + filed.issueNumber)
        page.output.includes(url)
        // the outward conversation is its own box; Chatter stays for the internal notes
        page.output.includes("Public conversation")
        page.output.includes("The text of Printer on fire")
        page.output.includes('<m-chatter id="TaskChatter"')
        // its text is the issue's first post, so the Edit dialog does not offer the description
        page.output.includes("edit it on the issue")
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

feature("in the terminal (tui) the work item and the work items list render as model documents with no error node", {
    when() {
        const tui = (path, parameters) => {
            const str = ec.screen.makeTest().rootScreen(projectsRoot).renderMode("tui").render(path, Object.assign({ lastStandalone: "-2" }, parameters || {}), null)
            const output = String(str.output || "")
            let doc = null
            try { doc = JSON.parse(output) } catch (err) { doc = null }
            ec.message.clearErrors()
            return { status: str.status, errors: str.errorMessages.join(" | "), v: doc ? doc.v : null, errorNodes: (output.match(/"t":\s*"error"/g) || []).length, output }
        }
        return { detail: tui("WorkItems/WorkItemDetail", { workEffortId: "IRON-3" }), subItems: tui("WorkItems/WorkItemDetail", { workEffortId: "IRON-1", tab: "subitems" }),
            list: tui("WorkItems/List", { rootWorkEffortId: "IRON" }) }
    },
    then({ detail, subItems, list }) {
        detail.status == 200
        detail.errors == ""
        detail.v == 1
        detail.errorNodes == 0
        detail.output.includes("IRON-3")
        subItems.v == 1
        subItems.errorNodes == 0
        list.v == 1
        list.errorNodes == 0
        list.output.includes("Write the getting started guide")
    },
})

feature("in the peek pane it renders compact: the title row, the facts, then the description, sub-items and Chatter without tabs", {
    when() { return { peek: detail({ workEffortId: "IRON-2", peek: "true" }) } },
    then({ peek }) {
        peek.status == 200
        peek.errors == ""
        peek.output.includes("WorkItemPeekChatter")
        peek.output.includes("PeekSubItemList")
        peek.output.includes("IRON-3")
        !peek.output.includes("m-task-tabs")
        !peek.output.includes("m-workitem-path")
    },
})
