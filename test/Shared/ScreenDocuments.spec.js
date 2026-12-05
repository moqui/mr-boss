// The screens' help (data/BossScreenDocumentData.xml): every row names a screen and a document that exist; a document on a
// screen is in the menu data at that screen's level, with its path, so the help of a subscreen lists it too (Budgets' on
// Budget controls), after the screen's own; and the screen's screenDoc sends the document as HTML. No screen render: the
// rows, the menu data and the transition only.
// Run: ./moq test mr-boss --spec ScreenDocuments
const webroot = "component://webroot/screen/webroot.xml"

function get(path, parameters) {
    const str = ec.screen.makeTest().rootScreen(webroot).render(path, parameters || {}, null)
    ec.message.clearErrors()
    return {status: str.status, output: String(str.output || "")}
}

spec({
    setupSpec() {
        login("john.doe")
    }
})

feature("Budget controls lists the Budgets document from the screen above it, and that screen's screenDoc sends it", {
    when() {
        const menu = JSON.parse(get("menuData/apps/Accounting/Budgets/BudgetControls").output)
        const docs = menu.flatMap((level) => level.screenDocList || [])
        return {docs, doc: get("apps/Accounting/Budgets/screenDoc", {docIndex: "200"})}
    },
    then({docs, doc}) {
        docs.some((d) => d.title == "Budgets" && d.index == 200 && d.path == "/apps/Accounting/Budgets")
        doc.status == 200
        doc.output.includes("<h2") && doc.output.includes("Budgets")
    },
})

feature("every help row of mr-boss names a screen and a document that exist, with a title", {
    when() {
        const wasDisabled = ec.artifactExecution.disableAuthz()
        let rows
        try {
            rows = ec.entity.find("moqui.screen.ScreenDocument").condition("screenLocation", "like", "component://mr-boss/%").list()
        } finally {
            if (!wasDisabled) ec.artifactExecution.enableAuthz()
        }
        const exists = (location) => ec.resource.getLocationReference(location).exists
        return {count: rows.size(), bad: Array.from(rows).filter((row) => !row.docTitle || !exists(row.screenLocation) ||
            !exists(row.docLocation)).map((row) => `${row.screenLocation} ${row.docIndex} ${row.docLocation}`)}
    },
    then({count, bad}) {
        count > 50
        bad.length == 0
    },
})
