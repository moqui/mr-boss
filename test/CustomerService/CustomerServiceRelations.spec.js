// Customer Service merge and split (impl-customer-service P8; the merge, split, follow-up and closing rules are Mantle's, tested
// in mr-mantle test/request/SupportRelations): CaseDetail's actions by capability (Merge cases for the service manager, Split
// for a case editor), the queues offered for a part of a case and the types each takes, the one render (qvt) of MergeCases with the
// kept case and a duplicate previewed, and of SplitCase with its messages and a file offered, and a cancelled case's page (the
// follow-up window, and the lineage of a follow-up that went to another team's queue: a case and follow-up of this spec's own).
// The demo cases stay as they are: the acceptance CustomerServiceRelationsWalk merges and splits.
// Run: ./moq test mr-boss --spec CustomerServiceRelations
const lib = ec.resource.script("component://mr-boss/test/CustomerService/CustomerServiceSpecLib.js")
const {ids, users, asUser, system, invoke} = lib
const one = (entity, conditions) => ec.entity.find(entity).condition(conditions).disableAuthz().one()

spec({
    cleanupSpec() {
        ec.message.clearErrors()
        login("john.doe")
        ec.artifactExecution.enableAuthz()
    }
})

feature("CaseDetail offers merge to the service manager and split to a case editor", {
    when() {
        const detail = user =>
            asUser(user, () =>
                invoke("ironstone.customerservice.CaseServices.get#CaseDetail", {
                    appRoot: "CustomerService",
                    requestId: ids.filtersCaseId
                })
            ).detail
        return {manager: detail(users.manager), agent: detail(users.agent)}
    },
    then({manager, agent}) {
        manager.canMerge == true
        manager.canSplit == true
        manager.lineage.actionable == true
        agent.canMerge == false
        agent.canSplit == true
        agent.canFollowUp == false
    }
})

feature("a part of a case is offered every queue of the case's organization, a whole case the queues the agent works", {
    when() {
        const choices = parameters =>
            asUser(users.agent, () =>
                invoke("ironstone.customerservice.AccessServices.get#Choices", {appRoot: "CustomerService", ...parameters})
            ).options.map(option => option.value)
        const organizationPartyId = one("mantle.request.Request", {requestId: ids.filtersCaseId}).organizationPartyId
        const queues = ec.resource.script("component://mr-mantle/service/mantle/request/QueueAccess.js").currentQueues()
        return {
            ofPart: choices({choice: "handoverQueues", organizationPartyId}),
            privacyTypes: choices({choice: "caseTypes", organizationPartyId, queueId: ids.privacyQueueId}),
            supportTypes: choices({choice: "caseTypes", organizationPartyId, queueId: ids.supportQueueId}),
            ofCase: choices({choice: "queues", organizationPartyId}),
            all: queues
                .map(queue => one("mantle.request.RequestCategory", {requestCategoryId: queue.requestCategoryId}))
                .filter(category => category.ownerPartyId === organizationPartyId)
                .map(category => category.requestCategoryId)
        }
    },
    then({ofPart, privacyTypes, supportTypes, ofCase, all}) {
        privacyTypes.join(" ") == "RqtPrivacy"
        supportTypes.includes("RqtSupport")
        ofPart.slice().sort().join(" ") == all.slice().sort().join(" ")
        ofCase.length < ofPart.length
        ofCase.every(id => ofPart.includes(id))
    }
})

feature("MergeCases previews the kept case and its duplicate; SplitCase offers the case's messages (qvt)", {
    when() {
        const merge = asUser(users.manager, () =>
            lib.page("Cases/MergeCases", {requestId: ids.thermostatCaseId, sourceRequestIds: ids.filtersCaseId})
        )
        const {recordContentId} = system(() =>
            invoke("create#mantle.record.RecordContent", {
                recordEntityName: "mantle.request.Request",
                recordId: ids.thermostatCaseId,
                description: "Relations spec photo",
                fromDate: ec.user.nowTimestamp
            })
        )
        const split = asUser(users.agent, () => lib.page("Cases/SplitCase", {requestId: ids.thermostatCaseId}))
        system(() => invoke("delete#mantle.record.RecordContent", {recordContentId}))
        return {merge, split}
    },
    then({merge, split}) {
        merge.status == 200
        merge.errors.length == 0
        merge.output.includes("The case to keep and its duplicates")
        merge.output.includes("What the merge does")
        merge.output.includes(ids.filtersCaseId)
        merge.output.includes("Merge 1 case(s)")
        split.status == 200
        split.errors.length == 0
        split.output.includes("What the new case takes")
        split.output.includes("Customer-visible")
        split.output.includes("Make the new case")
        split.output.includes("Relations spec photo")
        split.output.includes("may not be able to open the files you choose")
    }
})

feature("a follow-up of a cancelled case goes to another team's queue, and the page stays on the case and says so (qvt)", {
    when() {
        const {requestId} = asUser(users.agent, () => {
            const made = invoke("mantle.request.SupportCaseServices.create#Case", {
                organizationPartyId: ids.organizationId,
                customerPartyId: ids.customerId,
                requestTypeEnumId: "RqtSupport",
                requestCategoryId: ids.supportQueueId,
                assigneePartyId: ec.user.userAccount.partyId,
                requestName: "Relations spec: asked by mistake"
            })
            invoke("mantle.request.SupportCaseServices.transition#Case", {
                requestId: made.requestId,
                toStatusId: "ReqCancelled",
                resolutionEnumId: "RrRejected",
                reason: "Asked by mistake"
            })
            return made
        }, false)
        const followUp = asUser(users.agent, () => {
            const result = lib.page("Cases/CaseDetail/followUpCase", {
                requestId,
                requestCategoryId: ids.privacyQueueId,
                requestTypeEnumId: "RqtPrivacy"
            })
            return {...result, said: Array.from(ec.message.messages || []).join(" | ")}
        })
        const relation = one("mantle.request.support.CaseRelation", {fromRequestId: requestId})
        const page = asUser(users.agent, () => lib.page("Cases/CaseDetail", {requestId, tab: "overview"}))
        return {followUp, relation, page}
    },
    then({followUp, relation, page}) {
        followUp.errors.length == 0
        followUp.said.includes("Case " + relation.toRequestId + " went to the queue Privacy")
        page.status == 200
        page.errors.length == 0
        page.output.includes("asked by mistake")
        page.output.includes("Open a follow-up case")
        page.output.includes("Choose one when the queue does not take it")
        page.output.includes("In the queue Privacy")
        page.output.includes(relation.toRequestId)
    }
})
