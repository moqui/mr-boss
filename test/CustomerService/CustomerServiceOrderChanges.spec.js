// Customer Service order changes (impl-customer-service P10): OrderChangeDetail's one qvt render of an approved proposal for
// the order desk (its state, the impact with the line's reserved quantity, the decision and Apply as the one primary action)
// and OrderChanges' one qvt render listing it; an approved order's record offering a proposal in place of an edit, and an agent's
// and the desk's proposals asked to be applied at once waiting for a decision the desk may not make; the order desk taking and editing its organization's order with
// its own grants, with every read of Sales as closed to it as to the agent, who only proposes. The rules are Mantle's OrderChanges
// and SalesOrderEdits specs; the access rule is CustomerServiceRecordAccess's; the usable-when is the acceptance
// CustomerServiceOrderChangesWalk. The proposals are the spec's own, removed at the end.
// Run: ./moq test mr-boss --spec CustomerServiceOrderChanges
const lib = ec.resource.script("component://mr-boss/test/CustomerService/CustomerServiceSpecLib.js")
const {ids, users, asUser, invoke} = lib
const orders = "ironstone.customerservice.OrderServices."
const sales = "mantle.order.SalesOrderServices."

spec({
    cleanupSpec() {
        ec.message.clearErrors()
        login("john.doe")
        ec.artifactExecution.enableAuthz()
    }
})

feature("an approved order takes a proposal, not an edit; an agent's and the desk's wait for another person's decision", {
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
        const requestIds = []
        const propose = (user, lineQuantity) => {
            const proposed = asUser(
                user,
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
                            lines: [{orderItemSeqId: "01", quantity: lineQuantity}]
                        })
                        .call(),
                false
            )
            if (proposed.requestId) requestIds.push(proposed.requestId)
            return proposed
        }
        try {
            const proposed = propose(users.agent, 1)
            const after = record(users.agent)
            const alerts = asUser(users.agent, () =>
                lib.system(() =>
                    lib.invoke("ironstone.shared.OrderPageServices.get#OrderPage", {
                        orderId: ids.pickOrderId,
                        appRoot: "CustomerService"
                    })
                )
            ).alerts
            lib.removeOrderChange(requestIds.pop())
            const deskProposed = propose(users.orderDesk, 1)
            const deskDecides = asUser(
                users.orderDesk,
                () =>
                    lib.refusal("mantle.order.OrderChangeServices.decide#OrderChange", {
                        requestId: deskProposed.requestId,
                        sourceRevision: deskProposed.sourceRevision
                    }),
                false
            )
            return {desk, agent, edited, proposed, after, alerts, deskProposed, deskDecides}
        } finally {
            requestIds.forEach(lib.removeOrderChange)
        }
    },
    then(r) {
        r.desk.can.edit.shown == true
        r.desk.can.edit.allowed == false
        r.desk.can.edit.reason.includes("propose")
        r.desk.parts[0].lines[0].can.edit.allowed == false
        r.edited.includes("ORDER_APPROVED")
        r.desk.can.proposeChange.allowed == true
        r.desk.can.proposeChange.kinds.every(kind => !kind.oneStep)
        r.desk.can.resendConfirmation.shown == true
        r.desk.can.newCase.allowed == true
        r.desk.can.approve.shown == false
        r.agent.can.edit.shown == false
        r.agent.can.proposeChange.allowed == true
        r.agent.can.proposeChange.kinds.some(kind => kind.value == "OckCancel" && !kind.oneStep)
        r.proposed.outcome == "waiting"
        r.proposed.reason != ""
        r.after.changes.some(change => change.requestId == r.proposed.requestId)
        // the change waits, which the page says above the order with a link to it
        r.alerts.some(row => row.key == "change" && row.url?.includes("requestId=" + r.proposed.requestId))
        r.after.order.orderRevision == r.agent.order.orderRevision
        r.deskProposed.outcome == "waiting"
        r.deskDecides.includes("PERMISSION_DENIED")
    }
})

// The order desk's reach (Mantle's SalesAccess.js deskScope; its rules are Mantle's SalesOrderEdits), with artifact authorization
// on, so by the groups' own grants. What Sales answers the desk is what it answers the agent, who does not hold SALES_ORDER_EDIT.
feature(
    "the order desk takes, edits and cancels an order of its organization and reads nothing of Sales; the agent only proposes",
    {
        when() {
            const revisionOf = orderId =>
                Number(
                    ec.entity.find("mantle.order.OrderHeader").condition("orderId", orderId).disableAuthz().one().orderRevision
                )
            const edit = (user, service, orderId, parameters) =>
                asUser(user, () =>
                    lib.refusal(sales + service, Object.assign({orderId, orderRevision: revisionOf(orderId)}, parameters))
                )
            const record = (user, orderId) => asUser(user, () => invoke(orders + "get#OrderRecord", {orderId}))
            const orderId = asUser(users.orderDesk, () =>
                invoke(sales + "create#SalesOrder", {
                    organizationPartyId: ids.organizationId,
                    customerPartyId: ids.companyCustomerId,
                    orderName: "Order desk filters"
                })
            ).orderId
            const line = {
                productId: ids.filterProductId,
                quantity: 2,
                unitAmount: 14,
                overrideReason: "Agreed on the phone"
            }
            const added = edit(users.orderDesk, "store#SalesOrderLine", orderId, line)
            const placed = edit(users.orderDesk, "place#SalesOrder", orderId)
            const terms = {settlementTermId: "Net30", otherPartyOrderId: "JD-PO-77"}
            const changed = edit(users.orderDesk, "update#SalesOrder", orderId, terms)
            const desk = record(users.orderDesk, orderId)
            const agentEdit = edit(users.agent, "store#SalesOrderLine", orderId, line)
            const otherEdit = edit(users.orderDesk, "update#SalesOrder", ids.otherOrderId, terms)
            const agent = record(users.agent, orderId)
            const reader = record(users.read, orderId)
            const services = record(users.services, orderId)
            // the desk's order as Sales' record, and Sales' lists, counts, choices, search and links
            const salesReads = [
                ["mantle.order.OrderRecordServices.get#OrderRecord", {orderId}],
                [sales + "get#SalesOrder", {orderId}],
                [sales + "get#SalesWorkSummary", {}],
                ["mantle.sales.SalesWorkspaceServices.find#SalesOrders", {}],
                ["mantle.sales.SalesWorkspaceServices.find#Accounts", {}],
                ["mantle.sales.SalesWorkspaceServices.get#SalesHome", {}],
                ["mantle.sales.SalesWorkspaceServices.get#SalesReports", {}],
                ["mantle.order.SalesQuoteServices.find#Quotes", {}],
                ["mantle.sales.OpportunityServices.find#Opportunities", {}],
                ["mantle.sales.ForecastServices.get#Forecast", {}],
                ["ironstone.sales.ContextServices.get#SharedContext", {}],
                ["ironstone.sales.ContextServices.search#Records", {text: orderId}],
                ["ironstone.sales.ContextServices.get#Choices", {choice: "facilities", organizationPartyId: ids.organizationId}]
            ]
            const answers = user =>
                asUser(
                    user,
                    () =>
                        salesReads.map(([service, parameters]) => {
                            try {
                                return service + " " + JSON.stringify(invoke(service, parameters))
                            } catch (error) {
                                return service + " " + error.message
                            } finally {
                                ec.message.clearErrors()
                            }
                        }),
                    false
                )
            const deskSales = answers(users.orderDesk)
            const agentSales = answers(users.agent)
            // a copy: a draft the desk edits, with no representative of its own; not for the agent, nor of another organization's order
            const copy = asUser(users.orderDesk, () => invoke(sales + "clone#SalesOrder", {orderId})).orderId
            const representatives = orderId =>
                Array.from(
                    ec.entity
                        .find("mantle.order.OrderPartParty")
                        .condition({orderId, roleTypeId: "SalesRepresentative"})
                        .disableAuthz()
                        .list()
                ).map(row => row.partyId)
            const copied = {desk: record(users.orderDesk, copy), owners: representatives(copy)}
            // a copy of an order with a representative stays theirs
            const authzWas = ec.artifactExecution.disableAuthz()
            ec.entity
                .makeValue("mantle.order.OrderPartParty")
                .setAll({orderId: copy, orderPartSeqId: "01", partyId: ids.customerId, roleTypeId: "SalesRepresentative"})
                .create()
            if (!authzWas) ec.artifactExecution.enableAuthz()
            Object.assign(copied, {
                kept: representatives(asUser(users.orderDesk, () => invoke(sales + "clone#SalesOrder", {orderId: copy})).orderId),
                byAgent: asUser(users.agent, () => lib.refusal(sales + "clone#SalesOrder", {orderId})),
                other: asUser(users.orderDesk, () => lib.refusal(sales + "clone#SalesOrder", {orderId: ids.otherOrderId}))
            })
            // the form of a new order: its choices are of the desk's own organization and customers
            const choice = (name, parameters) =>
                asUser(users.orderDesk, () =>
                    Array.from(
                        invoke("ironstone.customerservice.AccessServices.get#Choices", {choice: name, ...parameters}).options
                    ).map(row => row.value)
                )
            const choices = {
                byEmail: choice("accounts", {term: "joe@public.com"}),
                other: choice("accounts", {term: "BOSS_CS_CUST_OTHER"}),
                otherContacts: choice("dealContacts", {accountPartyId: "BOSS_CS_CUST_OTHER"}),
                stores: choice("stores", {organizationPartyId: ids.organizationId}),
                otherStores: choice("stores", {organizationPartyId: ids.otherOrganizationId}),
                currencies: choice("currencies", {term: "USD"})
            }
            const cancelled = edit(users.orderDesk, "cancel#SalesOrder", orderId, {reason: "Entered twice"})
            const after = record(users.orderDesk, orderId)
            const detail = asUser(users.orderDesk, () => invoke(orders + "get#OrderDetail", {orderId}).detail)
            return {
                orderId,
                added,
                placed,
                changed,
                desk,
                agentEdit,
                otherEdit,
                agent,
                reader,
                services,
                deskSales,
                agentSales,
                copied,
                choices,
                cancelled,
                after,
                detail
            }
        },
        then(r) {
            r.added == ""
            r.placed == ""
            r.changed == ""
            r.desk.orderFound == true
            r.desk.order.statusId == "OrderPlaced"
            r.desk.can.edit.allowed == true
            r.desk.parts[0].lines[0].quantityText == "2"
            r.desk.parts[0].termText != ""
            r.desk.order.customerUrl.includes("/qapps/CustomerService/")
            r.desk.invoiceAmountsShown == false
            // the agent sees the order, changes nothing and may propose; another organization's desk and agent find no order
            r.agentEdit.includes("RECORD_UNAVAILABLE") ||
                r.agentEdit.includes("PERMISSION_DENIED") ||
                r.agentEdit.includes("not authorized")
            r.otherEdit.includes("RECORD_UNAVAILABLE")
            r.desk.can.clone.allowed == true && r.agent.can.clone.shown == false
            r.copied.desk.order.statusId == "OrderOpen" && r.copied.desk.can.edit.allowed == true
            r.copied.desk.parts[0].lines[0].quantityText == "2"
            r.copied.owners == [] && r.copied.kept == [ids.customerId]
            r.copied.byAgent != ""
            r.copied.other.includes("RECORD_UNAVAILABLE")
            r.choices.byEmail.includes(ids.customerId)
            r.choices.other == [] && r.choices.otherContacts == [] && r.choices.otherStores == []
            r.choices.stores.length > 0
            r.choices.currencies == ["USD"]
            r.agent.can.edit.allowed == false
            r.agent.parts[0].lines[0].can.edit.allowed == false
            r.agent.can.proposeChange.allowed == true
            r.agent.payments == []
            r.agent.amountsShown == true
            // who changed a price and why is for who may change it
            r.desk.parts[0].lines[0].priceReason == "Agreed on the phone"
            r.desk.parts[0].lines[0].priceSourceText == "Entered price"
            r.desk.parts[0].lines[0].calculatedText != ""
            r.agent.parts[0].lines[0].priceSourceText == ""
            r.agent.parts[0].lines[0].calculatedText == ""
            r.agent.parts[0].lines[0].unitText.includes("14.00")
            r.agent.parts[0].lines[0].priceReason == ""
            r.agent.parts[0].lines[0].priceByName == ""
            r.agent.history.every(row => row.userName == "" && row.reason == "" && row.fieldName != "unitAmount")
            r.reader.amountsShown == false
            !JSON.stringify(r.reader).includes("28.00")
            r.reader.can.proposeChange.allowed == false
            r.services.orderFound == false
            r.services.order == null
            r.deskSales == r.agentSales
            r.deskSales.every(text => !text.includes("Order desk filters"))
            r.cancelled == ""
            r.after.order.statusId == "OrderCancelled"
            r.detail.itemRows[0].cancelledText == "2"
            r.detail.itemRows[0].amountText == "$0.00"
        }
    }
)

feature(
    "who does not see an order's amounts does not open the file of a change of prices, and no form offers a promotion's line",
    {
        when() {
            const orderId = ids.pickOrderId
            const change = lib.orderChange(users.agent, {
                orderId,
                orderChangeKindEnumId: "OckPrice",
                reason: "Screen spec: a new price",
                lines: [{orderItemSeqId: "01", proposedUnitAmount: 9}]
            })
            const remove = (entity, conditions) => lib.system(() => ec.entity.find(entity).condition(conditions).deleteAll())
            const fileName = "OrderChange-" + change.requestId + ".pdf"
            const file = {orderId, orderContentTypeEnumId: "OctOrderChangeApplied"}
            const contentLocation =
                "dbresource://mantle/content/order-change/" + orderId + "/" + change.requestId + "/" + fileName
            // the order's confirmation and an issued quote say its prices too
            const priced = ["OctOrderConfirmation", "OctSalesQuoteIssued"]
            const promotion = {orderId, orderItemSeqId: "90"}
            // a reader of the orders who may also ask for a change, and so reads the changes
            const userGroupId = "CSOC_REQUEST"
            const membership = {userGroupId, userId: "BOSS_CS_READ"}
            try {
                lib.system(() => {
                    invoke("create#moqui.security.UserGroup", {userGroupId})
                    const permission = {userGroupId, userPermissionId: "ORDER_CHANGE_REQUEST", fromDate: 0}
                    invoke("create#moqui.security.UserGroupPermission", permission)
                    invoke("create#moqui.security.UserGroupMember", {...membership, fromDate: 0})
                    ec.resource.getLocationReference(contentLocation).putText("Spec")
                    invoke("create#mantle.order.OrderContent", {...file, contentLocation, contentDate: ec.user.nowTimestamp})
                    for (const orderContentTypeEnumId of priced)
                        invoke("create#mantle.order.OrderContent", {
                            ...{orderId, orderContentTypeEnumId, contentDate: ec.user.nowTimestamp},
                            contentLocation: contentLocation.replace(fileName, orderContentTypeEnumId + ".pdf")
                        })
                    invoke("create#mantle.order.OrderItem", {
                        ...{...promotion, orderPartSeqId: "01", productId: ids.filterProductId, isPromo: "Y"},
                        ...{itemTypeEnumId: "ItemPromoDiscount", quantity: 1, unitAmount: 0}
                    })
                })
                const opened = user =>
                    asUser(user, () => lib.page("Orders/OrderChangeDetail/appliedFile", {requestId: change.requestId}))
                // the files box asks this for its screen, whose access it has
            const listed = user =>
                asUser(user, () =>
                    lib.system(() =>
                        invoke("ironstone.shared.RecordFilesServices.get#RecordFiles", {
                            recordEntityName: "mantle.order.OrderHeader",
                            recordId: orderId
                        })
                    )
                ).fileList.filter(row => [fileName, ...priced.map(type => type + ".pdf")].includes(row.fileName || row.name)).length
            const offered = asUser(users.agent, () =>
                    invoke("ironstone.customerservice.AccessServices.get#Choices", {choice: "orderLines", orderId})
                ).options.map(row => row.value)
                return {
                    saved: change.error,
                    reader: opened(users.read).errors.join(" "),
                    agent: opened(users.agent).errors.join(" "),
                    listed: [listed(users.read), listed(users.agent)].join(" "),
                    offered
                }
            } finally {
                // a file of this type is kept from every person: the system takes the spec's away
            ec.user.logoutUser()
            remove("mantle.order.OrderContent", file)
            for (const type of priced)
                remove("mantle.order.OrderContent", {
                    ...{orderId, orderContentTypeEnumId: type},
                    contentLocation: contentLocation.replace(fileName, type + ".pdf")
                })
            login("john.doe")
                remove("mantle.order.OrderItem", promotion)
                remove("moqui.security.UserGroupMember", membership)
                lib.removeOrderChange(change.requestId)
            }
        },
        then({saved, reader, agent, listed, offered}) {
            saved == ""
            reader.includes("Prices are withheld")
            agent == ""
            listed == "0 3"
            offered.includes("01") && !offered.includes("90")
        }
    }
)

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
