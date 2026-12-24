// The data of the client spec SalesNewCard (test/client/Sales), set on the --serve server before it: an order of the rep's with
// nothing paid. It has no store, so its cards go to the organization's one gateway that keeps cards, a test gateway.
// Run: ./moq test mr-boss --spec SalesClientFixtures
const {repOrder, one} = ec.resource.script("component://mr-boss/test/Shared/OrderDialogsSpecLib.js")
const orderName = "Client spec new card"

feature("the walk's order is there, with nothing paid", {
    when() {
        return one("mantle.order.OrderHeader", {orderId: repOrder(orderName)})
    },
    then(order) {
        order.orderName == orderName && order.statusId == "OrderPlaced"
    }
})
