// Send lines to another address and Move lines to another part, in the menu of a part of the sales order page (OrderDetail/MoveLines,
// OrderDialogs.js), in Sales by a rep and by the approver, who may not. The rules are Mantle's SalesOrderMoves.
// Run: ./moq test mr-boss --spec OrderMoveLines
const {users, asUser, invoke, system, page} = ec.resource.script("component://mr-boss/test/Sales/SalesSpecLib.js")
const {S, one, revisionOf, repOrder, post, product, open, endAddresses} = ec.resource.script(
    "component://mr-boss/test/Shared/OrderDialogsSpecLib.js"
)
const capture = ec.factory.getTool("MailCapture")

spec({
    setupSpec() {
        capture.enable()
    },
    cleanupSpec() {
        endAddresses()
        capture.reset()
    }
})

feature("a rep sends a line of a part to another address and moves it back, and the approver may not", {
    when() {
        const orderId = repOrder("Move lines spec order")
        const shown = (user = users.rep) =>
            asUser(user, () =>
                system(() => invoke("ironstone.shared.OrderPageServices.get#OrderPage", {orderId, appRoot: "Sales"}))
            )
        const menus = (user = users.rep) =>
            shown(user).parts.map(
                part => [part.menu.send && "send", part.menu.move && "move"].filter(Boolean).join(" ") || "none"
            )
        const oneLine = menus()
        asUser(users.rep, () =>
            system(() => {
                const line = {orderRevision: revisionOf(orderId), productId: product, quantity: 2, itemDescription: "Second"}
                invoke(S + "store#SalesOrderLine", Object.assign({orderId}, line))
                // authorized for less than the order comes to, so it stays as it is
                const {paymentId} = invoke(S + "add#SalesOrderPayment", {
                    orderId,
                    orderRevision: revisionOf(orderId),
                    paymentInstrumentEnumId: "PiPersonalCheck"
                })
                const {lastUpdatedStamp} = one("mantle.account.payment.Payment", {paymentId})
                invoke("update#mantle.account.payment.Payment", {
                    paymentId,
                    amount: 1,
                    statusId: "PmntAuthorized",
                    lastUpdatedStamp
                })
            })
        )
        const before = {menus: menus(), approver: menus(users.approver)}
        const dialog = open("MoveLines", {orderId})
        const refused = open("MoveLines", {orderId}, users.approver).refusedText
        const noPart = open("MoveLines", {orderId, to: "part"}).refusedText
        const screen = asUser(users.rep, () => page("Orders/OrderDetail/MoveLines", {orderId, lastStandalone: "true"}))
        const second = dialog.lineOptions.find(row => row.label.startsWith("Second"))
        const send = (values, user) => post("MoveLines/saveMove", Object.assign({}, dialog.values, values), user)
        const typed = {
            lineIds: second?.value,
            postalContactMechId: dialog.newAddress,
            address1: "77 Second Street",
            city: "Portland",
            postalCode: "97201",
            countryGeoId: "USA"
        }
        const refusals = [
            send({lineIds: ""}),
            send({lineIds: second?.value, postalContactMechId: ""}),
            send(Object.assign({}, typed, {city: ""})),
            send(Object.assign({}, typed, {shipBeforeDate: "soon"})),
            send(typed, users.approver)
        ].map(row => row.errors)
        const sent = send(typed)
        const stale = send(typed).errors
        const split = {menus: menus(), parts: shown().parts.map(part => [part.shipTo.text, part.lines.length].join(" "))}
        const back = open("MoveLines", {orderId, orderPartSeqId: "02", to: "part"})
        const moved = post(
            "MoveLines/saveMove",
            Object.assign({}, back.values, {lineIds: back.lineOptions.map(row => row.value)})
        )
        return {
            oneLine,
            before,
            refused,
            noPart,
            screen,
            refusals,
            sent,
            stale,
            split,
            backParts: back.partOptions.length,
            moved,
            after: shown()
                .parts.map(part => part.lines.length)
                .join(" ")
        }
    },
    then({oneLine, before, refused, noPart, screen, refusals, sent, stale, split, backParts, moved, after}) {
        oneLine.join() == "none"
        before.menus.join() == "send"
        before.approver.join() == "none"
        refused == "You may not change this order"
        noPart == "The order has no other part that takes a line now"
        screen.output.includes("Second · 2")
        screen.output.includes("Another address")
        !screen.output.includes("Move to")
        refusals[0] == "Choose the lines to move"
        refusals[1] == "Choose where they ship to"
        refusals[2] == "Give the address and city"
        refusals[3] == "Ship by: soon is not a date"
        refusals[4].includes("not authorized")
        !sent.errors
        sent.said.startsWith("Lines moved")
        sent.said.includes("The order's total was")
        sent.said.includes("Part 02 still needs a payment of")
        stale.startsWith("Not saved: someone changed this order")
        split.menus.join() == "move,move"
        split.parts.length == 2
        split.parts[1].includes("77 Second Street")
        backParts == 1
        !moved.errors
        moved.said.includes("Part 02 has no line left and is closed")
        after == "2"
    }
})
