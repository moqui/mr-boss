// Customer Service cases (impl-customer-service P2; CaseServices, ConfigurationServices, CaseGuard.js; the case rules are
// Mantle's, tested in mr-mantle test/request/SupportCases): the demo cases made by the rule; find#Cases by view, the Recent
// cases read and the queue counts in the user's scope; apply#CaseBatch naming each case's outcome (another organization's
// Forbidden, the others done); the Today source in place of Commons' request row; the paths around a case in Commons and
// Projects (a requester's cancel, a non-holder's resolve and a due date refused, a raise that would be a case refused its
// due date); the settings reads; and the one render of CaseDetail's Customer Service section and of NewCase's duplicate
// warning (qvt). Run: ./moq test mr-boss --spec CustomerService/CustomerServiceCases
const lib = ec.resource.script("component://mr-boss/test/CustomerService/CustomerServiceSpecLib.js")
const {ids, users, asUser, system, refusal, invoke} = lib
const cases = "ironstone.customerservice.CaseServices."
const caseIds = result => Array.from(result.cases || []).map(row => row.requestId)

spec({
    cleanupSpec() {
        ec.message.clearErrors()
        // the specs of a run share a database, and others read the cases that the batch below assigns as the demo data has them
        asUser(users.manager, () => {
            const assign = (requestId, assigneePartyId) =>
                invoke(cases + "apply#CaseBatch", {requestIds: [requestId], operation: "assign", assigneePartyId})
            assign(ids.filtersCaseId, null)
            assign(ids.pickCaseId, "BOSS_CS_AGENT_WH")
        })
        login("john.doe")
        ec.artifactExecution.enableAuthz()
    }
})

feature("the demo requests are cases: their profiles, the Privacy request in the restricted Privacy queue", {
    when() {
        return system(() => ({
            profiles: [ids.thermostatCaseId, ids.filtersCaseId, ids.pickCaseId, ids.privacyCaseId, ids.otherCaseId].filter(
                requestId => ec.entity.find("mantle.request.support.CaseProfile").condition("requestId", requestId).count() > 0
            ),
            privacy: ec.entity.find("mantle.request.Request").condition("requestId", ids.privacyCaseId).one().requestCategoryId,
            org: ec.entity
                .find("mantle.request.Request")
                .condition({requestId: ids.thermostatCaseId})
                .one()
        }))
    },
    then({profiles, privacy, org}) {
        profiles.length == 5
        privacy == ids.privacyQueueId
        org.organizationPartyId == ids.organizationId
    }
})

feature(
    "find#Cases by the user's queues: the agent's own and the team's, none for the reader, the Privacy case for its team only",
    {
        when() {
            const find = (user, parameters) => asUser(user, () => caseIds(invoke(cases + "find#Cases", parameters)))
            return {
                mine: find(users.agent, {}),
                all: find(users.agent, {view: "all"}),
                waiting: find(users.manager, {view: "waiting"}),
                unassigned: find(users.manager, {view: "unassigned"}),
                reader: find(users.read, {view: "all"}),
                services: find(users.services, {view: "all"}),
                admin: find(users.admin, {view: "all", requestCategoryId: ids.privacyQueueId}),
                recent: find(users.agent, {recentFor: ids.customerId, excludeRequestId: ids.thermostatCaseId}),
                recentOther: find(users.agent, {recentFor: ids.otherCustomerId}),
                counts: asUser(users.agent, () => invoke(cases + "get#QueueCounts", {}))
            }
        },
        then(r) {
            r.mine.includes(ids.thermostatCaseId)
            !r.mine.includes(ids.filtersCaseId)
            r.all.includes(ids.filtersCaseId)
            !r.all.includes(ids.privacyCaseId)
            !r.all.includes(ids.otherCaseId)
            r.waiting.includes(ids.pickCaseId)
            r.unassigned.includes(ids.filtersCaseId)
            !r.unassigned.includes(ids.thermostatCaseId)
            r.reader == []
            r.services == [ids.otherCaseId]
            r.admin == [ids.privacyCaseId]
            r.recent.includes(ids.filtersCaseId)
            r.recentOther == []
            r.counts.queueRows.map(row => row.requestCategoryId) == [ids.supportQueueId]
            r.counts.openCount >= 3
        }
    }
)

feature("a list's count has the cases its pages show: one of a restricted queue is its team's, whoever it is assigned to", {
    when() {
        const agent = system(() => ec.entity.find("moqui.security.UserAccount").condition("username", users.agent).one())
        const assignee = {requestPartyId: "CSCA_ASSIGNEE", requestId: ids.privacyCaseId, roleTypeId: "Assignee"}
        // past the rule that Customer Service alone assigns a case
        const fixture = action =>
            system(() => {
                ec.artifactExecution.disableEntityEca()
                try {
                    return action()
                } finally {
                    ec.artifactExecution.enableEntityEca()
                }
            })
        fixture(() =>
            ec.entity
                .makeValue("mantle.request.RequestParty")
                .setAll({...assignee, partyId: agent.partyId, fromDate: new Date(Date.now() - 60000)})
                .create()
        )
        const found = asUser(users.agent, () => invoke(cases + "find#Cases", {view: "all", pageSize: 100}))
        fixture(() =>
            ec.entity.find("mantle.request.RequestParty").condition("requestPartyId", assignee.requestPartyId).deleteAll()
        )
        return {count: found.casesCount, shown: caseIds(found)}
    },
    then({count, shown}) {
        count == shown.length
        !shown.includes(ids.privacyCaseId)
    }
})

feature("the agent's own cases are those with a current assignment of theirs; cases of one time keep one order over the pages", {
    when() {
        const agent = system(() => ec.entity.find("moqui.security.UserAccount").condition("username", users.agent).one()).partyId
        const at = days => new Date(Date.now() + days * 86400000)
        const requestIds = ["CSCA_OWN3", "CSCA_OWN1", "CSCA_OWN2", "CSCA_ENDED", "CSCA_LATER", "CSCA_WATCH"]
        // in no queue, so that the assignment alone shows them; past the rule that Customer Service alone assigns a case
        const fixture = action =>
            system(() => {
                ec.artifactExecution.disableEntityEca()
                try {
                    return action()
                } finally {
                    ec.artifactExecution.enableEntityEca()
                }
            })
        const requestDate = at(30)
        const make = (entity, values) => ec.entity.makeValue("mantle.request." + entity).setAll(values).create()
        fixture(() => {
            for (const requestId of requestIds) {
                make("Request", {requestId, requestTypeEnumId: "RqtSupport", statusId: "ReqInProgress", requestName: requestId,
                    organizationPartyId: ids.organizationId, requestDate})
                make("support.CaseProfile", {requestId})
                make("RequestParty", {requestPartyId: requestId, requestId, partyId: agent,
                    roleTypeId: requestId === "CSCA_WATCH" ? "Watcher" : "Assignee",
                    fromDate: at(requestId === "CSCA_LATER" ? 1 : -2), thruDate: requestId === "CSCA_ENDED" ? at(-1) : null})
            }
        })
        const pages = view => [0, 1, 2].map(pageIndex =>
            asUser(users.agent, () => caseIds(invoke(cases + "find#Cases", {view, pageSize: 1, pageIndex})))).flat()
        const found = {mine: pages("mine"), all: pages("all"),
            every: asUser(users.agent, () => caseIds(invoke(cases + "find#Cases", {view: "all", pageSize: 100})))}
        fixture(() => {
            for (const entity of ["RequestParty", "support.CaseProfile", "Request"])
                ec.entity.find("mantle.request." + entity).condition("requestId", "in", requestIds).deleteAll()
        })
        return found
    },
    then({mine, all, every}) {
        mine == ["CSCA_OWN1", "CSCA_OWN2", "CSCA_OWN3"]
        all == mine
        !every.some(requestId => ["CSCA_ENDED", "CSCA_LATER", "CSCA_WATCH"].includes(requestId))
    }
})

feature("case tag filters include current bounded tags and exclude scheduled returns", {
    when() {
        const requestId = ids.thermostatCaseId
        system(() => {
            const now = ec.resource.script("component://mr-mantle/service/mantle/ledger/EntityLib.js").ms(ec.user.nowTimestamp)
            call("create#mantle.record.RecordTag", {
                recordEntityName: "mantle.request.Request",
                recordId: requestId,
                recordTagDefinitionId: "RtgBilling",
                fromDate: now - 60000,
                thruDate: now + 60000
            })
            call("create#mantle.record.RecordTag", {
                recordEntityName: "mantle.request.Request",
                recordId: requestId,
                recordTagDefinitionId: "RtgVip",
                fromDate: now + 60000
            })
        })
        const tagged = recordTagDefinitionId =>
            asUser(users.agent, () => caseIds(invoke(cases + "find#Cases", {view: "all", recordTagDefinitionId})))
        return {requestId, current: tagged("RtgBilling"), future: tagged("RtgVip")}
    },
    then(r) {
        r.current.includes(r.requestId)
        !r.future.includes(r.requestId)
    }
})

feature(
    "apply#CaseBatch assigns the manager's selected cases and names another organization's Forbidden; a retry answers the first",
    {
        when() {
            const parameters = {
                requestIds: [ids.filtersCaseId, ids.pickCaseId, ids.otherCaseId],
                operation: "assign",
                assigneePartyId: "BOSS_CS_AGENT",
                operationKey: "cs-p2-batch-1"
            }
            const first = asUser(users.manager, () => invoke(cases + "apply#CaseBatch", parameters))
            const again = asUser(users.manager, () => invoke(cases + "apply#CaseBatch", parameters))
            const outsider = asUser(users.manager, () =>
                invoke(cases + "apply#CaseBatch", {
                    requestIds: [ids.filtersCaseId],
                    operation: "assign",
                    assigneePartyId: "BOSS_CS_READ"
                })
            )
            const assignee = system(
                () =>
                    ec.entity
                        .find("mantle.request.RequestParty")
                        .condition({requestId: ids.filtersCaseId, roleTypeId: "Assignee"})
                        .conditionDate("fromDate", "thruDate", null)
                        .one()?.partyId
            )
            return {first, again, outsider, assignee}
        },
        then({first, again, outsider, assignee}) {
            first.results.map(row => row.requestId + ":" + row.outcome) ==
                [ids.filtersCaseId + ":Done", ids.pickCaseId + ":Done", ids.otherCaseId + ":Forbidden"]
            first.doneCount == 2
            again.alreadyApplied == true
            outsider.results[0].outcome == "AssigneeUnavailable"
            // in words, without the code that the outcome is made of
            outsider.results[0].message.length > 0 && !/Error|[A-Z]_[A-Z]+:|server's log/.test(outsider.results[0].message)
            assignee == "BOSS_CS_AGENT"
        }
    }
)

feature("Today: the agent's due case in Customer Service's source, not in Commons' request rows", {
    when() {
        system(() =>
            ec.service
                .sync()
                .name("update#mantle.request.Request")
                .parameters({requestId: ids.thermostatCaseId, responseRequiredDate: new Date(Date.now() - 3600000)})
                .call()
        )
        const ours = asUser(users.agent, () => invoke(cases + "get#TodayItems", {}).items.map(item => item.requestId))
        const commons = asUser(
            users.agent,
            () => invoke("mantle.request.RequestServices.get#UserTodayRequests", {}).items.map(item => item.requestId),
            false
        )
        const reader = asUser(users.read, () => invoke(cases + "get#TodayItems", {}).items)
        return {ours, commons, reader}
    },
    then({ours, commons, reader}) {
        ours.includes(ids.thermostatCaseId)
        !commons.includes(ids.thermostatCaseId)
        reader == []
    }
})

feature(
    "the paths around a case: a requester's cancel, a resolve without SUPPORT_CASE_EDIT and a due date refused, a holder's routed",
    {
        when() {
            const joe = "joe@public.com"
            return {
                // Commons: Joe raised the filters case; his cancel is Customer Service's
                cancel: asUser(
                    joe,
                    () =>
                        refusal("ironstone.commons.RequestServices.set#RequestStatus", {
                            requestId: ids.filtersCaseId,
                            toStatusId: "ReqCancelled"
                        }),
                    false
                ),
                // Commons' raise of a request that would be a case takes no due date; without one it is made
                raiseDue: asUser(
                    joe,
                    () =>
                        refusal("ironstone.commons.RequestServices.raise#Request", {
                            requestName: "My order is late",
                            responseRequiredDate: new Date(Date.now() + 86400000)
                        }),
                    false
                ),
                // a non-holder's resolve and a due date through Projects' triage (with artifact authorization off, its own check
                // is the triager's)
                resolve: asUser(
                    joe,
                    () =>
                        system(() => {
                            const guard = ec.resource.script("component://mr-boss/service/ironstone/customerservice/CaseGuard.js")
                            try {
                                guard.resolve(ids.filtersCaseId, "ReqCompleted", "RrCompleted", null)
                                return ""
                            } catch (error) {
                                return error.message
                            }
                        }),
                    false
                ),
                due: system(() => {
                    const guard = ec.resource.script("component://mr-boss/service/ironstone/customerservice/CaseGuard.js")
                    try {
                        guard.refuseDue(ids.filtersCaseId)
                        return ""
                    } catch (error) {
                        return error.message
                    }
                }),
                plainDue: system(() => {
                    const guard = ec.resource.script("component://mr-boss/service/ironstone/customerservice/CaseGuard.js")
                    try {
                        guard.refuseDue("BOSS_DEMO_PREQ_ACME1")
                        return ""
                    } catch (error) {
                        return error.message
                    }
                }),
                // a holder (the agent) has the cancel routed through transition#Case, which needs its reason
                routed: asUser(users.agent, () =>
                    system(() => {
                        const guard = ec.resource.script("component://mr-boss/service/ironstone/customerservice/CaseGuard.js")
                        ec.message.pushErrors()
                        try {
                            guard.resolve(ids.pickCaseId, "ReqInProgress", null, null)
                            return ec.message.getErrorsString() || ""
                        } catch (error) {
                            return error.message
                        } finally {
                            ec.message.clearErrors()
                            ec.message.popErrors()
                        }
                    })
                ),
                status: system(
                    () => ec.entity.find("mantle.request.Request").condition("requestId", ids.filtersCaseId).one().statusId
                )
            }
        },
        then(r) {
            r.cancel.includes("CASE_IN_CUSTOMER_SERVICE")
            r.raiseDue.includes("CASE_DUE_DATE")
            r.resolve.includes("CASE_IN_CUSTOMER_SERVICE")
            r.due.includes("CASE_DUE_DATE")
            r.plainDue == ""
            r.routed == ""
            r.status == "ReqSubmitted"
        }
    }
)

feature("the settings reads: readiness, the queue tree and the teams, a team's change for its manager", {
    when() {
        const settings = asUser(
            users.admin,
            () =>
                invoke("ironstone.customerservice.ConfigurationServices.get#ServiceSettings", {
                    organizationPartyId: ids.organizationId
                }).settings
        )
        const queues = asUser(
            users.admin,
            () =>
                invoke("ironstone.customerservice.ConfigurationServices.find#ServiceQueues", {
                    organizationPartyId: ids.organizationId
                }).queues
        )
        const teams = asUser(
            users.manager,
            () => invoke("ironstone.customerservice.ConfigurationServices.get#ServiceTeam", {}).teams
        )
        return {settings, queues, teams}
    },
    then({settings, queues, teams}) {
        settings.readiness.every(row => row.ready)
        settings.types.find(row => row.requestTypeEnumId == "RqtSupport").serviceEnabled == "Y"
        settings.mappings.find(row => row.statusId == "ReqWaitingCustomer").statusCategoryEnumId == "CscPaused"
        queues.map(row => row.requestCategoryId).includes(ids.privacyQueueId)
        teams.find(row => row.teamPartyId == ids.supportTeamId).canChange == true
        teams.find(row => row.teamPartyId == "BOSS_CS_TEAM_PRIVACY").canChange == false
        // P4: the Support team's working hours, which its queue's clocks count on
        teams.find(row => row.teamPartyId == ids.supportTeamId).hoursText == "Mon-Fri 09:00-17:00 (America/Chicago)"
        settings.readiness.find(row => row.key == "levels").ready
        // Big-Reviews1 6.11 (C2-5): the organization's case tags for CaseTags, the five defaults before any is used
        settings.tags.map(row => row.tagCode).includes("RtgVip") && settings.tags.every(row => row.stateText)
    }
})

// New claim (WarrantyClaims) asks NewCase for the warranty claim type alone: of the user's organizations NewCase starts in
// one that service-enables it (Retail), not one that enables none (Services); a type it does not name keeps the active
// organization. The administrator is an agent of Services too while it runs, and works in its own organizations only, the
// active one alone when one is (SEC-BAP-86)
feature("NewCase asked for a type starts in an organization that service-enables it, else in the active one", {
    when() {
        const prepare = (activeOrganizationId, parameters) =>
            asUser(users.admin, () => {
                const previous = ec.user.getPreference("ACTIVE_ORGANIZATION")
                ec.user.setPreference("ACTIVE_ORGANIZATION", activeOrganizationId)
                for (const field of ["userOrgIds", "filterOrgIds", "activeOrgId"]) delete ec.user.context[field]
                try {
                    return invoke(cases + "prepare#Case", parameters).prepared
                } finally {
                    ec.user.setPreference("ACTIVE_ORGANIZATION", previous || null)
                    for (const field of ["userOrgIds", "filterOrgIds", "activeOrgId"]) delete ec.user.context[field]
                }
            })
        const agency = system(
            () =>
                invoke("create#mantle.party.PartyRelationship", {
                    relationshipTypeEnumId: "PrtAgent",
                    fromPartyId: "BOSS_CS_ADMIN",
                    toPartyId: ids.otherOrganizationId,
                    toRoleTypeId: "OrgInternal",
                    fromDate: ec.user.nowTimestamp
                }).partyRelationshipId
        )
        try {
            return {
                warranty: prepare(null, {requestTypeEnumId: "RqtWarranty"}),
                plain: prepare(ids.otherOrganizationId, {})
            }
        } finally {
            system(() =>
                invoke("update#mantle.party.PartyRelationship", {partyRelationshipId: agency, thruDate: ec.user.nowTimestamp})
            )
        }
    },
    then({warranty, plain}) {
        warranty.organizations.map(row => row.value).includes(ids.otherOrganizationId)
        warranty.organizationPartyId == ids.organizationId
        warranty.requestTypeEnumId == "RqtWarranty"
        plain.organizationPartyId == ids.otherOrganizationId
        plain.organizations.map(row => row.value).join() == ids.otherOrganizationId
    }
})

feature("CaseDetail's Customer Service section and NewCase's duplicate warning render for the agent (qvt)", {
    when() {
        // SEC-PSS-28: shown as a case a public form filed, its sender not verified
        const mark = senderVerified =>
            system(() =>
                ec.service
                    .sync()
                    .name("update#mantle.request.Request")
                    .parameters({requestId: ids.thermostatCaseId, senderVerified})
                    .call()
            )
        mark("N")
        const detail = asUser(users.agent, () => lib.page("Cases/CaseDetail", {requestId: ids.thermostatCaseId}))
        mark(null)
        const newCase = asUser(users.agent, () => lib.page("Cases/NewCase", {customerPartyId: ids.customerId}))
        return {detail, newCase}
    },
    then({detail, newCase}) {
        detail.status == 200
        detail.errors == []
        detail.output.includes("Thermostat shows the wrong temperature")
        detail.output.includes("Joe Q Public")
        detail.output.includes("High (3)")
        detail.output.includes("The customer sees: Received")
        detail.output.includes("Sender not verified")
        detail.output.includes("Recent cases of")
        // P4: the clocks beside the header and the Service level tab
        detail.output.includes("First response:")
        detail.output.includes("Service level")
        // P6: Log a call on the Conversation; no forum reply for a case from no forum topic
        detail.output.includes("Log a call")
        !detail.output.includes("Reply publicly in forum")
        newCase.status == 200
        newCase.errors == []
        newCase.output.includes("open case(s)")
        newCase.output.includes(ids.filtersCaseId)
        newCase.output.includes("Create case")
        // P7: the Support queue's template step, its fields in SubmitCase
        newCase.output.includes("Defective product: its fields below")
        newCase.output.includes("What kind of product is it?")
    }
})

feature("the mounted case correction persists the manager's due time and reason", {
    when() {
        const requestId = asUser(users.agent, () =>
            invoke("mantle.request.SupportCaseServices.create#Case", {
                organizationPartyId: ids.organizationId,
                customerPartyId: ids.customerId,
                requestTypeEnumId: "RqtSupport",
                requestCategoryId: ids.supportQueueId,
                requestName: "Clock correction regression"
            }).requestId,
            false
        )
        const episode = system(() =>
            ec.entity.find("mantle.request.support.CaseSlaEpisode").condition({requestId, clockEnumId: "SlcFirstResponse"}).one()
        )
        const dueDate = new Date(Date.now() + 86400000)
        const reason = "Customer agreed to tomorrow's deadline"
        const response = asUser(users.manager, () =>
            ec.screen.makeTest().rootScreen("component://mr-boss/screen/CustomerService.xml").render(
                "Cases/CaseDetail/correctCaseSla", {requestId, caseSlaEpisodeId: episode.caseSlaEpisodeId, dueDate, reason}, "post"
            )
        )
        const events = system(() =>
            ec.entity.find("mantle.request.support.CaseSlaEvent").condition({requestId, eventTypeEnumId: "SetCorrection"}).list()
        )
        return {errors: Array.from(response.errorMessages || []), events, reason, due: Number(dueDate)}
    },
    then({errors, events, reason, due}) {
        errors.length == 0
        events.length == 1
        events[0].reasonText == reason
        Number(events[0].dueDate) == due
    }
})

feature("the service administrator sees queue creation and editing with offered types, an ended queue's as it had them", {
    when() {
        // the edit form of a queue under another sends its parent back, so a save of another field leaves it there
        const post = parameters =>
            asUser(users.admin, () =>
                lib.page("Settings/Queues/saveQueue", Object.assign({organizationPartyId: ids.organizationId}, parameters))
            )
        post({description: "Spec child queue", parentCategoryId: ids.privacyQueueId, visibilityEnumId: "SqvOrganization"})
        const requestCategoryId = system(
            () =>
                ec.entity.find("mantle.request.RequestCategory").condition({description: "Spec child queue"}).one().requestCategoryId
        )
        // a restricted queue of a team, ended: starting it again from Edit opens it to nobody new
        const had = {
            description: "Spec child queue",
            parentCategoryId: ids.privacyQueueId,
            visibilityEnumId: "SqvRestricted",
            responsibleTeamPartyId: "BOSS_CS_TEAM_PRIVACY",
            offeredTypeEnumIds: "RqtSupport"
        }
        post({requestCategoryId, ...had})
        // as its End sends it
        ec.message.clearAll()
        post({requestCategoryId, description: had.description, parentCategoryId: had.parentCategoryId, end: "Y"})
        const said = Array.from(ec.message.messageInfos || [])
            .map(info => info.message)
            .join()
        const result = asUser(users.admin, () => lib.page("Settings/Queues", {organizationPartyId: ids.organizationId}))
        const dialog = result.output.split("EditQueue_" + requestCategoryId)[1]?.split("EditQueue_")[0] || ""
        const {queues} = asUser(users.admin, () =>
            invoke("ironstone.customerservice.ConfigurationServices.find#ServiceQueues", {
                organizationPartyId: ids.organizationId
            })
        )
        const ended = Array.from(queues).find(row => row.requestCategoryId === requestCategoryId)
        return Object.assign({dialog, ended, had, said}, result)
    },
    then(result) {
        result.dialog.includes("parentCategoryId") && result.dialog.includes(ids.privacyQueueId)
        !result.ended.active && result.ended.visibilityText === "Not a service queue now" && result.ended.offeredText === ""
        Object.entries(result.had)
            .filter(([name, value]) => result.ended[name] !== value)
            .join() === ""
        result.dialog.includes(result.had.responsibleTeamPartyId) && result.dialog.includes("Saving it starts it from now")
        result.said === "Ended the queue Spec child queue"
        result.status == 200
        result.errors.length == 0
        result.output.includes("New queue")
        result.output.includes("EditQueue")
        result.output.includes("Support")
    }
})

// Big-Reviews1 6.3 (Easy-Wins B-6): Assist's Log as note on a case files an internal note through the case check, and refuses
// another organization's case with the same parameters
feature("Log as note files an Assist answer on the agent's case, and not on another organization's", {
    allowMessageErrors: true,
    when() {
        const post = (requestId, noteText) =>
            asUser(users.agent, () => {
                const result = ec.screen
                    .makeTest()
                    .rootScreen("component://mr-boss/screen/CustomerService.xml")
                    .render("LogNote/logNote", {entityName: "mantle.request.Request", recordId: requestId, noteText}, "post")
                return {status: result.status, errors: Array.from(result.errorMessages || []).join(" | ")}
            })
        const notes = requestId =>
            system(() =>
                Array.from(ec.entity.find("mantle.request.RequestCommEvent").condition("requestId", requestId).list()).map(
                    row =>
                        ec.entity
                            .find("mantle.party.communication.CommunicationEvent")
                            .condition("communicationEventId", row.communicationEventId)
                            .one()?.body
                )
            )
        // a case of its own: a note on a demo case would change what later specs count on it (CaseToArticle's notes)
        const ownCaseId = asUser(
            users.agent,
            () =>
                invoke("mantle.request.SupportCaseServices.create#Case", {
                    organizationPartyId: ids.organizationId,
                    customerPartyId: ids.customerId,
                    requestTypeEnumId: "RqtSupport",
                    requestCategoryId: ids.supportQueueId,
                    requestName: "Log as note regression"
                }).requestId,
            false
        )
        const own = post(ownCaseId, "Assist: the thermostat was replaced, waiting for the customer")
        const other = post(ids.otherCaseId, "Assist: not theirs")
        return {own, other, ownNotes: notes(ownCaseId), otherNotes: notes(ids.otherCaseId)}
    },
    then({own, other, ownNotes, otherNotes}) {
        own.errors == ""
        ownNotes.some(body => String(body).includes("the thermostat was replaced"))
        other.errors.includes("RECORD_UNAVAILABLE") || other.errors.includes("not available")
        !otherNotes.some(body => String(body).includes("not theirs"))
    }
})

// Big-Reviews1 6.11 (Easy-Wins B-6): Use as reply saves an Assist answer as the agent's reply draft on their case, escaped and
// never sent, and refuses another organization's case with the same parameters
feature("Use as reply drafts an answer to the case's customer and sends nothing; another organization's case is refused", {
    when() {
        const replyText = "Assist: <b>the thermostat</b> ships tomorrow"
        const parameters = requestId => ({appRoot: "CustomerService", requestId, replyText})
        const drafted = asUser(users.agent, () => ({
            out: invoke("ironstone.customerservice.ReplyServices.draft#CaseReply", parameters(ids.thermostatCaseId)),
            refused: refusal("ironstone.customerservice.ReplyServices.draft#CaseReply", parameters(ids.otherCaseId))
        }))
        const draft = system(() =>
            ec.entity.find("moqui.basic.email.EmailMessage").condition("emailMessageId", drafted.out.emailMessageId).one()
        )
        return {drafted, draft}
    },
    then({drafted, draft}) {
        drafted.out.composeUrl.includes("recordId=" + ids.thermostatCaseId)
        draft.statusId == "ES_DRAFT"
        draft.emailAccountId == ids.serviceMailAccountId
        draft.body.includes("&lt;b&gt;the thermostat&lt;/b&gt; ships tomorrow")
        drafted.refused.includes("RECORD_UNAVAILABLE") || drafted.refused.includes("not available")
    }
})

// Big-Reviews1 6.11 (Easy-Wins C2-11): a case's customer link is a CaseView capability of the case alone, for at most 30 days,
// listed among the agent's outside links and ended there; another organization's case and a longer life are refused
feature("a case's customer link is scoped to the case, lasts at most 30 days and is ended in Outside links", {
    when() {
        const service = "ironstone.customerservice.CaseServices.create#CaseLink"
        const parameters = (requestId, validDays) => ({appRoot: "CustomerService", requestId, validDays})
        return asUser(users.agent, () => {
            const made = invoke(service, parameters(ids.thermostatCaseId, 7))
            // as Commons › Settings › Outside links calls them (under its screen's grant), which check the issuer themselves
            const links = "mantle.party.ExternalAccessServices."
            const listed = system(() => Array.from(invoke(links + "find#AccessCapabilities", {}).capabilityList || [])).find(
                row => row.capabilityId === made.capabilityId
            )
            // the link's token works until it is revoked, then no more
            const token = decodeURIComponent(String(made.url).split("token=")[1] || "")
            const tokenValid = () => system(() => invoke(links + "check#AccessToken", {token}).valid)
            const validBefore = tokenValid()
            const revoked = system(() => invoke(links + "revoke#AccessCapability", {capabilityId: made.capabilityId}))
            const validAfter = tokenValid()
            return {
                made,
                listed,
                revoked,
                validBefore,
                validAfter,
                tooLong: refusal(service, parameters(ids.thermostatCaseId, 90)),
                other: refusal(service, parameters(ids.otherCaseId, 7))
            }
        })
    },
    then({made, listed, revoked, validBefore, validAfter, tooLong, other}) {
        validBefore == true && validAfter == false
        made.url.includes("/CustomerCase?token=")
        Number(made.thruDate) <= Date.now() + 7 * 86400000 + 60000
        listed.recordType == "Request" && listed.recordId == ids.thermostatCaseId && listed.scopes == "CaseView"
        revoked.revoked == true
        tooLong.includes("EXPIRY_INVALID")
        other.includes("RECORD_UNAVAILABLE") || other.includes("not available")
    }
})

// Big-Reviews1 6.11 (Easy-Wins B-8): a case's type suggested by the set-up model (a stub: the scripted fake, which answers the
// first label) changes nothing; with no model set up nothing is asked; another organization's case is refused
feature("a type suggested by the set-up model changes nothing; no model, nothing asked; another organization's case refused", {
    when() {
        const service = "ironstone.customerservice.CaseServices.suggest#CaseType"
        const parameters = requestId => ({appRoot: "CustomerService", requestId})
        const typeOf = () =>
            system(() => ec.entity.find("mantle.request.Request").condition("requestId", ids.thermostatCaseId).one())
        const before = typeOf()
        const unset = asUser(users.agent, () => invoke(service, parameters(ids.thermostatCaseId)))
        const rows = [
            ["moqui.llm.LlmEndpoint", {llmEndpointId: "CS_SPEC_FAKE", protocol: "fake", baseUrl: "https://fake.invalid"}],
            ["moqui.llm.LlmModel", {modelId: "CS_SPEC_MODEL", llmEndpointId: "CS_SPEC_FAKE", providerModel: "fake"}],
            ["moqui.llm.LlmFeatureBinding", {featureId: "classify", modelId: "CS_SPEC_MODEL", reasoningLevel: "none"}]
        ]
        system(() => rows.forEach(([entity, fields]) => ec.entity.makeValue(entity).setAll(fields).create()))
        try {
            const out = asUser(users.agent, () => ({
                suggested: invoke(service, parameters(ids.thermostatCaseId)),
                other: refusal(service, parameters(ids.otherCaseId))
            }))
            const typeIds = ["RqtSupport", "RqtPrivacy", "RqtWarranty"]
            const fits = typeIds.includes(out.suggested.suggestion?.requestTypeEnumId)
            return Object.assign({before: before.requestTypeEnumId, after: typeOf().requestTypeEnumId, unset, fits}, out)
        } finally {
            system(() => rows.reverse().forEach(([entity, fields]) => ec.entity.makeValue(entity).setAll(fields).delete()))
        }
    },
    then({before, after, unset, suggested, fits, other}) {
        unset.available == false && unset.suggestion == null
        suggested.available == true
        fits
        after == before
        other.includes("RECORD_UNAVAILABLE") || other.includes("not available")
    }
})

// Big-Reviews1 6.11 (Easy-Wins C2-5): CaseDetail's Tags form offers no retired tag, so its save (replace) keeps a retired tag the
// case has rather than ending it
feature("CaseDetail's tags save keeps a retired tag the case has, though its form offers none", {
    allowMessageErrors: true,
    when() {
        const S = "mantle.request.SupportCaseServices."
        // a case of its own, so the demo cases' tags stay as other specs count them
        const caseId = asUser(
            users.agent,
            () =>
                invoke(S + "create#Case", {
                    organizationPartyId: ids.organizationId,
                    customerPartyId: ids.customerId,
                    requestTypeEnumId: "RqtSupport",
                    requestCategoryId: ids.supportQueueId,
                    requestName: "Retired tag regression"
                }).requestId,
            false
        )
        // the Mantle services check their own permission, as the screens call them
        const tagId = asUser(
            users.admin,
            () =>
                invoke(S + "save#CaseTagDefinition", {
                    organizationPartyId: ids.organizationId,
                    tagCode: "SpecRetired",
                    description: "Spec retired"
                }).recordTagDefinitionId,
            false
        )
        asUser(users.agent, () => invoke(S + "set#CaseTags", {requestId: caseId, recordTagDefinitionIds: [tagId]}), false)
        asUser(
            users.admin,
            () => invoke(S + "retire#CaseTagDefinition", {organizationPartyId: ids.organizationId, recordTagDefinitionId: tagId}),
            false
        )
        const saved = asUser(users.agent, () => {
            const result = ec.screen
                .makeTest()
                .rootScreen("component://mr-boss/screen/CustomerService.xml")
                .render("Cases/CaseDetail/setCaseTags", {requestId: caseId, recordTagDefinitionIds: ""}, "post")
            return Array.from(result.errorMessages || []).join(" | ")
        })
        const current = system(() =>
            Array.from(
                ec.resource
                    .script("component://mr-mantle/service/mantle/record/RecordTags.js")
                    .active("mantle.request.Request", {recordId: caseId})
                    .list()
            ).map(row => row.recordTagDefinitionId)
        )
        asUser(
            users.agent,
            () => invoke(S + "set#CaseTags", {requestId: caseId, recordTagDefinitionIds: [tagId], mode: "remove"}),
            false
        )
        return {saved, kept: current.includes(tagId)}
    },
    then({saved, kept}) {
        saved == ""
        kept
    }
})
