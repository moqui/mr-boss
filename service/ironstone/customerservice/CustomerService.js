// The Customer Service app's access (impl-customer-service §2, §4, P1; design-customer-service §1): the user's service
// organizations, their capabilities, own and borrowed, the queues and teams they work, the customers they may serve, the
// record checks every Customer Service screen and shared mount runs before a Mantle service, the drop-downs, the palette and
// record links. No entity filter covers OrderHeader, Request or CommunicationEvent (F2), so a sales order (and, from P2, a
// case) is checked here by its organization and customer; the Mantle services check their own permission and organization
// again, and nothing here grants what Mantle refuses.
//
// Later phases extend the tables below rather than the functions: capabilityPermissions (a capability from a Moqui
// permission), areas (the menu areas whose authorization is a capability), recordKinds (a kind of record: its check and,
// once built, its screen), searchFinds (the palette), choiceSources (the drop-downs) and linkPaths (sharedLinks).
const recordTags = ec.resource.script("component://mr-mantle/service/mantle/record/RecordTags.js")
const lib = ec.resource.script("component://mr-mantle/service/mantle/ledger/EntityLib.js")
const {checkedFind, checkedOne, find, one, rows, denied, call} = lib
const access = lib.access
const appAccess = ec.resource.script("component://mr-boss/service/ironstone/shared/AppAccess.js")

const rootLocation = "component://mr-boss/screen/CustomerService.xml"
const areaLocation = area => "component://mr-boss/screen/CustomerService/" + area + ".xml"
const choiceLimit = 30

// ===== capabilities =====
// Each capability from the Moqui permission the Mantle services check (§2, §4, design §1). The borrowed ones are their
// owners' grants: Warehouse's receive, inspect and dispose (W), Accounting's credit, refund and return credit (F), and the
// credit read Accounting seeds. `read` is the root grant, and the area capabilities below are the authorizations of the menu
// areas.
const capabilityPermissions = {
    caseEdit: "SUPPORT_CASE_EDIT",
    caseManage: "SUPPORT_CASE_MANAGE",
    policyEdit: "SUPPORT_POLICY_EDIT",
    knowledgeEdit: "SUPPORT_KNOWLEDGE_EDIT",
    contactInvite: "SUPPORT_CONTACT_INVITE",
    orderChangeRequest: "ORDER_CHANGE_REQUEST",
    orderChangeApprove: "ORDER_CHANGE_APPROVE",
    orderChangeApply: "ORDER_CHANGE_APPLY",
    orderHoldRelease: "ORDER_CHANGE_HOLD_RELEASE",
    // with orderChangeApply, the order desk: edits its organizations' orders and takes new ones (SalesAccess.js deskScope)
    orderEdit: "SALES_ORDER_EDIT",
    returnAuthorize: "RETURN_AUTHORIZE",
    returnExceptionApprove: "RETURN_EXCEPTION_APPROVE",
    returnPolicyEdit: "RETURN_POLICY_EDIT",
    warrantyApprove: "WARRANTY_APPROVE",
    creditRead: "CUSTOMER_CREDIT_VIEW",
    // borrowed (crosscut §1.4)
    receive: "STOCK_RECEIVE",
    inspect: "QUALITY_INSPECT",
    dispose: "QUALITY_DISPOSE",
    invoiceCredit: "RECEIVABLE_EDIT",
    paymentRefund: "PAYMENT_EDIT",
    returnCredit: "RETURN_CREDIT_APPROVE"
}
// The menu areas whose authorization is a capability (data/BossSetupData05PurchasingAndCustomerService.xml BOSS_CS_<Area>): Returns and Reports for the
// agent, manager and return authorizer, Approvals for the manager and return authorizer, Settings for the administrator.
// Home, Cases, Customers, Orders, Availability and Knowledge are every Customer Service user's.
const areas = {
    returns: "Returns",
    approvals: "Approvals",
    reports: "Reports",
    settings: "Settings"
}

// ===== scope =====
// The user's screen authorizations and their grants of the root and its areas, BOSS's one app access check (shared/AppAccess.js,
// Big-Reviews1 2.4): read directly so an inherited or disabled authorization cannot widen them, always-allow over deny over
// allow as the framework decides (an always-allow on the root passes every area below it), and a grant the framework does not
// count for the user (turned off for agents) opening nothing. An area's own rows decide when it has any, else the root's.
const {screenAuthz, screenGrants} = appAccess
const areaGrant = (grants, area) => appAccess.areaGrant(grants, areaLocation(area))
// Only the effective protected root carries access outside memberships. A selection then narrows that access.
function rootGrants() {
    const grants = appAccess.rootGrants(rootLocation)
    if (grants.systemAdmin) return Object.assign(grants, {unrestricted: true, administrator: true})
    if (!grants.read) return Object.assign(grants, {unrestricted: false, administrator: false, authzRows: []})
    const administrator = appAccess.activeOrganizationRows(grants.allowed).length > 0
    return Object.assign(grants, {unrestricted: administrator && access.areaAdmin("CUSTOMER_SERVICE"), administrator})
}

// The scope of the current user: their service organizations (the vendors of the sales orders and the owners of the
// customers they may serve; null for every organization), the queues and teams they work (P2 fills them from the queue and
// team records; until then none), and their capabilities. The owners are filterOrgIds kept to the organizations the user
// belongs to, as Purchasing; a system administrator works in the active organization, or in every one with none active.
function scope() {
    const grants = rootGrants()
    // a user without Customer Service has no organizations here (record links ask this of every user)
    const organization = grants.read ? ec.resource.script("component://mr-mantle/service/mantle/Access.js").organizations() : {}
    const memberIds = Array.from(organization.userOrgIds || [])
    const filterIds = Array.from(organization.filterOrgIds || []).filter(partyId => memberIds.includes(partyId))
    const ownerIds = grants.unrestricted
        ? organization.activeOrgId
            ? [organization.activeOrgId]
            : null
        : filterIds.length
          ? filterIds
          : memberIds
    const capabilities = {read: grants.read}
    for (const [name, permission] of Object.entries(capabilityPermissions))
        capabilities[name] = grants.read && access.has(permission)
    for (const [name, area] of Object.entries(areas)) capabilities[name] = areaGrant(grants, area)
    const base = {
        read: grants.read,
        unrestricted: grants.unrestricted,
        administrator: grants.administrator,
        organizationPartyIds: memberIds,
        activeOrganizationPartyId: grants.unrestricted
            ? organization.activeOrgId || null
            : memberIds.includes(organization.activeOrgId)
              ? organization.activeOrgId
              : null,
        ownerIds,
        partyId: ec.user.userAccount?.partyId || null,
        capabilities
    }
    return Object.assign(base, grants.read ? serviceScope(base) : {queueIds: [], endedQueueIds: [], teamIds: [], managedTeamIds: []})
}
// The service teams and queues the user works (P2; design §1 CX-ACCESS): the teams they are a current member of
// (PrtServiceTeam; as Manager, a team they manage) of their organizations, and the queues whose cases they see: a queue of
// one of their teams, any queue of their organizations visible to its organization (SqvOrganization), and for a manager or
// the administrator a team queue (SqvTeam); a restricted queue (SqvRestricted, the Privacy queue) only by its team. A case
// assigned to the user is theirs too (recordOf). endedQueueIds: the queues of their organizations that have ended, whose cases
// a manager still works (QueueAccess.js endedQueues): for a case to open or find, never a queue to choose.
function serviceScope(base) {
    const memberships = base.partyId
        ? rows("mantle.party.PartyRelationship", {fromPartyId: base.partyId, relationshipTypeEnumId: "PrtServiceTeam"}).filter(
              row => lib.active(row) && owns(base, one("mantle.party.Party", {partyId: row.toPartyId})?.ownerPartyId)
          )
        : []
    const teamIds = Array.from(new Set(memberships.map(row => row.toPartyId)))
    const managedTeamIds = Array.from(
        new Set(memberships.filter(row => row.fromRoleTypeId === "Manager").map(row => row.toPartyId))
    )
    const manager = base.capabilities.caseManage || base.capabilities.policyEdit
    const queueIds = []
    for (const queue of currentQueues()) {
        const owner = one("mantle.request.RequestCategory", {requestCategoryId: queue.requestCategoryId})?.ownerPartyId
        if (!owner || !owns(base, owner)) continue
        const team = teamIds.includes(queue.responsibleTeamPartyId) && queueAccess.ownsTeam(queue, owner)
        const visible = queueAccess.visible(queue, team, manager)
        if (visible && !queueIds.includes(queue.requestCategoryId)) queueIds.push(queue.requestCategoryId)
    }
    const endedQueueIds = !manager
        ? []
        : queueAccess
              .endedQueues()
              .map(queue => queue.requestCategoryId)
              .filter(requestCategoryId => {
                  const owner = one("mantle.request.RequestCategory", {requestCategoryId})?.ownerPartyId
                  return !!owner && owns(base, owner)
              })
    return {queueIds, endedQueueIds, teamIds, managedTeamIds}
}
// The queues whose cases the user sees, the ended ones with them.
const caseQueueIds = userScope => [...userScope.queueIds, ...(userScope.endedQueueIds || [])]
const queueAccess = ec.resource.script("component://mr-mantle/service/mantle/request/QueueAccess.js")
const currentQueues = queueAccess.currentQueues
function required(userScope = scope()) {
    if (!userScope.read) denied("CUSTOMER_SERVICE_UNAVAILABLE", "Customer Service is not available")
    return userScope
}
// every organization is every business: a household is none of them
const owns = (userScope, partyId) =>
    userScope.ownerIds
        ? !!partyId && userScope.ownerIds.includes(partyId)
        : !ec.resource.script("component://mr-mantle/service/mantle/party/Households.js").foreign(partyId)
const hasRole = (partyId, roleTypeId) => !!partyId && !!one("mantle.party.PartyRole", {partyId, roleTypeId})
const isInternal = partyId => hasRole(partyId, "OrgInternal")
const {enumText, statusText} = ec.resource.script("component://framework/service/org/moqui/ScriptLib.js")
// A picker's term in its find, before the limit: any of the fields contains it, ignoring case (no condition without a term)
const termCondition = (term, fields) => {
    const factory = ec.entity.conditionFactory
    return term
        ? factory.makeCondition(
              fields.map(field => factory.makeCondition(field, "contains", term).ignoreCase()),
              "or"
          )
        : null
}
const queueName = requestCategoryId =>
    requestCategoryId ? one("mantle.request.RequestCategory", {requestCategoryId})?.description || requestCategoryId : ""
const queueOwner = requestCategoryId =>
    requestCategoryId ? one("mantle.request.RequestCategory", {requestCategoryId})?.ownerPartyId || null : null
// a party's name, another user's personal contact by its ID (EntityLib partyName)
const partyName = partyId => lib.partyName(partyId)
// The internal organizations a sales record may name: the user's (null for every one).
function vendorIds(userScope) {
    if (userScope.ownerIds) return userScope.ownerIds
    return ec.resource.script("component://mr-mantle/service/mantle/party/Households.js").businessIds()
}
// A party of the user's organizations (vendorIds): one of them, or a person with a current relationship to one (an
// employee, agent or member).
function ofOrganizations(vendors, partyId) {
    if (!partyId) return false
    if (vendors.includes(partyId)) return true
    return rows("mantle.party.PartyRelationship", {fromPartyId: partyId}).some(
        row => vendors.includes(row.toPartyId) && lib.active(row)
    )
}

// ===== customers =====
// A customer the user may serve (§2, design §1): a Customer-role party that is not an internal organization, not someone's
// private contact, whose owner is one of the user's organizations or shared (_NA_), as the organization filters pass a Party
// and as Purchasing's supplier scope. A party's owner defaults to _NA_, so Mantle's ORG_ACME is a shared customer (F-P1-1).
function customerOf(userScope, partyId) {
    const party = partyId ? checkedOne("mantle.party.Party", {partyId}) : null
    if (!party || party.disabled === "Y") return null
    if (party.privateOwnerUserId && party.privateOwnerUserId !== ec.user.userId) return null
    if (!hasRole(partyId, "Customer") || isInternal(partyId)) return null
    return party.ownerPartyId === "_NA_" || owns(userScope, party.ownerPartyId) ? party : null
}
// The Customer-role parties a find may list, limited in the query to the user's owners and the shared ones.
function customerFind(userScope) {
    const factory = ec.entity.conditionFactory
    let query = checkedFind("mantle.party.PartyDetailAndRole", {roleTypeId: "Customer"}).condition(
        factory.makeCondition(
            [factory.makeCondition("disabled", "is-null", null), factory.makeCondition("disabled", "equals", "N")],
            "or"
        )
    )
    if (userScope.ownerIds) query = query.condition("ownerPartyId", "in", ["_NA_"].concat(userScope.ownerIds))
    return query.condition(
        factory.makeCondition(
            [
                factory.makeCondition("privateOwnerUserId", "is-null", null),
                factory.makeCondition("privateOwnerUserId", "equals", ec.user.userId || "_NA_")
            ],
            "or"
        )
    )
}

// The decision topics Customer Service's Approvals lists (design §5 Approvals, F14): the one list Approvals and Home's
// Approvals waiting read (sharedContext's approvalTopics); a phase that seeds a decision topic adds it here (P10:
// OrderChangeApproval).
const approvalTopics = ["ReturnExceptionApproval", "OrderChangeApproval"]

// ===== shared context =====
// The Customer Service routes other screens link to (sharedLinks), by path under the root; each phase adds its screens.
const linkPaths = [
    // P1: the areas of the menu (design §1)
    "Home",
    "Cases",
    "Customers",
    "Orders",
    "Returns",
    "Approvals",
    "Availability",
    "Knowledge",
    "Reports",
    "Settings",
    // P2: the case screens and the settings pages
    "Cases/Cases",
    "Cases/NewCase",
    "Cases/CaseDetail",
    "Cases/WorkItemDetail",
    "Settings/SettingsHome",
    "Settings/Queues",
    "Settings/AgentTeams",
    "Settings/CaseTypes",
    "Settings/StatusCategories",
    "Settings/ServiceDefaults",
    // P4: the service levels and one case's measurements
    "Settings/ServiceLevelPolicies",
    "Reports/CaseAnalytics",
    // P12: knowledge, its feedback, an article from a case and the knowledge sources
    "Knowledge/Knowledge",
    "Knowledge/ArticleFeedback",
    "Knowledge/CaseToArticle",
    "Settings/KnowledgeSources",
    // P3: the customer, order and availability screens and the shared mounts under them
    "Customers/Customers",
    "Customers/Customer360",
    "Customers/ContactDetail",
    "Orders/Orders",
    "Orders/OrderDetail",
    "Orders/ShipmentDetail",
    "Orders/InvoiceDetail",
    "Availability/Products",
    "Availability/InventoryAvailability",
    "Availability/StockAtDate",
    "Availability/Product360",
    "Availability/PriceExplain",
    // P6: the channel sessions and the channel routing
    "Cases/ChannelSessions",
    "Settings/ChannelRouting",
    // P5: the saved replies (CaseDetail's Saved reply links them)
    "Settings/SavedReplies",
    // P8: merge and split, from CaseDetail
    "Cases/MergeCases",
    "Cases/SplitCase",
    // P16: the case summary print, from CaseDetail
    "Cases/CaseSummary",
    // P10: the order changes and the shared change detail
    "Orders/OrderChanges",
    "Orders/OrderChangeDetail",
    // P9: the returns, the shared return and inspection mounts, the RMA print, the return policies and the approvals
    "Returns/Returns",
    "Returns/NewReturn",
    "Returns/ReturnDetail",
    "Returns/QualityInspection",
    "Returns/ReturnAuthorization",
    "Settings/ReturnPolicies",
    "Approvals/Notifications",
    // P11: the warranty claims and one claim's assessment
    "Returns/WarrantyClaims",
    "Returns/WarrantyAssessment",
    // P13: the survey builder's mounts (feedback forms, CSAT results and one answer)
    "Settings/FeedbackForms",
    "Settings/FeedbackFormDetail",
    "Reports/SatisfactionResults",
    "Reports/ResponseDetail",
    // P14: the report catalogue and the reports
    "Reports/ReportsHome",
    "Reports/ServiceLevelCompliance",
    "Reports/ResponseTimes",
    "Reports/CaseVolumes",
    "Reports/ReturnAnalysis"
]
function sharedContext(p) {
    if (p.appRoot && p.appRoot !== "CustomerService")
        denied("CUSTOMER_SERVICE_CONTEXT", "Customer Service context is not available")
    const userScope = required()
    return {
        capabilities: userScope.capabilities,
        organizationPartyIds: userScope.organizationPartyIds,
        activeOrganizationPartyId: userScope.activeOrganizationPartyId,
        allOrganizations: !userScope.ownerIds,
        queueIds: userScope.queueIds,
        teamIds: userScope.teamIds,
        managedTeamIds: userScope.managedTeamIds,
        appRoot: "CustomerService",
        approvalTopics,
        linkBase: "//CustomerService",
        webBase: "/qapps/CustomerService",
        sharedLinks: Object.fromEntries(linkPaths.map(path => [path, "//CustomerService/" + path]))
    }
}

// ===== record kinds =====
// A sales order: a part's vendor is an internal organization (the record's owner) and its customer is not; every customer it
// names must be one the user serves. A Sales quote template (purpose OrpSalesQuoteTemplate, impl-sales P12 review) is never an
// order: Sales' own (SalesAccess.js templateOf); nor is a recurring base (OrpRecurringTemplate, impl-sales P16), whose generated
// orders are.
const templatePurposes = ["OrpSalesQuoteTemplate", "OrpRecurringTemplate"]
function readOrder(orderId) {
    const order = checkedOne("mantle.order.OrderHeader", {orderId})
    const parts = order ? rows("mantle.order.OrderPart", {orderId}) : []
    if (!order || !parts.length || templatePurposes.includes(order.orderPurposeEnumId)) return null
    if (!parts.every(part => isInternal(part.vendorPartyId) && !isInternal(part.customerPartyId))) return null
    const customerIds = Array.from(new Set(parts.map(part => part.customerPartyId).filter(Boolean)))
    return {
        owners: parts.map(part => part.vendorPartyId),
        customers: customerIds,
        label: order.orderName || orderId,
        detail: [
            customerIds.map(partyName).join(", "),
            ec.resource
                .script("component://mr-mantle/service/mantle/other/StatusLabels.js")
                .statusLabel(order.statusId, "salesOrder", {orderId})
        ]
            .filter(Boolean)
            .join(" · ")
    }
}
// P3: a shipment of a sales order or a customer return: one side is an internal organization (its owner), the other the
// customer; a transfer between internal organizations or a purchase receipt from a supplier is not Customer Service's.
function shipmentSources(userScope, shipment) {
    const lines = rows("mantle.shipment.ShipmentItemSource", {shipmentId: shipment.shipmentId})
    const allowed = lines.filter(line => {
        const owner = line.vendorPartyId || (!line.orderId && !line.returnId ? shipment.fromPartyId : null)
        return owner && isInternal(owner) && owns(userScope, owner)
    })
    return {lines: allowed, restricted: allowed.length !== lines.length}
}
function readShipment(shipmentId, userScope) {
    let shipment = checkedOne("mantle.shipment.Shipment", {shipmentId})
    // A second seller on a shared shipment owns a source but neither endpoint. Only resolve the header
    // for a visible source of that seller. shipmentSources still limits quantities and withholds packages.
    if (!shipment && userScope.ownerIds?.length) {
        const source = checkedFind("mantle.shipment.ShipmentItemSource", {shipmentId})
            .condition("vendorPartyId", "in", userScope.ownerIds).limit(1).list()
        if (source.length) shipment = one("mantle.shipment.Shipment", {shipmentId})
    }
    if (!shipment) return null
    const fromInternal = isInternal(shipment.fromPartyId),
        toInternal = isInternal(shipment.toPartyId)
    if (fromInternal === toInternal) return null
    const sources = shipmentSources(userScope, shipment)
    if (!sources.lines.length && sources.restricted) return null
    const owners = sources.lines.length
        ? sources.lines.map(row => row.vendorPartyId || shipment.fromPartyId)
        : [fromInternal ? shipment.fromPartyId : shipment.toPartyId]
    const customerPartyId = fromInternal ? shipment.toPartyId : shipment.fromPartyId
    if (!hasRole(customerPartyId, "Customer")) return null
    return {
        owners,
        customers: [customerPartyId],
        label: "Shipment " + shipmentId,
        detail: [partyName(customerPartyId), statusText(shipment.statusId)].filter(Boolean).join(" · ")
    }
}
// P3: a sales invoice: from an internal organization (its owner) to a customer.
function readInvoice(invoiceId) {
    const invoice = checkedOne("mantle.account.invoice.InvoiceAndOrganization", {invoiceId, direction: "receivable"})
    if (!invoice || invoice.organizationPartyId !== invoice.fromPartyId || !isInternal(invoice.fromPartyId) || isInternal(invoice.toPartyId)) return null
    if (!hasRole(invoice.toPartyId, "Customer")) return null
    return {
        owners: [invoice.fromPartyId],
        customers: [invoice.toPartyId],
        label: "Invoice " + invoiceId,
        detail: [partyName(invoice.toPartyId), statusText(invoice.statusId)].filter(Boolean).join(" · ")
    }
}
// A customer by itself: no organization of its own beyond its owner, checked as a customer in scope.
function readCustomer(partyId) {
    const party = checkedOne("mantle.party.Party", {partyId})
    if (!party || !hasRole(partyId, "Customer") || isInternal(partyId)) return null
    return {owners: [], customers: [partyId], shared: true, label: partyName(partyId), detail: party.pseudoId || ""}
}

// A case (P2): a request with a CaseProfile; its owner is its organization (organizationPartyId, F74), its customer the
// Customer party, and its queue and assignee decide whether the user sees it (recordOf).
function readCase(requestId) {
    const profile = checkedOne("mantle.request.support.CaseProfile", {requestId})
    const request = profile ? checkedOne("mantle.request.Request", {requestId}) : null
    if (!request) return null
    const parties = rows("mantle.request.RequestParty", {requestId}).filter(row => lib.active(row))
    const roleOf = roleTypeId => parties.find(row => row.roleTypeId === roleTypeId)?.partyId || null
    const customerPartyId = roleOf("Customer")
    return {
        owners: [request.organizationPartyId],
        customers: customerPartyId ? [customerPartyId] : [],
        shared: false,
        queueId: request.requestCategoryId || null,
        assigneePartyId: roleOf("Assignee"),
        label: request.requestName || requestId,
        // a case in its workflow's agent words, as Customer Service's lists say it (mr-mantle StatusLabels.js supportCase)
        detail: [
            partyName(customerPartyId),
            ec.resource
                .script("component://mr-mantle/service/mantle/other/StatusLabels.js")
                .statusLabel(request.statusId, "supportCase", {caseWorkflowId: profile.caseWorkflowId || null})
        ]
            .filter(Boolean)
            .join(" · ")
    }
}

// P10: an order change, the RqtOrderChange Request of a sales order: its organization the seller, its customers
// the Customer parties (mantle.order.OrderChangeServices checks the order and the permission of the change's kind again).
function readOrderChange(requestId) {
    const request = checkedOne("mantle.order.RequestAndOrderChange", {requestId})
    if (!request || request.requestTypeEnumId !== "RqtOrderChange" || !request.orderId) return null
    const order = readOrder(request.orderId)
    if (!order) return null
    return {
        owners: [request.organizationPartyId],
        customers: order.customers,
        label: request.requestName || requestId,
        detail: [order.customers.map(partyName).join(", "), statusText(request.statusId)].filter(Boolean).join(" · ")
    }
}

// P9: a customer return: its vendor an internal organization (the owner), its customer not internal; a supplier return is
// Purchasing's and a transfer return none of Customer Service's.
function readReturn(returnId) {
    const header = checkedOne("mantle.order.return.ReturnHeader", {returnId})
    if (!header || !isInternal(header.vendorPartyId) || !header.customerPartyId || isInternal(header.customerPartyId)) return null
    return {
        owners: [header.vendorPartyId],
        customers: [header.customerPartyId],
        label: "Return " + (header.displayId || returnId) + (header.customerReference ? " · " + header.customerReference : ""),
        detail: [partyName(header.customerPartyId), statusText(header.statusId)].filter(Boolean).join(" · ")
    }
}

// Each kind a Customer Service screen, mount, palette or record link may be given: its name, icon, the screen that opens it
// (destination, the path and id parameter under the root; null until its phase builds it, and then the record opens Home's
// lookup) and its read (a record answers its owners (service organizations) and customers, a label and a detail, or null
// when there is no such record). P2 adds the case, P9 the return, P11 the warranty claim; P3 sets the order's and customer's
// destinations (F77) and adds the shipment and the invoice, which a case links and OrderDetail opens.
const recordKinds = {
    order: {name: "Sales order", icon: "sym_o_receipt_long", destination: "Orders/OrderDetail?orderId=", read: readOrder},
    // the customer's ServiceOverview tab named: Customer360 chooses it by appRoot, which the shell's walk of a link's path does
    // not have (it runs no always-actions), so a link to Customer360 alone opened its Contact tab (CS-UI-003)
    customer: {
        name: "Customer",
        icon: "sym_o_person",
        destination: "Customers/Customer360/ServiceOverview?customerPartyId=",
        read: readCustomer
    },
    case: {name: "Case", icon: "sym_o_support_agent", destination: "Cases/CaseDetail?requestId=", read: readCase},
    shipment: {
        name: "Shipment",
        icon: "sym_o_local_shipping",
        destination: "Orders/ShipmentDetail?shipmentId=",
        read: readShipment
    },
    invoice: {name: "Invoice", icon: "sym_o_request_quote", destination: "Orders/InvoiceDetail?invoiceId=", read: readInvoice},
    // P10: a proposed change of an order (Shared/OrderChangeDetail)
    orderChange: {
        name: "Order change",
        icon: "sym_o_edit_note",
        destination: "Orders/OrderChangeDetail?requestId=",
        read: readOrderChange
    },
    // P9: a customer return (RMA)
    return: {name: "Return", icon: "sym_o_assignment_return", destination: "Returns/ReturnDetail?returnId=", read: readReturn}
}
// The record kind of an entity a case or another record links (CaseDetail's linked records, P3).
const entityKinds = {
    "mantle.order.OrderHeader": "order",
    "mantle.party.Party": "customer",
    "mantle.request.Request": "case",
    "mantle.shipment.Shipment": "shipment",
    "mantle.account.invoice.Invoice": "invoice",
    "mantle.order.return.ReturnHeader": "return"
}

// A record the user may work with: every organization it names is one of theirs and every customer it names is one they
// serve; one that names no organization is refused unless it is a customer or the user works in every organization. A
// missing record and one outside the scope are refused alike (RECORD_UNAVAILABLE), so a forged id learns nothing.
function recordOf(userScope, kind, recordId) {
    const definition = Object.hasOwn(recordKinds, kind) ? recordKinds[kind] : null
    const unavailable = () => denied("RECORD_UNAVAILABLE", (definition?.name || "Record") + " " + recordId + " is not available")
    if (!recordId || !definition) unavailable()
    const found = kind === "shipment" ? readShipment(recordId, userScope) : definition.read(recordId)
    if (!found) unavailable()
    if (!inScope(userScope, found, partyId => !!customerOf(userScope, partyId))) unavailable()
    return {
        recordType: kind,
        recordId,
        kindName: definition.name,
        label: found.label,
        detail: found.detail,
        assigneePartyId: found.assigneePartyId ?? null
    }
}

// The rule of recordOf for a record as read; serves: whether the user serves a customer.
function inScope(userScope, found, serves) {
    const owners = found.owners.filter(owner => owner !== undefined)
    return (
        (owners.length > 0 || found.shared || !userScope.ownerIds) &&
        owners.every(owner => owner && owns(userScope, owner)) &&
        found.customers.every(serves) &&
        // a case: in one of the user's queues, or assigned to them
        (found.queueId === undefined || caseVisible(userScope, found))
    )
}
// Those of the parties that are customers the user serves, by the rule of customerOf, read together.
function customersServed(userScope, partyIds) {
    const served = new Set()
    if (!partyIds.length) return served
    for (const row of customerFind(userScope).condition("partyId", "in", partyIds).selectField("partyId").list())
        served.add(row.partyId)
    // an internal organization is no customer
    for (const row of find("mantle.party.PartyRole", {roleTypeId: "OrgInternal"}).condition("partyId", "in", partyIds).list())
        served.delete(row.partyId)
    return served
}
// The cases of a page the user may work with, by the rule of recordOf, read together: one checked find of the cases, their
// parties, and one checked find of their customers.
function casesInScope(userScope, requestIds) {
    if (!requestIds.length) return new Set()
    const cases = Array.from(checkedFind("mantle.request.support.CaseRequest").condition("requestId", "in", requestIds).list())
    const parties = Array.from(
        find("mantle.request.RequestParty").condition("requestId", "in", requestIds).condition("roleTypeId", "in", ["Customer", "Assignee"])
            .orderBy("requestPartyId").list()
    ).filter(row => lib.active(row))
    const roleOf = (requestId, roleTypeId) =>
        parties.find(row => row.requestId === requestId && row.roleTypeId === roleTypeId)?.partyId || null
    const customerIds = Array.from(new Set(cases.map(row => roleOf(row.requestId, "Customer")).filter(Boolean)))
    const served = customersServed(userScope, customerIds)
    return new Set(
        cases
            .filter(row => {
                const customerPartyId = roleOf(row.requestId, "Customer")
                return inScope(
                    userScope,
                    {
                        owners: [row.organizationPartyId],
                        customers: customerPartyId ? [customerPartyId] : [],
                        queueId: row.requestCategoryId || null,
                        assigneePartyId: roleOf(row.requestId, "Assignee")
                    },
                    partyId => served.has(partyId)
                )
            })
            .map(row => row.requestId)
    )
}

// Whether the user may change a case they may see: an agent (caseEdit) the cases assigned to them or to no one, a service
// manager (caseManage) any. The one rule of every write path: CaseDetail's actions, the list's Change status and board move
// (check#Record with caseEdit) and the bulk actions (Cases.js applyBatch).
const caseEditable = (userScope, record) =>
    !!userScope.capabilities.caseEdit &&
    (!!userScope.capabilities.caseManage || !record.assigneePartyId || record.assigneePartyId === userScope.partyId)
function requireCaseEdit(userScope, requestId) {
    const record = recordOf(userScope, "case", requestId)
    if (!userScope.capabilities.caseEdit) denied("PERMISSION_DENIED", capabilityPermissions.caseEdit + " is required")
    if (!caseEditable(userScope, record))
        denied("CASE_NOT_YOURS", "Case " + requestId + " is another agent's; a service manager may change it")
    return record
}

// Whether the user sees a case they may work with by organization and customer: its queue is one of theirs (caseQueueIds), or it is
// assigned to them (a restricted queue's case only by its team, whoever it is assigned to).
function caseVisible(userScope, found) {
    if (found.queueId && caseQueueIds(userScope).includes(found.queueId)) return true
    const queue = found.queueId ? currentQueues().find(row => row.requestCategoryId === found.queueId) : null
    if (queue?.visibilityEnumId === "SqvRestricted") return false
    return !!userScope.partyId && found.assigneePartyId === userScope.partyId
}

// check#Record: a record a Customer Service screen or mount was given, refused unless the user may work with it and, when a
// capability is named, holds it.
function checkRecord(p) {
    const userScope = required()
    if (p.capability) {
        if (!Object.hasOwn(capabilityPermissions, p.capability))
            throw new Error("Unknown Customer Service capability " + p.capability)
        if (!userScope.capabilities[p.capability])
            denied("PERMISSION_DENIED", capabilityPermissions[p.capability] + " is required")
        // a case's change: the agent's own or an unassigned one, any for a service manager
        if (p.recordType === "case" && p.capability === "caseEdit") return requireCaseEdit(userScope, p.recordId)
    }
    return recordOf(userScope, p.recordType, p.recordId)
}

// The Customer Service screen of a record: its kind's destination, else Home's lookup of it.
function recordUrl(kind, recordId) {
    const destination = recordKinds[kind]?.destination
    if (destination) return "/qapps/CustomerService/" + destination + encodeURIComponent(recordId)
    return "/qapps/CustomerService/Home?lookupType=" + kind + "&lookupId=" + encodeURIComponent(recordId)
}
// The Customer Service link of a record the user may work with, else null (get#RecordLink).
function recordLink(kind, recordId) {
    try {
        const userScope = scope()
        if (!userScope.read) return null
        recordOf(userScope, kind, recordId)
        return recordUrl(kind, recordId)
    } catch (error) {
        if (lib.reasonCode(error) !== "RECORD_UNAVAILABLE")
            ec.logger.warn("Customer Service link of " + kind + " " + recordId + ": " + error.message)
        return null
    }
}
// Whether an order is a sales order (every part sold by an internal organization to an outside party), for get#RecordLink.
function isSalesOrder(orderId) {
    // Commons calls this before recordLink, outside the Customer Service root.
    if (!rootGrants().read) return false
    access.organizations()
    const order = checkedOne("mantle.order.OrderHeader", {orderId})
    if (!order || templatePurposes.includes(order.orderPurposeEnumId)) return false
    const parts = rows("mantle.order.OrderPart", {orderId})
    return parts.length > 0 && parts.every(part => isInternal(part.vendorPartyId) && !isInternal(part.customerPartyId))
}

// P3: the facilities that serve the user's customers (Products' SharedContext.js Customer Service branch has the rule).
const servingFacilities = userScope =>
    ec.resource
        .script("component://mr-boss/service/ironstone/products/SharedContext.js")
        .customerServiceFacilities(vendorIds(userScope))

// ===== palette =====
// The finds of the palette (design §1: permitted cases, customers, orders and RMAs): each kind by its id and names, ignoring
// case, limited in the query to the user's organizations or customer scope, and each row checked again by recordOf. P2 adds
// cases, P9 returns.
// a contact an employee keeps private finds them only for themselves and HR: matching adds the find's criteria to searchLimits'
const orderChanges = () => ec.resource.script("component://mr-mantle/service/mantle/order/OrderChanges.js")
const {searchLimits} = ec.resource.script("component://mr-mantle/service/mantle/party/PersonPrivacy.js")
const shownOnly = (query, matching) =>
    searchLimits(matching, "contactMechPurposeId").reduce((limited, limit) => limited.condition(limit), query)
const searchFinds = [
    {
        kind: "order",
        query: (userScope, condition) =>
            checkedFind("mantle.order.OrderHeaderAndPart")
                .condition("vendorPartyId", "in", vendorIds(userScope))
                .condition(condition(["orderId", "orderName", "externalId", "otherPartyOrderId"]))
                .selectField("orderId")
                .distinct(true)
                .orderBy("orderId"),
        idField: "orderId"
    },
    {
        kind: "customer",
        query: (userScope, condition) =>
            customerFind(userScope)
                .condition(condition(["partyId", "pseudoId", "organizationName", "firstName", "lastName"]))
                .selectField("partyId")
                .distinct(true)
                .orderBy("partyId"),
        idField: "partyId"
    },
    // P3: customers by email or phone (a contact mechanism's party; recordOf keeps the customers the user serves)
    {
        kind: "customer",
        query: (userScope, condition) =>
            shownOnly(checkedFind("mantle.party.contact.PartyContactMechInfo").condition(condition(["infoString"])), searched =>
                searched.condition(condition(["emailAddress"]))
            )
                .selectField("partyId")
                .distinct(true)
                .orderBy("partyId"),
        idField: "partyId"
    },
    {
        kind: "customer",
        query: (userScope, condition, text) => {
            // the number as typed (with its separators) or its digits alone
            const number = ec.entity.conditionFactory.makeCondition(
                [
                    ec.entity.conditionFactory.makeCondition("contactNumber", "contains", text),
                    ec.entity.conditionFactory.makeCondition(
                        "contactNumber",
                        "like",
                        "%" + (String(text).replace(/[^0-9]/g, "") || "_NA_") + "%"
                    )
                ],
                "or"
            )
            return shownOnly(checkedFind("mantle.party.contact.PartyContactMechTelecomNumber").condition(number), searched =>
                searched.condition(number)
            )
                .selectField("partyId")
                .distinct(true)
                .orderBy("partyId")
        },
        idField: "partyId",
        minimumDigits: 4
    },
    // P2: the cases of the user's queues and those assigned to them, by id or subject
    {
        kind: "case",
        query: (userScope, condition) => {
            const factory = ec.entity.conditionFactory
            const mine = userScope.partyId
                ? rows("mantle.request.RequestParty", {partyId: userScope.partyId, roleTypeId: "Assignee"})
                      .filter(row => lib.active(row))
                      .map(row => row.requestId)
                : []
            const scoped = [
                factory.makeCondition("requestCategoryId", "in", [...caseQueueIds(userScope), "_NA_"])
            ]
            if (mine.length) scoped.push(factory.makeCondition("requestId", "in", mine))
            return checkedFind("mantle.request.support.CaseRequest")
                .condition(factory.makeCondition(scoped, "or"))
                .condition(condition(["requestId", "requestName"]))
                .selectField("requestId")
                .orderBy("-requestDate")
        },
        idField: "requestId"
    },
    // P10: order changes by id, subject or order
    {
        kind: "orderChange",
        query: (userScope, condition) =>
            checkedFind("mantle.order.RequestAndOrderChange")
                .condition("requestTypeEnumId", "RqtOrderChange")
                .condition(condition(["requestId", "requestName", "orderId"]))
                .selectField("requestId")
                .orderBy("-requestDate"),
        idField: "requestId"
    },
    // P9: the customer returns of the user's organizations by id, RMA number or the customer's reference
    {
        kind: "return",
        query: (userScope, condition) =>
            checkedFind("mantle.order.return.ReturnHeader")
                .condition("vendorPartyId", "in", vendorIds(userScope))
                .condition(condition(["returnId", "displayId", "customerReference"]))
                .selectField("returnId")
                .orderBy("-entryDate"),
        idField: "returnId"
    }
]
function search(p) {
    const userScope = scope()
    if (!userScope.read || !String(p.text || "").trim()) return {rows: []}
    const text = String(p.text).trim()
    const limit = Math.max(1, Math.min(20, Number(p.limit || 5)))
    const factory = ec.entity.conditionFactory
    const condition = fields =>
        fields.includes("firstName")
            ? lib.nameCondition(fields, text)
            : factory.makeCondition(
                  fields.map(field => factory.makeCondition(field, "contains", text).ignoreCase()),
                  "or"
              )
    const found = new Map()
    for (const definition of searchFinds) {
        if (definition.minimumDigits && text.replace(/[^0-9]/g, "").length < definition.minimumDigits) continue
        let rowsFound = []
        try {
            rowsFound = Array.from(definition.query(userScope, condition, text).limit(limit).list())
        } catch (error) {
            ec.logger.error("Customer Service palette " + definition.kind + " search failed: " + error.message)
        }
        // each row on its own: one that fails or is out of scope is left out and the others still show
        for (const row of rowsFound) {
            const recordId = row[definition.idField]
            try {
                const record = recordOf(userScope, definition.kind, recordId)
                const url = recordUrl(definition.kind, recordId)
                if (!found.has(url))
                    found.set(url, {
                        title: (record.label && record.label !== recordId ? record.label + " · " : "") + recordId,
                        subtitle: [record.kindName, record.detail].filter(Boolean).join(" · "),
                        icon: recordKinds[definition.kind].icon,
                        url
                    })
            } catch (error) {
                if (lib.reasonCode(error) !== "RECORD_UNAVAILABLE")
                    ec.logger.error("Customer Service palette " + definition.kind + " " + recordId + ": " + error.message)
            }
        }
    }
    return {rows: Array.from(found.values()).slice(0, limit)}
}

// ===== choices =====
// Each Customer Service drop-down: its options for the user, the term and the selected value, with the selected value's
// label when it is in scope but not on the page. Later phases add sources (queues, teams, case types).
const choiceSources = {
    // the customers the user may serve (their organizations' and the shared ones)
    customers: (userScope, term, selected) => {
        let query = customerFind(userScope).selectField("partyId").distinct(true).orderBy("partyId").limit(choiceLimit)
        if (term)
            query = query.condition(lib.nameCondition(["partyId", "pseudoId", "organizationName", "firstName", "lastName"], term))
        const options = Array.from(query.list()).map(row => ({value: row.partyId, label: partyName(row.partyId)}))
        if (selected && !options.some(option => option.value === selected) && customerOf(userScope, selected))
            options.push({value: selected, label: partyName(selected)})
        return options
    },
    // P2: the service queues the user works (by name), the teams of their organizations, the agents of a queue's team
    // (or of the user's teams), the request types their organization service-enables, the case tags and a customer's contacts
    queues: (userScope, term, selected, p) => {
        const options = userScope.queueIds
            .map(requestCategoryId => ({value: requestCategoryId, label: queueName(requestCategoryId)}))
            .filter(option => !term || option.label.toLowerCase().includes(term.toLowerCase()) || option.value === term)
            .filter(option => !p.organizationPartyId || queueOwner(option.value) === p.organizationPartyId)
            .sort((a, b) => a.label.localeCompare(b.label))
        return options.slice(0, choiceLimit)
    },
    // the queues a part of a case goes to (SplitCase, a follow-up): every current one of the case's organization, one of the
    // user's, also a queue whose team they are not in (Mantle's split#Case and create#FollowUpCase take it)
    handoverQueues: (userScope, term, selected, p) => {
        if (!p.organizationPartyId || !vendorIds(userScope).includes(p.organizationPartyId)) return []
        return currentQueues()
            .filter(queue => queueOwner(queue.requestCategoryId) === p.organizationPartyId)
            .map(({requestCategoryId}) => ({value: requestCategoryId, label: queueName(requestCategoryId)}))
            .filter(option => !term || option.label.toLowerCase().includes(term.toLowerCase()) || option.value === term)
            .sort((a, b) => a.label.localeCompare(b.label))
            .slice(0, choiceLimit)
    },
    teams: (userScope, term, selected) => {
        const factory = ec.entity.conditionFactory
        let query = checkedFind("mantle.party.PartyDetailAndRole", {roleTypeId: "OrgTeam"}).selectField("partyId").limit(choiceLimit)
        query = query.condition("ownerPartyId", "in", vendorIds(userScope))
        if (term) query = query.condition(factory.makeCondition("organizationName", "contains", term).ignoreCase())
        const options = Array.from(query.list()).map(row => ({value: row.partyId, label: partyName(row.partyId)}))
        if (
            selected &&
            !options.some(option => option.value === selected) &&
            owns(userScope, checkedOne("mantle.party.Party", {partyId: selected})?.ownerPartyId)
        )
            options.push({value: selected, label: partyName(selected)})
        return options
    },
    // a queue of the user's only, and a selected agent labelled only when it is one of them (SEC-BAP-119)
    agents: (userScope, term, selected, p) => {
        if (p.queueId && !userScope.queueIds.includes(p.queueId)) return []
        const queue = p.queueId ? currentQueues().find(row => row.requestCategoryId === p.queueId) : null
        const teamIds = queue?.responsibleTeamPartyId ? [queue.responsibleTeamPartyId] : userScope.teamIds
        const ids = new Set()
        for (const teamId of teamIds)
            for (const row of rows("mantle.party.PartyRelationship", {
                toPartyId: teamId,
                relationshipTypeEnumId: "PrtServiceTeam"
            }))
                if (lib.active(row)) ids.add(row.fromPartyId)
        if (userScope.partyId && !queue) ids.add(userScope.partyId)
        const options = Array.from(ids)
            .map(partyId => ({value: partyId, label: partyName(partyId)}))
            .filter(option => !term || option.label.toLowerCase().includes(term.toLowerCase()) || option.value === term)
            .sort((a, b) => a.label.localeCompare(b.label))
            .slice(0, choiceLimit)
        if (selected && !options.some(option => option.value === selected) && ids.has(selected))
            options.push({value: selected, label: partyName(selected)})
        return options
    },
    caseTypes: (userScope, term, selected, p) => {
        // an organization of the user's only (SEC-BAP-119)
        if (p.organizationPartyId && !vendorIds(userScope).includes(p.organizationPartyId)) return []
        const organizationIds = p.organizationPartyId ? [p.organizationPartyId] : vendorIds(userScope)
        // of a queue, the types it takes (none named: every type)
        const queue = p.queueId ? currentQueues().find(row => row.requestCategoryId === p.queueId) : null
        if (p.queueId && !(queue && organizationIds.includes(queueOwner(p.queueId)))) return []
        const offered = String(queue?.offeredTypeEnumIds || "")
            .split(",")
            .map(id => id.trim())
            .filter(Boolean)
        const seen = new Map()
        for (const row of find("mantle.request.support.ServiceRequestType")
            .condition("organizationPartyId", "in", organizationIds)
            .condition("serviceEnabled", "Y")
            .condition(ec.entity.conditionFactory.makeCondition("fromDate", "is-not-null", null))
            .conditionDate("fromDate", "thruDate", ec.user.nowTimestamp)
            .list())
            if (!seen.has(row.requestTypeEnumId) && (!offered.length || offered.includes(row.requestTypeEnumId)))
                seen.set(row.requestTypeEnumId, row.customerLabel || enumText(row.requestTypeEnumId))
        return Array.from(seen.entries())
            .map(([value, label]) => ({value, label}))
            .filter(option => !term || option.label.toLowerCase().includes(term.toLowerCase()) || option.value === term)
            .sort((a, b) => a.label.localeCompare(b.label))
    },
    tags: (userScope, term, selected, p) => {
        const owners = vendorIds(userScope).filter(id => !p.organizationPartyId || p.organizationPartyId === id)
        return owners
            .flatMap(id =>
                recordTags.choices(id).map(row => ({
                    value: row.recordTagDefinitionId,
                    label: owners.length > 1 ? row.description + " (" + partyName(id) + ")" : row.description
                }))
            )
            .filter(option => !term || option.label.toLowerCase().includes(term.toLowerCase()) || option.value === term)
    },
    contacts: (userScope, term, selected, p) => {
        if (!p.customerPartyId || !customerOf(userScope, p.customerPartyId)) return []
        const ids = new Set(
            rows("mantle.party.PartyRelationship", {toPartyId: p.customerPartyId})
                .filter(row => lib.active(row))
                .map(row => row.fromPartyId)
                .filter(partyId => checkedOne("mantle.party.Party", {partyId})?.partyTypeEnumId === "PtyPerson")
        )
        return Array.from(ids)
            .map(partyId => ({value: partyId, label: partyName(partyId)}))
            .filter(option => !term || option.label.toLowerCase().includes(term.toLowerCase()) || option.value === term)
            .slice(0, choiceLimit)
    },
    // P3: the products a customer may be told about (the order lookup's product, the availability lookup): by id, name or
    // pseudo id, of the user's organizations or shared, not discontinued for sale
    products: (userScope, term, selected) => {
        const factory = ec.entity.conditionFactory
        let query = find("mantle.product.Product")
            .selectField("productId")
            .selectField("productName")
            .selectField("pseudoId")
            .orderBy("productName")
            .limit(choiceLimit)
        if (userScope.ownerIds)
            query = query.condition(
                ec.resource.script("component://mr-mantle/service/mantle/product/ProductReads.js").ofOwners(userScope.ownerIds)
            )
        if (term)
            query = query.condition(
                factory.makeCondition(
                    ["productId", "pseudoId", "productName"].map(field =>
                        factory.makeCondition(field, "contains", term).ignoreCase()
                    ),
                    "or"
                )
            )
        const label = row => [row.pseudoId || row.productId, row.productName].filter(Boolean).join(" · ")
        const options = Array.from(query.list()).map(row => ({value: row.productId, label: label(row)}))
        if (selected && !options.some(option => option.value === selected)) {
            const product = one("mantle.product.Product", {productId: selected})
            if (product && (!userScope.ownerIds || ["_NA_"].concat(userScope.ownerIds).includes(product.ownerPartyId || "_NA_")))
                options.push({value: selected, label: label(product)})
        }
        return options
    },
    // P3: the customer-serving facilities of the user's organizations (their stores' inventory facilities, else their
    // warehouses), for StockAtDate
    facilities: (userScope, term, selected) => {
        const ids = servingFacilities(userScope)
        const options = ids
            .map(facilityId => one("mantle.facility.Facility", {facilityId}))
            .filter(Boolean)
            .map(row => ({value: row.facilityId, label: row.facilityName || row.facilityId}))
            .filter(option => !term || option.label.toLowerCase().includes(term.toLowerCase()) || option.value === term)
            .sort((a, b) => a.label.localeCompare(b.label))
        return options.slice(0, choiceLimit)
    },
    // P3: the open cases of a customer the user sees (OrderDetail's Link to case), newest first
    customerCases: (userScope, term, selected, p) => {
        if (!p.customerPartyId || !customerOf(userScope, p.customerPartyId)) return []
        const requestIds = rows("mantle.request.RequestParty", {partyId: p.customerPartyId, roleTypeId: "Customer"})
            .filter(row => lib.active(row))
            .map(row => row.requestId)
        if (!requestIds.length) return []
        const cases = Array.from(checkedFind("mantle.request.support.CaseRequest")
            .condition("requestId", "in", requestIds)
            .condition("statusId", "in", ec.resource.script("component://mr-mantle/service/mantle/request/CaseStatuses.js").openStatuses)
            .condition(termCondition(term, ["requestId", "requestName"]))
            .orderBy("-requestDate")
            .limit(choiceLimit)
            .list())
        const inScope = casesInScope(userScope, cases.map(row => row.requestId))
        return cases
            .filter(row => inScope.has(row.requestId))
            .map(row => ({value: row.requestId, label: row.requestId + " · " + (row.requestName || "")}))
    },
    // the user's service organizations (internal organizations they belong to, or every one for the administrator)
    organizations: (userScope, term, selected) => {
        const ids = vendorIds(userScope)
        const options = ids
            .map(partyId => ({value: partyId, label: partyName(partyId)}))
            .filter(option => !term || option.label.toLowerCase().includes(term.toLowerCase()) || option.value === term)
            .sort((a, b) => a.label.localeCompare(b.label))
            .slice(0, choiceLimit)
        if (selected && !options.some(option => option.value === selected) && ids.includes(selected))
            options.push({value: selected, label: partyName(selected)})
        return options
    }
}
// P10: a customer's sales orders the user may work with, newest first, for a change asked from a case
choiceSources.customerOrders = (userScope, term, selected, p) => {
    if (!p.customerPartyId || !customerOf(userScope, p.customerPartyId)) return []
    const options = []
    for (const row of checkedFind("mantle.order.OrderHeaderAndPart")
        .condition("customerPartyId", p.customerPartyId)
        .condition("vendorPartyId", "in", vendorIds(userScope))
        .condition(termCondition(term, ["orderId", "orderName"]))
        .selectField("orderId,orderName,entryDate")
        .distinct(true)
        .orderBy("-entryDate,-orderId")
        .limit(choiceLimit)
        .list())
        options.push({value: row.orderId, label: row.orderId + (row.orderName ? " · " + row.orderName : "")})
    return options
}
// P10: an order's lines for a proposed change, after the order's check: each with its product and quantities in words. The lines the
// order works out itself (a promotion's, a store's shipping, tax) take none.
choiceSources.orderLines = (userScope, term, selected, p) => {
    if (!p.orderId) return []
    recordOf(userScope, "order", p.orderId)
    return rows("mantle.order.OrderItem", {orderId: p.orderId})
        .filter(row => row.productId && Number(String(row.quantity ?? 0)) > 0 && !orderChanges().workedOut(row))
        .sort((a, b) => String(a.orderItemSeqId).localeCompare(String(b.orderItemSeqId)))
        .map(row => {
            const product = one("mantle.product.Product", {productId: row.productId})
            return {
                value: row.orderItemSeqId,
                label: row.orderItemSeqId + " · " + (product?.productName || row.productId) + " · " + String(row.quantity)
            }
        })
        .filter(option => !term || option.label.toLowerCase().includes(term.toLowerCase()) || option.value === term)
}
// P10: the short picks of an order's open shipments, for a substitute
choiceSources.shortPicks = (userScope, term, selected, p) => {
    if (!p.orderId) return []
    recordOf(userScope, "order", p.orderId)
    const sources = rows("mantle.shipment.ShipmentItemSource", {orderId: p.orderId})
    const options = []
    for (const source of sources)
        for (const exception of rows("mantle.shipment.ShipmentPickException", {
            shipmentItemSourceId: source.shipmentItemSourceId
        }))
            options.push({
                value: exception.shipmentPickExceptionId,
                label:
                    "Line " +
                    source.orderItemSeqId +
                    " · " +
                    String(exception.quantityShort) +
                    " short on shipment " +
                    exception.shipmentId +
                    (exception.resolutionEnumId ? " · " + enumText(exception.resolutionEnumId) : "")
            })
    return options.filter(option => !term || option.label.toLowerCase().includes(term.toLowerCase()) || option.value === term)
}
// P10: the substitutes of an order line's product (current PatEquivalent and PatReplacement associations, Product360's)
choiceSources.substitutes = (userScope, term, selected, p) => {
    if (!p.orderId || !p.orderItemSeqId) return []
    recordOf(userScope, "order", p.orderId)
    const item = one("mantle.order.OrderItem", {orderId: p.orderId, orderItemSeqId: p.orderItemSeqId})
    if (!item?.productId) return []
    return rows("mantle.product.ProductAssoc", {productId: item.productId})
        .filter(row => ["PatEquivalent", "PatReplacement"].includes(row.productAssocTypeEnumId) && lib.active(row))
        .map(row => {
            const product = one("mantle.product.Product", {productId: row.toProductId})
            return {
                value: row.toProductId,
                label: (product?.productName || row.toProductId) + " · " + enumText(row.productAssocTypeEnumId)
            }
        })
        .filter(option => !term || option.label.toLowerCase().includes(term.toLowerCase()) || option.value === term)
}
// P6: the cases the user sees (their queues', and those assigned to them), open ones, by id or subject, for LogCall
choiceSources.cases = (userScope, term, selected) => {
    const factory = ec.entity.conditionFactory
    const seen = factory.makeCondition(
        [
            factory.makeCondition("requestCategoryId", "in", [...caseQueueIds(userScope), "_NONE_"]),
            factory.makeCondition("requestId", "in", assignedCaseIds(userScope))
        ],
        "or"
    )
    let query = checkedFind("mantle.request.Request")
        .condition(seen)
        .condition("statusId", "not-in", ["ReqCompleted", "ReqCancelled", "ReqDraft"])
        .orderBy("-requestDate")
        .limit(choiceLimit)
    if (term)
        query = query.condition(
            factory.makeCondition(
                ["requestId", "requestName"].map(field => factory.makeCondition(field, "contains", term).ignoreCase()),
                "or"
            )
        )
    const options = Array.from(query.list())
        .filter(row => !!checkedOne("mantle.request.support.CaseProfile", {requestId: row.requestId}))
        .map(row => ({value: row.requestId, label: row.requestId + " · " + (row.requestName || "")}))
    if (selected && !options.some(option => option.value === selected))
        try {
            recordOf(userScope, "case", selected)
            options.push({
                value: selected,
                label: selected + " · " + (checkedOne("mantle.request.Request", {requestId: selected})?.requestName || "")
            })
        } catch (error) {
            // a case the user does not see is not offered
        }
    return options
}
// P9: the return drop-downs: reasons and remedies (with the organization's customer labels), a customer's sales orders a
// return may come from (approved, sent or completed, newest first), the staff a return may be assigned to (the user's teams'
// members and the user), and the return policy conditions (the organization's stores, customer groups, categories, groups)
choiceSources.returnReasons = (userScope, term) =>
    rows("moqui.basic.Enumeration", {enumTypeId: "ReturnReason"})
        .sort((a, b) => (a.sequenceNum ?? 99) - (b.sequenceNum ?? 99))
        .map(row => ({value: row.enumId, label: String(row.description || row.enumId).replace(/^\d+ /, "")}))
        .filter(option => !term || option.label.toLowerCase().includes(term.toLowerCase()) || option.value === term)
choiceSources.returnResponses = () =>
    ["RrspCredit", "RrspRefund", "RrspReplace"].map(enumId => ({value: enumId, label: enumText(enumId)}))
choiceSources.returnOrders = (userScope, term, selected, p) => {
    if (!p.customerPartyId || !customerOf(userScope, p.customerPartyId)) return []
    const options = []
    for (const row of checkedFind("mantle.order.OrderHeaderAndPart")
        .condition("customerPartyId", p.customerPartyId)
        .condition("vendorPartyId", "in", vendorIds(userScope))
        .condition("partStatusId", "in", ["OrderApproved", "OrderSent", "OrderCompleted"])
        .condition(termCondition(term, ["orderId", "orderName"]))
        .selectField("orderId,orderName,placedDate")
        .orderBy("-placedDate")
        .limit(choiceLimit)
        .list())
        if (!options.some(option => option.value === row.orderId))
            options.push({value: row.orderId, label: row.orderId + (row.orderName ? " · " + row.orderName : "")})
    return options
}
choiceSources.returnAssignees = (userScope, term, selected, p = {}) => {
    const ids = new Set(userScope.partyId ? [userScope.partyId] : [])
    for (const teamId of userScope.teamIds)
        for (const row of rows("mantle.party.PartyRelationship", {toPartyId: teamId, relationshipTypeEnumId: "PrtServiceTeam"}))
            if (lib.active(row)) ids.add(row.fromPartyId)
    // who has the return at hand already, in the team still or not
    if (selected && p.returnId && !ids.has(selected)) {
        recordOf(userScope, "return", p.returnId)
        const isAssignee = rows("mantle.order.return.ReturnParty", {
            returnId: p.returnId,
            partyId: selected,
            roleTypeId: "Assignee"
        })
        if (isAssignee.some(row => lib.active(row))) ids.add(selected)
    }
    return Array.from(ids)
        .map(partyId => ({value: partyId, label: partyName(partyId)}))
        .filter(option => !term || option.label.toLowerCase().includes(term.toLowerCase()) || option.value === term)
        .sort((a, b) => a.label.localeCompare(b.label))
}
choiceSources.returnStores = (userScope, term, selected, p) =>
    rows("mantle.product.store.ProductStore", {organizationPartyId: p.organizationPartyId || "_NA_"})
        .filter(row => vendorIds(userScope).includes(row.organizationPartyId))
        .map(row => ({value: row.productStoreId, label: row.storeName || row.productStoreId}))
// the stores of the user's organizations (the order lookup's store), by name
choiceSources.orderStores = (userScope, term, selected, p = {}) => {
    const factory = ec.entity.conditionFactory
    const vendors = vendorIds(userScope).filter(id => !p.organizationPartyId || id === p.organizationPartyId)
    let query = find("mantle.product.store.ProductStore")
        .condition("organizationPartyId", "in", vendors)
        .selectField("productStoreId,storeName")
        .orderBy("storeName")
        .limit(choiceLimit)
    if (term)
        query = query.condition(
            factory.makeCondition(
                ["productStoreId", "storeName"].map(field => factory.makeCondition(field, "contains", term).ignoreCase()),
                "or"
            )
        )
    const label = row => row.storeName || row.productStoreId
    const options = Array.from(query.list()).map(row => ({value: row.productStoreId, label: label(row)}))
    // the selected store, outside the page, when it is one of the user's organizations'
    if (selected && !options.some(option => option.value === selected)) {
        const store = one("mantle.product.store.ProductStore", {productStoreId: selected})
        if (store && vendors.includes(store.organizationPartyId)) options.push({value: selected, label: label(store)})
    }
    return options
}
// What a new order asks for, under the names Sales' form (template/SalesOrders.xml NewSalesOrderForm) has: the customer, by email or
// phone too, one of their contacts, the seller's stores and the currency.
choiceSources.accounts = (userScope, term, selected) => {
    if (!term) return choiceSources.customers(userScope, term, selected)
    const {customers} = call("ironstone.customerservice.CaseServices.find#ServiceCustomers", {term})
    return Array.from(customers || []).map(row => ({
        value: row.partyId,
        label: [row.name, row.email, row.phone].filter(Boolean).join(" · ")
    }))
}
choiceSources.dealContacts = (userScope, term, selected, p) =>
    choiceSources.contacts(userScope, term, selected, {customerPartyId: p.accountPartyId || p.customerPartyId})
choiceSources.stores = choiceSources.orderStores
choiceSources.currencies = (userScope, term, selected) => {
    const label = row => row.uomId + " · " + (row.description || "")
    const query = find("moqui.basic.Uom", {uomTypeEnumId: "UT_CURRENCY_MEASURE"}).condition(
        termCondition(term, ["uomId", "description"])
    )
    const options = Array.from(query.orderBy("uomId").limit(choiceLimit).list()).map(row => ({
        value: row.uomId,
        label: label(row)
    }))
    if (selected && !options.some(option => option.value === selected)) {
        const uom = one("moqui.basic.Uom", {uomId: selected})
        if (uom?.uomTypeEnumId === "UT_CURRENCY_MEASURE") options.push({value: selected, label: label(uom)})
    }
    return options
}
choiceSources.returnCategories = (userScope, term) => {
    const factory = ec.entity.conditionFactory
    // the categories of the user's organizations, and those of none
    let query = find("mantle.product.category.ProductCategory").orderBy("categoryName").limit(choiceLimit)
    if (userScope.ownerIds)
        query = query.condition(
            factory.makeCondition(
                [
                    factory.makeCondition("ownerPartyId", "in", vendorIds(userScope).concat(["_NA_"])),
                    factory.makeCondition("ownerPartyId", "is-null", null)
                ],
                "or"
            )
        )
    if (term) query = query.condition(factory.makeCondition("categoryName", "contains", term).ignoreCase())
    return Array.from(query.list()).map(row => ({value: row.productCategoryId, label: row.categoryName || row.productCategoryId}))
}
choiceSources.returnCustomerGroups = () =>
    Array.from(find("mantle.party.PartyClassification").orderBy("description").limit(100).list()).map(row => ({
        value: row.partyClassificationId,
        label: row.description || row.partyClassificationId
    }))
choiceSources.returnFacilities = (userScope, term, selected, p) =>
    rows("mantle.facility.Facility", {ownerPartyId: p.organizationPartyId || "_NA_"})
        .filter(row => vendorIds(userScope).includes(row.ownerPartyId))
        .map(row => ({value: row.facilityId, label: row.facilityName || row.facilityId}))
// P11: a customer's delivered serials and lots (issued on the user's organizations' sales orders to them), newest first; the
// customer's service agreements with the user's organizations; and their invoices, for a warranty claim's evidence
choiceSources.customerAssets = (userScope, term, selected, p) => {
    if (!p.customerPartyId || !customerOf(userScope, p.customerPartyId)) return []
    // one find of the issuances on the user's organizations' sales orders to the customer, with the term on the serial and
    // lot, the order and the product's name; every order of the customer's, however many
    const issued = Array.from(
        find("mantle.product.issuance.AssetIssuanceAndOrderPart")
            .condition("customerPartyId", p.customerPartyId)
            .condition("vendorPartyId", "in", vendorIds(userScope))
            .condition("assetId", "is-not-null", null)
            .condition(
                ec.entity.conditionFactory.makeCondition(
                    [
                        ec.entity.conditionFactory.makeCondition("serialNumber", "is-not-null", null),
                        ec.entity.conditionFactory.makeCondition("lotId", "is-not-null", null)
                    ],
                    "or"
                )
            )
            .condition(termCondition(term, ["serialNumber", "lotId", "orderId", "productName"]))
            .selectField("assetId,serialNumber,lotId,productId,productName,orderId,issuedDate")
            .orderBy("-issuedDate")
            .limit(200)
            .list()
    )
    const options = []
    for (const issuance of issued) {
        if (options.some(option => option.value === issuance.assetId)) continue
        const label =
            (issuance.serialNumber ? "Serial " + issuance.serialNumber : "Lot " + issuance.lotId) +
            " · " +
            (issuance.productName || issuance.productId || "") +
            " · order " +
            issuance.orderId
        options.push({value: issuance.assetId, label})
        if (options.length >= choiceLimit) break
    }
    return options
}
choiceSources.serviceAgreements = (userScope, term, selected, p) => {
    if (!p.customerPartyId || !customerOf(userScope, p.customerPartyId)) return []
    return Array.from(
        find("mantle.party.agreement.Agreement", {agreementTypeEnumId: "AgrService", otherPartyId: p.customerPartyId})
            .condition("organizationPartyId", "in", vendorIds(userScope))
            .condition(termCondition(term, ["agreementId", "description"]))
            .orderBy("-fromDate")
            .limit(choiceLimit)
            .list()
    ).map(row => ({
        value: row.agreementId,
        label: row.agreementId + (row.description ? " · " + row.description : "") + " · " + statusText(row.statusId)
    }))
}
choiceSources.customerInvoices = (userScope, term, selected, p) => {
    if (!p.customerPartyId || !customerOf(userScope, p.customerPartyId)) return []
    return Array.from(
        checkedFind("mantle.account.invoice.InvoiceAndOrganization", {toPartyId: p.customerPartyId, direction: "receivable"})
            .condition("organizationPartyId", "in", vendorIds(userScope))
            .condition("fromPartyId", "in", vendorIds(userScope))
            .condition(termCondition(term, ["invoiceId", "description"]))
            .orderBy("-invoiceDate")
            .limit(choiceLimit)
            .list()
    ).map(row => ({value: row.invoiceId, label: "Invoice " + row.invoiceId + " · " + statusText(row.statusId)}))
}
// P14: the queues and teams a report may be filtered by: those the user reports on (Reporting.js reportQueues; a manager's,
// the queues of the teams they manage), of the organization chosen
const reporting = () => ec.resource.script("component://mr-boss/service/ironstone/customerservice/Reporting.js")
const reportQueueRows = (userScope, p) =>
    reporting().reportQueues(
        userScope,
        p.organizationPartyId && vendorIds(userScope).includes(p.organizationPartyId)
            ? [p.organizationPartyId]
            : vendorIds(userScope)
    )
choiceSources.reportQueues = (userScope, term, selected, p) =>
    reportQueueRows(userScope, p)
        .map(queue => ({value: queue.requestCategoryId, label: queueName(queue.requestCategoryId)}))
        .filter(option => !term || option.label.toLowerCase().includes(term.toLowerCase()) || option.value === term)
        .sort((a, b) => a.label.localeCompare(b.label))
        .slice(0, choiceLimit)
choiceSources.reportTeams = (userScope, term, selected, p) =>
    Array.from(
        new Set(
            reportQueueRows(userScope, p)
                .map(queue => queue.responsibleTeamPartyId)
                .filter(Boolean)
        )
    )
        .map(partyId => ({value: partyId, label: partyName(partyId)}))
        .filter(option => !term || option.label.toLowerCase().includes(term.toLowerCase()) || option.value === term)
        .sort((a, b) => a.label.localeCompare(b.label))
        .slice(0, choiceLimit)
const assignedCaseIds = userScope =>
    userScope.partyId
        ? rows("mantle.request.RequestParty", {partyId: userScope.partyId, roleTypeId: "Assignee"})
              .filter(row => lib.active(row))
              .map(row => row.requestId)
              .concat(["_NONE_"])
        : ["_NONE_"]
function choices(p) {
    const userScope = required()
    if (!Object.hasOwn(choiceSources, p.choice)) throw new Error("Unknown Customer Service choice " + p.choice)
    return {options: choiceSources[p.choice](userScope, String(p.term || "").trim(), p.selected || null, p)}
}

// check#CaseAccess: whether the user may open the case; asked outside Customer Service, of every user.
const caseAccess = p => ({mayOpen: recordLink("case", p.requestId) !== null})
const operations = {sharedContext, checkRecord, search, choices, caseAccess}
;({
    recordLink,
    isSalesOrder,
    // the scope for a phase's own module and the shared mounts' Customer Service branch: the user's scope, the same refusing
    // a user without Customer Service, the customer checks, a record's check and its Customer Service link
    scope,
    required,
    owns,
    shipmentSources,
    customerOf,
    customerFind,
    customersServed,
    recordOf,
    caseEditable,
    requireCaseEdit,
    recordUrl,
    // P2: the reads the case and settings modules share
    caseVisible,
    casesInScope,
    caseQueueIds,
    currentQueues,
    partyName,
    statusText,
    enumText,
    queueName,
    queueOwner,
    vendorIds,
    ofOrganizations,
    templatePurposes,
    // whether a kind has its Customer Service screen yet (get#RecordLink leaves a customer to Commons until it has)
    hasScreen: kind => !!recordKinds[kind]?.destination,
    // P3: the kind of a linked record's entity, and the shared reads of the customer and order modules
    kindOfEntity: entityName => entityKinds[entityName] || null,
    servingFacilities,
    hasRole,
    isInternal,
    execute: (op, parameters) => {
        if (!operations[op]) throw new Error("Unknown Customer Service operation " + op)
        return operations[op](parameters)
    }
})
