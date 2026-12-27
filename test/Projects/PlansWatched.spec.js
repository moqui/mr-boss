// The Backlog and the Timeline of a project watch the project itself, which is told of each work item new in it (mr-mantle's
// RecordArrivals): one made elsewhere is no record their finds have read. A project the user may not see is not watched.
// The pages are the client spec FollowedScreens and the acceptance walk EntityWatchWalk.
// Run: ./moq test mr-boss --spec PlansWatched
const PROJECT = "mantle.work.effort.WorkEffort IRON"
const reads = noun =>
    JSON.parse(ec.screen.makeTest().rootScreen("component://framework/test/WatchedSpecScreen.xml")
        .render("call", {service: "ironstone.projects.PlanningServices.get#" + noun, values: JSON.stringify({rootWorkEffortId: "IRON"})}, "post").output)
const readBy = (username, ...nouns) => {
    login(username)
    ec.artifactExecution.disableAuthz()
    try { return nouns.map(noun => reads(noun).watched.includes(PROJECT)) } finally { ec.artifactExecution.enableAuthz() }
}

spec({})

feature("the Backlog and the Timeline watch their project; one that is not available to the user is not watched", {
    // the Backlog refuses such a project with an error, and so answers no page at all
    when() { return {member: readBy("joe.developer", "Backlog", "Timeline"), other: readBy("sales.admin", "Timeline")} },
    then({member, other}) {
        member == [true, true]
        other == [false]
    }
})
