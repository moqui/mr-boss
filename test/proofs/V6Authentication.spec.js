// OWASP ASVS 5.0.0 V6 Authentication: BOSS's proofs, each feature filed under the requirement its name starts with
// (docs/ASVS-Matrix.md, V6). Staff sign in at the framework's /Login, whose own proofs are the framework's; these go
// through what BOSS adds: Commons › Settings › Account's Change password form, the password prompts of a shared file link
// (/s/<token>) and of a published calendar (/cal/<token>), and the accounts BOSS's demo data makes.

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
const restLogin = (username, password) => session().post("/rest/login", { form: { username, password }, accept: "json", csrf: false })
const loggedIn = (res) => res.status == 200 && res.text.replace(/\s/g, "").toLowerCase().includes('"loggedin":true')

// ProofFixtures' boss.pw.proof: its password is set again on every run.
const PW_USER = "boss.pw.proof"
const PW = "Birch-ridge-52!"

// Commons › Settings › Account's Change password (changePassword: the framework's update#Password for the signed-in user,
// with the current password).
// Does not prove: a change by an administrator (Admin's Send password reset), nor a deployment's own accounts, whose
// passwords a proof does not change.
feature("v5.0.0-6.2.2: a BOSS user changes their password on Commons Account; only the new one signs in", {
    given() { needsFixtures(`the user ${PW_USER}`) },
    when() {
        const fresh = `Harbour${Date.now() % 1000000}!a`
        const s = signIn(PW_USER, PW)
        const page = s.get("/apps/Commons/Settings/Account")
        const res = s.post("/apps/Commons/Settings/Account/changePassword", {
            form: { oldPassword: PW, newPassword: fresh, newPasswordVerify: fresh },
        })
        return { page, res, withNew: restLogin(PW_USER, fresh), withOld: restLogin(PW_USER, PW) }
    },
    then({ page, res, withNew, withOld }) {
        // the control: the signed-in user is offered the form
        page.status == 200
        page.text.includes('action="/apps/Commons/Settings/Account/changePassword"')
        res.status == 302
        (res.location ?? "").endsWith("/apps/Commons/Settings/Account")
        loggedIn(withNew)
        withOld.status == 401
    },
})

// The password fields of BOSS's own pages, as a browser shows them: Commons Account's Change password form (signed in), a
// shared file link's password prompt (the demo's link with a password, or a deployment's --param shareToken=TOKEN) and a
// published calendar's (ProofFixtures' link, or --param calendarToken=TOKEN). Each input that takes a password, by its type
// or its name, read once for the two proofs below; a paste is dispatched on each and whether a handler cancelled it kept.
const CALENDAR_TOKEN = "BossProofCalendarLink000000000000000"
let passwordFields = null
const readPasswordFields = () => {
    if (passwordFields) return passwordFields
    const fixtures = profile == "fixtures"
    const pages = []
    if (params.user || fixtures) {
        const { username, password } = account()
        pages.push({ name: "Commons Account", user: username, password, path: "/qapps/Commons/Settings/Account", fields: 3 })
    }
    const share = params.shareToken ?? (fixtures ? "BossDemoPhotosLink2026" : null)
    if (share) pages.push({ name: "shared file link", path: `/s/${share}`, fields: 1 })
    const calendar = params.calendarToken ?? (fixtures ? CALENDAR_TOKEN : null)
    if (calendar) pages.push({ name: "published calendar", path: `/cal/${calendar}`, fields: 1 })
    if (!pages.length) skip("no BOSS page with a password field to open: pass --param user=NAME, --param shareToken or --param calendarToken")
    passwordFields = pages.map(({ name, user, password, path, fields }) => {
        const page = browser.newPage(user ? { user, password } : {})
        page.goto(path)
        page.waitFor((count) => document.querySelectorAll('input[type="password"]').length >= count, { arg: fields, timeout: 20 })
        const inputs = page.evaluate(() =>
            Array.from(document.querySelectorAll("input"))
                .filter((input) => input.type == "password" || /pass(word)?|\bpin\b/i.test(`${input.name} ${input.id}`))
                .map((input) => {
                    const paste = new ClipboardEvent("paste", { bubbles: true, cancelable: true })
                    input.dispatchEvent(paste)
                    return {
                        name: input.name || input.id,
                        type: input.type,
                        // the field's own autocomplete, else its form's (the HTML autofill rule)
                        autofill: input.getAttribute("autocomplete") || (input.form ? input.form.getAttribute("autocomplete") : null),
                        handlers: Array.from(input.attributes).filter((a) => /^on(paste|copy|cut|drop)$/i.test(a.name)).length,
                        pasteBlocked: paste.defaultPrevented,
                        readOnly: input.readOnly,
                    }
                }))
        page.close()
        return { name, fields, inputs }
    })
    return passwordFields
}

// Does not prove: the kiosk's PIN (People › Time › ClockingKiosk, behind a device credential), the share dialog's link
// password in Commons Files and the invitation's account form (/i/<token>, behind a live invitation), each a
// type="password" field in its template; nor the framework's /Login (the framework's proof).
feature("v5.0.0-6.2.6: BOSS's password fields are masked: Account, a shared link and a published calendar", {
    when() { return { pages: readPasswordFields() } },
    then({ pages }) {
        // the control: each page shows its password fields
        pages.every((page) => page.inputs.length >= page.fields)
        pages.every((page) => page.inputs.every((input) => input.type == "password"))
    },
})

// A field marked autocomplete="off" (its own, else its form's) asks browsers and password managers not to fill or keep it,
// which many ignore for a password field, but which is the page closing itself to them.
// Does not prove: that a given password manager fills them (each decides by the field's type and autocomplete), nor the
// pages named under 6.2.6 that the proof does not open.
feature("v5.0.0-6.2.7: BOSS's password fields take a paste and are not closed to password managers", {
    when() {
        const pages = readPasswordFields()
        const fields = pages.flatMap((page) => page.inputs.map((input) => Object.assign({ page: page.name }, input)))
        return { pages, closedToPaste: fields.filter((input) => input.pasteBlocked || input.handlers > 0 || input.readOnly),
            closedToManagers: fields.filter((input) => input.autofill == "off").map((input) => `${input.page}: ${input.name}`) }
    },
    then({ pages, closedToPaste, closedToManagers }) {
        // the control: each page shows its password fields
        pages.every((page) => page.inputs.length >= page.fields)
        closedToPaste.length == 0
        closedToManagers.length == 0
    },
})

// The demo data's role accounts with the demo password (mr-boss data/demo/42Users.xml, type demo: one password for
// all 144). A deployment's proof: the project's test server loads every data type, the demo data with it, so in the
// fixtures profile it skips. Each name is tried once; a refused sign-in counts toward that account's lock and this client's
// sign-in limits, so four are tried. The control: the deployment's own account, when the run names one, signs in at the
// same route.
// Does not prove: that no other account of the deployment has a guessable password, nor that no demo data was loaded
// (Mantle's own demo accounts and the portal demo's links are other data); BOSS's seed and install data make no account.
feature("v5.0.0-6.3.2: BOSS's demo role accounts do not sign in with the demo password", {
    given() {
        if (profile == "fixtures") skip("the project's test server loads the demo data and its accounts: this proof is for a deployment")
    },
    when() {
        const tried = ["admin.admin", "sales.rep", "finance.ar", "maint.tech"].map((username) => ({ username, res: restLogin(username, "moqui") }))
        return { tried, signedIn: tried.filter(({ res }) => loggedIn(res)).map(({ username }) => username),
            own: params.user ? restLogin(params.user, params.password ?? "") : null }
    },
    then({ tried, signedIn, own }) {
        signedIn.length == 0
        tried.every(({ res }) => res.status == 401)
        // the control: the deployment's own account signs in at the same route
        own == null || loggedIn(own)
    },
})

// ----- a lost second factor (6.4.4; the framework's docs/security/Factor-Recovery.md) -----
// ProofFixtures' boss.lost.proof and boss.sealed.proof (an administrator), each with an authenticator set again on every run;
// john.doe, the demo's administrator, asks in Admin's UserDetail, and boss.second.proof is the second administrator.
const LOST_PASSWORD = "Cedar-ridge-57!"
const LOST = { userId: "BOSS_LOST_PROOF", username: "boss.lost.proof" }
const SEALED = { userId: "BOSS_SEALED_PROOF", username: "boss.sealed.proof" }
const USER_DETAIL = "/apps/Admin/Users/UserDetail"
const VERIFIED = { verifyMethodEnumId: "FvmInPerson", verifyNote: "Showed their badge at the front desk" }
const userPage = (s, userId) => s.get(USER_DETAIL, { params: { userId } }).text
const recoveryCode = (text) => (text.match(/\b\d{4} \d{4} \d{4} \d{4}\b/) ?? [])[0] ?? null
const recoveryId = (text) => (text.match(/name="factorRecoveryId" value="([^"]+)"/) ?? [])[1] ?? null
// a sign-in of a user with a second factor, stopped after the password: the sign-in page asks for the code, or a recovery's
const passwordGiven = (username) => {
    const s = session()
    s.formLogin(username, LOST_PASSWORD)
    assert(s.get("/Login").text.includes("I lost my second factor"), `the password of ${username} did not lead to its second factor`)
    return s
}
const enrolKey = (s) => (s.get("/FactorRecovery").text.match(/id="FactorRecoveryKey">([A-Z2-7]+)</) ?? [])[1] ?? null
const inApps = (s) => s.get("/apps/Commons/Notes/notes", { accept: "json" }).status == 200
// The authenticator app: RFC 6238 with SHA1, 6 digits, 30 seconds (as the framework's test/Authenticator.js).
function authenticatorCode(secret, at = Date.now()) {
    const rotate = (word, by) => ((word << by) | (word >>> (32 - by))) >>> 0
    const sha1 = bytes => {
        const state = [0x67452301, 0xefcdab89, 0x98badcfe, 0x10325476, 0xc3d2e1f0]
        const padded = bytes.concat(0x80, Array((119 - (bytes.length % 64)) % 64).fill(0), 0, 0, 0, 0)
        for (const by of [24, 16, 8, 0]) padded.push(((bytes.length * 8) >>> by) & 255)
        for (let at = 0; at < padded.length; at += 64) {
            const words = []
            for (let i = 0; i < 80; i++)
                words.push(i < 16
                    ? [0, 1, 2, 3].reduce((word, b) => ((word << 8) | padded[at + i * 4 + b]) >>> 0, 0)
                    : rotate(words[i - 3] ^ words[i - 8] ^ words[i - 14] ^ words[i - 16], 1))
            let [a, b, c, d, e] = state
            for (let i = 0; i < 80; i++) {
                const [mix, constant] = i < 20 ? [(b & c) | (~b & d), 0x5a827999] : i < 40 ? [b ^ c ^ d, 0x6ed9eba1]
                    : i < 60 ? [(b & c) | (b & d) | (c & d), 0x8f1bbcdc] : [b ^ c ^ d, 0xca62c1d6]
                const next = (rotate(a, 5) + (mix >>> 0) + e + constant + words[i]) % 4294967296
                ;[a, b, c, d, e] = [next, a, rotate(b, 30), c, d]
            }
            ;[a, b, c, d, e].forEach((word, i) => { state[i] = (state[i] + word) % 4294967296 })
        }
        return state.flatMap(word => [24, 16, 8, 0].map(by => (word >>> by) & 255))
    }
    const bits = Array.from(secret, letter => "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567".indexOf(letter).toString(2).padStart(5, "0")).join("")
    const key = bits.match(/.{8}/g).map(byte => parseInt(byte, 2))
    const pad = by => Array.from({length: 64}, (_, i) => (key[i] || 0) ^ by)
    const step = Math.floor(at / 30000)
    const mac = sha1(pad(0x5c).concat(sha1(pad(0x36).concat([0, 0, 0, 0], [24, 16, 8, 0].map(by => (step >>> by) & 255)))))
    const offset = mac[19] & 15
    const number = [0, 1, 2, 3].reduce((word, i) => word * 256 + (i ? mac[offset + i] : mac[offset] & 127), 0)
    return String(number % 1000000).padStart(6, "0")
}

// Does not prove: that the administrator verified anybody (their word, kept in the audit log), nor that the person is told
// (a client reads no mailbox: the framework's FactorRecovery.spec.js), nor that a used code opens nothing (mr-pass's proof).
feature("v5.0.0-6.4.4: an administrator says how they verified the person; the code shown once, with the password, sets up a new factor", {
    given() { needsFixtures(`the user ${LOST.username} with an authenticator`) },
    when() {
        const admin = signIn("john.doe", "moqui")
        // the way that ended a factor at once is gone, and nothing is given with no proof of who asks
        admin.post(`${USER_DETAIL}/resetAuthentication`, { form: { userId: LOST.userId, resetKind: "factor", factorId: LOST.userId } })
        admin.post(`${USER_DETAIL}/recoverFactor`, { form: { userId: LOST.userId } })
        const unverified = userPage(admin, LOST.userId)
        const asked = admin.post(`${USER_DETAIL}/recoverFactor`, { form: { userId: LOST.userId, ...VERIFIED } })
        const shown = userPage(admin, LOST.userId)
        const code = recoveryCode(shown)
        const later = userPage(admin, LOST.userId)
        const nobody = session()
        nobody.get("/Login")
        const noPassword = nobody.post("/SecondFactor/useRecoveryCode", { form: { code } })
        const s = passwordGiven(LOST.username)
        const before = enrolKey(s)
        s.post("/SecondFactor/useRecoveryCode", { form: { code: "1111 2222 3333 4444" } })
        const afterWrong = enrolKey(s)
        const used = s.post("/SecondFactor/useRecoveryCode", { form: { code } })
        const key = enrolKey(s)
        const beforeApp = inApps(s)
        // the code given again in another session, as after a closed page: that one goes on, and this one is told so
        const last = passwordGiven(LOST.username)
        last.post("/SecondFactor/useRecoveryCode", { form: { code } })
        const lastKey = enrolKey(last)
        const replaced = s.post("/FactorRecovery/confirmFactor", { form: { code: authenticatorCode(key) } })
        const told = s.get("/Login").text
        const confirmed = last.post("/FactorRecovery/confirmFactor", { form: { code: authenticatorCode(lastKey) } })
        return { unverified, asked, code, shown, later, noPassword, nobodyKey: enrolKey(nobody), before, afterWrong, used, key, beforeApp,
            lastKey, replaced, told, confirmed, after: inApps(last) }
    },
    then(r) {
        // the administrator is offered it, and is told no code for the asking
        r.unverified.includes("Recover second factor")
        recoveryCode(r.unverified) == null
        !r.unverified.includes("Showed their badge")
        // the control: verified, the administrator is shown the code, once
        r.asked.status == 302
        r.code != null
        recoveryCode(r.later) == null
        r.later.includes("Showed their badge")
        r.nobodyKey == null
        r.before == null
        r.afterWrong == null
        (r.used.location ?? "").endsWith("/FactorRecovery")
        r.key.length == 32
        !r.beforeApp
        r.lastKey.length == 32
        r.lastKey != r.key
        r.replaced.status == 302
        r.told.includes("A new authenticator app was not set up here")
        r.confirmed.status == 302
        r.after
    },
})

// Does not prove: moqui operator's approval where there is one administrator (the framework's spec), nor that the two
// administrators are two people.
feature("v5.0.0-6.4.4: the recovery of an administrator's factor needs a second administrator, and not who asked for it", {
    given() { needsFixtures(`the administrators ${SEALED.username} and boss.second.proof`) },
    when() {
        const first = signIn("john.doe", "moqui")
        first.post(`${USER_DETAIL}/recoverFactor`, { form: { userId: SEALED.userId, ...VERIFIED } })
        const waiting = userPage(first, SEALED.userId)
        const key = { userId: SEALED.userId, factorRecoveryId: recoveryId(waiting) }
        const second = signIn("boss.second.proof", LOST_PASSWORD)
        const show = (s) => {
            s.post(`${USER_DETAIL}/showRecoveryCode`, { form: key })
            return recoveryCode(userPage(s, SEALED.userId))
        }
        first.post(`${USER_DETAIL}/approveRecovery`, { form: key })
        const byFirst = show(first)
        second.post(`${USER_DETAIL}/approveRecovery`, { form: key })
        return { waiting, key, byFirst, bySecond: show(second), approved: show(first) }
    },
    then({ waiting, key, byFirst, bySecond, approved }) {
        recoveryCode(waiting) == null
        waiting.includes("Waits for a second administrator")
        key.factorRecoveryId != null
        // its own approval counts for nothing
        byFirst == null
        // who approved it is not given the code either
        bySecond == null
        // the control: approved by the second, the first is shown it
        approved != null
    },
})
