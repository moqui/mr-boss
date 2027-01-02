// Entity Watch in two browsers (mr-moqui docs/logic/Entity-Watch.md), an acceptance walk: two people with one opportunity open see
// each other, one is told of what the other saved and applies it, they fill in its form together and one saves for both; a
// Knowledge page one of them edits goes live for the other, who writes in it too, as one version; and a work item one of a project's
// team adds is told on the other's backlog. The rules are the regression specs WatchPeople (framework), WebrootWatch and
// WebrootTogether (webroot), RecordArrivals (Mantle), KnowledgeLive and FollowedScreens (here).
// Run: ./moq accept mr-boss --spec EntityWatchWalk
const OPPORTUNITY = "/qapps/Sales/Pipeline/OpportunityDetail?salesOpportunityId=BOSS_SAL_OPP_FABRIKAM_LINE"
const BACKLOG = "/qapps/Projects/WorkItems/Backlog?rootWorkEffortId=IRON"
const KNOWLEDGE = "/qapps/Commons/Knowledge?wikiSpaceId=ZZW_SVC&pagePath=Thermostat%20calibration%20offset"
let john, sales
const open = user => {
    const page = browser.newPage({user, viewport: {width: 1280, height: 1000}, timeout: 30})
    page.allowProblems(/userPhoto\?userId=/)
    return page
}
spec({
    setupSpec() {
        john = open("john.doe")
        sales = open("sales.admin")
    }
})

const shows = (page, selector, text) =>
    page.waitFor(
        ([selector, text]) => Array.from(document.querySelectorAll(selector)).some(el => (el.value || el.innerText || "").includes(text)),
        {arg: [selector, text]}
    )
// who else is here: the chip opens the window that says it
const sees = (page, text) =>
    page.waitFor(
        text => {
            const people = Array.from(document.querySelectorAll(".m-watch-person"))
            const chip = document.querySelector("[data-watch=people]")
            if (!people.length && chip) chip.click()
            return people.some(el => el.innerText.includes(text))
        },
        {arg: text}
    )
const press = (page, selector) => {
    page.waitFor(selector => !!document.querySelector(selector), {arg: selector})
    page.evaluate(selector => {
        document.querySelector(selector).click()
        return true
    }, selector)
}
// a button of the page by its words
const button = (page, words) =>
    page.evaluate(words => {
        const found = Array.from(document.querySelectorAll("main button")).find(el => el.innerText.trim().endsWith(words))
        if (found) found.click()
        return !!found
    }, words)
// text typed at the start or the end of what an element holds, as the keys do it
const type = (page, selector, text, atEnd) =>
    page.evaluate(
        ([selector, text, atEnd]) => {
            const el = document.querySelector(selector)
            el.focus()
            if (el.setSelectionRange) el.setSelectionRange(atEnd ? el.value.length : 0, atEnd ? el.value.length : 0)
            else {
                const range = document.createRange()
                range.selectNodeContents(el)
                range.collapse(!atEnd)
                const selection = getSelection()
                selection.removeAllRanges()
                selection.addRange(range)
            }
            return document.execCommand("insertText", false, text)
        },
        [selector, text, atEnd]
    )

feature("two people at an opportunity see each other, and one applies what the other saved", {
    expect() {
        john.goto(OPPORTUNITY).status == 200
        sales.goto(OPPORTUNITY).status == 200
        sees(john, "Sales Administrator")
        sees(sales, "John Doe")
        const name = "Fabrikam line " + Date.now()
        button(sales, "Edit") == true
        sales.fill("input[name=opportunityName]", name)
        sees(john, "editing")
        sales.locator("[role=dialog]").getByRole("button", {name: "Save", exact: true}).click()
        shows(john, ".m-watch-notice", "Sales Administrator changed what this page shows")
        john.text().includes(name) == false
        press(john, "[data-watch=apply]")
        shows(john, "main", name)
        sales.evaluate(() => !!moqui.watch.state.notice) == false
    }
})

feature("they fill in its form together: what each types in one text stays, and one saves it for both", {
    expect() {
        const area = "[role=dialog] textarea[name=description]"
        for (const page of [john, sales]) {
            button(page, "Edit") == true
            page.waitFor(area => !!document.querySelector(area), {arg: area})
        }
        press(sales, "[data-watch=together]")
        shows(john, "[data-watch=together-told]", "Sales Administrator")
        press(john, "[data-watch=together]")
        // a number for each: in an empty description, what both type at one place with much the same in it is taken for one text
        const [first, last] = [Date.now(), Date.now() + 5551234567].map(String)
        // neither waits for the other
        type(sales, area, "First " + first + ". ", false) == true
        type(john, area, " Last " + last + ".", true) == true
        for (const page of [john, sales]) {
            shows(page, area, "First " + first + ".")
            shows(page, area, "Last " + last + ".")
        }
        john.evaluate(area => document.querySelector(area).value, area) ==
            sales.evaluate(area => document.querySelector(area).value, area)
        john.locator("[role=dialog]").getByRole("button", {name: "Save", exact: true}).click()
        // the other's form stands on what was saved, with nothing asked
        sales.waitFor(() => moqui.screenForms.filter(form => form.coEdit).every(form => !moqui.watch.typedNames(form).length))
        sales.evaluate(() => !!moqui.watch.state.notice) == false
        sales.goto(OPPORTUNITY).status == 200
        shows(sales, "main", "Last " + last + ".")
    }
})

feature("a Knowledge page goes live for who reads it, both write, and one version is made of it", {
    expect() {
        const text = ".m-coedit .ProseMirror[contenteditable=true]"
        john.goto(KNOWLEDGE).status == 200
        sales.goto(KNOWLEDGE).status == 200
        sees(john, "Sales Administrator")
        const stamp = String(Date.now())
        button(sales, "Edit") == true
        sales.waitFor(text => !!document.querySelector(text), {arg: text})
        type(sales, ".m-coedit .ProseMirror p", "First " + stamp + ". ", false) == true
        shows(john, "#boss-knowledge-following", "Others are writing this page")
        shows(john, ".m-coedit .ProseMirror", "First " + stamp)
        shows(john, ".m-coedit .collaboration-carets__label", "Sales Administrator")
        type(john, ".m-coedit .ProseMirror p", " Last " + stamp + ".", true) == true
        shows(sales, ".m-coedit .ProseMirror", "Last " + stamp)
        button(sales, "Done") == true
        shows(sales, "#boss-knowledge-live", "See it live")
        button(john, "Done") == true
        for (const page of [john, sales]) {
            shows(page, "main", "Edited together by")
            page.text().includes("First " + stamp) && page.text().includes("Last " + stamp)
            page.evaluate(() => !!moqui.watch.state.notice) == false
        }
    }
})

feature("a work item that one of a project's team adds is told on the other's backlog, and is there when they take it in", {
    expect() {
        const joe = open("joe.developer")
        for (const page of [john, joe]) {
            page.goto(BACKLOG).status == 200
            page.waitFor(() => !!document.getElementById("boss-backlog-add"))
        }
        const title = "Told of " + Date.now()
        john.locator("#boss-backlog-add").fill("Half a title")
        joe.locator("#boss-backlog-add").fill(title)
        joe.keyboard.press("Enter")
        shows(joe, ".boss-backlog-row", title)
        shows(john, "[data-watch=lists]", "Something changed: refresh")
        john.text().includes(title) == false
        press(john, "[data-watch=lists]")
        shows(john, ".boss-backlog-row", title)
        john.evaluate(() => document.getElementById("boss-backlog-add").value) == "Half a title"
        // one's own is no news
        joe.evaluate(() => moqui.watch.state.lists) == 0
        joe.close()
    }
})
