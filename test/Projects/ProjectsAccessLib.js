// What the specs of client access to Projects share (ProjectsAccess, ProjectsClientWork, ProjectsClientRooms,
// ProjectsClientCode): the two clients who sign in, what must never reach them, screens and services called as they call them,
// and internal records of Acme's with sentinels, made with authorization off and removed after.
const webroot = "component://webroot/screen/webroot.xml"
const SHELDON = "sheldon.acme"
const GOB = "gob.bluth"
const SHELDON_ID = "ORG_ACME_SA"
const GOB_ID = "ORG_BLUTH_GOB"
const JOHN_ID = "EX_JOHN_DOE"
const REPO = "acme-portal"

// what must never reach a client of Acme (and the reverse for Bluth)
const ACME_SECRETS = [
    "ZQX-INTERNAL-NOTE",
    "987.65",
    "987,65",
    "43,210",
    "43210",
    "7,777",
    "7777",
    "8,888",
    "8888",
    "24,000",
    "4,800",
    "19,200",
    "150.00",
    "135.00",
    "keep the sign-on estimate padded",
    "Bluth banana stand site",
    "Frozen banana menu page",
    "Price the stand",
    "Single sign-on with their directory",
    "Weekly status report to Acme",
    "Hiring plan 2027",
    "Expand and collapse rows",
    "Leave holidays out of the burndown",
    "Brightwater"
]
const BLUTH_SECRETS = [
    "ZQX-INTERNAL-NOTE",
    "987.65",
    "43,210",
    "Acme customer portal",
    "Customer sign-in",
    "Export the portal's users",
    "Price the stand",
    "Hiring plan 2027",
    "Expand and collapse rows",
    "Brightwater"
]
// an amount counts as a number of its own, not digits inside a longer one (a timestamp such as 1793777737346 holds 7777)
const leaksOf = (text, secrets) =>
    secrets.filter(secret =>
        /^[\d.,]+$/.test(secret)
            ? new RegExp(`(^|[^\\d])${secret.replace(/[.,]/g, "\\$&")}([^\\d]|$)`).test(String(text || ""))
            : String(text || "").includes(secret)
    )

// a screen under apps/Projects, rendered
function render(path, parameters, mode) {
    const str = ec.screen
        .makeTest()
        .rootScreen(webroot)
        .renderMode(mode || "qvt")
        .withStaticData()
        .render("apps/Projects/" + path, Object.assign({lastStandalone: "true"}, parameters || {}), null)
    const output = String(str.output || "")
    const errors = str.errorMessages.join(" | ")
    ec.message.clearErrors()
    return {
        status: str.status,
        errors,
        output,
        refused: str.status == 401 || str.status == 403 || /not authorized/i.test(errors + output),
        broken: /Error rendering|Exception in render/.test(output)
    }
}
// a transition or JSON path under the apps root, or with ../ one under the webroot (shellData, menuData, rest)
function hit(path, parameters, method) {
    const full = path.startsWith("../") ? path.substring(3) : "apps/" + path
    const str = ec.screen
        .makeTest()
        .rootScreen(webroot)
        .render(full, parameters || {}, method || null)
    const output = String(str.output || "")
    const errors = str.errorMessages.join(" | ")
    ec.message.clearErrors()
    let json = null
    try {
        json = JSON.parse(output)
    } catch (err) {
        json = null
    }
    return {
        status: str.status,
        errors,
        output,
        json,
        refused: str.status == 401 || str.status == 403 || /not authorized/i.test(errors)
    }
}
function sys(run) {
    const wasDisabled = ec.artifactExecution.disableAuthz()
    try {
        return run()
    } finally {
        if (!wasDisabled) ec.artifactExecution.enableAuthz()
    }
}
// as the user, with authorization on as for a request
function as(username, run) {
    login(username)
    const wasDisabled = ec.artifactExecution.authzDisabled()
    if (wasDisabled) ec.artifactExecution.enableAuthz()
    try {
        return run()
    } finally {
        if (wasDisabled) ec.artifactExecution.disableAuthz()
        login("john.doe")
    }
}
// as the user with authorization disabled, as the webroot chat transitions and other framework paths call for them
function asOff(username, run) {
    login(username)
    try {
        return sys(run)
    } finally {
        login("john.doe")
    }
}
// a read under the Projects app's root screen, whose authorization carries the user's entity filters
function underProjects(run) {
    ec.artifactExecution.push("component://mr-boss/screen/Projects.xml", "AT_XML_SCREEN", "AUTHZA_VIEW", true)
    try {
        return run()
    } finally {
        ec.artifactExecution.pop()
    }
}
// a service call as the current user: its result, with its errors (a refusal) in _errors
const service = (name, parameters) => {
    let out = {}
    let thrown = ""
    try {
        out =
            ec.service
                .sync()
                .name(name)
                .parameters(parameters || {})
                .call() || {}
    } catch (err) {
        thrown = String(err && err.message ? err.message : err)
    }
    const errors = (ec.message.getErrorsString ? ec.message.getErrorsString() : "") + thrown
    ec.message.clearErrors()
    return Object.assign({}, out, {_errors: errors || ""})
}
// a transition the client tried: refused, or answered with an error
const refusedHit = found => found.refused || found.errors != "" || found.json?.errors != null
const one = (entityName, fields) =>
    sys(() => {
        const row = ec.entity.find(entityName).condition(fields).one()
        return row ? row.getMap() : null
    })
const rows = (entityName, fields) =>
    sys(() => Array.from(ec.entity.find(entityName).condition(fields).list()).map(row => row.getMap()))
const count = (entityName, fields) => sys(() => ec.entity.find(entityName).condition(fields).count())
const menuLevels = found => {
    const levels = {}
    for (const level of Array.isArray(found.json) ? found.json : [])
        levels[level.name] = (level.subscreens || []).filter(item => item.menuInclude).map(item => item.name)
    return levels
}

// Internal notes on ACME-1, ACME and Acme's request, one with an attachment, a status update not posted for the client, a client
// rate and budget, and an item's costs, the amounts found nowhere else. make answers {notes, attachmentId}.
const internalRecords = {
    made: {},
    make() {
        const made = (internalRecords.made = {notes: []})
        sys(() => {
            // an internal note on an item, the project and a request of Acme's, each with the sentinel
            for (const [joinEntity, keyField, id] of [
                ["mantle.work.effort.WorkEffortCommEvent", "workEffortId", "ACME-1"],
                ["mantle.work.effort.WorkEffortCommEvent", "workEffortId", "ACME"],
                ["mantle.request.RequestCommEvent", "requestId", "BOSS_DEMO_PREQ_ACME1"]
            ]) {
                const out = ec.service
                    .sync()
                    .name("create#mantle.party.communication.CommunicationEvent")
                    .parameters({
                        communicationEventTypeId: "Comment",
                        contactMechTypeEnumId: "CmtWebForm",
                        statusId: "CeSent",
                        fromPartyId: JOHN_ID,
                        entryDate: ec.user.nowTimestamp,
                        subject: "ZQX-INTERNAL-NOTE subject",
                        contentType: "text/html",
                        body: "<p>ZQX-INTERNAL-NOTE: the margin on this is thin</p>"
                    })
                    .call()
                made.notes.push(out.communicationEventId)
                ec.service
                    .sync()
                    .name("create#" + joinEntity)
                    .parameters({[keyField]: id, communicationEventId: out.communicationEventId})
                    .call()
            }
            // a note's attachment, which must not download for the client
            const attachment = ec.service
                .sync()
                .name("create#mantle.record.RecordContent")
                .parameters({
                    recordEntityName: "mantle.party.communication.CommunicationEvent",
                    recordId: made.notes[0],
                    contentLocation: "dbresource://test/ZQX-INTERNAL-NOTE.pdf",
                    contentDate: ec.user.nowTimestamp
                })
                .call()
            made.attachmentId = attachment.recordContentId
            // a client rate and a client budget on ACME, with amounts found nowhere else
            ec.service
                .sync()
                .name("create#mantle.humanres.rate.RateAmount")
                .parameters({
                    rateAmountId: "BOSS_TEST_CLI_RATE",
                    rateTypeEnumId: "RatpStandard",
                    ratePurposeEnumId: "RaprClient",
                    timePeriodUomId: "TF_hr",
                    workEffortId: "ACME",
                    partyId: "ORG_ZIZI_JD",
                    fromDate: "2020-01-01 00:00:00",
                    rateAmount: "987.65",
                    rateCurrencyUomId: "USD"
                })
                .call()
            const acme = ec.entity.find("mantle.work.effort.WorkEffort").condition("workEffortId", "ACME").one()
            made.acmeBudget = acme.totalClientCostAllowed
            acme.totalClientCostAllowed = 43210.98
            acme.update()
            // and the cost of an item's time
            const item = ec.entity.find("mantle.work.effort.WorkEffort").condition("workEffortId", "ACME-1").one()
            made.itemCosts = [item.actualCost, item.actualClientCost]
            item.actualCost = 7777.77
            item.actualClientCost = 8888.88
            item.update()
            // a status update on ACME not posted for the client
            const update = ec.service
                .sync()
                .name("create#mantle.party.communication.CommunicationEvent")
                .parameters({
                    communicationEventTypeId: "StatusUpdate",
                    statusId: "CeSent",
                    fromPartyId: JOHN_ID,
                    entryDate: ec.user.nowTimestamp,
                    subject: "ZQX-INTERNAL-NOTE update",
                    contentType: "text/plain",
                    body: "ZQX-INTERNAL-NOTE: the team's own update"
                })
                .call()
            made.notes.push(update.communicationEventId)
            ec.service
                .sync()
                .name("create#mantle.work.effort.WorkEffortUpdate")
                .parameters({
                    workEffortId: "ACME",
                    communicationEventId: update.communicationEventId,
                    updateDate: ec.user.nowTimestamp,
                    healthEnumId: "WehAtRisk",
                    audienceEnumId: "RecInternal"
                })
                .call()
            ec.service
                .sync()
                .name("create#mantle.work.effort.WorkEffortCommEvent")
                .parameters({workEffortId: "ACME", communicationEventId: update.communicationEventId})
                .call()
        })
        return made
    },
    remove() {
        const made = internalRecords.made
        sys(() => {
            for (const id of made.notes) {
                ec.entity
                    .find("mantle.record.RecordContent")
                    .condition({recordEntityName: "mantle.party.communication.CommunicationEvent", recordId: id})
                    .deleteAll()
                for (const entityName of [
                    "mantle.work.effort.WorkEffortCommEvent",
                    "mantle.request.RequestCommEvent",
                    "mantle.work.effort.WorkEffortUpdate"
                ])
                    ec.entity.find(entityName).condition("communicationEventId", id).deleteAll()
                ec.entity.find("mantle.party.communication.CommunicationEvent").condition("communicationEventId", id).deleteAll()
            }
            ec.entity.find("mantle.humanres.rate.RateAmount").condition("rateAmountId", "BOSS_TEST_CLI_RATE").deleteAll()
            const acme = ec.entity.find("mantle.work.effort.WorkEffort").condition("workEffortId", "ACME").one()
            acme.totalClientCostAllowed = made.acmeBudget ?? null
            acme.update()
            const item = ec.entity.find("mantle.work.effort.WorkEffort").condition("workEffortId", "ACME-1").one()
            item.actualCost = made.itemCosts?.[0] ?? null
            item.actualClientCost = made.itemCosts?.[1] ?? null
            item.update()
        })
    }
}

;({
    webroot,
    SHELDON,
    GOB,
    SHELDON_ID,
    GOB_ID,
    JOHN_ID,
    REPO,
    ACME_SECRETS,
    BLUTH_SECRETS,
    leaksOf,
    render,
    hit,
    sys,
    as,
    asOff,
    underProjects,
    service,
    refusedHit,
    one,
    rows,
    count,
    menuLevels,
    internalRecords
})
