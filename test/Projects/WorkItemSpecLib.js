// What the specs of Projects' work items share, and those of Commons' tasks in part: the screens rendered and posted to as the
// app does, reads and set-up with authorization off, and the values they look for in a rendered item. The specs run as john.doe
// on the Projects demo (data/demo/30Projects.xml), change only the items they make and move back what they move, so the demo
// stays for the others.
const webroot = "component://webroot/screen/webroot.xml"
const projectsRoot = "component://mr-boss/screen/Projects.xml"

function render(path, parameters, mode = "qvt") {
    const renderer = ec.screen.makeTest().rootScreen(webroot).renderMode(mode).withStaticData()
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
// posts to a screen under an app's root, as postTo(root)(path, parameters, method); location is where the answer goes
const postTo = root => (path, parameters, method) => {
    const str = ec.screen
        .makeTest()
        .rootScreen(root)
        .render(path, parameters || {}, method || "post")
    const output = String(str.output || "")
    let json = null
    try {
        json = JSON.parse(output)
    } catch (err) {
        json = null
    }
    ec.message.clearErrors()
    const location = Object.entries(str.headers || {}).find(([name]) => name.toLowerCase() === "location")?.[1] || ""
    return {status: str.status, errors: str.errorMessages.join(" | "), json: json || {}, output, location}
}
const post = postTo(projectsRoot)
function sys(run) {
    const wasDisabled = ec.artifactExecution.disableAuthz()
    try {
        return run()
    } finally {
        if (!wasDisabled) ec.artifactExecution.enableAuthz()
    }
}
// a service of this component as a screen of an app calls it, with its errors
function ask(name, parameters, root = projectsRoot) {
    ec.artifactExecution.push(root, "AT_XML_SCREEN", "AUTHZA_VIEW", true)
    try {
        return {...call("ironstone." + name, parameters), errors: ec.message.getErrorsString() || ""}
    } catch (error) {
        return {errors: String(error.message || error)}
    } finally {
        ec.artifactExecution.pop()
        ec.message.clearErrors()
    }
}
// what the page of a work item shows in an app (get#WorkItemPage); texts has the facts by field
function pageOf(workEffortId, appRoot = "Projects", more = {}) {
    const root = appRoot === "Projects" ? projectsRoot : `component://mr-boss/screen/${appRoot}.xml`
    const page = ask("projects.WorkItemServices.get#WorkItemPage", {workEffortId, appRoot, ...more}, root)
    const facts = (page.factGroups || []).flatMap(group => Array.from(group.facts))
    return {...page, texts: Object.fromEntries(facts.map(fact => [fact.field, fact.text]))}
}
function as(username, run) {
    login(username)
    try {
        return run()
    } finally {
        login("john.doe")
    }
}
// with authorization off and no user, whose changes are no part of a user's save just after them
function asNobody(run) {
    ec.user.logoutLocal()
    try {
        return sys(run)
    } finally {
        login("john.doe")
    }
}
// a new item of IRON for Bob that no user made
const itemOfNobody = (workEffortName, more) =>
    asNobody(() =>
        call("mantle.work.TaskServices.create#Task", {
            rootWorkEffortId: "IRON",
            workEffortName,
            ownerPartyId: "EX_JOHN_DOE",
            assignToPartyId: "ORG_ZIZI_BD",
            ...more
        })
    ).workEffortId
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
// a day of 2026, as the demo data and the specs have them, as a page says it: with its year once that is over
const in2026 = day => (ec.l10n.format(ec.user.nowTimestamp, "yyyy") === "2026" ? day : day + ", 2026")
// the stages of the framework's status-bar: statusId to "state color"
const stagesOf = output =>
    Object.fromEntries(
        Array.from(
            output.matchAll(/\{'statusId':'([^']+)','label':'(?:[^'\\]|\\.)*','color':'([^']*)','state':'(\w+)'\}/g),
            match => [match[1], match[3]]
        )
    )

;({
    projectsRoot,
    render,
    detail,
    post,
    postTo,
    sys,
    ask,
    pageOf,
    as,
    asNobody,
    one,
    all,
    current,
    rows,
    idsOf,
    keep,
    dayOf,
    in2026,
    stagesOf,
    itemOfNobody
})
