// Client access is Projects' access model (impl-projects.md P10a, P10b; design-projects.md §1.1, §4 ProjectCode, §7 Code, §15
// Client access and Chatter for client users): a client contact who signs in (sheldon.acme of Acme on ACME; gob.bluth of Bluth
// Corp on BLUTH, both in BOSS_PROJECT_CLIENT, which holds Mantle's PROJECT_CLIENT and the framework's EXTERNAL_USER;
// data/demo/42Users.xml), with authorization on.
// Here: they open Projects alone; every IronStone write but those of ironstone.client.ClientServices is in the deny pattern
// BOSS_PROJECTS_INTERNAL (data/BossSetupData02Projects.xml); and no record of another client or internal one is read by its id, in
// search or by the pickers. What they read and write of their own is in ProjectsClientWork, rooms, files and the team's own
// access in ProjectsClientRooms, code in ProjectsClientCode. Screens whose logic another spec owns (Home, ProjectDetail,
// WorkItemDetail, Billing, Code) are not rendered: a refusal is checked by a service, a transition or a refused render's status.
// Run: ./moq test mr-boss --spec ProjectsAccess
const { SHELDON, SHELDON_ID, JOHN_ID, REPO, ACME_SECRETS, leaksOf, render, hit, sys, as, service, menuLevels, internalRecords } =
    ec.resource.script("component://mr-boss/test/Projects/ProjectsAccessLib.js")

spec({
    stepwise: false,
    setupSpec() {
        login("john.doe")
        internalRecords.make()
    },
    cleanupSpec() {
        internalRecords.remove()
    },
})

feature("who opens what: a client opens Projects alone, refused the internal screens, Accounting's and the REST API; the team opens them", {
    when() {
        // the internal sections and mounts a client is denied by location (BOSS_PROJECTS_INTERNAL), as menu data: 403 or 200
        const MENUS = ["Commons", "Comms", "Projects/Time", "Projects/Reports", "Projects/Settings", "Projects/Billing/Rates", "Projects/Code/GitAccess"]
        const menus = () => MENUS.map((path) => `${path} ${hit("../menuData/apps/" + path).status}`)
        const client = as(SHELDON, () => {
            const shell = hit("../shellData")
            const projects = (shell.json?.apps || []).find((app) => app.name === "Projects")
            const levels = {}
            Object.assign(levels, menuLevels(hit("../menuData/apps/Projects/WorkItems")))
            return { apps: (shell.json?.apps || []).map((app) => app.name), menus: menus(), levels,
                quickKinds: (projects?.providers?.quickCreate || []).map((kind) => kind.kind),
                paletteActions: (projects?.providers?.paletteActions || []).map((action) => action.label),
                // a refused render's status: a section, a ProjectDetail tab mounted elsewhere, a Shared screen at its mount, Compare
                refused: [render("Time"), render("Projects/ProjectDetail/Money", { workEffortId: "ACME" }), render("Projects/ProjectDetail/Requirements", { workEffortId: "ACME" }),
                    render("Billing/OrderDetail", {}),
                    render("Code/Compare", { repositoryId: REPO }), render("WorkItems/Backlog", { rootWorkEffortId: "ACME" }, "qvue")].map((out) => out.refused),
                commonsHome: hit("Commons/Home").refused,
                // the entity and Mantle REST APIs
                rest: [hit("../rest/e1/mantle.work.effort.WorkEffort", { workEffortId: "BLUTH" }), hit("../rest/e1/mantle.work.effort.WorkEffort/ACME"),
                    hit("../rest/e1/mantle.request.Request"), hit("../rest/s1/mantle/parties", { partyId: "ORG_BLUTH" })],
                myInfo: hit("../rest/s1/mantle/my/userOrgInfo").output,
                permissions: { external: ec.user.hasPermission("EXTERNAL_USER"), projectClient: ec.user.hasPermission("PROJECT_CLIENT") },
                customerMount: hit("Accounting/Receivables/Customer360", { organizationPartyId: "BOSS_ACCT_ORG", customerPartyId: "ORG_ACME", lastStandalone: "true" }),
            }
        })
        const team = as("john.doe", () => ({ apps: menuLevels(hit("../menuData/apps/Projects")).apps || [], menus: menus(),
            permissions: { external: ec.user.hasPermission("EXTERNAL_USER"), projectClient: ec.user.hasPermission("PROJECT_CLIENT") } }))
        // the shared Customer360's own guard (its service), which the mount does not reach when the screen is rendered at its root
        const accounting = ec.resource.script("component://mr-boss/test/Accounting/AccountingSpecLib.js")
        const customer = { organizationPartyId: "BOSS_ACCT_ORG", customerPartyId: "ORG_ACME", appRoot: "Accounting" }
        const nativeClient = as(SHELDON, () => accounting.refusal("mantle.account.CustomerFinanceServices.get#CustomerFinance", customer))
        const nativeAr = accounting.asUser("finance.ar", () => accounting.refusal("mantle.account.CustomerFinanceServices.get#CustomerFinance", customer), true)
        return { client, team, nativeClient, nativeAr }
    },
    then({ client, team, nativeClient, nativeAr }) {
        client.apps == ["Projects"]
        team.apps.includes("Projects")
        team.apps.includes("Commons")
        team.apps.includes("Comms")
        client.menus == ["Commons 403", "Comms 403", "Projects/Time 403", "Projects/Reports 403", "Projects/Settings 403", "Projects/Billing/Rates 403", "Projects/Code/GitAccess 403"]
        team.menus == ["Commons 200", "Comms 200", "Projects/Time 200", "Projects/Reports 200", "Projects/Settings 200", "Projects/Billing/Rates 200", "Projects/Code/GitAccess 200"]
        // the client's menu: Home, Projects, Work items, Requests, and P10b's Code (shared repositories) and Billing (its own invoices)
        client.levels.Projects.slice().sort() == ["Billing", "Code", "Home", "Projects", "Requests", "WorkItems"]
        client.levels.WorkItems == ["Timeline"]
        // no quick-create kind or palette action of an internal screen
        client.quickKinds == []
        client.paletteActions == []
        client.refused == [true, true, true, true, true, true]
        client.commonsHome
        client.rest.map((out) => out.status != 200) == [true, true, true, true]
        leaksOf(client.rest.map((out) => out.output).join("\n") + client.myInfo, ACME_SECRETS.concat(["Bluth Corp"])) == []
        client.permissions == { external: true, projectClient: true }
        team.permissions == { external: false, projectClient: false }
        // Accounting's customer screen: refused at its mount, its service refused natively; the same request answers the AR user
        client.customerMount.refused || /Accounting access is required/i.test(client.customerMount.output)
        !client.customerMount.output.includes("billing.acme@test.com")
        nativeClient.includes("PERMISSION_DENIED")
        nativeAr == ""
    },
})

feature("every IronStone write service is in the client's deny pattern, and only ironstone.client services are outside it", {
    when() {
        const READS = ["get", "find", "search", "check", "clean", "decorate", "describe", "list", "lookup", "match", "parse", "suggest"]
        const patterns = sys(() => ec.entity.find("moqui.security.ArtifactGroupMember").condition({ artifactGroupId: "BOSS_PROJECTS_INTERNAL",
            artifactTypeEnumId: "AT_SERVICE" }).list()).map((row) => new RegExp("^(?:" + row.artifactName + ")$"))
        const root = "component://mr-boss/service/ironstone"
        const notDenied = []
        const clientExtra = []
        const clientWrites = []
        const clientDenied = []
        const walk = (location, prefix) => {
            for (const ref of ec.resource.getLocationReference(location).getDirectoryEntries()) {
                const name = ref.location.substring(ref.location.lastIndexOf("/") + 1)
                if (ref.isDirectory()) { walk(ref.location, prefix + name + "."); continue }
                if (!name.endsWith(".xml")) continue
                const className = prefix + name.replace(/\.xml$/, "")
                const clientFile = className === "client.ClientServices"
                if (className.startsWith("client.") && !clientFile) clientExtra.push(className)
                for (const match of String(ref.getText()).matchAll(/<service verb="([A-Za-z]+)" noun="([A-Za-z]+)"([^>]*)>/g)) {
                    // an interface only declares parameters for the services that implement it; it cannot be called
                    if (/type="interface"/.test(match[3]) || READS.includes(match[1])) continue
                    const full = "ironstone." + className + "." + match[1] + "#" + match[2]
                    const denied = patterns.some((pattern) => pattern.test(full))
                    if (clientFile) {
                        clientWrites.push(full)
                        if (denied) clientDenied.push(full)
                    } else if (!denied) notDenied.push(full)
                }
            }
        }
        walk(root, "")
        const clientText = String(ec.resource.getLocationReference(root + "/client/ClientServices.xml").getText())
        const remoteOpen = (clientText.match(/<service verb="/g) || []).length - (clientText.match(/<service verb="[^"]+" noun="[^"]+" allow-remote="false"/g) || []).length
        // an artifactName is at most 255 characters, which MySQL holds to and Postgres does not: a longer one stops its file's load
        const tooLong = sys(() => ec.entity.find("moqui.security.ArtifactGroupMember").selectField("artifactGroupId").selectField("artifactName").list())
            .filter((row) => row.artifactName.length > 255).map((row) => row.artifactGroupId + ": " + row.artifactName)
        return { notDenied, clientExtra, clientWrites, clientDenied, remoteOpen, tooLong }
    },
    then({ notDenied, clientExtra, clientWrites, clientDenied, remoteOpen, tooLong }) {
        notDenied == []
        tooLong == []
        clientExtra == []
        clientDenied == []
        clientWrites.length >= 6
        remoteOpen == 0
    },
})

feature("a client reads no record of another client nor an internal one: by its id, in search, the palette or the pickers", {
    when() {
        return as(SHELDON, () => {
            const seen = (entityName, id) => hit("Projects/Chatter/chatterData", { recordEntity: entityName, recordId: id }).json?.visible === true
            const groups = {}
            for (const text of ["Bluth", "BLUTH-1", "Hiring", "HIRE", "IRON-3", "Acme", "ACME-3", "!1", "iron"])
                groups[text] = (hit("../shellSearch", { text, limit: "10" }).json?.groups || []).reduce((total, group) => total + (group.rows || []).length, 0)
            return {
                // another client's project and item, an internal project, milestone, release and request, a project the client is not on
                seen: ["BLUTH", "BLUTH-1", "IRON", "IRON-MS-2", "IRON-REL-2", "ACMEAPP"].filter((id) => seen("mantle.work.effort.WorkEffort", id))
                    .concat(seen("mantle.request.Request", "BOSS_DEMO_PREQ_IRON1") ? ["BOSS_DEMO_PREQ_IRON1"] : []),
                direct: sys(() => ({
                    projects: ["BLUTH", "IRON", "ACMEAPP"].filter((id) => service("mantle.work.ProjectServices.get#ProjectAccess", { workEffortId: id, need: "none" }).canView),
                    items: ["BLUTH-1", "ACME-3", "IRON-3"].filter((id) => service("mantle.work.TaskServices.get#TaskAccess", { workEffortId: id, app: "projects", need: "check" }).visible),
                })),
                ironRequest: render("Requests/RequestDetail", { requestId: "BOSS_DEMO_PREQ_IRON1" }),
                json: [hit("Projects/WorkItems/Timeline/timeline", { rootWorkEffortId: "BLUTH" }),
                    hit("Projects/WorkItems/List/workItemAncestors", { workEffortId: "IRON-3" }),
                    hit("Projects/WorkItems/WorkItemDetail/subItemLevel", { workEffortId: "IRON-1", parentWorkEffortId: "IRON-1" }),
                    hit("Projects/Chatter/recordCard", { recordEntity: "mantle.work.effort.WorkEffort", recordId: "BLUTH-1" }),
                    hit("Projects/Chatter/timeline", { recordEntity: "mantle.work.effort.WorkEffort", recordId: "BLUTH-1" })].map((found) => found.output).join("\n"),
                groups,
                pickers: [hit("Projects/Projects/List/clientSearch", { term: "B" }), hit("Projects/Projects/List/peopleSearch", { term: "o" }),
                    hit("Projects/Requests/List/customerSearch", { term: "Bluth" }), hit("Projects/Chatter/searchRecords", { term: "Bluth" }),
                    hit("Projects/Chatter/searchUsers", { term: "Gob" }), hit("Projects/WorkItems/WorkItemDetail/itemSearch", { workEffortId: "ACME-1", term: "a", use: "parent" })]
                    .map((found) => found.output).join("\n"),
            }
        })
    },
    then({ seen, direct, ironRequest, json, groups, pickers }) {
        seen == []
        direct.projects == []
        direct.items == []
        ironRequest.status == 200
        !ironRequest.broken
        !ironRequest.output.includes("Leave holidays")
        leaksOf(ironRequest.output + json, ACME_SECRETS.concat(["IronStone Projects", "Acme mobile app"])) == []
        !json.includes("Frozen banana")
        Object.entries(groups).filter(([text, found]) => found > 0).map(([text]) => text) == []
        leaksOf(pickers, ACME_SECRETS.concat(["Bluth Corp", "Gob Bluth"])) == []
    },
})
