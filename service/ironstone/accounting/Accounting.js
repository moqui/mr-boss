// App routing and shell shapes. Native services remain the finance authority.
const lib = ec.resource.script("component://mr-boss/service/ironstone/accounting/AccountingLib.js")
const banking = ec.resource.script("component://mr-boss/service/ironstone/accounting/Banking.js")
const collections = ec.resource.script("component://mr-boss/service/ironstone/accounting/Collections.js")
const policy = lib.policy
const appAccess = ec.resource.script("component://mr-boss/service/ironstone/shared/AppAccess.js")

// The list and detail screen of each record kind, under the app root.
const listPaths = {
    invoices: "Receivables/Invoices",
    bills: "Payables/Bills",
    payments: "Payments/Payments",
    accounts: "GeneralLedger/ChartOfAccounts",
    journals: "GeneralLedger/JournalEntries"
}
const detailPaths = {
    invoices: "Receivables/InvoiceDetail",
    bills: "Payables/BillDetail",
    payments: "Payments/PaymentDetail",
    accounts: "GeneralLedger/AccountDetail",
    journals: "GeneralLedger/JournalEntryDetail"
}
const choiceLimit = 30

function recordUrl(kind, recordId) {
    return "/qapps/Accounting/" + detailPaths[kind] + "?recordId=" + encodeURIComponent(recordId)
}

// The Accounting detail URL of a record the user may read, else null. An invoice opens as a bill when the user reads it
// from the payable side.
function recordLink(kind, recordId) {
    if (!policy.capabilities().read) return null
    for (const candidate of kind === "invoices" ? ["invoices", "bills"] : [kind]) {
        try {
            if (policy.query({kind: candidate, recordId}).q.count()) return recordUrl(candidate, recordId)
        } catch (error) {
            ec.logger.debug("Accounting " + candidate + " link unavailable: " + error.message)
        }
    }
    return null
}

function access(parameters) {
    const scope = lib.access(parameters)
    const linkPaths = [
        ...Object.values(listPaths),
        ...Object.values(detailPaths),
        "Home",
        "Receivables/Customer360",
        "Payables/Supplier360",
        "QuickCreate/NewBill",
        "Payables/ExpensePosting",
        "Payables/PayablesWorkbench",
        "Payables/SettlementReview",
        "Payables/PaymentRuns",
        "Payables/PaymentRunDetail",
        "Payables/LegacyMatches",
        "Settings/MatchPolicies",
        "Records/OrderDetail",
        "Records/ShipmentDetail",
        "Records/ReturnDetail",
        "Records/Product360",
        "Inventory/InventoryValuation",
        "Inventory/ProductionCostClose",
        "Settings/CostingPolicies",
        "Payables/LandedCosts",
        "Reports/StockTransactions",
        "Approvals",
        "Receivables/BillingQueue",
        "Receivables/Statements",
        "Receivables/StatementPrint",
        "Receivables/InvoiceBatch",
        "Receivables/InvoicePrint",
        "Payables/BillPrint",
        "Receivables/ReceivablesWorkbench",
        "Receivables/Collections",
        "Receivables/Dunning",
        "Receivables/RecurringInvoices",
        "Reports/Aging",
        "Settings/CollectionPolicies",
        "Payments/GatewayTransactions",
        "Payments/PaymentPrint",
        ...banking.linkPaths,
        "Reports/TrialBalance",
        "Reports/GeneralLedger",
        "Reports/InvoiceReconciliation",
        "PeriodClose/Periods",
        "PeriodClose/PeriodCloseDetail",
        "PeriodClose/PeriodRuns",
        "Tax/TaxAuthorities",
        "Tax/TaxRates",
        "Tax/TaxStatements",
        "Tax/TaxStatementDetail",
        "FixedAssets/FixedAssets",
        "FixedAssets/EquipmentDetail",
        "FixedAssets/AssetClasses",
        "FixedAssets/DepreciationRunDetail",
        "Budgets/Budgets",
        "Budgets/BudgetDetail",
        "Budgets/BudgetControls",
        "Reports/BudgetVariance",
        "Reports/Reports",
        "Reports/PartnerLedger",
        "Reports/BalanceSheet",
        "Reports/IncomeStatement",
        "Reports/CashFlow",
        "Reports/RetainedEarnings",
        "Reports/FinancialRatios",
        "Reports/AccountBalance",
        "Reports/PostedSummary",
        "Reports/OrganizationBalances",
        "Payments/OrganizationSettlement",
        "Reports/SalesAnalysis",
        "GeneralLedger/JournalBatches"
    ]
    return Object.assign(scope, {
        appRoot: "Accounting",
        linkBase: "//Accounting",
        webBase: "/qapps/Accounting",
        sharedLinks: Object.fromEntries(linkPaths.map(path => [path, "//Accounting/" + path]))
    })
}

// A read that fails is named as unavailable; the others still show.
const probe = policy.probe

function search(parameters) {
    access(parameters)
    const rows = []
    const limit = Math.max(1, Math.min(20, Number(parameters.limit || 5)))
    for (const kind of Object.keys(listPaths)) {
        try {
            const found = policy.query({kind, text: parameters.text, organizationPartyId: parameters.organizationPartyId})
            for (const record of Array.from(found.q.limit(limit).list())) {
                const recordId = record[found.kind[1]]
                rows.push({
                    title: record.accountName || record.description || String(recordId),
                    subtitle: kind,
                    icon: "sym_o_account_balance",
                    url: recordUrl(kind, recordId)
                })
            }
        } catch (error) {
            ec.logger.warn("Accounting palette " + kind + ": " + error.message)
        }
    }
    return {rows: rows.slice(0, limit)}
}

// Choices: each source finds the authorized rows, searches its fields ignoring case in the query, and labels a row.

function matching(query, fields, term) {
    if (!term) return query
    const conditions = ec.entity.conditionFactory
    const any = fields.map(field => conditions.makeCondition(field, "contains", term).ignoreCase())
    return query.condition(conditions.makeCondition(any, "or"))
}
function accountLabel(row) {
    return (row.accountCode || row.glAccountId) + " — " + row.accountName
}
function recordLabel(row, idField) {
    return row.glJournalName || row.templateName || row.periodName || row.description || row.changeReason || row[idField]
}
function entitySource(entity, idField, labelField, scoped = query => query) {
    return {
        find: parameters => scoped(policy.find(entity), parameters).orderBy(labelField),
        fields: [idField, labelField],
        value: row => row[idField],
        label: row => row[labelField] || row[idField]
    }
}
function ownedBy(chain) {
    return (query, parameters) => {
        const organizationPartyId = policy.organization(parameters).organizationPartyId
        if (!chain) return query.condition("ownerPartyId", organizationPartyId)
        // a product's or a category's: those of no owner are everyone's
        const {ofOwners} = ec.resource.script("component://mr-mantle/service/mantle/product/ProductReads.js")
        return query.condition(ofOwners(policy.organizationChain(organizationPartyId)))
    }
}
function recordSource(kind, conditions = {}, statusIds = null) {
    const idField = policy.kinds[kind][1]
    const query = (parameters, term, recordId = null) => {
        let found = policy
            .query({kind, organizationPartyId: parameters.organizationPartyId, text: term, recordId})
            .q.condition(conditions)
        if (statusIds) found = found.condition("statusId", "in", statusIds)
        return found
    }
    return {
        // The search text goes through the policy's query, which matches each kind's own names.
        find: (parameters, term) => query(parameters, term),
        searchedByPolicy: true,
        value: row => row[idField],
        label: row => recordLabel(row, idField),
        selected: (parameters, id) => query(parameters, null, id).one()
    }
}
function uomSource(uomTypeEnumId) {
    return {
        find: () => policy.find("moqui.basic.Uom", {uomTypeEnumId}).orderBy("description"),
        fields: ["uomId", "description"],
        value: row => row.uomId,
        label: row => row.description || row.uomId
    }
}
function organizationSource(idsOf) {
    return {
        find: (parameters, term, scope) => {
            const ids = idsOf(scope, parameters)
            return policy
                .find("mantle.party.Organization")
                .condition("partyId", "in", ids.length ? ids : ["_DENIED_"])
                .orderBy("organizationName")
        },
        fields: ["partyId", "organizationName"],
        value: row => row.partyId,
        label: row => row.organizationName || row.partyId
    }
}
function postingAccounts(parameters, term) {
    const conditions = ec.entity.conditionFactory
    return policy
        .query({kind: "accounts", organizationPartyId: parameters.organizationPartyId, text: term})
        .q.condition(
            conditions.makeCondition(
                [
                    conditions.makeCondition("disallowPosting", "not-equals", "Y"),
                    conditions.makeCondition("disallowPosting", "is-null", null)
                ],
                "or"
            )
        )
        .orderBy("accountCode")
}
function chartAccounts(parameters, term) {
    return policy
        .query({kind: "accounts", organizationPartyId: parameters.organizationPartyId, text: term})
        .q.orderBy("accountCode")
}
// The accounts the organization may assign itself and has not: as assign#GlAccountOrganization takes them (Mantle's
// AccountingPolicy.js requireAssignableAccount, SEC-BOS-94), one of the standard chart's (DefaultSettings), any for
// every-organization finance administration; never another organization's own account
function unassignedAccounts(parameters) {
    const scope = policy.organization(parameters, "glPost")
    const chainIds = policy.organizationChain(scope.organizationPartyId)
    const accountsOf = ids =>
        ids.flatMap(id =>
            policy.rows("mantle.ledger.account.GlAccountOrganization", {organizationPartyId: id}).map(row => row.glAccountId)
        )
    const assigned = accountsOf(chainIds)
    let query = policy.find("mantle.ledger.account.GlAccount").orderBy("accountCode")
    if (assigned.length) query = query.condition("glAccountId", "not-in", assigned)
    if (scope.capabilities.systemAdmin || scope.capabilities.allOrganizations) return query
    const standard = accountsOf(["DefaultSettings"])
    return query.condition("glAccountId", "in", standard.length ? standard : ["_NONE_"])
}
// The cost centres of the organization: the internal organizations that roll up to it, as the ledger's dimension rule
// (AccountingPolicy.js dimensions) admits; a department or team rolling up to it is People's unit (impl-people P3, F49).
function rollupChildren(parameters) {
    const organizationPartyId = policy.organization(parameters).organizationPartyId
    const ids = policy
        .rows("mantle.party.PartyRelationship", {toPartyId: organizationPartyId, relationshipTypeEnumId: "PrtOrgRollup"})
        .filter(row => policy.active(row))
        .map(row => row.fromPartyId)
    const internal = ids.filter(partyId => policy.one("mantle.party.PartyRole", {partyId, roleTypeId: "OrgInternal"}))
    return policy
        .find("mantle.party.Organization")
        .condition("partyId", "in", internal.length ? internal : ["_DENIED_"])
        .orderBy("organizationName")
}
function counterparties() {
    // Organizations only, keeping the private-contact rule and the organization filter that disabling authz would otherwise drop:
    // those of the shared directory (no owner or _NA_) and of the user's organizations. The companies of the instance are all
    // offered, since one bills another whoever works for it; a household is none of them.
    const conditions = ec.entity.conditionFactory
    const query = ec.resource
        .script("component://mr-mantle/service/mantle/party/Households.js")
        .ofBusinessParties(ec.entity.find("mantle.party.PartyDetail").disableAuthz())
        .condition("partyTypeEnumId", "PtyOrganization")
        .condition(
            conditions.makeCondition(
                [
                    conditions.makeCondition("privateOwnerUserId", "is-null", null),
                    conditions.makeCondition("privateOwnerUserId", "equals", ec.user.userId)
                ],
                "or"
            )
        )
        .orderBy("organizationName")
    if (policy.capabilities().allOrganizations) return query
    const internal = policy.rows("mantle.party.PartyRole", {roleTypeId: "OrgInternal"}).map(row => row.partyId)
    const owners = Array.from(ec.resource.script("component://mr-mantle/service/mantle/Access.js").organizations().userOrgIds || [])
    return query.condition(
        conditions.makeCondition(
            [
                conditions.makeCondition("ownerPartyId", "is-null", null),
                conditions.makeCondition("ownerPartyId", "in", ["_NA_", ...owners]),
                conditions.makeCondition("partyId", "in", internal)
            ],
            "or"
        )
    )
}
// The user accounts of the people who work for the organization (a current agent, employee or member relationship), the
// lock exception picker's: an organization-bound administrator does not list the instance's accounts (SEC-BOS-138);
// every account for accounting administrator access. Null for every account.
function organizationUserIds(parameters) {
    const scope = policy.organization(parameters, "admin")
    if (scope.capabilities.allOrganizations) return null
    const partyIds = Array.from(
        policy
            .find("mantle.party.PartyRelationship", {toPartyId: scope.organizationPartyId})
            .condition("relationshipTypeEnumId", "in", ["PrtAgent", "PrtEmployee", "PrtMember"])
            .conditionDate("fromDate", "thruDate", ec.user.nowTimestamp)
            .selectField("fromPartyId")
            .list()
    ).map(row => row.fromPartyId)
    if (!partyIds.length) return []
    return Array.from(
        policy.find("moqui.security.UserAccount").condition("partyId", "in", partyIds).selectField("userId").list()
    ).map(row => row.userId)
}
// The users and the groups of the organization's people, as organizationUserIds
function organizationUsers(parameters) {
    const userIds = organizationUserIds(parameters)
    const query = policy.find("moqui.security.UserAccount").orderBy("userFullName")
    return userIds == null ? query : query.condition("userId", "in", userIds.length ? userIds : ["_NA_"])
}
function organizationGroups(parameters) {
    const userIds = organizationUserIds(parameters)
    const query = policy.find("moqui.security.UserGroup").orderBy("description")
    // the households of the organization's people are none of its groups, for an administrator of every organization either
    const theirs = Array.from(ec.resource.script("component://mr-mantle/service/mantle/party/Households.js").groupIds())
    if (userIds == null) return theirs.length ? query.condition("userGroupId", "not-in", theirs) : query
    const groupIds = userIds.length
        ? Array.from(
              policy
                  .find("moqui.security.UserGroupMember")
                  .condition("userId", "in", userIds)
                  .conditionDate("fromDate", "thruDate", ec.user.nowTimestamp)
                  .selectField("userGroupId")
                  .distinct(true)
                  .list()
          ).map(row => row.userGroupId)
        : []
    const offered = groupIds.filter(groupId => !theirs.includes(groupId))
    return query.condition("userGroupId", "in", offered.length ? offered : ["_NA_"])
}

const enumTypes = [
    "InvoiceHoldReason",
    "GlAccountClass",
    "GlAccountType",
    "InvoiceType",
    "ItemType",
    "AcctgTransType",
    "PaymentType",
    "PaymentInstrument",
    "InvoiceSequence",
    "AssetType",
    "AssetClass",
    "GlAccountGroupType",
    "FinancialAccountTransReason",
    "InventoryVarianceReason",
    "PartyIdType",
    "BankAccountType",
    "InvoiceMatchBasis",
    "InvoiceMatchAction",
    "StatementImportFormat",
    "BankMatchDirection",
    "TaxAuthorityType",
    "AssetClass",
    "DepreciationType",
    "BudgetType",
    "BudgetControlStage",
    "BudgetControlAction",
    "ProductionOverheadBasis",
    "ProductionCoproductMethod",
    // AC-24 (impl-maintenance P9): the maintenance expense mapping's kind
    "MaintenanceKind"
]
const accountRow = {value: row => row.glAccountId, label: accountLabel, searchedByPolicy: true}
const choiceSources = {
    accounts: Object.assign(
        {find: postingAccounts, selected: (parameters, id) => postingAccounts(parameters).condition("glAccountId", id).one()},
        accountRow
    ),
    accountParents: Object.assign(
        {
            find: chartAccounts,
            // A parent outside the organization's chart is shown when one of the chart's accounts rolls up to it.
            selected: (parameters, id) =>
                chartAccounts(parameters).condition("parentGlAccountId", id).count()
                    ? policy.one("mantle.ledger.account.GlAccount", {glAccountId: id})
                    : chartAccounts(parameters).condition("glAccountId", id).one()
        },
        accountRow
    ),
    unassignedAccounts: {
        find: unassignedAccounts,
        fields: ["glAccountId", "accountCode", "accountName"],
        value: row => row.glAccountId,
        label: accountLabel,
        // The selected account stays labelled after it is assigned.
        selected: (parameters, id) => {
            policy.organization(parameters, "glPost")
            return policy.one("mantle.ledger.account.GlAccount", {glAccountId: id})
        }
    },
    drafts: recordSource("journals", {isPosted: "N"}),
    invoices: recordSource("invoices", {statusId: "InvoiceInProcess"}),
    bills: recordSource("bills", {}, ["InvoiceIncoming", "InvoiceReceived"]),
    journals: recordSource("journals"),
    batches: recordSource("batches"),
    templates: recordSource("templates"),
    locks: recordSource("locks"),
    periods: recordSource("periods"),
    products: entitySource("mantle.product.Product", "productId", "productName", ownedBy(true)),
    projects: entitySource("mantle.work.effort.WorkEffort", "workEffortId", "workEffortName", (query, parameters) =>
        ownedBy(false)(query.condition("workEffortTypeEnumId", "WetProject"), parameters)
    ),
    categories: entitySource("mantle.product.category.ProductCategory", "productCategoryId", "categoryName", ownedBy(true)),
    assets: entitySource("mantle.product.asset.Asset", "assetId", "assetName", ownedBy(false)),
    financialTypes: entitySource("mantle.account.financial.FinancialAccountType", "finAccountTypeId", "description"),
    roles: entitySource("mantle.party.RoleType", "roleTypeId", "description"),
    accountCategories: entitySource("mantle.ledger.account.GlAccountCategory", "glAccountCategoryId", "description"),
    accountGroups: entitySource("mantle.ledger.account.GlAccountGroup", "glAccountGroupId", "description"),
    facilities: {
        find: parameters => ownedBy(false)(policy.find("mantle.facility.Facility"), parameters).orderBy("facilityName"),
        fields: ["facilityId", "facilityName"],
        value: row => row.facilityId,
        label: row => row.facilityName || row.facilityId
    },
    costCenters: {
        find: rollupChildren,
        fields: ["partyId", "organizationName"],
        value: row => row.partyId,
        label: row => row.organizationName || row.partyId
    },
    terms: {
        find: () => policy.find("mantle.account.invoice.SettlementTerm").orderBy("description"),
        fields: ["settlementTermId", "description"],
        value: row => row.settlementTermId,
        label: row => row.description || row.settlementTermId
    },
    taxAuthorities: entitySource("mantle.other.tax.TaxAuthority", "taxAuthorityId", "description"),
    taxGateways: entitySource("mantle.other.tax.TaxGatewayConfig", "taxGatewayConfigId", "description"),
    // the regions a tax authority or a simulated sale is in: countries, states, counties and cities
    taxGeos: entitySource("moqui.basic.Geo", "geoId", "geoName", query =>
        query.condition("geoTypeEnumId", "in", ["GEOT_COUNTRY", "GEOT_STATE", "GEOT_PROVINCE", "GEOT_COUNTY", "GEOT_CITY"])
    ),
    stores: entitySource("mantle.product.store.ProductStore", "productStoreId", "storeName", (query, parameters) =>
        query.condition("organizationPartyId", policy.organization(parameters).organizationPartyId)
    ),
    // the organization's fiscal periods that have begun, latest first, for tax statements
    taxPeriods: {
        find: parameters => {
            const organizationPartyId = lib.access(parameters, ["taxEdit", "admin"]).organizationPartyId
            return policy
                .find("mantle.party.time.TimePeriod", {partyId: organizationPartyId || "_NA_"})
                .condition("timePeriodTypeId", "in", ["FiscalMonth", "FiscalQuarter", "FiscalYear"])
                .condition("fromDate", "less-equals", ec.l10n.format(ec.user.nowTimestamp, "yyyy-MM-dd"))
                .orderBy("-fromDate,timePeriodTypeId")
        },
        fields: ["timePeriodId", "periodName"],
        value: row => row.timePeriodId,
        label: row => row.periodName || row.timePeriodId
    },
    timeUnits: uomSource("UT_TIME_FREQ_MEASURE"),
    currencies: uomSource("UT_CURRENCY_MEASURE"),
    users: {
        find: organizationUsers,
        fields: ["userId", "username", "userFullName"],
        value: row => row.userId,
        label: row => row.userFullName || row.username || row.userId
    },
    groups: {
        find: organizationGroups,
        fields: ["userGroupId", "description"],
        value: row => row.userGroupId,
        label: row => row.description || row.userGroupId
    },
    organizations: organizationSource(scope => scope.allowedOrganizationPartyIds),
    allOrganizations: organizationSource(scope => scope.organizationPartyIds),
    parties: {
        find: counterparties,
        fields: ["partyId", "organizationName"],
        value: row => row.partyId,
        label: row => row.organizationName || row.partyId
    }
}
for (const enumTypeId of enumTypes) {
    choiceSources["enum:" + enumTypeId] = {
        find: () => policy.find("moqui.basic.Enumeration", {enumTypeId}).orderBy("sequenceNum,description"),
        fields: ["enumId", "description"],
        value: row => row.enumId,
        label: row => row.description || row.enumId
    }
}
choiceSources.invoiceTypes = choiceSources["enum:InvoiceType"]
// The statuses of Mantle's receivable invoice status flow.
choiceSources.invoiceStatuses = {
    find: () =>
        policy
            .find("moqui.basic.StatusItem", {statusTypeId: "Invoice"})
            .condition(
                "statusId",
                "in",
                policy.rows("moqui.basic.StatusFlowItem", {statusFlowId: "InvoiceReceivable"}).map(row => row.statusId)
            )
            .orderBy("sequenceNum,description"),
    fields: ["statusId", "description"],
    value: row => row.statusId,
    label: row => row.description || row.statusId
}
choiceSources.invoiceItemTypes = choiceSources["enum:ItemType"]
// Budgets: the organization's fiscal periods for a new budget, its budgets, a budget's period and sub periods, and its
// revisions. A budget's organization is its period's party.
function organizationPeriodIds(parameters) {
    const organizationPartyId = policy.organization(parameters).organizationPartyId
    return policy.rows("mantle.party.time.TimePeriod", {partyId: organizationPartyId}).map(row => row.timePeriodId)
}
function organizationBudget(parameters) {
    const budget = parameters.budgetId && policy.one("mantle.other.budget.Budget", {budgetId: parameters.budgetId})
    return budget && organizationPeriodIds(parameters).includes(budget.timePeriodId) ? budget : null
}
choiceSources.budgetPeriods = {
    find: parameters =>
        policy
            .find("mantle.party.time.TimePeriod", {partyId: policy.organization(parameters).organizationPartyId})
            .condition("timePeriodTypeId", "in", ["FiscalYear", "FiscalQuarter"])
            .orderBy("-fromDate,timePeriodTypeId"),
    fields: ["timePeriodId", "periodName"],
    value: row => row.timePeriodId,
    label: row => row.periodName || row.timePeriodId
}
choiceSources.budgets = {
    find: parameters => {
        const periodIds = organizationPeriodIds(parameters)
        return policy
            .find("mantle.other.budget.Budget")
            .condition("timePeriodId", "in", periodIds.length ? periodIds : ["_DENIED_"])
            .orderBy("-budgetId")
    },
    fields: ["budgetId", "description"],
    value: row => row.budgetId,
    label: row => (row.description ? row.description + " · " : "") + row.budgetId
}
choiceSources.budgetPeriodsOf = {
    find: parameters => {
        const budget = organizationBudget(parameters)
        const ids = budget
            ? [budget.timePeriodId].concat(
                  Array.from(
                      policy.call("mantle.other.BudgetServices.get#BudgetAmounts", {budgetId: budget.budgetId})
                          .subTimePeriodList || []
                  ).map(row => row.timePeriodId)
              )
            : ["_DENIED_"]
        return policy.find("mantle.party.time.TimePeriod").condition("timePeriodId", "in", ids).orderBy("fromDate,-thruDate")
    },
    fields: ["timePeriodId", "periodName"],
    value: row => row.timePeriodId,
    label: row => row.periodName || row.timePeriodId
}
choiceSources.budgetRevisions = {
    find: parameters =>
        policy
            .find("mantle.other.budget.BudgetRevision", {budgetId: organizationBudget(parameters)?.budgetId || "_DENIED_"})
            .orderBy("-revisionSeqId"),
    fields: ["revisionSeqId", "description"],
    value: row => row.revisionSeqId,
    label: row =>
        (Number(row.revisionSeqId) === 0 ? "Approved" : "Revision " + Number(row.revisionSeqId)) +
        " · " +
        policy.dateText(row.dateRevised)
}
choiceSources.budgetStatuses = {
    find: () => policy.find("moqui.basic.StatusItem", {statusTypeId: "Budget"}).orderBy("sequenceNum"),
    fields: ["statusId", "description"],
    value: row => row.statusId,
    label: row => row.description || row.statusId
}
choiceSources.commitmentStatuses = {
    find: () => policy.find("moqui.basic.StatusItem", {statusTypeId: "BudgetCommitment"}).orderBy("sequenceNum"),
    fields: ["statusId", "description"],
    value: row => row.statusId,
    label: row => row.description || row.statusId
}
choiceSources.holdReasons = choiceSources["enum:InvoiceHoldReason"]
// The approved purchase orders of the organization, from the supplier given (partyId) when there is one.
choiceSources.purchaseOrders = {
    find: parameters => {
        const organizationPartyId = policy.organization(parameters).organizationPartyId
        let query = policy
            .find("mantle.order.OrderHeaderAndPart", {customerPartyId: organizationPartyId})
            .condition("statusId", "in", ["OrderApproved", "OrderSent", "OrderProcessing", "OrderCompleted"])
        if (parameters.partyId) query = query.condition("vendorPartyId", parameters.partyId)
        return query.orderBy("-placedDate,-orderId")
    },
    fields: ["orderId", "orderName"],
    value: row => row.orderId,
    label: row => row.orderId + (row.orderName ? " · " + row.orderName : "")
}
// SEC-BOS-82: a tax identification (SSN, FEIN, FUID) is payroll's and tax setup's; Mantle refuses it here
choiceSources.identificationTypes = Object.assign({}, choiceSources["enum:PartyIdType"], {
    find: () =>
        policy
            .find("moqui.basic.Enumeration", {enumTypeId: "PartyIdType"})
            .condition("enumId", "not-in", ["PtidSsn", "PtidFein", "PtidFuid"])
            .orderBy("sequenceNum,description")
})
// Fixed assets: the asset classes, the depreciation methods, the fixed asset types and the organization's fixed assets.
choiceSources.assetClasses = choiceSources["enum:AssetClass"]
choiceSources.depreciationMethods = choiceSources["enum:DepreciationType"]
const fixedAssetTypes = () => [
    "AstTpFixed",
    ...policy.rows("moqui.basic.Enumeration", {parentEnumId: "AstTpFixed"}).map(row => row.enumId)
]
choiceSources.fixedAssetTypes = {
    find: () => policy.find("moqui.basic.Enumeration").condition("enumId", "in", fixedAssetTypes()).orderBy("description"),
    fields: ["enumId", "description"],
    value: row => row.enumId,
    label: row => row.description || row.enumId
}
choiceSources.fixedAssets = entitySource("mantle.product.asset.Asset", "assetId", "assetName", (query, parameters) =>
    ownedBy(false)(query.condition("assetTypeEnumId", "in", fixedAssetTypes()), parameters)
)
choiceSources.bankAccountTypes = choiceSources["enum:BankAccountType"]
choiceSources.paymentParties = choiceSources.parties
choiceSources.paymentInstruments = choiceSources["enum:PaymentInstrument"]
choiceSources.paymentDraftInstruments = Object.assign({}, choiceSources.paymentInstruments, {
    find: () => choiceSources.paymentInstruments.find().condition("enumId", "not-in", ["PiWriteOff", "PiDiscount"])
})
choiceSources.paymentStatuses = {
    find: () => policy.find("moqui.basic.StatusItem", {statusTypeId: "Payment"}).orderBy("sequenceNum,description"),
    fields: ["statusId", "description"],
    value: row => row.statusId,
    label: row => row.description || row.statusId
}

function selectedValues(value) {
    if (value == null || value === "") return []
    const parsed = Array.isArray(value)
        ? value
        : String(value).startsWith("[")
          ? JSON.parse(String(value))
          : String(value).split(",")
    if (!Array.isArray(parsed) || parsed.length > 200) throw new Error(ec.l10n.localize("Choose at most 200 records"))
    return [...new Set(parsed.filter(value => value != null && value !== "").map(String))]
}
function paymentChoices(parameters, scope) {
    const chosen = selectedValues(parameters.selected),
        native = "mantle.account.PaymentServices.",
        request = {organizationPartyId: scope.organizationPartyId}
    // a form asks before a counterparty is chosen, whose methods these are
    if (parameters.choice === "reviewedCounterpartyPaymentMethods" && !parameters.partyId) return {options: []}
    if (parameters.choice === "internalTransferFeeAccounts") {
        const result = policy.call(
                native + "find#InternalTransferFeeAccounts",
                Object.assign({}, request, {
                    effectiveDate: parameters.effectiveDate,
                    text: parameters.term || null,
                    selectedIdList: chosen,
                    pageIndex: 0,
                    pageSize: choiceLimit
                })
            ),
            options = []
        for (const row of [...Array.from(result.rows || []), ...Array.from(result.selectedRows || [])])
            if (!options.some(option => option.value === row.glAccountId))
                options.push({value: row.glAccountId, label: accountLabel(row)})
        if (result.complete === false || result.incomplete)
            options.push({
                value: "unavailable:internalTransferFeeAccounts",
                label: ec.l10n.localize("Some transfer fee accounts are unavailable"),
                disable: true
            })
        return {options}
    }
    if (parameters.choice === "payments") {
        const result = policy.call(
            native + "find#Payments",
            Object.assign({}, request, {
                queue: "all",
                text: parameters.term || null,
                pageIndex: 0,
                pageSize: choiceLimit,
                selectedPaymentIdList: chosen
            })
        )
        const options = [],
            label = row =>
                [row.paymentId, row.partyName, ec.l10n.formatCurrency(row.amount, row.currencyUomId)].filter(Boolean).join(" · ")
        for (const row of [...Array.from(result.rows || []), ...Array.from(result.selectedRows || [])])
            if (!options.some(option => option.value === row.paymentId)) options.push({value: row.paymentId, label: label(row)})
        if (result.incomplete || result.complete === false)
            options.push({value: "unavailable:payments", label: ec.l10n.localize("Some payment choices are unavailable"), disable: true})
        return {options}
    }
    if (parameters.choice === "paymentGatewayProviders") {
        const result = policy.call(
            native + "find#PaymentGatewayProviders",
            Object.assign({}, request, {
                text: parameters.term || null,
                selectedIdList: chosen,
                pageIndex: 0,
                pageSize: choiceLimit
            })
        )
        const options = []
        for (const row of [...Array.from(result.rows || []), ...Array.from(result.selectedRows || [])])
            if (!options.some(option => option.value === row.paymentGatewayConfigId))
                options.push({value: row.paymentGatewayConfigId, label: row.description || row.paymentGatewayConfigId})
        if (result.complete === false)
            options.push({
                value: "unavailable:paymentGatewayProviders",
                label: ec.l10n.localize("Some provider choices are unavailable"),
                disable: true
            })
        return {options}
    }
    const selections = chosen.map(token => ({token, ...lib.token(token, "reviewed item")}))
    let rows,
        selectedRows,
        idField,
        label,
        incomplete = false
    if (parameters.choice === "internalTransferMethods") {
        const result = policy.call(
            native + "find#InternalTransferMethods",
            Object.assign({}, request, {
                currencyUomId: parameters.currencyUomId,
                effectiveDate: parameters.effectiveDate,
                text: parameters.term || null,
                selectedIdList: selections.map(item => item.id),
                pageIndex: 0,
                pageSize: choiceLimit
            })
        )
        rows = Array.from(result.rows || [])
        selectedRows = Array.from(result.selectedRows || [])
        idField = "paymentMethodId"
        label = row => row.label || row.paymentMethodId
        incomplete = result.incomplete || result.complete === false
    } else if (["reviewedOrganizationPaymentMethods", "reviewedCounterpartyPaymentMethods"].includes(parameters.choice)) {
        const result = policy.call(
            native + "find#PaymentMethods",
            Object.assign({}, request, {
                cashDirection: parameters.cashDirection,
                methodRole: parameters.choice === "reviewedOrganizationPaymentMethods" ? "organization" : "counterparty",
                partyId: parameters.partyId,
                currencyUomId: parameters.currencyUomId,
                effectiveDate: parameters.effectiveDate,
                text: parameters.term || null,
                pageIndex: 0,
                pageSize: choiceLimit,
                selectedPaymentMethodIdList: selections.map(item => item.id)
            })
        )
        rows = Array.from(result.rows || [])
        selectedRows = Array.from(result.selectedRows || [])
        idField = "paymentMethodId"
        label = row => row.label || row.description || row.typeDescription || row.paymentMethodId
        incomplete = result.incomplete || result.complete === false
    } else {
        const detail = policy.call(
            native + "get#PaymentFinanceDetail",
            Object.assign({}, request, {paymentId: parameters.paymentId})
        )
        const evidence = parameters.choice === "reviewedPaymentEvidence"
        rows = Array.from(evidence ? detail.evidenceRows || [] : detail.applicationRows || [])
        if (!evidence) rows = rows.filter(row => toDecimal(row.amountApplied || 0).compare(0) > 0)
        selectedRows = rows
        idField = evidence ? "paymentContentId" : "paymentApplicationId"
        label = evidence
            ? row =>
                  [row.description, row.fileName, ec.l10n.format(row.contentSize, "#,##0") + " bytes"].filter(Boolean).join(" · ")
            : row =>
                  [
                      row.paymentApplicationId,
                      row.invoiceId || row.toInvoiceId || row.toPaymentId,
                      ec.l10n.formatCurrency(row.amountApplied, row.currencyUomId || detail.payment?.currencyUomId)
                  ]
                      .filter(Boolean)
                      .join(" · ")
        incomplete = detail.incomplete || detail.complete === false || (evidence && detail.evidenceIncomplete)
        const term = String(parameters.term || "")
            .trim()
            .toLocaleLowerCase()
        rows = rows.filter(
            row =>
                !term ||
                [row[idField], label(row)].some(value =>
                    String(value || "")
                        .toLocaleLowerCase()
                        .includes(term)
                )
        )
    }
    const options = rows.slice(0, choiceLimit).map(row => ({value: row[idField] + "~" + row.version, label: label(row)}))
    for (const item of selections) {
        const row = selectedRows.find(row => row[idField] === item.id)
        if (row && !options.some(option => option.value === item.token))
            options.push({
                value: item.token,
                label: label(row) + (row.version !== item.version ? " · Changed since selection" : "")
            })
    }
    if (incomplete)
        options.push({
            value: "unavailable:" + parameters.choice,
            label: "Some choices are unavailable; review the payment details",
            disable: true
        })
    return {options}
}
function settlementChoices(parameters, scope) {
    const chosen = selectedValues(parameters.selected)
    if (parameters.choice === "settlementAdjustmentAccounts") {
        const result = policy.call("mantle.account.PaymentServices.find#SettlementAdjustmentAccounts", {
            organizationPartyId: scope.organizationPartyId,
            direction: parameters.direction || "receivable",
            effectiveDate: parameters.effectiveDate,
            text: parameters.term || null,
            selectedIdList: chosen,
            pageIndex: 0,
            pageSize: choiceLimit
        })
        const options = Array.from(result.rows || []).map(row => ({value: row.glAccountId, label: accountLabel(row)}))
        for (const row of Array.from(result.selectedRows || []))
            if (!options.some(option => option.value === row.glAccountId))
                options.push({value: row.glAccountId, label: accountLabel(row)})
        return {options}
    }
    const selections = chosen.map(token => ({token, ...lib.settlementToken(token)}))
    const kinds = {
        settlementSources: ["payment", "credit"],
        settlementTargets: ["invoice", "paymentTarget"],
        settlementAdjustmentInvoices: ["invoice"]
    }[parameters.choice]
    if (!kinds) throw new Error("Unknown settlement choice " + parameters.choice)
    const lists = [],
        selected = [],
        unavailable = []
    const labels =
        parameters.direction === "payable"
            ? {
                  payment: ec.l10n.localize("Payment"),
                  credit: ec.l10n.localize("Supplier credit"),
                  invoice: ec.l10n.localize("Bill"),
                  paymentTarget: ec.l10n.localize("Supplier refund")
              }
            : {
                  payment: ec.l10n.localize("Receipt"),
                  credit: ec.l10n.localize("Credit"),
                  invoice: ec.l10n.localize("Invoice"),
                  paymentTarget: ec.l10n.localize("Payment")
              }
    const label = row =>
        ec.resource.expand(
            ec.l10n.localize(
                row.dueDateText ? "${kind} ${id} · ${name} · ${amount} · Due ${due}" : "${kind} ${id} · ${name} · ${amount}"
            ),
            "",
            {
                kind: labels[row.sourceKind],
                id: row.sourceId,
                name: row.counterpartyName || "",
                amount: ec.l10n.formatCurrency(row.remaining, row.currencyUomId),
                due: row.dueDateText || ""
            }
        )
    for (const sourceKind of kinds) {
        try {
            const result = probe("mantle.account.PaymentServices.find#OpenItems", {
                organizationPartyId: scope.organizationPartyId,
                partyId: parameters.partyId,
                direction: parameters.direction || "receivable",
                currencyUomId: parameters.currencyUomId,
                asOfDate: parameters.asOfDate || null,
                sourceKind,
                text: parameters.term || null,
                pageIndex: 0,
                pageSize: choiceLimit,
                selectedKeyList: selections.filter(item => item.kind === sourceKind).map(item => item.key)
            })
            if (result.incomplete || result.complete === false) throw new Error(ec.l10n.localize("Authoritative balances are unavailable"))
            lists.push(Array.from(result.rows || []).map(row => ({value: row.sourceKey + "~" + row.version, label: label(row)})))
            selected.push(...Array.from(result.selectedRows || []))
        } catch (error) {
            ec.logger.error("Accounting " + sourceKind + " choices: " + error.message)
            unavailable.push({
                value: "unavailable:" + sourceKind,
                label: labels[sourceKind] + " choices are unavailable",
                disable: true
            })
        }
    }
    // Offer both kinds on the first page; each native query searches before its own limit.
    const options = []
    for (let index = 0; index < choiceLimit && options.length < choiceLimit; index++)
        for (const list of lists) if (list[index] && options.length < choiceLimit) options.push(list[index])
    for (const item of selections) {
        const row = selected.find(row => row.sourceKey === item.key)
        if (row && !options.some(option => option.value === item.token))
            options.push({
                value: item.token,
                label: label(row) + (item.version !== row.version ? " · Changed since selection" : "")
            })
    }
    options.push(...unavailable)
    return {options}
}
// The organization's current bank accounts a payment run pays from, masked (never a full number); needs payables edit
// or payment edit authority.
function runBankAccounts(parameters, scope) {
    if (!scope.capabilities.apEdit && !scope.capabilities.paymentEdit && !scope.capabilities.admin)
        appAccess.denied("PERMISSION_DENIED: Payables or payment edit authority is required")
    const organizationPartyId = policy.organization(parameters).organizationPartyId
    const methods = policy
        .rows("mantle.account.method.PaymentMethod", {
            ownerPartyId: organizationPartyId,
            paymentMethodTypeEnumId: "PmtBankAccount"
        })
        .filter(row => policy.active(row) || row.paymentMethodId === parameters.selected)
    const workflow = ec.resource.script("component://mr-mantle/service/mantle/account/PaymentWorkflow.js")
    const term = String(parameters.term || "").toLocaleLowerCase()
    const options = workflow
        .methodRows(methods)
        .filter(row => !term || row.paymentMethodId === parameters.selected || row.label.toLocaleLowerCase().includes(term))
        .slice(0, choiceLimit)
        .map(row => ({value: row.paymentMethodId, label: row.label}))
    return {options}
}
function choices(parameters) {
    const scope = access(parameters)
    if (
        [
            "payments",
            "reviewedOrganizationPaymentMethods",
            "reviewedCounterpartyPaymentMethods",
            "internalTransferMethods",
            "internalTransferFeeAccounts",
            "paymentGatewayProviders",
            "reviewedPaymentEvidence",
            "reviewedPaymentApplications"
        ].includes(parameters.choice)
    )
        return paymentChoices(parameters, scope)
    if (
        ["settlementSources", "settlementTargets", "settlementAdjustmentInvoices", "settlementAdjustmentAccounts"].includes(
            parameters.choice
        )
    )
        return settlementChoices(parameters, scope)
    if (parameters.choice === "runBankAccounts") return runBankAccounts(parameters, scope)
    if (collections.choiceNames.includes(parameters.choice))
        return collections.choices(Object.assign({}, parameters, {organizationPartyId: scope.organizationPartyId}))
    if (banking.choiceNames.includes(parameters.choice))
        return banking.choices(Object.assign({}, parameters, {organizationPartyId: scope.organizationPartyId}))
    if (parameters.choice === "receivableCredits") {
        // The credits Mantle allows applying to the invoice: its own, issued, with something left for it.
        const detail = policy.call("mantle.account.InvoiceServices.get#InvoiceFinanceDetail", {
            invoiceId: parameters.invoiceId,
            organizationPartyId: scope.organizationPartyId
        })
        const term = String(parameters.term || "").toLocaleLowerCase()
        const options = Array.from(detail.creditRows || [])
            .filter(
                row =>
                    !term ||
                    row.invoiceId === parameters.selected ||
                    [row.invoiceId, row.description, row.referenceNumber].some(text =>
                        String(text || "")
                            .toLocaleLowerCase()
                            .includes(term)
                    )
            )
            .map(row => ({value: row.invoiceId, label: row.invoiceId + (row.description ? " — " + row.description : "")}))
        return {options}
    }
    if (["invoiceAttachments", "reviewedInvoiceAttachments"].includes(parameters.choice)) {
        let selected = parameters.selected || []
        if (!Array.isArray(selected)) {
            const text = String(selected)
            selected = text.startsWith("[") ? JSON.parse(text) : text.split(",").filter(Boolean)
        }
        selected = selected.map(String)
        const reviewed = parameters.choice === "reviewedInvoiceAttachments"
        const selectedId = value => (reviewed ? value.split("~")[0] : value)
        const request = {invoiceId: parameters.invoiceId, organizationPartyId: scope.organizationPartyId}
        const result = policy.call("mantle.account.InvoiceServices.get#InvoiceDeliveryAttachments", request)
        const rows = Array.from(result.attachmentRows || [])
        const missing = [...new Set(selected.map(selectedId).filter(id => !rows.some(row => row.invoiceContentId === id)))]
        if (missing.length) {
            const explicit = policy.call(
                "mantle.account.InvoiceServices.get#InvoiceDeliveryAttachments",
                Object.assign({}, request, {attachmentContentIdList: missing})
            )
            rows.push(...Array.from(explicit.attachmentRows || []))
        }
        const label = row =>
            (row.description ? row.description + " · " : "") +
            row.fileName +
            " (" +
            ec.l10n.format(row.contentSize, "#,##0") +
            " bytes)"
        const value = row => (reviewed ? row.invoiceContentId + "~" + row.attachmentVersion : row.invoiceContentId)
        const term = String(parameters.term || "")
            .trim()
            .toLocaleLowerCase()
        const matches = rows.filter(
            row =>
                !term ||
                [row.invoiceContentId, row.fileName, row.description].some(text =>
                    String(text || "")
                        .toLocaleLowerCase()
                        .includes(term)
                )
        )
        const options = matches.slice(0, choiceLimit).map(row => ({value: value(row), label: label(row)}))
        for (const chosen of selected) {
            const row = rows.find(row => row.invoiceContentId === selectedId(chosen))
            // Retain the reviewed version. A changed live file must fail the native stale check when sent.
            const retained = reviewed && chosen.includes("~") ? chosen : row && value(row)
            if (row && !options.some(option => option.value === retained)) options.push({value: retained, label: label(row)})
        }
        return {options}
    }
    const source = choiceSources[parameters.choice]
    if (!source) throw new Error("Unknown accounting choice " + parameters.choice)
    const term = String(parameters.term || "").trim()
    const query = source.find(parameters, term, scope)
    const found = source.searchedByPolicy ? query : matching(query, source.fields, term)
    const options = Array.from(found.limit(choiceLimit).list()).map(row => ({value: source.value(row), label: source.label(row)}))
    const selectedId = parameters.selected
    if (selectedId && !options.some(option => option.value === selectedId)) {
        const row = source.selected
            ? source.selected(parameters, selectedId)
            : source.find(parameters, "", scope).condition(source.fields[0], selectedId).one()
        if (row) options.push({value: source.value(row), label: source.label(row)})
    }
    return {options}
}

function selectOrganization(parameters) {
    const scope = policy.access()
    const organizationPartyId = parameters.organizationPartyId || null
    if (organizationPartyId && !scope.organizationPartyIds.includes(organizationPartyId))
        throw new Error(ec.l10n.localize("Accounting organization is not available"))
    ec.user.setPreference("ACTIVE_ORGANIZATION", organizationPartyId)
    policy.call("mantle.party.PartyServices.setup#UserOrganizationInfo")
    return {organizationPartyId}
}

const operations = {selectOrganization, access, search, choices}
;({
    recordLink,
    execute: (op, parameters) => {
        if (!operations[op]) throw new Error("Unknown Accounting operation " + op)
        return operations[op](parameters)
    }
})
