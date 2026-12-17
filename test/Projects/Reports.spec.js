// IronStone Projects P9 Reports (impl-projects.md P9; design-projects.md §11 Reports) on the demo data, with authorization on: the
// report index offers john.doe (a Projects manager who manages money) all seven reports and joe.developer (the team, no money) five;
// joe.developer may not open Profitability or Utilization and sees no money in any report he may open; Profitability's worker cost
// (its cost, margin and chart) is opted out of AI (the user's call of Nov 12, 2026, impl-people P25 review): an agent's terminal
// render shows the placeholder; a report's Print link opens this report with its options in html-print in a new window, the
// work item report's with its default period. Each report's render on the demo, in html-print and the terminal, is the
// acceptance ReportsWalk; the measures are mr-mantle's WorkProjectReports. Nothing is changed.
// Run: ./moq test mr-boss --spec Reports
const webroot = "component://webroot/screen/webroot.xml"
const {linkTo} = ec.resource.script("component://mr-boss/test/LinksLib.js")

function render(path, parameters, mode) {
    const str = ec.screen.makeTest().rootScreen(webroot).renderMode(mode || "qvt").withStaticData().render(path,
            Object.assign({ lastStandalone: "true" }, parameters || {}), null)
    const output = String(str.output || "")
    ec.message.clearErrors()
    return { status: str.status, errors: str.errorMessages.join(" | "), output, broken: /Error rendering|Exception in render/.test(output) }
}
const ok = (page) => page.status == 200 && page.errors == "" && !page.broken
function as(username, run) {
    login(username)
    try { return run() } finally { login("john.doe") }
}
// the days of the user's time zone, as the reports read them
const today = () => ec.l10n.format(ec.user.nowTimestamp, "yyyy-MM-dd")
const daysBack = (days) => new Date(Date.parse(today() + "T12:00:00Z") - days * 86400000).toISOString().slice(0, 10)
const money = /\$[0-9][0-9,]*\.\d\d/

spec({
    setupSpec() {
        login("john.doe")
        ec.artifactExecution.enableAuthz()
    },
})

feature("the report index: seven reports for john.doe, five for joe.developer", {
    when() {
        // the index is server-static (impl-projects.md P11): its qvt template holds every report's card behind its condition, so
        // what each user is offered is read from the server's merge (html)
        return { john: render("apps/Projects/Reports", {}, "html"), joe: as("joe.developer", () => render("apps/Projects/Reports", {}, "html")) }
    },
    then({ john, joe }) {
        ok(john) && john.output.includes("Time report") && john.output.includes("Profitability report") && john.output.includes("Utilization report")
        ok(joe) && joe.output.includes("Time report") && joe.output.includes("Progress report") && !joe.output.includes("Profitability report")
        !joe.output.includes("Utilization report")
    },
})

feature("Profitability's worker cost is not shared with an agent: its terminal render shows the placeholder", {
    when() {
        const str = ec.screen.makeTest().rootScreen(webroot).renderMode("tui").agent().withStaticData()
            .render("apps/Projects/Reports/Profitability", { lastStandalone: "true" }, null)
        ec.message.clearErrors()
        return { status: str.status, output: String(str.output || "") }
    },
    then({ status, output }) {
        status == 200 && output.includes("Brightwater Dental Group") && output.includes("Not shared with AI")
    },
})

feature("joe.developer: no Profitability or Utilization, and no money in any report he may open; its Print links keep the options", {
    when() {
        return as("joe.developer", () => ({
            profit: render("apps/Projects/Reports/Profitability", {}),
            util: render("apps/Projects/Reports/Utilization", {}),
            pages: [["Time", { criterion1: "project", workDate_from: daysBack(42) }], ["WorkItems", {}], ["Sprints", { rootWorkEffortId: "IRON" }], ["Portfolio", {}],
                ["Progress", { rootWorkEffortId: "IRON", depth: "2" }]].map(([name, params]) => Object.assign({ name }, render(`apps/Projects/Reports/${name}`, params))),
            print: render("apps/Projects/Reports/Time", { criterion1: "project", workDate_from: daysBack(42) }, "html-print"),
        }))
    },
    then({ profit, util, pages, print }) {
        profit.status != 200 || profit.output.includes("not") && !money.test(profit.output)
        util.status != 200 || !util.output.includes("Joe Developer")
        pages.every((page) => ok(page))
        pages.filter((page) => money.test(page.output) || page.output.includes("Billable value") || page.output.includes("Client budget")).map((page) => page.name) == []
        ok(print) && !money.test(print.output)
        // Print: a link to this report with its options in html-print, in a new window (not a literal /apps URL, PPL-UI-001 class)
        const time = linkTo(pages[0].output, "Reports/Time")
        time.includes("renderMode=html-print") && time.includes("criterion1=project") && time.includes("workDate_from=")
        time.includes('target="_blank"')
        // no dates given: the last twelve weeks, as a period of the date-period field
        const workItems = linkTo(pages[1].output, "Reports/WorkItems")
        workItems.includes("renderMode=html-print") && workItems.includes("activityDate_period=7d")
        workItems.includes("activityDate_poffset=-12")
    },
})
