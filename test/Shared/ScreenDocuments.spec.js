// The screens' help (data/BossScreenDocumentData.xml): every row names a screen and a document that exist; a document on a
// screen is in the menu data at that screen's level, with its path, so the help of a subscreen lists it too (Budgets' on
// Budget controls), after the screen's own; and the screen's screenDoc sends the document as HTML. No screen render: the
// rows, the menu data and the transition only. An agent reads a screen's help with screen_help (the framework's
// ShellServices.get#ScreenHelp, Big-Reviews1 B-13) for a screen its user may open, and never another's.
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

// Big-Reviews1 B-13: the help of a screen as an agent's read tool: Budgets' markdown for its reader, nothing for a user who may not
// open Accounting, and the tool a read on both surfaces
feature("an agent reads a screen's help as its user may open the screen, and none of a screen the user may not open", {
    when() {
        const help = (username) => {
            login(username)
            const wasDisabled = ec.artifactExecution.authzDisabled()
            ec.artifactExecution.enableAuthz()
            try {
                return ec.service.sync().name("org.moqui.ui.ShellServices.get#ScreenHelp").parameters({screenPath: "/apps/Accounting/Budgets?x=1"}).call()
            } finally {
                if (wasDisabled) ec.artifactExecution.disableAuthz()
                ec.message.clearErrors()
                login("john.doe")
            }
        }
        const tool = ec.entity.find("moqui.agent.AgentToolExposure").condition("toolName", "screen_help").disableAuthz().one()
        return {reader: help("john.doe"), outsider: help("warehouse.read"), tool}
    },
    then({reader, outsider, tool}) {
        reader.found && reader.screenPath == "/apps/Accounting/Budgets"
        reader.helpList[0].title == "Budgets" && reader.helpList[0].text.includes("## ") && !reader.helpList[0].text.includes("<h2")
        outsider.found === false && outsider.helpList.length == 0
        tool.classificationEnumId == "AgclRead" && tool.exposeAssistant == "Y" && tool.exposeMcp == "Y"
    },
})
