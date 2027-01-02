// A period with nothing in it closes in a moment, often before its page listens for the one message that says so: the page must
// say closed all the same, whether it hears the message, missed it, or has no socket. The months are AccountingClientFixtures'.
// Does not prove: the close dialog (the acceptance walk AccountingCloseWalk closes through it), nor a close that fails or takes
// minutes (ProgressAsync has the questions asked for those).
// Run: ./moq test-client mr-boss --serve --spec AccountingQuickClose
feature("the page of a period says that it is closed after each of several quick closes, with a socket and without one", {
    expect() {
        const page = browser.newPage({user: "finance.approve", viewport: {width: 1280, height: 900}, timeout: 5})
        page.allowProblems(/userPhoto\?userId=/)
        for (const [month, deaf] of [
            ["01", false],
            ["02", true],
            ["03", true]
        ]) {
            const period = {organizationPartyId: "BOSS_ACCT_ORG", timePeriodId: "QUICK_CLOSE_" + month}
            const path = "Accounting/PeriodClose/PeriodCloseDetail"
            page.goto(
                "/qapps/" +
                    path +
                    "?" +
                    Object.entries(period)
                        .map(one => one.join("="))
                        .join("&")
            )
            // what the dialog's form does: the close asked for, then the page read again
            page.evaluate(
                async ({url, params, deaf}) => {
                    if (deaf) moqui.webrootVue.notificationClient.registerListener = () => () => true
                    await moqui.request(url, {method: "POST", params})
                    moqui.webrootVue.reloadSubscreens()
                    return true
                },
                {
                    url: "/apps/" + path + "/closePeriod",
                    params: {...period, changeReason: "Quick close", operationKey: "quick-" + month},
                    deaf
                }
            )
            page.waitFor(() => document.querySelector(".m-record-status")?.innerText.includes("Closed"))
            const text = page.text()
            assert(
                text.includes("This period is closed") && !text.includes("The close goes on"),
                "month " + month + " is shown as closed"
            )
            assert.equal(
                page.getByRole("button", {name: "Close period", exact: true}).count(),
                0,
                "month " + month + " offers no close"
            )
        }
    }
})
