// Long work that a page asks for and that runs on in the background as who asked (mr-mantle record/BackgroundRuns.js;
// docs/security/Controls.md, Heavy work): each page's action refuses at once what cannot be done, and each role that has the action
// has the grant of the service that does it, without which the run would end refused. What a run keeps, tells and refuses is
// mr-mantle's BackgroundRuns; one that is done and its page, CommerceChannels and PeopleReviews.
// Run: ./moq test mr-boss --spec BackgroundRuns
const S = "mantle.record.BackgroundRunServices."
const RUN = "mantle.record.BackgroundRun"
const NONE = "NO_SUCH_RECORD"
// the role that has the action, one that has not, its page's action and what it posts
const asked = {
    ChannelImport: [
        "commerce.channel",
        "commerce.read",
        "Commerce/Integrations/ChannelImport/commit",
        {systemMessageId: NONE, digest: "x", reason: "Spec"}
    ],
    AudienceImport: [
        "marketing.audience",
        "marketing.analyst",
        "Marketing/Audiences/AudienceImport/applyImport",
        {audienceImportId: NONE, expectedRevision: 1}
    ],
    ListMerge: [
        "marketing.audience",
        "marketing.analyst",
        "Marketing/Audiences/AudienceMerge/mergeLists",
        {contactListId: NONE, sourceListIds: "A,B", previewKey: "x", reasonText: "Spec"}
    ],
    ReviewCycle: ["people.develop", "people.reader", "People/Performance/ReviewCycles/startCycle", {reviewCycleId: NONE}],
    PayrollExchange: [
        "people.payroll",
        "people.hr",
        "People/Payroll/PayrollExchange/executeBatch",
        {payrollExchangeBatchId: NONE}
    ],
    CostRepair: [
        "finance.admin",
        "finance.gl",
        "Accounting/Inventory/InventoryValuation/repairCost",
        {
            organizationPartyId: "ORG_ZIZI_RETAIL",
            repairProductId: NONE,
            acquireCost: "1",
            changeReason: "Spec",
            operationKey: "bgr-spec-1"
        }
    ],
    ShipmentLoads: [
        "warehouse.picksupervisor",
        "warehouse.read",
        "Warehouse/Picking/CreatePicklists/createWave",
        {facilityId: NONE, operationKey: "bgr-spec-2"}
    ]
}
const found = (entity, conditions) => ec.entity.find(entity).condition(conditions).useCache(false).disableAuthz()
function as(username, action) {
    login(username)
    ec.artifactExecution.enableAuthz()
    try {
        return action()
    } finally {
        ec.message.clearErrors()
        login("john.doe")
        ec.artifactExecution.disableAuthz()
    }
}
function post(path, parameters) {
    const [app, ...rest] = path.split("/")
    const result = ec.screen
        .makeTest()
        .rootScreen(`component://mr-boss/screen/${app}.xml`)
        .renderMode("qvt")
        .render(rest.join("/"), parameters, "post")
    return Array.from(result.errorMessages || []).join(" ")
}

feature(
    "v5.0.0-15.1.3: a page's long work is refused at once where it cannot be done, and runs by the asker's own grant where it can",
    {
        when() {
            const out = {}
            for (const [runKind, [username, other, path, parameters]] of Object.entries(asked)) {
                const refused = as(username, () => post(path, parameters))
                // the same request as if it had passed: the run finds its service, which refuses the record itself
                const run = who => {
                    const {userId} = found("moqui.security.UserAccount", {username: who}).one()
                    const {backgroundRunId} = call("create#" + RUN, {
                        runKind,
                        recordKey: NONE,
                        userId,
                        statusId: "BgrRequested",
                        requestedDate: ec.user.nowTimestamp,
                        requestJson: JSON.stringify(
                            Object.assign({productId: NONE, workEffortName: "Spec", ordersPerPicklist: 1}, parameters)
                        )
                    })
                    as(who, () => call(S + "run#Requested", {backgroundRunId}))
                    const row = found(RUN, {backgroundRunId}).one()
                    const why = row.statusId + ": " + row.failureMessage
                    row.delete()
                    return why
                }
                out[runKind] = {
                    refused,
                    kept: found(RUN, {runKind, recordKey: NONE}).count(),
                    granted: run(username),
                    ungranted: run(other)
                }
            }
            return out
        },
        then(out) {
            const none = runKind => (runKind == "CostRepair" ? "ASSETS_NONE: " : "RECORD_UNAVAILABLE: ")
            Object.entries(out).filter(([runKind, row]) => !row.refused.includes(none(runKind)) || row.kept > 0) == []
            // the service itself, by the grant of the role, and not of another; Accounting's grants are of the app, and its services ask
            Object.entries(out).filter(([runKind, row]) => !row.granted.startsWith("BgrFailed: " + none(runKind))) == []
            Object.entries(out).filter(
                ([runKind, row]) =>
                    !row.ungranted.includes(runKind == "CostRepair" ? "PERMISSION_DENIED: " : "is not authorized for AT_SERVICE")
            ) == []
        }
    }
)
