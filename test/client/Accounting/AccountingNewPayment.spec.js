// New payment for a user of several organizations with none chosen: the page is a server-static screen, whose template the browser
// draws from names alone, and the organization picker in it is the one of all Accounting's pages.
// Run: ./moq test-client mr-boss --serve --spec AccountingNewPayment
feature("New payment lets a user of several organizations choose one, then has the payment's form", {
    expect() {
        const page = browser.newPage({user: "john.doe", viewport: {width: 1280, height: 900}, timeout: 5})
        page.allowProblems(/userPhoto\?userId=/)
        page.goto("/qapps/Accounting/QuickCreate/NewPayment")
        page.waitFor(() => document.body.innerText.includes("Choose the organization of the payment."))
        assert.deepEqual(
            page.evaluate(() => Array.from(document.querySelectorAll("form .q-field__label")).map(el => el.innerText.trim())),
            ["Organization"]
        )
        page.goto("/qapps/Accounting/QuickCreate/NewPayment?organizationPartyId=ORG_ZIZI_SERVICES")
        page.waitFor(() => !document.body.innerText.includes("Choose the organization of the payment."))
        assert(page.evaluate(() => document.querySelectorAll("form .q-field__label").length) > 3, "the payment's form is there")
    }
})
