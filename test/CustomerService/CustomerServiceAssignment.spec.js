// Customer Service assignment and saved replies (impl-customer-service P5; AssignmentServices, ReplyServices, Assignment.js,
// Replies.js; the rules are Mantle's, tested in mr-mantle test/request/SupportAssignment and SupportReplies): the rule list
// and the team members' participation read for the organization; the saved replies each user may use (a personal one its
// owner's, a team's its members' through the team's group, the service-wide one of the user's organizations), and Comms
// still listing the user's own and shared blocks; a reply's save through Comms' text block with its actions and their
// refusals; the bulk reply's preview per case (its own recipient, another organization's case named Forbidden); the one
// render (qvt) of AssignmentRules, SavedReplies, AgentTeams, BulkReply and StatusCategories; AgentTeams' Holidays saved alone;
// and the moves of a case workflow from StatusCategories' drawing and its dialog.
// Run: ./moq test mr-boss --spec CustomerService/CustomerServiceAssignment
const lib = ec.resource.script("component://mr-boss/test/CustomerService/CustomerServiceSpecLib.js")
const {ids, users, asUser, system, refusal, invoke} = lib
const A = "ironstone.customerservice.AssignmentServices.",
    R = "ironstone.customerservice.ReplyServices."
const replyIds = result => Array.from(result.replies || []).map(row => row.emailTextBlockId)

spec({
    cleanupSpec() {
        ec.message.clearErrors()
        login("john.doe")
        ec.artifactExecution.enableAuthz()
    }
})

feature("the same choices in cases and conditions have different IDs across service organizations", {
    when() {
        const choices = (user, organizationPartyId) =>
            asUser(user, () =>
                Array.from(
                    invoke("ironstone.customerservice.AccessServices.get#Choices", {
                        appRoot: "CustomerService",
                        choice: "tags",
                        term: "Shipping",
                        organizationPartyId
                    }).options || [],
                    row => row.value
                )
            )
        const conditions = asUser(users.manager, () =>
            Array.from(
                invoke(A + "get#RuleChoices", {
                    appRoot: "CustomerService",
                    choice: "values",
                    fieldEnumId: "AcfTag",
                    term: "Shipping",
                    organizationPartyId: ids.organizationId
                }).options || [],
                row => row.value
            )
        )
        return {
            conditions,
            own: choices(users.agent, ids.organizationId),
            other: choices(users.services),
            blocked: choices(users.services, ids.organizationId)
        }
    },
    then(r) {
        r.own == ["RtgShipping"]
        r.conditions == r.own
        r.other.length > 0
        !r.other.includes("RtgShipping")
        r.blocked == []
    }
})

feature(
    "the rules and the participation are read for the organization; each user's saved replies are theirs, their team's and the service's",
    {
        when() {
            const rules = asUser(users.manager, () => invoke(A + "find#Rules", {appRoot: "CustomerService"}))
            const participation = asUser(users.manager, () => invoke(A + "get#TeamParticipation", {appRoot: "CustomerService"}))
            const operators = asUser(users.manager, () =>
                invoke(A + "get#RuleChoices", {appRoot: "CustomerService", choice: "operators", fieldEnumId: "AcfTag"})
            )
            const values = asUser(users.manager, () =>
                invoke(A + "get#RuleChoices", {appRoot: "CustomerService", choice: "values", fieldEnumId: "AcfBand"})
            )
            const mine = user => asUser(user, () => replyIds(invoke(R + "find#SavedReplies", {appRoot: "CustomerService"})))
            const blocksOf = user =>
                asUser(
                    user,
                    () =>
                        Array.from(invoke("org.moqui.mail.EmailClientServices.find#EmailTextBlocks", {}).textBlockList || []).map(
                            row => row.emailTextBlockId
                        ),
                    false
                )
            const comms = blocksOf(users.agent)
            // Retail's service-wide reply is its organization's group's: another organization's agent never sees it in Comms
            const otherComms = blocksOf(users.services)
            return {
                rules,
                participation,
                operators: Array.from(operators.options || []).map(row => row.value),
                values: Array.from(values.options || []).map(row => row.value),
                agent: mine(users.agent),
                manager: mine(users.manager),
                // the administrator, on no team, is in Retail's group too (F131: Mantle keeps its service managers there)
                admin: mine(users.admin),
                services: mine(users.services),
                comms,
                otherComms
            }
        },
        then(r) {
            r.rules.organizationPartyId == ids.organizationId
            r.rules.rules.some(row => row.assignmentRuleId == "BOSS_CS_RULE_SUPPORT" && row.distributionEnumId == "AdManual")
            r.participation.participation[ids.supportTeamId + "|BOSS_CS_AGENT"].eligibleText == "Takes cases"
            r.operators == ["AcoHas", "AcoHasNot"]
            r.values.includes("CpbUrgent")
            r.agent.includes("BOSS_CS_REPLY_DETAILS")
            r.agent.includes("BOSS_CS_REPLY_FILTERS")
            r.agent.includes("BOSS_CS_REPLY_PATIENCE")
            r.manager.includes("BOSS_CS_REPLY_DETAILS")
            !r.manager.includes("BOSS_CS_REPLY_PATIENCE")
            !r.services.includes("BOSS_CS_REPLY_FILTERS")
            r.admin.includes("BOSS_CS_REPLY_FILTERS")
            r.comms.includes("BOSS_CS_REPLY_PATIENCE")
            r.comms.includes("BOSS_CS_REPLY_DETAILS")
            r.comms.includes("BOSS_CS_REPLY_FILTERS")
            !r.otherComms.includes("BOSS_CS_REPLY_FILTERS")
        }
    }
)

feature("a saved reply's text is a Comms text block, its actions checked; only its owner changes it", {
    when() {
        const saved = asUser(users.manager, () =>
            invoke(R + "save#SavedReplyAction", {
                appRoot: "CustomerService",
                title: "Assignment spec reply",
                bodyHtml: "<p>Hello {{contactName}}</p>",
                userGroupId: "SVT_" + ids.supportTeamId,
                organizationPartyId: ids.organizationId,
                actions: [{actionEnumId: "SraAddTag", recordTagDefinitionId: "RtgVip"}]
            })
        )
        const block = system(() =>
            ec.entity.find("moqui.basic.email.EmailTextBlock").condition("emailTextBlockId", saved.emailTextBlockId).one()
        )
        const facts = system(() =>
            ec.entity.find("mantle.request.support.SavedReply").condition("emailTextBlockId", saved.emailTextBlockId).one()
        )
        const badAction = asUser(users.manager, () =>
            refusal(R + "save#SavedReplyAction", {
                appRoot: "CustomerService",
                emailTextBlockId: saved.emailTextBlockId,
                actionAction: "add",
                actionEnumId: "SraAddTag",
                recordTagDefinitionId: "RtgNotATag"
            })
        )
        const otherGroup = asUser(users.manager, () =>
            refusal(R + "save#SavedReplyAction", {
                appRoot: "CustomerService",
                title: "Wrong group",
                userGroupId: "SVT_BOSS_CS_TEAM_SERVICES"
            })
        )
        const notOwner = asUser(users.agent, () =>
            refusal(R + "save#SavedReplyAction", {
                appRoot: "CustomerService",
                emailTextBlockId: saved.emailTextBlockId,
                title: "Mine now"
            })
        )
        // Remove in an action's row posts the row's text as well, and what the page has: the answer, for the page drawn in place, has
        // what the replies were searched for
        const action = system(() =>
            Array.from(
                ec.entity
                    .find("mantle.request.support.SavedReplyAction")
                    .condition("emailTextBlockId", saved.emailTextBlockId)
                    .list()
            )
        )[0]
        const removed = asUser(users.manager, () =>
            lib.page(
                "Settings/SavedReplies/saveAction",
                {
                    emailTextBlockId: saved.emailTextBlockId,
                    savedReplyActionId: action.savedReplyActionId,
                    actionAction: "remove",
                    text: "Add the tag VIP",
                    moquiPageValues: "text=refund"
                },
                "tui"
            )
        )
        return {saved, block, facts, badAction, otherGroup, notOwner, removed}
    },
    then(r) {
        r.block.ownerUserId == "BOSS_CS_MANAGER"
        r.block.userGroupId == "SVT_" + ids.supportTeamId
        r.facts.variableNames == "contactName"
        r.badAction.includes("TAG_UNKNOWN")
        r.otherGroup.includes("GROUP_UNAVAILABLE")
        r.notOwner.includes("REPLY_UNAVAILABLE")
        r.removed.errors == []
        JSON.parse(r.removed.output).screenParameters.emailTextBlockId == r.saved.emailTextBlockId
        JSON.parse(r.removed.output).screenParameters.text == "refund"
    }
})

feature("the bulk reply previews each case on its own: its recipient and actions, another organization's case Forbidden", {
    when() {
        return asUser(users.agent, () =>
            invoke(R + "preview#BulkReply", {
                appRoot: "CustomerService",
                requestIds: [ids.filtersCaseId, ids.otherCaseId],
                emailTextBlockId: "BOSS_CS_REPLY_DETAILS"
            })
        )
    },
    then(r) {
        r.cases.length == 2
        r.cases[0].requestId == ids.filtersCaseId
        r.cases[0].actionsText.includes("Add the tag Follow up")
        r.cases[1].outcome == "Forbidden"
    }
})

feature("a team member's calendars the user may see are choices, and a saved text's title is told to who may use it", {
    when() {
        const partyOf = username =>
            system(() => ec.entity.find("moqui.security.UserAccount").condition("username", username).one().partyId)
        const agentPartyId = partyOf(users.agent)
        const otherPartyId = partyOf(users.services)
        const calendars = {CSAS_CAL_PLAIN: agentPartyId, CSAS_CAL_OTHER: otherPartyId}
        system(() => {
            for (const [calendarId, ownerPartyId] of Object.entries(calendars))
                invoke("create#mantle.work.calendar.Calendar", {calendarId, ownerPartyId, calendarName: calendarId})
        })
        const choices = (user, partyId) =>
            asUser(
                user,
                () =>
                    Array.from(
                        invoke(A + "get#RuleChoices", {
                            appRoot: "CustomerService",
                            choice: "calendars",
                            organizationPartyId: ids.organizationId,
                            partyId
                        }).options || [],
                        row => row.value
                    ),
                false
            )
        const before = choices(users.manager, agentPartyId)
        // the agent shares the calendar with the manager
        system(() =>
            invoke("create#mantle.work.calendar.CalendarShare", {
                calendarId: "CSAS_CAL_PLAIN",
                userId: ec.entity.find("moqui.security.UserAccount").condition("username", users.manager).one().userId,
                permissionEnumId: "CalpView",
                fromDate: ec.user.nowTimestamp
            })
        )
        const shared = choices(users.manager, agentPartyId)
        const own = choices(users.agent, agentPartyId)
        const other = choices(users.manager, otherPartyId)
        const title = user =>
            asUser(user, () =>
                invoke(R + "preview#BulkReply", {
                    appRoot: "CustomerService",
                    requestIds: ids.filtersCaseId,
                    emailTextBlockId: "BOSS_CS_REPLY_PATIENCE"
                })
            ).title
        const titles = [title(users.agent), title(users.manager) || ""]
        system(() => {
            for (const entity of ["CalendarShare", "Calendar"])
                ec.entity.find("mantle.work.calendar." + entity).condition("calendarId", "in", Object.keys(calendars)).deleteAll()
        })
        return {before, shared, own, other, titles}
    },
    then({before, shared, own, other, titles}) {
        !before.includes("CSAS_CAL_PLAIN")
        shared.includes("CSAS_CAL_PLAIN")
        own.includes("CSAS_CAL_PLAIN")
        !other.includes("CSAS_CAL_OTHER")
        titles == ["Thanks for your patience", ""]
    }
})

feature("AssignmentRules, SavedReplies, AgentTeams and BulkReply render (qvt)", {
    when() {
        const rules = asUser(users.admin, () =>
            lib.page("Settings/AssignmentRules", {
                organizationPartyId: ids.organizationId,
                assignmentRuleId: "BOSS_CS_RULE_SUPPORT",
                previewCategoryId: ids.supportQueueId
            })
        )
        const replies = asUser(users.manager, () =>
            lib.page("Settings/SavedReplies", {emailTextBlockId: "BOSS_CS_REPLY_DETAILS", previewRequestId: ids.filtersCaseId})
        )
        const teams = asUser(users.manager, () => lib.page("Settings/AgentTeams", {}))
        const bulk = asUser(users.agent, () =>
            lib.page("Cases/BulkReply", {requestIds: ids.filtersCaseId, emailTextBlockId: "BOSS_CS_REPLY_PATIENCE"})
        )
        return {rules, replies, teams, bulk}
    },
    then({rules, replies, teams, bulk}) {
        rules.status == 200
        rules.errors == []
        rules.output.includes("Support: agents take cases")
        rules.output.includes("Conditions: a case must meet all of them")
        rules.output.includes("Left for an agent to take")
        replies.status == 200
        replies.errors == []
        replies.output.includes("Need more details")
        replies.output.includes("Thank you for contacting")
        replies.output.includes("Wait")
        teams.status == 200
        teams.errors == []
        teams.output.includes("Takes cases")
        bulk.status == 200
        bulk.errors == []
        bulk.output.includes("Thanks for your patience")
        bulk.output.includes("Send 1 replies")
    }
})

feature("StatusCategories draws the workflow's moves, and an arrow's dialog adds and ends one; a manager changes none; a flow that is no case workflow is not offered", {
    when() {
        const TRANSITION = "mantle.request.support.CaseTransition"
        const {caseWorkflowId} = asUser(
            "john.doe",
            () =>
                invoke("mantle.request.SupportCaseServices.save#CaseWorkflow", {
                    description: "BOSS_TEST drawn",
                    statusId: "ReqSubmitted",
                    toStatusId: "ReqInProgress",
                    reasonRequired: "Y"
                }),
            false
        )
        // what the page is told of a save: the words of a refusal, and its codes beside them
        const save = (username, toStatusId, needs) =>
            asUser(username, () => {
                const result = ec.screen
                    .makeTest()
                    .rootScreen("component://mr-boss/screen/CustomerService.xml")
                    .header("Accept", "application/json")
                    .render("Settings/StatusCategories/saveMove", {caseWorkflowId, statusId: "ReqSubmitted", toStatusId, ...needs}, "post")
                const errors = Array.from(result.errorMessages || []).join(" | ")
                ec.message.clearErrors()
                const answer = result.output ? JSON.parse(String(result.output)) : {}
                return {errors: answer.errors || errors, reasonCodes: Array.from(answer.reasonCodes || [])}
            })
        // the dialog that an arrow opens
        const dialog = (username, statusId, toStatusId, linkAction) =>
            asUser(username, () => lib.page("Settings/StatusCategories/Move", {caseWorkflowId, statusId, toStatusId, linkAction, lastStandalone: "true"}))
        // a status flow of requests that is made in Tools
        const otherId = "BOSS_TEST_FLOW"
        const settings = () =>
            asUser(
                "john.doe",
                () => {
                    invoke("create#moqui.basic.StatusFlow", {statusFlowId: otherId, statusTypeId: "Request", description: "BOSS_TEST other"})
                    const found = invoke("ironstone.customerservice.ConfigurationServices.get#ServiceSettings", {
                        appRoot: "CustomerService",
                        caseWorkflowId: otherId
                    }).settings
                    return {offered: found.workflows.map(row => row.value), isOther: found.isOtherFlow, canChange: found.canChangeWorkflows}
                },
                false
            )
        const moves = () =>
            system(() =>
                Array.from(ec.entity.find(TRANSITION).condition({caseWorkflowId, thruDate: null}).orderBy("toStatusId").list())
            ).map(row => row.toStatusId + " " + row.reasonRequired)
        try {
            return {
                page: asUser("john.doe", () => lib.page("Settings/StatusCategories", {})),
                edit: dialog("john.doe", "ReqSubmitted", "ReqInProgress", "update"),
                missing: dialog("john.doe", "ReqDraft", "ReqReviewed", "add"),
                readOnly: dialog(users.manager, "ReqSubmitted", "ReqInProgress", "update"),
                added: save("john.doe", "ReqOnHold", {resolutionRequired: "N", reasonRequired: "Y", manageRequired: "N"}),
                afterAdd: moves(),
                removed: save("john.doe", "ReqInProgress", {end: "Y"}),
                afterRemove: moves(),
                refused: save(users.manager, "ReqReviewed", {reasonRequired: "Y"}),
                afterRefused: moves(),
                noSuchMove: save("john.doe", "ReqReviewed", {statusId: "ReqDraft"}),
                other: settings()
            }
        } finally {
            system(() => {
                ec.entity.find(TRANSITION).condition("caseWorkflowId", caseWorkflowId).deleteAll()
                for (const entityName of ["StatusFlowTransition", "StatusFlowItem", "StatusFlow"])
                    ec.entity
                        .find("moqui.basic." + entityName)
                        .condition("statusFlowId", "in", [caseWorkflowId, otherId])
                        .deleteAll()
            })
        }
    },
    then({page, edit, missing, readOnly, added, afterAdd, removed, afterRemove, refused, afterRefused, noSuchMove, other}) {
        page.status == 200
        page.errors == []
        page.output.includes("StatusCategories/Move")
        edit.errors == []
        edit.output.includes("StatusCategories/saveMove") && edit.output.includes("Remove the move from")
        missing.errors == []
        missing.output.includes("so it cannot be added") && !missing.output.includes("StatusCategories/saveMove")
        readOnly.output.includes("You may not change the case workflow") && !readOnly.output.includes("StatusCategories/saveMove")
        added.errors == ""
        afterAdd == ["ReqInProgress Y", "ReqOnHold Y"]
        removed.errors == ""
        afterRemove == ["ReqOnHold Y"]
        refused.errors != ""
        afterRefused == afterRemove
        noSuchMove.errors.startsWith("A request does not move from ")
        noSuchMove.reasonCodes == ["STATUS_FLOW_MISSING"]
        other.offered.includes("CwfDefault") && !other.offered.includes("BOSS_TEST_FLOW")
        other.isOther && !other.canChange
    }
})

// Big-Reviews1 3.8: AgentTeams' Holidays saves the holiday calendar alone, so a team with no working hours keeps running around
// the clock; a post that leaves the calendar out keeps it, an empty one clears it.
feature(
    "a team's Holidays saves its People holiday calendar alone: no hours are saved, one left out is kept, an empty one clears it",
    {
        when() {
            const holidays = "BOSS_CS_SPEC_HOLIDAYS"
            system(() =>
                invoke("create#mantle.work.effort.WorkEffortCategory", {
                    workEffortCategoryId: holidays,
                    categoryTypeEnumId: "WcatHoliday",
                    description: "Spec service holidays",
                    ownerPartyId: ids.organizationId
                })
            )
            const teamPartyId = asUser(
                users.admin,
                () =>
                    invoke("mantle.request.SupportCaseServices.save#ServiceTeam", {
                        organizationPartyId: ids.organizationId,
                        teamName: "Spec around the clock"
                    }),
                false
            ).teamPartyId
            const post = parameters =>
                asUser(users.admin, () => {
                    const result = ec.screen
                        .makeTest()
                        .rootScreen("component://mr-boss/screen/CustomerService.xml")
                        .render("Settings/AgentTeams/saveHolidays", Object.assign({teamPartyId}, parameters), "post")
                    const errors = Array.from(result.errorMessages || []).join(" | ")
                    ec.message.clearErrors()
                    return errors
                })
            const hours = () => system(() => invoke("mantle.work.CalendarServices.get#WorkingHours", {partyId: teamPartyId}))
            const out = {named: post({holidayCategoryId: holidays})}
            out.afterNamed = hours()
            out.leftOut = post({})
            out.afterLeftOut = hours()
            out.emptied = post({holidayCategoryId: ""})
            out.afterEmptied = hours()
            return out
        },
        then({named, afterNamed, leftOut, afterLeftOut, emptied, afterEmptied}) {
            named == ""
            afterNamed.configured == false
            afterNamed.holidayCategoryId == "BOSS_CS_SPEC_HOLIDAYS"
            leftOut == ""
            afterLeftOut.holidayCategoryId == "BOSS_CS_SPEC_HOLIDAYS"
            emptied == ""
            afterEmptied.holidayCategoryId == null
            afterEmptied.configured == false
        }
    }
)
