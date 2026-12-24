// People's expense claims and advances screens (impl-people P15; design-people §9 ExpenseClaims, ExpenseClaimDetail and
// EmployeeAdvances, §13 InvoiceDetail, §15, §1.4 Quick create): Tomas's claim, submitted through Mantle, in ExpenseClaimDetail's one
// qvt render as his manager deciding it (the expenses, Approve and Return, the finance box), approved from her notice through the
// tray's approve service (its title naming no amount, its detail the claim's total), the invoice left received for finance; Expense claims' one html render as
// the employee with the new claim's form and his claim approved and with finance; Advances' one html render as the manager with his
// advance to decide; Payroll's InvoiceDetail in People's context, its one html render as the payroll operator given
// PEOPLE_EXPENSE_MANAGE by a spec-local group (PAYROLL_VIEW alone reads no claim); the claim's printed
// page and its evidence bundle (a zip) for a reader of the claim; the New claim quick create, offered from Commons to the
// employee and not to a People user without self-service; and an advance in the currency of an employer whose accounting settings
// are its parent's, asked under the employee's own grant. The rules are Mantle's ExpenseClaims; access is PeopleAccessLater's.
// Run: ./moq test mr-boss --spec PeopleExpenses
const lib = ec.resource.script("component://mr-boss/test/People/PeopleSpecLib.js")
const {ids, users, asUser, system, invoke, page} = lib
const {linkTo} = ec.resource.script("component://mr-boss/test/LinksLib.js")
const E = "mantle.humanres.ExpenseServices."
const state = {}
// a spec-local group holding PEOPLE_EXPENSE_MANAGE, the payroll operator's only inside the InvoiceDetail feature
const expenseGroup = "PPL_SPEC_EXPENSE_MANAGE"

spec({
    stepwise: true,
    setupSpec() {
        login("john.doe")
        system(() => {
            call("create#moqui.security.UserGroup", {userGroupId: expenseGroup, description: "People spec: expense manager"})
            call("create#moqui.security.UserGroupPermission", {
                userGroupId: expenseGroup,
                userPermissionId: "PEOPLE_EXPENSE_MANAGE",
                fromDate: 0
            })
        })
        // Tomas (people.employee) claims a customer lunch and a taxi under his Retail employment and asks an advance, through
        // Mantle's own checks (the screens' transitions are the expenses area's grant); Hannah (people.manager) decides them
        asUser(users.employee, () =>
            system(() => {
                state.claim = invoke("mantle.account.InvoiceServices.create#ProjectExpenseInvoice", {
                    expenseClaim: true,
                    fromPartyId: ids.employeePartyId,
                    purpose: "Store opening visit"
                }).invoiceId
                for (const [type, description, amount] of [
                    ["ItemExpTravMealsEnt", "Lunch with the landlord", "64.20"],
                    ["ItemExpTravLocal", "Taxi to the new store", "35.80"]
                ])
                    invoke(E + "store#ClaimItem", {
                        invoiceId: state.claim,
                        itemTypeEnumId: type,
                        description,
                        itemDate: "2026-10-06",
                        amount,
                        merchantName: "Spec merchant",
                        receiptFile: type === "ItemExpTravMealsEnt" ? uploadedFile("Lunch.txt", "Customer lunch for two") : null
                    })
                state.submitted = invoke(E + "submit#Claim", {invoiceId: state.claim})
                state.advance = invoke(E + "request#Advance", {purpose: "Trade fair stand", amount: "150"}).employeeAdvanceId
            })
        )
    },
    cleanupSpec() {
        ec.message.clearErrors()
        login("john.doe")
    }
})

feature(
    "ExpenseClaimDetail as the manager deciding it: the expenses, Approve and Return, finance's part; approved from her notice, the invoice stays received",
    {
        when() {
            const rendered = asUser(users.manager, () => page("Expenses/ExpenseClaimDetail", {invoiceId: state.claim}))
            const notice = system(
                () =>
                    Array.from(
                        ec.entity
                            .find("moqui.security.user.NotificationMessage")
                            .condition({topic: "PeopleExpenseApproval", recordId: state.claim})
                            .list()
                    )[0]
            )
            const approved = asUser(users.manager, () =>
                system(() =>
                    invoke("org.moqui.ui.NotificationServices.approve#NotificationMessage", {
                        notificationMessageId: notice?.notificationMessageId
                    })
                )
            )
            // the tray's rows of her notice: the approval's detail shows the claim's total
            const tray = asUser(users.manager, () =>
                system(() =>
                    invoke("ironstone.commons.CommonsServices.decorate#Notifications", {
                        notificationList: [
                            {
                                notificationMessageId: notice?.notificationMessageId,
                                topic: notice?.topic,
                                canApprove: true,
                                message: JSON.parse(String(notice?.messageJson || "{}"))
                            }
                        ]
                    })
                )
            ).rows[0]
            const after = system(() => ({
                claim: ec.entity.find("mantle.humanres.expense.ExpenseClaim").condition("invoiceId", state.claim).one(),
                invoice: ec.entity.find("mantle.account.invoice.InvoiceAndOrganization").condition("direction", "payable").condition("invoiceId", state.claim).one()
            }))
            return {rendered, notice, tray, approved, after}
        },
        then({rendered, notice, tray, after}) {
            state.submitted.statusId == "EcsSubmitted" && state.submitted.receiptsMissing == 1
            rendered.status == 200 && rendered.errors.length == 0
            rendered.output.includes("Claim " + state.claim + ": Store opening visit")
            // Print is a screen link to the claim's print view in a new window, not a literal /apps URL
            const print = linkTo(rendered.output, "Expenses/ExpenseClaimPrint")
            print.includes("renderMode=html-print") && print.includes("invoiceId=" + state.claim)
            print.includes('target="_blank"')
            rendered.output.includes("Lunch with the landlord") && rendered.output.includes("Taxi to the new store")
            rendered.output.includes("Approve") &&
                rendered.output.includes("Return") &&
                rendered.output.includes("Finance and settlement")
            rendered.output.includes("Waiting for approval")
            // the notice's title names the claim, the person and the employer, never an amount; its detail the claim's total, no line
            String(notice.titleText).includes("expense claim " + state.claim + " of Tomas Lindqvist")
            !String(notice.titleText).includes("100.00") &&
                !String(notice.titleText).includes("$") &&
                !String(notice.messageJson).includes("64.2")
            JSON.parse(String(notice.messageJson)).amount == "100.00" && tray.summary.includes("100.00")
            after.claim.statusId == "EcsApproved" && after.invoice.statusId == "InvoiceReceived"
        }
    }
)

feature(
    "Expense claims as the employee: the new claim's form and his claim with finance, found by its state; Advances as the manager: his advance to decide",
    {
        when() {
            // filtered by its stage, under People's entity filters (the stage reads the claim with its invoice)
            const claims = asUser(users.employee, () =>
                page("Expenses/ExpenseClaims", {show: "mine", newClaim: "Y", stage: "approved"}, "html")
            )
            const advances = asUser(users.manager, () => page("Expenses/EmployeeAdvances", {show: "decide"}, "html"))
            return {claims, advances}
        },
        then({claims, advances}) {
            claims.status == 200 && claims.errors.length == 0
            claims.output.includes("New claim") && claims.output.includes("Make the claim") && claims.output.includes("Purpose")
            claims.output.includes(state.claim) && claims.output.includes("Approved: with finance")
            advances.status == 200 && advances.errors.length == 0
            advances.output.includes(state.advance) &&
                advances.output.includes("Trade fair stand") &&
                advances.output.includes("Tomas Lindqvist")
            advances.output.includes("Waiting for approval") && advances.output.includes("Approve")
        }
    }
)

feature(
    "Payroll's InvoiceDetail shows the claim's invoice to the payroll operator managing expenses; the claim's print and evidence bundle for a reader of it",
    {
        when() {
            let invoice = null
            try {
                system(() =>
                    call("create#moqui.security.UserGroupMember", {
                        userGroupId: expenseGroup,
                        userId: "BOSS_PPL_PAYROLL",
                        fromDate: ec.user.nowTimestamp
                    })
                )
                invoice = asUser(users.payroll, () => page("Payroll/InvoiceDetail", {invoiceId: state.claim}, "html"))
            } finally {
                system(() =>
                    ec.entity
                        .find("moqui.security.UserGroupMember")
                        .condition({userGroupId: expenseGroup, userId: "BOSS_PPL_PAYROLL"})
                        .updateAll({thruDate: ec.user.nowTimestamp})
                )
            }
            const printed = asUser(users.employee, () =>
                page("Expenses/ExpenseClaimPrint", {invoiceId: state.claim, renderMode: "html-print"}, "html-print")
            )
            const bundle = asUser(users.manager, () => {
                const out = ec.screen
                    .makeTest()
                    .rootScreen("component://mr-boss/screen/People.xml")
                    .render("Expenses/ExpenseClaimDetail/evidence", {invoiceId: state.claim}, null)
                ec.message.clearErrors()
                return {status: out.status, output: String(out.output || "")}
            })
            const evidence = asUser(users.manager, () => system(() => invoke(E + "get#ClaimEvidence", {invoiceId: state.claim})))
            const receipt = evidence.entries.find(entry => entry.path.endsWith("Lunch.txt"))
            return {invoice, printed, bundle, receipt}
        },
        then({invoice, printed, bundle, receipt}) {
            invoice.status == 200 && invoice.errors.length == 0
            invoice.output.includes("Expense claim invoice " + state.claim) && invoice.output.includes("Taxi to the new store")
            invoice.output.includes("Received: finance codes and approves it")
            printed.status == 200 && printed.output.includes("Expense claim " + state.claim + " · Tomas Lindqvist")
            printed.output.includes("Lunch with the landlord") && printed.output.includes("Hannah")
            bundle.status == 200 && bundle.output.startsWith("PK") && bundle.output.includes("Lunch.txt")
            ec.resource.digestBytes(receipt.contentBytes) == ec.resource.digestText("Customer lunch for two")
        }
    }
)

// the quick create kinds the user's shell offers from Commons
const newClaimOffered = username =>
    asUser(username, () => {
        const shell = JSON.parse(
            ec.screen.makeTest().rootScreen("component://webroot/screen/webroot.xml").render("shellData", {}, null).output
        )
        const commons = Array.from(shell.apps || []).find(app => app.name === "Commons")
        return Array.from(commons?.providers?.quickCreate || []).some(
            entry => entry.kind === "peopleNewClaim" && String(entry.url).includes("People/Expenses/ExpenseClaims")
        )
    })

// the claim's notice opens through Commons' openRecord (get#RecordLink): People's ExpenseClaimDetail for the manager who
// decides it, nothing for another app's user, who neither opens Expenses nor reads the claim (mr-marble MYA-UI-001: the
// notice opened People's page for an approver People does not open to)
feature("a claim's record link is People's claim page for its manager and none for another app's user", {
    when() {
        const link = username =>
            asUser(username, () =>
                system(() =>
                    invoke("ironstone.commons.PaletteServices.get#RecordLink", {
                        recordEntityName: "mantle.humanres.expense.ExpenseClaim",
                        id: state.claim
                    })
                )
            )
        return {manager: link(users.manager), otherApp: link(users.otherApp)}
    },
    then({manager, otherApp}) {
        manager.url == "/qapps/People/Expenses/ExpenseClaimDetail?invoiceId=" + state.claim
        otherApp.url == null
    }
})

feature("the New claim quick create: offered to the employee from Commons, not to a People user without self-service", {
    when() {
        return {offered: newClaimOffered(users.employee), notOffered: newClaimOffered(users.reader)}
    },
    then({offered, notOffered}) {
        offered && !notOffered
    }
})

// Retail keeps its books by its parent's accounting settings, which are outside the organizations of its employees: the employer's
// currency is found all the same, in what the form offers and where none is chosen
feature("an employee of a company whose accounting settings are its parent's asks an advance in that company's currency", {
    when() {
        const errors = asUser(users.employee, () =>
            page("Expenses/EmployeeAdvances/requestAdvance", {
                purpose: "Currency of the employer",
                amount: "25",
                operationKey: "PPL_SPEC_ADVANCE_CURRENCY"
            })
        ).errors
        const form = asUser(users.employee, () =>
            ec.artifactExecution.runAsUser("component://mr-boss/screen/People/Expenses.xml", () => invoke(E + "get#ClaimOptions"))
        )
        const advance = system(() =>
            ec.entity.find("mantle.humanres.expense.EmployeeAdvance").condition("purpose", "Currency of the employer").one()
        )
        const own = system(() =>
            ec.entity.find("mantle.ledger.config.PartyAcctgPreference").condition("organizationPartyId", ids.organizationId).count()
        )
        // taken back, so it waits on no one's list
        if (advance)
            asUser(users.employee, () =>
                system(() => invoke(E + "decide#Advance", {employeeAdvanceId: advance.employeeAdvanceId, decision: "withdraw"}))
            )
        return {errors, offered: form.employments.map(row => row.currencyUomId), currency: advance?.currencyUomId, own}
    },
    then({errors, offered, currency, own}) {
        own == 0
        errors == []
        offered == ["USD"]
        currency == "USD"
    }
})
