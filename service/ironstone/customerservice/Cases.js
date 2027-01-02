// Customer Service's case reads and batch (impl-customer-service P2; design-customer-service §3 Home, Cases, NewCase,
// CaseDetail; CaseServices.xml): every read is limited by CustomerService.js's scope (the user's organizations, the customers
// they serve, and the cases of their queues or assigned to them) in the query, and each row is checked again by recordOf; a
// missing case and a forbidden one are refused alike. The case's writes are Mantle's (mantle.request.SupportCaseServices),
// called after the check; apply#CaseBatch calls them per case in a transaction of its own and names each failure.
const recordTags = ec.resource.script("component://mr-mantle/service/mantle/record/RecordTags.js")
const lib = ec.resource.script("component://mr-mantle/service/mantle/ledger/EntityLib.js")
const cs = ec.resource.script("component://mr-boss/service/ironstone/customerservice/CustomerService.js")
const notChanged = ec.resource.script("component://mr-boss/service/ironstone/shared/NotChanged.js")
const {find, one, rows, denied, ms} = lib
// an employee's private contacts are for the person and HR (they are neither shown here nor find the person)
const {shownContacts} = ec.resource.script("component://mr-mantle/service/mantle/party/PersonPrivacy.js")

const CASE = "mantle.request.support.CaseRequest",
    CASE_PARTY = "mantle.request.support.CaseRequestParty",
    REQUEST = "mantle.request.Request",
    PARTY = "mantle.request.RequestParty"
const {openStatuses} = ec.resource.script("component://mr-mantle/service/mantle/request/CaseStatuses.js")
const dayMs = 86400000
const recentDays = 90
const factory = () => ec.entity.conditionFactory
const {blank, dayText} = ec.resource.script("component://framework/service/org/moqui/ScriptLib.js")
const listOf = value =>
    value == null
        ? []
        : (typeof value === "string" ? value.split(",") : Array.from(value))
              .map(String)
              .map(s => s.trim())
              .filter(Boolean)
const textOf = value => (value == null ? "" : ec.l10n.format(new Date(ms(value)), "d MMM yyyy HH:mm"))
const L = text => ec.l10n.localize(text)

// ===== bands, statuses and colours =====
const bandRows = () =>
    rows("moqui.basic.Enumeration", {enumTypeId: "CasePriorityBand"}).sort((a, b) => (a.sequenceNum ?? 9) - (b.sequenceNum ?? 9))
const customFinds = ec.resource.script("component://mr-mantle/service/mantle/record/CustomFieldFind.js")
const bandColors = {CpbUrgent: "negative", CpbHigh: "warning", CpbNormal: "primary", CpbLow: "grey-7"}
function bandOf(priority, bands = bandRows()) {
    const value = Number(priority ?? 5)
    return bands.find(row => value >= Number(row.enumCode) && value <= Number(row.optionValue)) || null
}
const categoryColors = {
    CscOpen: "primary",
    CscPaused: "warning",
    CscResolved: "positive",
    CscClosed: "grey-7",
    CscCancelled: "grey-7"
}
// The workflow's labels and categories by status (Mantle's mappings, the default workflow's where it maps none).
const mappingCache = {}
function mappingsOf(caseWorkflowId) {
    const key = caseWorkflowId || "CwfDefault"
    if (!mappingCache[key]) {
        const out = lib.call("mantle.request.SupportCaseServices.get#CaseStatusMappings", {caseWorkflowId: key})
        mappingCache[key] = {
            byStatus: Object.fromEntries(Array.from(out.mappingList || []).map(row => [row.statusId, row])),
            list: Array.from(out.mappingList || []),
            transitions: Array.from(out.transitionList || [])
        }
    }
    return mappingCache[key]
}
function statusFacts(caseWorkflowId, statusId) {
    const mapping = mappingsOf(caseWorkflowId).byStatus[statusId] || null
    return {
        statusLabel: mapping?.agentLabel || cs.statusText(statusId),
        customerStatusLabel: mapping?.customerLabel || cs.statusText(statusId),
        statusCategoryEnumId: mapping?.statusCategoryEnumId || null,
        statusColor: categoryColors[mapping?.statusCategoryEnumId] || "grey-7"
    }
}

// ===== the scope in a query =====
// The cases the user sees: in their queues, or assigned to them (a restricted queue's only by its team, as CustomerService.js
// caseVisible), so a count and its pages have the same cases.
function assignedTo(partyId) {
    if (!partyId) return []
    return Array.from(
        find(CASE_PARTY, {partyId, roleTypeId: "Assignee"}).conditionDate("fromDate", "thruDate", null).selectField("requestId").list()
    ).map(row => row.requestId)
}
function scopeCondition(userScope) {
    const conditions = []
    const queueIds = cs.caseQueueIds(userScope)
    if (queueIds.length) conditions.push(factory().makeCondition("requestCategoryId", "in", queueIds))
    const mine = assignedTo(userScope.partyId)
    if (mine.length) {
        const assigned = factory().makeCondition("requestId", "in", mine)
        const closed = cs
            .currentQueues()
            .filter(row => row.visibilityEnumId === "SqvRestricted" && !queueIds.includes(row.requestCategoryId))
            .map(row => row.requestCategoryId)
        const open = factory().makeCondition(
            [
                factory().makeCondition("requestCategoryId", "is-null", null),
                factory().makeCondition("requestCategoryId", "not-in", closed)
            ],
            "or"
        )
        conditions.push(closed.length ? factory().makeCondition([assigned, open], "and") : assigned)
    }
    return conditions.length ? factory().makeCondition(conditions, "or") : factory().makeCondition("requestId", "equals", "_NA_")
}
// The case ids with a current party in a role (an assignee, a customer), for a filter.
const withParty = (roleTypeId, partyIds) =>
    Array.from(
        find(CASE_PARTY, {roleTypeId})
            .condition("partyId", "in", partyIds)
            .conditionDate("fromDate", "thruDate", null)
            .selectField("requestId")
            .list()
    ).map(row => row.requestId)
const inIds = (field, ids) => factory().makeCondition(field, "in", ids.length ? ids : ["_NA_"])
// P4: the cases' clocks (mantle.request.support.CaseSlaEpisode, written by Mantle's SlaServices). P14 (F112): the views by
// clock read the case with its clocks in one query (Mantle's CaseRequestClock view, a case with each clock or with none),
// not a list of request ids read first: at risk (a running clock past its warning or due time, or breached), first response
// still running, or new with no clock at all.
const EPISODE = "mantle.request.support.CaseSlaEpisode"
const CASE_CLOCK = "mantle.request.support.CaseRequestClock"
const CLOCK_CASE = "mantle.request.support.CaseClockRequest"
// the case fields a list reads (decorate), selected distinct from the case-and-clock view
const caseFields = [
    "organizationPartyId",
    "requestId",
    "requestName",
    "requestCategoryId",
    "requestTypeEnumId",
    "statusId",
    "priority",
    "salesChannelEnumId",
    "responseRequiredDate",
    "requestDate",
    "lastUpdatedStamp",
    "caseWorkflowId"
]
const clockViews = ["needsResponse", "slaRisk", "breached"]
function clockCondition(kind) {
    const cf = factory()
    const now = ec.user.nowTimestamp
    if (kind === "risk")
        return cf.makeCondition(
            [
                cf.makeCondition("clockStatusId", "equals", "SlsRunning"),
                cf.makeCondition(
                    [
                        cf.makeCondition("clockWarningDate", "less-equals", now),
                        cf.makeCondition("clockDueDate", "less-equals", now),
                        cf.makeCondition("clockBreachedDate", "is-not-null", null)
                    ],
                    "or"
                )
            ],
            "and"
        )
    if (kind === "breached")
        return cf.makeCondition(
            [
                cf.makeCondition("clockStatusId", "equals", "SlsRunning"),
                cf.makeCondition(
                    [
                        cf.makeCondition("clockDueDate", "less-equals", now),
                        cf.makeCondition("clockBreachedDate", "is-not-null", null)
                    ],
                    "or"
                )
            ],
            "and"
        )
    // awaiting a first response: its clock running or paused, or a new case with no clock at all (the view's one row with
    // no clock)
    return cf.makeCondition(
        [
            cf.makeCondition(
                [
                    cf.makeCondition("clockEnumId", "equals", "SlcFirstResponse"),
                    cf.makeCondition("clockStatusId", "in", ["SlsRunning", "SlsPaused"])
                ],
                "and"
            ),
            cf.makeCondition(
                [cf.makeCondition("statusId", "equals", "ReqSubmitted"), cf.makeCondition("caseSlaEpisodeId", "is-null", null)],
                "and"
            )
        ],
        "or"
    )
}

// The saved views of design Cases: Assigned to me (the default), New/unassigned, Waiting for customer, Needs response (its
// first response clock running, or new with no clock), Overdue (open past its due date), SLA risk (a running clock warned, due or
// breached; P4), SLA missed (one past its due time or breached), Recently resolved (the last 7 days) and All permitted. The
// queues' counts (queueCounts) are of the same conditions, so a count opens its cases.
const views = {
    mine: "Assigned to me",
    unassigned: "New/unassigned",
    waiting: "Waiting for customer",
    needsResponse: "Needs response",
    overdue: "Overdue",
    slaRisk: "SLA risk",
    breached: "SLA missed",
    resolved: "Recently resolved",
    all: "All permitted"
}
function viewCondition(view, userScope) {
    switch (view) {
        case "mine":
            return inIds("requestId", assignedTo(userScope.partyId))
        case "unassigned": {
            const assigned = Array.from(
                find(CASE_PARTY, {roleTypeId: "Assignee"})
                    .conditionDate("fromDate", "thruDate", null)
                    .condition("statusId", "in", openStatuses)
                    .condition("requestCategoryId", "in", [...cs.caseQueueIds(userScope), "_NA_"])
                    .selectField("requestId")
                    .list()
            ).map(row => row.requestId)
            const open = factory().makeCondition("statusId", "in", openStatuses)
            return assigned.length
                ? factory().makeCondition([open, factory().makeCondition("requestId", "not-in", assigned)], "and")
                : open
        }
        case "waiting":
            return factory().makeCondition("statusId", "equals", "ReqWaitingCustomer")
        case "needsResponse":
            return clockCondition("awaiting")
        case "overdue":
            return factory().makeCondition(
                [
                    factory().makeCondition("statusId", "in", openStatuses),
                    factory().makeCondition("responseRequiredDate", "less", new Date(Number(ms(ec.user.nowTimestamp))))
                ],
                "and"
            )
        case "slaRisk":
        case "breached":
            return factory().makeCondition(
                [clockCondition(view === "breached" ? "breached" : "risk"), factory().makeCondition("statusId", "in", openStatuses)],
                "and"
            )
        case "resolved":
            return factory().makeCondition(
                [
                    factory().makeCondition("statusId", "equals", "ReqCompleted"),
                    factory().makeCondition(
                        "lastUpdatedStamp",
                        "greater-equals",
                        new Date(Number(ms(ec.user.nowTimestamp)) - 7 * dayMs)
                    )
                ],
                "and"
            )
        default:
            return null
    }
}

// ===== rows =====
// The display of a page of cases, its parties, queues and tags read in one query each.
function decorate(list) {
    const ids = list.map(row => row.requestId)
    const parties = ids.length
        ? Array.from(find(PARTY).condition("requestId", "in", ids).conditionDate("fromDate", "thruDate", null).list())
        : []
    const roleOf = (requestId, roleTypeId) =>
        parties.find(row => row.requestId === requestId && row.roleTypeId === roleTypeId)?.partyId || null
    const names = lib.partyNames(parties.map(row => row.partyId))
    const tags = ids.length ? Array.from(recordTags.active(REQUEST).condition("recordId", "in", ids).list()) : []
    const labels = tags.length
        ? Object.fromEntries(
              Array.from(
                  find(recordTags.TYPE)
                      .condition(
                          "recordTagDefinitionId",
                          "in",
                          tags.map(tag => tag.recordTagDefinitionId)
                      )
                      .list(),
                  tag => [tag.recordTagDefinitionId, tag.description]
              )
          )
        : {}
    const bands = bandRows()
    // P4: each case's running clocks, the one due first shown (its warning or breach colours it)
    const clocks = ids.length
        ? Array.from(
              find(EPISODE)
                  .condition("requestId", "in", ids)
                  .condition("statusId", "in", ["SlsRunning", "SlsPaused"])
                  .orderBy("dueDate")
                  .list()
          )
        : []
    const nowMs = Number(ms(ec.user.nowTimestamp))
    const clockOf = requestId => {
        const open = clocks.filter(row => row.requestId === requestId)
        const running = open.find(row => row.statusId === "SlsRunning")
        if (!running)
            return open.length
                ? {slaText: L("Paused"), slaColor: "grey-7", slaRisk: false}
                : {slaText: "", slaColor: "", slaRisk: false}
        const due = Number(ms(running.dueDate))
        const label = running.clockEnumId === "SlcFirstResponse" ? L("Response") : L("Resolution")
        const breached = !!running.breachedDate || due <= nowMs
        const warned = running.warningDate && Number(ms(running.warningDate)) <= nowMs
        return {
            slaText: label + (breached ? " " + L("overdue since") + " " : " " + L("due") + " ") + textOf(due),
            slaColor: breached ? "negative" : warned ? "warning" : "positive",
            slaRisk: breached || !!warned
        }
    }
    // the revision Mantle checks (SupportCases.js revisionOf): the request's last change or its assignee's
    const assigneeStamps = {}
    if (ids.length)
        for (const party of find(PARTY).condition("requestId", "in", ids).condition("roleTypeId", "Assignee").list())
            assigneeStamps[party.requestId] = Math.max(
                assigneeStamps[party.requestId] || 0,
                Number(ms(party.lastUpdatedStamp) || 0)
            )
    return list.map(row => {
        const customerPartyId = roleOf(row.requestId, "Customer")
        const assigneePartyId = roleOf(row.requestId, "Assignee")
        const band = bandOf(row.priority, bands)
        const due = row.responseRequiredDate ? Number(ms(row.responseRequiredDate)) : null
        return Object.assign(
            {
                requestId: row.requestId,
                requestName: row.requestName || row.requestId,
                customerPartyId,
                customerName: names[customerPartyId] || "",
                organizationPartyId: row.organizationPartyId,
                assigneePartyId,
                assigneeName: assigneePartyId ? names[assigneePartyId] || assigneePartyId : "",
                requestCategoryId: row.requestCategoryId,
                queueName: cs.queueName(row.requestCategoryId),
                requestTypeEnumId: row.requestTypeEnumId,
                typeText: cs.enumText(row.requestTypeEnumId),
                statusId: row.statusId,
                priority: row.priority,
                bandEnumId: band?.enumId || null,
                bandText: band ? band.description + " (" + row.priority + ")" : String(row.priority ?? ""),
                bandColor: bandColors[band?.enumId] || "grey-7",
                channelText: cs.enumText(row.salesChannelEnumId),
                dueText: due ? textOf(due) : "",
                overdue: !!due && due < Number(ms(ec.user.nowTimestamp)) && openStatuses.includes(row.statusId),
                requestDateText: textOf(row.requestDate),
                updatedText: textOf(row.lastUpdatedStamp),
                tagText: tags
                    .filter(tag => tag.recordId === row.requestId && tag.organizationPartyId === row.organizationPartyId)
                    .map(tag => labels[tag.recordTagDefinitionId])
                    .join(", "),
                caseRevision: Math.max(Number(ms(row.lastUpdatedStamp) || 0), assigneeStamps[row.requestId] || 0),
                ...clockOf(row.requestId),
                url: "/qapps/CustomerService/Cases/CaseDetail?requestId=" + encodeURIComponent(row.requestId)
            },
            statusFacts(row.caseWorkflowId, row.statusId)
        )
    })
}

// ===== find#Cases =====
function casesQuery(userScope, p) {
    const view = Object.hasOwn(views, p.view || "") ? p.view : p.recentFor ? "all" : "mine"
    // a view by clock reads the case-and-clock view, each case once (its fields distinct)
    let query = clockViews.includes(view) ? find(CASE_CLOCK).distinct(true) : find(CASE)
    if (clockViews.includes(view)) {
        const orderField = String(p.orderByField || "").replace(/^[-+]/, "")
        for (const field of caseFields.concat(caseFields.includes(orderField) || !orderField ? [] : [orderField]))
            query = query.selectField(field)
    }
    query = query.condition(scopeCondition(userScope))
    const byView = viewCondition(view, userScope)
    if (byView) query = query.condition(byView)
    const term = String(p.text || "").trim()
    if (term)
        query = query.condition(
            factory().makeCondition(
                ["requestId", "requestName"].map(field => factory().makeCondition(field, "contains", term).ignoreCase()),
                "or"
            )
        )
    for (const [field, value] of [
        ["requestTypeEnumId", p.requestTypeEnumId],
        ["requestCategoryId", p.requestCategoryId],
        ["salesChannelEnumId", p.salesChannelEnumId]
    ])
        if (!blank(value)) query = query.condition(field, "in", listOf(value))
    if (!blank(p.statusId)) query = query.condition("statusId", "in", listOf(p.statusId))
    if (!blank(p.statusCategoryEnumId)) {
        const categories = listOf(p.statusCategoryEnumId)
        const statuses = mappingsOf(null)
            .list.filter(row => categories.includes(row.statusCategoryEnumId))
            .map(row => row.statusId)
        query = query.condition(inIds("statusId", statuses))
    }
    if (!blank(p.bandEnumId)) {
        const band = bandRows().find(row => row.enumId === p.bandEnumId)
        if (band)
            query = query.condition(
                factory().makeCondition(
                    [
                        factory().makeCondition("priority", "greater-equals", Number(band.enumCode)),
                        factory().makeCondition("priority", "less-equals", Number(band.optionValue))
                    ],
                    "and"
                )
            )
    }
    if (!blank(p.customerPartyId)) query = query.condition(inIds("requestId", withParty("Customer", listOf(p.customerPartyId))))
    if (!blank(p.assigneePartyId)) query = query.condition(inIds("requestId", withParty("Assignee", listOf(p.assigneePartyId))))
    if (!blank(p.teamPartyId)) {
        const teamQueues = cs
            .currentQueues()
            .filter(row => listOf(p.teamPartyId).includes(row.responsibleTeamPartyId))
            .map(row => row.requestCategoryId)
        query = query.condition(inIds("requestCategoryId", teamQueues))
    }
    if (!blank(p.recordTagDefinitionId)) {
        const tagged = Array.from(
            recordTags
                .active(REQUEST)
                .condition("recordTagDefinitionId", "in", listOf(p.recordTagDefinitionId))
                .selectField("recordId")
                .list()
        ).map(row => row.recordId)
        query = query.condition(inIds("requestId", tagged))
    }
    if (p.fromDate) query = query.condition("requestDate", "greater-equals", p.fromDate)
    if (p.thruDate) query = query.condition("requestDate", "less", p.thruDate)
    const custom = customFinds.of(REQUEST, p.customFind)
    if (custom) query = custom.narrow(query)
    if (custom && clockViews.includes(view)) query = custom.distinct(query)
    // the Recent cases read (CaseDetail's pane, NewCase's duplicate warning): the customer's other cases open or changed in
    // the last 90 days
    if (p.recentFor) {
        query = query.condition(inIds("requestId", withParty("Customer", [p.recentFor])))
        query = query.condition(
            factory().makeCondition(
                [
                    factory().makeCondition("statusId", "in", openStatuses),
                    factory().makeCondition(
                        "lastUpdatedStamp",
                        "greater-equals",
                        new Date(Number(ms(ec.user.nowTimestamp)) - recentDays * dayMs)
                    )
                ],
                "or"
            )
        )
        if (p.excludeRequestId) query = query.condition(factory().makeCondition("requestId", "not-equals", p.excludeRequestId))
    }
    return {query, view, custom}
}
function findCases(p) {
    const userScope = cs.required()
    if (p.recentFor && !cs.customerOf(userScope, p.recentFor)) return emptyPage(p)
    // a find is used once: one for the count, one for the page
    const {query: counted, view, custom} = casesQuery(userScope, p)
    const count = counted.count()
    const orderBy = custom?.orderBy.length ? [...custom.orderBy, "-requestDate"] : p.orderByField || "-requestDate"
    const found = lib.page(casesQuery(userScope, p).query.orderBy(orderBy), p, "cases", count)
    // the page checked again: a case out of scope (a restricted queue's case assigned elsewhere) is left out, not shown
    const inScope = cs.casesInScope(userScope, found.rows.map(row => row.requestId))
    const visible = found.rows.filter(row => inScope.has(row.requestId))
    // each row's canEdit by the rule of every case change (CustomerService.js caseEditable), for its Change status
    const cases = decorate(visible).map(row =>
        Object.assign(row, {canEdit: cs.caseEditable(userScope, {assigneePartyId: row.assigneePartyId || null})})
    )
    custom?.onto(cases)
    return Object.assign(pageFields(found), {
        cases,
        view,
        viewText: views[view],
        views: Object.entries(views).map(([key, label]) => ({key, label, current: key === view}))
    })
}
const pageFields = found => ({
    casesCount: found.casesCount,
    casesPageIndex: found.casesPageIndex,
    casesPageSize: found.casesPageSize,
    casesPageMaxIndex: found.casesPageMaxIndex,
    casesPageRangeLow: found.casesPageRangeLow,
    casesPageRangeHigh: found.casesPageRangeHigh
})
const emptyPage = () => ({
    cases: [],
    casesCount: 0,
    casesPageIndex: 0,
    casesPageSize: 20,
    casesPageMaxIndex: 0,
    casesPageRangeLow: 0,
    casesPageRangeHigh: 0,
    view: "all",
    viewText: views.all,
    views: []
})

// ===== get#QueueCounts =====
// Per queue the user works: open and unassigned cases, overdue, and breached (an open case with a running clock past its due
// time or breached; P4); with the totals (Home's KPI strip). P14: each a count in the query (Home reads no unbounded scan).
function queueCounts() {
    const userScope = cs.required()
    const now = new Date(Number(ms(ec.user.nowTimestamp)))
    const queues = cs.currentQueues().filter(row => userScope.queueIds.includes(row.requestCategoryId))
    const queueRows = queues
        .map(queue => {
            const requestCategoryId = queue.requestCategoryId
            const openCount = find(CASE, {requestCategoryId}).condition("statusId", "in", openStatuses).count()
            const assignedCount = find(CASE_PARTY, {roleTypeId: "Assignee", requestCategoryId})
                .conditionDate("fromDate", "thruDate", null)
                .condition("statusId", "in", openStatuses)
                .selectField("requestId")
                .distinct(true)
                .count()
            const overdueCount = find(CASE, {requestCategoryId})
                .condition("statusId", "in", openStatuses)
                .condition("responseRequiredDate", "less", now)
                .count()
            const breachedCount = find(CASE_CLOCK, {requestCategoryId})
                .condition("statusId", "in", openStatuses)
                .condition(clockCondition("breached"))
                .selectField("requestId")
                .distinct(true)
                .count()
            return {
                requestCategoryId,
                queueName: cs.queueName(requestCategoryId),
                teamName: queue.responsibleTeamPartyId ? cs.partyName(queue.responsibleTeamPartyId) : "",
                openCount,
                unassignedCount: Math.max(0, openCount - assignedCount),
                overdueCount,
                breachedCount,
                breachedText: String(breachedCount),
                url: "/qapps/CustomerService/Cases/Cases?view=all&requestCategoryId=" + encodeURIComponent(requestCategoryId)
            }
        })
        .sort((a, b) => a.queueName.localeCompare(b.queueName))
    const sum = field => queueRows.reduce((total, row) => total + row[field], 0)
    return {
        queueRows,
        openCount: sum("openCount"),
        unassignedCount: sum("unassignedCount"),
        overdueCount: sum("overdueCount"),
        breachedCount: sum("breachedCount")
    }
}
// P14: the user's own open and overdue cases (Home's My figures), counted in the query.
function myCounts() {
    const userScope = cs.required()
    const mine = assignedTo(userScope.partyId)
    if (!mine.length) return {openCount: 0, overdueCount: 0}
    const open = () => find(CASE).condition("requestId", "in", mine).condition("statusId", "in", openStatuses)
    return {
        openCount: open().count(),
        overdueCount: open()
            .condition("responseRequiredDate", "less", new Date(Number(ms(ec.user.nowTimestamp))))
            .count()
    }
}

// ===== find#ServiceCustomers (F30) =====
// The customers the user serves by name or id, email or phone, in the query, each with its open case count.
function serviceCustomers(p) {
    const userScope = cs.required()
    const term = String(p.term || "").trim()
    if (!term) return {customers: []}
    const limit = 30
    const ids = new Set()
    for (const row of cs
        .customerFind(userScope)
        .condition(lib.nameCondition(["partyId", "pseudoId", "organizationName", "firstName", "lastName"], term))
        .selectField("partyId")
        .distinct(true)
        .limit(limit)
        .list())
        ids.add(row.partyId)
    // by email or phone: the contact mechanisms' parties, kept to the customers the user serves
    const mechIds = Array.from(
        find("mantle.party.contact.ContactMech")
            .condition(factory().makeCondition("infoString", "contains", term).ignoreCase())
            .selectField("contactMechId")
            .limit(limit)
            .list()
    ).map(row => row.contactMechId)
    const digits = term.replace(/[^0-9]/g, "")
    // P3: the number as typed (with its separators, as contactNumber keeps them) or its digits alone
    if (digits.length >= 4)
        for (const row of find("mantle.party.contact.TelecomNumber")
            .condition(
                factory().makeCondition(
                    [
                        factory().makeCondition("contactNumber", "contains", term),
                        factory().makeCondition("contactNumber", "like", "%" + digits + "%")
                    ],
                    "or"
                )
            )
            .selectField("contactMechId")
            .limit(limit)
            .list())
            mechIds.push(row.contactMechId)
    if (mechIds.length)
        for (const row of shownContacts(
            find("mantle.party.contact.PartyContactMech")
                .condition("contactMechId", "in", mechIds)
                .selectField("partyId")
                .selectField("contactMechPurposeId")
                .list()
        ))
            if (ids.size < limit && cs.customerOf(userScope, row.partyId)) ids.add(row.partyId)
    const customerIds = Array.from(ids).filter(partyId => cs.customerOf(userScope, partyId))
    const contact = (partyId, type) => {
        const mech = shownContacts(rows("mantle.party.contact.PartyContactMech", {partyId}))
            .filter(row => lib.active(row))
            .map(row => one("mantle.party.contact.ContactMech", {contactMechId: row.contactMechId}))
            .find(row => row?.contactMechTypeEnumId === type)
        if (!mech) return ""
        if (type === "CmtEmailAddress") return mech.infoString || ""
        const phone = one("mantle.party.contact.TelecomNumber", {contactMechId: mech.contactMechId})
        return phone ? [phone.areaCode, phone.contactNumber].filter(Boolean).join(" ") : ""
    }
    return {
        customers: customerIds.map(partyId => ({
            partyId,
            name: cs.partyName(partyId),
            email: contact(partyId, "CmtEmailAddress"),
            phone: contact(partyId, "CmtTelecomNumber"),
            openCaseCount: find(CASE)
                .condition(scopeCondition(userScope))
                .condition("statusId", "in", openStatuses)
                .condition(inIds("requestId", withParty("Customer", [partyId])))
                .count()
        }))
    }
}

// ===== prepare#Case (NewCase) =====
// What NewCase offers for the user and its choices so far: the organizations with Customer Service configured (with no
// organization chosen, the active one, unless a type is asked for that it does not service-enable and another does), the types
// the organization service-enables with their customer labels, the queues offering the type, the defaults (the type's
// queue and priority, else the policy's queue), the priority bands, and the customer's open or recent cases (the
// duplicate warning; another customer's are never shown).
function prepareCase(p) {
    const userScope = cs.required()
    const organizations = cs
        .vendorIds(userScope)
        .filter(hasPolicy)
        .map(partyId => ({value: partyId, label: cs.partyName(partyId)}))
    // a type asked for (New claim's RqtWarranty) prefers an organization that service-enables it, the active one first
    const enables = partyId =>
        !p.requestTypeEnumId || currentTypes(partyId).some(row => row.requestTypeEnumId === p.requestTypeEnumId)
    const ordered = organizations
        .filter(row => row.value === userScope.activeOrganizationPartyId)
        .concat(organizations.filter(row => row.value !== userScope.activeOrganizationPartyId))
    const organizationPartyId =
        organizations.find(row => row.value === p.organizationPartyId)?.value ||
        ordered.find(row => enables(row.value))?.value ||
        ordered[0]?.value ||
        null
    const types = organizationPartyId ? currentTypes(organizationPartyId) : []
    const requestTypeEnumId =
        types.find(row => row.requestTypeEnumId === p.requestTypeEnumId)?.requestTypeEnumId || types[0]?.requestTypeEnumId || null
    const type = types.find(row => row.requestTypeEnumId === requestTypeEnumId) || null
    const policy = organizationPartyId ? currentPolicy(organizationPartyId) : null
    const queues = cs
        .currentQueues()
        .filter(
            row =>
                userScope.queueIds.includes(row.requestCategoryId) && cs.queueOwner(row.requestCategoryId) === organizationPartyId
        )
        .filter(row => {
            const offered = listOf(row.offeredTypeEnumIds)
            return !offered.length || offered.includes(requestTypeEnumId)
        })
        .map(row => ({value: row.requestCategoryId, label: cs.queueName(row.requestCategoryId)}))
    const preferred = [p.requestCategoryId, type?.defaultCategoryId, policy?.defaultCategoryId]
    const requestCategoryId = preferred.find(id => id && queues.some(row => row.value === id)) || queues[0]?.value || null
    const customer = p.customerPartyId ? cs.customerOf(userScope, p.customerPartyId) : null
    // the customer's newest open cases (open ones only: recently closed cases never push an open one out of the ten)
    const duplicates = customer ? findCases({recentFor: p.customerPartyId, statusId: openStatuses, pageSize: 10}).cases : []
    return {
        organizations,
        organizationPartyId,
        typeOptions: types.map(row => ({
            value: row.requestTypeEnumId,
            label: row.customerLabel || cs.enumText(row.requestTypeEnumId)
        })),
        requestTypeEnumId,
        queueOptions: queues,
        requestCategoryId,
        priority: String(type?.defaultPriority ?? 5),
        bandOptions: bandRows().map(row => ({
            value: row.enumCode,
            label: row.description + " (" + row.enumCode + "–" + row.optionValue + ")"
        })),
        customerFound: !!customer,
        customerName: customer ? cs.partyName(p.customerPartyId) : "",
        duplicates,
        configured: organizations.length > 0
    }
}
const currentRowsOf = (entity, conditions) =>
    Array.from(
        find(entity, conditions)
            .condition(factory().makeCondition("fromDate", "is-not-null", null))
            .conditionDate("fromDate", "thruDate", ec.user.nowTimestamp)
            .orderBy("-fromDate")
            .list()
    )
const currentPolicy = organizationPartyId =>
    currentRowsOf("mantle.request.support.ServicePolicy", {organizationPartyId})[0] || null
const hasPolicy = organizationPartyId => !!currentPolicy(organizationPartyId)
function currentTypes(organizationPartyId) {
    const seen = new Set()
    return currentRowsOf("mantle.request.support.ServiceRequestType", {organizationPartyId, serviceEnabled: "Y"}).filter(
        row => !seen.has(row.requestTypeEnumId) && seen.add(row.requestTypeEnumId)
    )
}

// ===== get#CaseDetail (CaseDetail's Customer Service context) =====
function caseDetail(p) {
    const userScope = cs.required()
    cs.recordOf(userScope, "case", p.requestId)
    const row = one(CASE, {requestId: p.requestId})
    const [decorated] = decorate([row])
    const parties = rows(PARTY, {requestId: p.requestId}).filter(party => lib.active(party))
    const contactPartyId = parties.find(party => party.roleTypeId === "Reporter")?.partyId || null
    // the one rule of every case write (CustomerService.js caseEditable): the agent's own or an unassigned case, any for a manager
    const canEdit = cs.caseEditable(userScope, {assigneePartyId: decorated.assigneePartyId || null})
    const open = !["ReqCompleted", "ReqCancelled"].includes(row.statusId)
    const workflow = mappingsOf(row.caseWorkflowId)
    const moves = workflow.transitions
        .filter(move => move.statusId === row.statusId)
        .filter(move => move.manageRequired !== "Y" || userScope.capabilities.caseManage)
        .map(move => ({
            toStatusId: move.toStatusId,
            label: statusFacts(row.caseWorkflowId, move.toStatusId).statusLabel,
            resolutionRequired: move.resolutionRequired === "Y",
            reasonRequired: move.reasonRequired === "Y",
            closes: ["ReqCompleted", "ReqCancelled"].includes(move.toStatusId),
            reopens: row.statusId === "ReqCompleted"
        }))
    const work = rows("mantle.request.RequestWorkEffort", {requestId: p.requestId})
        .map(link => one("mantle.work.effort.WorkEffort", {workEffortId: link.workEffortId}))
        .filter(item => item && item.workEffortTypeEnumId === "WetTask")
        .map(item => ({
            workEffortId: item.workEffortId,
            workEffortName: item.workEffortName || item.workEffortId,
            statusText: cs.statusText(item.statusId),
            dueText: dayText(item.estimatedCompletionDate),
            url:
                "/qapps/CustomerService/Cases/WorkItemDetail?workEffortId=" +
                encodeURIComponent(item.workEffortId) +
                "&requestId=" +
                encodeURIComponent(p.requestId)
        }))
    // P3: each linked record with its kind and, when the user may work with it here, its Customer Service screen (an order,
    // shipment, invoice, customer or case); another record keeps its id only
    const links = rows("mantle.request.RequestRecord", {requestId: p.requestId}).map(link => {
        const kind = cs.kindOfEntity(link.recordEntityName)
        let url = null,
            label = null
        if (kind)
            try {
                const record = cs.recordOf(userScope, kind, link.recordId)
                url = cs.recordUrl(kind, link.recordId)
                label = record.kindName + " " + link.recordId + (record.detail ? " · " + record.detail : "")
            } catch (error) {
                if (lib.reasonCode(error) !== "RECORD_UNAVAILABLE")
                    ec.logger.warn("Case " + p.requestId + " link " + link.recordId + ": " + error.message)
            }
        return {
            recordEntityName: link.recordEntityName,
            recordId: link.recordId,
            recordText: label || link.recordEntityName.split(".").pop() + " " + link.recordId,
            url,
            linkedText: textOf(link.linkedDate)
        }
    })
    const tags = Array.from(recordTags.active(REQUEST, {recordId: p.requestId}).list()).map(tag => ({
        recordTagDefinitionId: tag.recordTagDefinitionId,
        label: recordTags.definition(tag.organizationPartyId, tag.recordTagDefinitionId)?.description
    }))
    const recent = decorated.customerPartyId
        ? findCases({recentFor: decorated.customerPartyId, excludeRequestId: p.requestId, pageSize: 10}).cases
        : []
    const profile = one("mantle.request.support.CaseProfile", {requestId: p.requestId})
    // P8: the case's lineage (Mantle's get#CaseLineage): a case merged into another or closed is no longer worked here (its
    // history stays readable; a reply to it goes to the kept case or makes a follow-up)
    const lineage = caseLineage(p.requestId)
    const worked = !lineage || lineage.actionable
    return {
        theCase: Object.assign(decorated, {
            description: row.description || "",
            contactPartyId,
            contactName: contactPartyId ? cs.partyName(contactPartyId) : "",
            organizationName: cs.partyName(decorated.organizationPartyId),
            filedByName: row.filedByPartyId ? cs.partyName(row.filedByPartyId) : "",
            // SEC-PSS-28: filed by a public form with a typed address, not yet confirmed by a reply from it or a sign-in
            senderUnverified: one("mantle.request.Request", {requestId: p.requestId})?.senderVerified === "N",
            intakeText: textOf(profile?.intakeDate),
            resolutionText:
                row.requestResolutionEnumId && row.requestResolutionEnumId !== "RrUnresolved"
                    ? cs.enumText(row.requestResolutionEnumId)
                    : "",
            projectId: row.rootWorkEffortId || null,
            open
        }),
        moves: worked ? moves : [],
        work,
        links,
        tags,
        recent,
        lineage,
        canEdit: canEdit && open && worked,
        canTransition: canEdit && worked,
        canManage: !!userScope.capabilities.caseManage,
        // P8: merge (a service manager's) and split from an open case, a follow-up of a closed or cancelled one
        canMerge: !!userScope.capabilities.caseManage && open && worked,
        canSplit: canEdit && open && worked,
        canFollowUp: !!userScope.capabilities.caseEdit && !!lineage?.canFollowUp
    }
}
// The lineage of a case the user may see (checked by the caller): Mantle's read, or null when it cannot be read.
function caseLineage(requestId) {
    ec.message.pushErrors()
    try {
        const out =
            ec.service
                .sync()
                .name("mantle.request.SupportCaseServices.get#CaseLineage")
                .parameters({requestId})
                .disableAuthz()
                .call() || {}
        return ec.message.hasError() ? null : out.lineage || null
    } catch (error) {
        ec.logger.warn("Case " + requestId + ": its lineage was not read: " + (error?.message || error))
        return null
    } finally {
        ec.message.clearErrors()
        ec.message.popErrors()
    }
}

// ===== apply#CaseBatch =====
// One change on each selected case (design BulkCaseAction): assign, status (with a resolution or reason), priority, queue or
// tags, each case checked and changed in a transaction of its own, with an outcome per case: Done, StaleCase,
// AssigneeUnavailable, Forbidden (another organization's, out of scope, or a permission the user lacks) or Failed with its
// message; the others go on. An operation key answers a retry with the first result (CX-POSTING).
const outcomeOf = {
    STALE_CASE: "StaleCase",
    ASSIGNEE_UNAVAILABLE: "AssigneeUnavailable",
    RECORD_UNAVAILABLE: "Forbidden",
    PERMISSION_DENIED: "Forbidden",
    CASE_NOT_YOURS: "Forbidden",
    REPLY_UNAVAILABLE: "Forbidden"
}
function applyBatch(p) {
    const userScope = cs.required()
    const ids = Array.from(new Set(listOf(p.requestIds))).slice(0, 200)
    if (!ids.length) denied("SELECTION_REQUIRED", "Select the cases first")
    const operation = String(p.operation || "")
    const services = {
        assign: "update#Case",
        priority: "update#Case",
        queue: "update#Case",
        status: "transition#Case",
        tags: "set#CaseTags",
        // P5: a saved reply on each case (its own recipient and thread), its actions and send in one transaction per case
        reply: "apply#SavedReply"
    }
    if (!services[operation]) denied("OPERATION_UNKNOWN", "Unknown case change " + operation)
    // a user who changes no case is refused once, not on each case
    if (!userScope.capabilities.caseEdit) denied("PERMISSION_DENIED", "SUPPORT_CASE_EDIT is required")
    const request = {
        ids,
        operation,
        assigneePartyId: p.assigneePartyId || null,
        toStatusId: p.toStatusId || null,
        priority: p.priority || null,
        requestCategoryId: p.requestCategoryId || null,
        recordTagDefinitionIds: listOf(p.recordTagDefinitionIds)
    }
    const organizationPartyId = userScope.activeOrganizationPartyId || userScope.organizationPartyIds[0] || "_NA_"
    // P5: a bulk reply's retry runs each case again by its own operation key (the case's first result, a failed send sent
    // again by its message ID), so it keeps no batch record
    if (operation === "reply" && (!p.operationKey || String(p.operationKey).length > 24))
        denied("OPERATION_KEY_REQUIRED", "A bulk reply needs an operation key of at most 24 characters")
    const op = p.operationKey && operation !== "reply" ? lib.operation(p, "CaseBatch", organizationPartyId, request) : null
    const earlier = op ? lib.previous(op) : null
    if (earlier) return earlier
    const revisions = p.revisions && typeof p.revisions === "object" ? p.revisions : {}
    const results = []
    for (const requestId of ids) {
        try {
            // each case by the rule of every case write: the agent's own or an unassigned one, any for a manager
            cs.requireCaseEdit(userScope, requestId)
        } catch (error) {
            const notYours = lib.reasonCode(error) === "CASE_NOT_YOURS"
            results.push({
                requestId,
                outcome: "Forbidden",
                message: notYours ? L("Another agent's case: a service manager may change it") : L("Not available to you")
            })
            continue
        }
        const parameters = {requestId, caseRevision: revisions[requestId] ?? null}
        if (operation === "assign") parameters.assigneePartyId = p.assigneePartyId || ""
        if (operation === "priority") parameters.priority = p.priority
        if (operation === "queue") parameters.requestCategoryId = p.requestCategoryId
        if (operation === "status")
            Object.assign(parameters, {
                toStatusId: p.toStatusId,
                resolutionEnumId: p.resolutionEnumId || null,
                reason: p.reason || null
            })
        if (operation === "tags")
            Object.assign(parameters, {recordTagDefinitionIds: listOf(p.recordTagDefinitionIds), mode: p.tagMode || "add"})
        if (operation === "reply")
            Object.assign(parameters, {emailTextBlockId: p.emailTextBlockId, operationKey: p.operationKey + "-" + requestId})
        ec.message.pushErrors()
        try {
            const out = ec.service
                .sync()
                .name("mantle.request.SupportCaseServices." + services[operation])
                .parameters(parameters)
                .requireNewTransaction(true)
                .call()
            if (ec.message.hasError()) throw new Error(ec.message.getErrorsString())
            if (operation === "reply") {
                // the message's own state: sent, still pending (it goes after the commit) or failed (retried by its message ID)
                const status = out?.deliveryStatus
                results.push({
                    requestId,
                    outcome: status === "failed" ? "ReplyDeliveryFailed" : status === "sent" ? "Done" : "ReplyDeliveryPending",
                    emailMessageId: out?.emailMessageId || null,
                    message: status === "failed" ? L("Not delivered: retry sends the same reply") : ""
                })
            } else results.push({requestId, outcome: "Done", message: ""})
        } catch (error) {
            const code = lib.reasonCode(error) || (/([A-Z][A-Z0-9_]+):/.exec(String(error.message || "")) || [])[1]
            results.push({
                requestId,
                outcome: outcomeOf[code] || "Failed",
                message: notChanged.why("Cases bulk " + operation + ": " + requestId, error)
            })
        } finally {
            ec.message.clearErrors()
            ec.message.popErrors()
        }
    }
    const done = results.filter(row => row.outcome === "Done" || row.outcome === "ReplyDeliveryPending").length
    const failed = results.filter(row => row.outcome !== "Done" && row.outcome !== "ReplyDeliveryPending")
    const result = {
        results,
        doneCount: done,
        failedCount: failed.length,
        message: failed.length
            ? ec.resource.expand("${done} done, ${failed} not: ${list}", "", {
                  done,
                  failed: failed.length,
                  list: failed
                      .slice(0, 5)
                      .map(row => row.requestId + " " + row.outcome)
                      .join("; ")
              })
            : ec.resource.expand("${done} done", "", {done})
    }
    if (op) lib.complete(op, null, null, result)
    return result
}

// ===== get#TodayItems =====
// The user's own open cases due by the end of the range or overdue (Today, in place of Commons' request rows for a case,
// F9, F63), each opening CaseDetail. Another user's Today, and a user without Customer Service, get none.
function today(p) {
    const label = "Cases"
    if (p.userId && p.userId !== ec.user.userId) return {items: [], label}
    const userScope = cs.scope()
    if (!userScope.read || !userScope.partyId) return {items: [], label}
    const until = p.thruDate ? Number(ms(p.thruDate)) : Number(ms(ec.user.nowTimestamp)) + dayMs
    const from = p.fromDate ? Number(ms(p.fromDate)) : Number(ms(ec.user.nowTimestamp))
    const mine = assignedTo(userScope.partyId)
    if (!mine.length) return {items: [], label}
    const list = Array.from(
        find(CASE)
            .condition("requestId", "in", mine)
            .condition("statusId", "in", openStatuses)
            .condition("responseRequiredDate", "less", new Date(until))
            .orderBy("responseRequiredDate")
            .limit(50)
            .list()
    )
    return {
        label,
        items: list.map(row => ({
            kind: "case",
            workEffortId: null,
            requestId: row.requestId,
            title: "Case " + row.requestId + " · " + (row.requestName || ""),
            dueDate: row.responseRequiredDate,
            overdue: Number(ms(row.responseRequiredDate)) < from,
            startDate: null,
            endDate: null,
            allDay: false,
            priority: row.priority ?? null,
            statusId: row.statusId,
            assignees: [],
            canUpdate: false,
            hasCallLink: false,
            url: "/qapps/CustomerService/Cases/CaseDetail?requestId=" + encodeURIComponent(row.requestId),
            record: {
                recordEntityName: REQUEST,
                recordId: row.requestId,
                recordName: "Case " + row.requestId + " · " + (row.requestName || "")
            }
        }))
    }
}

// ===== Home's service level measures (P4, design Home ServiceMetrics) =====
// Over the user's cases, the clocks decided in the period: met on time, missed (done late), and breached without being done
// (a running clock past due, or one the case closed without), each clock once; SLA compliance over every clock, first response
// and resolution apart, with the denominator and the change against the previous period of the same length. Cancelled cases'
// clocks and a clock a merge ended (SlsMerged, F137: its copy on the kept case counts) are left out. Not configured when none
// of the user's organizations has a policy. P14: counted in the query over Mantle's CaseClockRequest view (no list of the
// user's cases read first), for the user's scope (Team: their queues and their cases) and, with myOnly, their own cases (My).
function slaMeasures(p) {
    const userScope = cs.required()
    const days = Math.max(1, Math.min(366, Number(p.periodDays) || 30))
    const nowMs = Number(ms(ec.user.nowTimestamp))
    const policies = find("mantle.request.support.ServiceLevelPolicy")
        .condition("organizationPartyId", "in", cs.vendorIds(userScope).length ? cs.vendorIds(userScope) : ["_NA_"])
        .condition("fromDate", "is-not-null", null)
        .count()
    if (!policies) return {configured: false}
    const mine = p.myOnly ? assignedTo(userScope.partyId) : null
    const scoped = () => {
        const query = find(CLOCK_CASE)
        return mine ? query.condition(inIds("requestId", mine)) : query.condition(scopeCondition(userScope))
    }
    const tally = (fromMs, thruMs) => {
        const inPeriod = field =>
            factory().makeCondition(
                [
                    factory().makeCondition(field, "greater-equals", new Date(fromMs)),
                    factory().makeCondition(field, "less", new Date(thruMs))
                ],
                "and"
            )
        const of = clockEnumId => {
            const counted = (states, field) => {
                let query = scoped().condition("statusId", "in", states).condition(inPeriod(field))
                if (clockEnumId) query = query.condition("clockEnumId", clockEnumId)
                return query.count()
            }
            const met = counted(["SlsMet"], "actualDate")
            const late = counted(["SlsMissed"], "actualDate") + counted(["SlsRunning", "SlsPaused", "SlsUnmet"], "breachedDate")
            return {met, total: met + late, percent: met + late ? Math.round((100 * met) / (met + late)) : null}
        }
        return {all: of(null), first: of("SlcFirstResponse"), resolution: of("SlcResolution")}
    }
    const current = tally(nowMs - days * dayMs, nowMs)
    const previous = tally(nowMs - 2 * days * dayMs, nowMs - days * dayMs)
    const measure = key => {
        const now = current[key],
            before = previous[key]
        return {
            configured: true,
            valueText: now.percent == null ? L("No clocks decided") : now.percent + "% " + L("on time"),
            denominatorText: now.met + " " + L("of") + " " + now.total + " " + L("clocks"),
            changeText:
                now.percent == null || before.percent == null
                    ? null
                    : (now.percent - before.percent >= 0 ? "+" : "") + (now.percent - before.percent) + " " + L("points")
        }
    }
    return {configured: true, slaCompliance: measure("all"), firstResponse: measure("first"), resolution: measure("resolution")}
}

// ===== create#CaseLink (Big-Reviews1 6.11, Easy-Wins C2-11): a case's link for its customer =====
// A bearer link to the case's page on the organization's Support app (Mantle's CaseView capability: whoever has it reads the
// case as its customer does and may reply, ask to reopen or cancel it), for an agent who may change the case. It lasts
// validDays, 1 to linkMaxDays (7 by default), is listed in Commons › Settings › Outside links, where its maker or an issuer of
// the organization ends it, and its token is answered once. No site with the Support app makes no link.
const linkMaxDays = 30
function caseLink(p) {
    const userScope = cs.required()
    cs.requireCaseEdit(userScope, p.requestId)
    const days = blank(p.validDays) ? 7 : Math.floor(Number(p.validDays))
    if (!(days >= 1 && days <= linkMaxDays))
        denied("EXPIRY_INVALID", ec.resource.expand("A case's link lasts 1 to ${max} days", "", {max: linkMaxDays}))
    const theCase = one(REQUEST, {requestId: p.requestId})
    const apps = ec.resource.script("component://mr-mantle/service/mantle/public/PublicApps.js")
    if (!apps.sitesFor("support", theCase?.organizationPartyId).length)
        denied("SITE_REQUIRED", "The organization has no published site with the Support app, so a case has no customer page")
    const made = lib.call("mantle.party.ExternalAccessServices.create#AccessCapability", {
        recordType: "Request",
        recordId: p.requestId,
        scopes: "CaseView",
        validDays: days
    })
    return {capabilityId: made.capabilityId, url: made.url, thruDate: made.thruDate, thruText: dayText(made.thruDate)}
}

// ===== suggest#CaseType (Big-Reviews1 6.11, Easy-Wins B-8): a case's type as a model reads the customer's text =====
// The case's subject and description (what the customer wrote, a mail's text for a case from mail) go to the install's set-up
// model (ec.llm.classify on the classify binding, else the assist one) as untrusted text, with the case organization's
// service-enabled types as the labels. The answer is a suggestion only: the agent sets it with the type's own change
// (update#Case), or not. With no model set up nothing is sent and available is false; a model that fails suggests nothing.
const modelSetUp = () =>
    ec.factory.hasFeature("llm") &&
    ec.llm.isEnabled() &&
    find("moqui.llm.LlmFeatureBinding", {}).condition("featureId", "in", ["classify", "assist"]).count() > 0
function suggestType(p) {
    const userScope = cs.required()
    cs.requireCaseEdit(userScope, p.requestId)
    if (!modelSetUp()) return {available: false, suggestion: null}
    const theCase = one(REQUEST, {requestId: p.requestId})
    // only a type the case may take (Mantle's retypeRefusal: one its queue takes, never into or out of a warranty claim or a
    // people case, which keep their own flows), and the type it has
    const supportCases = ec.resource.script("component://mr-mantle/service/mantle/request/SupportCases.js")
    const queue = supportCases.queueOf(theCase.requestCategoryId)?.queue || null
    const fits = requestTypeEnumId =>
        requestTypeEnumId === theCase.requestTypeEnumId ||
        !supportCases.retypeRefusal(theCase.organizationPartyId, queue, theCase.requestTypeEnumId, requestTypeEnumId)
    const types = rows("mantle.request.support.ServiceRequestType", {organizationPartyId: theCase.organizationPartyId})
        .filter(row => row.serviceEnabled === "Y" && lib.rowInEffect([row]) && fits(row.requestTypeEnumId))
        .map(row => ({
            requestTypeEnumId: row.requestTypeEnumId,
            label: row.customerLabel || cs.enumText(row.requestTypeEnumId)
        }))
        .filter((type, index, all) => all.findIndex(other => other.label === type.label) === index)
    const text = [theCase.requestName, theCase.description].filter(Boolean).join("\n\n").slice(0, 8000)
    if (types.length < 2 || !text.trim()) return {available: true, suggestion: null}
    let label = null
    try {
        label = ec.llm.classify(
            text,
            types.map(type => type.label),
            {allowInTransaction: true}
        )
    } catch (error) {
        ec.logger.warn("Case " + p.requestId + ": no type was suggested: " + (error?.message ?? error))
        return {available: true, suggestion: null}
    }
    const suggested = types.find(type => type.label === label) || null
    return {
        available: true,
        suggestion: suggested && {
            requestTypeEnumId: suggested.requestTypeEnumId,
            label: suggested.label,
            current: suggested.requestTypeEnumId === theCase.requestTypeEnumId
        }
    }
}

const operations = {
    suggestType,
    findCases,
    queueCounts,
    myCounts,
    serviceCustomers,
    prepareCase,
    caseDetail,
    applyBatch,
    today,
    slaMeasures,
    caseLink
}
;({
    // Big-Reviews1 6.11 (B-8): whether a model is set up to suggest a case's type (CaseDetail offers Suggest a type only then)
    modelSetUp,
    openStatuses,
    bandRows,
    mappingsOf,
    scopeCondition,
    assignedTo,
    statusFacts,
    execute: (op, parameters) => {
        if (!operations[op]) throw new Error("Unknown Customer Service case operation " + op)
        return operations[op](parameters || {})
    }
})
