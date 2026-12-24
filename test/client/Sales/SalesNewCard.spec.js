// New card in the live client (Shared/OrderDetail/NewCard.qvue, OrderCardWindow.js): the window opens in the click, its pages work under
// their own Content-Security-Policy, and what it tells of itself has the server asked. SalesClientFixtures makes the order; its gateway
// is the test one, whose page has buttons in place of a card's number. Who may add a card, and the pages' policies, are OrderNewCard's
// (server); a window that is cut off from its page is webroot's MoquiLib (windowTask).
const order = "Client spec new card"
let page = null
spec({
    setupSpec() {
        page = browser.newPage({user: "sales.rep", viewport: {width: 1280, height: 1000}, timeout: 30})
        page.allowProblems(/userPhoto\?userId=/)
    }
})
const dialogHas = text => page.waitFor(text => (document.querySelector(".q-dialog")?.innerText || "").includes(text), {arg: text})
const press = name => page.getByRole("dialog").getByRole("button", {name, exact: true}).click()
// the window's page is of this server, so the page that opened it can press its button as the user would
const inWindow = text =>
    page.waitFor(
        text => {
            const button = [...(window.cardWindow?.document?.querySelectorAll("button") || [])].find(
                row => row.innerText === text
            )
            if (button) button.click()
            return !!button
        },
        {arg: text}
    )

feature(
    "a card entered in the window is chosen in the Payment dialog with what was typed there; a window closed or blocked adds none",
    {
        expect() {
            page.goto("/qapps/Sales/Orders/Orders").status == 200
            page.getByText(order, {exact: true}).first().click()
            page.waitForURL(/OrderDetail/)
            page.getByRole("button", {name: "Payment", exact: true}).click()
            dialogHas("New card")
            page.fill(".q-dialog input[name=amount]", "7.25")
            page.evaluate(() => {
                const open = window.open
                window.blockWindows = true
                window.open = (...args) => (window.cardWindow = window.blockWindows ? null : open.apply(window, args))
                return true
            }) == true
            press("New card")
            // neither answer is chosen for the user
            page.getByRole("dialog").getByRole("button", {name: "Enter the card", exact: true}).isEnabled() == false
            page.getByText("Keep it for later orders.").click()
            press("Enter the card")
            dialogHas("The browser blocked the window")

            page.evaluate(() => (window.blockWindows = false)) == false
            press("Enter the card")
            dialogHas("Finish in the window")
            page.waitFor(
                () => window.cardWindow.document.querySelector("button[name=choice]") && (window.cardWindow.close(), true)
            )
            dialogHas("No card was added")

            press("Enter the card")
            inWindow("Mastercard ending 4444")
            dialogHas("Added: ")
            const form = page.evaluate(() => {
                const dialog = document.querySelector(".q-dialog")
                return {
                    amount: dialog.querySelector("input[name=amount]").value,
                    text: dialog.innerText,
                    closed: window.cardWindow.closed
                }
            })
            form.text.includes("ending 4444") && form.amount == "7.25" && form.closed == true
        }
    }
)
