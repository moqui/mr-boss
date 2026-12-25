// A page shows what its own reads found.
// Run: ./moq test mr-boss --spec RequestNames
const {ids, users, asUser} = ec.resource.script("component://mr-boss/test/Commerce/CommerceSpecLib.js")
const page = (path, parameters, app = "Commerce") => {
    const out = ec.screen.makeTest().rootScreen(`component://mr-boss/screen/${app}.xml`).renderMode("qvt").withStaticData()
        .render(path, Object.assign({lastStandalone: "-2"}, parameters), null)
    ec.message.clearErrors()
    return {status: out.status, output: String(out.output || "")}
}

spec({
    cleanupSpec() {
        ec.message.clearErrors()
        login("john.doe")
    }
})

feature("a refused read leaves nothing of the request's on the page", {
    when() {
        // a store of an organization the manager has no access to
        const row = {requestId: "MADE_UP", requestName: "Made up", orderId: "MADE_UP"}
        return asUser(users.manager, () => ({
            requests: page("Customers/Requests", {productStoreId: ids.accountingStoreId, found: {requests: [row], requestsCount: 777}}),
            carts: page("Orders/Carts", {productStoreId: ids.accountingStoreId, found: {carts: [row], cartsCount: 777}})
        }))
    },
    then({requests, carts}) {
        requests.status == 200 && requests.output.includes("Case or subject")
        !requests.output.includes("MADE_UP")
        carts.status == 200 && carts.output.includes("Cart or name")
        !carts.output.includes("MADE_UP")
    }
})

feature("a page that has made no preview shows no refusal of one", {
    when() {
        login("john.doe")
        return page("Audiences/AudienceMerge", {previewFailure: "MADE_UP"}, "Marketing")
    },
    then({status, output}) {
        status == 200 && output.includes("Lists to merge")
        !output.includes("MADE_UP")
    }
})
