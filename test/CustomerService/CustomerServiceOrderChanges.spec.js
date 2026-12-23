// Customer Service order changes (impl-customer-service P10): OrderChangeDetail's one qvt render of an approved proposal for
// the order desk (its state, the impact with the line's reserved quantity, the decision and Apply as the one primary action)
// and OrderChanges' one qvt render listing it; an approved order's record offering a proposal in place of an edit, and an agent's
// proposal asked to be applied at once waiting for its decision. The rules are Mantle's OrderChanges spec; the access rule is
// CustomerServiceRecordAccess's; the usable-when is the acceptance CustomerServiceOrderChangesWalk. The proposal is the spec's own,
// removed at the end.
// Run: ./moq test mr-boss --spec CustomerServiceOrderChanges
const lib = ec.resource.script("component://mr-boss/test/CustomerService/CustomerServiceSpecLib.js")
const {ids, users, asUser} = lib

spec({
    cleanupSpec() {
        ec.message.clearErrors()
        login("john.doe")
        ec.artifactExecution.enableAuthz()
    }
})

feature("an approved order takes a proposal, not an edit; an agent's proposal waits for its decision", {
    when() {
        const record = user =>
            asUser(user, () =>
                ec.service
                    .sync()
                    .name("ironstone.customerservice.OrderServices.get#OrderRecord")
                    .parameters({orderId: ids.pickOrderId})
                    .call()
            )
        const desk = record(users.orderDesk)
        const agent = record(users.agent)
        const parameters = {
            orderId: ids.pickOrderId,
            orderRevision: desk.order.orderRevision,
            orderItemSeqId: "01",
            quantity: 3
        }
        const edited = asUser(users.orderDesk, () =>
            lib.refusal("mantle.order.SalesOrderServices.store#SalesOrderLine", parameters)
        )
        let proposed = null
        try {
            proposed = asUser(
                users.agent,
                () =>
                    ec.service
                        .sync()
                        .name("mantle.order.OrderChangeServices.propose#OrderChange")
                        .parameters({
                            orderId: ids.pickOrderId,
                            orderChangeKindEnumId: "OckCancel",
                            expectedOrderRevision: agent.order.orderRevision,
                            applyNow: true,
                            reason: "Screen spec: one filter fewer",
                            lines: [{orderItemSeqId: "01", quantity: 1}]
                        })
                        .call(),
                false
            )
            return {desk, agent, edited, proposed, after: record(users.agent)}
        } finally {
            if (proposed?.requestId) lib.removeOrderChange(proposed.requestId)
        }
    },
    then(r) {
        r.desk.can.edit.shown == true
        r.desk.can.edit.allowed == false
        r.desk.can.edit.reason.includes("propose")
        r.desk.parts[0].lines[0].can.edit.allowed == false
        r.edited.includes("ORDER_APPROVED")
        r.desk.can.proposeChange.allowed == true
        r.agent.can.edit.shown == false
        r.agent.can.proposeChange.allowed == true
        r.agent.can.proposeChange.kinds.some(kind => kind.value == "OckCancel" && !kind.oneStep)
        r.proposed.outcome == "waiting"
        r.proposed.reason != ""
        r.after.changes.some(change => change.requestId == r.proposed.requestId)
        r.after.order.orderRevision == r.agent.order.orderRevision
    }
})

feature("OrderChangeDetail shows the order desk an approved proposal with its impact and Apply; OrderChanges lists it", {
    when() {
        const saved = lib.orderChange(users.agent, {
            orderId: ids.pickOrderId,
            orderChangeKindEnumId: "OckCancel",
            reason: "Screen spec: the customer needs one filter less",
            lines: [{orderItemSeqId: "01", quantity: 1}]
        })
        try {
            const decided = asUser(
                users.manager,
                () =>
                    lib.refusal("mantle.order.OrderChangeServices.decide#OrderChange", {
                        requestId: saved.requestId,
                        sourceRevision: saved.sourceRevision
                    }),
                false
            )
            const detail = asUser(users.orderDesk, () => lib.page("Orders/OrderChangeDetail", {requestId: saved.requestId}))
            const list = asUser(users.manager, () => lib.page("Orders/OrderChanges", {orderId: ids.pickOrderId}))
            return {saved, decided, detail, list}
        } finally {
            lib.removeOrderChange(saved.requestId)
        }
    },
    then({saved, decided, detail, list}) {
        saved.error == ""
        decided == ""
        detail.errors == []
        detail.output.includes("Order change " + saved.requestId)
        detail.output.includes("Approved")
        detail.output.includes("Screen spec: the customer needs one filter less")
        detail.output.includes("Apply")
        !detail.output.includes("Order change not available")
        list.errors == []
        list.output.includes(saved.requestId)
    }
})
