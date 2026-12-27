// Customer Service access (impl-customer-service §2, §4, P1): who may open Customer Service, the menu, providers and launcher
// per group, Home's one render (qvt), the capabilities from the Mantle permissions (own and borrowed) and the area
// authorizations, the organization and customer scope, the record check against another organization's and forged ids, a
// capability on a record, record links, the areas a group guards, and the paths around the Mantle services that no Customer
// Service group reaches: the Mantle REST order and return paths and the raw request, order and return mutators. One feature
// per rule, each case of it a line of its problems, with artifact authorization enabled. The Mantle services' own permission
// checks are Mantle's. The access and isolation walk is the acceptance CustomerServiceFoundationWalk. Each later phase's
// record rules (cases, service levels, knowledge, templates, routing, assignment and saved replies, merge and split, order
// changes, returns, warranty, feedback, reports, support invitations) are CustomerServiceRecordAccess's (split from this spec in
// Sales follow-up 4, to stay under 15 s on a loaded run); the two share CustomerServiceSpecLib and no state. A later phase adds
// its quick creates, Today sources and notification topics to the menu feature's rows here, and a case for a record's access
// rule in CustomerServiceRecordAccess.
// Run: ./moq test mr-boss --spec CustomerService/CustomerServiceAccess
const lib = ec.resource.script("component://mr-boss/test/CustomerService/CustomerServiceSpecLib.js")
const {ids, users, asUser, system, refusal, invoke, shell} = lib
const access = "ironstone.customerservice.AccessServices."
// a refusal of a user without Customer Service: the service is not authorized for them, or it refuses them
const refused = message => /CUSTOMER_SERVICE_UNAVAILABLE|is not authorized/.test(message)
const values = result => Array.from(result.options || []).map(row => row.value)

spec({
    cleanupSpec() {
        ec.message.clearErrors()
        login("john.doe")
        ec.artifactExecution.enableAuthz()
    }
})

// A screen render's refusal as the user, nothing of its content: "" when it opens, else its status and errors, which for a
// refusal name the authorization
function screenRefusal(user, path) {
    const rendered = asUser(user, () => lib.page(path, {}, "html"))
    return rendered.status === 200 && rendered.errors.length === 0 ? "" : rendered.status + " " + rendered.errors.join(" | ")
}
const unauthorized = message => /^40[13] |is not authorized/.test(message)

feature("a Customer Service user gets the context; another app's user and a Projects client contact are refused it and the app", {
    when() {
        const problems = []
        const context = user => asUser(user, () => refusal(access + "get#SharedContext", {}))
        for (const user of [users.read, users.agent, users.knowledge, users.admin, users.services]) {
            const message = context(user)
            if (message !== "") problems.push(`${user} is refused the context: ${message}`)
        }
        for (const user of ["warehouse.read", "finance.read", "purchasing.read", "sheldon.acme"]) {
            const message = context(user)
            if (!refused(message)) problems.push(`${user} gets the context: ${message || "accepted"}`)
        }
        const otherRoot = asUser(users.read, () => refusal(access + "get#SharedContext", {appRoot: "Warehouse"}))
        if (!otherRoot.includes("CUSTOMER_SERVICE_CONTEXT")) problems.push(`another root's context is given: ${otherRoot}`)
        for (const user of ["warehouse.read", "sheldon.acme"]) {
            const home = screenRefusal(user, "Home")
            if (!unauthorized(home)) problems.push(`${user} opens Home: ${home || "opened"}`)
        }
        return {problems}
    },
    then({problems}) {
        problems.join("\n") == ""
    }
})

// the menu of design §1; Home, Cases, Customers, Orders, Availability and Knowledge open to every Customer Service user, the
// others by group (BOSS_CS_<Area>)
const order = ["Home", "Cases", "Customers", "Orders", "Returns", "Approvals", "Availability", "Knowledge", "Reports", "Settings"]
const open = ["Home", "Cases", "Customers", "Orders", "Availability", "Knowledge"]
const menuOf = extra => order.filter(name => open.includes(name) || extra.includes(name))

// quick create offers a case to the groups that enter cases (NewCase, BOSS_CS_NEW_CASE; P2); P9 adds Request return
feature("the Customer Service menu and providers follow each group's areas; the launcher shows it to its users only", {
    when() {
        const rows = [
            {user: users.read, extra: [], quick: []},
            {user: users.agent, extra: ["Returns", "Reports"], quick: ["customerServiceCase", "customerServiceReturn"]},
            {
                user: users.manager,
                extra: ["Returns", "Approvals", "Reports", "Settings"],
                quick: ["customerServiceCase", "customerServiceReturn"]
            },
            {user: users.orderDesk, extra: [], quick: ["customerServiceCase"]},
            // P9: Request return for the Returns area's groups
            {user: users.returns, extra: ["Returns", "Approvals", "Reports"], quick: ["customerServiceReturn"]},
            {user: users.knowledge, extra: [], quick: []},
            {user: users.admin, extra: order, quick: ["customerServiceCase", "customerServiceReturn"]}
        ]
        const problems = []
        for (const {user, extra, quick} of rows) {
            const found = shell(user)
            const quickKinds = (found.providers?.quickCreate || []).map(item => item.kind)
            if (found.status != 200) problems.push(`${user}'s menu: ${found.status}`)
            if (JSON.stringify(found.names) !== JSON.stringify(menuOf(extra)))
                problems.push(`${user}'s menu is ${found.names}, not ${menuOf(extra)}`)
            if (JSON.stringify(quickKinds) !== JSON.stringify(quick))
                problems.push(`${user} is offered quick create ${quickKinds}, not ${quick}`)
            const topics = (found.providers?.notificationTopics || []).map(item => item.topic || item)
            if (
                quick.length &&
                !["SupportCaseAssigned", "SupportCaseCustomerReply", "OrderChangeApproval", "ReturnExceptionApproval"].every(
                    topic => topics.includes(topic)
                )
            )
                problems.push(`${user} lacks the case topics: ${JSON.stringify(topics)}`)
            if (!(found.providers?.paletteSources || []).some(source => source.group === "CustomerService"))
                problems.push(`${user} has no Customer Service palette source`)
            if (!(found.providers?.keymaps || []).some(keymap => keymap.scope === "customerservice"))
                problems.push(`${user} has no customerservice key scope`)
        }
        // the launcher: the reader has Customer Service and no other business app; the agent who borrows Warehouse's receive
        // and inspect groups has no Warehouse launcher; another app's user has no Customer Service
        const readerApps = shell(users.read).apps
        if (!readerApps.includes("CustomerService")) problems.push(`the reader's launcher has no Customer Service: ${readerApps}`)
        const business = ["Products", "Accounting", "Manufacturing", "Warehouse", "Projects", "Sales", "Purchasing"]
        const otherApps = readerApps.filter(app => business.includes(app))
        if (otherApps.length) problems.push(`the reader's launcher has ${otherApps}`)
        if (shell(users.agentWarehouse).apps.includes("Warehouse")) problems.push("the borrowing agent has Warehouse")
        if (shell("warehouse.read").apps.includes("CustomerService")) problems.push("warehouse.read has Customer Service")
        return {problems}
    },
    then({problems}) {
        problems.join("\n") == ""
    }
})

feature("Home counts the agent's open cases, shows every measure with its period, My cases and the lookup of the order", {
    when() {
        return asUser(users.agent, () => lib.page("Home", {lookupType: "order", lookupId: ids.deliveredOrderId}))
    },
    then({status, errors, output}) {
        status == 200
        errors == []
        output.includes("SLA compliance")
        output.includes("CSAT")
        // P13: CSAT is measured (the demo's answered feedback), the last measure that was not configured
        !output.includes("Not configured")
        output.includes("Service health,")
        output.includes("Sales order " + ids.deliveredOrderId)
        output.includes("Thermostat and filters")
        output.includes("My cases")
        output.includes(ids.thermostatCaseId)
        output.includes("Team queues")
    }
})

const capabilityNames = [
    "caseEdit",
    "caseManage",
    "policyEdit",
    "knowledgeEdit",
    "contactInvite",
    "orderChangeRequest",
    "orderChangeApprove",
    "orderChangeApply",
    "orderHoldRelease",
    "orderEdit",
    "returnAuthorize",
    "returnExceptionApprove",
    "returnPolicyEdit",
    "warrantyApprove",
    "creditRead",
    "receive",
    "inspect",
    "dispose",
    "invoiceCredit",
    "paymentRefund",
    "returnCredit",
    "returns",
    "approvals",
    "reports",
    "settings"
]
const agent = ["caseEdit", "orderChangeRequest", "creditRead", "returns", "reports"]
const authorizer = ["returnAuthorize", "returns", "approvals", "reports"]
const capabilityUsers = [
    {user: users.read, granted: []},
    {user: users.agent, granted: agent},
    {
        user: users.manager,
        granted: [
            "caseEdit",
            "caseManage",
            "contactInvite",
            "orderChangeApprove",
            "returnExceptionApprove",
            "warrantyApprove"
        ].concat(["returns", "approvals", "reports", "settings"])
    },
    {user: users.orderDesk, granted: ["caseEdit", "orderChangeRequest", "orderChangeApply", "orderHoldRelease", "orderEdit"]},
    {user: users.returns, granted: authorizer},
    {user: users.knowledge, granted: ["knowledgeEdit"]},
    // the borrowed groups: Warehouse's receive and inspect (W), Accounting's receivables (F), which reads credit too
    {user: users.agentWarehouse, granted: agent.concat(["receive", "inspect"])},
    {user: users.returnsReceivables, granted: authorizer.concat(["creditRead", "invoiceCredit"])}
]
feature("each group holds exactly the capabilities of its permissions and areas, the administrator every Customer Service one", {
    when() {
        const problems = []
        for (const {user, granted} of capabilityUsers) {
            const capabilities = asUser(user, () => invoke(access + "get#SharedContext", {}).capabilities)
            const held = capabilityNames.filter(name => capabilities[name])
            const expected = capabilityNames.filter(name => granted.includes(name))
            if (JSON.stringify(held) !== JSON.stringify(expected)) problems.push(`${user} holds ${held}, not ${expected}`)
            if (capabilities.read !== true) problems.push(`${user} does not read`)
        }
        const admin = asUser(users.admin, () => invoke(access + "get#SharedContext", {}))
        const borrowed = ["receive", "inspect", "dispose", "invoiceCredit", "paymentRefund", "returnCredit"]
        const missing = capabilityNames.filter(name => !borrowed.includes(name)).filter(name => !admin.capabilities[name])
        if (missing.length) problems.push(`the administrator lacks ${missing}`)
        const extra = borrowed.filter(name => admin.capabilities[name])
        if (extra.length) problems.push(`the administrator borrows ${extra}`)
        // With no active organization the administrator sees both organizations' team queues.
        // Privacy is still restricted to its team, of which this administrator is a member.
        if (!admin.allOrganizations) problems.push("the administrator lacks access to all organizations")
        const adminQueues = Array.from(admin.queueIds)
            .filter(id => String(id).startsWith("BOSS_CS_Q_"))
            .sort()
            .join()
        if (adminQueues !== [ids.privacyQueueId, ids.supportQueueId, ids.otherQueueId].sort().join())
            problems.push(`the administrator's queues: ${adminQueues}`)
        return {problems}
    },
    then({problems}) {
        problems.join("\n") == ""
    }
})

feature("the drop-downs and palette follow organization membership and the administrator grant", {
    when() {
        const problems = []
        const choices = (user, choice, extra = {}) =>
            asUser(user, () => values(invoke(access + "get#Choices", Object.assign({choice}, extra))))
        const retail = choices(users.read, "customers", {term: "joe"})
        for (const partyId of [ids.customerId, ids.companyCustomerId])
            if (!retail.includes(partyId)) problems.push(`the reader is not offered ${partyId}: ${retail}`)
        // the first and the last name typed together
        const named = choices(users.read, "customers", {term: "Joe Public"})
        if (!named.includes(ids.customerId)) problems.push(`the reader does not find Joe Public by the whole name: ${named}`)
        const services = choices(users.services, "customers", {term: "customer"})
        if (!services.includes(ids.otherCustomerId)) problems.push(`the other organization's customers: ${services}`)
        if (choices(users.read, "customers", {term: "customer"}).includes(ids.otherCustomerId))
            problems.push("the reader is offered the other organization's customer")
        // ORG_ACME's owner is the Party default, shared (_NA_), so every organization serves it
        for (const user of [users.read, users.services])
            if (!choices(user, "customers", {term: "Another"}).includes(ids.sharedCustomerId))
                problems.push(`${user} is not offered the shared customer`)
        // the products of the reader's organization, and those with no owner
        const product = (productId, ownerPartyId) =>
            system(() =>
                call("create#mantle.product.Product", {
                    productId,
                    productName: "Zchoice " + productId,
                    productTypeEnumId: "PtAsset",
                    ownerPartyId
                })
            )
        product("BOSS_CS_SPEC_NONE")
        product("BOSS_CS_SPEC_OTHER", ids.otherOrganizationId)
        const products = choices(users.read, "products", {term: "Zchoice"}).join()
        if (products !== "BOSS_CS_SPEC_NONE") problems.push(`the reader's products: ${products}`)
        // a selected value outside the page: Retail's customer for its user, not for the other organization's
        const selected = user => choices(user, "customers", {term: "zzz-none", selected: ids.customerId})
        if (!selected(users.read).includes(ids.customerId)) problems.push("the reader's selected customer is left out")
        if (selected(users.services).includes(ids.customerId)) problems.push("the other organization gets the selected customer")
        if (!choices(users.admin, "customers", {term: "customer"}).includes(ids.otherCustomerId))
            problems.push("the administrator lacks the other organization's customer")
        if (!choices(users.admin, "customers", {term: "joe"}).includes(ids.customerId))
            problems.push("the administrator lacks Retail's customer")
        if (
            !asUser(users.admin, () => invoke(access + "search#Records", {text: "boss_cs_so", limit: 20}).rows).some(row =>
                row.url.includes(ids.otherOrderId)
            )
        )
            problems.push("the administrator's palette lacks the other organization's order")
        // a page asks for its current value's label with the value as the term
        const byValue = choices(users.read, "organizations", {term: ids.organizationId})
        if (String(byValue) !== ids.organizationId) problems.push(`an organization by its value: ${byValue}`)
        const organizations = choices(users.read, "organizations", {})
        if (!organizations.includes(ids.organizationId) || organizations.includes(ids.otherOrganizationId))
            problems.push(`the reader's organizations: ${organizations}`)
        // SEC-BAP-119: another organization's case types, a selected party who is no agent, are not named
        if (choices(users.read, "caseTypes", {organizationPartyId: ids.otherOrganizationId}).length)
            problems.push("the reader is offered the other organization's case types")
        if (!choices(users.read, "caseTypes", {organizationPartyId: ids.organizationId}).length)
            problems.push("the reader is offered no case type of Retail")
        if (choices(users.read, "agents", {term: "zzz-none", selected: ids.otherCustomerId}).includes(ids.otherCustomerId))
            problems.push("the reader's agents name a party who is no agent")
        const unknown = asUser(users.read, () => refusal(access + "get#Choices", {choice: "everything"}))
        if (!unknown.includes("Unknown Customer Service choice")) problems.push(`an unknown choice: ${unknown || "accepted"}`)
        // the palette: the reader's sales orders and customers, nothing of the other organization's, no purchase order
        const search = (user, text) =>
            asUser(user, () => invoke(access + "search#Records", {text, limit: 20}).rows.map(row => row.url))
        const orders = search(users.read, "boss_cs_so")
        for (const orderId of [ids.deliveredOrderId, ids.pickOrderId, ids.packedOrderId])
            if (!orders.some(url => url.endsWith("OrderDetail?orderId=" + orderId)))
                problems.push(`the reader's palette misses ${orderId}: ${orders}`)
        if (orders.some(url => url.includes(ids.otherOrderId))) problems.push("the reader's palette has the other order")
        if (search(users.read, "boss_pur_po").length) problems.push("the reader's palette has a purchase order")
        if (!search(users.read, "public").some(url => url.endsWith("Customer360/ServiceOverview?customerPartyId=" + ids.customerId)))
            problems.push("the reader's palette has no Joe Q Public")
        // P3: a customer by email and by phone
        if (!search(users.read, "joe@public.com").some(url => url.endsWith("Customer360/ServiceOverview?customerPartyId=" + ids.customerId)))
            problems.push("the reader's palette does not find Joe Q Public by email")
        if (!search(users.read, "234-5678").some(url => url.endsWith("Customer360/ServiceOverview?customerPartyId=" + ids.customerId)))
            problems.push("the reader's palette does not find Joe Q Public by phone")
        const servicesOrders = search(users.services, "boss_cs_so")
        if (
            !servicesOrders.some(url => url.includes(ids.otherOrderId)) ||
            servicesOrders.some(url => url.includes(ids.deliveredOrderId))
        )
            problems.push(`the other organization's palette: ${servicesOrders}`)
        return {problems}
    },
    then({problems}) {
        problems.join("\n") == ""
    }
})

// each record type: a record of Retail's and ones it does not reach (another organization's, unowned, a purchase order)
const records = [
    {recordType: "order", own: ids.deliveredOrderId, others: [ids.otherOrderId, ids.purchaseOrderId]},
    {recordType: "customer", own: ids.customerId, others: [ids.otherCustomerId, ids.organizationId]},
    {recordType: "customer", own: ids.sharedCustomerId, others: []}
]
feature("another organization's or a forged record is refused like a missing one; a capability on a record is its permission's", {
    when() {
        const problems = []
        const check = (recordType, recordId, capability) => refusal(access + "check#Record", {recordType, recordId, capability})
        asUser(users.read, () => {
            for (const {recordType, own, others} of records) {
                const ownMessage = check(recordType, own)
                if (ownMessage !== "") problems.push(`the reader is refused its ${recordType} ${own}: ${ownMessage}`)
                for (const recordId of others.concat(["BOSS_CS_FORGED"])) {
                    const message = check(recordType, recordId)
                    if (!message.includes("RECORD_UNAVAILABLE"))
                        problems.push(`the reader reaches ${recordType} ${recordId}: ${message || "accepted"}`)
                }
            }
            const unknown = check("everything", ids.deliveredOrderId)
            if (!unknown.includes("RECORD_UNAVAILABLE")) problems.push(`an unknown record type: ${unknown}`)
        })
        asUser(users.services, () => {
            const own = check("order", ids.otherOrderId)
            if (own !== "") problems.push(`services is refused its own order: ${own}`)
            const retail = check("order", ids.deliveredOrderId)
            if (!retail.includes("RECORD_UNAVAILABLE")) problems.push(`services reaches Retail's order: ${retail || "accepted"}`)
        })
        // a capability on the same record: the holder passes, the user without its permission is refused
        for (const [capability, holder, without] of [
            ["orderChangeApply", users.orderDesk, users.agent],
            ["returnAuthorize", users.returns, users.manager],
            ["receive", users.agentWarehouse, users.agent]
        ]) {
            const held = asUser(holder, () => check("order", ids.deliveredOrderId, capability))
            if (held !== "") problems.push(`${holder} is refused ${capability}: ${held}`)
            const refusedMessage = asUser(without, () => check("order", ids.deliveredOrderId, capability))
            if (!refusedMessage.includes("PERMISSION_DENIED"))
                problems.push(`${without} is not refused ${capability}: ${refusedMessage || "accepted"}`)
        }
        const unknownCapability = asUser(users.agent, () => check("order", ids.deliveredOrderId, "everything"))
        if (!unknownCapability.includes("Unknown Customer Service capability"))
            problems.push(`an unknown capability: ${unknownCapability || "accepted"}`)
        return {problems}
    },
    then({problems}) {
        problems.join("\n") == ""
    }
})

feature(
    "a sales order's and a customer's record links open OrderDetail and Customer360 for Customer Service users only (F77); purchase orders keep theirs",
    {
        when() {
            const link = (user, recordEntityName, id, enabled = true) =>
                asUser(
                    user,
                    () => invoke("ironstone.commons.PaletteServices.get#RecordLink", {recordEntityName, id}).url || null,
                    enabled
                )
            const order = "mantle.order.OrderHeader"
            return {
                own: link(users.read, order, ids.deliveredOrderId),
                other: link(users.read, order, ids.otherOrderId),
                services: link(users.services, order, ids.otherOrderId),
                // another app's user: with authorization disabled the service itself answers no link
                warehouse: link("warehouse.read", order, ids.deliveredOrderId, false),
                // a purchase order stays Purchasing's
                purchase: link("purchasing.read", order, ids.purchaseOrderId),
                // P3: a customer the reader serves opens Customer360 here (F77)
                customer: link(users.read, "mantle.party.Party", ids.customerId),
                // another app's user keeps the customer's Commons contact
                commonsCustomer: link("warehouse.read", "mantle.party.Party", ids.customerId, false)
            }
        },
        then({own, other, services, warehouse, purchase, customer, commonsCustomer}) {
            own == "/qapps/CustomerService/Orders/OrderDetail?orderId=" + ids.deliveredOrderId
            other == null
            services == "/qapps/CustomerService/Orders/OrderDetail?orderId=" + ids.otherOrderId
            warehouse == null
            String(purchase).startsWith("/qapps/Purchasing/")
            // on its ServiceOverview tab, which the shell's walk of Customer360 alone did not choose (CS-UI-003)
            customer == "/qapps/CustomerService/Customers/Customer360/ServiceOverview?customerPartyId=" + ids.customerId
            commonsCustomer == "/qapps/Commons/Contacts/ContactDetail?partyId=" + ids.customerId
        }
    }
)

// P3: a shipment and an invoice are the user's organization's of a customer they serve, a contact a served customer's or its
// contact's; the confirmation resend is a case editor's on the order
feature("a shipment, an invoice and a contact are the user's organization's customers'; the resend is a case editor's", {
    when() {
        const problems = []
        const first = (entity, field) =>
            system(
                () => ec.entity.find(entity).condition("orderId", ids.deliveredOrderId).disableAuthz().list()[0]?.[field] || null
            )
        const shipmentId = first("mantle.shipment.ShipmentItemSource", "shipmentId")
        const invoiceId = first("mantle.order.OrderItemBilling", "invoiceId")
        const check = (user, recordType, recordId, capability) =>
            asUser(user, () => refusal(access + "check#Record", {recordType, recordId, capability}))
        for (const [recordType, recordId] of [
            ["shipment", shipmentId],
            ["invoice", invoiceId]
        ]) {
            const own = check(users.read, recordType, recordId)
            if (own !== "") problems.push(`the reader is refused its ${recordType} ${recordId}: ${own}`)
            for (const [user, id] of [
                [users.services, recordId],
                [users.read, "BOSS_CS_FORGED"]
            ]) {
                const message = check(user, recordType, id)
                if (!message.includes("RECORD_UNAVAILABLE"))
                    problems.push(`${user} reaches ${recordType} ${id}: ${message || "accepted"}`)
            }
        }
        const contact = (user, partyId) =>
            asUser(user, () => refusal("ironstone.customerservice.CustomerServices.check#ServiceContact", {partyId}))
        if (contact(users.read, ids.customerId) !== "") problems.push("the reader is refused its customer's contact record")
        for (const partyId of [ids.otherCustomerId, "BOSS_CS_AGENT"]) {
            const message = contact(users.read, partyId)
            if (!message.includes("RECORD_UNAVAILABLE"))
                problems.push(`the reader opens contact ${partyId}: ${message || "accepted"}`)
        }
        const holder = check(users.agent, "order", ids.deliveredOrderId, "caseEdit")
        if (holder !== "") problems.push(`the agent may not resend: ${holder}`)
        const reader = check(users.read, "order", ids.deliveredOrderId, "caseEdit")
        if (!reader.includes("PERMISSION_DENIED")) problems.push(`the reader may resend: ${reader || "accepted"}`)
        return {problems, shipmentId, invoiceId}
    },
    then({problems, shipmentId, invoiceId}) {
        shipmentId != null
        invoiceId != null
        problems.join("\n") == ""
    }
})

feature("the areas a group guards refuse a Customer Service user without it; no group reaches the Mantle REST or raw mutators", {
    when() {
        const problems = []
        for (const [user, path] of [
            [users.read, "Returns"],
            [users.agent, "Approvals"],
            [users.agent, "Settings"],
            [users.agent, "Settings/AssignmentRules"]
        ]) {
            const got = screenRefusal(user, path)
            if (!unauthorized(got) || !got.includes("AT_XML_SCREEN [")) problems.push(`${user} ${path}: ${got || "opened"}`)
        }
        const opened = screenRefusal(users.read, "Customers")
        if (opened !== "") problems.push(`the reader is refused Customers: ${opened}`)
        // P5: SavedReplies, the one Settings page an agent opens (their own replies, F-P5-2)
        const replies = screenRefusal(users.agent, "Settings/SavedReplies")
        if (replies !== "") problems.push(`the agent is refused SavedReplies: ${replies}`)
        for (const user of [users.agent, users.orderDesk, users.returns, users.admin])
            asUser(user, () => {
                for (const [path, method] of [
                    ["s1/mantle/orders", "get"],
                    ["s1/mantle/orders/" + ids.pickOrderId, "patch"],
                    ["s1/mantle/returns", "post"]
                ]) {
                    const rendered = ec.screen
                        .makeTest()
                        .rootScreen("component://webroot/screen/webroot/rest.xml")
                        .render(path, {customerPartyId: ids.customerId, vendorPartyId: ids.organizationId}, method)
                    if (![401, 403].includes(rendered.status)) problems.push(`${user} ${path} ${method}: ${rendered.status}`)
                    ec.message.clearErrors()
                }
                for (const [service, parameters] of [
                    ["mantle.order.OrderServices.cancel#OrderItem", {orderId: ids.pickOrderId, orderItemSeqId: "01"}],
                    ["mantle.order.ReturnServices.create#ReturnFromOrder", {orderId: ids.deliveredOrderId, orderPartSeqId: "01"}],
                    ["update#mantle.request.Request", {requestId: "BOSS_DEMO_PREQ_ACME1", statusId: "ReqCancelled"}]
                ]) {
                    const message = refusal(service, parameters)
                    if (!message.includes("is not authorized")) problems.push(`${user} ${service}: ${message || "accepted"}`)
                }
            })
        const status = system(
            () => ec.entity.find("mantle.order.OrderHeader").condition("orderId", ids.pickOrderId).one().statusId
        )
        if (status !== "OrderApproved") problems.push(`the order awaiting pick is ${status}`)
        return {problems}
    },
    then({problems}) {
        problems.join("\n") == ""
    }
})
