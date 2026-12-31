// The lists whose pages are told of a new row at once: the find of each is made with its user's own rights, as only such a one is
// held for its page by Entity Watch (mr-moqui docs/logic/Entity-Watch.md, Lists). One that is made without authorization again, or in
// a module that runs without it, shows the same rows and is told of none, which no other spec would see. Here a filter of the user's
// grant only writes down that it was asked for. The rows a filter hides are OwnRightsLists' in mr-mantle.
// A list that is converted is added below: its screen, the service of its page, the entity of its rows, and the service's parameters.
// Run: ./moq test mr-boss --spec HeldLists
const {make, system, user} = ec.resource.script("component://mr-mantle/test/marketing/MarketingSpecLib.js")
const {services, granted} = ec.resource.script("component://mr-mantle/test/ServiceGrants.js")
const ACCT = "BOSS_ACCT_ORG",
    RETAIL = "ORG_ZIZI_RETAIL",
    SERVICES = "ORG_ZIZI_SERVICES"
const accounting = {organizationPartyId: ACCT}
const records = kind => ({kind, organizationPartyId: ACCT})
const lists = [
    ["Marketing/Campaigns", "mantle.marketing.CampaignServices.find#Campaigns", "mantle.marketing.campaign.MarketingCampaign"],
    ["Marketing/Sends", "mantle.marketing.CampaignSendServices.find#Sends", "mantle.marketing.campaign.CampaignSend"],
    [
        "Marketing/Automations",
        "mantle.marketing.AutomationServices.find#Automations",
        "mantle.marketing.automation.MarketingAutomation"
    ],
    [
        "Marketing/Content",
        "mantle.marketing.MarketingContentServices.find#CampaignContent",
        "mantle.marketing.campaign.CampaignContent"
    ],
    ["Marketing/TrackingLinks", "mantle.marketing.TrackingServices.find#TrackingLinks", "mantle.marketing.tracking.TrackingCode"],
    ["Marketing/LeadRules", "mantle.marketing.MarketingFormServices.find#LeadRules", "mantle.marketing.lead.MarketingLeadRule"],
    [
        "Marketing/LeadRuleDetail",
        "mantle.marketing.MarketingFormServices.get#LeadRule",
        "mantle.marketing.lead.MarketingLeadCapture",
        {leadRuleId: "BOSS_MKT_LRULE_QUOTE"}
    ],
    ["Marketing/Events", "mantle.work.EventRegistrationServices.find#Events", "mantle.work.registration.RegistrationEvent"],
    ["Warehouse/PoolList", "ironstone.warehouse.PolicyServices.get#Pools", "mantle.product.asset.AssetPool"],
    [
        "Warehouse/PoolDetail",
        "ironstone.warehouse.PolicyServices.get#PoolDetail",
        "mantle.product.asset.AssetPoolParty",
        {assetPoolId: "HLD_POOL"}
    ],
    ["Warehouse/CountSchedule", "ironstone.warehouse.CountServices.get#CountSchedules", "mantle.facility.CountSchedule"],
    [
        "Warehouse/ProductTrackingExceptions",
        "ironstone.warehouse.PolicyServices.get#TrackingExceptions",
        "mantle.facility.WarehousePolicy"
    ],
    [
        "Maintenance/Equipment",
        "mantle.product.MaintenanceResourceServices.find#MaintenanceEquipment",
        "mantle.product.asset.Asset"
    ],
    [
        "Maintenance/Downtime",
        "mantle.work.ResourceBookingServices.find#ResourceUnavailability",
        "mantle.work.effort.ResourceUnavailability"
    ],
    [
        "Maintenance/Plans",
        "mantle.work.MaintenancePlanServices.find#MaintenanceSchedules",
        "mantle.work.maintenance.MaintenanceSchedule"
    ],
    [
        "Maintenance/DueHistory",
        "mantle.work.MaintenancePlanServices.find#MaintenanceOccurrences",
        "mantle.work.maintenance.MaintenanceOccurrence",
        {maintenanceScheduleId: "BOSS_MNT_PLAN_FILTER"}
    ],
    [
        "Accounting/BillDetail/Holds",
        "mantle.account.InvoiceServices.get#InvoiceHolds",
        "mantle.account.invoice.InvoiceHold",
        {organizationPartyId: ACCT, invoiceId: "BOSS_ACCT_BILL_HELD"}
    ],
    [
        "Accounting/LegacyMatches",
        "mantle.account.InvoiceMatchServices.preview#LegacyMatches",
        "mantle.account.invoice.InvoiceAndOrganization",
        accounting
    ],
    [
        "Accounting/Payments",
        "mantle.account.PaymentServices.find#Payments",
        "mantle.account.payment.PaymentLifecycleBalance",
        accounting
    ],
    [
        "Accounting/PaymentRuns",
        "ironstone.accounting.PaymentRunServices.find#Runs",
        "mantle.account.payment.PaymentRun",
        accounting
    ],
    [
        "Accounting/RecurringInvoices",
        "ironstone.accounting.RecurringServices.find#Schedules",
        "mantle.account.invoice.InvoiceSchedule",
        accounting
    ],
    ["Accounting/FixedAssets", "ironstone.accounting.AssetBookServices.find#Assets", "mantle.product.asset.Asset", accounting],
    ["Accounting/BankRules", "ironstone.accounting.BankServices.find#Rules", "mantle.account.method.BankMatchRule", accounting],
    ["Accounting/Budgets", "ironstone.accounting.BudgetServices.find#Budgets", "mantle.other.budget.Budget", accounting],
    [
        "Accounting/JournalEntries",
        "mantle.ledger.AccountingServices.find#Records",
        "mantle.ledger.transaction.AcctgTrans",
        records("journals")
    ],
    [
        "Accounting/TransactionEntries",
        "mantle.ledger.AccountingServices.find#Records",
        "mantle.ledger.transaction.AcctgTransAndEntry",
        records("entries")
    ],
    [
        "Accounting/JournalBatches",
        "mantle.ledger.AccountingServices.find#Records",
        "mantle.ledger.transaction.GlJournal",
        records("batches")
    ],
    [
        "Purchasing/Acknowledgements",
        "ironstone.purchasing.OrderServices.find#Acknowledgements",
        "mantle.order.OrderHeaderAndPart"
    ],
    ["Purchasing/SupplierList", "ironstone.purchasing.SupplierServices.find#Suppliers", "mantle.party.PartyDetailAndRole"],
    [
        "Purchasing/SupplierReturns, PurchasingReturns",
        "ironstone.purchasing.ReturnServices.find#SupplierReturns",
        "mantle.order.return.ReturnHeader"
    ],
    ["Sales/Agreements", "mantle.party.SalesAgreementServices.find#SalesAgreements", "mantle.party.agreement.Agreement"],
    ["Sales/Accounts", "mantle.sales.SalesWorkspaceServices.find#Accounts", "mantle.party.PartyDetailAndRole"],
    ["Sales/Contacts", "mantle.sales.SalesWorkspaceServices.find#AccountContacts", "mantle.sales.SalesAccountContact"]
]
const FILTERS = "HLD_FILTERS",
    ASKED = "HLD_ASKED"
let username

spec({
    setupSpec() {
        system(() => {
            const permissions = [
                "MARKETING_VIEW",
                "MARKETING_CONTENT_EDIT",
                "MARKETING_SEND_EDIT",
                "MAINTENANCE_VIEW",
                "MAINTENANCE_RESOURCE_VIEW",
                "ACCOUNTING_VIEW",
                "PAYABLE_EDIT",
                "INVOICE_MATCH",
                "SALES_VIEW",
                "SALES_TEAM_VIEW"
            ]
            username = user("HLD", "reader", [ACCT, RETAIL, SERVICES], permissions)
            // Warehouse and Purchasing answer who may open the app
            for (const userGroupId of ["BOSS_WAREHOUSE", "BOSS_PURCHASING", "BOSS_PURCHASING_READ"])
                make("moqui.security.UserGroupMember", {userId: username, userGroupId, fromDate: 0})
            make("mantle.product.asset.AssetPool", {assetPoolId: "HLD_POOL", ownerPartyId: RETAIL, description: "Held lists"})
            make("moqui.security.EntityFilterSet", {entityFilterSetId: FILTERS, description: "Writes down what is asked for"})
            for (const entityName of new Set(lists.map(([, , entity]) => entity)))
                make("moqui.security.EntityFilter", {
                    entityFilterSetId: FILTERS,
                    entityFilterId: "HLD_" + entityName.split(".").pop(),
                    entityName,
                    filterMap: `(ec.context.sharedMap.${ASKED} += '|${entityName}|', {})`
                })
            services(username, Array.from(new Set(lists.map(([, service]) => service))), [FILTERS])
        })
    }
})

feature("each of the lists is read with its user's own rights, so its page is held and told of a new row", {
    when() {
        const problems = []
        for (const [name, service, entity, parameters] of lists) {
            ec.context.sharedMap[ASKED] = ""
            ec.message.pushErrors()
            try {
                granted(username, () =>
                    ec.service
                        .sync()
                        .name(service)
                        .parameters(parameters || {})
                        .call()
                )
                if (ec.message.hasError()) problems.push(name + " answered " + ec.message.getErrorsString())
                else if (!ec.context.sharedMap[ASKED].includes("|" + entity + "|"))
                    problems.push(name + " is not read with own rights")
            } catch (error) {
                problems.push(name + " answered " + (error.message || error))
            } finally {
                ec.message.clearErrors()
                ec.message.popErrors()
            }
        }
        delete ec.context.sharedMap[ASKED]
        return {problems}
    },
    then({problems}) {
        problems == []
    }
})
