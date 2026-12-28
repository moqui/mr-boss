// Sales' pipeline screens (impl-sales P4; design-sales §3): Opportunities' one qvt render (the board of the default pipeline with its
// stage columns, empty ones too, the representative's and their team's deals and not another team's, the totals and the row's
// Change stage dialog), its board move by a column's stage name (moveCard), OpportunityDetail's one qvt render (the record header,
// people, competitors, activities, Conversation and Files) and its "Not available" for another team's rep, and Leads' one html
// render (the leads of the rep's team queue, the Qualify dialog; P5: the intake columns of the demo mail inquiry). The rules are
// Mantle's SalesOpportunities and SalesLeadQualify; the access rule is SalesAccess'. Demo data: data/demo/70Sales.xml (P4 and
// P5 blocks).
// Run: ./moq test mr-boss --spec SalesOpportunities
const lib = ec.resource.script("component://mr-boss/test/Sales/SalesSpecLib.js")
const {ids, users, asUser, system, page} = lib
const {deals} = ids

// a deal's revision as the list's row carries it (Mantle's read, as the rep, its grant aside)
const revisionOf = salesOpportunityId =>
    asUser(users.rep, () =>
        system(
            () =>
                ec.service.sync().name("mantle.sales.OpportunityServices.get#Opportunity").parameters({salesOpportunityId}).call()
                    .opportunity.revision
        )
    )
// a transition of Opportunities posted as the rep, answered as JSON (the qvt client's request): its errors and the list's
// parameters it goes back to (screenParameters)
const post = (name, parameters) =>
    asUser(users.rep, () => {
        const result = ec.screen
            .makeTest()
            .rootScreen("component://mr-boss/screen/Sales.xml")
            .header("Accept", "application/json")
            .render("Pipeline/Opportunities/" + name, parameters, "POST")
        const errors = Array.from(result.errorMessages || [])
        ec.message.clearErrors()
        return {errors, back: result.jsonObject?.screenParameters || {}}
    })
const stageOf = salesOpportunityId =>
    system(() =>
        ec.entity.find("mantle.sales.opportunity.SalesOpportunity").condition("salesOpportunityId", salesOpportunityId).one()
    ).opportunityStageId

feature("Opportunities' board shows the pipeline's stages and the rep's and team's deals; a card moves by its column's stage", {
    when() {
        // no organization asked: the board's columns are the pipeline of the one organization the rep works for (Retail, not its
        // Returns Center rollup child, which the rep's scope also holds)
        const board = asUser(users.rep, () => page("Pipeline/Opportunities"))
        const before = stageOf(deals.wingtipPlan)
        // the card's revision as the board's row carries it (Mantle's read, as the rep, its grant aside)
        const revision = asUser(users.rep, () =>
            system(
                () =>
                    ec.service
                        .sync()
                        .name("mantle.sales.OpportunityServices.get#Opportunity")
                        .parameters({salesOpportunityId: deals.wingtipPlan})
                        .call().opportunity.revision
            )
        )
        const moved = asUser(users.rep, () =>
            page(
                "Pipeline/Opportunities/moveCard",
                {salesOpportunityId: deals.wingtipPlan, stageText: "Discovery", revision},
                "html"
            )
        )
        return {board, before, after: stageOf(deals.wingtipPlan), moved}
    },
    then({board, before, after, moved}) {
        board.errors.length == 0
        board.output.includes("Wingtip stores refit")
        board.output.includes("Wingtip maintenance plan")
        // another team's deal is not on the rep's board, nor a lead
        !board.output.includes("Contoso lab pilot")
        !board.output.includes("Website enquiry")
        // the default pipeline's stages as the board's columns, by name, empty ones too
        board.output.includes("Negotiation")
        board.output.includes("Change the stage of Wingtip stores refit")
        board.output.includes("Total ")
        // the calendar's day of a card is a day, not a time
        /["']?estimatedCloseDate["']?\s*:\s*["']2026-12-15["']/.test(board.output)
        before == "SalesQualified"
        moved.errors.length == 0
        after == "SalesDiscovery"
    }
})

feature(
    "OpportunityDetail shows the deal with its people, competitor, activity and collaboration; another team's rep is told it is not available",
    {
        when() {
            // the rep far ahead of UTC, where a day kept as a moment is easily another one
            const inZone = action =>
                asUser(users.rep, () => {
                    ec.user.setTimeZone("Pacific/Auckland")
                    return action()
                })
            const own = inZone(() => page("Pipeline/OpportunityDetail", {salesOpportunityId: deals.wingtip}))
            // another field saved by the form's own transition, the close day posted as the form was given it
            const closeShown = /["']?estimatedCloseDate["']?\s*:\s*["']([^"']*)["']/.exec(own.output)?.[1]
            const saved = inZone(() =>
                page(
                    "Pipeline/OpportunityDetail/updateOpportunity",
                    {
                        salesOpportunityId: deals.wingtip,
                        expectedRevision: revisionOf(deals.wingtip),
                        description: "The refit of three stores",
                        estimatedCloseDate: closeShown
                    },
                    "html"
                )
            )
            const stored = system(() =>
                ec.entity.find("mantle.sales.opportunity.SalesOpportunity").condition("salesOpportunityId", deals.wingtip).one()
            )
            return {
                own,
                closeShown,
                saved,
                description: stored.description,
                storedDay: ec.l10n.format(stored.estimatedCloseDate, "yyyy-MM-dd", null, "UTC"),
                other: asUser(users.rep2, () => page("Pipeline/OpportunityDetail", {salesOpportunityId: deals.wingtip}, "html"))
            }
        },
        then({own, closeShown, saved, description, storedDay, other}) {
            own.errors.length == 0
            own.output.includes("Wingtip stores refit")
            own.output.includes("Wingtip Traders")
            own.output.includes("Proposal")
            own.output.includes("Dana Morales")
            own.output.includes("Northgate Fixtures")
            own.output.includes("Send Wingtip the revised layout")
            own.output.includes("Schedule activity")
            own.output.includes("OpportunityChatter")
            own.output.includes("OpportunityFiles")
            own.output.includes("closing 15 Dec 2026")
            closeShown == "2026-12-15"
            saved.errors.length == 0
            description == "The refit of three stores"
            storedDay == "2026-12-15"
            // an open opportunity is closed from here, never qualified again
            own.output.includes("Close Wingtip stores refit")
            !own.output.includes("Qualify Wingtip")
            other.output.includes("is not available")
            !other.output.includes("Northgate Fixtures")
        }
    }
)

feature("Leads lists the rep's leads and their team's queue, not another team's; an open lead offers Qualify", {
    when() {
        return {leads: asUser(users.rep, () => page("Pipeline/Leads", {organizationPartyId: ids.organizationId}, "html"))}
    },
    then({leads}) {
        leads.errors.length == 0
        leads.output.includes("Website enquiry: checkout counters")
        leads.output.includes("Trade fair visitor: store shelving")
        !leads.output.includes("Contoso second site")
        !leads.output.includes("Wingtip stores refit")
        leads.output.includes("QualifyLead_" + deals.fairLead)
        leads.output.includes("Retail trade fair")
        // P5: the demo inquiry the intake mailbox's rule took, in East's queue, with its intake columns
        leads.output.includes("Shelving for three stores")
        leads.output.includes("Came by")
        leads.output.includes("Unverified")
    }
})

feature("Change stage and the batch move go back to the list with its own filters, not the stage the deal moved to", {
    when() {
        // the list filtered by Proposal, a name and an expected close day, its filters posted with the row's Change stage (listFilters)
        const listFilters = JSON.stringify({
            text: "Wingtip",
            opportunityStageId: "SalesProposal",
            statusId: null,
            closeDate_thru: "2030-12-31"
        })
        const changed = post("changeStage", {
            salesOpportunityId: deals.wingtipPlan,
            expectedRevision: revisionOf(deals.wingtipPlan),
            opportunityStageId: "SalesNegotiation",
            listFilters
        })
        const afterChange = stageOf(deals.wingtipPlan)
        // the unfiltered list's batch move: no stage filter after it
        const moved = post("applyBatch", {
            batch: "move",
            selectedKeys: deals.wingtipPlan + "@" + revisionOf(deals.wingtipPlan),
            opportunityStageId: "SalesDiscovery",
            listFilters: JSON.stringify({text: null, opportunityStageId: null})
        })
        return {changed, afterChange, moved, afterMove: stageOf(deals.wingtipPlan)}
    },
    then({changed, afterChange, moved, afterMove}) {
        changed.errors.length == 0 && afterChange == "SalesNegotiation"
        changed.back.opportunityStageId == "SalesProposal" && changed.back.text == "Wingtip"
        changed.back.closeDate_thru == "2030-12-31"
        moved.errors.length == 0 && afterMove == "SalesDiscovery"
        moved.back.opportunityStageId == null
    }
})
