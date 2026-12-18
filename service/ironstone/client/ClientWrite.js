// A client operation has already checked its target and supplied the writer's inputs. Match the
// adjacent services and the specific mutation. A writer called independently is never sufficient.
function allowed(artifactName, authzActionEnumId) {
    const stack = Array.from(ec.artifactExecution.getStack())
    if (authzActionEnumId === "AUTHZA_VIEW") {
        // An update rule reads the prior value of this same entity, before applying the change.
        const parent = stack.find(frame => frame.typeEnumId === "AT_ENTITY")
        if (parent?.name !== artifactName || !["update", "AUTHZA_UPDATE"].includes(parent.actionEnumId)) return false
    }
    const calls = stack.filter(frame => frame.typeEnumId === "AT_SERVICE").map(frame => frame.name)
    const nested = (operation, writer) => {
        const at = calls.indexOf(writer)
        return at >= 0 && calls[at + 1] === "ironstone.client.ClientServices." + operation
    }
    const create = authzActionEnumId === "AUTHZA_CREATE"
    const update = authzActionEnumId === "AUTHZA_UPDATE" || authzActionEnumId === "AUTHZA_VIEW"
    const communication = "mantle.party.CommunicationServices."
    const message = writer => nested("send#ChatterMessage", communication + writer) || nested("reply#ChatterMessage", communication + writer)
    const files = "ironstone.client.ClientServices.store#ClientRequestFiles"
    const approval = "mantle.work.ProjectServices.approve#MilestoneApproval"
    const gate = nested("decide#ClientGate", approval) || nested("decide#ClientGate", "mantle.work.ProjectServices.refuse#MilestoneApproval")
    return ((create && ["mantle.request.Request", "mantle.request.RequestParty"].includes(artifactName) &&
            nested("raise#ClientRequest", "mantle.request.RequestServices.create#Request")) ||
        (update && artifactName === "mantle.request.Request" && nested("cancel#ClientRequest", "mantle.request.RequestServices.update#Request")) ||
        (create && artifactName === "mantle.record.RecordContent" &&
            (nested("raise#ClientRequest", files) || nested("upload#ClientRequestFile", files))) ||
        (create && ["mantle.party.communication.CommunicationEvent", "mantle.party.communication.CommunicationEventParty"].includes(artifactName) &&
            message("create#Message")) ||
        (create && ["mantle.work.effort.WorkEffortCommEvent", "mantle.request.RequestCommEvent"].includes(artifactName) &&
            message("link#CommunicationEventRecord")) ||
        (gate && create && artifactName === "mantle.approval.ApprovalDecision") ||
        (gate && update && ["mantle.approval.Approval", "mantle.approval.ApprovalStep"].includes(artifactName)) ||
        (update && artifactName === "mantle.work.effort.WorkEffort" && nested("decide#ClientGate", approval)))
}

// Entity authorization receives no parameters. An empty filter matches only for the old-row read.
// A nonempty filter skips this grant on every ordinary read, leaving its own authorization in force.
function beforeUpdate(entity) {
    return allowed(entity, "AUTHZA_VIEW") ? {} : {requiresClientUpdate: true}
}
// The client's visible messages are collected when the screen opens. While filing the message
// this client just sent, include only its generated id in addition to that list. The audience,
// case and target-record checks in link#CommunicationEventRecord still apply.
function linkMessage(communicationEventId, recordEntityName, recordId, recordUrl) {
    const ctx = ec.user.context
    const previous = ctx.clientFileEventIds
    try {
        ctx.clientFileEventIds = [...Array.from(previous || []), communicationEventId]
        ec.service.sync().name("mantle.party.CommunicationServices.link#CommunicationEventRecord")
            .parameters({communicationEventId, recordEntityName, recordId, notifyFollowers: true, recordUrl}).call()
    } finally {
        if (previous) ctx.clientFileEventIds = previous
        else delete ctx.clientFileEventIds
    }
}
;({allowed, beforeUpdate, linkMessage})
