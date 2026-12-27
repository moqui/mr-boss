// The options of a drop-down, for the choices of an app's context script (sales/Sales.js, marketing/Marketing.js,
// maintenance/Maintenance.js, people/People.js). Each is a list of {value, label}. Which records a user may choose is the caller's.
const {find} = ec.resource.script("component://mr-mantle/service/mantle/ledger/EntityLib.js")

// Organizations as options, by name, searched in the query ignoring case.
function organizationOptions(partyIds, term, limit) {
    if (!partyIds.length) return []
    let query = find("mantle.party.Organization").condition("partyId", "in", partyIds).orderBy("^organizationName").limit(limit)
    if (term) {
        const factory = ec.entity.conditionFactory
        query = query.condition(
            factory.makeCondition(
                ["partyId", "organizationName"].map(field => factory.makeCondition(field, "contains", term).ignoreCase()),
                "or"
            )
        )
    }
    return Array.from(query.list()).map(row => ({value: row.partyId, label: row.organizationName || row.partyId}))
}
// The options with the selected value's own, by its label, when it is not on the page and the user may choose it (admits).
function withSelected(options, selected, admits, label) {
    if (selected && !options.some(option => option.value === selected) && admits(selected))
        options.push({value: selected, label: label(selected)})
    return options
}
// Rooms and equipment as Commons' Schedules component lists them (Commons' get#Resources, Maintenance's calendarResources), for its
// Book's picker, each with its policy in words.
function resourceOptions(resources) {
    const needsApproval = " · " + ec.l10n.localize("needs approval")
    return Array.from(resources || []).map(resource => ({
        value: resource.key,
        label: resource.name + (resource.requiresApproval ? needsApproval : ""),
        policyText: resource.policyText
    }))
}
;({organizationOptions, withSelected, resourceOptions})
