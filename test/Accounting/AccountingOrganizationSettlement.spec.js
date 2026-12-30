// The report of what organizations owe each other, its settlement reviewed and confirmed on its screen, and the reversal. The
// rules are Mantle's (OrganizationSettlement.spec.js); this checks the app's grants, choices and pages.
const helper = ec.resource.script("component://mr-boss/test/Accounting/AccountingSpecLib.js")
const fixtures = () => ec.resource.script("component://mr-mantle/test/account/AccountingSettlementFixtures.js")
const org = helper.ids.organizationPartyId
const ledger = "mantle.ledger.LedgerServices."
let other
function owe(organizationPartyId, otherPartyId, type, flag) {
    const {acctgTransId} = helper.call(ledger + "create#AcctgTrans", {acctgTransTypeEnumId: "AttInternal", organizationPartyId, otherPartyId,
        transactionDate: ec.user.nowTimestamp, amountUomId: "USD", description: "Due between organizations"})
    const due = type === "GatDueToOrg" ? "217000000" : "127000000"
    helper.call(ledger + "create#AcctgTransEntry", {acctgTransId, amount: "25", glAccountId: due, glAccountTypeEnumId: type, debitCreditFlag: flag})
    helper.call(ledger + "create#AcctgTransEntry", {acctgTransId, amount: "25", glAccountId: flag === "C" ? "550000000" : "412000000",
        debitCreditFlag: flag === "C" ? "D" : "C"})
    helper.call(ledger + "post#AcctgTrans", {acctgTransId, reviewed: true})
}
spec({
    setupSpec() {
        login("john.doe")
        ec.artifactExecution.disableAuthz()
        other = fixtures().fixtures("BOSS_DUE")
        owe(org, other.org, "GatDueToOrg", "C")
        owe(other.org, org, "GatDueFromOrg", "D")
        for (const username of ["finance.treasury", "finance.admin"]) {
            const {partyId} = fixtures().lib.one("moqui.security.UserAccount", {username})
            helper.call("create#mantle.party.PartyRelationship", {fromPartyId: partyId, toPartyId: other.org, relationshipTypeEnumId: "PrtAgent", fromDate: 0})
        }
        const {paymentMethodId} = helper.call("mantle.account.PaymentMethodServices.create#BankAccount", {ownerPartyId: other.org, bankName: "Due bank",
            routingNumber: "021000021", accountNumber: "7770005555", typeEnumId: "BatChecking", currencyUomId: "USD"})
        fixtures().lib.one("mantle.account.method.PaymentMethod", {paymentMethodId}).set("glAccountId", "111100000").set("fromDate", new Date(0)).update()
        other.bankId = paymentMethodId
    },
    cleanupSpec() {
        login("john.doe")
        ec.artifactExecution.disableAuthz()
        if (other) fixtures().base.cleanupLocks(other.org)
    }
})
const path = "Payments/OrganizationSettlement"
// through the web root, where the links to the app's other screens resolve
function report() {
    const page = ec.screen.makeTest().rootScreen("component://webroot/screen/webroot.xml").renderMode("html")
        .render("apps/Accounting/Reports/OrganizationBalances", {organizationPartyId: org, lastStandalone: "-4"}, null)
    return {output: String(page.output), errors: Array.from(page.errorMessages || [])}
}
feature("treasury settles what two organizations owe each other from its screen and reverses it", {
    when() {
        const pair = {organizationPartyId: org, otherOrganizationPartyId: other.org, currencyUomId: "USD"}
        const balances = helper.asUser("finance.admin", report, true, null)
        // with one organization chosen a user works in that one alone
        const narrowed = helper.asUser("finance.treasury", () => helper.page(path, pair, "html"))
        return helper.asUser("finance.treasury", () => {
            const entry = helper.page(path, pair, "html")
            const choice = (organizationPartyId, id) => {
                const options = helper.call("ironstone.accounting.AccessServices.get#Choices", {choice: "internalTransferMethods", organizationPartyId,
                    currencyUomId: "USD", effectiveDate: ec.l10n.format(ec.user.nowTimestamp, "yyyy-MM-dd")}).options
                return Array.from(options).find(row => String(row.value).startsWith(id + "~"))?.value
            }
            const refused = helper.page(path + "/previewSettlement", {...pair, fromMethodToken: choice(org, "BOSS_ACCT_PAY_CASH"),
                toMethodToken: choice(other.org, other.bankId), effectiveDate: ec.l10n.format(ec.user.nowTimestamp, "yyyy-MM-dd"),
                referenceNumber: "DUE-25", reason: "Monthly settlement"})
            if (refused.errors.length) throw new Error(refused.errors.join("; "))
            const {paymentReviewId: previewId} = ec.entity.find("mantle.account.payment.PaymentReview").condition("previewKindEnumId", "PrkOrgSettlement")
                .orderBy("-paymentReviewId").disableAuthz().useCache(false).list()[0]
            const context = () => helper.call("ironstone.accounting.PaymentScreenServices.get#OrganizationSettlementContext", {previewId})
            const {review} = context()
            const reviewed = helper.page(path, {previewId}, "html")
            helper.page(path + "/confirmSettlement", review.confirmParameters)
            const done = context()
            const reversed = helper.page(path + "/reverseSettlement", {...pair, previewId, paymentId: done.review.paymentId, reason: "Wrong bank",
                reversalDate: ec.l10n.format(ec.user.nowTimestamp, "yyyy-MM-dd")}, "tui")
            const reversals = Array.from(ec.entity.find("mantle.ledger.transaction.AcctgTrans").condition("paymentId", done.review.paymentId)
                .condition("reverseOfAcctgTransId", "is-not-null", null).disableAuthz().list()).length
            return {balances, narrowed, entry, reviewed, review, done, reversed, reversals, after: context()}
        }, true, null)
    },
    then({balances, narrowed, entry, reviewed, review, done, reversed, reversals, after}) {
        balances.errors == []
        balances.output.includes("BOSS_DUE finance organization") && balances.output.includes(path + "?")
        narrowed.output.includes("not available") && !narrowed.output.includes("Review settlement")
        entry.errors == []
        entry.output.includes("Review settlement") && entry.output.includes("BOSS_DUE finance organization $25.00")
        reviewed.errors == []
        reviewed.output.includes("Confirm settlement") && review.canConfirm
        done.review.hasResults && done.review.paymentId && done.settlement.maySettle === false
        done.settlement.rows.length === 1 && done.settlement.rows[0].mayReverse && done.settlement.rows[0].reversalDate === "" && reversals === 2
        after.settlement.maySettle && after.settlement.rows[0].statusText === "Void"
        // the page drawn in place no longer shows the settlement that was undone
        JSON.parse(reversed.output).screenParameters.previewId === ""
    }
})
