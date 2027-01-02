// The Accounting access rules, each feature with artifact authorization on: who opens the app, the organization scope
// and another organization's records. Each permission's refused write is in AccountingAccessWrites, the sections and
// choices each role is offered in AccountingAccessChoices. The walk over every route and group is the acceptance
// AccountingAccessWalk; the screens' content is rendered by the specs that own their logic.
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

spec({
    setupSpec() {
        // another internal organization with an invoice, a payment and an entry with a file, none of them Corp's
        login("john.doe")
        ec.artifactExecution.disableAuthz()
        invoke("create#mantle.party.Party", {partyId: "BOSS_FIN_OUTSIDE", partyTypeEnumId: "PtyOrganization"})
        invoke("create#mantle.party.Organization", {
            partyId: "BOSS_FIN_OUTSIDE",
            organizationName: "Unrelated financial organization"
        })
        invoke("create#mantle.party.PartyRole", {partyId: "BOSS_FIN_OUTSIDE", roleTypeId: "OrgInternal"})
        invoke("create#" + INVOICE, {
            invoiceId: "BOSS_ISO_INVOICE",
            invoiceTypeEnumId: "InvoiceSales",
            statusId: "InvoiceInProcess",
            fromPartyId: "BOSS_FIN_OUTSIDE",
            toPartyId: "_NA_",
            currencyUomId: "USD",
            description: "Secret finance isolation"
        })
        invoke("create#" + PAYMENT, {
            paymentId: "BOSS_ISO_PAYMENT",
            paymentTypeEnumId: "PtDisbursement",
            paymentInstrumentEnumId: "PiOther",
            statusId: "PmntProposed",
            fromPartyId: "BOSS_FIN_OUTSIDE",
            toPartyId: "_NA_",
            amount: 42,
            amountUomId: "USD"
        })
        invoke("create#" + T, {
            acctgTransId: "BOSS_ISO_ENTRY",
            organizationPartyId: "BOSS_FIN_OUTSIDE",
            acctgTransTypeEnumId: "AttInternal",
            isPosted: "N",
            amountUomId: "USD",
            transactionDate: ec.user.nowTimestamp,
            description: "Secret finance isolation"
        })
        invoke("create#mantle.record.RecordContent", {
            recordContentId: "BOSS_ISO_FILE",
            recordEntityName: "mantle.ledger.transaction.AcctgTrans",
            recordId: "BOSS_ISO_ENTRY",
            contentLocation: "dbresource://finance-isolation.txt",
            contentTypeEnumId: "AtctEvidence"
        })
        for (const [document, key] of [
            ["MantleInvoice", {invoiceId: "BOSS_ISO_INVOICE"}],
            ["MantlePayment", {paymentId: "BOSS_ISO_PAYMENT"}],
            ["MantleAcctgTrans", {acctgTransId: "BOSS_ISO_ENTRY"}],
            ["MantleGlAccount", {glAccountId: "111100000"}]
        ])
            ec.search.indexDocuments(ec.entity.getDataDocuments(document, key))
    }
})

feature("who opens Accounting: its launcher for a finance reader, its reads by the view permissions, no Mantle REST writes", {
    when() {
        const shell = () => {
            const rendered = ec.screen
                .makeTest()
                .rootScreen("component://webroot/screen/webroot.xml")
                .render("shellData", {}, null)
            return {status: rendered.status, apps: rendered.status == 200 ? JSON.parse(rendered.output).apps : []}
        }
        const reader = as("finance.read", () => ({
            shell: shell(),
            access: invoke("mantle.ledger.AccountingServices.get#Access")
        }))
        // the GL operator's Accounting grants do not reach the Mantle REST mutators
        const rest = as("finance.gl", () =>
            ["s1/mantle/gl/trans", "s1/mantle/invoices", "s1/mantle/payments"].map(path => {
                const rendered = ec.screen
                    .makeTest()
                    .rootScreen("component://webroot/screen/webroot/rest.xml")
                    .render(path, {organizationPartyId: org}, "post")
                ec.message.clearErrors()
                return path + " " + rendered.status
            })
        )
        // the same products reader, first in a group named for projects, then with RECEIVABLE_VIEW alone
        const groupId = "BOSS_SPEC_RECEIVABLE_VIEW"
        const readerId = "BOSS_PRD_READER"
        const make = (entity, fields) =>
            ec.service
                .sync()
                .name("create#" + entity)
                .parameters(fields)
                .disableAuthz()
                .call()
        const remove = (entity, conditions) => ec.entity.find(entity).condition(conditions).disableAuthz().deleteAll()
        const reach = () => ({
            read: ec.resource.script("component://mr-mantle/service/mantle/ledger/AccountingPolicy.js").capabilities().read,
            link:
                invoke("ironstone.commons.PaletteServices.get#RecordLink", {docType: "MantleInvoice", id: ids.invoiceId}).url ||
                "",
            list: refusal("mantle.ledger.AccountingServices.find#Records", {kind: "invoices"}),
            shell: shell()
        })
        make("mantle.party.PartyRelationship", {
            partyRelationshipId: "BOSS_SPEC_READER_CORP",
            relationshipTypeEnumId: "PrtAgent",
            fromPartyId: readerId,
            toPartyId: org,
            toRoleTypeId: "OrgInternal",
            fromDate: 0
        })
        make("moqui.security.UserGroup", {userGroupId: groupId, description: "Receivables view by permission alone"})
        try {
            make("moqui.security.UserGroupMember", {userGroupId: "BOSS_PROJECT_MANAGER", userId: readerId, fromDate: 0})
            const manager = as("catalog.reader", reach)
            remove("moqui.security.UserGroupMember", {userGroupId: "BOSS_PROJECT_MANAGER", userId: readerId})
            make("moqui.security.UserGroupPermission", {userGroupId: groupId, userPermissionId: "RECEIVABLE_VIEW", fromDate: 0})
            make("moqui.security.UserGroupMember", {userGroupId: groupId, userId: readerId, fromDate: 0})
            const viewer = as("catalog.reader", reach)
            return {reader, rest, manager, viewer}
        } finally {
            remove("moqui.security.UserGroupMember", {userId: readerId, userGroupId: groupId})
            remove("moqui.security.UserGroupMember", {userId: readerId, userGroupId: "BOSS_PROJECT_MANAGER"})
            remove("moqui.security.UserGroupPermission", {userGroupId: groupId})
            remove("moqui.security.UserGroup", {userGroupId: groupId})
            remove("mantle.party.PartyRelationship", {partyRelationshipId: "BOSS_SPEC_READER_CORP"})
        }
    },
    then({reader, rest, manager, viewer}) {
        reader.shell.status == 200
        const app = reader.shell.apps.find(app => app.name === "Accounting")
        !!app
        app.providers.quickCreate.length == 0
        !reader.shell.apps.some(app => ["Products", "Projects", "Warehouse", "Purchasing"].includes(app.name))
        reader.access.capabilities.reportRead == true
        reader.access.capabilities.glPost == false
        rest.filter(row => !/ 40[13]$/.test(row)) == []
        manager.read == false
        manager.link == ""
        manager.list != ""
        !manager.shell.apps.some(app => app.name === "Accounting")
        viewer.read == true
        viewer.link.includes("Accounting/Receivables/InvoiceDetail")
        viewer.list == ""
    }
})

feature("the organization scope: AR's reads of the selected organization pass, of another are refused, and AP has none", {
    when() {
        const reads = [
            ["mantle.account.InvoiceServices.get#InvoiceFinanceDetail", {invoiceId: ids.invoiceId}],
            ["mantle.account.InvoiceServices.find#Receivables", {}],
            ["mantle.account.InvoiceServices.get#ReceivableSummary", {}],
            ["mantle.account.InvoiceServices.get#InvoiceOutput", {invoiceId: ids.finalizedInvoiceId}],
            ["mantle.account.InvoiceServices.find#ApprovedTimeBilling", {}],
            ["mantle.account.CustomerFinanceServices.get#CustomerFinance", {customerPartyId: ids.customerPartyId}],
            ["ironstone.accounting.ReceivableServices.get#InvoiceContext", {invoiceId: ids.invoiceId}],
            ["ironstone.accounting.ReceivableServices.find#Invoices", {}],
            ["ironstone.accounting.ReceivableServices.get#BillingQueue", {}],
            ["ironstone.accounting.ReceivableServices.get#CustomerContext", {customerPartyId: ids.customerPartyId}],
            [
                "mantle.account.InvoiceServices.get#InvoiceDeliveryAttachments",
                {invoiceId: ids.finalizedInvoiceId, attachmentContentIdList: ["BOSS_ACCT_AR_SUPPORT"]}
            ]
        ]
        const rows = as("finance.ar", () =>
            reads.flatMap(([service, p]) => [
                [service + " own", refusal(service, {...p, organizationPartyId: org}), ""],
                [
                    service + " other",
                    refusal(service, {...p, organizationPartyId: ids.foreignOrganizationPartyId}),
                    /organization/i
                ]
            ])
        )
        // the same valid requests, refused to AP for its permissions (the attachments are the next feature's)
        const ap = as("finance.ap", () =>
            reads
                .slice(0, -1)
                .map(([service, p]) => [service + " as AP", refusal(service, {...p, organizationPartyId: org}), denied])
        )
        // the reader's own records through the calls that refuse another organization's
        const own = as("finance.read", () =>
            [
                ["invoices", "BOSS_ACCT_INVOICE", "MantleInvoice"],
                ["payments", "BOSS_ACCT_PAYMENT", "MantlePayment"],
                ["journals", "BOSS_ACCT_ENTRY", "MantleAcctgTrans"]
            ].flatMap(([kind, id, type]) => [
                [
                    kind + " list",
                    invoke("mantle.ledger.AccountingServices.find#Records", {kind, text: id}).records.some(row =>
                        Object.values(row).includes(id)
                    ),
                    true
                ],
                [kind + " link", !!invoke("ironstone.commons.PaletteServices.get#RecordLink", {docType: type, id}).url, true],
                [kind + " record", refusal("mantle.ledger.AccountingServices.get#Record", {kind, recordId: id}), ""]
            ])
        )
        return {problems: mismatches(rows.concat(ap, own))}
    },
    then({problems}) {
        problems == ""
    }
})


// ACC-UI-009: the picker's choice is not checked against the scope it replaces, and a refused scope ends the render
feature("an administrator switches the active organization both ways and clears it; a refused scope ends the render", {
    when() {
        const post = (organizationPartyId, extra = {}) => {
            const result = ec.screen
                .makeTest()
                .rootScreen("component://mr-boss/screen/Accounting.xml")
                .render("Home/selectOrganization", Object.assign({activeOrganizationPartyId: organizationPartyId}, extra), "post")
            return {errors: Array.from(result.errorMessages || []), active: ec.user.getPreference("ACTIVE_ORGANIZATION") || ""}
        }
        // ACC-UI-022: a transition posted outside the reader's scope is refused with its rule once, thrown as a refusal (403
        // over HTTP), not a server error
        const importOutside = as("finance.read", () => {
            const result = ec.screen
                .makeTest()
                .rootScreen("component://mr-boss/screen/Accounting.xml")
                .render(
                    "Settings/Setup/OpenItems/importItems",
                    {organizationPartyId: "BOSS_ACCT_NEWCO", csvText: "x", verifyOnly: "Y"},
                    "post"
                )
            return {status: result.status, errors: Array.from(result.errorMessages || []).join(" ")}
        })
        return Object.assign({importOutside}, as(
            "finance.admin",
            () => {
                const toCompany = post(org)
                const back = post("BOSS_ACCT_NEWCO")
                // a request still naming the organization in view does not hold the switch back
                const named = post(org, {organizationPartyId: "BOSS_ACCT_NEWCO"})
                const cleared = post("")
                lib.selectOrganization("BOSS_ACCT_NEWCO")
                const outside = lib.page("PeriodClose/PeriodCloseDetail", {timePeriodId: ids.closePeriodId, organizationPartyId: org})
                return {toCompany, back, named, cleared, outside}
            },
            "BOSS_ACCT_NEWCO"
        ))
    },
    then({importOutside, toCompany, back, named, cleared, outside}) {
        importOutside.errors.includes("ORGANIZATION_DENIED: Accounting organization is not available")
        !importOutside.errors.includes("Error: Error:")
        toCompany.errors == [] && toCompany.active == org
        back.errors == [] && back.active == "BOSS_ACCT_NEWCO"
        named.errors == [] && named.active == org
        cleared.errors == [] && cleared.active == ""
        outside.status != 200
        // an organization that the user works in is named, to switch to
        outside.errors.some(error => /ORGANIZATION_DENIED: Switch to .+ to open this/.test(error))
        !/TypeError|of undefined|of null/.test(outside.errors.join(" ") + outside.output)
    }
})

feature("another organization's records are refused in lists, exports, search, links, files, reports and record reads", {
    when() {
        const content = ec.entity
            .find("mantle.record.RecordContent")
            .condition("recordContentId", "BOSS_ISO_FILE")
            .disableAuthz()
            .one()
        const fileInfo = () =>
            refusal("mantle.party.CommunicationServices.get#RecordLinkInfo", {
                recordEntityName: "mantle.record.RecordContent",
                recordId: "BOSS_ISO_FILE"
            })
        // the administrator with the file's own organization selected sees it; the reader is scoped to Corp
        const owner = lib.asUser("john.doe", fileInfo, true, "BOSS_FIN_OUTSIDE")
        const access = /not available|authority is required|not permitted|not authorized/i
        const rows = as("finance.read", () => {
            const rows = [
                ["the other organization's file", fileInfo(), /not found|not available/],
                [
                    "the other organization's general ledger",
                    refusal("mantle.ledger.FinanceReportServices.run#GeneralLedger", {organizationPartyId: "BOSS_FIN_OUTSIDE"}),
                    access
                ],
                [
                    "an account read of another organization",
                    refusal("mantle.ledger.AccountingServices.get#Record", {
                        kind: "accounts",
                        recordId: "110000",
                        organizationPartyId: ids.foreignOrganizationPartyId
                    }),
                    "not available"
                ]
            ]
            for (const [kind, id, type, path] of [
                ["invoices", "BOSS_ISO_INVOICE", "MantleInvoice", "Receivables/Invoices"],
                ["payments", "BOSS_ISO_PAYMENT", "MantlePayment", "Payments/Payments"],
                ["journals", "BOSS_ISO_ENTRY", "MantleAcctgTrans", "GeneralLedger/JournalEntries"]
            ]) {
                const csv = ec.screen
                    .makeTest()
                    .rootScreen("component://mr-boss/screen/Accounting.xml")
                    .renderMode("csv")
                    .withStaticData()
                    .render(path, {organizationPartyId: org, text: "BOSS_ISO", lastStandalone: "-2"}, null)
                rows.push(
                    [
                        kind + " list",
                        invoke("mantle.ledger.AccountingServices.find#Records", {kind, text: "BOSS_ISO"}).records.length === 0,
                        true
                    ],
                    [kind + " link", !invoke("ironstone.commons.PaletteServices.get#RecordLink", {docType: type, id}).url, true],
                    [
                        kind + " search",
                        invoke("mantle.search.UniversalSearchServices.search#Universal", {q: "BOSS_ISO", entityType: type})
                            .results.length === 0,
                        true
                    ],
                    [kind + " csv", csv.status == 200 && !String(csv.output).includes(id), true],
                    [kind + " record", refusal("mantle.ledger.AccountingServices.get#Record", {kind, recordId: id}), access]
                )
            }
            return rows
        })
        return {
            problems: mismatches(
                rows.concat([
                    ["the file exists", content?.recordEntityName === "mantle.ledger.transaction.AcctgTrans" && content.recordId === "BOSS_ISO_ENTRY", true],
                    ["its owner sees it", owner, ""]
                ])
            )
        }
    },
    then({problems}) {
        problems == ""
    }
})
