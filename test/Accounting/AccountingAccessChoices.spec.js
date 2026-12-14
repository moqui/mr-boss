// The Accounting access rules for what a role is offered, each feature with artifact authorization on: the sections a
// role lacks, the screens' own controls per role, and the server choices (a kept label, the lock exception picker's
// people, the chart's existing accounts). Who opens the app is in AccountingAccess, the writes in AccountingAccessWrites.
const lib = ec.resource.script("component://mr-boss/test/Accounting/AccountingSpecLib.js")
const ids = lib.ids
const org = ids.organizationPartyId
const as = (user, run, organizationPartyId) => lib.asUser(user, run, true, organizationPartyId)
const T = "mantle.ledger.transaction.AcctgTrans",
    INVOICE = "mantle.account.invoice.Invoice",
    PAYMENT = "mantle.account.payment.Payment"
const invoke = (name, p = {}) => ec.service.sync().name(name).parameters(p).disableAuthz().call() || {}
const refusal = lib.accessRefusal
const mismatches = lib.mismatches
const denied = "PERMISSION_DENIED"
const admin = "admin authority is required"
// a render refused for the user's grants, not one that opened with less on it
const refusedRender = page => page.status != 200 && page.errors.some(error => /not authorized/.test(error))

feature("a section a role lacks does not open, and the screens with no logic spec offer each role its own controls", {
    when() {
        // refused renders: their status, not their content (the holders' renders are in the specs of each screen)
        const refused = [
            ["finance.ar", "Banking/BankAccounts", {}],
            ["finance.ar", "PeriodClose/PeriodCloseDetail", {timePeriodId: ids.closePeriodId}],
            ["finance.ar", "Budgets/Budgets", {}],
            ["finance.ar", "Reports/BalanceSheet", {}],
            ["finance.ar", "Settings/CollectionPolicies", {}],
            ["finance.ar", "Approvals", {}],
            ["finance.ar", "Payables/BillDetail/Match", {recordId: "BOSS_ACCT_BILL_MATCH", lastStandalone: "true"}],
            ["finance.tax", "Receivables/Collections", {}],
            ["finance.read", "Settings/Setup/Readiness", {lastStandalone: "true"}]
        ].map(([user, path, p]) => {
            const page = as(user, () => lib.page(path, p))
            return [path + " as " + user, refusedRender(page) ? true : page.status + " " + page.errors.join(" | "), true]
        })
        const shows = (page, present, absent = []) =>
            page.status == 200 &&
            page.errors.length == 0 &&
            present.every(text => page.output.includes(text)) &&
            !absent.some(text => page.output.includes(text))
        const returnId = "BOSS_ACCT_RETURN"
        const newco = "BOSS_ACCT_NEWCO"
        const pages = [
            [
                "budgets as a reader",
                as("finance.read", () =>
                    shows(
                        lib.page("Budgets/Budgets"),
                        ["Operating budget", 'aria-label="New budget: Needs budget editing access'],
                        ['<m-container-dialog id="NewBudgetDialog"']
                    )
                )
            ],
            [
                "budgets as GL",
                as("finance.gl", () => shows(lib.page("Budgets/Budgets"), ["Operating budget", '<m-container-dialog id="NewBudgetDialog"']))
            ],
            [
                "budget controls as a reader",
                as("finance.read", () =>
                    shows(
                        lib.page("Budgets/BudgetControls"),
                        ["Policies", 'aria-label="Add policy: Needs accounting administration access'],
                        ['<m-container-dialog id="AddPolicyDialog"']
                    )
                )
            ],
            [
                "budget controls as the admin",
                as("finance.admin", () => shows(lib.page("Budgets/BudgetControls"), ['<m-container-dialog id="AddPolicyDialog"']))
            ],
            ["balance sheet as a reader", as("finance.read", () => shows(lib.page("Reports/BalanceSheet"), ["Total assets"]))],
            [
                "setup readiness as the admin",
                as(
                    "finance.admin",
                    () =>
                        shows(lib.page("Settings/Setup/Readiness", {organizationPartyId: newco, lastStandalone: "true"}), [
                            "Posting guard"
                        ]),
                    newco
                )
            ],
            ["the return as AR", as("finance.ar", () => shows(lib.page("Records/ReturnDetail", {returnId}), ["Settle return"]))],
            [
                "the return as a reader",
                as("finance.read", () =>
                    shows(lib.page("Records/ReturnDetail", {returnId}), ["Customer return BOSS_ACCT_RETURN"], ["Settle return"])
                )
            ],
            [
                "the return as AP",
                as("finance.ap", () => lib.page("Records/ReturnDetail", {returnId}).output.includes("Return not available"))
            ],
            // the rates are every organization's (ACC-UI-039): an administrator of some organizations sees their writers
            // disabled with the reason and no dialog; a system administrator gets the dialogs
            [
                "currencies as an administrator of some organizations",
                as("finance.admin", () =>
                    shows(
                        lib.page("Settings/Currencies", {organizationPartyId: org}),
                        [
                            'aria-label="Add exchange rate: Exchange rates need finance administration of every organization"',
                            'aria-label="Import rates: Exchange rates need finance administration of every organization"'
                        ],
                        ['<m-container-dialog id="AddRateDialog"', '<m-container-dialog id="ImportRatesDialog"']
                    )
                )
            ],
            [
                "currencies as a system administrator",
                as("john.doe", () =>
                    shows(
                        lib.page("Settings/Currencies", {organizationPartyId: org}),
                        ['<m-container-dialog id="AddRateDialog"', '<m-container-dialog id="ImportRatesDialog"'],
                        ["Exchange rates need finance administration"]
                    )
                )
            ]
        ].map(([name, ok]) => [name, ok, true])
        return {problems: mismatches(refused.concat(pages))}
    },
    then({problems}) {
        problems == ""
    }
})

feature("server choices keep a selected label outside the search page", {
    when() {
        // the projects are chosen in another organization, which takes Accounting in every organization: the finance
        // administrator holds ACCOUNTING_ALL_ORGANIZATIONS for this feature alone (SEC-BOS-02)
        const since = ec.user.nowTimestamp
        if (!ec.entity.find("moqui.security.UserGroup").condition("userGroupId", "ACCT_SPEC_ALL_ORGS").disableAuthz().one()) {
            invoke("create#moqui.security.UserGroup", {userGroupId: "ACCT_SPEC_ALL_ORGS", description: "Accounting spec: every organization"})
            invoke("create#moqui.security.UserGroupPermission", {userGroupId: "ACCT_SPEC_ALL_ORGS",
                userPermissionId: "ACCOUNTING_ALL_ORGANIZATIONS", fromDate: since})
        }
        const {userGroupMemberId} = invoke("create#moqui.security.UserGroupMember", {
            userGroupId: "ACCT_SPEC_ALL_ORGS", userId: "BOSS_ACCT_ADMIN", fromDate: since
        })
        try {
            return choicesFeature()
        } finally {
            invoke("update#moqui.security.UserGroupMember", {userGroupMemberId, thruDate: ec.user.nowTimestamp})
        }
    },
    then({failures}) {
        failures == []
    }
})

// SEC-BOS-138: the lock exception picker's users and groups are the organization's people's, not every account and group
feature("an organization's finance administrator picks among its people's accounts and groups, not the instance's", {
    when() {
        const choices = p => lib.call("ironstone.accounting.AccessServices.get#Choices", p).options.map(row => row.value)
        return as("finance.admin", () => ({
            users: choices({organizationPartyId: org, choice: "users", term: "finance"}),
            outsider: choices({organizationPartyId: org, choice: "users", term: "john.doe"}),
            groups: choices({organizationPartyId: org, choice: "groups", term: "accounting"})
        }))
    },
    then({users, outsider, groups}) {
        users.includes("BOSS_ACCT_AR")
        outsider == []
        groups.includes("BOSS_ACCOUNTING_AR")
    }
})

function choicesFeature() {
    // the fixtures are made with artifact authz off, the choices are read with it on
    return lib.asUser(
        "finance.admin",
        () => {
            const service = "mantle.account.InvoiceServices."
            // own the source and credit used by the picker; shared demo invoices keep their balances
            const target = lib.call(service + "create#Receivable", {
                organizationPartyId: org,
                customerPartyId: ids.customerPartyId,
                description: "Choice source invoice"
            })
            lib.call(service + "store#InvoiceDraftItem", {
                organizationPartyId: org,
                invoiceId: target.invoiceId,
                itemTypeEnumId: "ItemTimeEntry",
                quantity: 1,
                amount: 25,
                description: "Choice source services"
            })
            const finalize = invoiceId =>
                lib.call(service + "change#InvoiceState", {
                    organizationPartyId: org,
                    invoiceId,
                    action: "finalize",
                    lastUpdatedStamp: ec.entity.find(INVOICE).condition("invoiceId", invoiceId).disableAuthz().one()
                        .lastUpdatedStamp,
                    operationKey: "choice-finalize-" + ec.user.randomString(20),
                    changeReason: "Prepare a valid selected choice"
                })
            finalize(target.invoiceId)
            const credit = lib.call("ironstone.accounting.ReceivableServices.create#InvoiceCredit", {
                organizationPartyId: org,
                originalInvoiceId: target.invoiceId,
                amount: 5,
                description: "Choice customer credit",
                operationKey: "choice-credit-" + ec.user.randomString(20)
            })
            // a linked customer credit is issued by an approver who did not draft it (SEC-BOS-127)
            lib.asUser("finance.approve", () => lib.call(service + "change#InvoiceState", {
                organizationPartyId: org,
                invoiceId: credit.invoiceId,
                action: "approve",
                lastUpdatedStamp: ec.entity.find(INVOICE).condition("invoiceId", credit.invoiceId).disableAuthz().one().lastUpdatedStamp,
                operationKey: "choice-approve-" + ec.user.randomString(20)
            }), false)
            const bill = lib.call("mantle.ledger.AccountingServices.create#DraftDocument", {
                kind: "bills",
                organizationPartyId: org,
                otherPartyId: ids.customerPartyId,
                description: "Choice supplier bill"
            })
            const reviewedContentId = "CHOICE_ATTACH_" + ec.user.randomString(20)
            const reviewedLocation =
                "dbresource://mantle/content/invoice/" + target.invoiceId + "/content_" + reviewedContentId + "/Reviewed.txt"
            const reviewedFile = ec.resource.getLocationReference(reviewedLocation)
            reviewedFile.putText("The supporting scope reviewed by this test")
            invoke("create#mantle.record.RecordContent", {
                recordContentId: reviewedContentId,
                recordEntityName: "mantle.account.invoice.Invoice",
                recordId: target.invoiceId,
                contentLocation: reviewedLocation,
                contentTypeEnumId: "IctInvoiceDocument",
                description: "Reviewed customer attachment"
            })
            const attachments = {
                organizationPartyId: org,
                invoiceId: target.invoiceId,
                attachmentContentIdList: [reviewedContentId]
            }
            const reviewedRow = lib.call(service + "get#InvoiceDeliveryAttachments", attachments).attachmentRows[0]
            const reviewedToken = reviewedContentId + "~" + reviewedRow.attachmentVersion
            ec.artifactExecution.enableAuthz()
            const choices = p => lib.call("ironstone.accounting.AccessServices.get#Choices", p).options || []
            const term = "no-matching-accounting-fixture-92831"
            const cases = [
                ...[
                    "parties",
                    "invoices",
                    "products",
                    "projects",
                    "terms",
                    "currencies",
                    "enum:ItemType",
                    "enum:InvoiceType"
                ].map(choice => ({choice})),
                {choice: "bills", selected: bill.recordId},
                {choice: "receivableCredits", invoiceId: target.invoiceId, selected: credit.invoiceId},
                {choice: "invoiceTypes", selected: "InvoiceSales"},
                {choice: "invoiceStatuses", selected: "InvoiceFinalized"},
                {choice: "invoiceAttachments", invoiceId: ids.finalizedInvoiceId, selected: "BOSS_ACCT_AR_SUPPORT"},
                {choice: "reviewedInvoiceAttachments", invoiceId: target.invoiceId, selected: reviewedToken},
                {choice: "invoiceItemTypes", selected: "ItemTimeEntry"},
                {choice: "identificationTypes", selected: "PtidPassport"},
                {choice: "bankAccountTypes", selected: "BatChecking"},
                {choice: "taxAuthorities", selected: "UsaIrs"}
            ]
            const failures = []
            for (const entry of cases) {
                // projects are chosen in the organization that has them
                const projectScope = entry.choice === "projects"
                if (projectScope) lib.selectOrganization(ids.foreignOrganizationPartyId)
                try {
                    const parameters = {organizationPartyId: projectScope ? ids.foreignOrganizationPartyId : org, ...entry}
                    const initial = choices(parameters)
                    const selected = entry.selected ? initial.find(row => row.value === entry.selected) : initial[0]
                    if (!selected) {
                        failures.push(entry.choice + ": required fixture option is absent")
                        continue
                    }
                    if (choices({...parameters, term, selected: null}).length)
                        failures.push(entry.choice + ": search did not exclude the selected fixture")
                    if (
                        !choices({...parameters, term, selected: selected.value}).some(
                            row => row.value === selected.value && row.label === selected.label
                        )
                    )
                        failures.push(entry.choice + ": selected label was lost")
                } finally {
                    if (projectScope) lib.selectOrganization(org)
                }
            }
            ec.artifactExecution.disableAuthz()
            reviewedFile.putText("This source changed after its supporting bytes were reviewed")
            ec.artifactExecution.enableAuthz()
            const currentRow = lib.call(service + "get#InvoiceDeliveryAttachments", attachments).attachmentRows[0]
            if (currentRow.attachmentVersion === reviewedRow.attachmentVersion)
                failures.push("reviewedInvoiceAttachments: source byte change did not change its version")
            const retained = choices({
                organizationPartyId: org,
                invoiceId: target.invoiceId,
                choice: "reviewedInvoiceAttachments",
                term,
                selected: reviewedToken
            })
            if (!retained.some(row => row.value === reviewedToken && row.label.includes("Reviewed.txt")))
                failures.push("reviewedInvoiceAttachments: original reviewed token was lost after source change")
            if (retained.some(row => row.value === reviewedContentId + "~" + currentRow.attachmentVersion))
                failures.push("reviewedInvoiceAttachments: selection silently adopted the changed source version")
            if (JSON.stringify(retained).includes("dbresource://"))
                failures.push("reviewedInvoiceAttachments: choice exposed an archive location")
            return {failures}
        },
        false
    )
}

// mr-pass impl-shop P5 (X4, F15): the payment operator (treasury) releases a Payment hold; AR does not hold the permission

// SEC-BOS-94: Chart of accounts' Existing chart account offers only what assign#GlAccountOrganization takes: a standard-chart
// account the organization has not taken, never an account only another organization has (one offered was refused on Assign)
feature("the chart's existing-account choice offers a standard-chart account, never another organization's own account", {
    when() {
        invoke("store#mantle.ledger.account.GlAccount", {glAccountId: "BOSS_ACC_SPEC_FOREIGN", accountCode: "909900098",
            accountName: "Another organization's own account", glAccountClassEnumId: "EXPENSE", glAccountTypeEnumId: "GatCogs",
            glResourceTypeEnumId: "GlrtMoney", isDebit: "Y", disallowPosting: "N"})
        invoke("store#mantle.ledger.account.GlAccountOrganization", {glAccountId: "BOSS_ACC_SPEC_FOREIGN",
            organizationPartyId: ids.foreignOrganizationPartyId})
        const offered = user => as(user, () =>
            (lib.call("ironstone.accounting.AccessServices.get#Choices", {organizationPartyId: org, choice: "unassignedAccounts",
                term: "9099000", pageSize: 100}).options || []).map(row => row.value))
        const finance = offered("finance.admin")
        // with every-organization finance administration (the spec's ACCT_SPEC_ALL_ORGS) any account is the organization's to take
        const since = ec.user.nowTimestamp
        if (!ec.entity.find("moqui.security.UserGroup").condition("userGroupId", "ACCT_SPEC_ALL_ORGS").disableAuthz().one()) {
            invoke("create#moqui.security.UserGroup", {userGroupId: "ACCT_SPEC_ALL_ORGS", description: "Accounting spec: every organization"})
            invoke("create#moqui.security.UserGroupPermission", {userGroupId: "ACCT_SPEC_ALL_ORGS",
                userPermissionId: "ACCOUNTING_ALL_ORGANIZATIONS", fromDate: since})
        }
        const {userGroupMemberId} = invoke("create#moqui.security.UserGroupMember", {
            userGroupId: "ACCT_SPEC_ALL_ORGS", userId: "BOSS_ACCT_ADMIN", fromDate: since
        })
        try {
            return {finance, everyOrganization: offered("finance.admin")}
        } finally {
            invoke("update#moqui.security.UserGroupMember", {userGroupMemberId, thruDate: ec.user.nowTimestamp})
        }
    },
    then({finance, everyOrganization}) {
        finance.includes("BOSS_ACCOUNTING_EXPENSE") && !finance.includes("BOSS_ACC_SPEC_FOREIGN")
        everyOrganization.includes("BOSS_ACC_SPEC_FOREIGN")
    }
})
