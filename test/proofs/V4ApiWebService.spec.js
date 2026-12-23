// OWASP ASVS 5.0.0 V4 API and Web Service: BOSS's proofs, each feature filed under the requirement its name starts with
// (docs/ASVS-Matrix.md, V4). They ask a screen transition of Commons with each HTTP method, as no page of it does.

// The account a proof signs in with: the run's (--param user=NAME, its password in MOQUI_TEST_PASSWORD), else in the
// fixtures profile the demo's john.doe.
const account = () => {
    if (params.user) return { username: params.user, password: params.password ?? "" }
    needsFixtures("an account to sign in with (or --param user=NAME and MOQUI_TEST_PASSWORD)")
    return { username: "john.doe", password: "moqui" }
}

// Every BOSS transition declares the method it takes (test/InProcessProofs.spec.js reads them all); any other is a 405 that
// names it, before the transition's actions run. Commons Notes' list stands for those that read, its pin for those that
// act. The requests carry the session's token, so nothing else refuses them.
// The controls: the list answers a GET, and the pin's POST reaches its service, which knows no such note.
// Does not prove: BOSS's pages, which the framework renders for GET, HEAD and POST, nor its answer to an OPTIONS (its own row).
feature("v5.0.0-4.1.4: a BOSS transition answers the method it declares and refuses the others", {
    when() {
        const { username, password } = account()
        const s = session()
        s.formLogin(username, password)
        const NOTES = "/apps/Commons/Notes"
        const fetched = s.get(`${NOTES}/notes`, { accept: "json" })
        const ask = (path, methods) => methods.map((method) => {
            const res = s.request(method, path)
            return `${method} ${res.status} ${res.header("allow")}`
        })
        return {
            fetched: fetched.status,
            reads: ask(`${NOTES}/notes`, ["POST", "PUT", "PATCH", "DELETE"]),
            acts: ask(`${NOTES}/setPinned`, ["GET", "HEAD", "PUT", "PATCH", "DELETE"]),
            posted: s.post(`${NOTES}/setPinned`, { form: { wikiPageId: "_NONE_", pinned: "true" }, accept: "json" }),
        }
    },
    then({ fetched, reads, acts, posted }) {
        fetched == 200
        reads.every((line) => line.endsWith(" 405 GET"))
        acts.every((line) => line.endsWith(" 405 POST"))
        posted.status != 405 && posted.header("allow") == null
    },
})
