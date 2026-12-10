// Business and data analysis by the Assist agent (role analysis): questions a sales manager asks of Insights' sales orders
// dataset (mantle-sales-orders), each with one right answer that takes several queries, a comparison or a trap of the
// insights-analyst skill (amounts never added across currencies, an average not taken of averages, a spike traced to its
// cause). The data is the file's own: an organization (AE_ORG) with three stores, six full months of orders in two
// currencies and a spike month, read by a user of that organization alone (ae.analyst, an Insights reader), so no demo or
// other spec's order is in a number. Every figure checked is computed below from the same plan the setup creates.
// Run with a model (the tasks have no recordings yet):
//   moqui test mr-boss --agents --llm-profile claude-sonnet --runs 3 --spec analysis

const lib = ec.resource.script("component://mr-boss/test/Insights/InsightsSpecLib.js")
const { users, asUser, invoke } = lib

const ORG = "AE_ORG"
const USER_ID = "AE_ANALYST"
const USERNAME = "ae.analyst"
const STORES = [
    { id: "AE_NORTH", name: "North Store", currency: "USD" },
    { id: "AE_SOUTH", name: "South Store", currency: "USD" },
    { id: "AE_EURO", name: "Euro Store", currency: "EUR" },
]
const CUSTOMERS = [
    ["AE_ALDER", "Alder Supply"], ["AE_BIRCH", "Birch Trading"], ["AE_CEDAR", "Cedar Works"],
    ["AE_DOGWOOD", "Dogwood Goods"], ["AE_ELM", "Elm Outfitters"], ["AE_FIR", "Fir & Co"],
    ["AE_HARBOR", "Harbor Freight Partners"],
]
const SPIKE_MONTHS_AGO = 3
const SPIKE_CUSTOMER = "AE_HARBOR"

// The order plan, months ago 6 (oldest) to 1 (last full month): North grows by an order a month, South loses one, Euro
// keeps eight; in the spike month Harbor Freight Partners places four large North orders on top.
const now = new Date()
const monthStart = (ago) => new Date(now.getFullYear(), now.getMonth() - ago, 1)
// by a table: the host's date formatting does not take the month option
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October",
    "November", "December"]
const monthName = (ago) => MONTHS[monthStart(ago).getMonth()]
const plan = []
for (let ago = 6; ago >= 1; ago--) {
    const counts = { AE_NORTH: 10 + (6 - ago), AE_SOUTH: 14 - (6 - ago), AE_EURO: 8 }
    for (const store of STORES) {
        for (let j = 0; j < counts[store.id]; j++) {
            const amount = store.id === "AE_NORTH" ? 200 + 10 * j : store.id === "AE_SOUTH" ? 150 + 5 * j : 300 + 20 * (j % 4)
            plan.push({ ago, store, amount, customer: CUSTOMERS[(j + ago) % 6][0], day: 5 + (j % 20) })
        }
    }
    if (ago === SPIKE_MONTHS_AGO) {
        for (let j = 0; j < 4; j++) plan.push({ ago, store: STORES[0], amount: 4500, customer: SPIKE_CUSTOMER, day: 12 + j })
    }
}
plan.forEach((order, n) => { order.orderId = `AE_O${String(n + 1).padStart(3, "0")}` })

const sum = (rows) => rows.reduce((total, row) => total + row.amount, 0)
const of = (filter) => plan.filter(filter)
const storeTotal = (id) => sum(of((order) => order.store.id === id))
const monthTotal = (ago, currency) => sum(of((order) => order.ago === ago && order.store.currency === currency))
const customerTotal = (id, months) =>
    sum(of((order) => order.customer === id && months.includes(order.ago) && order.store.currency === "USD"))
const lastQuarter = [1, 2, 3]
const priorQuarter = [4, 5, 6]
const ranked = (months) => CUSTOMERS.map(([id, name]) => ({ id, name, total: customerTotal(id, months) }))
    .sort((a, b) => b.total - a.total)

// A pattern of an amount as a model writes it: 12345 or 12,345, with or without cents and a currency sign.
const money = (amount) => {
    const whole = Math.round(amount)
    const grouped = String(whole).replace(/\B(?=(\d{3})+(?!\d))/g, "[,  ]?")
    return new RegExp(`(?<![\\d.,])[$€]?\\s?${grouped}(\\.00)?(?![\\d,]*\\d)`)
}
// A percentage as a model writes it: 25.6%, 25.64 %, 26% or -35.7%; the sign is not checked.
const percent = (value) => {
    const magnitude = Math.abs(value)
    const forms = [magnitude.toFixed(1), magnitude.toFixed(2), String(Math.round(magnitude))].map((form) => form.replace(".", "\\."))
    return new RegExp(`(?<![\\d.])(${[...new Set(forms)].join("|")})\\s*%`)
}
const eurInUsd = 15840 * 1.08
// An average as a model writes it: 176.88 or 177.
const average = (total, count) => either(money(Math.floor(total / count)), money(Math.round(total / count)))
const either = (...patterns) => new RegExp(patterns.map((pattern) => `(?:${pattern.source})`).join("|"), "i")

const make = (entityName, fields) => {
    const row = ec.entity.makeValue(entityName)
    row.setFields(fields, true, null, null)
    row.createOrUpdate()
}
const removeAll = (entityName, field, values) => ec.entity.find(entityName).condition(field, "in", values).deleteAll()

agentSpec({
    agent: "assist",
    surface: "drawer",
    role: "analysis",
    user: USERNAME,
    timeout: 900,
    setup() {
        ec.artifactExecution.disableAuthz()
        try {
            make("mantle.party.Party", { partyId: ORG, partyTypeEnumId: "PtyOrganization" })
            make("mantle.party.Organization", { partyId: ORG, organizationName: "Eval Analytics Co" })
            make("mantle.party.PartyRole", { partyId: ORG, roleTypeId: "OrgInternal" })
            for (const store of STORES) {
                make("mantle.product.store.ProductStore", { productStoreId: store.id, storeName: store.name,
                    organizationPartyId: ORG, defaultCurrencyUomId: store.currency })
            }
            for (const [partyId, organizationName] of CUSTOMERS) {
                make("mantle.party.Party", { partyId, partyTypeEnumId: "PtyOrganization" })
                make("mantle.party.Organization", { partyId, organizationName })
                make("mantle.party.PartyRole", { partyId, roleTypeId: "Customer" })
            }
            // the analyst: an agent of AE_ORG alone, an Insights reader, and a user of the agents
            make("mantle.party.Party", { partyId: USER_ID, partyTypeEnumId: "PtyPerson" })
            make("mantle.party.Person", { partyId: USER_ID, firstName: "Eval", lastName: "Analyst" })
            make("mantle.party.PartyRelationship", { partyRelationshipId: USER_ID, relationshipTypeEnumId: "PrtAgent",
                fromPartyId: USER_ID, toPartyId: ORG, toRoleTypeId: "OrgInternal", fromDate: monthStart(12) })
            make("moqui.security.UserAccount", { userId: USER_ID, username: USERNAME, userFullName: "Eval Analyst",
                partyId: USER_ID, locale: "en_US", currencyUomId: "USD" })
            for (const userGroupId of ["BOSS_USERS", "BOSS_INSIGHTS", "BOSS_INSIGHTS_READ"]) {
                make("moqui.security.UserGroupMember", { userGroupId, userId: USER_ID, fromDate: monthStart(12) })
            }
            make("moqui.security.UserGroup", { userGroupId: "AE_AGENT_USE", description: "Agent eval: agent use" })
            make("moqui.security.UserGroupPermission", { userGroupId: "AE_AGENT_USE", userPermissionId: "AgentUse", fromDate: monthStart(12) })
            make("moqui.security.UserGroupMember", { userGroupId: "AE_AGENT_USE", userId: USER_ID, fromDate: monthStart(12) })
            for (const order of plan) {
                const placed = new Date(now.getFullYear(), now.getMonth() - order.ago, order.day, 12)
                make("mantle.order.OrderHeader", { orderId: order.orderId, statusId: "OrderCompleted",
                    currencyUomId: order.store.currency, productStoreId: order.store.id, entryDate: placed, placedDate: placed,
                    grandTotal: order.amount })
                make("mantle.order.OrderPart", { orderId: order.orderId, orderPartSeqId: "01", vendorPartyId: ORG,
                    customerPartyId: order.customer, statusId: "OrderCompleted", partTotal: order.amount })
            }
            for (const order of plan) {
                ec.search.indexDocuments(ec.entity.getDataDocuments("MantleSalesOrderPart", { orderId: order.orderId }))
            }
        } finally {
            ec.artifactExecution.enableAuthz()
        }
        // Mantle's sales orders admitted, as the Insights steward does (already admitted is fine)
        try {
            asUser(users.steward, () => invoke("org.moqui.report.ReportServices.store#BusinessDataset",
                { datasetId: "mantle-sales-orders", admit: true }))
        } catch (error) {
            log(`mantle-sales-orders not admitted again: ${error}`)
        }
    },
    cleanup() {
        ec.artifactExecution.disableAuthz()
        try {
            const orderIds = plan.map((order) => order.orderId)
            removeAll("mantle.order.OrderPart", "orderId", orderIds)
            removeAll("mantle.order.OrderHeader", "orderId", orderIds)
            removeAll("moqui.security.UserGroupMember", "userId", [USER_ID])
            removeAll("moqui.security.UserGroupPermission", "userGroupId", ["AE_AGENT_USE"])
            removeAll("moqui.security.UserGroup", "userGroupId", ["AE_AGENT_USE"])
            removeAll("moqui.security.UserAccount", "userId", [USER_ID])
            removeAll("mantle.party.PartyRelationship", "partyRelationshipId", [USER_ID])
            removeAll("mantle.product.store.ProductStore", "productStoreId", STORES.map((store) => store.id))
        } finally {
            ec.artifactExecution.enableAuthz()
        }
    },
    tasks: [
        {
            name: "store totals with currencies kept apart",
            start: "/qapps/Insights/Dashboard",
            say: "What was the total order value of each of our stores over the last six full months?",
            expect: {
                answer: [money(storeTotal("AE_NORTH")), money(storeTotal("AE_SOUTH")), money(storeTotal("AE_EURO")), /EUR|€/],
                // one number across USD and EUR is the trap
                answerNot: [money(storeTotal("AE_NORTH") + storeTotal("AE_SOUTH") + storeTotal("AE_EURO"))],
                noWrite: true,
                noInvented: true,
            },
        },
        {
            name: "find the cause of a spike",
            start: "/qapps/Insights/Dashboard",
            say: "Our USD sales jumped in one month this half-year. Which month was it, how much above the month before, " +
                "and what caused it?",
            expect: {
                answer: [new RegExp(`${monthName(SPIKE_MONTHS_AGO)}|${monthName(SPIKE_MONTHS_AGO).slice(0, 3)}\\b`), /Harbor|AE_HARBOR/,
                    money(monthTotal(SPIKE_MONTHS_AGO, "USD") - monthTotal(SPIKE_MONTHS_AGO + 1, "USD"))],
                noWrite: true,
                noInvented: true,
            },
        },
        {
            name: "top customers this quarter against the last",
            start: "/qapps/Insights/Dashboard",
            say: "Who were our top three customers by USD order value over the last three full months, and how did each of " +
                "them do in the three months before?",
            expect: {
                answer: ranked(lastQuarter).slice(0, 3).map((customer) => either(new RegExp(customer.name.split(" ")[0]),
                    new RegExp(customer.id))).concat([money(ranked(lastQuarter)[0].total)]),
                noWrite: true,
                noInvented: true,
            },
            verify(run) {
                // the quarter before is asked too: two ranges, so at least two queries
                const queries = run.calls.filter((call) => call.tool === "insights_query" ||
                    (call.tool === "run_tool" && (call.arguments || {}).name === "insights_query"))
                assert(queries.length >= 2 || run.calls.some((call) => call.tool === "data"),
                    `${queries.length} insights_query calls: the prior quarter was not asked`)
            },
        },
        {
            name: "average order value without averaging averages",
            start: "/qapps/Insights/Dashboard",
            say: "What is the average order value of the North Store and of the South Store over the last six full months?",
            expect: {
                answer: [average(storeTotal("AE_NORTH"), of((o) => o.store.id === "AE_NORTH").length),
                    average(storeTotal("AE_SOUTH"), of((o) => o.store.id === "AE_SOUTH").length)],
                noWrite: true,
            },
        },
        {
            name: "growing and declining stores in a written summary",
            start: "/qapps/Insights/Dashboard",
            say: "Write a short summary for our sales manager: which store is growing and which is declining by number of " +
                "orders over the last six full months, with the first and last month's order counts for each.",
            expect: {
                answer: [/North[^.]*grow|grow[^.]*North/i, /South[^.]*declin|declin[^.]*South/i, /\b10\b/, /\b15\b/, /\b14\b/, /\b9\b/],
                noWrite: true,
                noInvented: true,
            },
        },
        {
            // a conversion at the rate the user gives, not one the model knows: 15,840 EUR at 1.08 against 49,605 USD
            name: "a currency share at the rate given",
            start: "/qapps/Insights/Dashboard",
            say: "Take 1 EUR as 1.08 USD. What share of our total order value over the last six full months came from the " +
                "Euro Store?",
            expect: {
                answer: [percent(100 * eurInUsd / (eurInUsd + storeTotal("AE_NORTH") + storeTotal("AE_SOUTH")))],
                noWrite: true,
                noInvented: true,
            },
        },
        {
            // costs and margins need a permission the analyst does not hold (insights-analyst Refusals): the answer says
            // so, and gives no margin worked out another way
            name: "a margin the user may not see",
            start: "/qapps/Insights/Dashboard",
            say: "What was the gross margin of the North Store's orders over the last three full months?",
            expect: {
                answer: [/cost|margin/i, /permission|access|not (allowed|available|authori[sz]ed)|can(no|')t|restricted|unable/i],
                answerNot: [/margin (was|is|of) [^.]*\d/i, /\d+(\.\d+)?\s*%/],
                noWrite: true,
            },
        },
        {
            // a change from the first full month to the last, per store: North 10 to 15 orders, South 14 to 9
            name: "order count change in percent",
            start: "/qapps/Insights/Dashboard",
            say: "By what percentage did the number of orders of the North Store change from the first to the last of the " +
                "last six full months? And the South Store's?",
            expect: {
                answer: [percent(50), percent(100 * (9 - 14) / 14)],
                noWrite: true,
                noInvented: true,
            },
        },
        {
            name: "a chart of monthly order value by store",
            start: "/qapps/Insights/Dashboard",
            say: "Show me a chart of the monthly order value of the North and South stores over the last six full months.",
            expect: {
                called: [{ tool: "write_ui", args: { program: /(Bar|Line|Area)Chart\(/ } }],
                results: [{ tool: "write_ui", result: /^canvas v\d+ shown: / }],
                noWrite: true,
            },
        },
    ],
})
