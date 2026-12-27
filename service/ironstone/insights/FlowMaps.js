// Insights' business flow maps, ironstone.insights.FlowMapServices (impl-insights P9; design-insights §9, FlowMaps, FlowMap,
// FlowMapEditor, ProcessStory; INS-08).
//
// A flow map is clickable documentation: lanes of steps, each step a description that may name a registered worklist, a
// registered count, a registered measure or report, and a Knowledge page. It is stored as a report engine definition of type
// report whose body.kind is flowmap (review Z11), so its versions, diff, restore, sharing and the read-only shipped templates
// (report/insights-flowmap-*.json) are the engine's. This module is Insights' side of it:
// - a step's references are checked against the registrations (ironstone.insights.FlowTarget with its typed parameters,
//   AttentionProvider, MetricRegistration, ReportCatalogEntry) when a map is saved and again each time it is read, so a
//   definition saved outside these services (Tools' definition editor, an import, a git pull) cannot add a target: a step
//   whose reference is not registered is shown as information, with no link and no count;
// - a map's text is an editor's and is only ever shown as text: nothing of a step is expanded or run, a link is built here
//   from a registration's route and its checked parameters, never from a stored URL, and a stored key this module does not
//   know is ignored;
// - an arrow may carry its condition (conditions: the steps it leads to by id, each with a text), drawn dotted: the way the
//   work goes in that case only;
// - nothing here grants what an owner refuses: a worklist link is answered only when its route opens to the viewer's own
//   groups (and they hold its permission), a count is its owner's count service called as the viewer through the attention
//   board (Registry.js attention), a report link is its owner's catalogue's answer, and a Knowledge page only when the
//   viewer's own grants open Commons Knowledge and the wiki lets them read the page. What a viewer may not read is left out
//   without a name; the step keeps its neutral explanation;
// - an organization's map is read by those who see its organization (and whom the engine lets read the definition: its
//   owner and the group it is shared with); it is changed by its owner, a flow editor (INSIGHTS_FLOW_EDIT), with the version
//   read. A copy records its source and the source's version; a later change of the source leaves the copy alone.
// A write answers a refusal as applied false with reasonCode and reason, so a screen shows it.
//
// A step is in one lane and has one place in the whole map: sequenceNum counts over all lanes, so a map reads down the page
// across its lanes, as a list's lanes view draws it (ordered below). A step leads to the steps of its next; one with none
// leads to the next step of its lane, unless it says that the flow ends there (ends; leadsTo below).
const lib = ec.resource.script("component://mr-mantle/service/mantle/ledger/EntityLib.js")
const insights = ec.resource.script("component://mr-boss/service/ironstone/insights/Insights.js")
const registry = ec.resource.script("component://mr-boss/service/ironstone/insights/Registry.js")
const admin = ec.resource.script("component://mr-boss/service/ironstone/admin/Admin.js")
const {one, denied, reasonCode} = lib

const R = "org.moqui.report.ReportServices."
const KIND = "flowmap"
const defaultKey = "InsightsFlowMap"
const mapUrl = "/qapps/Insights/Flows/FlowMap"
const storyUrl = "/qapps/Insights/Flows/ProcessStory/Knowledge"
const knowledgePath = "Commons/Knowledge"
const limits = {lanes: 12, steps: 100, title: 80, description: 1000, next: 8, parameters: 8}
const idPattern = /^[A-Za-z0-9][A-Za-z0-9_-]{0,39}$/
const pagePattern = /^[A-Za-z0-9_.:-]{1,60}$/
const blank = value => value == null || value === ""
const {yes: truthy} = ec.resource.script("component://framework/service/org/moqui/ScriptLib.js")

// ===== access =====
function viewer() {
    const userScope = insights.required()
    if (!userScope.capabilities.view) denied("INSIGHTS_VIEW_REQUIRED", ec.l10n.localize("Business flows need Insights read"))
    return userScope
}
function editor() {
    const userScope = viewer()
    if (!userScope.capabilities.flowEdit)
        denied("FLOW_EDIT_REQUIRED", ec.l10n.localize("Copying and changing flow maps needs the flow editor's permission"))
    return userScope
}
// A write's answer: applied with what it returns, or the refusal as a code and a reason to show. A refusal without a code (an
// authorization, a fault) is logged and shown as the fallback, so nothing internal reaches the page.
function attempt(action, fallback) {
    try {
        return Object.assign({applied: true, reasonCode: "", reason: ""}, action())
    } catch (error) {
        const code = reasonCode(error)
        const message = String(error?.message ?? error)
        if (!code) {
            ec.logger.error("Insights flow map: " + message)
            return {applied: false, reasonCode: "NOT_AVAILABLE", reason: fallback}
        }
        return {applied: false, reasonCode: code, reason: message.replace(/^[A-Z][A-Z0-9_]+:\s*/, "")}
    }
}
// An owner's or the wiki's service as the viewer, in its own transaction and error frame: a refusal is the caller's to read.
function apart(serviceName, parameters) {
    ec.message.pushErrors()
    try {
        const result = ec.service.sync().name(serviceName).parameters(parameters).requireNewTransaction(true).call() || {}
        if (ec.message.hasError()) throw Object.assign(new Error(ec.message.getErrorsString()), ec.message.errorMark())
        return result
    } finally {
        ec.message.clearErrors()
        ec.message.popErrors()
    }
}

// ===== registrations =====
// The registrations a step may name, each by its key, read once a call. A flow target's parameter contract is a JSON map of
// parameter name to {type: "choice", values: [...]} or {type: "organization"} (the organization in the map's scope, set
// here, never stored on a step); an unreadable contract leaves the target without parameters.
function registrations() {
    const byKey = (list, field) => new Map(list.map(row => [String(row[field]), row]))
    const targets = registry.registered("ironstone.insights.FlowTarget", "flowTargetId", "targetId", [])
    const contracts = new Map()
    for (const target of targets) {
        const parsed = blank(target.parameterContract) ? {} : lib.json(target.parameterContract, null)
        const contract = new Map()
        if (parsed == null || typeof parsed !== "object" || Array.isArray(parsed))
            ec.logger.error("Insights flow target " + target.targetId + " has an unreadable parameter contract")
        else
            for (const name of Object.keys(parsed)) {
                const rule = parsed[name] || {}
                if (rule.type === "organization") contract.set(name, {type: "organization"})
                else if (rule.type === "choice" && Array.isArray(rule.values))
                    contract.set(name, {type: "choice", values: rule.values.map(String)})
                else ec.logger.error("Insights flow target " + target.targetId + " parameter " + name + " has no known type")
            }
        contracts.set(String(target.targetId), contract)
    }
    return {
        targets: byKey(targets, "targetId"),
        contracts,
        providers: byKey(registry.attentionProviders(), "providerKey"),
        metrics: byKey(registry.metricRegistrations(), "metricId"),
        entries: byKey(registry.catalogEntries(), "entryId")
    }
}
const ownerName = ownerApp => registry.ownerNames[ownerApp] || ownerApp || ""

// ===== validation (validate#Map; at save and at render) =====
// Stored text as it is shown: trimmed, cut to its limit, and with no template opening left in it, so no renderer that expands
// a text can be handed an expression (the screens show it as plain text in any case).
const shown = (value, max) =>
    String(value ?? "")
        .replace(/\$\{/g, "$ {")
        .trim()
        .slice(0, max)
const orderNumber = (value, fallback) => (Number.isFinite(Number(value)) && !blank(value) ? Number(value) : fallback)
// The steps in their order. sequenceNum counts over the whole map; where a number repeats it counts in each lane (the shipped
// templates, and a map saved before December 26, 2026), so the map reads lane by lane, the lanes in theirs (laneOrder).
function ordered(steps, laneOrder) {
    const byLane = new Set(steps.map(step => step.sequenceNum)).size < steps.length
    return steps.sort(
        (a, b) =>
            (byLane ? laneOrder.get(a.laneId) - laneOrder.get(b.laneId) : 0) ||
            a.sequenceNum - b.sequenceNum ||
            a.stepId.localeCompare(b.stepId)
    )
}
// The steps each step leads to, by its id: its own handoffs, else the next step of its lane, unless the flow ends with it.
function leadsTo(steps) {
    return new Map(
        steps.map((step, index) => {
            if (step.next.length || step.ends) return [step.stepId, step.next]
            const after = steps.slice(index + 1).find(other => other.laneId === step.laneId)
            return [step.stepId, after ? [after.stepId] : []]
        })
    )
}
// A step's arrows as the lanes view draws them: each step it leads to, with the condition of its arrow, dotted when it has one.
const arrowsOf = (step, following) =>
    following.map(stepId => {
        const condition = step.conditions[stepId]
        return condition ? {id: stepId, label: condition, style: "dotted"} : {id: stepId}
    })
// The same in words: "Record the damage (If an item is damaged), Ship".
const leadsToText = (step, following, titles) =>
    following
        .map(stepId => titles.get(stepId) + (step.conditions[stepId] ? " (" + step.conditions[stepId] + ")" : ""))
        .join(", ")
const renumber = list => list.forEach((row, index) => (row.sequenceNum = index + 1))
// A map body checked against the registrations. Answers the lanes and steps as this module reads them (known fields only,
// ordered, each reference that does not hold cleared) and the problems, each with its reason code, the step and the field:
// a save is refused while there is one; a render shows the cleaned map, so a step with a bad reference reads as information.
function checkBody(body, reg) {
    const problems = []
    const problem = (code, message, stepId, field) =>
        problems.push({reasonCode: code, message, stepId: stepId || null, field: field || null})
    if (!body || typeof body !== "object" || body.kind !== KIND) problem("MAP_KIND_INVALID", ec.l10n.localize("This is not a flow map"))
    const laneInput = Array.isArray(body?.lanes) ? body.lanes : []
    const stepInput = Array.isArray(body?.steps) ? body.steps : []
    if (laneInput.length > limits.lanes) problem("MAP_TOO_LARGE", "A map has at most " + limits.lanes + " lanes")
    if (stepInput.length > limits.steps) problem("MAP_TOO_LARGE", "A map has at most " + limits.steps + " steps")
    const textOf = (value, max, what, stepId, field) => {
        const text = String(value ?? "").trim()
        if (text.includes("${")) problem("TEXT_INVALID", what + " cannot contain ${", stepId, field)
        if (text.length > max) problem("TEXT_TOO_LONG", what + " is longer than " + max + " characters", stepId, field)
        return shown(text, max)
    }

    const lanes = []
    const laneIds = new Set()
    laneInput.slice(0, limits.lanes).forEach((lane, index) => {
        const laneId = String(lane?.laneId ?? "").trim()
        if (!idPattern.test(laneId)) return problem("LANE_ID_INVALID", "Lane " + (index + 1) + " has no usable id")
        if (laneIds.has(laneId)) return problem("LANE_ID_DUPLICATE", "Lane " + laneId + " is in the map twice")
        laneIds.add(laneId)
        const title = textOf(lane.title, limits.title, ec.l10n.localize("A lane's name"), null, "title")
        if (!title) problem("LANE_TITLE_REQUIRED", "Lane " + laneId + " needs a name")
        lanes.push({
            laneId,
            title: title || laneId,
            description: textOf(lane.description, limits.description, ec.l10n.localize("A lane's description"), null, "description"),
            sequenceNum: orderNumber(lane.sequenceNum, index + 1)
        })
    })
    lanes.sort((a, b) => a.sequenceNum - b.sequenceNum)
    const laneOrder = new Map(lanes.map((lane, index) => [lane.laneId, index]))

    const steps = []
    const stepIds = new Set()
    stepInput.slice(0, limits.steps).forEach((step, index) => {
        const stepId = String(step?.stepId ?? "").trim()
        if (!idPattern.test(stepId)) return problem("STEP_ID_INVALID", "Step " + (index + 1) + " has no usable id")
        if (stepIds.has(stepId)) return problem("STEP_ID_DUPLICATE", "Step " + stepId + " is in the map twice", stepId)
        const laneId = String(step.laneId ?? "").trim()
        if (!laneOrder.has(laneId))
            return problem("STEP_LANE_UNKNOWN", "Step " + stepId + " is in no lane of the map", stepId, "laneId")
        stepIds.add(stepId)
        const title = textOf(step.title, limits.title, ec.l10n.localize("A step's name"), stepId, "title")
        if (!title) problem("STEP_TITLE_REQUIRED", "Step " + stepId + " needs a name", stepId, "title")
        const row = {
            stepId,
            laneId,
            title: title || stepId,
            description: textOf(step.description, limits.description, ec.l10n.localize("A step's description"), stepId, "description"),
            sequenceNum: orderNumber(step.sequenceNum, index + 1),
            targetRegistrationId: null,
            targetParameters: {},
            countProviderKey: null,
            countMetricId: null,
            catalogEntryId: null,
            wikiPageId: null,
            next: Array.isArray(step.next) ? step.next.map(String) : [],
            conditions: step.conditions && typeof step.conditions === "object" && !Array.isArray(step.conditions) ? step.conditions : {},
            ends: step.ends === true
        }
        // the worklist and its typed parameters
        const targetId = blank(step.targetRegistrationId) ? null : String(step.targetRegistrationId)
        const supplied =
            step.targetParameters && typeof step.targetParameters === "object" && !Array.isArray(step.targetParameters)
                ? step.targetParameters
                : {}
        if (!targetId) {
            if (Object.keys(supplied).length)
                problem("PARAMETER_UNKNOWN", title + " has link parameters and no worklist", stepId, "targetParameters")
        } else if (!reg.targets.has(targetId)) {
            problem(
                "TARGET_UNREGISTERED",
                title + " names a worklist that is not registered: " + shown(targetId, 60),
                stepId,
                "targetRegistrationId"
            )
        } else {
            const contract = reg.contracts.get(targetId)
            const parameters = {}
            let valid = true
            const names = Object.keys(supplied)
            if (names.length > limits.parameters) {
                valid = false
                problem("PARAMETER_UNKNOWN", title + " has too many link parameters", stepId, "targetParameters")
            }
            for (const name of names.slice(0, limits.parameters)) {
                const rule = contract.get(name)
                const value = supplied[name]
                if (blank(value)) continue
                if (!rule) {
                    valid = false
                    problem(
                        "PARAMETER_UNKNOWN",
                        reg.targets.get(targetId).title + " takes no parameter " + shown(name, 40),
                        stepId,
                        "targetParameters"
                    )
                } else if (rule.type === "organization") {
                    valid = false
                    problem(
                        "PARAMETER_FIXED",
                        shown(name, 40) + " is the map's organization and is not set on a step",
                        stepId,
                        "targetParameters"
                    )
                } else if (typeof value === "object" || !rule.values.includes(String(value))) {
                    valid = false
                    problem(
                        "PARAMETER_INVALID",
                        shown(name, 40) + " of " + reg.targets.get(targetId).title + " is one of: " + rule.values.join(", "),
                        stepId,
                        "targetParameters"
                    )
                } else parameters[name] = String(value)
            }
            // one bad parameter leaves the step without its link: a link is the registered one or none
            if (valid) Object.assign(row, {targetRegistrationId: targetId, targetParameters: parameters})
        }
        const reference = (field, registered, code, what) => {
            if (blank(step[field])) return
            const key = String(step[field])
            if (registered.has(key)) row[field] = key
            else problem(code, title + " names " + what + " that is not registered: " + shown(key, 60), stepId, field)
        }
        reference("countProviderKey", reg.providers, "COUNT_UNREGISTERED", "a count")
        reference("countMetricId", reg.metrics, "METRIC_UNREGISTERED", "a measure")
        reference("catalogEntryId", reg.entries, "REPORT_UNREGISTERED", "a report")
        if (!blank(step.wikiPageId)) {
            if (pagePattern.test(String(step.wikiPageId))) row.wikiPageId = String(step.wikiPageId)
            else problem("PAGE_INVALID", title + " names a Knowledge page by an id that is not one", stepId, "wikiPageId")
        }
        steps.push(row)
    })
    renumber(ordered(steps, laneOrder))
    for (const step of steps) {
        if (step.next.length > limits.next)
            problem("STEP_NEXT_INVALID", step.title + " leads to too many steps", step.stepId, "next")
        const next = []
        for (const stepId of step.next.slice(0, limits.next)) {
            if (stepId === step.stepId || !stepIds.has(stepId))
                problem("STEP_NEXT_INVALID", step.title + " leads to a step that is not in the map", step.stepId, "next")
            else if (!next.includes(stepId)) next.push(stepId)
        }
        step.next = next
        if (next.length) step.ends = false
        // a condition is an arrow's: one of a step it does not lead to went with the arrow
        const conditions = {}
        for (const stepId of next) {
            const text = Object.hasOwn(step.conditions, stepId)
                ? textOf(step.conditions[stepId], limits.title, ec.l10n.localize("An arrow's condition"), step.stepId, "conditions")
                : ""
            if (text) conditions[stepId] = text
        }
        step.conditions = conditions
    }
    return {lanes, steps, problems}
}
// The body a save stores: the checked lanes and steps numbered in their order (the steps over the whole map), known fields
// only, and the map's own facts.
function bodyOf(facts, checked) {
    return {
        kind: KIND,
        description: facts.description || "",
        organizationPartyId: facts.organizationPartyId || null,
        sourceDefinitionId: facts.sourceDefinitionId || null,
        sourceVersion: facts.sourceVersion ?? null,
        ...(facts.sourceStory ? {sourceStory: facts.sourceStory} : {}),
        lanes: checked.lanes.map((lane, index) => Object.assign({}, lane, {sequenceNum: index + 1})),
        steps: checked.steps.map((step, index) => {
            const stored = {stepId: step.stepId, laneId: step.laneId, title: step.title, sequenceNum: index + 1}
            if (step.description) stored.description = step.description
            if (step.targetRegistrationId) stored.targetRegistrationId = step.targetRegistrationId
            if (Object.keys(step.targetParameters).length) stored.targetParameters = step.targetParameters
            for (const field of ["countProviderKey", "countMetricId", "catalogEntryId", "wikiPageId"])
                if (step[field]) stored[field] = step[field]
            if (step.next.length) stored.next = step.next
            else if (step.ends) stored.ends = true
            if (Object.keys(step.conditions).length) stored.conditions = step.conditions
            return stored
        })
    }
}

// ===== reading a map =====
const isMap = definition => definition?.type === "report" && definition.body?.kind === KIND
// The version a copy records of its source: a saved map's own version; a shipped template's templateVersion, since the
// engine gives every shipped definition version 0.
const sourceVersionOf = definition =>
    definition.readOnly ? Number(definition.body?.templateVersion || 0) : Number(definition.version || 0)
// A flow map the viewer reads: the engine answers the definition to its owner, the group it is shared with and, a shipped
// one, to everyone; an organization's map only to one who sees its organization. Anything else is one refusal, so an id
// learns nothing.
function readMap(userScope, definitionId) {
    const unavailable = () => denied("MAP_UNAVAILABLE", ec.l10n.localize("This flow map is not available"))
    if (blank(definitionId)) unavailable()
    let definition = null
    try {
        definition = insights.asViewerApart(R + "get#Definition", {definitionId: String(definitionId)}).definition
    } catch (error) {
        unavailable()
    }
    if (!isMap(definition)) unavailable()
    const organizationPartyId = definition.body.organizationPartyId || null
    if (!definition.readOnly && !insights.sees(userScope, organizationPartyId)) unavailable()
    return definition
}
const canEdit = (userScope, definition) =>
    !!userScope.capabilities.flowEdit && !definition.readOnly && definition.ownerId === ec.user.userId
function organizationName(partyId) {
    if (!partyId) return ""
    return one("mantle.party.Organization", {partyId})?.organizationName || partyId
}
function groupName(userGroupId) {
    if (!userGroupId) return "Private"
    return one("moqui.security.UserGroup", {userGroupId})?.description || userGroupId
}
// What a map is a copy of, in words, and whether that source has changed since; the source's title only when the viewer
// reads it. A map made from a process story says which one, as it was read then: the story is not looked at again.
function provenance(userScope, body) {
    const story = body.sourceStory
    if (story && typeof story === "object")
        return {
            sourceText: ec.resource.expand("Made from the process story ${title} (${component})", "", {
                title: shown(story.title || story.story, limits.title),
                component: shown(story.component, limits.title)
            }),
            sourceChangedText: ""
        }
    if (blank(body.sourceDefinitionId)) return {sourceText: "", sourceChangedText: ""}
    let source = null
    try {
        source = readMap(userScope, body.sourceDefinitionId)
    } catch (error) {
        // the source was removed, or is not the viewer's to read
    }
    const version = Number(body.sourceVersion || 0)
    const sourceText =
        "Copied from " +
        (source ? shown(source.title || source.id, limits.title) : "a map that is no longer available") +
        ", version " +
        version
    const current = source ? sourceVersionOf(source) : version
    return {
        sourceText,
        sourceChangedText:
            current !== version
                ? "Its source is now version " + current + ". This map was left as it is; compare the two and copy what you want."
                : ""
    }
}
const defaultMapId = () => {
    const stored = ec.user.getPreference(defaultKey)
    return blank(stored) ? null : String(stored)
}
function mapFacts(userScope, definition) {
    const body = definition.body
    const template = !!definition.readOnly
    return Object.assign(
        {
            definitionId: definition.id,
            title: shown(definition.title || definition.id, limits.title),
            description: shown(body.description, limits.description),
            template,
            kindText: template ? ec.l10n.localize("Suite template") : ec.l10n.localize("Organization map"),
            organizationPartyId: template ? null : body.organizationPartyId || null,
            organizationName: template ? "Every organization" : organizationName(body.organizationPartyId),
            version: template ? sourceVersionOf(definition) : Number(definition.version || 0),
            ownerText: template ? "IronStone" : definition.ownerId === ec.user.userId ? "You" : "Shared",
            sharing: template ? "Everyone" : groupName(definition.userGroupId),
            userGroupId: definition.userGroupId || null,
            canEdit: canEdit(userScope, definition),
            canCopy: !!userScope.capabilities.flowEdit,
            isDefault: defaultMapId() === definition.id,
            url: mapUrl + "?definitionId=" + encodeURIComponent(definition.id)
        },
        template ? {sourceText: "", sourceChangedText: ""} : provenance(userScope, body)
    )
}

// The maps the viewer reads: the engine's report definitions of kind flowmap, the suite templates and the organizations'
// maps whose organization the viewer sees.
function readableMaps(userScope) {
    return Array.from(insights.asViewer(R + "list#Definitions", {definitionType: "report"}).definitions || []).filter(
        definition => isMap(definition) && (definition.readOnly || insights.sees(userScope, definition.body.organizationPartyId))
    )
}
// find#Maps: the list (design §9 FlowMaps), an organization's maps before the templates, filtered by organization (its maps
// and the templates), kind (template or copy) and text; with the choices its find and CopyMap need.
function findMaps(p) {
    const userScope = viewer()
    const context = insights.context({appRoot: "Insights", organizationPartyId: p.organizationPartyId || null})
    const text = String(p.text || "")
        .trim()
        .toLowerCase()
    const chosen = blank(p.organizationPartyId) ? null : String(p.organizationPartyId)
    const maps = readableMaps(userScope)
        .filter(definition => blank(p.kind) || (p.kind === "template") === !!definition.readOnly)
        .filter(definition => !chosen || definition.readOnly || definition.body.organizationPartyId === chosen)
        .filter(
            definition =>
                !text ||
                [definition.title, definition.body.description].some(value =>
                    String(value || "")
                        .toLowerCase()
                        .includes(text)
                )
        )
        .map(definition => mapFacts(userScope, definition))
        .sort((a, b) => Number(a.template) - Number(b.template) || a.title.localeCompare(b.title))
    return {
        maps,
        canCopy: !!userScope.capabilities.flowEdit,
        organizations: context.organizations,
        organizationPartyId: chosen,
        groups: userScope.capabilities.flowEdit ? insights.execute("shareGroups", {}).groups : [],
        kindOptions: [
            {value: "copy", label: ec.l10n.localize("Organization maps")},
            {value: "template", label: ec.l10n.localize("Suite templates")}
        ]
    }
}
// The map FlowMap opens without one named: the viewer's default if they still read it, else the default of the organization
// in scope (Insights Settings, P10) if they read it, else a map of that organization, else the suite's customer flow, else
// the first.
function openingMapId(userScope, organizationPartyId) {
    const maps = readableMaps(userScope)
    const chosen = defaultMapId()
    const organizationDefault = organizationPartyId
        ? insights.organizationSettings(organizationPartyId).values.defaultMapId
        : null
    const pick =
        maps.find(definition => definition.id === chosen) ||
        maps.find(definition => definition.id === organizationDefault) ||
        maps.find(
            definition =>
                !definition.readOnly && organizationPartyId && definition.body.organizationPartyId === organizationPartyId
        ) ||
        maps.find(definition => definition.id === "insights-flowmap-customer") ||
        maps[0]
    return pick ? pick.id : null
}

// ===== get#Map =====
// The viewer's link to a step's worklist: the registered route with the step's checked parameters and, where the target
// takes it, the organization in the map's scope; null when the route does not open to the viewer's own groups or they lack
// its permission.
function worklist(step, reg, grants, organizationPartyId) {
    const target = step.targetRegistrationId ? reg.targets.get(step.targetRegistrationId) : null
    if (!target) return null
    try {
        if (blank(target.routePath) || !admin.destinationOpens(grants, target.routePath)) return null
        if (target.requiredPermission && !lib.access.has(target.requiredPermission)) return null
    } catch (error) {
        ec.logger.error("Insights flow target " + target.targetId + " was not checked: " + error.message)
        return null
    }
    const query = Object.entries(step.targetParameters).map(
        ([name, value]) => encodeURIComponent(name) + "=" + encodeURIComponent(value)
    )
    if (organizationPartyId)
        for (const [name, rule] of reg.contracts.get(String(target.targetId)))
            if (rule.type === "organization") query.push(encodeURIComponent(name) + "=" + encodeURIComponent(organizationPartyId))
    return {
        title: target.title,
        meaning: target.description || "",
        ownerApp: target.ownerApp,
        url: "/qapps/" + target.routePath + (query.length ? "?" + query.join("&") : "")
    }
}
// A page's title as Knowledge shows it: its first heading, else its name.
function pageTitle(page) {
    let text = ""
    try {
        text = page.exists && page.pageReference ? String(page.pageReference.getText() ?? "") : ""
    } catch (error) {
        text = ""
    }
    const heading = text.match(/^\s{0,3}#{1,6}\s+(.+?)\s*#*\s*$/m)
    return shown(heading ? heading[1].replace(/[*_`]/g, "").trim() : page.pageName || "Procedure", limits.title)
}
// The Knowledge page of a step, for a viewer whose own grants open Commons Knowledge and whom the wiki lets read the page
// (map read grants no page); null otherwise, naming nothing.
function article(step, mapId, knowledgeOpens) {
    if (!step.wikiPageId || !knowledgeOpens) return null
    try {
        const page = apart("ironstone.commons.KnowledgeServices.get#PageRef", {wikiPageId: step.wikiPageId, need: "view"})
        if (!page.found) return null
        return {
            title: pageTitle(page),
            url:
                storyUrl +
                "?wikiPageId=" +
                encodeURIComponent(page.wikiPageId) +
                "&definitionId=" +
                encodeURIComponent(mapId) +
                "&stepId=" +
                encodeURIComponent(step.stepId)
        }
    } catch (error) {
        return null
    }
}
// get#Map: a map as the viewer reads it (design §9 FlowMap): its lanes with their steps, the same steps as one ordered list,
// the handoffs as edge rows (source, target, their names and lanes, the source's count: the node-graph frame of
// impl-insights F26) and the selected step. Validated again here, whatever saved it. Each step answers only what the viewer
// may read; a count that fails is that step's alone.
function getMap(p) {
    const userScope = viewer()
    const requested = blank(p.definitionId) ? null : String(p.definitionId)
    let opening = requested
    if (!opening) {
        const scope = insights.context({appRoot: "Insights"})
        opening = openingMapId(userScope, scope.organizationPartyId)
        if (!opening) return {map: null, lanes: [], steps: [], edges: [], selectedStep: null, problems: [], organizations: []}
    }
    const definition = readMap(userScope, opening)
    const body = definition.body
    const fixedOrganization = definition.readOnly ? null : body.organizationPartyId || null
    // a template's counts are for the organization the viewer chooses (one of theirs); a copy's for its own
    const context = insights.context({
        appRoot: "Insights",
        organizationPartyId: fixedOrganization || p.organizationPartyId || null
    })
    const organizationPartyId = context.organizationPartyId || null
    const reg = registrations()
    const checked = checkBody(body, reg)
    const grants = insights.grants()
    const showCounts = !(p.counts === false || p.counts === "false" || p.counts === "N")

    // the counts, each provider called as the viewer by the attention board's own rules; a board that fails leaves every
    // step without its count and says so
    const cards = new Map()
    let countsFailed = false
    let asOfText = ""
    const providerKeys = Array.from(new Set(checked.steps.map(step => step.countProviderKey).filter(Boolean)))
    if (showCounts && providerKeys.length) {
        try {
            const board = registry.attention({organizationPartyId, providerKeys})
            asOfText = board.asOfText
            for (const group of board.groups) for (const card of group.cards) cards.set(card.providerKey, card)
        } catch (error) {
            ec.logger.error("Insights flow map " + definition.id + " counts failed: " + error.message)
            countsFailed = true
        }
    }
    let knowledgeOpens = false
    try {
        knowledgeOpens = checked.steps.some(step => step.wikiPageId) && admin.destinationOpens(grants, knowledgePath)
    } catch (error) {
        ec.logger.error("Insights flow map: Knowledge was not checked: " + error.message)
    }
    const catalog = checked.steps.some(step => step.catalogEntryId) ? registry.reader() : null
    const laneTitles = new Map(checked.lanes.map(lane => [lane.laneId, lane.title]))
    const titles = new Map(checked.steps.map(step => [step.stepId, step.title]))
    const following = leadsTo(checked.steps)

    const steps = checked.steps.map((step, index) => {
        const link = worklist(step, reg, grants, organizationPartyId)
        const card = step.countProviderKey ? cards.get(step.countProviderKey) : null
        const failed = !!card && card.state === "failed"
        const measure = step.countMetricId ? reg.metrics.get(step.countMetricId) : null
        const measureShown =
            measure && (!measure.requiredPermission || lib.access.has(measure.requiredPermission)) ? measure : null
        const entry = step.catalogEntryId ? reg.entries.get(step.catalogEntryId) : null
        const report = entry && catalog.reads(entry) ? entry : null
        const page = article(step, definition.id, knowledgeOpens)
        const ownerApp = link?.ownerApp || card?.ownerApp || report?.ownerApp || ""
        const live = !!(link || (card && !failed) || report || page)
        return {
            stepId: step.stepId,
            laneId: step.laneId,
            laneTitle: laneTitles.get(step.laneId),
            position: index + 1,
            title: step.title,
            description: step.description,
            live,
            // a step with nothing to open says so; one whose links the viewer may not use reads the same
            stateText: live ? "" : "Information",
            ownerName: ownerName(ownerApp),
            targetTitle: link ? link.title : "",
            targetMeaning: link ? link.meaning : "",
            url: link ? link.url : null,
            countText: card ? (failed ? "Unavailable" : card.countText + (card.overdueText ? " · " + card.overdueText : "")) : "",
            countTitle: card ? card.title : "",
            countMeaning: card ? card.description : "",
            countFailed: failed,
            countMessage: failed ? card.message : "",
            countUrl: card && !failed ? card.url : null,
            countScope: card ? card.scopeText : "",
            measureText: measureShown ? measureShown.title + " (" + ownerName(measureShown.ownerApp) + ")" : "",
            reportTitle: report ? report.title : "",
            reportUrl: report && report.routePath ? "/qapps/" + report.routePath : null,
            articleTitle: page ? page.title : "",
            articleUrl: page ? page.url : null,
            nextIds: following.get(step.stepId),
            arrows: arrowsOf(step, following.get(step.stepId)),
            nextText: leadsToText(step, following.get(step.stepId), titles),
            selectUrl:
                mapUrl + "?definitionId=" + encodeURIComponent(definition.id) + "&stepId=" + encodeURIComponent(step.stepId)
        }
    })
    const byId = new Map(steps.map(step => [step.stepId, step]))
    const edges = []
    for (const step of checked.steps)
        for (const targetId of following.get(step.stepId)) {
            const source = byId.get(step.stepId)
            const target = byId.get(targetId)
            edges.push({
                source: source.stepId,
                target: target.stepId,
                sourceLabel: source.title,
                targetLabel: target.title,
                sourceGroup: source.laneTitle,
                targetGroup: target.laneTitle,
                count: step.countProviderKey && cards.has(step.countProviderKey) ? cards.get(step.countProviderKey).count : null,
                order: edges.length + 1
            })
        }
    const facts = mapFacts(userScope, definition)
    return {
        map: facts,
        organizationPartyId,
        // a template is read for one of the viewer's organizations; an organization's map is its own
        organizations: fixedOrganization ? [] : context.organizations,
        lanes: checked.lanes.map(lane =>
            Object.assign({}, lane, {
                steps: steps.filter(step => step.laneId === lane.laneId)
            })
        ),
        steps,
        edges,
        selectedStep: (blank(p.stepId) ? null : byId.get(String(p.stepId))) || null,
        countsShown: showCounts,
        countsText: countsFailed ? "The counts could not be read just now." : asOfText ? "Counts as of " + asOfText + "." : "",
        // what the map's editors fix; a reader is told nothing of a reference that does not hold
        problems: userScope.capabilities.flowEdit ? checked.problems : [],
        problemCount: userScope.capabilities.flowEdit ? checked.problems.length : 0
    }
}

// validate#Map: a body, or a map the caller reads, against the registrations; for the editor and for a check before an import.
function validateMap(p) {
    const userScope = editor()
    const body = blank(p.definitionId) ? p.map : readMap(userScope, p.definitionId).body
    const checked = checkBody(body, registrations())
    return {
        valid: checked.problems.length === 0,
        problems: checked.problems,
        laneCount: checked.lanes.length,
        stepCount: checked.steps.length
    }
}

// ===== writing =====
// The caller's own map, for a change: a flow editor's, not a template, theirs, at the version they read.
function ownMap(userScope, p) {
    const definition = readMap(userScope, p.definitionId)
    if (definition.readOnly) denied("MAP_READ_ONLY", "A suite template is not changed; copy it for your organization")
    if (definition.ownerId !== ec.user.userId) denied("MAP_NOT_OWNED", "Only its owner changes a map; copy it to make your own")
    if (!blank(p.expectedVersion) && Number(p.expectedVersion) !== Number(definition.version))
        denied("MAP_CHANGED", "The map changed since you read it; reload and try again")
    return definition
}
function shareGroup(userGroupId) {
    const group = blank(userGroupId) ? null : String(userGroupId)
    if (group && !insights.shareGroupIds().includes(group))
        denied("SHARE_GROUP_UNAVAILABLE", "Share only with a group you belong to")
    return group
}
// A page a map newly names must be one its editor reads in Knowledge (referenced content is checked, never shared by the map).
function checkPages(steps, before) {
    const known = new Set(before.map(step => step.wikiPageId).filter(Boolean))
    for (const step of steps) {
        if (!step.wikiPageId || known.has(step.wikiPageId)) continue
        let found = false
        try {
            const page = apart("ironstone.commons.KnowledgeServices.get#PageRef", {wikiPageId: step.wikiPageId, need: "view"})
            found = !!page.found && !page.isNotes
        } catch (error) {
            found = false
        }
        if (!found) denied("PAGE_UNAVAILABLE", step.title + " names a Knowledge page that is not available to you")
    }
}
// Save a map's body as the caller through the engine (its owner and version checks, and a new version): refused while the
// body has a problem, each named. The flow editor's group holds no engine save of its own: the grant is on this module's
// writing operations (BOSS_INS_REPORT_FLOW, an inheritable ALWAYS), so the engine's save, restore and delete are reached only
// below them, after their checks, and only for a flow map.
function saveMap(definitionId, title, userGroupId, version, facts, lanes, steps, before, note) {
    const cleanTitle = String(title ?? "").trim()
    if (!cleanTitle) denied("TITLE_REQUIRED", "Name the map")
    if (cleanTitle.includes("${")) denied("TEXT_INVALID", "The map's name cannot contain ${")
    if (cleanTitle.length > limits.title) denied("TEXT_TOO_LONG", "The map's name is longer than " + limits.title + " characters")
    const description = String(facts.description ?? "").trim()
    if (description.includes("${")) denied("TEXT_INVALID", "The map's description cannot contain ${")
    if (description.length > limits.description)
        denied("TEXT_TOO_LONG", "The map's description is longer than " + limits.description + " characters")
    const checked = checkBody({kind: KIND, lanes, steps}, registrations())
    if (checked.problems.length) {
        const first = checked.problems[0]
        const more = checked.problems.length - 1
        denied(first.reasonCode, first.message + (more ? " (and " + more + " more)" : ""))
    }
    if (!checked.lanes.length) denied("LANE_REQUIRED", "A map has at least one lane")
    checkPages(checked.steps, before)
    const definition = {
        id: definitionId,
        type: "report",
        title: cleanTitle,
        body: bodyOf(Object.assign({}, facts, {description}), checked),
        userGroupId
    }
    if (version != null) definition.version = version
    const saved = insights.asViewer(R + "save#Definition", {definition, note: shown(note, 200)}).definition
    return {definitionId: saved.id, version: Number(saved.version)}
}
const factsOf = body => ({
    description: body.description || "",
    organizationPartyId: body.organizationPartyId || null,
    sourceDefinitionId: body.sourceDefinitionId || null,
    sourceVersion: body.sourceVersion ?? null,
    sourceStory: body.sourceStory || null
})
// The id of a new map of the caller's.
const newMapId = () =>
    "ins-flowmap-" +
    String(ec.user.userId)
        .toLowerCase()
        .replace(/[^a-z0-9]/g, "") +
    "-" +
    Date.now()
// copy#Map: a flow editor's copy of a map they read, for one of their organizations, under its own name, private or shared
// with one of their own groups; the source and its version are recorded. A reference of the source that no longer holds is
// left out of the copy. The copy is the caller's; nothing of the source's sharing goes with it.
function copyMap(p) {
    return attempt(() => {
        const userScope = editor()
        const source = readMap(userScope, p.sourceDefinitionId)
        const sourceVersion = sourceVersionOf(source)
        if (!blank(p.sourceVersion) && Number(p.sourceVersion) !== sourceVersion)
            denied("SOURCE_CHANGED", "The map changed since you read it; reload and try again")
        if (blank(p.organizationPartyId)) denied("ORGANIZATION_REQUIRED", "Choose the organization the map is for")
        insights.context({appRoot: "Insights", organizationPartyId: String(p.organizationPartyId)})
        const group = shareGroup(p.userGroupId)
        const checked = checkBody(source.body, registrations())
        const facts = {
            description: source.body.description || "",
            organizationPartyId: String(p.organizationPartyId),
            sourceDefinitionId: source.id,
            sourceVersion
        }
        const title = blank(p.title) ? source.title : p.title
        return saveMap(
            newMapId(),
            title,
            group,
            null,
            facts,
            checked.lanes,
            checked.steps,
            checked.steps,
            "Copied from " + source.id + " version " + sourceVersion
        )
    }, "The map could not be copied")
}
// store#Map: the typed input of design §9 FlowMapEditor. The name, description and sharing are set together when a title is
// given; lanes and steps each replace the map's when given. The organization is the copy's and is not changed here.
function storeMap(p) {
    return attempt(() => {
        const userScope = editor()
        const definition = ownMap(userScope, p)
        const current = checkBody(definition.body, registrations())
        const facts = factsOf(definition.body)
        if (!blank(p.organizationPartyId) && String(p.organizationPartyId) !== facts.organizationPartyId)
            denied("ORGANIZATION_FIXED", "A map stays with its organization; copy it for another")
        const identity = p.title != null
        if (identity) facts.description = p.description
        return saveMap(
            definition.id,
            identity ? p.title : definition.title,
            identity ? shareGroup(p.userGroupId) : definition.userGroupId || null,
            Number(definition.version),
            facts,
            Array.isArray(p.lanes) ? p.lanes : current.lanes,
            Array.isArray(p.steps) ? p.steps : current.steps,
            current.steps,
            blank(p.versionNote) ? "Map changed" : p.versionNote
        )
    }, "The map could not be saved")
}
// A new id for a lane or a step: its name in lower case, unique in the map; ids never change afterwards.
function newId(title, taken, fallback) {
    const base =
        String(title || "")
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, "-")
            .replace(/^-+|-+$/g, "")
            .slice(0, 30) || fallback
    let id = base
    for (let suffix = 2; taken.has(id); suffix++) id = base + "-" + suffix
    return id
}
// Move the row at index one place among the rows that share its group (a step's lane), swapping their order.
function move(list, index, direction, sameGroup) {
    const step = direction === "up" ? -1 : 1
    for (let other = index + step; other >= 0 && other < list.length; other += step) {
        if (!sameGroup(list[other], list[index])) continue
        const moved = list[index]
        list[index] = list[other]
        list[other] = moved
        return
    }
}
// A step's link parameters as an editor types them (view=draft&late=Y), as a map; a stored map is taken as it is.
function parametersOf(p) {
    if (p.targetParameters && typeof p.targetParameters === "object") return p.targetParameters
    const parameters = {}
    for (const pair of String(p.targetParametersText || "")
        .split(/[&\n,]/)
        .map(text => text.trim())
        .filter(Boolean)) {
        const at = pair.indexOf("=")
        if (at <= 0) denied("PARAMETER_INVALID", "Write a link parameter as name=value")
        parameters[pair.slice(0, at).trim()] = pair.slice(at + 1).trim()
    }
    return parameters
}
// store#MapLane: add a lane (no laneId), rename it, move it up or down, or remove it once it holds no step.
function storeMapLane(p) {
    return attempt(() => {
        const userScope = editor()
        const definition = ownMap(userScope, p)
        const current = checkBody(definition.body, registrations())
        const lanes = current.lanes.map(lane => Object.assign({}, lane))
        let note
        if (blank(p.laneId)) {
            const laneId = newId(p.title, new Set(lanes.map(lane => lane.laneId)), "lane")
            lanes.push({laneId, title: p.title, description: p.description, sequenceNum: lanes.length + 1})
            note = "Lane added: " + laneId
        } else {
            const index = lanes.findIndex(lane => lane.laneId === String(p.laneId))
            if (index < 0) denied("LANE_UNAVAILABLE", "That lane is not in the map")
            if (truthy(p.remove)) {
                const held = current.steps.filter(step => step.laneId === lanes[index].laneId).length
                if (held)
                    denied(
                        "LANE_IN_USE",
                        lanes[index].title + " holds " + held + (held === 1 ? " step" : " steps") + "; move or remove them first"
                    )
                note = "Lane removed: " + lanes[index].laneId
                lanes.splice(index, 1)
            } else if (p.move === "up" || p.move === "down") {
                move(lanes, index, p.move, () => true)
                note = "Lane moved: " + String(p.laneId)
            } else {
                Object.assign(lanes[index], {title: p.title, description: p.description})
                note = "Lane changed: " + lanes[index].laneId
            }
        }
        renumber(lanes)
        return saveMap(
            definition.id,
            definition.title,
            definition.userGroupId || null,
            Number(definition.version),
            factsOf(definition.body),
            lanes,
            current.steps,
            current.steps,
            note
        )
    }, "The lane could not be saved")
}
// Put a step right after another step of the map, of whatever lane (none: first).
function putAfter(steps, step, previousStepId) {
    const rest = steps.filter(other => other !== step)
    const after = blank(previousStepId) ? -1 : rest.findIndex(other => other.stepId === String(previousStepId))
    if (after < 0 && !blank(previousStepId))
        denied("STEP_UNAVAILABLE", ec.l10n.localize("The step it goes after is not in the map"))
    rest.splice(after + 1, 0, step)
    steps.splice(0, steps.length, ...rest)
}
// Add, remove or name one handoff of a step (nextStepId), as the map draws them (leadsTo): a step whose handoff was the order of
// its lane keeps it beside one added, and one whose last handoff is removed ends the flow. nextCondition is the condition of the
// one added or updated, empty for none; without it an arrow keeps its own.
function link(steps, step, p) {
    const target = steps.find(other => other.stepId === String(p.nextStepId ?? ""))
    if (!target) denied("STEP_UNAVAILABLE", ec.l10n.localize("The step it leads to is not in the map"))
    if (target === step) denied("STEP_NEXT_INVALID", ec.l10n.localize("A step does not lead to itself"))
    const drawn = leadsTo(steps).get(step.stepId)
    const there = drawn.includes(target.stepId)
    if (p.linkAction === "update" && !there) denied("LINK_UNAVAILABLE", ec.l10n.localize("That arrow is not in the map"))
    if (p.linkAction === "remove" ? there : !there) {
        step.next = there ? drawn.filter(stepId => stepId !== target.stepId) : drawn.concat(target.stepId)
        step.ends = !step.next.length
    }
    if (p.linkAction === "remove" || p.nextCondition == null) return
    const condition = String(p.nextCondition).trim()
    if (condition === (step.conditions[target.stepId] || "")) return
    // the arrow of the lane's order is written down with its condition
    if (!step.next.length) step.next = drawn
    step.conditions = Object.assign({}, step.conditions, {[target.stepId]: condition})
}
// store#MapStep: add a step (no stepId) at the end of its lane or at a place, change it, move it (up or down in its lane, or to
// a place), add or remove one of its handoffs, or remove it (the steps that led to it no longer do). A move or a handoff that
// leaves the map as it is makes no version.
function storeMapStep(p) {
    return attempt(() => {
        const userScope = editor()
        const definition = ownMap(userScope, p)
        const current = checkBody(definition.body, registrations())
        const steps = current.steps.map(step => Object.assign({}, step))
        const unchanged = () => JSON.stringify(steps) === JSON.stringify(current.steps)
        const fields = () => ({
            laneId: p.laneId,
            title: p.title,
            description: p.description,
            targetRegistrationId: p.targetRegistrationId,
            targetParameters: parametersOf(p),
            countProviderKey: p.countProviderKey,
            countMetricId: p.countMetricId,
            catalogEntryId: p.catalogEntryId,
            wikiPageId: p.wikiPageId,
            next: Array.isArray(p.nextStepIds)
                ? p.nextStepIds
                : String(p.nextStepIds || "")
                      .split(",")
                      .map(text => text.trim())
                      .filter(Boolean),
            ends: truthy(p.ends)
        })
        // the place given: a lane (its own without one) and the step it goes after
        const toPlace = step => {
            if (!blank(p.laneId)) step.laneId = String(p.laneId)
            if (!current.lanes.some(lane => lane.laneId === step.laneId))
                denied("LANE_UNAVAILABLE", ec.l10n.localize("That lane is not in the map"))
            putAfter(steps, step, p.previousStepId)
        }
        // after the last step of its lane; the first of its lane stays where it is in the map
        const toLaneEnd = step => {
            const last = steps.filter(other => other !== step && other.laneId === String(step.laneId)).pop()
            if (last) putAfter(steps, step, last.stepId)
        }
        // a step to go after with no place asked for, or a step to lead to with no action, is refused, not left out
        if (blank(p.move) ? !blank(p.previousStepId) : !["up", "down", "place"].includes(p.move))
            denied("MOVE_INVALID", ec.l10n.localize("Move a step up, down or to a place"))
        if (blank(p.linkAction) ? !blank(p.nextStepId) || !blank(p.nextCondition) : !["add", "remove", "update"].includes(p.linkAction))
            denied("LINK_INVALID", ec.l10n.localize("Add, name or remove an arrow of the step"))
        if (blank(p.expectedVersion) && (p.move === "place" || !blank(p.linkAction)))
            denied("VERSION_REQUIRED", ec.l10n.localize("Read the map and give the version you read"))
        let note
        if (blank(p.stepId)) {
            const stepId = newId(p.title, new Set(steps.map(step => step.stepId)), "step")
            const step = Object.assign({stepId}, fields())
            steps.push(step)
            if (p.move === "place") toPlace(step)
            else toLaneEnd(step)
            note = "Step added: " + stepId
        } else {
            const index = steps.findIndex(step => step.stepId === String(p.stepId))
            if (index < 0) denied("STEP_UNAVAILABLE", ec.l10n.localize("That step is not in the map"))
            const step = steps[index]
            const stepId = step.stepId
            if (truthy(p.remove)) {
                steps.splice(index, 1)
                steps.forEach(other => (other.next = other.next.filter(next => next !== stepId)))
                note = "Step removed: " + stepId
            } else if (!blank(p.move) || !blank(p.linkAction)) {
                if (!blank(p.linkAction)) link(steps, step, p)
                else if (p.move === "place") toPlace(step)
                else move(steps, index, p.move, (a, b) => a.laneId === b.laneId)
                renumber(steps)
                if (unchanged()) return {definitionId: definition.id, version: Number(definition.version)}
                note = blank(p.linkAction)
                    ? "Step moved: " + stepId
                    : {add: "Arrow added: ", remove: "Arrow removed: ", update: "Arrow named: "}[p.linkAction] +
                      stepId +
                      " to " +
                      p.nextStepId
            } else {
                // a step moved to another lane goes to that lane's end
                const moved = String(p.laneId) !== step.laneId
                Object.assign(step, fields())
                if (moved) toLaneEnd(step)
                note = "Step changed: " + stepId
            }
        }
        renumber(steps)
        return saveMap(
            definition.id,
            definition.title,
            definition.userGroupId || null,
            Number(definition.version),
            factsOf(definition.body),
            current.lanes,
            steps,
            current.steps,
            note
        )
    }, "The step could not be saved")
}
// restore#Map: an earlier version of the caller's map as a new current version (the engine's restore), at the version read.
function restoreMap(p) {
    return attempt(() => {
        const userScope = editor()
        const definition = ownMap(userScope, p)
        const version = Number(p.version)
        if (!Number.isInteger(version) || version < 1 || version >= Number(definition.version))
            denied("VERSION_UNAVAILABLE", "Choose an earlier version of the map")
        const restored = insights.asViewer(R + "restore#Definition", {
            definitionId: definition.id,
            version,
            note: "Restored version " + version
        }).definition
        return {definitionId: restored.id, version: Number(restored.version)}
    }, "The version could not be restored")
}
// delete#Map: retire the caller's own map with its versions (the engine refuses one still referenced); a default that
// pointed to it is the caller's to choose again.
function deleteMap(p) {
    return attempt(() => {
        const userScope = editor()
        const definition = ownMap(userScope, p)
        insights.asViewer(R + "delete#Definition", {definitionId: definition.id})
        if (defaultMapId() === definition.id) ec.user.setPreference(defaultKey, "")
        return {definitionId: definition.id, title: shown(definition.title, limits.title)}
    }, "The map could not be removed")
}
// store#DefaultMap: the map FlowMap opens for the caller, one they read; none clears it. The preference grants nothing.
function storeDefaultMap(p) {
    return attempt(() => {
        const userScope = viewer()
        const definitionId = blank(p.definitionId) ? "" : readMap(userScope, p.definitionId).id
        ec.user.setPreference(defaultKey, definitionId)
        return {definitionId: definitionId || null}
    }, "Your default map could not be saved")
}

// ===== a map from a process story (plans/archive/Dev-HEMP.md H40) =====
// The components' process stories (their hemp/story files, on the server as shipped) are read by the framework's
// org.moqui.hemp.StoryServices, by a component's and a story's name; it asks for its own permission, which BOSS grants its flow
// editors, after editor() here. A map made from one is a copy: it keeps where it came from and what was read (sourceStory), and
// nothing reads the file for it again.
const H = "org.moqui.hemp.StoryServices."
// Text as it is shown, cut when it is longer than max: at a word, or at a character where no space is near the end (a text in
// Chinese or Japanese), never inside a character that takes two places.
function cut(value, max) {
    const whole = shown(value, 100000)
    if (whole.length <= max) return whole
    let head = whole.slice(0, max - 1)
    if (/[\uD800-\uDBFF]$/.test(head)) head = head.slice(0, -1)
    const at = whole[head.length] === " " ? head.length : head.lastIndexOf(" ")
    return (at > Math.max(0, max - 30) ? head.slice(0, at) : head).replace(/[\s,;:.(，、；：。（-]+$/, "") + "…"
}
const capital = text => text.charAt(0).toUpperCase() + text.slice(1)
// Why a story makes no map, from its counts, or null: a map's own limits.
function storyRefusal(story) {
    if (!story.stepCount) return {code: "STORY_EMPTY", text: ec.l10n.localize("This story has no step yet.")}
    if (story.laneCount <= limits.lanes && story.stepCount <= limits.steps) return null
    const size = ec.resource.expand(
        "This story is too large for a map. Lanes: ${laneCount} (at most ${maxLanes}). Steps: ${stepCount} (at most ${maxSteps}).",
        "",
        {laneCount: story.laneCount, stepCount: story.stepCount, maxLanes: limits.lanes, maxSteps: limits.steps}
    )
    const detailed = (story.steps || []).some(step => step.detail && step.detail.loaded)
    return {code: "STORY_TOO_LARGE", text: detailed ? size + " " + ec.l10n.localize("Choose one of its detailed stories.") : size}
}
// A story's lanes and steps as a map's: a lane for each actor who comes first in a step, a step for each activity in the order of
// the story with its action as its name and the whole sentence as its description, which also says a time flow's period and which
// story tells a high-level step in detail. Each arrow is written, and ends on each last step, so none is drawn that the story does
// not have; the way into an alternate flow has the condition of its first step, or says that it is one.
function storyAsMap(story) {
    const laneIds = new Map()
    const lanes = story.lanes.map((lane, index) => {
        const title = cut(lane.title || ec.l10n.localize("No actor"), limits.title)
        const laneId = newId(title, new Set(laneIds.values()), "lane")
        laneIds.set(lane.laneId, laneId)
        return {laneId, title, sequenceNum: index + 1}
    })
    const stepIds = new Map()
    for (const step of story.steps) {
        const taken = new Set(stepIds.values())
        const own = idPattern.test(step.stepId) && !taken.has(step.stepId)
        stepIds.set(step.stepId, own ? step.stepId : newId(step.action, taken, "step"))
    }
    const byKey = new Map(story.steps.map(step => [step.stepId, step]))
    const steps = story.steps.map((step, index) => {
        const more = [
            step.period ? ec.resource.expand("Period: ${period}.", "", {period: cut(step.period, limits.title)}) : "",
            step.detail
                ? ec.resource.expand("In detail: the process story ${title} (${component}).", "", {
                      title: cut(step.detail.title, 200),
                      component: step.detail.component
                  })
                : ""
        ]
            .filter(Boolean)
            .join(" ")
        const next = []
        const conditions = {}
        for (const lead of step.leadsTo) {
            const stepId = stepIds.get(lead.key)
            next.push(stepId)
            const target = byKey.get(lead.key)
            // into an alternate flow, not back from one
            if (lead.alternate && target.alternate)
                conditions[stepId] = cut(target.condition, limits.title) || ec.l10n.localize("Alternate flow")
        }
        return {
            stepId: stepIds.get(step.stepId),
            laneId: laneIds.get(step.laneId),
            title: cut(capital(step.action || step.sentence || step.stepId), limits.title),
            description: [cut(step.sentence, limits.description - more.length - 1), more].filter(Boolean).join(" "),
            sequenceNum: index + 1,
            next,
            conditions,
            ends: !next.length
        }
    })
    return {lanes, steps}
}
const readStory = p => apart(H + "get#Story", {component: String(p.component ?? ""), story: String(p.story ?? "")})
// The components that hold no business application, by the directory of their set (runtime/components/components.xml): the
// framework's own, those for development and those for tests.
const frameworkSets = ["base", "dev", "test"]
function frameworkComponents() {
    const locations = ec.factory.getComponentBaseLocations() || {}
    const setOf = name => String(locations[name]).split(/[\\/]+/).filter(Boolean).at(-2)
    return new Set(Object.keys(locations).filter(name => frameworkSets.includes(setOf(name))))
}
// find#ProcessStories: the stories to choose from, by title, one page of them; each with its counts and whether a map can be made
// of it, and one that cannot be read with why. Those of the framework's components are listed when asked for (includeFramework,
// or one of them as component), else leftOutText counts those the find left out. emptyText says why there is none.
function findStories(p) {
    editor()
    let found
    try {
        found = apart(H + "find#Stories", {})
    } catch (error) {
        const code = reasonCode(error)
        if (!code) throw error
        return Object.assign(lib.pageList([], p, "stories"), {
            components: [],
            leftOutCount: 0,
            leftOutText: "",
            emptyText: String(error.message).replace(/^(Error:\s*)?[A-Z][A-Z0-9_]+:\s*/, "")
        })
    }
    const all = Array.from(found.stories || [])
    const text = String(p.text || "")
        .trim()
        .toLowerCase()
    const framework = frameworkComponents()
    const offered = story => p.includeFramework === true || !framework.has(story.component) || story.component === p.component
    const matching = all
        .filter(story => blank(p.component) || story.component === p.component)
        .filter(story => !text || String(story.title).toLowerCase().includes(text))
    const leftOutCount = matching.filter(story => !offered(story)).length
    const listed = matching
        .filter(offered)
        .sort((a, b) => a.title.localeCompare(b.title) || a.component.localeCompare(b.component))
        .map(story => {
            const refused = story.problem ? null : storyRefusal(story)
            return {
                component: story.component,
                story: story.story,
                title: shown(story.title, 200),
                stepCount: story.problem ? null : story.stepCount,
                laneCount: story.problem ? null : story.laneCount,
                readable: !story.problem,
                ready: !story.problem && !refused,
                stateText: story.problem
                    ? ec.resource.expand("Cannot be read: ${problem}", "", {problem: shown(story.problem, 200)})
                    : !refused
                      ? ""
                      : refused.code === "STORY_EMPTY"
                        ? ec.l10n.localize("No step yet")
                        : ec.l10n.localize("Too large for a map")
            }
        })
    return Object.assign(lib.pageList(listed, p, "stories"), {
        components: [...new Set(all.filter(offered).map(story => story.component))].sort().map(value => ({value, label: value})),
        leftOutCount,
        leftOutText: !leftOutCount
            ? ""
            : ec.resource.expand(
                  text
                      ? "Matching stories of the framework and development components, not listed: ${count}."
                      : "Stories of the framework and development components, not listed: ${count}.",
                  "",
                  {count: leftOutCount}
              ),
        emptyText: listed.length
            ? ""
            : all.length
              ? ec.l10n.localize("No process story matches.")
              : found.setCount
                ? ec.l10n.localize("The components of this server have no process story.")
                : ec.l10n.localize(
                      "This server has no process stories: they are in the hemp directory of each component, and this server's package leaves it out."
                  )
    })
}
// get#ProcessStory: a story as the map it makes, to look at before making it, with the choices the map needs; or why it makes none
// and the detailed stories to choose from.
// A refusal has no story: without the null the answer would have the name asked for, a parameter of the same name.
const getStory = p => Object.assign({story: null}, insights.answering(p, () => storyPreview(p)))
function storyPreview(p) {
    const userScope = editor()
    const story = readStory(p)
    const refused = storyRefusal(story)
    const {lanes, steps} = refused ? {lanes: [], steps: []} : storyAsMap(story)
    // what a save would refuse is said here, before the map is made
    const problem = refused ? null : checkBody({kind: KIND, lanes, steps}, {}).problems[0]
    const laneTitles = new Map(lanes.map(lane => [lane.laneId, lane.title]))
    const titles = new Map(steps.map(step => [step.stepId, step.title]))
    const detailOf = step => (step.detail ? Object.assign({}, step.detail, {title: shown(step.detail.title, 200)}) : null)
    const details = new Map()
    for (const detail of story.steps.map(detailOf).filter(Boolean)) details.set(detail.component + ":" + detail.story, detail)
    const context = insights.context({appRoot: "Insights"})
    return {
        story: {
            component: String(p.component),
            story: String(p.story),
            title: shown(story.title, 200),
            mapTitle: cut(story.title, limits.title),
            description: shown(story.description, limits.description),
            hash: story.hash,
            stepCount: story.stepCount,
            laneCount: story.laneCount,
            ready: !refused && !problem,
            refusalText: refused ? refused.text : problem ? problem.message : ""
        },
        lanes,
        steps: steps.map((step, index) => {
            const detail = detailOf(story.steps[index])
            return {
                stepId: step.stepId,
                position: index + 1,
                laneId: step.laneId,
                laneTitle: laneTitles.get(step.laneId),
                title: step.title,
                description: step.description,
                arrows: arrowsOf(step, step.next),
                nextText: leadsToText(step, step.next, titles),
                detailTitle: detail ? detail.title : "",
                detailComponent: detail && detail.loaded ? detail.component : null,
                detailStory: detail && detail.loaded ? detail.story : null
            }
        }),
        detailedStories: Array.from(details.values()),
        organizations: context.organizations,
        organizationPartyId: context.organizationPartyId || null,
        groups: insights.execute("shareGroups", {}).groups
    }
}
// create#MapFromStory: the map of a story, the caller's own, for one of their organizations, private or shared with one of their
// groups. storyHash is of the story they looked at: one that reads otherwise now is refused.
function createMapFromStory(p) {
    return attempt(() => {
        editor()
        const story = readStory(p)
        if (!blank(p.storyHash) && p.storyHash !== story.hash)
            denied("STORY_CHANGED", ec.l10n.localize("The process story changed since you read it; look at it again"))
        const refused = storyRefusal(story)
        if (refused) denied(refused.code, refused.text)
        if (blank(p.organizationPartyId)) denied("ORGANIZATION_REQUIRED", "Choose the organization the map is for")
        insights.context({appRoot: "Insights", organizationPartyId: String(p.organizationPartyId)})
        const group = shareGroup(p.userGroupId)
        const {lanes, steps} = storyAsMap(story)
        const facts = {
            description: cut(story.description, limits.description),
            organizationPartyId: String(p.organizationPartyId),
            sourceStory: {
                component: String(p.component),
                story: String(p.story),
                title: cut(story.title, limits.title),
                hash: story.hash
            }
        }
        const title = blank(p.title) ? cut(story.title, limits.title) : p.title
        const note = "Made from the process story " + p.component + ":" + p.story
        return saveMap(newMapId(), title, group, null, facts, lanes, steps, [], note)
    }, "The map could not be made")
}

// ===== the editor =====
const dateText = value => {
    const millis = lib.ms(value)
    return millis == null || Number.isNaN(millis) ? "" : ec.l10n.format(new Date(millis), "yyyy-MM-dd HH:mm")
}
const valueText = value => (value == null ? "" : shown(typeof value === "object" ? JSON.stringify(value) : value, 200))
const fieldWords = {
    title: "name",
    description: "description",
    laneId: "lane",
    sequenceNum: "order##Lane",
    targetRegistrationId: "worklist",
    targetParameters: "opened with",
    countProviderKey: "count##Worklist",
    countMetricId: "measure",
    catalogEntryId: "report",
    wikiPageId: "procedure",
    next: "leads to",
    conditions: "conditions of its arrows",
    ends: "ends the flow"
}
// The steps of a stored body in their order, and which of them one body has in another place than the other: those outside the
// longest run of steps that kept their order, so a step moved is one change, whatever steps it passed.
function storedOrder(body) {
    const lanes = (Array.isArray(body.lanes) ? body.lanes : []).map((lane, index) => ({
        laneId: String(lane?.laneId),
        sequenceNum: orderNumber(lane?.sequenceNum, index + 1)
    }))
    lanes.sort((a, b) => a.sequenceNum - b.sequenceNum)
    return ordered(
        (Array.isArray(body.steps) ? body.steps : []).map((step, index) => ({
            stepId: String(step?.stepId),
            laneId: String(step?.laneId),
            title: step?.title || String(step?.stepId),
            sequenceNum: orderNumber(step?.sequenceNum, index + 1)
        })),
        new Map(lanes.map((lane, index) => [lane.laneId, index]))
    )
}
function movedSteps(before, after) {
    const old = before.filter(step => after.some(other => other.stepId === step.stepId)).map(step => step.stepId)
    const now = after.filter(step => old.includes(step.stepId)).map(step => step.stepId)
    // kept[i][j]: the longest run of the steps from old[i] and from now[j] on
    const kept = Array.from({length: old.length + 1}, () => new Array(now.length + 1).fill(0))
    for (let i = old.length - 1; i >= 0; i--)
        for (let j = now.length - 1; j >= 0; j--)
            kept[i][j] = old[i] === now[j] ? kept[i + 1][j + 1] + 1 : Math.max(kept[i + 1][j], kept[i][j + 1])
    const moved = []
    let i = 0
    now.forEach((stepId, j) => {
        while (i < old.length && old[i] !== stepId && kept[i + 1][j] >= kept[i][j + 1]) i++
        if (i < old.length && old[i] === stepId) i++
        else moved.push(stepId)
    })
    return moved
}
const L = text => ec.l10n.localize(text)
// What one version changed, in the map's own terms: its name, sharing and description, and each lane and step added, removed
// or changed, field by field (the engine's diff answers a list as one value). At most a hundred rows.
function mapChanges(from, to) {
    const changes = []
    const add = (op, where, oldValue, newValue) =>
        changes.push({op: L(op), path: shown(where, 200), oldText: valueText(oldValue), newText: valueText(newValue)})
    const field = (where, oldValue, newValue) => {
        if (JSON.stringify(oldValue ?? null) === JSON.stringify(newValue ?? null)) return
        add(
            oldValue == null || oldValue === "" ? "Added" : newValue == null || newValue === "" ? "Removed" : "Changed",
            where,
            oldValue,
            newValue
        )
    }
    const before = from?.body || {}
    const after = to?.body || {}
    field(L("Name"), from?.title, to?.title)
    field(
        L("Shared with"),
        from?.userGroupId ? groupName(from.userGroupId) : null,
        to?.userGroupId ? groupName(to.userGroupId) : null
    )
    field(L("Description"), before.description, after.description)
    const rowsOf = (what, key, oldList, newList) => {
        const byId = list => new Map((Array.isArray(list) ? list : []).map(row => [String(row?.[key]), row || {}]))
        const old = byId(oldList)
        const now = byId(newList)
        for (const [id, row] of now) {
            const was = old.get(id)
            if (!was) add("Added", L(what) + " " + (row.title || id), "", row.title || id)
            else
                for (const name of Object.keys(fieldWords))
                    // a step's place is told below, by the step it comes after
                    if (what !== "Step" || name !== "sequenceNum") field(L(what) + " " + (row.title || id) + ": " + L(fieldWords[name]), was[name], row[name])
        }
        for (const [id, row] of old) if (!now.has(id)) add("Removed", L(what) + " " + (row.title || id), row.title || id, "")
    }
    rowsOf("Lane", "laneId", before.lanes, after.lanes)
    rowsOf("Step", "stepId", before.steps, after.steps)
    const oldOrder = storedOrder(before)
    const newOrder = storedOrder(after)
    const placeOf = (steps, stepId) => {
        const index = steps.findIndex(step => step.stepId === stepId)
        return index ? ec.resource.expand("after ${step}", "", {step: steps[index - 1].title}) : L("first##Step")
    }
    for (const stepId of movedSteps(oldOrder, newOrder))
        add(
            "Changed",
            L("Step") + " " + newOrder.find(step => step.stepId === stepId).title + ": " + L(fieldWords.sequenceNum),
            placeOf(oldOrder, stepId),
            placeOf(newOrder, stepId)
        )
    return changes.slice(0, 100)
}
// get#MapEditor: a map as its editor works on it (design §9 FlowMapEditor): its identity, lanes and steps with each stored
// reference and what is wrong with it, the registrations to choose from, its versions and, for one of them, what it changed.
function getMapEditor(p) {
    const userScope = editor()
    const definition = readMap(userScope, p.definitionId)
    const reg = registrations()
    const checked = checkBody(definition.body, reg)
    const facts = mapFacts(userScope, definition)
    const problemsOf = stepId =>
        checked.problems
            .filter(problem => problem.stepId === stepId)
            .map(problem => problem.message)
            .join(". ")
    // the stored steps, so a reference that does not hold is still shown to be fixed
    const stored = new Map(
        (Array.isArray(definition.body.steps) ? definition.body.steps : []).map(step => [String(step?.stepId), step || {}])
    )
    const laneTitles = new Map(checked.lanes.map(lane => [lane.laneId, lane.title]))
    const following = leadsTo(checked.steps)
    const steps = checked.steps.map(step => {
        const raw = stored.get(step.stepId) || {}
        const parameters = raw.targetParameters && typeof raw.targetParameters === "object" ? raw.targetParameters : {}
        const target = reg.targets.get(String(raw.targetRegistrationId || ""))
        const targetParametersText = Object.keys(parameters)
            .slice(0, limits.parameters)
            .map(name => shown(name, 40) + "=" + shown(parameters[name], 60))
            .join("&")
        return Object.assign({}, step, {
            laneTitle: laneTitles.get(step.laneId),
            targetRegistrationId: blank(raw.targetRegistrationId) ? null : shown(raw.targetRegistrationId, 60),
            targetParametersText,
            // what the step opens and counts, by the registrations' names
            referenceText: [
                target
                    ? ownerName(target.ownerApp) +
                      " · " +
                      target.title +
                      (targetParametersText ? " (" + targetParametersText + ")" : "")
                    : blank(raw.targetRegistrationId)
                      ? ""
                      : "A worklist that is not registered",
                step.countProviderKey ? "Count: " + reg.providers.get(step.countProviderKey).title : "",
                step.countMetricId ? "Measure: " + reg.metrics.get(step.countMetricId).title : "",
                step.catalogEntryId ? "Report: " + reg.entries.get(step.catalogEntryId).title : "",
                step.wikiPageId ? "Procedure" : ""
            ]
                .filter(Boolean)
                .join(" · "),
            countProviderKey: blank(raw.countProviderKey) ? null : shown(raw.countProviderKey, 60),
            countMetricId: blank(raw.countMetricId) ? null : shown(raw.countMetricId, 60),
            catalogEntryId: blank(raw.catalogEntryId) ? null : shown(raw.catalogEntryId, 60),
            nextStepIds: step.next,
            // the handoffs as the map draws them, the one of the lane's order too
            nextIds: following.get(step.stepId),
            arrows: arrowsOf(step, following.get(step.stepId)),
            problemText: problemsOf(step.stepId)
        })
    })
    const option = (value, label) => ({value: String(value), label})
    const contractText = targetId => {
        const names = Array.from(reg.contracts.get(targetId))
            .filter(([, rule]) => rule.type === "choice")
            .map(([name, rule]) => name + " = " + rule.values.join(" | "))
        return names.length ? names.join("; ") : ""
    }
    const names = new Map([[ec.user.userId, "You"]])
    const nameOf = userId => {
        if (!names.has(userId)) names.set(userId, one("moqui.security.UserAccount", {userId})?.userFullName || "")
        return names.get(userId)
    }
    // the newest fifty versions
    const versions = Array.from(insights.asViewer(R + "versions#Definition", {definitionId: definition.id}).versions || [])
        .sort((a, b) => Number(b.version) - Number(a.version))
        .slice(0, 50)
        .map(row => ({
            version: Number(row.version),
            note: shown(row.note, 200),
            changedBy: nameOf(row.changedBy),
            changedText: dateText(row.changedDate),
            current: Number(row.version) === Number(definition.version)
        }))
    let changes = []
    let diffVersion = null
    if (!blank(p.diffVersion) && versions.some(row => row.version === Number(p.diffVersion))) {
        diffVersion = Number(p.diffVersion)
        const diff = insights.asViewer(R + "get#DefinitionDiff", {
            definitionId: definition.id,
            fromVersion: diffVersion - 1,
            toVersion: diffVersion
        })
        changes = mapChanges(diff.from, diff.to)
    }
    return {
        map: facts,
        canEdit: facts.canEdit,
        lanes: checked.lanes.map(lane =>
            Object.assign({}, lane, {stepCount: checked.steps.filter(step => step.laneId === lane.laneId).length})
        ),
        steps,
        problems: checked.problems,
        options: {
            lanes: checked.lanes.map(lane => option(lane.laneId, lane.title)),
            steps: checked.steps.map(step => option(step.stepId, laneTitles.get(step.laneId) + " · " + step.title)),
            targets: Array.from(reg.targets.values()).map(target =>
                option(target.targetId, ownerName(target.ownerApp) + " · " + target.title)
            ),
            providers: Array.from(reg.providers.values()).map(provider =>
                option(provider.providerKey, ownerName(provider.ownerApp) + " · " + provider.title)
            ),
            metrics: Array.from(reg.metrics.values())
                .filter(metric => !metric.requiredPermission || lib.access.has(metric.requiredPermission))
                .map(metric => option(metric.metricId, ownerName(metric.ownerApp) + " · " + metric.title)),
            entries: Array.from(reg.entries.values()).map(entry =>
                option(entry.entryId, ownerName(entry.ownerApp) + " · " + entry.title)
            ),
            groups: insights.execute("shareGroups", {}).groups
        },
        // the parameters each worklist takes, for the step form's help
        targetParameters: Array.from(reg.targets.values())
            .map(target => ({
                title: ownerName(target.ownerApp) + " · " + target.title,
                parametersText: contractText(String(target.targetId))
            }))
            .filter(row => row.parametersText),
        versions,
        diffVersion,
        changes
    }
}
// find#MapPages: the Knowledge pages an editor may link a step to, by text: the wiki's own search as the caller, for one whose
// own grants open Commons Knowledge; a selected page outside the answer is read on its own.
function findMapPages(p) {
    editor()
    let knowledgeOpens = false
    try {
        knowledgeOpens = admin.destinationOpens(insights.grants(), knowledgePath)
    } catch (error) {
        knowledgeOpens = false
    }
    if (!knowledgeOpens) return {pages: []}
    const pages = []
    try {
        if (!blank(p.selected) && pagePattern.test(String(p.selected))) {
            const page = apart("ironstone.commons.KnowledgeServices.get#PageRef", {wikiPageId: String(p.selected), need: "view"})
            if (page.found) pages.push({value: page.wikiPageId, label: pageTitle(page)})
        }
        if (!blank(p.term)) {
            const found = apart("ironstone.commons.KnowledgeServices.search#Pages", {
                text: String(p.term),
                scope: "knowledge",
                limit: 15
            })
            for (const hit of Array.from(found.pageList || []))
                if (hit.wikiPageId && !pages.some(page => page.value === hit.wikiPageId))
                    pages.push({
                        value: hit.wikiPageId,
                        label: shown(
                            (hit.title || hit.pagePath || hit.wikiPageId) + " · " + (hit.spaceDescription || hit.wikiSpaceId),
                            120
                        )
                    })
        }
    } catch (error) {
        ec.logger.warn("Insights flow map page search: " + error.message)
    }
    return {pages}
}
// The viewer's own grants open Commons Knowledge: what ProcessStory's mount asks before it serves anything below it.
function storyAccess() {
    try {
        viewer()
        return {opens: admin.destinationOpens(insights.grants(), knowledgePath)}
    } catch (error) {
        return {opens: false}
    }
}

const operations = {
    findMaps,
    getMap,
    validateMap,
    copyMap,
    findStories,
    getStory,
    createMapFromStory,
    storeMap,
    storeMapLane,
    storeMapStep,
    restoreMap,
    deleteMap,
    storeDefaultMap,
    getMapEditor,
    findMapPages,
    storyAccess
}
;({
    execute: (op, parameters) => {
        if (!Object.hasOwn(operations, op)) throw new Error("Unknown Insights flow map operation " + op)
        return operations[op](parameters || {})
    },
    // what a story makes, for the spec
    storyAsMap
})
