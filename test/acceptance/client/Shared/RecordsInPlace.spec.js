// The task and the order pages have update-in-place: a save draws what changed and keeps the rest of the page, with what is typed in
// it, and the next save goes on from the record as it is by then. The rules of it are webroot's WebrootInPlace; what each save shows
// is the server specs' of the pages.
const COMMENT = ".m-record-panel-chatter [contenteditable=true]"
let page = null
spec({
    setupSpec() {
        page = browser.newPage({user: "john.doe", viewport: {width: 1300, height: 1000}, timeout: 20})
        page.allowProblems(/userPhoto\?userId=/)
    }
})
// the page with a comment half typed and its header marked
const start = url => {
    page.goto(url)
    page.locator(COMMENT).first().click()
    page.keyboard.type("half a comment")
    page.evaluate(() => {
        document.querySelector(".m-record-header").marked = true
        return true
    })
}
const button = name => page.getByRole("button", {name, exact: true}).first()
// the dialog's field gets the text and the dialog is saved; the comment, once the header of before shows the text
const save = (field, text) => {
    page.fill(".q-dialog input[name=" + field + "]", text)
    page.getByRole("dialog").getByRole("button", {name: "Save", exact: true}).click()
    page.waitFor(
        text => !document.querySelector(".q-dialog") && document.querySelector(".m-record-header").innerText.includes(text),
        {arg: text}
    )
    return page.evaluate(
        comment => document.querySelector(".m-record-header").marked && document.querySelector(comment).innerText.trim(),
        COMMENT
    )
}

feature("a task's Edit dialog saves twice in the page that is shown", {
    expect() {
        start("/qapps/Projects/WorkItems/WorkItemDetail?workEffortId=IRON-9")
        button("Edit").click()
        save("title", "In place once") == "half a comment"
        button("Edit").click()
        save("title", "In place twice") == "half a comment"
    }
})

feature("a quote's Edit dialog, in its More menu, saves twice in the page that is shown", {
    expect() {
        start("/qapps/Sales/Orders/OrderDetail?orderId=BOSS_SAL_QTE_FABRIKAM")
        button("More").click()
        page.locator(".q-menu").getByText("Edit quote", {exact: true}).click()
        save("orderName", "In place once") == "half a comment"
        button("More").click()
        page.locator(".q-menu").getByText("Edit quote", {exact: true}).click()
        save("orderName", "In place twice") == "half a comment"
    }
})
