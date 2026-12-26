// Client access is Projects' access model (impl-projects.md P10a, P10b; design-projects.md §1.1, §4 ProjectCode, §7 Code, §15
// Client access and Chatter for client users): a client contact who signs in (sheldon.acme of Acme on ACME; gob.bluth of Bluth
// Corp on BLUTH, both in BOSS_PROJECT_CLIENT, which holds Mantle's PROJECT_CLIENT and the framework's EXTERNAL_USER;
// data/demo/42Users.xml), with authorization on.
// Here: they read their own project's part and never another client's record, an internal note, a rate or a cost, and write only
// through ironstone.client.ClientServices.
// Run: ./moq test mr-boss --spec ProjectsClientWork
const { SHELDON, GOB, SHELDON_ID, GOB_ID, JOHN_ID, ACME_SECRETS, BLUTH_SECRETS, leaksOf, render, hit, sys, as, underProjects, service, refusedHit, one, rows, count, internalRecords } =
    ec.resource.script("component://mr-boss/test/Projects/ProjectsAccessLib.js")
const CLIENT = "ironstone.client.ClientServices."
const made = {}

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

feature("the client's own project: its lists, timeline and services hold its project, shared items and requests, nothing internal or of another client", {
    when() {
        // a public form's request matched to sheldon by a typed address, not confirmed: staff's alone (SEC-BOS-103)
        sys(() => {
            if (ec.entity.find("mantle.request.Request").condition("requestId", "BOSS_TEST_PREQ_FORM").count()) return
            call("create#mantle.request.Request", { requestId: "BOSS_TEST_PREQ_FORM", requestName: "ZQW unverified form request", requestTypeEnumId: "RqtSupport",
                statusId: "ReqSubmitted", rootWorkEffortId: "ACME", filedByPartyId: "ORG_ACME_SA", senderVerified: "N", requestDate: ec.user.nowTimestamp })
            call("create#mantle.request.RequestParty", { requestId: "BOSS_TEST_PREQ_FORM", partyId: "ORG_ACME_SA", roleTypeId: "Reporter", fromDate: new Date(0) })
        })
        const policyTriage = (intakeTriagePartyId) => sys(() => call("update#mantle.work.effort.ProjectPolicy", { projectPolicyId: "ZIZI_SERVICES_PROJECTS", intakeTriagePartyId }))
        sys(() => call("mantle.work.ProjectServices.store#ProjectProfile", { workEffortId: "ACME", intakeTriagePartyId: "EX_JOHN_DOE" }))
        policyTriage("EX_JOHN_DOE")
        // a work effort with no profile of its own: the organization's alone
        const bare = { workEffortId: "ACME-1", organizationPartyId: "ORG_ZIZI_SERVICES" }
        const sheldon = as(SHELDON, () => {
            // a record as Chatter finds it (get#RecordLinkInfo under the client's authorization)
            const seen = (entityName, id) => hit("Projects/Chatter/chatterData", { recordEntity: entityName, recordId: id }).json?.visible === true
            return {
                projects: render("Projects/List", { list: "all" }), workItems: render("WorkItems/List", { list: "all" }), requests: render("Requests/List", { list: "all" }),
                timeline: hit("Projects/WorkItems/Timeline/timeline", { rootWorkEffortId: "ACME" }),
                json: [hit("Projects/WorkItems/List/fieldValue", { workEffortId: "ACME-1", field: "due" }, "post"),
                    hit("Projects/WorkItems/List/workItemAncestors", { ids: "ACME-2,ACME-3" }),
                    hit("Projects/WorkItems/WorkItemDetail/subItemLevel", { workEffortId: "ACME-1" }),
                    hit("Projects/Projects/Roadmap/fieldValue", { planWorkEffortId: "ACME-MS-1", field: "due" }, "post"),
                    hit("Projects/Chatter/recordCard", { recordEntity: "mantle.work.effort.WorkEffort", recordId: "ACME-1" }),
                    hit("Projects/Projects/List", { list: "all", renderMode: "json" })].map((found) => found.output).join("\n"),
                records: { acme: seen("mantle.work.effort.WorkEffort", "ACME"), acme1: seen("mantle.work.effort.WorkEffort", "ACME-1"),
                    acme3: seen("mantle.work.effort.WorkEffort", "ACME-3"), milestone: seen("mantle.work.effort.WorkEffort", "ACME-MS-1"),
                    request1: seen("mantle.request.Request", "BOSS_DEMO_PREQ_ACME1"), request2: seen("mantle.request.Request", "BOSS_DEMO_PREQ_ACME2"),
                    formRequest: seen("mantle.request.Request", "BOSS_TEST_PREQ_FORM"),
                    note: seen("mantle.party.communication.CommunicationEvent", internalRecords.made.notes[0]),
                    message: seen("mantle.party.communication.CommunicationEvent", "BOSS_DEMO_ACME_MSG1"),
                    demoNote: seen("mantle.party.communication.CommunicationEvent", "BOSS_DEMO_ACME_NOTE1"),
                    update: seen("mantle.party.communication.CommunicationEvent", "BOSS_DEMO_ACME_UPD1"),
                    internalUpdate: seen("mantle.party.communication.CommunicationEvent", internalRecords.made.notes[3]),
                    party: seen("mantle.party.Party", "ORG_ACME"), rate: seen("mantle.humanres.rate.RateAmount", "BOSS_TEST_CLI_RATE") },
                // the services that do not depend on the caller's authorization, as the client
                direct: sys(() => ({
                    vis: service("mantle.work.ProjectServices.get#VisibleProjectInfo"),
                    activity: JSON.stringify(service("mantle.work.ProjectServices.get#ProjectActivity", { workEffortId: "ACME", pageSize: 100 }).activityList || []),
                    tree: (service("mantle.work.ProjectServices.get#WorkItemTree", { rootWorkEffortId: "ACME", topLevel: true }).workItemList || []).map((row) => row.workEffortId),
                    time: (service("mantle.work.TimeServices.find#TimeEntries", { rootWorkEffortId: "ACME", withRates: true }).rowList || []).length,
                    sprints: (service("ironstone.projects.PlanningServices.get#ProjectSprints", { rootWorkEffortId: "IRON", includeClosed: true }).sprintList || []).length,
                    access: service("mantle.work.ProjectServices.get#ProjectAccess", { workEffortId: "ACME", need: "none" }),
                    task: service("mantle.work.TaskServices.get#TaskAccess", { workEffortId: "ACME-1", app: "projects", need: "check" }),
                    clientInfo: service("mantle.work.ProjectServices.get#ClientProjectInfo"),
                })),
                settings: underProjects(() => ({
                    profiles: ec.entity.find("mantle.work.effort.ProjectProfile").count(),
                    own: service("mantle.work.ProjectServices.get#ProjectSettings", { workEffortId: "ACME" }),
                    bare: service("mantle.work.ProjectServices.get#ProjectSettings", bare),
                })),
            }
        })
        sys(() => call("mantle.work.ProjectServices.store#ProjectProfile", { workEffortId: "ACME", intakeTriagePartyId: "" }))
        const staff = sys(() => call("mantle.work.ProjectServices.get#ProjectSettings", bare))
        policyTriage(null)
        const gob = as(GOB, () => ({ projects: render("Projects/List", { list: "all" }), workItems: render("WorkItems/List", { list: "all" }) }))
        return { sheldon, gob, staff }
    },
    then({ sheldon, gob, staff }) {
        const pages = { projects: sheldon.projects, workItems: sheldon.workItems, requests: sheldon.requests, gobProjects: gob.projects, gobWorkItems: gob.workItems }
        Object.entries(pages).filter(([name, page]) => page.status != 200 || page.refused || page.broken).map(([name, page]) => `${name} ${page.status}`) == []
        sheldon.projects.output.includes("Acme customer portal")
        !sheldon.projects.output.includes("Acme mobile app")
        sheldon.workItems.output.includes("Customer sign-in")
        sheldon.workItems.output.includes("Sign-in page")
        !sheldon.workItems.output.includes("ACME-3")
        !sheldon.workItems.output.includes("NewWorkItemDialog")
        !sheldon.workItems.output.includes("ACME-6")
        sheldon.requests.output.includes("Export the portal's users to a spreadsheet")
        sheldon.requests.output.includes("The sign-in page is slow on phones")
        !sheldon.requests.output.includes("Bring over the tickets of the old tracker")
        leaksOf([sheldon.projects, sheldon.workItems, sheldon.requests, sheldon.timeline].map((page) => page.output).join("\n") + sheldon.json, ACME_SECRETS) == []
        sheldon.json.includes("Sign-in page")
        gob.projects.output.includes("Bluth banana stand site")
        gob.workItems.output.includes("Frozen banana menu page")
        !gob.workItems.output.includes("Price the stand")
        leaksOf(gob.projects.output + gob.workItems.output, BLUTH_SECRETS) == []
        !sheldon.requests.output.includes("ZQW unverified form request")
        sheldon.records == { acme: true, acme1: true, acme3: false, milestone: true, request1: true, request2: true, formRequest: false, note: false, message: true,
            demoNote: false, update: true, internalUpdate: false, party: false, rate: false }
        sheldon.direct.vis.isClient == true
        sheldon.direct.vis.allProjects == false
        sheldon.direct.vis.visibleProjectIds == ["ACME"]
        sheldon.direct.vis.memberProjectIds == []
        sheldon.direct.vis.managedProjectIds == []
        leaksOf(sheldon.direct.activity, ACME_SECRETS) == []
        !sheldon.direct.activity.includes("\"kind\":\"comment\"")
        sheldon.direct.tree.length > 0
        !sheldon.direct.tree.includes("ACME-3")
        !sheldon.direct.tree.includes("ACME-6")
        sheldon.direct.time == 0
        sheldon.direct.sprints == 0
        sheldon.direct.access.canView == true
        sheldon.direct.access.canUpdate == false
        sheldon.direct.access.canManage == false
        sheldon.direct.task.visible == true
        sheldon.direct.task.canUpdate == false
        sheldon.direct.clientInfo.clientProjectIds == ["ACME"]
        sheldon.direct.clientInfo.clientOrgIds == ["ORG_ACME"]
        sheldon.direct.clientInfo.clientContactPartyIds.includes("ORG_ACME_BA")
        !sheldon.direct.clientInfo.scopePartyIds.includes("ORG_BLUTH")
        // the project's profile is not a client's to read: of its settings there, the modules, not who triages its requests
        sheldon.settings.profiles == 0
        sheldon.settings.own.settings.modules == "requests,time,money,client"
        // nor the organization's, whether the project has a profile or not; staff have it
        ;["intakeTriagePartyId", "intakeTypesOffered", "intakeDefaultType"].filter((name) => sheldon.settings.own.settings[name] || sheldon.settings.bare.settings[name]) == []
        staff.settings.intakeTriagePartyId == "EX_JOHN_DOE"
    },
})

feature("a client writes only its own: its request, file, message, reply and gate are taken; the same on another's record, and every other write, refused", {
    given() {
        made.gate = one("mantle.approval.Approval", { approvalId: "BOSS_DEMO_ACME_AP1" })
        made.milestoneStatus = one("mantle.work.effort.WorkEffort", { workEffortId: "ACME-MS-1" }).statusId
        made.requestIds = []
        made.eventIds = []
    },
    when() {
        const item = one("mantle.work.effort.WorkEffort", { workEffortId: "ACME-1" })
        const refusedBody = "<p>ZQW-REFUSED</p>"
        const messages = () => count("mantle.party.communication.CommunicationEvent", { fromPartyId: SHELDON_ID, body: refusedBody })
        const messagesBefore = messages()
        // the refusals: each the same call as a write below that is taken, on a record or in a state the client may not write
        const tried = as(SHELDON, () => ({
            // every write verb of an IronStone service is one deny (BOSS_PROJECTS_INTERNAL): a status change, a roadmap and a release move
            status: hit("Projects/WorkItems/WorkItemDetail/changeStatus", { workEffortId: "ACME-1", toStatusId: "WeComplete" }, "post"),
            plan: hit("Projects/Projects/Roadmap/savePlanItem", { rootWorkEffortId: "ACME", workEffortTypeEnumId: "WetMilestone", workEffortName: "Client milestone" }, "post"),
            release: hit("Projects/Projects/ReleaseDetail/releaseRelease", { workEffortId: "ACME-MS-1" }, "post"),
            // a message on a record the client does not see (a Work group item, another client's item, a party), a reply to a note or off its record
            messageWorkGroup: hit("Projects/Chatter/sendMessage", { recordEntity: "mantle.work.effort.WorkEffort", recordId: "ACME-3", body: refusedBody }, "post"),
            messageOtherClient: hit("Projects/Chatter/sendMessage", { recordEntity: "mantle.work.effort.WorkEffort", recordId: "BLUTH-1", body: refusedBody }, "post"),
            messageParty: hit("Projects/Chatter/sendMessage", { recordEntity: "mantle.party.Party", recordId: "ORG_ACME", body: refusedBody }, "post"),
            replyToNote: hit("Projects/Chatter/reply", { recordEntity: "mantle.work.effort.WorkEffort", recordId: "ACME-1", parentCommEventId: "BOSS_DEMO_ACME_NOTE1", body: refusedBody }, "post"),
            replyOffRecord: hit("Projects/Chatter/reply", { recordEntity: "mantle.work.effort.WorkEffort", recordId: "ACME-4", parentCommEventId: "BOSS_DEMO_ACME_MSG1", body: refusedBody }, "post"),
            logNote: hit("Projects/Chatter/logNote", { recordEntity: "mantle.work.effort.WorkEffort", recordId: "ACME-1", body: refusedBody }, "post"),
            // a request in another client's project or one without client sign-in; a file on a work item, a script file; another's or a move
            raiseOther: hit("Projects/Requests/List/raiseClientRequest", { newProjectId: "BLUTH", requestName: "ZQW-REFUSED" }, "post"),
            raiseNoSignIn: hit("Projects/Requests/List/raiseClientRequest", { newProjectId: "ACMEAPP", requestName: "ZQW-REFUSED" }, "post"),
            uploadItem: hit("Projects/RecordFiles/upload", { recordEntity: "mantle.work.effort.WorkEffort", recordId: "ACME-1", contentFile: uploadedFile("x.txt", "x") }, "post"),
            uploadScript: hit("Projects/RecordFiles/upload", { recordEntity: "mantle.request.Request", recordId: "BOSS_DEMO_PREQ_ACME1",
                contentFile: uploadedFile("x.svg", "<svg onload='alert(1)'/>") }, "post"),
            cancelNotMine: hit("Projects/Requests/RequestDetail/changeStatus", { requestId: "BOSS_DEMO_PREQ_ACME2", toStatusId: "ReqCancelled" }, "post"),
            moveOn: hit("Projects/Requests/RequestDetail/changeStatus", { requestId: "BOSS_DEMO_PREQ_ACME1", toStatusId: "ReqCompleted" }, "post"),
            // a gate it is not the approver of, setting a gate, a refusal without a reason, a milestone not awaiting it
            gateOther: hit("Projects/Projects/MilestoneDetail/decideGate", { workEffortId: "IRON-MS-2", action: "approve" }, "post"),
            gateSet: hit("Projects/Projects/MilestoneDetail/decideGate", { workEffortId: "ACME-MS-1", action: "gate", approvalRequired: "N" }, "post"),
            gateNoReason: hit("Projects/Projects/MilestoneDetail/decideGate", { workEffortId: "ACME-MS-1", action: "refuse", comments: "" }, "post"),
            gateNotAwaiting: hit("Projects/Projects/MilestoneDetail/decideGate", { workEffortId: "ACME-MS-2", action: "approve" }, "post"),
        }))
        // the approver another Acme contact: Sheldon is not it
        sys(() => ec.entity.find("mantle.work.effort.WorkEffortSetting").condition({ workEffortId: "ACME-MS-1", settingTypeEnumId: "WstApproverParty" }).updateAll({ settingValue: "ORG_ACME_BA" }))
        try {
            tried.gateNotApprover = as(SHELDON, () => hit("Projects/Projects/MilestoneDetail/decideGate", { workEffortId: "ACME-MS-1", action: "approve" }, "post"))
        } finally {
            sys(() => ec.entity.find("mantle.work.effort.WorkEffortSetting").condition({ workEffortId: "ACME-MS-1", settingTypeEnumId: "WstApproverParty" }).updateAll({ settingValue: SHELDON_ID }))
        }
        // outside its own services a client writes no Mantle record, even through a Mantle service
        const mantle = as(SHELDON, () => ({
            request: underProjects(() => service("mantle.request.RequestServices.create#Request",
                { requestName: "ZQW-REFUSED", rootWorkEffortId: "ACME" })),
            event: service("create#mantle.party.communication.CommunicationEvent", { communicationEventTypeId: "Message", fromPartyId: SHELDON_ID, subject: "ZQW-REFUSED" }),
            message: service("mantle.party.CommunicationServices.create#Message", { toPartyIdList: [JOHN_ID], subject: "ZQW-REFUSED", body: "x" }),
            workItem: service("update#mantle.work.effort.WorkEffort", { workEffortId: "ACME-1", workEffortName: "ZQW-REFUSED" }),
            status: service("ironstone.commons.TaskServices.set#TaskStatus", { workEffortId: "ACME-1", toStatusId: "WeComplete", app: "projects" }),
        }))
        // an internal user is no client: the client services refuse it (authorization off, so the refusal is the service's own)
        const internal = as("john.doe", () => sys(() => ({
            send: service(CLIENT + "send#ChatterMessage", { recordEntityName: "mantle.work.effort.WorkEffort", recordId: "ACME-1", body: refusedBody }),
            raise: service(CLIENT + "raise#ClientRequest", { rootWorkEffortId: "ACME", requestName: "ZQW-REFUSED" }),
            gate: service(CLIENT + "decide#ClientGate", { workEffortId: "ACME-MS-1", decision: "approve" }),
        })))
        const refused = {
            directViews: as(SHELDON, () => ["mantle.record.RecordContent", "mantle.request.Request", "mantle.work.effort.WorkEffort"]
                .filter(entity => ec.artifactExecution.isPermittedOwn(entity, "AT_ENTITY", "AUTHZA_VIEW", "BOSS_PROJECTS_CLIENT_ORIGINAL"))),
            accepted: Object.entries(tried).filter(([name, found]) => !refusedHit(found)).map(([name]) => name)
                .concat(Object.entries(mantle).filter(([name, out]) => out._errors == "").map(([name]) => "mantle " + name))
                .concat(Object.entries(internal).filter(([name, out]) => out._errors == "").map(([name]) => "internal " + name)),
            statusRefused: tried.status.errors.includes("ACME-1 is not available"),
            itemStatus: one("mantle.work.effort.WorkEffort", { workEffortId: "ACME-1" }).statusId == item.statusId,
            milestones: count("mantle.work.effort.WorkEffort", { workEffortName: "Client milestone" }),
            gateRequired: one("mantle.work.effort.WorkEffortSetting", { workEffortId: "ACME-MS-1", settingTypeEnumId: "WstApprovalRequired" })?.settingValue,
            gates: ["ApvApproved", "ApvRefused", "ApvPending"].map((statusId) => count("mantle.approval.Approval", { approvalKindEnumId: "WakMilestone",
                recordId: "ACME-MS-1", statusId })),
            messages: messages() - messagesBefore,
            requests: count("mantle.request.Request", { requestName: "ZQW-REFUSED" }),
            requestStatuses: ["BOSS_DEMO_PREQ_ACME1", "BOSS_DEMO_PREQ_ACME2"].map((requestId) => one("mantle.request.Request", { requestId }).statusId),
            scriptFiles: count("mantle.record.RecordContent", { recordEntityName: "mantle.request.Request", recordId: "BOSS_DEMO_PREQ_ACME1", description: "x.svg" }),
            mantleEvents: count("mantle.party.communication.CommunicationEvent", { subject: "ZQW-REFUSED" }),
            mantleItems: count("mantle.work.effort.WorkEffort", { workEffortName: "ZQW-REFUSED" }),
        }

        // the writes taken: a request in its own project with a file, another file on it, a message on the project to the team (with
        // another client and the client's own billing contact put on it in roles that are not client roles), a reply to the team's
        // message, and the gate it is the approver of
        sys(() => {
            for (const [partyId, roleTypeId] of [[GOB_ID, "Programmer"], ["ORG_ACME_BA", "Watcher"]])
                ec.service.sync().name("create#mantle.work.effort.WorkEffortParty").parameters({ workEffortId: "ACME", partyId, roleTypeId, fromDate: "2026-10-01 00:00:00" }).call()
        })
        let taken = null
        try {
            taken = as(SHELDON, () => {
                const raised = hit("Projects/Requests/List/raiseClientRequest", { newProjectId: "ACME", requestName: "ZQW walk: export the audit log",
                    description: "We need the audit log as a spreadsheet each month.", contentFile: uploadedFile("audit-sample.csv", "date,who,what\n") }, "post")
                const request = one("mantle.request.Request", { requestName: "ZQW walk: export the audit log" })
                if (request) made.requestIds.push(request.requestId)
                const more = request ? hit("Projects/RecordFiles/upload", { recordEntity: "mantle.request.Request", recordId: request.requestId,
                    contentFile: uploadedFile("screenshot.png", "\u0089PNG\r\n\u001a\n not a picture", "image/png", true) }, "post") : null
                const files = request ? hit("Projects/RecordFiles/filesData", { recordEntity: "mantle.request.Request", recordId: request.requestId }) : null
                const sent = hit("Projects/Chatter/sendMessage", { recordEntity: "mantle.work.effort.WorkEffort", recordId: "ACME", body: "<p>ZQW-TEAM-ONLY</p>" }, "post")
                const replied = hit("Projects/Chatter/reply", { recordEntity: "mantle.work.effort.WorkEffort", recordId: "ACME-1", parentCommEventId: "BOSS_DEMO_ACME_MSG1",
                    body: "<p>ZQW two test accounts are ready: test1 and test2.</p>" }, "post")
                for (const out of [sent, replied]) if (out.json?.communicationEventId) made.eventIds.push(out.json.communicationEventId)
                const timeline = hit("Projects/Chatter/timeline", { recordEntity: "mantle.work.effort.WorkEffort", recordId: "ACME-1" })
                const milestone = render("Projects/MilestoneDetail", { workEffortId: "ACME-MS-1" })
                const approved = hit("Projects/Projects/MilestoneDetail/decideGate", { workEffortId: "ACME-MS-1", action: "approve", comments: "Looks good" }, "post")
                return { raised, request, more, files, sent, replied, timeline, milestone, approved }
            })
        } finally {
            sys(() => ec.entity.find("mantle.work.effort.WorkEffortParty").condition({ workEffortId: "ACME", fromDate: "2026-10-01 00:00:00" })
                .condition("partyId", "in", [GOB_ID, "ORG_ACME_BA"]).deleteAll())
        }
        const request = taken.request
        taken.parties = request ? rows("mantle.request.RequestParty", { requestId: request.requestId }).map((row) => row.partyId + ":" + row.roleTypeId) : []
        taken.contents = request ? rows("mantle.record.RecordContent", { recordEntityName: "mantle.request.Request", recordId: request.requestId }).map((row) => String(row.contentLocation).split("/").pop()) : []
        const sentId = taken.sent.json?.communicationEventId
        taken.sentEvent = sentId ? one("mantle.party.communication.CommunicationEvent", { communicationEventId: sentId }) : null
        taken.sentTo = sentId ? rows("mantle.party.communication.CommunicationEventParty", { communicationEventId: sentId }).map((row) => row.partyId) : []
        const replyId = taken.replied.json?.communicationEventId
        taken.replyEvent = replyId ? one("mantle.party.communication.CommunicationEvent", { communicationEventId: replyId }) : null
        taken.replyTo = replyId ? rows("mantle.party.communication.CommunicationEventParty", { communicationEventId: replyId }).map((row) => row.partyId) : []
        taken.gate = one("mantle.approval.Approval", { approvalId: "BOSS_DEMO_ACME_AP1" })
        taken.gateDecision = one("mantle.approval.ApprovalDecision", { approvalId: "BOSS_DEMO_ACME_AP1" })
        taken.milestoneStatus = one("mantle.work.effort.WorkEffort", { workEffortId: "ACME-MS-1" }).statusId
        const errors = [taken.raised, taken.more, taken.sent, taken.replied, taken.approved]
            .filter(result => result?.refused).map(result => result.errors || String(result.status))
        if (errors.length) throw new Error(errors.join("\n"))
        return { refused, taken }
    },
    then({ refused, taken }) {
        refused.directViews == []
        refused.accepted == []
        refused.statusRefused
        refused.itemStatus
        refused.milestones == 0
        refused.gateRequired == "Y"
        refused.gates == [0, 0, 1]
        refused.messages == 0
        refused.requests == 0
        refused.requestStatuses == ["ReqReviewed", "ReqSubmitted"]
        refused.scriptFiles == 0
        refused.mantleEvents == 0
        refused.mantleItems == 0
        // the request: in its project, filed by the client for its organization, with both files, which it may not remove
        !taken.raised.refused
        taken.request.statusId == "ReqSubmitted"
        taken.request.rootWorkEffortId == "ACME"
        taken.request.filedByPartyId == SHELDON_ID
        taken.parties.includes("ORG_ACME_SA:Reporter")
        taken.parties.includes("ORG_ACME:Customer")
        taken.contents.includes("audit-sample.csv")
        taken.contents.includes("screenshot.png")
        taken.files.json?.canUpload == true
        taken.files.json?.fileList?.length >= 2
        taken.files.json?.fileList?.every((file) => file.canRemove === false)
        taken.files.json?.recordsDriveId == null
        // the message goes to the team only: never to another client put on the project, nor to the client's own side
        taken.sentEvent.fromPartyId == SHELDON_ID
        taken.sentEvent.toPartyId == JOHN_ID
        taken.sentEvent.communicationEventTypeId == "Message"
        taken.sentEvent.audienceEnumId == "RecExternal"
        taken.replyEvent.audienceEnumId == "RecExternal"
        taken.sentTo.includes(JOHN_ID)
        taken.sentTo.filter((partyId) => [GOB_ID, "ORG_ACME_BA", SHELDON_ID, "ORG_ACME", "ORG_ZIZI_SERVICES"].includes(partyId)) == []
        taken.replyEvent.parentCommEventId == "BOSS_DEMO_ACME_MSG1"
        taken.replyTo.includes(JOHN_ID)
        taken.timeline.output.includes("two test accounts are ready")
        taken.timeline.json?.entryList?.every((entry) => entry.canUnlink !== true && entry.canEdit !== true && entry.threadUrl == null)
        taken.timeline.json?.entryList?.some((entry) => entry.canReply === true)
        // the gate: MilestoneDetail shows the approver its decision and none of the team's controls; the approval is the client's own
        taken.milestone.output.includes("Approve")
        taken.milestone.output.includes("Refuse")
        !taken.milestone.output.includes("Set the gate")
        !taken.milestone.output.includes("Add deliverable")
        !taken.milestone.output.includes("Ask for approval")
        leaksOf(taken.milestone.output, ACME_SECRETS) == []
        taken.approved.errors == ""
        !taken.approved.refused
        // the approval is the client's own: decided by its user, recorded by no one else
        taken.gate.statusId == "ApvApproved"
        taken.gateDecision.recordedByUserId == null
        taken.gateDecision.decidedByUserId == SHELDON_ID
        taken.milestoneStatus == "WeComplete"
    },
    cleanup() {
        sys(() => {
            // the demo's gate request waits again: its decision gone, its status and active key as they were
            if (made.gate) {
                ec.entity.find("mantle.approval.ApprovalDecision").condition("approvalId", "BOSS_DEMO_ACME_AP1").deleteAll()
                ec.entity.find("mantle.approval.Approval").condition("approvalId", "BOSS_DEMO_ACME_AP1").updateAll({ statusId: made.gate.statusId,
                    closedDate: null, activeKey: made.gate.activeKey || null })
            }
            if (made.milestoneStatus) ec.entity.find("mantle.work.effort.WorkEffort").condition("workEffortId", "ACME-MS-1").updateAll({ statusId: made.milestoneStatus, actualCompletionDate: null })
            for (const requestId of made.requestIds || []) {
                ec.entity.find("mantle.record.RecordContent").condition({recordEntityName:"mantle.request.Request",recordId:requestId}).deleteAll()
                for (const entityName of ["mantle.request.RequestParty", "mantle.request.RequestCommEvent", "mantle.request.RequestWorkEffort"])
                    ec.entity.find(entityName).condition("requestId", requestId).deleteAll()
                ec.entity.find("mantle.party.communication.CommunicationEventRecord").condition({ recordEntityName: "mantle.request.Request", recordId: requestId }).deleteAll()
                ec.entity.find("mantle.request.Request").condition("requestId", requestId).updateAll({ statusId: "ReqCancelled" })
            }
            for (const id of made.eventIds || []) {
                for (const entityName of ["mantle.party.communication.CommunicationEventRecord", "mantle.party.communication.CommunicationEventParty",
                        "mantle.work.effort.WorkEffortCommEvent", "mantle.request.RequestCommEvent"])
                    ec.entity.find(entityName).condition("communicationEventId", id).deleteAll()
                ec.entity.find("mantle.party.communication.CommunicationEvent").condition("communicationEventId", id).updateAll({ statusId: "CeCancelled" })
            }
        })
    },
})
