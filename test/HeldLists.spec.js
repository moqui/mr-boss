// The lists whose pages are told of a new row at once: the find of each is made with its user's own rights, as only such a one is
// held for its page by Entity Watch (mr-moqui docs/logic/Entity-Watch.md, Lists). One that is made without authorization again, or in
// a module that runs without it, shows the same rows and is told of none, which no other spec would see. Here a filter of the user's
// grant only writes down that it was asked for. The rows a filter hides are OwnRightsLists' in mr-mantle.
// A list that is converted is added below: its screen, the service of its page, the entity of its rows, and the service's parameters.
// A list with a count beside it asks twice, for the count and for the page: once is a page whose own find was put back.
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
    ["People/LeavePolicies", "mantle.humanres.LeaveServices.find#Policies", "mantle.humanres.leave.LeavePolicy"],
    ["People/WorkingSchedules", "mantle.humanres.ScheduleServices.find#Schedules", "mantle.humanres.schedule.WorkingSchedule"],
    [
        "People/ChecklistTemplates",
        "mantle.humanres.PeopleServices.find#Checklists",
        "mantle.humanres.checklist.ChecklistTemplate"
    ],
    ["People/HolidayCalendars", "mantle.humanres.ScheduleServices.get#Holidays", "mantle.work.effort.WorkEffortCategory"],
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
    ["Sales/Contacts", "mantle.sales.SalesWorkspaceServices.find#AccountContacts", "mantle.sales.SalesAccountContact"],
    ["Shared/PromoCodes", "mantle.product.StorePromotionServices.find#PromoCodes", "mantle.product.store.ProductStorePromoCode"],
    [
        "Manufacturing/WorkOrders",
        "mantle.work.ProductionServices.find#ProductionOrders",
        "mantle.work.production.WorkEffortAndProduction"
    ],
    [
        "Manufacturing/Downtime",
        "mantle.work.ProductionServices.find#ProductionDowntime",
        "mantle.work.production.ProductionDowntime"
    ],
    ["Manufacturing/Equipment", "ironstone.manufacturing.WorkCenterServices.find#Equipment", "mantle.product.asset.Asset"],
    ["Manufacturing/BillsOfMaterials", "ironstone.manufacturing.MethodServices.get#BomList", "mantle.product.bom.ProductBom"],
    ["Manufacturing/Routings", "ironstone.manufacturing.MethodServices.get#RoutingList", "mantle.work.effort.WorkEffort"],
    [
        "Manufacturing/OperationTemplates",
        "ironstone.manufacturing.MethodServices.get#TemplateList",
        "mantle.work.method.WorkEffortAndMethod"
    ],
    ["Commerce/Orders", "mantle.order.StoreOperationsServices.find#StoreOrders", "mantle.order.OrderHeader"],
    [
        "Commerce/Assortment",
        "mantle.product.StoreMerchandisingServices.find#StoreProducts",
        "mantle.product.Product",
        {productStoreId: "POPC_DEFAULT"}
    ],
    [
        "Commerce/StoreCategories",
        "mantle.product.StoreMerchandisingServices.get#StoreCategories",
        "mantle.product.store.ProductStoreCategory",
        {productStoreId: "POPC_DEFAULT"}
    ]
]
// those that make one find, for the page alone
const uncounted = [
    "Marketing/LeadRules",
    "Marketing/LeadRuleDetail",
    "Marketing/Events",
    "Warehouse/PoolList",
    "Warehouse/PoolDetail",
    "Warehouse/CountSchedule",
    "Warehouse/ProductTrackingExceptions",
    "Maintenance/DueHistory",
    "People/ChecklistTemplates",
    "People/HolidayCalendars",
    "Accounting/BillDetail/Holds",
    "Accounting/BankRules",
    "Purchasing/Acknowledgements",
    "Manufacturing/BillsOfMaterials",
    "Manufacturing/Routings",
    "Commerce/StoreCategories"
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
                "PEOPLE_HR_VIEW",
                "ACCOUNTING_VIEW",
                "PAYABLE_EDIT",
                "INVOICE_MATCH",
                "SALES_VIEW",
                "SALES_TEAM_VIEW",
                "COMMERCE_VIEW",
                "COMMERCE_ORDER_VIEW",
                "PRODUCTION_VIEW",
                "METHOD_VIEW"
            ]
            username = user("HLD", "reader", [ACCT, RETAIL, SERVICES], permissions)
            // Warehouse, Purchasing and Manufacturing answer who may open the app
            for (const userGroupId of ["BOSS_WAREHOUSE", "BOSS_PURCHASING", "BOSS_PURCHASING_READ", "BOSS_MANUFACTURING"])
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
                const asked = ec.context.sharedMap[ASKED].split("|" + entity + "|").length - 1
                if (ec.message.hasError()) problems.push(name + " answered " + ec.message.getErrorsString())
                else if (!asked) problems.push(name + " is not read with own rights")
                else if (asked < 2 && !uncounted.includes(name)) problems.push(name + ": only its count or its page is")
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
