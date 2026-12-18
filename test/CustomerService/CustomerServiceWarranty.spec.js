// Customer Service warranty claims (impl-customer-service P11): WarrantyAssessment's one qvt render of a claim on the delivered
// thermostat for the agent (its coverage from the ship date plus the 12-month term with the source, and Decide as the primary
// action), WarrantyClaims' one qvt render listing it, Customer360's Delivered items' one html render (a tab alone) showing the serial with its
// warranty end and the claim, and NewCase's template step taking the warranty claim type's template before the queue's. The
// rules are Mantle's SupportWarranty spec; the access rule is CustomerServiceRecordAccess's; the usable-when is the acceptance
// CustomerServiceWarrantyWalk. RequestDetail's unlink of the claim's order moves its revision (F185, through WarrantyServices).
// The claim is the spec's own, closed at the end.
// Run: ./moq test mr-boss --spec CustomerServiceWarranty
const lib = ec.resource.script("component://mr-boss/test/CustomerService/CustomerServiceSpecLib.js")
const {ids, users, asUser, invoke} = lib
const state = {}

spec({
    cleanupSpec() {
        lib.closeWarrantyClaim(state.requestId)
        ec.message.clearErrors()
        login("john.doe")
        ec.artifactExecution.enableAuthz()
    }
})

feature(
    "WarrantyAssessment shows a claim's coverage and Decide; WarrantyClaims and Delivered items list it; NewCase takes its template",
    {
        when() {
            const thermostat = lib.deliveredThermostat()
            const made = lib.warrantyClaim(users.agent, {
                requestName: "Screen spec: the thermostat reads high",
                assetId: thermostat.assetId,
                assigneePartyId: "BOSS_CS_AGENT"
            })
            state.requestId = made.requestId
            const issued = String(thermostat.issuedDate)
            const ship = /^-?\d+$/.test(issued) ? Number(issued) : Date.parse(issued)
            // the coverage end is the ship day in the selling organization's zone (Retail's, from its working-hours calendar,
            // as Warranty.js counts it), plus the 12-month term: a day, not the ship instant plus 12 months in another zone
            const zone = ec.resource.script("component://mr-mantle/service/mantle/party/TimeZones.js").organizationZone("ORG_ZIZI_RETAIL")
            const shipDay = ec.l10n.format(new Date(ship), "yyyy-MM-dd", null, zone)
            const [y, m, d] = shipDay.split("-").map(Number)
            const lastDay = new Date(Date.UTC(y + 1, m, 0)).getUTCDate()
            const endText = new Date(Date.UTC(y + 1, m - 1, Math.min(d, lastDay))).toISOString().slice(0, 10)
            const assessment = asUser(users.agent, () => lib.page("Returns/WarrantyAssessment", {requestId: made.requestId}))
            const list = asUser(users.agent, () => lib.page("Returns/WarrantyClaims", {customerPartyId: ids.customerId}))
            const delivered = asUser(users.agent, () =>
                lib.page("Customers/Customer360/ServiceDeliveredItems", {customerPartyId: ids.customerId}, "html")
            )
            const choice = typeId =>
                asUser(users.agent, () =>
                    invoke("ironstone.customerservice.TemplateServices.get#CaseTemplateChoice", {
                        appRoot: "CustomerService",
                        organizationPartyId: ids.organizationId,
                        requestCategoryId: ids.supportQueueId,
                        requestTypeEnumId: typeId
                    })
                ).templateFormId
            const profile = ec.entity
                .find("mantle.request.support.CaseProfile")
                .condition("requestId", made.requestId)
                .disableAuthz()
                .one()
            // F185: RequestDetail's unlink of the claim's order goes through WarrantyServices, which moves its revision
            const unlinked = asUser(users.agent, () => {
                const posted = ec.screen
                    .makeTest()
                    .rootScreen("component://webroot/screen/webroot.xml")
                    .render(
                        "apps/CustomerService/Cases/CaseDetail/unlinkRecord",
                        {requestId: made.requestId, recordEntityName: "mantle.order.OrderHeader", recordId: ids.deliveredOrderId},
                        "post"
                    )
                const result = {status: posted.status, errors: Array.from(posted.errorMessages || []).join(" | ")}
                ec.message.clearErrors()
                return result
            })
            const revision = Number(
                ec.entity.find("mantle.request.support.WarrantyClaim").condition("requestId", made.requestId).disableAuthz().one().revision
            )
            return {
                unlinked,
                revision,
                thermostat,
                made,
                endText,
                assessment,
                list,
                delivered,
                warrantyTemplate: choice("RqtWarranty"),
                supportTemplate: choice("RqtSupport"),
                profile
            }
        },
        then({
            unlinked,
            revision,
            thermostat,
            made,
            endText,
            assessment,
            list,
            delivered,
            warrantyTemplate,
            supportTemplate,
            profile
        }) {
            thermostat.assetId != null
            made.error == ""
            unlinked.errors == ""
            revision == made.claimRevision + 1
            profile.templateFormId == ids.warrantyTemplateFormId
            assessment.errors == []
            assessment.output.includes("Warranty claim " + made.requestId)
            assessment.output.includes("Product warranty at sale")
            assessment.output.includes("Coverage until " + endText)
            assessment.output.includes(ids.warrantyFeatureId)
            assessment.output.includes("Decide")
            // CS-UI-002: the decision form posts a charge currency (an organization with no accounting currency needs one)
            assessment.output.includes("Charge currency")
            assessment.output.includes("chargeCurrencyUomId")
            !assessment.output.includes("Warranty claim not available")
            list.errors == []
            list.output.includes(made.requestId)
            delivered.errors == []
            delivered.output.includes(thermostat.serialNumber)
            delivered.output.includes(endText)
            delivered.output.includes("Claim " + made.requestId)
            warrantyTemplate == ids.warrantyTemplateFormId
            supportTemplate == ids.templateFormId
        }
    }
)

// CS-UI-002: a chargeable decision of the claim through WarrantyAssessment's decideClaim while Retail has no accounting
// currency: refused with CURRENCY_REQUIRED without a currency, decided with the charge currency the form posts
feature("a chargeable decision for an organization with no accounting currency is decided with the charge currency posted", {
    when() {
        // the accounting preference Retail's currency comes from (its own, else its rollup organization's), without its currency
        // for the feature
        const stored = lib.system(
            () =>
                invoke("mantle.ledger.LedgerServices.find#PartyAcctgPreference", {organizationPartyId: ids.organizationId})
                    .partyAcctgPreference
        )
        const baseCurrencyUomId = stored?.baseCurrencyUomId || null
        const setBase = uomId =>
            lib.system(() =>
                ec.service
                    .sync()
                    .name("update#mantle.ledger.config.PartyAcctgPreference")
                    .parameters({organizationPartyId: stored.organizationPartyId, baseCurrencyUomId: uomId})
                    .call()
            )
        const decide = parameters =>
            asUser(users.agent, () => {
                const claimRevision = ec.entity
                    .find("mantle.request.support.WarrantyClaim")
                    .condition("requestId", state.requestId)
                    .disableAuthz()
                    .one().revision
                const posted = ec.screen
                    .makeTest()
                    .rootScreen("component://webroot/screen/webroot.xml")
                    .render(
                        "apps/CustomerService/Returns/WarrantyAssessment/decideClaim",
                        Object.assign(
                            {
                                requestId: state.requestId,
                                claimRevision: String(claimRevision),
                                decisionEnumId: "WdRejected",
                                reason: "Spec: damage outside the warranty terms",
                                chargeEstimate: "120"
                            },
                            parameters
                        ),
                        "post"
                    )
                const result = {status: posted.status, errors: Array.from(posted.errorMessages || []).join(" | ")}
                ec.message.clearErrors()
                return result
            })
        if (stored) setBase(null)
        try {
            const withoutCurrency = decide({})
            const withCurrency = decide({chargeCurrencyUomId: "USD"})
            const decision = lib.system(() =>
                Array.from(
                    ec.entity
                        .find("mantle.request.support.WarrantyDecision")
                        .condition({requestId: state.requestId})
                        .orderBy("-decisionDate")
                        .list()
                )[0]
            )
            return {stored: !!baseCurrencyUomId, withoutCurrency, withCurrency, decision}
        } finally {
            if (stored) setBase(baseCurrencyUomId)
        }
    },
    then({stored, withoutCurrency, withCurrency, decision}) {
        stored == true
        withoutCurrency.errors.includes("CURRENCY_REQUIRED")
        withCurrency.errors == ""
        decision.decisionEnumId == "WdRejected"
        decision.chargeCurrencyUomId == "USD"
        Number(String(decision.chargeEstimate)) == 120
    }
})
