// Projects (screen/Projects/Projects/List.xml, service/ironstone/projects/ProjectServices.xml find#Projects, bulk#Projects and
// set#ProjectStatus; design-projects.md §4 Projects; impl-projects.md P2) on the Projects demo (data/demo/30Projects.xml):
// the chips and the find over the projects the user sees, not templates (Joe Developer not HIRE, impl-projects.md F1), each row
// decorated (client, manager, health, items, hours, next milestone); the sub-projects under their program; the list in qvt with
// its board; a board move along the Default flow by a manager and refused for the team; the bulk changes, each project on its
// own. The spec moves back what it moves. Authorization stays on.
// Run: ./moq test mr-boss --spec Projects
const webroot = "component://webroot/screen/webroot.xml"
const projectsRoot = "component://mr-boss/screen/Projects.xml"

function render(path, parameters) {
    const str = ec.screen.makeTest().rootScreen(webroot).renderMode("qvt").withStaticData().render(path, Object.assign({ lastStandalone: "true" }, parameters || {}), null)
    const output = String(str.output || "")
    ec.message.clearErrors()
    return { status: str.status, errors: str.errorMessages.join(" | "), output, broken: /Error rendering|Exception in render/.test(output) }
}
function post(path, parameters) {
    const str = ec.screen.makeTest().rootScreen(projectsRoot).render(path, parameters || {}, "post")
    const output = String(str.output || "")
    let json = null
    try { json = JSON.parse(output) } catch (err) { json = null }
    ec.message.clearErrors()
    return { status: str.status, errors: str.errorMessages.join(" | "), json: json || {}, output }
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
// a status set as it was, past the flow (the framework checks a status change against the flows)
const setStatus = (workEffortId, statusId) => sys(() => { const row = ec.entity.find("mantle.work.effort.WorkEffort").condition("workEffortId", workEffortId).one(); row.statusId = statusId; row.update() })
const rows = (parameters) => sys(() => call("ironstone.projects.ProjectServices.find#Projects", Object.assign({ pageSize: 200 }, parameters || {})))
// the demo's projects (this component's data files), not those another spec made, here or in another component's run before
const demoProjects = new Set()
for (const fileRef of ec.resource.getLocationReference("component://mr-boss/data/demo").getDirectoryEntries())
    if (fileRef.location.endsWith(".xml"))
        for (const match of String(ec.resource.getLocationText(fileRef.location) || "").matchAll(/<mantle\.work\.effort\.WorkEffort workEffortId="([^"]+)" workEffortTypeEnumId="WetProject"/g))
            demoProjects.add(match[1])
const idsOf = (out) => Array.from(out.rowList || []).map((row) => row.workEffortId).filter((id) => demoProjects.has(String(id)))

spec({
    setupSpec() { login("john.doe") },
})

feature("the chips and the find narrow the projects the user sees, templates left out, each row with its numbers", {
    when() {
        return { active: rows({}), all: rows({ list: "all" }), planned: rows({ list: "planned" }), atRisk: rows({ list: "atRisk" }),
            mine: rows({ list: "mine" }), text: rows({ list: "all", text: "portal" }), client: rows({ list: "all", clientPartyId: "ORG_ACME" }),
            health: rows({ list: "all", healthEnumId: "WehOnTrack" }), subs: rows({ list: "all", subProjects: "Y" }), program: rows({ list: "all", parentWorkEffortId: "ACME" }) }
    },
    then(found) {
        const ids = Object.fromEntries(Object.entries(found).map(([key, out]) => [key, idsOf(out)]))
        ids.active.includes("ACME")
        ids.active.includes("IRON")
        !ids.active.includes("HIRE")
        ids.all.includes("HIRE")
        !ids.all.includes("TPLWEB")
        !ids.all.includes("ACMEAPP")
        ids.planned.includes("HIRE")
        ids.atRisk == ["ACME"]
        ids.mine.includes("IRON")
        ids.text == ["ACME"]
        ids.client == ["ACME"]
        ids.health == ["IRON"]
        found.active.counts.active >= 2
        found.active.counts.all >= 3
        // the sub-project after its program, and alone with the program's filter
        ids.subs.indexOf("ACMEAPP") == ids.subs.indexOf("ACME") + 1
        ids.program == ["ACMEAPP"]
        const acme = found.all.rowList.find((row) => row.workEffortId === "ACME")
        acme.clientName == "Another Company Making Everything"
        acme.managerName == "John Doe"
        acme.healthLabel == "At risk"
        acme.healthColor == "warning"
        acme.statusLabel == "In Progress"
        acme.nextMilestoneName == "Go live"
        acme.subProjectCount == 1
        acme.openItems == 5
        acme.doneCount == 1
        acme.hoursText == "32 of 160 h"
        acme.budgetUsedText != ""
        found.all.withMoney == true
        // each project has its own people and numbers, and one alone the same as in the list
        const iron = found.all.rowList.find((row) => row.workEffortId === "IRON")
        iron.clientPartyId != acme.clientPartyId
        iron.nextMilestoneId != acme.nextMilestoneId
        iron.itemCount >= 1
        iron.subProjectCount == 0
        found.health.rowList.filter((row) => demoProjects.has(row.workEffortId)) == [iron]
        found.text.rowList.filter((row) => demoProjects.has(row.workEffortId)) == [acme]
    },
})

feature("Joe Developer sees the projects he is on and the General ones, not the Work group project HIRE, and no money", {
    when() { return as("joe.developer", () => rows({ list: "all" })) },
    then(out) {
        const ids = idsOf(out)
        ids.includes("IRON")
        ids.includes("ACME")
        !ids.includes("HIRE")
        out.withMoney == false
    },
})

feature("the list renders in qvt with its chips, find, board and bulk changes; the team gets no New project", {
    when() {
        return { list: render("apps/Projects/Projects", {}), all: render("apps/Projects/Projects", { list: "all", subProjects: "Y" }),
            joe: as("joe.developer", () => render("apps/Projects/Projects", {})) }
    },
    then({ list, all, joe }) {
        list.status == 200
        list.errors == ""
        !list.broken
        list.output.includes("Acme customer portal")
        list.output.includes("New project")
        list.output.includes("At risk")
        list.output.includes("Show sub-projects")
        list.output.includes("data-health=\"WehAtRisk\"")
        list.output.includes("Put on hold")
        all.output.includes("Acme mobile app")
        all.output.includes("Sub-projects shown")
        joe.status == 200
        !joe.broken
        !joe.output.includes("New project")
        !joe.output.includes("Hiring plan 2027")
    },
})

feature("a board move takes a project along the Default flow for a manager; the team's move is refused", {
    when() {
        const moved = post("Projects/List/moveCard", { workEffortId: "HIRE", statusId: "WeApproved" })
        const status = one("mantle.work.effort.WorkEffort", { workEffortId: "HIRE" }).statusId
        setStatus("HIRE", "WeInPlanning")
        const joe = as("joe.developer", () => post("Projects/List/moveCard", { workEffortId: "IRON", statusId: "WeOnHold" }))
        return { moved, status, joe, iron: one("mantle.work.effort.WorkEffort", { workEffortId: "IRON" }).statusId }
    },
    then({ moved, status, joe, iron }) {
        moved.errors == ""
        moved.json.messageInfos[0].message.includes("Approved")
        status == "WeApproved"
        joe.errors.includes("Only the managers of IRON")
        iron == "WeInProgress"
    },
})

feature("the bulk changes take each project on its own: a manager set, one project held and moved back", {
    when() {
        const held = post("Projects/List/bulkAction", { bulk: "hold", selectedIds: "IRON,NOPE", keep: "{\"list\":\"all\"}" })
        const ironHeld = one("mantle.work.effort.WorkEffort", { workEffortId: "IRON" }).statusId
        setStatus("IRON", "WeInProgress")
        const manager = post("Projects/List/bulkAction", { bulk: "manager", selectedIds: "HIRE", value: "ORG_ZIZI_JD", keep: "{}" })
        const pm = sys(() => Array.from(ec.entity.find("mantle.work.effort.WorkEffortParty").condition({ workEffortId: "HIRE", roleTypeId: "ProjectManager" })
                .conditionDate("fromDate", "thruDate", null).list()).map((row) => row.partyId))
        // back: John Doe the only project manager of HIRE again
        sys(() => call("mantle.work.WorkEffortServices.remove#WorkEffortParty", { workEffortId: "HIRE", partyId: "ORG_ZIZI_JD", roleTypeId: "ProjectManager" }))
        return { held, ironHeld, manager, pm }
    },
    then({ held, ironHeld, manager, pm }) {
        ironHeld == "WeOnHold"
        held.errors == ""
        manager.errors == ""
        pm == ["ORG_ZIZI_JD"]
    },
})

// A custom group can grant the manager screens and actions while retaining Mantle's independent money check.
feature("a custom group with the manager grant and TIME_ENTRY_RATE manages Projects and sees its money", {
    allowMessageErrors: true,
    when() {
        sys(() => {
            if (ec.entity.find("moqui.security.UserGroup").condition("userGroupId", "BT_PRJ_MANAGERS").count()) return
            call("create#moqui.security.UserGroup", { userGroupId: "BT_PRJ_MANAGERS", description: "Spec project managers of a custom group" })
            const artifactAuthzId = "BT_PRJ_MANAGERS"
            call("create#moqui.security.ArtifactAuthz", { artifactAuthzId, userGroupId: "BT_PRJ_MANAGERS",
                artifactGroupId: "BOSS_PROJECTS_MANAGERS", authzTypeEnumId: "AUTHZT_ALWAYS", authzActionEnumId: "AUTHZA_ALL" })
            for (const entityFilterSetId of ["MANTLE_PROJECT_STAFF", "MANTLE_USER_ORG", "MANTLE_PRIVATE_CONTACT"])
                call("create#moqui.security.ArtifactAuthzFilter", { artifactAuthzId, entityFilterSetId })
            for (const userPermissionId of ["PROJECT_MANAGE", "TIME_ENTRY_RATE"])
                call("create#moqui.security.UserGroupPermission", { userGroupId: "BT_PRJ_MANAGERS", userPermissionId, fromDate: new Date(0) })
            for (const [first, username, groups] of [["Mona", "prj.custom", ["BOSS_USERS", "BOSS_PROJECT_TEAM", "BT_PRJ_MANAGERS"]],
                    ["Ned", "prj.plain", ["BOSS_USERS", "BOSS_PROJECT_TEAM"]]]) {
                const partyId = call("mantle.party.PartyServices.create#Person", { firstName: first, lastName: "Custom" }).partyId
                call("create#mantle.party.PartyRelationship", { relationshipTypeEnumId: "PrtEmployee", fromPartyId: partyId, fromRoleTypeId: "Employee",
                    toPartyId: "ORG_ZIZI_SERVICES", toRoleTypeId: "OrgEmployer", fromDate: new Date(0) })
                const userId = call("mantle.party.PartyServices.create#PartyUserAccount", { partyId, emailAddress: `${username}@example.com`, username,
                    newPassword: "Lantern-quartz-41!", newPasswordVerify: "Lantern-quartz-41!" }).userId
                for (const userGroupId of groups) call("create#moqui.security.UserGroupMember", { userGroupId, userId, fromDate: new Date(0) })
            }
        })
        const reads = (username) => {
            login(username, "Lantern-quartz-41!")
            try {
                let settings = ""
                try { sys(() => call("ironstone.projects.ProjectServices.check#SettingsManager", {})) } catch (e) { settings = String(e.message) }
                settings += ec.message.errorsString
                ec.message.clearErrors()
                return { settings, withMoney: !!rows({}).withMoney }
            } finally { login("john.doe") }
        }
        return { custom: reads("prj.custom"), plain: reads("prj.plain") }
    },
    then({ custom, plain }) {
        custom.settings == ""
        custom.withMoney === true
        plain.settings.includes("Only project managers change the Projects settings")
        plain.withMoney === false
    },
})

// Big-Reviews1 6.11 (Easy-Wins D-10): Projects' call context, through CallerParties.js, when ACME rings: a Projects user is shown
// ACME's active project; a Warehouse user, who has no Projects, is shown none of it (a caller id can be faked: the provider answers
// only what the user reads anyway)
feature("a client's call shows a Projects user the client's active projects and a user without Projects none", {
    when() {
        sys(() =>
            call("mantle.party.ContactServices.create#TelecomNumber", {
                partyId: "ORG_ACME",
                countryCode: "1",
                areaCode: "801",
                contactNumber: "777-0391",
                contactMechPurposeId: "PhoneWork"
            })
        )
        // as the shell asks them (the call is the system's; each provider runs as its app, authorization on, as the user)
        const ask = username =>
            as(username, () =>
                sys(() => call("org.moqui.ui.ShellServices.call#Providers", {hook: "call-context", parameters: {number: "+18017770391"}}))
            )
        const projects = answer =>
            Array.from(answer.results || [])
                .filter(result => result.sourceId === "boss.projects")
                .flatMap(result => Array.from(result.recordList || []))
        const admin = ask("john.doe")
        // the four providers of D-10 answer without failing (Accounting, People and Warehouse find nothing of ACME's)
        const failed = Array.from(admin.failedParts || []).map(part => part.sourceId)
        return {projectsUser: projects(admin), warehouseUser: projects(ask("warehouse.receive")), failed}
    },
    then({projectsUser, warehouseUser, failed}) {
        projectsUser.some(row => row.url.includes("/qapps/Projects/Projects/ProjectDetail?workEffortId="))
        warehouseUser == []
        !failed.some(sourceId => ["boss.projects", "boss.accounting", "boss.people", "boss.warehouse"].includes(sourceId))
    }
})
