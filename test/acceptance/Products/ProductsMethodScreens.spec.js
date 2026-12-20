// The Manufacturing-owned method screens Products mounts (Product360's BOM, its explosion, comparison and where used) in html,
// and all but BOM in tui, read only in Products (ProductsMethodFixtures' catalog.method.walk, who edits them in Manufacturing).
// Their qvt renders, BOM's tui render (its own template) and RoutingDetail's in every mode with its reader's rule are the
// regression ProductsMethods.
// Run: ./moq accept mr-boss --spec ProductsMethodScreens
const M = "ironstone.products.MethodServices."
function as(user, fn) {
    login(user)
    ec.artifactExecution.disableAuthz()
    try {
        return fn()
    } finally {
        ec.message.clearErrors()
        login("john.doe")
    }
}
spec({
    dependsOn: ["ProductsMethodFixtures"],
    cleanup() {
        ec.message.clearErrors()
        ec.artifactExecution.enableAuthz()
    }
})
const paths = ["BOM", "BOM/BillOfMaterialsExplosion", "BOM/BillOfMaterialsCompare", "BOM/WhereUsed"]
feature("Manufacturing owned #path renders in Products without a Manufacturing launcher in #mode", {
    where: paths
        .map(path => ({path, mode: "html"}))
        .concat(paths.filter(path => path !== "BOM").map(path => ({path, mode: "tui"}))),
    expect({path, mode}) {
        const result = as("catalog.method.walk", () => {
            const c = call(M + "get#MethodContext", {productId: "DEMO_1_1"})
            return ec.screen
                .makeTest()
                .rootScreen("component://mr-boss/screen/Products.xml")
                .renderMode(mode)
                .withStaticData()
                .render(
                    "Products/Product360/" + path,
                    {
                        productId: "DEMO_1_1",
                        leftDate: new Date(Number(String(c.releaseHistory[1].fromDate))).toISOString(),
                        rightDate: new Date(Number(String(c.releaseHistory[0].fromDate))).toISOString(),
                        lastStandalone: "-2"
                    },
                    null
                )
        })
        result.status == 200
        Array.from(result.errorMessages).join(" | ") == ""
        !/Error rendering|Exception in render/.test(result.output)
        !result.output.includes("actualCost")
    }
})
