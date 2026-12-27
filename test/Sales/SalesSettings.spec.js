// Sales settings (impl-sales P2; design-sales §9 Settings, Stages, Teams, LeadSources, TypesAndReasons): the Settings area is the
// administrator's, a manager keeps Teams and Targets (P18) and a representative none, and Admin's settings index lists Sales'
// entry for its administrator only; TeamMembers' lookup offers the people who work for the manager's organization and nothing
// of another's; follow-up 5: Ships from's choice offers an organization's own warehouses to one who sets or changes it, and the
// demo's defaults ship from each seller's warehouse;
// Stages' one qvt render (the shared and West's pipelines, a pipeline's stages with their open deals) and Teams' one html render
// (a team's dated members, the ended one among them). The setup rules themselves (retiring a stage in use, memberships ended, a
// source offered to one organization, the refusals) are Mantle's SalesPipelineSetup. The usable-when walk is the acceptance
// SalesSetupUsable.
// Run: ./moq test mr-boss --spec SalesSettings
const lib = ec.resource.script("component://mr-boss/test/Sales/SalesSpecLib.js")
const {ids, users, asUser, system, invoke, page, screenRefusal, shell} = lib
const choices = "ironstone.sales.ContextServices.get#Choices"
const unauthorized = message => /^40[13] |is not authorized|PERMISSION_DENIED/.test(message)
const salesModule = () => ec.resource.script("component://mr-boss/service/ironstone/sales/Sales.js")
// what an action throws: its message and class (ec.message.errorClass: unauthorized is a 403, a fault a 500), else nulls
function thrown(action) {
    try {
        action()
        return {message: null, errorClass: null}
    } catch (error) {
        return {message: String(error.message), errorClass: ec.message.errorClass(error)}
    }
}

feature("Settings is the administrator's, Teams also a manager's; Admin's index lists Sales' entry for its administrator only", {
    when() {
        const problems = []
        const tabs = user => shell(user, true, "Settings/Teams", "Settings").names
        if (JSON.stringify(tabs(users.admin)) !== JSON.stringify(ids.settingsMenu))
            problems.push(`the administrator's Settings tabs: ${tabs(users.admin)}`)
        if (JSON.stringify(tabs(users.manager)) !== JSON.stringify(ids.managerSettingsMenu))
            problems.push(`the manager's Settings tabs: ${tabs(users.manager)}`)
        const managerStages = screenRefusal(users.manager, "Settings/Stages", {organizationPartyId: ids.organizationId})
        if (!unauthorized(managerStages)) problems.push(`the manager opens Stages: ${managerStages || "opened"}`)
        // refused by Stages' own check, past the area's grant (its text), whose refusal is a 403 (unauthorized), not the 500 of
        // a fault (Big-Reviews1 2.5); a screen test's render answers no status for a refusal, so the class is the check's
        const stagesCheck = asUser(users.manager, () =>
            thrown(() => salesModule().guard("settings", invoke("ironstone.sales.ContextServices.get#SharedContext", {})))
        )
        if (!managerStages.includes(stagesCheck.message) || stagesCheck.errorClass !== "unauthorized")
            problems.push(
                `the manager's Stages refusal is not a 403 of its check: ${JSON.stringify(stagesCheck)} ${managerStages}`
            )
        for (const user of [users.rep, users.reader]) {
            const teams = screenRefusal(user, "Settings/Teams")
            if (!unauthorized(teams)) problems.push(`${user} opens Teams: ${teams || "opened"}`)
        }
        const settingsKeys = user =>
            Array.from(asUser(user, () => invoke("org.moqui.admin.ReadinessServices.find#Settings", {})).entries || []).map(
                entry => entry.settingsKey
            )
        if (!settingsKeys(users.admin).includes("sales.settings")) problems.push("the administrator has no sales.settings")
        for (const user of [users.manager, users.rep])
            if (settingsKeys(user).includes("sales.settings")) problems.push(`${user} has sales.settings`)
        return {problems}
    },
    then({problems}) {
        problems.join("\n") == ""
    }
})

feature("TeamMembers' lookup offers the people who work for the manager's organization, none of another's", {
    when() {
        const people = (user, organizationPartyId, term = null) =>
            asUser(user, () => invoke(choices, {choice: "teamMembers", organizationPartyId, term}).options || []).map(
                option => option.value
            )
        // a page asks for its current value's label with the value as the term
        const pipelines = term =>
            asUser(users.manager, () => invoke(choices, {choice: "pipelines", organizationPartyId: ids.organizationId, term}).options)
        const pipeline = pipelines("")[0]
        return {
            byValue: pipeline.label + ": " + pipelines(pipeline.value).map(option => option.label),
            pipelineName: pipeline.label,
            // Retail has many people: the Sales users among them
            retail: people(users.manager, ids.organizationId, "Sales"),
            searched: people(users.manager, ids.organizationId, "Second"),
            other: people(users.manager, ids.otherOrganizationId),
            rep: people(users.rep, ids.organizationId),
            teams: asUser(users.manager, () =>
                invoke(choices, {choice: "teams", organizationPartyId: ids.organizationId}).options.map(option => option.label)
            )
        }
    },
    then({retail, searched, other, rep, teams, byValue, pipelineName}) {
        retail.includes("BOSS_SAL_REP") && retail.includes("BOSS_SAL_REP2")
        !retail.includes("BOSS_SAL_REP3")
        JSON.stringify(searched) == '["BOSS_SAL_REP2"]'
        other.length == 0
        // a representative keeps no team
        rep.length == 0
        JSON.stringify(teams) == '["Retail East","Retail West"]'
        byValue == pipelineName + ": " + pipelineName
    }
})

// follow-up 5: the default facility's choice (SalesDefaults and OrderDetail's Change ships from) and the demo's defaults
feature(
    "Ships from offers the organization's own warehouses to one who sets or changes it; each demo seller ships from its own",
    {
        when() {
            const facilities = (user, organizationPartyId, selected = null) =>
                asUser(user, () => invoke(choices, {choice: "facilities", organizationPartyId, selected}).options || []).map(
                    option => option.value
                )
            const policy = organizationPartyId =>
                asUser(users.admin, () =>
                    system(() => invoke("mantle.order.SalesApprovalServices.get#SalesPolicy", {organizationPartyId}))
                ).policy
            return {
                retail: facilities(users.admin, ids.organizationId),
                sales: facilities(users.admin, ids.otherOrganizationId),
                repOther: facilities(users.rep, ids.otherOrganizationId),
                repSelected: facilities(users.rep, ids.organizationId, "BOSS_SAL_WH"),
                reader: facilities(users.reader, ids.organizationId),
                retailPolicy: policy(ids.organizationId),
                salesPolicy: policy(ids.otherOrganizationId)
            }
        },
        then({retail, sales, repOther, repSelected, reader, retailPolicy, salesPolicy}) {
            retail.includes("ZIRET_WH") && !retail.includes("BOSS_SAL_WH")
            sales.includes("BOSS_SAL_WH") && !sales.includes("ZIRET_WH")
            repOther.length == 0
            repSelected.includes("ZIRET_WH") && !repSelected.includes("BOSS_SAL_WH")
            reader.length == 0
            retailPolicy.defaultFacilityId == "ZIRET_WH"
            salesPolicy.defaultFacilityId == "BOSS_SAL_WH" && salesPolicy.facilityName == "Biziwork Sales Warehouse"
        }
    }
)

feature("Stages renders once in qvt and Teams once in html: pipelines, stages with their open deals, a team's dated members", {
    when() {
        return {
            stages: asUser(users.admin, () =>
                page("Settings/Stages", {organizationPartyId: ids.organizationId, salesPipelineId: "BOSS_SAL_PL_WEST"})
            ),
            teams: asUser(users.manager, () =>
                page(
                    "Settings/Teams",
                    {organizationPartyId: ids.organizationId, teamPartyId: "BOSS_SAL_TEAM_EAST", includeEnded: "Y"},
                    "html"
                )
            )
        }
    },
    then({stages, teams}) {
        stages.status == 200 && stages.errors.length == 0
        stages.output.includes("Sales pipeline")
        stages.output.includes("Shared by every organization")
        stages.output.includes("West key accounts")
        stages.output.includes("Demonstration")
        stages.output.includes("Open deals")
        teams.status == 200 && teams.errors.length == 0
        teams.output.includes("Retail East: members")
        teams.output.includes("Sales Representative")
        // sales.rep2's ended membership of East, with its end
        teams.output.includes("Sales Second representative")
        teams.output.includes("Ended 2026-07-01")
    }
})
