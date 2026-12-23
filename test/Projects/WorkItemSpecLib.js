// What the specs of Projects' work items share: the screens rendered and posted to as the app does, reads and set-up with
// authorization off, and the values they look for in a rendered item. The specs run as john.doe on the Projects demo
// (data/demo/30Projects.xml), change only the items they make and move back what they move, so the demo stays for the others.
const webroot = "component://webroot/screen/webroot.xml"
const projectsRoot = "component://mr-boss/screen/Projects.xml"

function render(path, parameters) {
    const renderer = ec.screen.makeTest().rootScreen(webroot).renderMode("qvt").withStaticData()
    const str = renderer.render(path, {lastStandalone: "true", ...parameters}, null)
    const output = String(str.output || "")
    ec.message.clearErrors()
    return {
        status: str.status,
        errors: str.errorMessages.join(" | "),
        output,
        broken: /Error rendering|Exception in render/.test(output)
    }
}
const detail = parameters => render("apps/Projects/WorkItems/WorkItemDetail", parameters)
function post(path, parameters, method) {
    const str = ec.screen
        .makeTest()
        .rootScreen(projectsRoot)
        .render(path, parameters || {}, method || "post")
    const output = String(str.output || "")
    let json = null
    try {
        json = JSON.parse(output)
    } catch (err) {
        json = null
    }
    ec.message.clearErrors()
    return {status: str.status, errors: str.errorMessages.join(" | "), json: json || {}, output}
}
function sys(run) {
    const wasDisabled = ec.artifactExecution.disableAuthz()
    try {
        return run()
    } finally {
        if (!wasDisabled) ec.artifactExecution.enableAuthz()
    }
}
function as(username, run) {
    login(username)
    try {
        return run()
    } finally {
        login("john.doe")
    }
}
const find = (entityName, fields) => ec.entity.find(entityName).condition(fields)
const one = (entityName, fields) => sys(() => find(entityName, fields).one())
const all = (entityName, fields) => sys(() => Array.from(find(entityName, fields).list()))
const current = (entityName, fields) =>
    sys(() => Array.from(find(entityName, fields).conditionDate("fromDate", "thruDate", null).list()))
const rows = parameters => sys(() => call("ironstone.projects.WorkItemServices.find#WorkItems", {pageSize: 200, ...parameters}))
// the demo's items (this component's data files), not those another spec made, here (BOSS_TEST names) or in another
// component's run before
const demoItems = new Set()
for (const fileRef of ec.resource.getLocationReference("component://mr-boss/data/demo").getDirectoryEntries())
    if (fileRef.location.endsWith(".xml"))
        for (const match of String(ec.resource.getLocationText(fileRef.location) || "").matchAll(
            /<mantle\.work\.effort\.WorkEffort workEffortId="([^"]+)"/g
        ))
            demoItems.add(match[1])
const idsOf = out => (out.rowList || []).map(row => String(row.workEffortId)).filter(id => demoItems.has(id))
// what a form of the list keeps: the find it was opened with
const keep = map => JSON.stringify(map || {list: "open"})
const dayOf = value => (value == null || value === "" ? "" : ec.l10n.format(value, "yyyy-MM-dd"))
// the stages of the framework's status-bar: statusId to "state color"
const stagesOf = output =>
    Object.fromEntries(
        Array.from(
            output.matchAll(/\{'statusId':'([^']+)','label':'(?:[^'\\]|\\.)*','color':'([^']*)','state':'(\w+)'\}/g),
            match => [match[1], match[3]]
        )
    )

;({projectsRoot, render, detail, post, sys, as, one, all, current, rows, idsOf, keep, dayOf, stagesOf})
