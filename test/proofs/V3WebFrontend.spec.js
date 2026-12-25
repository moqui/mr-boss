// OWASP ASVS 5.0.0 V3 Web Frontend Security: BOSS's proofs, each feature filed under the requirement its name starts
// with (docs/ASVS-Matrix.md, V3). They go through the Commons app as a staff member does: its record screens' Chatter
// panel, signed in at the framework's /Login.

// The request whose Chatter the proof writes on: the demo's BOSS_DEMO_REQUEST, or a deployment's --param requestId=ID (a
// request the account may log notes and plan activities on; the proof removes the two it adds).
const REQUEST = params.requestId ?? (profile == "fixtures" ? "BOSS_DEMO_REQUEST" : null)
// The account a proof signs in with: the run's (--param user=NAME, its password in MOQUI_TEST_PASSWORD), else in the
// fixtures profile the demo's john.doe.
const account = () => {
    if (params.user) return { username: params.user, password: params.password ?? "" }
    needsFixtures("an account to sign in with (or --param user=NAME and MOQUI_TEST_PASSWORD)")
    return { username: "john.doe", password: "moqui" }
}
// A session signed in through the sign-in form, with the session token its pages carry.
const signIn = (username, password) => {
    const s = session()
    const res = s.formLogin(username, password)
    assert(res.status == 302 && !(res.location ?? "").includes("/Login"), `the sign-in of ${username} did not succeed: HTTP ${res.status}`)
    s.get("/apps/Commons/Notes/notes", { accept: "json" })
    return s
}

// What the proof added, removed after it whatever happened.
let added = null
const removeAdded = () => {
    if (!added) return
    const { s, record, workEffortId, communicationEventId } = added
    added = null
    if (communicationEventId) s.post("/apps/Commons/Chatter/deleteEntry", { form: Object.assign({ communicationEventId }, record), accept: "json" })
    if (workEffortId) s.post("/apps/Commons/Chatter/cancelActivity", { form: Object.assign({ workEffortId }, record), accept: "json" })
}

// Vue's text interpolation and the one rich-text sink of Chatter (Shared/Chatter.qvue): a planned activity's summary is
// shown with {{ }}, a note's body with v-html after the server cleans it (ironstone.shared.ChatterServices clean#Html). The
// proof plans an activity whose summary holds escaped markup and a template expression, and logs a note whose body holds a
// script, an image with an event handler and a javascript: link, then reads the request's Chatter in a browser.
// The control: the note's paragraph is markup in the panel, as rich text is meant to be, and both are on the page.
// Does not prove: the other v-html sites (merge request comments through DOMPurify, the version diffs), nor a raw `<` in a
// summary, which the service's input filter refuses before any page shows it.
feature("v5.0.0-3.2.2: Chatter shows a summary as text and a note's markup without its scripts", {
    when() {
        if (!REQUEST) skip("no request to write on: pass --param requestId=ID, a request the account may log notes on")
        const { username, password } = account()
        const s = signIn(username, password)
        const stamp = String(Date.now())
        const record = { recordEntity: "mantle.request.Request", recordId: REQUEST }
        const summary = `Proof ${stamp} &lt;i id="boss-probe-${stamp}"&gt;x&lt;/i&gt; {{7*191}}`
        const body = `<p>Proof ${stamp} note</p><img src="/boss-probe-${stamp}.png" onerror="window.bossProbe=1">` +
            `<script>window.bossProbe=2</script><p><a href="javascript:window.bossProbe=3">probe link</a></p>`
        const planned = s.post("/apps/Commons/Chatter/scheduleActivity", {
            form: Object.assign({ activityType: "todo", workEffortName: summary, dueDate: `${new Date().toISOString().slice(0, 10)} 12:00` }, record),
            accept: "json" })
        const logged = s.post("/apps/Commons/Chatter/logNote", { form: Object.assign({ body }, record), accept: "json" })
        added = { s, record, workEffortId: planned.json().workEffortId, communicationEventId: logged.json().communicationEventId }
        assert(added.workEffortId && added.communicationEventId,
            `the activity or the note was not saved: ${planned.text.slice(0, 200)} ${logged.text.slice(0, 200)}`)

        // signed in by the form with the record to return to, so the app's own first page is not loaded before it (half the time)
        const page = browser.newPage()
        // the image the cleaned body may keep has no file, nor has a person without a photo (the avatar shows initials)
        page.allowProblems(`boss-probe-${stamp}`)
        page.allowProblems(/userPhoto\?userId=/)
        // the body of a mail or a note is in a frame that is sandboxed with no scripts, and Chromium reports each it blocks there
        page.allowProblems(/Blocked script execution in 'about:srcdoc'/)
        const recordPage = `/qapps/Commons/Requests/RequestDetail?requestId=${encodeURIComponent(REQUEST)}`
        page.goto(`/Login?returnTo=${encodeURIComponent(recordPage)}`)
        page.evaluate(({ username, password }) => {
            const form = document.getElementById("login_form")
            form.username.value = username
            form.password.value = password
            form.requestSubmit()
        }, { username, password })
        page.waitFor((stamp) => document.body.innerText.includes(`Proof ${stamp} note`) && document.body.innerText.includes(`Proof ${stamp} &lt;i`),
            { arg: stamp, timeout: 20 })
        const seen = page.evaluate((stamp) => {
            const note = Array.from(document.querySelectorAll(".m-chatter-body")).find((el) => el.innerText.includes(`Proof ${stamp} note`))
            return {
                text: document.body.innerText,
                element: !!document.getElementById(`boss-probe-${stamp}`),
                ran: window.bossProbe ?? null,
                paragraphs: note ? note.querySelectorAll("p").length : 0,
                scripts: note ? note.querySelectorAll("script").length : -1,
                handlers: note ? Array.from(note.querySelectorAll("*")).filter((el) => Array.from(el.attributes).some((a) => /^on/i.test(a.name))).length : -1,
                scriptLinks: note ? Array.from(note.querySelectorAll("a")).filter((a) => /^\s*javascript:/i.test(a.getAttribute("href") ?? "")).length : -1,
            }
        }, stamp)
        return { stamp, summary, seen }
    },
    then({ stamp, summary, seen }) {
        // the control: the note's body is rich text in the panel
        seen.paragraphs >= 1
        seen.text.includes(summary)
        !seen.text.includes(`Proof ${stamp} <i`)
        !seen.element
        !seen.text.includes("1337")
        seen.scripts == 0
        seen.handlers == 0
        seen.scriptLinks == 0
        seen.ran == null
    },
    cleanup: removeAdded,
})

// The framework's page policy on a BOSS app: a record screen of the shell with its Chatter breaks none of it. That the
// policy refuses another site's script is the framework's proof.
// Does not prove: every BOSS screen; a violation on another one is a console error, which any browser spec fails on.
feature("v5.0.0-3.4.3: a BOSS record page breaks none of the framework's page policy", {
    when() {
        if (!REQUEST) skip("no request to open: pass --param requestId=ID, a request the account may read")
        const { username, password } = account()
        const page = browser.newPage({ user: username, password })
        page.allowProblems(/userPhoto\?userId=/)
        // the body of a mail or a note is in a frame that is sandboxed with no scripts, and Chromium reports each it blocks there
        page.allowProblems(/Blocked script execution in 'about:srcdoc'/)
        const res = page.goto(`/qapps/Commons/Requests/RequestDetail?requestId=${encodeURIComponent(REQUEST)}`)
        page.waitFor(() => !!document.querySelector(".q-page, .q-card"), { timeout: 20 })
        return { status: res.status, policy: res.headers["content-security-policy"] ?? "", problems: page.problems().map(String) }
    },
    then({ status, policy, problems }) {
        status == 200
        ["object-src 'none'", "base-uri 'none'", "script-src 'self'"].every((part) => policy.includes(part))
        problems.filter((problem) => /Content Security Policy/i.test(problem)) == []
    },
})

// A BOSS page's write is a transition that takes a POST alone, so a link, an image or a typed address with the same
// parameters runs nothing (test/InProcessProofs.spec.js reads the declaration of every transition). Chatter's note, planned
// activity and following of a request stand for the forms of the apps.
// Does not prove: the few GETs that keep a record by their nature, named in docs/ASVS-Matrix.md (3.5.3): an export in its
// log, a public link's counted download.
feature("v5.0.0-3.5.3: a GET or HEAD of a BOSS form's action is refused and changes nothing", {
    when() {
        if (!REQUEST) skip("no request to write on: pass --param requestId=ID, a request the account may log notes on")
        const { username, password } = account()
        const s = signIn(username, password)
        const stamp = String(Date.now())
        const record = { recordEntity: "mantle.request.Request", recordId: REQUEST }
        const url = (name, values) => `/apps/Commons/Chatter/${name}?` +
            Object.entries(Object.assign({}, record, values)).map(([key, value]) => `${key}=${encodeURIComponent(value)}`).join("&")
        const read = () => {
            const chatter = s.get(url("chatterData", {}), { accept: "json" }).json()
            return { following: chatter.isFollowing, shown: s.get(url("timeline", { kinds: "notes" }), { accept: "json" }).text + JSON.stringify(chatter.plannedActivities) }
        }
        const before = read()
        const note = { body: `<p>Proof ${stamp} by link</p>` }
        const activity = { activityType: "todo", workEffortName: `Proof ${stamp} by link`, dueDate: `${new Date().toISOString().slice(0, 10)} 12:00` }
        const refused = [
            s.get(url("logNote", note)),
            s.head(url("logNote", note)),
            s.get(url("scheduleActivity", activity)),
            s.get(url(before.following ? "unfollow" : "follow", {})),
            s.get("/apps/Commons/Chatter/logNote"),
        ].map((res) => `${res.status} ${res.header("allow")}`)
        const after = read()
        const logged = s.post("/apps/Commons/Chatter/logNote", { form: Object.assign({}, note, record), accept: "json" })
        added = { s, record, communicationEventId: logged.json().communicationEventId }
        return { stamp, before, refused, after, posted: read() }
    },
    then({ stamp, before, refused, after, posted }) {
        refused.every((line) => line == "405 POST")
        !after.shown.includes(stamp)
        after.following === before.following
        // the control: the same note posted is there
        posted.shown.includes(`Proof ${stamp} by link`)
    },
    cleanup: removeAdded,
})
