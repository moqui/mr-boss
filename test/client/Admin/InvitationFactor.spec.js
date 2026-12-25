// The factor step of an invitation (screen/AcceptInvitation.xml, Mantle's Invitations.js): the key of the authenticator goes to
// the session that accepted alone, not to whoever opens the link later. It holds on a server that keeps no visits too
// (server-stats@visit-enabled false): run it there with moqui_conf__server_stats__visit_enabled=false in the environment.
// The invitation is AdminClientFixtures'.
// Run: ./moq test-client mr-boss --serve --spec InvitationFactor
const path = "/i/admin-walk-invitation-token"
feature("the session that accepted an invitation sees its second factor's key, another does not", {
    when() {
        // the screen as the page's client asks for it
        const page = http => http.get(path + ".qvt").text
        const invited = session()
        const before = invited.get(path + "?stage=account")
        const accepted = invited.post(path + "/createAccount", {
            form: {
                username: "walk.invited." + Date.now(),
                userFullName: "Walk Invited",
                newPassword: "Harbour-quartz-49!",
                newPasswordVerify: "Harbour-quartz-49!"
            }
        })
        return {before: before.status, accepted: accepted.status, own: page(invited), other: page(session())}
    },
    then({before, accepted, own, other}) {
        before == 200
        accepted == 302
        own.includes("Key: ")
        !other.includes("Key: ")
        other.includes("m-accept-invitation")
    }
})
