// Insights' business flow maps (impl-insights P9; design-insights §9, §13.3 "Editable map copies"; INS-08): the shipped
// templates and the registered flow targets hold together; a flow editor's copy keeps its provenance and its organization, a
// reader of that organization reads it and another organization's does not, and only a flow editor copies; a stale version is
// refused, and a step is saved only with a registered worklist and the parameters it takes; a map saved through the report
// engine (as Tools saves one) with an unregistered target, a stored URL, an expression and markup in its text renders that
// step as information, with no link, nothing run and the markup as text (FlowMap's one qvt render, its XML widgets); a link and a count are answered only
// to a viewer who reads their owner's list; a step is moved to a place and given or relieved of an arrow at the version read,
// one version each, within the map's limits and on the editor's own map alone (with FlowMapEditor's one qvt render); and a step's procedure is a Knowledge page its viewer reads, ProcessStory serving
// Knowledge only to a user whose own grants open it (on the demo's Returns policy page); an arrow keeps its condition; a text
// with a "<" is stored and shown as written; a flow editor makes a map from a process story (mr-boss' own, by its name, with
// NewFromStory's one qvt render), and none from one over a map's limits; and the stories of the framework's components are
// listed when asked for. The "usable when" scenario is the acceptance InsightsFlowMapsUsable.
// Run: ./moq test mr-boss --spec InsightsFlowMaps
const lib = ec.resource.script("component://mr-boss/test/Insights/InsightsSpecLib.js")
const {ids, users, asUser, system, refusal, invoke, page, screenRefusal} = lib
const F = "ironstone.insights.FlowMapServices."
const R = "org.moqui.report.ReportServices."
const templates = ["insights-flowmap-customer", "insights-flowmap-internal", "insights-flowmap-supplier"]
const toolsMapId = "insflowspec-tools"
const outsiderId = "INS_FLOW_SPEC_OUTSIDER"
const outsider = "insights.flowspec.outsider"
let copyId = null

const stored = definitionId =>
    system(() => {
        const row = ec.entity.find("moqui.report.ReportDefinition").condition("definitionId", definitionId).useCache(false).one()
        return row
            ? {
                  body: JSON.parse(String(row.bodyJson)),
                  version: Number(row.versionNumber),
                  ownerId: row.ownerUserId,
                  group: row.userGroupId
              }
            : null
    })
function removeSpecData() {
    system(() => {
        const definitions = ec.entity
            .find("moqui.report.ReportDefinition")
            .condition("definitionId", "like", "ins-flowmap-bossinsflow-%")
            .list()
        for (const definitionId of Array.from(definitions)
            .map(row => row.definitionId)
            .concat([toolsMapId])) {
            for (const entityName of [
                "moqui.report.ReportDefinitionVersion",
                "moqui.report.ReportDefinitionReference",
                "moqui.report.ReportDefinition"
            ])
                ec.entity.find(entityName).condition("definitionId", definitionId).deleteAll()
        }
        ec.entity.find("moqui.security.UserPreference").condition("preferenceKey", "InsightsFlowMap").deleteAll()
        ec.entity.find("moqui.security.UserGroupMember").condition("userId", outsiderId).deleteAll()
        ec.entity.find("moqui.security.UserAccount").condition("userId", outsiderId).deleteAll()
        ec.entity.find("mantle.party.PartyRelationship").condition("fromPartyId", outsiderId).deleteAll()
        // the forum's tracking mode, made for a party at its first sign-in
        ec.entity.find("mantle.forum.ForumTrackingMode").condition("partyId", outsiderId).deleteAll()
        ec.entity.find("mantle.party.Party").condition("partyId", outsiderId).deleteAll()
    })
}
// Whether a route names a screen: its file, or a subscreens-item of its parent screen.
function screenExists(route) {
    const base = "component://mr-boss/screen/"
    if (ec.resource.getLocationReference(base + route + ".xml").getExists()) return true
    const parts = route.split("/")
    const parent = ec.resource.getLocationReference(base + parts.slice(0, -1).join("/") + ".xml")
    return parent.getExists() && String(parent.getText()).includes('subscreens-item name="' + parts[parts.length - 1] + '"')
}
const stepOf = (map, stepId) => Array.from(map.steps || []).find(step => step.stepId === stepId) || {}

spec({
    stepwise: true,
    setupSpec() {
        login(users.system)
        removeSpecData()
        // an Insights reader of Biziwork Retail who is not a BOSS user: no grant of theirs opens Commons
        system(() => {
            ec.service
                .sync()
                .name("create#mantle.party.Party")
                .parameters({partyId: outsiderId, partyTypeEnumId: "PtyPerson"})
                .call()
            ec.service
                .sync()
                .name("create#mantle.party.PartyRelationship")
                .parameters({
                    partyRelationshipId: outsiderId,
                    relationshipTypeEnumId: "PrtAgent",
                    fromPartyId: outsiderId,
                    toPartyId: ids.organizationId,
                    toRoleTypeId: "OrgInternal",
                    fromDate: 0
                })
                .call()
            ec.service
                .sync()
                .name("create#moqui.security.UserAccount")
                .parameters({
                    userId: outsiderId,
                    username: outsider,
                    userFullName: "Flow Spec Outsider",
                    partyId: outsiderId,
                    // the demo users' password, so the spec can sign in as them
                    currentPassword: "16ac58bbfa332c1c55bd98b53e60720bfa90d394",
                    passwordHashType: "SHA"
                })
                .call()
            for (const userGroupId of ["BOSS_INSIGHTS", "BOSS_INSIGHTS_READ"])
                ec.service
                    .sync()
                    .name("create#moqui.security.UserGroupMember")
                    .parameters({userGroupId, userId: outsiderId, fromDate: 0})
                    .call()
        })
    },
    cleanupSpec() {
        ec.message.clearErrors()
        login(users.system)
        removeSpecData()
    }
})

feature("the shipped templates are valid against the registrations, and every flow target names an owner's screen", {
    when() {
        const problems = []
        for (const definitionId of templates) {
            const checked = invoke(F + "validate#Map", {definitionId})
            if (!checked.valid || checked.stepCount < 10)
                problems.push(definitionId + ": " + checked.stepCount + " steps, " + JSON.stringify(checked.problems))
        }
        const targets = system(() => Array.from(ec.entity.find("ironstone.insights.FlowTarget").list()))
        for (const target of targets) {
            if (!screenExists(target.routePath)) problems.push(target.flowTargetId + " names no screen: " + target.routePath)
            try {
                const contract = target.parameterContract ? JSON.parse(String(target.parameterContract)) : {}
                for (const [name, rule] of Object.entries(contract))
                    if (rule.type !== "organization" && !(rule.type === "choice" && rule.values.length))
                        problems.push(target.flowTargetId + " parameter " + name + " has no type")
            } catch (error) {
                problems.push(target.flowTargetId + " contract: " + error.message)
            }
        }
        return {problems, targetCount: targets.length}
    },
    then({problems, targetCount}) {
        problems.join("\n") == ""
        targetCount >= 30
    }
})

feature("a flow editor's copy keeps its provenance and organization; its organization's reader reads it, others do not", {
    when() {
        const copyInput = extra =>
            Object.assign(
                {
                    sourceDefinitionId: templates[0],
                    sourceVersion: 1,
                    organizationPartyId: ids.organizationId,
                    title: "Retail customer flow",
                    userGroupId: "BOSS_INSIGHTS"
                },
                extra
            )
        const copied = asUser(users.flow, () => invoke(F + "copy#Map", copyInput()))
        copyId = copied.definitionId
        return {
            copied,
            saved: copied.applied ? stored(copyId) : null,
            own: copied.applied ? asUser(users.flow, () => invoke(F + "get#Map", {definitionId: copyId})) : {},
            reader: copied.applied ? asUser(users.reader, () => invoke(F + "get#Map", {definitionId: copyId})) : {},
            // the same call by a reader of another organization, in a group the map is shared with
            services: asUser(users.services, () => refusal(F + "get#Map", {definitionId: copyId})),
            listed: asUser(users.services, () => invoke(F + "find#Maps", {})).maps.map(row => row.definitionId),
            readerCopy: asUser(users.reader, () => refusal(F + "copy#Map", copyInput())),
            otherOrganization: asUser(users.flow, () =>
                invoke(F + "copy#Map", copyInput({organizationPartyId: ids.otherOrganizationId}))
            ),
            staleSource: asUser(users.flow, () => invoke(F + "copy#Map", copyInput({sourceVersion: 0}))),
            notOwnGroup: asUser(users.flow, () => invoke(F + "copy#Map", copyInput({userGroupId: "BOSS_ACCOUNTING_READ"})))
        }
    },
    then({copied, saved, own, reader, services, listed, readerCopy, otherOrganization, staleSource, notOwnGroup}) {
        copied.applied == true
        saved.body.kind == "flowmap"
        saved.body.sourceDefinitionId == "insights-flowmap-customer"
        saved.body.sourceVersion == 1
        saved.body.organizationPartyId == "ORG_ZIZI_RETAIL"
        saved.ownerId == "BOSS_INS_FLOW"
        saved.body.steps.length == 14
        own.map.sourceText == "Copied from Customer flow, version 1"
        own.map.canEdit == true
        reader.map.title == "Retail customer flow"
        reader.map.canEdit == false
        reader.map.canCopy == false
        services.includes("MAP_UNAVAILABLE")
        listed.includes("insights-flowmap-customer")
        !listed.includes(copyId)
        readerCopy.includes("not authorized for AT_SERVICE [" + F + "copy#Map]")
        otherOrganization.reasonCode == "ORGANIZATION_UNAVAILABLE"
        staleSource.reasonCode == "SOURCE_CHANGED"
        notOwnGroup.reasonCode == "SHARE_GROUP_UNAVAILABLE"
    }
})

feature("a stale version is refused; a step is saved only with a registered worklist and the parameters it takes", {
    when() {
        const step = extra =>
            Object.assign(
                {
                    definitionId: copyId,
                    stepId: "approve",
                    laneId: "selling",
                    title: "Order approved",
                    targetRegistrationId: "Commerce.Orders"
                },
                extra
            )
        const save = extra => asUser(users.flow, () => invoke(F + "store#MapStep", step(extra)))
        const renamed = save({expectedVersion: 1, title: "Manager approves", targetParametersText: "statusId=OrderPlaced"})
        return {
            renamed,
            stale: save({expectedVersion: 1, title: "Second editor"}),
            unregistered: save({targetRegistrationId: "Tools.Anything"}),
            badValue: save({targetParametersText: "statusId=Bogus"}),
            unknownParameter: save({targetParametersText: "redirect=//evil.example"}),
            fixedOrganization: save({
                targetRegistrationId: "Accounting.Bills",
                targetParametersText: "organizationPartyId=ORG_ZIZI_SERVICES"
            }),
            expression: save({title: "${ec.user.userId}"}),
            missingPage: save({wikiPageId: "INS_FLOW_SPEC_NO_PAGE"}),
            template: asUser(users.flow, () => invoke(F + "store#Map", {definitionId: templates[0], title: "Mine now"})),
            // the report engine's own save by a reader, who holds no grant of it
            readerStore: asUser(users.reader, () => refusal(F + "store#Map", {definitionId: copyId, title: "Reader's"})),
            saved: stored(copyId)
        }
    },
    then({
        renamed,
        stale,
        unregistered,
        badValue,
        unknownParameter,
        fixedOrganization,
        expression,
        missingPage,
        template,
        readerStore,
        saved
    }) {
        renamed.applied == true
        renamed.version == 2
        stale.applied == false
        stale.reasonCode == "MAP_CHANGED"
        unregistered.reasonCode == "TARGET_UNREGISTERED"
        badValue.reasonCode == "PARAMETER_INVALID"
        unknownParameter.reasonCode == "PARAMETER_UNKNOWN"
        fixedOrganization.reasonCode == "PARAMETER_FIXED"
        expression.reasonCode == "TEXT_INVALID"
        missingPage.reasonCode == "PAGE_UNAVAILABLE"
        template.reasonCode == "MAP_READ_ONLY"
        readerStore.includes("not authorized for AT_SERVICE [" + F + "store#Map]")
        saved.version == 2
        saved.body.steps.find(step => step.stepId === "approve").title == "Manager approves"
        saved.body.steps.find(step => step.stepId === "approve").targetParameters.statusId == "OrderPlaced"
        saved.body.sourceVersion == 1
    }
})

feature("a map saved through Tools with an unregistered target renders that step as information, and nothing in it is run", {
    when() {
        // the system administrator saves a definition directly, as Tools' definition editor does: no Insights check runs
        const body = {
            kind: "flowmap",
            organizationPartyId: ids.organizationId,
            description: "Saved outside ${ec.user.username} Insights, for stock < 10",
            lanes: [{laneId: "lane", title: "Spec lane < 10", sequenceNum: 1}],
            steps: [
                {
                    stepId: "rogue",
                    laneId: "lane",
                    title: "Pay ${1+1} now",
                    sequenceNum: 1,
                    targetRegistrationId: "Tools.Anything",
                    url: "https://evil.example/pay",
                    countProviderKey: "Tools.NoSuchCount"
                },
                {
                    stepId: "extra",
                    laneId: "lane",
                    title: "Extra parameter",
                    sequenceNum: 2,
                    targetRegistrationId: "Commerce.Orders",
                    targetParameters: {statusId: "OrderPlaced", next: "https://evil.example/next"}
                },
                {
                    stepId: "cases",
                    laneId: "lane",
                    // markup and a template of the browser's in a name: shown as text
                    title: "Spec cases <img src=x onerror=alert(1)> {{7*7}}",
                    sequenceNum: 3,
                    targetRegistrationId: "CustomerService.Cases",
                    targetParameters: {view: "unassigned"}
                }
            ]
        }
        system(() =>
            invoke(R + "save#Definition", {
                definition: {id: toolsMapId, type: "report", title: "Spec tools map", body, userGroupId: "BOSS_INSIGHTS"}
            })
        )
        // the owner, a system administrator who opens every app: FlowMap's one render (qvt, its XML widgets)
        const rendered = page("Flows/FlowMap", {definitionId: toolsMapId, stepId: "cases"})
        const owner = invoke(F + "get#Map", {definitionId: toolsMapId})
        const reader = asUser(users.reader, () => invoke(F + "get#Map", {definitionId: toolsMapId}))
        return {
            rendered,
            owner,
            reader,
            rogue: stepOf(owner, "rogue"),
            extra: stepOf(owner, "extra"),
            cases: stepOf(owner, "cases"),
            readerCases: stepOf(reader, "cases"),
            answer: JSON.stringify(owner)
        }
    },
    then({rendered, owner, reader, rogue, extra, cases, readerCases, answer}) {
        rendered.status == 200
        rendered.errors.join(" | ") == ""
        rendered.output.includes("Spec tools map")
        // a text with a "<" is shown as written
        rendered.output.includes("Insights, for stock &lt; 10")
        rendered.output.includes("Spec lane &lt; 10")
        rendered.output.includes("Steps in order")
        // Print is a screen link to this map's print view, with its step, in a new window, not a literal /apps URL
        const printLink = /<[^<>]*href="[^"]*\/Flows\/FlowMap\?[^"]*renderMode=html-print[^"]*"[^<>]*>/
        const print = (rendered.output.replace(/&amp;/g, "&").match(printLink) || [""])[0]
        print.includes("definitionId=" + toolsMapId) && print.includes("stepId=cases") && print.includes('target="_blank"')
        !rendered.output.includes("/apps/Insights/Flows/FlowMap")
        rendered.output.includes("/qapps/CustomerService/Cases/Cases?view=unassigned")
        rendered.output.includes("Information")
        rendered.output.includes("not registered")
        !rendered.output.includes("evil.example")
        !rendered.output.includes("Pay 2 now")
        !rendered.output.includes("Saved outside john.doe")
        // a name's markup is escaped wherever it is drawn, and its braces where the browser would read a template
        !rendered.output.includes("<img src=x")
        rendered.output.includes("Spec cases &lt;img src=x")
        !/>[^<]*\{\{7\*7\}\}/.test(rendered.output)
        rogue.live == false
        rogue.stateText == "Information"
        rogue.url == null
        rogue.countText == ""
        rogue.title == "Pay $ {1+1} now"
        // one parameter the worklist does not take leaves the step without its link
        extra.url == null
        cases.url == "/qapps/CustomerService/Cases/Cases?view=unassigned"
        // the unregistered worklist and count, the parameter and the expression in a name
        owner.problemCount == 4
        !answer.includes("evil.example")
        // a reader is told nothing of what does not hold, and is given no link to an app they do not open
        reader.problemCount == 0
        reader.map.title == "Spec tools map"
        readerCases.url == null
        readerCases.stateText == "Information"
    }
})

feature("a worklist link and a count are answered only to a viewer who reads their owner's list", {
    when() {
        const system = invoke(F + "get#Map", {definitionId: templates[0], organizationPartyId: ids.organizationId})
        const internal = invoke(F + "get#Map", {definitionId: templates[1], organizationPartyId: ids.organizationId, counts: "N"})
        const reader = asUser(users.reader, () => invoke(F + "get#Map", {definitionId: templates[0]}))
        return {
            approve: stepOf(system, "approve"),
            quote: stepOf(system, "quote"),
            edge: Array.from(system.edges).find(edge => edge.source === "approve") || {},
            books: stepOf(internal, "books"),
            readerLinks: Array.from(reader.steps).filter(step => step.url || step.countText || step.countUrl || step.reportUrl)
                .length,
            readerApprove: stepOf(reader, "approve"),
            readerLanes: reader.lanes.length,
            // another organization's counts are not asked for
            forged: asUser(users.reader, () =>
                refusal(F + "get#Map", {definitionId: templates[0], organizationPartyId: ids.otherOrganizationId})
            )
        }
    },
    then({approve, quote, edge, books, readerLinks, readerApprove, readerLanes, forged}) {
        approve.url == "/qapps/Commerce/Orders/Orders?statusId=OrderPlaced"
        approve.countTitle == "To approve"
        approve.countText != ""
        approve.countUrl.includes("Commerce/Orders/Orders?statusId=OrderPlaced")
        edge.target == "pick"
        edge.sourceGroup == "Sales and stores"
        edge.targetGroup == "Warehouse"
        // Sales' quotes (impl-sales P19: Sales registers its work lists, so the quote step links for a viewer who opens Sales)
        quote.url == "/qapps/Sales/Quotes/Quotes?organizationPartyId=ORG_ZIZI_RETAIL"
        // the organization of the map's scope is set here, and counts off asks no owner
        books.url == "/qapps/Accounting/GeneralLedger/JournalEntries?isPosted=N&organizationPartyId=ORG_ZIZI_RETAIL"
        books.countText == ""
        readerLanes == 5
        readerLinks == 0
        readerApprove.title == "Order approved"
        readerApprove.stateText == "Information"
        forged.includes("ORGANIZATION_UNAVAILABLE")
    }
})

feature(
    "a step's procedure is a Knowledge page its viewer reads; ProcessStory serves Knowledge only to one whose own grants open it",
    {
        when() {
            // the page is in the search once the feed of what this database loaded is delivered, which a worker does in its time
            system(() => invoke("org.moqui.EntityServices.process#DataFeedPending", {}))
            const pages = asUser(users.flow, () => invoke(F + "find#MapPages", {term: "Returns policy"})).pages
            const pageId = pages.length ? pages[0].value : null
            const linked = asUser(users.flow, () =>
                invoke(F + "store#MapStep", {
                    definitionId: copyId,
                    expectedVersion: 2,
                    stepId: "return",
                    laneId: "care",
                    title: "Return or exchange",
                    targetRegistrationId: "CustomerService.Returns",
                    wikiPageId: pageId
                })
            )
            return {
                pageId,
                linked,
                own: stepOf(
                    asUser(users.flow, () => invoke(F + "get#Map", {definitionId: copyId})),
                    "return"
                ),
                reader: asUser(users.reader, () => invoke(F + "get#StoryAccess", {})).opens,
                outsiderAccess: asUser(outsider, () => invoke(F + "get#StoryAccess", {})).opens,
                // the map is the outsider's to read; its procedure and the Knowledge mount are not
                outsiderStep: stepOf(
                    asUser(outsider, () => invoke(F + "get#Map", {definitionId: copyId})),
                    "return"
                ),
                outsiderStory: screenRefusal(outsider, "Flows/ProcessStory/Knowledge/setup")
            }
        },
        then({pageId, linked, own, reader, outsiderAccess, outsiderStep, outsiderStory}) {
            pageId != null
            linked.applied == true
            own.articleTitle == "Returns policy"
            own.articleUrl.startsWith("/qapps/Insights/Flows/ProcessStory/Knowledge?wikiPageId=" + pageId + "&definitionId=")
            reader == true
            outsiderAccess == false
            outsiderStep.title == "Return or exchange"
            outsiderStep.articleUrl == null
            outsiderStep.articleTitle == ""
            outsiderStory.includes("PROCESS_STORY_UNAVAILABLE")
        }
    }
)

feature("a step moves to a lane and a place of the whole map, one version a move; an older version, a place that is none and a read only map are refused", {
    when() {
        const before = stored(copyId).version
        // with the version as it is now, unless one is given
        const change = extra => {
            const step = Object.assign({definitionId: copyId, expectedVersion: stored(copyId).version}, extra)
            return asUser(users.flow, () => invoke(F + "store#MapStep", step))
        }
        const place = extra => change(Object.assign({stepId: "ship", move: "place"}, extra))
        const order = () => stored(copyId).body.steps.map(step => step.stepId)
        const moved = place({expectedVersion: before, laneId: "money", previousStepId: "quote"})
        const afterMove = {order: order(), ship: stepOf(stored(copyId).body, "ship")}
        const again = place({expectedVersion: before + 1, laneId: "money", previousStepId: "quote"})
        const first = place({expectedVersion: before + 1, stepId: "return", previousStepId: ""})
        const afterFirst = order()
        const last = place({expectedVersion: before + 2, stepId: "return", laneId: "care", previousStepId: "case"})
        return {
            before,
            moved,
            afterMove,
            again,
            first,
            afterFirst,
            last,
            afterLast: order(),
            stale: place({expectedVersion: before, laneId: "care", previousStepId: ""}),
            noLane: place({laneId: "nowhere", previousStepId: ""}),
            noStep: place({laneId: "care", previousStepId: "nothing"}),
            up: asUser(users.flow, () => invoke(F + "store#MapStep", {definitionId: copyId, stepId: "find-us", move: "up"})),
            added: change({title: "Check stock", laneId: "fulfilment", move: "place", previousStepId: "order"}),
            afterAdd: order(),
            // called without the page: a place needs the version read, and a step to go after needs the move
            unread: place({expectedVersion: null, laneId: "care", previousStepId: ""}),
            noMove: change({stepId: "ship", laneId: "care", title: "Ship", previousStepId: "order"}),
            template: place({definitionId: templates[0], laneId: "money", previousStepId: ""}),
            // another person's map, shared with a group of the editor
            other: place({definitionId: toolsMapId, stepId: "cases", previousStepId: ""}),
            // what the move changed, as the versions tell it: the lane, and the place by the step before it
            changes: asUser(users.flow, () => invoke(F + "get#MapEditor", {definitionId: copyId, diffVersion: before + 1})).changes
        }
    },
    then(found) {
        const {before, moved, afterMove, again, first, afterFirst, last, afterLast, stale, noLane, noStep, up} = found
        const {added, afterAdd, unread, noMove, template, other, changes} = found
        moved.version == before + 1
        afterMove.order.slice(0, 5).join(",") == "find-us,quote,ship,shop,order"
        afterMove.ship.laneId == "money"
        afterMove.ship.sequenceNum == 3
        again.applied == true
        again.version == before + 1
        first.version == before + 2
        afterFirst[0] == "return"
        last.version == before + 3
        afterLast[afterLast.length - 1] == "return"
        stale.reasonCode == "MAP_CHANGED"
        noLane.reasonCode == "LANE_UNAVAILABLE"
        noStep.reasonCode == "STEP_UNAVAILABLE"
        up.version == before + 3
        added.version == before + 4
        afterAdd[afterAdd.indexOf("order") + 1] == "check-stock"
        unread.reasonCode == "VERSION_REQUIRED"
        noMove.reasonCode == "MOVE_INVALID"
        template.reasonCode == "MAP_READ_ONLY"
        other.reasonCode == "MAP_NOT_OWNED"
        changes.map(row => row.path + " " + row.oldText + " > " + row.newText).join("; ") ==
            "Step Ship: lane fulfilment > money; Step Ship: order after Pick and pack > after Quote and negotiate"
    }
})

feature("an arrow is one step more or less that a step leads to, and the drawn map shows the arrows there are", {
    when() {
        const save = extra => {
            const step = Object.assign({definitionId: copyId, expectedVersion: stored(copyId).version}, extra)
            return asUser(users.flow, () => invoke(F + "store#MapStep", step))
        }
        const arrow = (linkAction, stepId, nextStepId, extra) => save(Object.assign({stepId, linkAction, nextStepId}, extra))
        const next = stepId => stepOf(stored(copyId).body, stepId)
        const drawn = stepId =>
            Array.from(stepOf(asUser(users.flow, () => invoke(F + "get#Map", {definitionId: copyId, counts: "N"})), stepId).nextIds).join(",")
        const before = stored(copyId).version
        const lanesOrder = drawn("pick")
        const added = arrow("add", "pick", "invoice", {expectedVersion: before})
        const both = next("pick").next
        const twice = arrow("add", "pick", "invoice")
        const stale = arrow("remove", "pick", "invoice", {expectedVersion: before})
        const unread = arrow("add", "pick", "paid", {expectedVersion: null})
        const noAction = save({stepId: "pick", laneId: "fulfilment", title: "Pick", nextStepId: "paid"})
        const removed = [arrow("remove", "pick", "invoice"), arrow("remove", "pick", lanesOrder)]
        const ended = {stored: next("pick"), drawn: drawn("pick")}
        const others = stored(copyId).body.steps.map(step => step.stepId).filter(stepId => stepId !== "pick")
        const full = save({stepId: "pick", laneId: "fulfilment", title: "Picked", nextStepIds: others.slice(0, 8).join(",")})
        const tooMany = arrow("add", "pick", others[8])
        const rendered = asUser(users.flow, () => page("Flows/FlowMapEditor", {definitionId: copyId}))
        // a map of a hundred steps takes no other
        const hundred = Array.from({length: 100}, (unused, index) => ({stepId: "s" + index, laneId: "care", title: "Step " + index}))
        const large = asUser(users.flow, () => invoke(F + "store#Map", {definitionId: copyId, steps: hundred}))
        return {
            before,
            lanesOrder,
            added,
            both,
            twice,
            stale,
            unread,
            noAction,
            removed,
            ended,
            itself: arrow("add", "s1", "s1"),
            full,
            tooMany,
            rendered,
            large,
            over: save({title: "One more", laneId: "care", move: "place", previousStepId: "s4"})
        }
    },
    then({
        before,
        lanesOrder,
        added,
        both,
        twice,
        stale,
        unread,
        noAction,
        removed,
        ended,
        itself,
        full,
        tooMany,
        rendered,
        large,
        over
    }) {
        // with no arrow of its own a step leads to the next of its lane, and still does beside one added
        lanesOrder == "returned-goods"
        added.version == before + 1
        both.join(",") == "returned-goods,invoice"
        twice.version == before + 1
        stale.reasonCode == "MAP_CHANGED"
        unread.reasonCode == "VERSION_REQUIRED"
        noAction.reasonCode == "LINK_INVALID"
        removed.map(row => row.version).join(",") == before + 2 + "," + (before + 3)
        // the last arrow removed: the flow ends there, though a step follows in its lane
        ended.stored.next == null
        ended.stored.ends == true
        ended.drawn == ""
        itself.reasonCode == "STEP_NEXT_INVALID"
        full.applied == true
        tooMany.reasonCode == "STEP_NEXT_INVALID"
        rendered.status == 200
        rendered.errors.join(" | ") == ""
        rendered.output.includes("FlowMapEditor/placeStep")
        rendered.output.includes("FlowMapEditor/linkStep")
        // each form of the page says which map it is for
        ;["AddStepForm", "AddLaneForm", "EditLaneForm", "MapIdentity"].every(name =>
            rendered.output.includes("'moquiFormName':'" + name + "','definitionId':'" + copyId + "'")
        )
        rendered.output.includes("Check stock")
        large.applied == true
        over.reasonCode == "MAP_TOO_LARGE"
    }
})

feature("an arrow's condition is kept with the arrow, drawn with it, and goes with it", {
    when() {
        const arrow = (linkAction, stepId, nextStepId, nextCondition) =>
            asUser(users.flow, () =>
                invoke(F + "store#MapStep", {
                    definitionId: copyId,
                    expectedVersion: stored(copyId).version,
                    stepId,
                    linkAction,
                    nextStepId,
                    nextCondition
                })
            )
        const next = () => stepOf(stored(copyId).body, "s2")
        const read = () => stepOf(asUser(users.flow, () => invoke(F + "get#Map", {definitionId: copyId, counts: "N"})), "s2")
        const added = arrow("add", "s2", "s9", "If it is damaged")
        const drawn = read()
        const afterAdd = next()
        const renamed = arrow("update", "s2", "s9", "If it is lost")
        const afterRename = next()
        const cleared = arrow("update", "s2", "s9", "")
        const afterClear = next()
        arrow("update", "s2", "s9", "If it is lost")
        const noArrow = arrow("update", "s2", "s20", "If it is late")
        const tooLong = arrow("update", "s2", "s9", "x".repeat(81))
        const removed = arrow("remove", "s2", "s9")
        return {added, drawn, afterAdd, renamed, afterRename, cleared, afterClear, noArrow, tooLong, removed, afterRemove: next()}
    },
    then({added, drawn, afterAdd, renamed, afterRename, cleared, afterClear, noArrow, tooLong, removed, afterRemove}) {
        added.applied == true
        // s2 led to the next step of its lane, and still does, without a condition
        afterAdd.next.join(",") == "s3,s9"
        JSON.stringify(afterAdd.conditions) == '{"s9":"If it is damaged"}'
        drawn.arrows.map(arrow => [arrow.id, arrow.label, arrow.style].filter(Boolean).join(" ")).join("; ") ==
            "s3; s9 If it is damaged dotted"
        drawn.nextText == "Step 3, Step 9 (If it is damaged)"
        renamed.applied == true
        afterRename.conditions.s9 == "If it is lost"
        cleared.applied == true
        afterClear.conditions == null
        afterClear.next.join(",") == "s3,s9"
        noArrow.reasonCode == "LINK_UNAVAILABLE"
        tooLong.reasonCode == "TEXT_TOO_LONG"
        removed.applied == true
        afterRemove.next.join(",") == "s3"
        afterRemove.conditions == null
    }
})

feature("a text of a map with a < in it is stored and answered as written", {
    when() {
        const own = (service, extra) =>
            asUser(users.flow, () => invoke(F + service, Object.assign({definitionId: copyId, expectedVersion: stored(copyId).version}, extra)))
        const text = what => what + " < 10 & <b>more</b>"
        const saved = [
            own("store#Map", {title: text("Map"), description: text("About")}),
            own("store#MapLane", {laneId: "care", title: text("Lane"), description: text("Of the lane")}),
            own("store#MapStep", {stepId: "s2", laneId: "care", title: text("Step"), description: text("What is done")}),
            own("store#MapStep", {stepId: "s2", linkAction: "add", nextStepId: "s9", nextCondition: text("If stock")})
        ]
        const read = asUser(users.flow, () => invoke(F + "get#Map", {definitionId: copyId, counts: "N"}))
        const found = asUser(users.flow, () => invoke(F + "find#Maps", {text: "map < 10"}))
        return {saved, body: stored(copyId).body, read, step: stepOf(read, "s2"), found}
    },
    then({saved, body, read, step, found}) {
        saved.every(row => row.applied === true)
        body.steps.find(row => row.stepId === "s2").title == "Step < 10 & <b>more</b>"
        body.lanes.find(row => row.laneId === "care").title == "Lane < 10 & <b>more</b>"
        read.map.title == "Map < 10 & <b>more</b>"
        read.map.description == "About < 10 & <b>more</b>"
        read.lanes.find(row => row.laneId === "care").description == "Of the lane < 10 & <b>more</b>"
        step.title == "Step < 10 & <b>more</b>"
        step.description == "What is done < 10 & <b>more</b>"
        step.arrows.find(arrow => arrow.id === "s9").label == "If stock < 10 & <b>more</b>"
        found.maps.map(row => row.definitionId).join(",") == copyId
    }
})

feature("a flow editor makes a map from a process story, a copy that says which one; a reader and a story too large make none", {
    when() {
        const component = "mr-boss"
        const own = action => asUser(users.flow, action)
        const list = own(() => invoke(F + "find#ProcessStories", {component, text: "bring the figures of all apps"}))
        const large = own(() => invoke(F + "find#ProcessStories", {component, text: "each in the apps of their role"})).stories.find(row => row.story === "RunSuite") || {}
        const read = own(() => invoke(F + "get#ProcessStory", {component, story: "BuildInsights"}))
        const input = extra =>
            Object.assign(
                {component, story: "BuildInsights", storyHash: read.story.hash, organizationPartyId: ids.organizationId, title: "How we use figures"},
                extra
            )
        const make = extra => own(() => invoke(F + "create#MapFromStory", input(extra)))
        const made = make({})
        const refusedSize = make({story: "RunSuite", storyHash: null})
        // a story of the framework's: a find leaves it out and says so, and shows it when asked for
        const framework = extra => own(() => invoke(F + "find#ProcessStories", Object.assign({pageSize: 100}, extra)))
        const everywhere = framework({includeFramework: true})
        const frameworkStory = everywhere.stories.find(row => row.component === "framework" && row.readable)
        // a file of a story that is none, for as long as it is read
        const unreadable = ec.resource.getLocationReference("component://mr-boss/hemp/story/InsightsFlowMapsSpec.xml")
        let notRead = null
        try {
            unreadable.putText("<process-story title=\"Not a whole")
            notRead = own(() => invoke(F + "get#ProcessStory", {component, story: "InsightsFlowMapsSpec", answerRefusal: true}))
        } finally {
            unreadable.delete()
        }
        return {
            list,
            large,
            read,
            made,
            saved: made.applied ? stored(made.definitionId) : null,
            shown: made.applied ? own(() => invoke(F + "get#Map", {definitionId: made.definitionId, counts: "N"})) : {},
            tooLarge: own(() => invoke(F + "get#ProcessStory", {component, story: "RunSuite"})),
            refusedSize,
            changed: make({storyHash: "0".repeat(64)}),
            unknown: make({story: "NoSuchStory", storyHash: null}),
            notThere: own(() => invoke(F + "get#ProcessStory", {component, story: "NoSuchStory", answerRefusal: true})),
            notRead,
            first: framework({}),
            everywhere,
            frameworkStory,
            byTitle: framework({text: frameworkStory.title}),
            byTitleAll: framework({text: frameworkStory.title, includeFramework: true}),
            ofFramework: framework({component: "framework"}),
            frameworkRead: own(() => invoke(F + "get#ProcessStory", {component: "framework", story: frameworkStory.story})),
            noOrganization: make({organizationPartyId: null}),
            otherOrganization: make({organizationPartyId: ids.otherOrganizationId}),
            readerList: asUser(users.reader, () => refusal(F + "find#ProcessStories", {component})),
            readerRead: asUser(users.reader, () => refusal(F + "get#ProcessStory", {component, story: "BuildInsights"})),
            readerMake: asUser(users.reader, () => refusal(F + "create#MapFromStory", input({}))),
            rendered: own(() => page("Flows/NewFromStory", {component, story: "BuildInsights"}))
        }
    },
    then(found) {
        const {list, large, read, made, saved, shown, tooLarge, refusedSize, changed, unknown, noOrganization} = found
        const {otherOrganization, readerList, readerRead, readerMake, rendered, notThere, notRead} = found
        const chooseAnother = rendered.output.replace(/&amp;/g, "&").match(/href="[^"]*Flows\/NewFromStory(\?[^"]*)?"/g) || []
        const {first, everywhere, frameworkStory, byTitle, byTitleAll, ofFramework, frameworkRead} = found
        list.stories.map(row => row.story).join(",") == "BuildInsights"
        list.stories[0].ready == true
        list.stories[0].stepCount == read.steps.length
        large.ready == false
        large.laneCount > 12
        read.story.ready == true
        read.lanes.length == list.stories[0].laneCount
        made.applied == true
        // the map is what was shown: its lanes, and its steps in order, each with an arrow to the next, the last one ending the flow
        saved.body.lanes.map(lane => lane.title).join("|") == read.lanes.map(lane => lane.title).join("|")
        saved.body.steps.map(step => step.title).join("|") == read.steps.map(step => step.title).join("|")
        saved.body.steps.map(step => step.stepId).join("|") == read.steps.map(step => step.stepId).join("|")
        saved.body.steps.every(step => step.title.length <= 80 && step.description.length > step.title.length)
        saved.body.steps.map(step => (step.next || []).join()).join("|") ==
            saved.body.steps.slice(1).map(step => step.stepId).concat("").join("|")
        saved.body.steps[saved.body.steps.length - 1].ends == true
        saved.ownerId == "BOSS_INS_FLOW"
        saved.group == null
        saved.body.organizationPartyId == "ORG_ZIZI_RETAIL"
        // where it came from, and what was read
        saved.body.sourceStory.component == "mr-boss"
        saved.body.sourceStory.story == "BuildInsights"
        saved.body.sourceStory.hash == read.story.hash
        shown.map.title == "How we use figures"
        shown.map.sourceText == "Made from the process story " + saved.body.sourceStory.title + " (mr-boss)"
        shown.map.canEdit == true
        shown.problemCount == 0
        tooLarge.story.ready == false
        tooLarge.story.refusalText.includes("Lanes: " + large.laneCount + " (at most 12)")
        tooLarge.story.refusalText.endsWith("Choose one of its detailed stories.")
        tooLarge.steps.length == 0
        tooLarge.detailedStories.length > 0
        refusedSize.applied == false
        refusedSize.reasonCode == "STORY_TOO_LARGE"
        refusedSize.reason == tooLarge.story.refusalText
        changed.reasonCode == "STORY_CHANGED"
        unknown.reasonCode == "STORY_UNAVAILABLE"
        // a refused read answers why, and no story
        notThere.story == null
        notThere.refusalCode == "STORY_UNAVAILABLE"
        notRead.story == null
        notRead.refusalCode == "STORY_UNREADABLE"
        // the business components' stories first; the others counted, listed when asked for, and opened by name in any case
        first.stories.length > 0
        first.stories.every(row => !["framework", "tools", "webroot", "dev-aide", "demo"].includes(row.component))
        first.components.every(option => option.value !== "framework")
        first.leftOutCount == everywhere.storiesCount - first.storiesCount
        first.leftOutText.endsWith(": " + first.leftOutCount + ".")
        everywhere.leftOutText == ""
        everywhere.components.some(option => option.value === "framework")
        byTitle.stories.every(row => row.component !== "framework")
        byTitle.leftOutCount > 0
        byTitle.leftOutText.startsWith("Matching stories")
        byTitleAll.stories.some(row => row.story === frameworkStory.story)
        ofFramework.stories.every(row => row.component === "framework")
        ofFramework.leftOutText == ""
        frameworkRead.story.title == frameworkStory.title
        noOrganization.reasonCode == "ORGANIZATION_REQUIRED"
        otherOrganization.reasonCode == "ORGANIZATION_UNAVAILABLE"
        readerList.includes("FLOW_EDIT_REQUIRED")
        readerRead.includes("FLOW_EDIT_REQUIRED")
        readerMake.includes("not authorized for AT_SERVICE [" + F + "create#MapFromStory]")
        rendered.status == 200
        rendered.errors.join(" | ") == ""
        rendered.output.includes("Make map")
        rendered.output.includes(read.steps[0].title)
        // the way back to the list names no story
        chooseAnother.length > 0
        chooseAnother.every(url => !/[?&](component|story)=[^&"]/.test(url))
    }
})

feature("an alternate flow of a story is a dotted arrow with its condition, or the words for one, and one back; a long action is cut at a word", {
    when() {
        const step = (stepId, extra) =>
            Object.assign({stepId, laneId: "a:Packer", condition: "", action: stepId, sentence: "Packer " + stepId + ".", period: "", alternate: false, leadsTo: []}, extra)
        const lead = (key, alternate = false) => ({key, alternate})
        // a hundred characters with no space but one near the start, the 79th of them one that takes two places
        const chinese = "仓库 " + "清点每一件商品".repeat(10) + "放入纸箱内" + "\u{20BB7}" + "并记录数量".repeat(4)
        const long = "counts every item of the shipment against the packing list and puts each of them in the box"
        return ec.resource.script("component://mr-boss/service/ironstone/insights/FlowMaps.js").storyAsMap({
            title: "Packing",
            lanes: [
                {laneId: "a:Packer", title: "Packer (a)"},
                {laneId: "b:Packer", title: "Packer (b)"}
            ],
            steps: [
                step("count", {action: long, sentence: "Packer " + long + ".", leadsTo: [lead("ship"), lead("report", true), lead("recount", true)]}),
                step("report", {laneId: "b:Packer", condition: "If an item is damaged", alternate: true, leadsTo: [lead("ship", true)]}),
                step("recount", {
                    action: chinese,
                    sentence: chinese,
                    alternate: true,
                    leadsTo: [lead("ship", true)],
                    period: "x".repeat(1200),
                    detail: {component: "mr-mantle", story: "Recount", title: "y".repeat(1200), loaded: true}
                }),
                step("ship", {detail: {component: "mr-mantle", story: "Ship", title: "Shipper ships", loaded: true}, period: "each evening"})
            ]
        })
    },
    then({lanes, steps}) {
        lanes.map(lane => lane.title).join("|") == "Packer (a)|Packer (b)"
        lanes[0].laneId != lanes[1].laneId
        steps[1].laneId == lanes[1].laneId
        steps[0].title == "Counts every item of the shipment against the packing list and puts each of…"
        steps[0].description == "Packer counts every item of the shipment against the packing list and puts each of them in the box."
        steps[0].next.join(",") == "ship,report,recount"
        // an alternate flow whose first step has no condition is told apart by the words for one
        JSON.stringify(steps[0].conditions) == '{"report":"If an item is damaged","recount":"Alternate flow"}'
        steps[1].next.join(",") == "ship"
        JSON.stringify(steps[1].conditions) == "{}"
        // a text without spaces is cut where it is full, and not inside a character
        steps[2].title == "仓库 " + "清点每一件商品".repeat(10) + "放入纸箱内…"
        JSON.stringify(steps[2].conditions) == "{}"
        // a long period and a long title of its detailed story leave the description within a map's limit
        steps[2].description.length <= 1000
        steps[2].description.includes("(mr-mantle)")
        steps[3].description == "Packer ship. Period: each evening. In detail: the process story Shipper ships (mr-mantle)."
        steps[3].ends == true
    }
})
