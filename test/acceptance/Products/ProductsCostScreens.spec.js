// The Products cost screens (standard costs, the roll-up, the cost history and Product360's Costs tab), each in html and tui with
// ProductsCostFixtures' approved estimate, as a cost estimator with no other app's launcher. Their one qvt render is the
// regression ProductsCosts.
// Run: ./moq accept mr-boss --spec ProductsCostScreens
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
    dependsOn: ["ProductsCostFixtures"],
    cleanup() {
        ec.message.clearErrors()
        ec.artifactExecution.enableAuthz()
    }
})
feature("cost #path renders in #mode with an approved estimate and no other-app launcher", {
    where: ["Prices/StandardCosts", "Prices/CostRollup", "Prices/CostHistory", "Products/Product360/Costs"].flatMap(path =>
        ["html", "tui"].map(mode => ({path, mode}))
    ),
    expect({path, mode}) {
        const r = as("catalog.cost.estimate", () =>
            ec.screen
                .makeTest()
                .rootScreen("component://mr-boss/screen/Products.xml")
                .renderMode(mode)
                .withStaticData()
                .render(path, {productId: "BOSS_PRD_OWN", productStandardCostId: "BOSS_COST_SAMPLE"}, null)
        )
        r.status == 200
        Array.from(r.errorMessages).join(" | ") == ""
        !/Error rendering|Exception in render/.test(r.output)
    }
})
