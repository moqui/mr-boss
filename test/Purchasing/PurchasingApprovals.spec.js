// Purchasing's approvals (impl-purchasing P4; design-purchasing §12 ApprovalPolicies, §6 Approvals): ApprovalPolicies in its
// one render (html: Retail's demo steps by band and the preview of an amount over the first band, two steps with who may
// take each), and the Today source of the approvals waiting for a purchase approver and none for a buyer. The rules (the
// policies, steps, decisions, budget and supplier onboarding) are Mantle's (mr-mantle test/order/PurchaseApprovals); the
// access cases are PurchasingRecordAccess's; the usable-when walk is the acceptance PurchasingApprovalsWalk. And which approval
// of an order is offered to whom.
// Run: ./moq test mr-boss --spec PurchasingApprovals
const lib = ec.resource.script("component://mr-boss/test/Purchasing/PurchasingSpecLib.js")
const {ids, users, asUser, invoke} = lib
const P = "mantle.order.PurchaseServices."
const state = {}
const CATEGORIES = ["SPEC_PUR_CAT_A", "SPEC_PUR_CAT_B"]
// decides purchase approvals, but may not approve a purchase order
const CHECKER = "SPEC_PUR_CHECK"
const placedOrder = orderName =>
    asUser(
        users.buyer,
        () => {
            const orderId = invoke(P + "create#PurchaseOrder", {
                organizationPartyId: ids.organizationId,
                vendorPartyId: ids.sharedSupplierId,
                orderName
            }).orderId
            invoke(P + "store#PurchaseOrderItem", {orderId, productId: "DEMO_1_1", quantity: 1})
            invoke(P + "place#PurchaseOrder", {orderId})
            return orderId
        },
        false
    )

spec({
    setupSpec() {
        // a placed order of Retail's from Ziddleman, waiting for a purchase approver
        state.orderId = placedOrder("Approvals spec order")
        lib.system(() => {
            const make = (entity, values) => ec.entity.makeValue(entity).setAll(values).create()
            const {userId} = ec.entity.find("moqui.security.UserAccount").condition("username", users.buyMatch).one()
            const fromDate = "2000-01-01T00:00:00Z"
            make("moqui.security.UserGroup", {userGroupId: CHECKER, description: "Purchase approvals spec"})
            make("moqui.security.UserGroupPermission", {userGroupId: CHECKER, userPermissionId: "PURCHASE_APPROVE", fromDate})
            make("moqui.security.UserGroupMember", {userGroupId: CHECKER, userId, fromDate})
        })
    },
    cleanupSpec() {
        ec.message.clearErrors()
        login("john.doe")
        lib.system(() => {
            for (const entity of ["UserGroupMember", "UserGroupPermission", "UserGroup"])
                ec.entity.find("moqui.security." + entity).condition("userGroupId", CHECKER).deleteAll()
        })
        ec.artifactExecution.enableAuthz()
    }
})

feature("ApprovalPolicies lists Retail's steps by band and previews an amount over the first band in two steps", {
    when() {
        return asUser(users.admin, () =>
            lib.page(
                "Settings/ApprovalPolicies",
                {organizationPartyId: ids.organizationId, previewAmount: "6000", previewCurrencyUomId: "USD"},
                "html"
            )
        )
    },
    then({status, errors, output}) {
        status == 200
        errors == []
        output.includes("Approval steps · 3")
        output.includes("Up to $5,000: a purchase approver")
        output.includes("Another approver than the earlier steps")
        output.includes("New step")
        output.includes(": 2 steps")
        output.includes("Purchasing Administrator")
    }
})

feature("Today lists the approval waiting for a purchase approver, opening its order, and none for a buyer", {
    when() {
        const today = user =>
            asUser(user, () => Array.from(invoke("ironstone.purchasing.ApprovalServices.get#TodayItems", {}).items || []))
        return {approver: today(users.approve), buyer: today(users.buyer)}
    },
    then({approver, buyer}) {
        approver.some(item => item.url == "/qapps/Purchasing/Orders/OrderDetail?orderId=" + state.orderId)
        buyer.length == 0
    }
})

feature("the last approval of a placed order is offered to who may also approve orders, and that of a changed revision to who decides", {
    when() {
        const {orderId} = state
        const detail = user =>
            asUser(user, () => {
                const {purchaseOrder: po} = invoke("ironstone.purchasing.OrderServices.get#OrderDetail", {appRoot: "Purchasing", orderId})
                return {approve: po.actions.approve, refuse: po.actions.refuse, last: po.lastApprovalText, revision: po.orderRevision}
            })
        const decide = user =>
            asUser(
                user,
                () => lib.refusal(P + "decide#PurchaseApproval", {orderId, orderRevision: detail(user).revision, decision: "approve"}),
                false
            )
        const placed = {checker: detail(users.buyMatch), approver: detail(users.approve), decided: decide(users.approve)}
        asUser(
            users.buyer,
            () => {
                const change = (name, values) =>
                    invoke(`mantle.order.OrderServices.${name}#PurchaseRevision`, Object.assign({orderId, reason: "More of it"}, values))
                change("start", {})
                change("apply", {itemChanges: [{orderItemSeqId: "01", quantity: 2}]})
            },
            false
        )
        const revised = {checker: detail(users.buyMatch), decided: decide(users.buyMatch)}
        return {placed, revised, statusId: ec.entity.find("mantle.order.OrderHeader").condition("orderId", orderId).disableAuthz().one().statusId}
    },
    then({placed, revised, statusId}) {
        !placed.checker.approve && placed.checker.refuse && placed.checker.last != ""
        placed.approver.approve && placed.approver.last == "" && placed.decided == ""
        revised.checker.approve && revised.checker.refuse && revised.checker.last == ""
        revised.decided == "" && statusId == "OrderApproved"
    }
})

feature("one approval that takes every step of a sequence is the last one, and is offered to who may also approve orders", {
    when() {
        const {organizationId} = ids
        // a step for each of two categories the product is in, both first
        const rule = values =>
            asUser(
                users.admin,
                () =>
                    invoke(P + "store#PurchaseApprovalPolicy", {
                        organizationPartyId: organizationId,
                        sourceTypeEnumId: "PasOrder",
                        changeReason: "Spec",
                        ...values
                    }).approvalPolicyId,
                false
            )
        lib.system(() => {
            const make = (entity, values) => ec.entity.makeValue("mantle.product.category." + entity).setAll(values).create()
            for (const productCategoryId of CATEGORIES) {
                make("ProductCategory", {
                    productCategoryId,
                    categoryName: productCategoryId,
                    productCategoryTypeEnumId: "PctCatalog",
                    ownerPartyId: organizationId
                })
                make("ProductCategoryMember", {productCategoryId, productId: "DEMO_1_1", fromDate: "2000-01-01T00:00:00Z"})
            }
        })
        const policyIds = CATEGORIES.map(productCategoryId => rule({sequenceNum: 1, productCategoryId, description: productCategoryId}))
        const orderId = placedOrder("Two categories spec order")
        const offered = user =>
            asUser(user, () => {
                const {purchaseOrder: po} = invoke("ironstone.purchasing.OrderServices.get#OrderDetail", {appRoot: "Purchasing", orderId})
                return {approve: po.actions.approve, refuse: po.actions.refuse, last: po.lastApprovalText}
            })
        const shown = {checker: offered(users.buyMatch), approver: offered(users.approve)}
        for (const approvalPolicyId of policyIds) rule({approvalPolicyId, endPolicy: "Y"})
        return shown
    },
    then({checker, approver}) {
        !checker.approve && checker.refuse && checker.last != ""
        approver.approve && approver.last == ""
    }
})

feature("the notice of a refused approval opens what was asked for, of each kind, on a page that takes its id", {
    when() {
        const {linkTemplate} = ec.entity
            .find("moqui.security.user.NotificationTopic")
            .condition("topic", "PurchaseApprovalRefused")
            .disableAuthz()
            .one()
        const links = ["PasOrder", "PasAgreement", "PasRequest", "PasAward", "PasSupplier"].map(sourceKind => {
            const link = ec.resource.expandNoL10n(linkTemplate, "", {sourceKind, sourceId: "S 1", organizationPartyId: "O 1"})
            const [, path, query] = /^\/qapps\/Purchasing\/([^?]+)\?(.+)$/.exec(link) || []
            // the page's own file, or the one that its section mounts
            const [section, name] = String(path).split("/")
            const root = "component://mr-boss/screen/Purchasing/" + section
            const textOf = location => (ec.resource.getLocationReference(location).getExists() ? ec.resource.getLocationText(location, false) : "")
            const mounted = new RegExp(`<subscreens-item name="${name}"[^>]*location="([^"]+)"`).exec(textOf(root + ".xml"))
            const text = textOf(mounted ? mounted[1] : root + "/" + name + ".xml")
            const wrong = String(query)
                .split("&")
                .map(pair => pair.split("="))
                .filter(([name, value]) => !text.includes(`<parameter name="${name}"`) || !/^[SO]%201$/.test(value))
            return {link, wrong: !text || wrong.length > 0}
        })
        return {links}
    },
    then({links}) {
        links.filter(row => row.wrong).map(row => row.link) == []
    }
})
