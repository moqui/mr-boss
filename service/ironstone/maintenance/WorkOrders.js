// Maintenance's work order screens and shell (impl-maintenance P3; design-maintenance §3 WorkOrders, Home, §1.2): the list's
// shape (the saved finds, the state colors and the board and calendar texts over Mantle's find#MaintenanceWorkOrders), the
// Today source (the user's due work orders, opening WorkOrderDetail, with no Mark done) and Admin's lifecycle participant
// (a leaver's open work order assignments and equipment custody, moved through Mantle's schedule#MaintenanceWorkOrder and
// change#MaintenanceCustody, which check their own permissions). The records are Mantle's mantle.work.MaintenanceServices; each
// read here goes through it or checks its own permission first.
const lib = ec.resource.script("component://mr-mantle/service/mantle/ledger/EntityLib.js")
const maintenance = ec.resource.script("component://mr-boss/service/ironstone/maintenance/Maintenance.js")
const notChanged = ec.resource.script("component://mr-boss/service/ironstone/shared/NotChanged.js")
const {find, one, denied, ms} = lib
const households = ec.resource.script("component://mr-mantle/service/mantle/party/Households.js")
const {atWork} = ec.resource.script("component://mr-mantle/service/mantle/facility/HouseholdResources.js")
const L = (words) => ec.l10n.localize(words)

const statusColors = {
    WeInPlanning: "grey-8",
    WeApproved: "primary",
    WeInProgress: "positive",
    WeOnHold: "warning",
    WeComplete: "teal",
    WeClosed: "grey-7",
    WeCancelled: "negative"
}
const openStatuses = ["WeInPlanning", "WeApproved", "WeInProgress", "WeOnHold"]
const {textOrNull: text, yes: flag} = ec.resource.script("component://framework/service/org/moqui/ScriptLib.js")

// ===== find#WorkOrderRows =====
// The saved finds of design §3 WorkOrders, each a set of Mantle's filters: my work, my team's, unassigned, high priority,
// overdue, blocked, preventive. My team: the teams the user is a current member of (People's PrtMember rows).
function myTeamIds() {
    const partyId = ec.user.userAccount?.partyId
    if (!partyId) return []
    return Array.from(
        find("mantle.party.PartyRelationship", {fromPartyId: partyId, relationshipTypeEnumId: "PrtMember"})
            .conditionDate("fromDate", "thruDate", null)
            .selectField("toPartyId")
            .list()
    ).map(row => row.toPartyId)
}
function rows(p) {
    const filters = {
        text: text(p.text),
        organizationPartyId: text(p.organizationPartyId),
        facilityId: text(p.facilityId),
        assetId: text(p.assetId),
        statusId: text(p.statusId),
        maintenanceKindEnumId: text(p.maintenanceKindEnumId),
        assigneePartyId: text(p.assigneePartyId),
        teamPartyId: text(p.teamPartyId),
        highPriority: p.highPriority,
        overdue: p.overdue,
        blocked: p.blocked,
        mine: p.mine,
        unassigned: p.unassigned,
        pageIndex: p.pageIndex,
        pageSize: p.pageSize,
        pageNoLimit: p.pageNoLimit
    }
    const saved = text(p.savedFind)
    if (saved === "mine") filters.mine = "Y"
    else if (saved === "unassigned") filters.unassigned = "Y"
    else if (saved === "high") filters.highPriority = "Y"
    else if (saved === "overdue") filters.overdue = "Y"
    else if (saved === "blocked") filters.blocked = "Y"
    else if (saved === "preventive") filters.maintenanceKindEnumId = "MkPreventive"
    else if (saved === "team") filters.teamPartyId = filters.teamPartyId || myTeamIds()[0] || "_NONE_"
    const found = lib.probe("mantle.work.MaintenanceServices.find#MaintenanceWorkOrders", filters)
    const list = Array.from(found.workOrderList || []).map(row =>
        Object.assign({}, row, {
            statusColor: statusColors[row.statusId] || "grey-8",
            calendarTitle: row.workEffortId + " · " + row.workEffortName + (row.targetName ? " · " + row.targetName : ""),
            assignedText: row.assigneeNames || (row.teamName ? row.teamName + " (no technician)" : "Unassigned"),
            priorityText: row.priority == null ? "" : String(row.priority)
        })
    )
    return Object.assign({}, found, {workOrderList: list})
}

// ===== take#WorkOrder =====
// Work without a technician made the user's own, and what to tell them: the list's Take and the work order's. The record is
// Mantle's to check, which says of one another took meanwhile that it is taken.
function take(p) {
    const workEffortId = text(p.workEffortId)
    if (!maintenance.scope().read) denied("MAINTENANCE_UNAVAILABLE", L("Maintenance is not available"))
    const taken = lib.call("mantle.work.MaintenanceServices.take#MaintenanceWorkOrder", {workEffortId, expectedRevision: p.expectedRevision})
    for (const warning of Array.from(taken.qualificationWarnings || []))
        ec.message.addMessage(
            ec.resource.expand("Qualification warning: ${personName}: ${explanation}", "", {
                personName: warning.personName,
                explanation: warning.explanation
            }),
            "warning"
        )
    return {workEffortId, revision: taken.revision, message: ec.resource.expand("Work order ${workEffortId} is yours", "", {workEffortId})}
}

// ===== get#TodayItems =====
// The Maintenance today-source: the user's open work orders due by the end of the range (their planned finish, else start),
// each opening WorkOrderDetail, with no Mark done (Mantle's Today leaves managed work out of its own tasks). Another user's
// Today, and a user who reads no maintenance work, get none.
function today(p) {
    const label = "Maintenance"
    if (p.userId && p.userId !== ec.user.userId) return {items: [], label}
    const userScope = maintenance.execute("capabilities", {}).capabilities
    if (!userScope.read || !userScope.workRead) return {items: [], label}
    const thru = p.thruDate ? ms(p.thruDate) : null
    const found = lib.probe("mantle.work.MaintenanceServices.find#MaintenanceWorkOrders", {mine: "Y", pageSize: 50})
    const items = []
    for (const row of Array.from(found.workOrderList || [])) {
        const due = ms(row.estimatedCompletionDate) ?? ms(row.estimatedStartDate)
        if (due == null || (thru != null && due >= thru)) continue
        items.push({
            kind: "maintenanceWork",
            workEffortId: row.workEffortId,
            requestId: null,
            title: row.workEffortName + (row.targetName ? " · " + row.targetName : ""),
            dueDate: new Date(due),
            startDate: row.estimatedStartDate ? new Date(ms(row.estimatedStartDate)) : null,
            endDate: null,
            allDay: false,
            priority: row.priority ?? null,
            statusId: row.statusId,
            assignees: [],
            canUpdate: false,
            hasCallLink: false,
            url: "/qapps/Maintenance/WorkOrders/WorkOrderDetail?workEffortId=" + encodeURIComponent(row.workEffortId),
            record: {
                recordEntityName: "mantle.work.effort.WorkEffort",
                recordId: row.workEffortId,
                recordName: row.workEffortName
            }
        })
    }
    return {items, label}
}

// ===== the lifecycle participant (Admin's offboarding, design-admin §14; impl-maintenance F56) =====
const assignmentNames = {workOrders: "Open work orders", custody: "Equipment held", bookingApprovals: "Resources approved"}
// The user's own, or another's for a holder of ADMIN_IDENTITY_VIEW (to read) or ADMIN_IDENTITY_MANAGE (to move), as Projects'
// participant reads them; the party of the identity.
function participantParty(userId, permission) {
    if (!ec.user.userId) denied("SIGN_IN", L("Sign in to see assignments"))
    if (text(userId) === ec.user.userId) return ec.user.userAccount?.partyId || null
    if (!ec.user.hasPermission(permission)) denied("PERMISSION_DENIED", permission + " is required")
    return one("moqui.security.UserAccount", {userId: text(userId)})?.partyId || null
}
// A party's open work orders (a current Assignee on an open managed root or on a step of one, P6/F113) and the equipment it holds
// now (a current custodian or operator), as ids; counts are what the participant shows. What they do and have at home is no employer's: no
// repair of a household, and nothing that one owns (HouseholdResources.js atWork).
function openAssignments(partyId) {
    const found = {workOrders: [], custody: [], bookingApprovals: []}
    if (!partyId) return found
    const assigned = Array.from(
        find("mantle.work.effort.WorkEffortParty", {partyId, roleTypeId: "Assignee"})
            .conditionDate("fromDate", "thruDate", ec.user.nowTimestamp)
            .selectField("workEffortId")
            .list()
    ).map(row => row.workEffortId)
    if (assigned.length) {
        // a step counts as its work order (its root) while it is open: a step that is done is no one's open work (P7, F160)
        const roots = new Set(assigned)
        for (const row of Array.from(
            find("mantle.work.effort.WorkEffort")
                .condition("workEffortId", "in", Array.from(new Set(assigned)))
                .condition("rootWorkEffortId", "is-not-null", null)
                .selectField("workEffortId,rootWorkEffortId,statusId")
                .list()
        ))
            if (!["WeComplete", "WeClosed", "WeCancelled"].includes(row.statusId)) roots.add(row.rootWorkEffortId)
        const orders = Array.from(
            households
                .ofBusinesses(find("mantle.work.maintenance.MaintenanceWorkOrderDetail"), "organizationPartyId")
                .condition("workEffortId", "in", Array.from(roots))
                .condition("statusId", "in", openStatuses)
                .selectField("workEffortId")
                .list()
        )
        found.workOrders = orders.map(row => row.workEffortId)
    }
    found.custody = atWork(
        Array.from(
            find("mantle.product.asset.AssetPartyAssignment", {partyId})
                .condition("roleTypeId", "in", ["Custodian", "Operator"])
                .conditionDate("fromDate", "thruDate", ec.user.nowTimestamp)
                .selectField("assetId,roleTypeId,assetPartyAssignmentId")
                .list()
        )
    ).map(row => row.assetId + "|" + row.roleTypeId + "|" + row.assetPartyAssignmentId)
    // P15: the rooms and equipment whose bookings the party approves now (BookingApprover)
    found.bookingApprovals = Array.from(
        find("mantle.facility.FacilityParty", {partyId, roleTypeId: "BookingApprover"})
            .conditionDate("fromDate", "thruDate", ec.user.nowTimestamp)
            .selectField("facilityId,facilityPartyId")
            .list()
    )
        .map(row => "facility|" + row.facilityId + "|" + row.facilityPartyId)
        .concat(
            Array.from(
                find("mantle.product.asset.AssetPartyAssignment", {partyId, roleTypeId: "BookingApprover"})
                    .conditionDate("fromDate", "thruDate", ec.user.nowTimestamp)
                    .selectField("assetId,assetPartyAssignmentId")
                    .list()
            ).map(row => "asset|" + row.assetId + "|" + row.assetPartyAssignmentId)
        )
    return found
}
// Who moves each kind (the user's call, Nov 12: offboarding stays with Maintenance's staff, no new permission): the services
// below check these in the work's organization themselves. An identity operator without them sees the items in the review of a
// disable, named with who moves them, and gets no transfer step, so the offboarding hands them off and nothing fails for the operator.
// A separation has no review: there each such item (movedByStaff) is a waiting step under that name.
const movers = {
    workOrders: {permissions: ["MAINTENANCE_PLAN", "MAINTENANCE_SUPERVISE"], who: "a Maintenance planner or supervisor"},
    custody: {permissions: ["MAINTENANCE_RESOURCE_EDIT"], who: "a Maintenance resource administrator"},
    // P15: handed over through store#ResourceApprover (RESOURCE_POLICY_EDIT in the resource's organization)
    bookingApprovals: {permissions: ["RESOURCE_POLICY_EDIT"], who: "a Maintenance resource administrator"}
}
function findAssignments(p) {
    const found = openAssignments(participantParty(p.userId, "ADMIN_IDENTITY_VIEW"))
    return {
        resourceList: Object.keys(assignmentNames)
            .filter(kind => found[kind].length)
            .map(kind => {
                const canMove = movers[kind].permissions.some(permission => ec.user.hasPermission(permission))
                const name = L(assignmentNames[kind])
                const count = found[kind].length
                const who = L(movers[kind].who)
                return {
                    resourceId: kind,
                    resourceName: canMove
                        ? ec.resource.expand("${name} (${count})", "", {name, count})
                        : ec.resource.expand("${name} (${count}), moved in Maintenance by ${who}", "", {name, count, who}),
                    resourceKind: "assignment",
                    transferable: canMove,
                    movedByStaff: !canMove,
                    ofPerson: true,
                    note: canMove
                        ? ec.resource.expand("${count} open", "", {count})
                        : ec.resource.expand("${count} open; ${who} moves them in Maintenance", "", {count, who})
                }
            })
    }
}
// Each work order's technicians with the leaver replaced, through schedule#MaintenanceWorkOrder, and each holding through
// change#MaintenanceCustody; each refusal (the caller's maintenance permission, the new person not of the organization) is
// named, and the rest go on.
function transferAssignments(p) {
    const kind = text(p.assignmentKind)
    if (!assignmentNames[kind]) throw new Error("Unknown maintenance assignment kind " + kind)
    const fromPartyId = participantParty(p.fromUserId, "ADMIN_IDENTITY_MANAGE")
    const to = one("moqui.security.UserAccount", {userId: text(p.toUserId)})
    if (!to?.partyId) throw new Error("User " + text(p.toUserId) + " has no party to assign work to")
    const ids = openAssignments(fromPartyId)[kind]
    const failures = []
    for (const id of ids) {
        try {
            if (kind === "workOrders") {
                // the leaver replaced on the root and on each step of the work order (P6, F113)
                lib.probe("mantle.work.MaintenanceServices.schedule#MaintenanceWorkOrder", {
                    workEffortId: id,
                    replacePartyId: fromPartyId,
                    withPartyId: to.partyId
                })
            } else if (kind === "bookingApprovals") {
                // the leaver ended now and the new person approving from then, the requests waiting kept for them
                const [resourceType, resourceId, periodId] = id.split("|")
                lib.probe("mantle.work.ResourceBookingServices.store#ResourceApprover", {
                    assetId: resourceType === "asset" ? resourceId : null,
                    facilityId: resourceType === "facility" ? resourceId : null,
                    facilityPartyId: resourceType === "facility" ? periodId : null,
                    assetPartyAssignmentId: resourceType === "asset" ? periodId : null,
                    partyId: fromPartyId,
                    end: "Y",
                    replacementPartyId: to.partyId
                })
            } else {
                const [assetId, roleTypeId, assetPartyAssignmentId] = id.split("|")
                lib.probe("mantle.product.MaintenanceResourceServices.change#MaintenanceCustody", {
                    assetId,
                    roleTypeId,
                    assetPartyAssignmentId,
                    newPartyId: to.partyId
                })
            }
        } catch (error) {
            failures.push(id + ": " + notChanged.why("Move of maintenance " + kind + " " + id, error))
        }
    }
    if (failures.length)
        throw new Error(
            failures.length + " of " + ids.length + " " + assignmentNames[kind].toLowerCase() + " not moved: " + failures[0]
        )
    ec.logger.info(
        ids.length +
            " maintenance " +
            kind +
            " of " +
            text(p.fromUserId) +
            " moved to " +
            text(p.toUserId) +
            " by " +
            ec.user.username
    )
    return {transferred: true}
}

// ===== the Procedure tab's amendment (P7) =====
// ExecutionAmendment's form as one change of amend#ProcessExecution, by amendAction: change (the default; the step and each field
// given, an empty one left as it is), add (a new step: its name, the group it goes under, its response kind, and the fields given;
// the user's call of Nov 12, P7 review) or remove (a step not yet started); what the step waits for only when steps are named.
function amendmentChange(p) {
    const action = text(p.amendAction) || "change"
    if (action === "remove") return {action, workEffortId: text(p.amendStepId)}
    const change =
        action === "add"
            ? {
                  action,
                  workEffortName: text(p.amendStepName),
                  parentWorkEffortId: text(p.amendParentId),
                  responseKindEnumId: text(p.amendResponseKindEnumId) || "WsrCheckOff"
              }
            : {workEffortId: text(p.amendStepId)}
    const fields = {
        isRequired: "amendIsRequired",
        evidenceRequired: "amendEvidenceRequired",
        commentRequired: "amendCommentRequired",
        waiverAllowed: "amendWaiverAllowed",
        minimumValue: "amendMinimumValue",
        maximumValue: "amendMaximumValue"
    }
    for (const [field, name] of Object.entries(fields)) if (text(p[name]) != null) change[field] = text(p[name])
    const waits = p.amendDependsOnIds == null ? [] : Array.isArray(p.amendDependsOnIds) ? p.amendDependsOnIds : String(p.amendDependsOnIds).split(",")
    const dependsOnIds = waits.map(text).filter(Boolean)
    if (dependsOnIds.length) change.dependsOnIds = dependsOnIds
    return change
}

const operations = {rows, take, today, findAssignments, transferAssignments}
;({
    execute: (op, parameters) => {
        if (!Object.hasOwn(operations, op)) throw new Error("Unknown Maintenance work order operation " + op)
        return operations[op](parameters || {})
    },
    amendmentChange
})
