// Banking screens over the demo's operating account (BOSS_ACCT_BANK): what each page shows for treasury, from the
// statement review to a finished statement, the open lines with the rules' suggestions, a rule's test and a
// stored-value account. The rules themselves are tested in mr-mantle's AccountingBankReconciliation.
const helper = () => ec.resource.script("component://mr-boss/test/Accounting/AccountingSpecLib.js")
const rec = "mantle.account.ReconciliationServices."
const bank = "BOSS_ACCT_BANK"
function asTreasury(run) {
    return helper().asUser("finance.treasury", run, false)
}
function call(service, parameters) {
    return helper().call(service, parameters)
}

feature("a reviewed statement shows its new, duplicate and rejected rows and the import of the new ones", {
    when() {
        return asTreasury(() => {
            const text = ["Date,Description,Amount", "2025-01-10,Screen review deposit,40.00", "not a day,Broken,1.00"].join("\n")
            const first = call(rec + "review#StatementImport", {
                paymentMethodId: bank,
                formatEnumId: "SifCsv",
                statementText: text
            })
            const review = helper().page("Banking/StatementImport", {statementImportId: first.statementImportId})
            call(rec + "commit#StatementImport", {statementImportId: first.statementImportId})
            const again = call(rec + "review#StatementImport", {
                paymentMethodId: bank,
                formatEnumId: "SifCsv",
                statementText: text
            })
            return {
                review,
                imported: helper().page("Banking/StatementImport", {statementImportId: first.statementImportId}),
                again: helper().page("Banking/StatementImport", {statementImportId: again.statementImportId}),
                start: helper().page("Banking/StatementImport", {paymentMethodId: bank})
            }
        })
    },
    then({review, imported, again, start}) {
        review.errors.length == 0
        review.output.includes("Review the statement") && review.output.includes("Import 1 new lines")
        review.output.includes("Screen review deposit") && review.output.includes("is not a date")
        imported.output.includes("1 lines were imported") && imported.output.includes("Open the bank account")
        again.output.includes("Duplicate") && !again.output.includes("Import 1 new lines")
        start.output.includes("Statement file") && start.output.includes("Or paste the statement")
    }
})
feature("a statement session shows its figures and lines, and finishes at zero difference", {
    when() {
        return asTreasury(() => {
            const day = n => new Date(2025, 1, n, 12).getTime()
            for (const [fitId, amount, n] of [
                ["SCREEN-FEB-1", "30", 3],
                ["SCREEN-FEB-2", "-5", 4]
            ])
                call(rec + "create#PaymentMethodTrans", {paymentMethodId: bank, fitId, transAmount: amount, postedDate: day(n)})
            const session = call(rec + "create#Reconciliation", {
                paymentMethodId: bank,
                statementReference: "February screen statement",
                statementFromDate: "2025-02-01",
                statementThruDate: "2025-02-28",
                openingBalance: 100,
                closingBalance: 125
            })
            const parameters = {bankReconciliationId: session.bankReconciliationId}
            const open = helper().page("Banking/ReconciliationDetail", parameters)
            for (const fitId of ["SCREEN-FEB-1", "SCREEN-FEB-2"])
                call(rec + "noReconcile#PaymentMethodTrans", {paymentMethodId: bank, fitId, noReconcileReason: "Screen spec"})
            call(rec + "store#Reconciliation", {
                bankReconciliationId: session.bankReconciliationId,
                clearFitIdList: ["SCREEN-FEB-1", "SCREEN-FEB-2"]
            })
            const cleared = helper().page("Banking/ReconciliationDetail", parameters)
            call(rec + "finish#Reconciliation", parameters)
            const list = call("ironstone.accounting.BankServices.find#Reconciliations", {
                organizationPartyId: helper().ids.organizationPartyId,
                paymentMethodId: bank
            })
            return {
                open,
                cleared,
                finished: helper().page("Banking/ReconciliationDetail", parameters),
                row: list.records.find(row => row.bankReconciliationId === session.bankReconciliationId),
                listPage: helper().page("Banking/Reconciliations", {paymentMethodId: bank})
            }
        })
    },
    then({open, cleared, finished, row, listPage}) {
        open.errors.length == 0
        open.output.includes("February screen statement") && open.output.includes("Finish statement")
        open.output.includes("Match") && open.output.includes("Not reconciled") && open.output.includes("Clear selected")
        cleared.output.includes("Unclear")
        finished.output.includes("Finished") && !finished.output.includes("Edit statement")
        row.statusText == "Finished" && toDecimal(row.difference).isZero() && toDecimal(row.clearedTotal).eq(25)
        listPage.output.includes("February screen statement")
    }
})
// The bank account is read by the administrator, who also approves payment runs, so its bank files show (Big-Reviews1
// C1-10): Mantle's BankOutputFiles spec has the services' refusals. An open line reviewed as a receipt shows its review
// on the open lines, and treasury records it with authorization on (Big-Reviews1 C1-3; Mantle's AccountingBankReconciliation
// has the rules and refusals)
feature("open lines show the rules' suggestions and a line's payment under review, and a rule's test names what it would do", {
    when() {
        asTreasury(() =>
            call(rec + "create#PaymentMethodTrans", {
                paymentMethodId: bank,
                fitId: "SCREEN-RECEIPT",
                transAmount: "42.00",
                postedDate: ec.user.nowTimestamp,
                transName: "SCREEN CUSTOMER WIRE"
            })
        )
        const review = {
            reviewPaymentMethodId: bank,
            reviewFitId: "SCREEN-RECEIPT",
            reviewKind: "receipt",
            reviewPartyId: "BOSS_ACCT_PAY_CUSTOMER"
        }
        const fileId = ec.service
            .sync()
            .name("create#mantle.account.method.PaymentMethodFile")
            .parameters({
                paymentMethodId: bank,
                fileTypeEnumId: "PmftNacha",
                fileDate: ec.user.nowTimestamp,
                entryCount: 2,
                creditAmountTotal: "125.50",
                fileText: "FILE"
            })
            .disableAuthz()
            .call().paymentMethodFileId
        const pages = asTreasury(() => {
            const organizationPartyId = helper().ids.organizationPartyId
            return {
                open: helper().page("Banking/UnmatchedTransactions", review),
                test: helper().page("Banking/BankRules", {testRuleId: "BOSS_ACCT_RULE_CUSTOMER"}),
                accounts: helper().page("Banking/BankAccounts"),
                organizationPartyId
            }
        })
        pages.detail = helper().asUser("finance.admin", () =>
            helper().page("Banking/BankAccountDetail", {paymentMethodId: bank, lineState: "open"})
        )
        // Add bank account asks for a recent sign-in (mr-moqui docs/security/Recent-Auth.md, "Money")
        pages.added = [6, 1].map(minutes =>
            asTreasury(() => {
                signedInAgo(minutes)
                const {organizationPartyId} = helper().ids
                const sent = ec.screen
                    .makeTest()
                    .rootScreen("component://mr-boss/screen/Accounting.xml")
                    .render(
                        "Banking/BankAccounts/createBankAccount",
                        {organizationPartyId, description: "Asked account", bankName: "Asked", typeEnumId: "BatChecking", routingNumber: "021000021",
                            accountNumber: "0246813579", currencyUomId: "USD"},
                        "post"
                    )
                const made = ec.entity.find("mantle.account.method.PaymentMethod").condition({ownerPartyId: organizationPartyId, description: "Asked account"})
                return [Array.from(sent.errorMessages || []).join(" ").includes("Confirm it is you"), Number(made.disableAuthz().count())]
            })
        )
        pages.fileId = fileId
        pages.answer = asTreasury(() =>
            helper().page(
                "Banking/UnmatchedTransactions/recordLinePayment",
                {...review, paymentMethodId: bank, fitId: "SCREEN-RECEIPT", kind: "receipt", partyId: "BOSS_ACCT_PAY_CUSTOMER"},
                "tui"
            )
        )
        pages.line = ec.entity
            .find("mantle.account.method.PaymentMethodTrans")
            .condition({paymentMethodId: bank, fitId: "SCREEN-RECEIPT"})
            .disableAuthz()
            .one()
        pages.recorded = ec.entity.find("mantle.account.payment.Payment").condition("paymentId", pages.line.paymentId).disableAuthz().one()
        return pages
    },
    then({open, detail, test, accounts, fileId, recorded, answer, line, added}) {
        added == [[true, 0], [false, 1]]
        open.errors.length == 0
        open.output.includes("PAYMENT CUSTOMER WIRE") && open.output.includes("Payment customer receipts")
        open.output.includes("Apply rules") && open.output.includes("Record as payment")
        open.output.includes("Review: Receipt from bank line SCREEN-RECEIPT") && open.output.includes("$42.00")
        recorded.paymentId != null && toDecimal(recorded.amount).eq(42) && line.paymentId == recorded.paymentId
        // the line's review is over: the page drawn in place no longer asks for it
        answer.errors == []
        const answered = JSON.parse(answer.output).screenParameters
        ;["reviewPaymentMethodId", "reviewFitId", "reviewKind", "reviewPartyId"].every(name => !answered[name] && name in answered)
        detail.errors.length == 0
        detail.output.includes("MONTHLY SERVICE FEE") && detail.output.includes("Reconcile")
        detail.output.includes("Bank files") && detail.output.includes(fileId) && detail.output.includes("Not sent")
        detail.output.includes("125.50") && detail.output.includes("Cancel file") && detail.output.includes("Download")
        test.output.includes("Test of Payment customer receipts") && test.output.includes("Nothing was changed")
        accounts.output.includes("Operating account") && accounts.output.includes("Add bank account")
    }
})
feature("the open lines of an organization without a bank account say so, and lead to where one is added", {
    when() {
        const organizationPartyId = "BOSS_ACCT_NEWCO"
        return helper().asUser(
            "finance.admin",
            () => ({page: helper().page("Banking/UnmatchedTransactions", {organizationPartyId})}),
            false,
            organizationPartyId
        )
    },
    then({page}) {
        page.errors.length == 0
        page.output.includes("This organization has no bank accounts yet")
        page.output.includes(">Bank accounts<")
        !page.output.includes("Open lines</")
    }
})
feature("a stored-value account is created and its deposit shows in its transactions", {
    when() {
        return asTreasury(() => {
            const finAccountId = call("mantle.account.FinancialAccountServices.create#FinancialAccount", {
                organizationPartyId: helper().ids.organizationPartyId,
                finAccountTypeId: "CustomerCredit",
                finAccountName: "Screen store credit",
                ownerPartyId: "BOSS_ACCT_PAY_CUSTOMER"
            }).finAccountId
            call("mantle.account.FinancialAccountServices.deposit#FinancialAccount", {finAccountId, amount: "25"})
            return {
                list: helper().page("Banking/FinancialAccounts"),
                detail: helper().page("Banking/FinancialAccountDetail", {finAccountId})
            }
        })
    },
    then({list, detail}) {
        list.errors.length == 0 && list.output.includes("Screen store credit") && list.output.includes("New account")
        detail.errors.length == 0 && detail.output.includes("Screen store credit") && detail.output.includes("Deposit")
        detail.output.includes("Balance after")
    }
})
