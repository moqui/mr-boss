// OWASP ASVS 5.0.0 V14 Data Protection: BOSS's proofs, each feature filed under the requirement its name starts with
// (docs/ASVS-Matrix.md, V14). They open a shared link with a password as a visitor with no account does, and read the demo's
// people and a bank account as the demo's staff.

// A link with a password gives the visitor an hour's grant for its files. The answer sets it in a cookie of the link's own
// path that no script reads, and nothing of it is in the answer, so the page has none to write in an address; asked with
// the grant in the address, the link is as closed as with none.
// The controls: with the cookie the folder lists and a picture downloads, at addresses with no more than its path.
// Does not prove: the link itself, whose token in the path is the invitation (the matrix row says which such links there are).
feature("v5.0.0-14.2.1: a shared link's grant is in a cookie of the link, never in an address", {
    when() {
        needsFixtures("the demo's link with a password")
        const LINK = "/s/BossDemoPhotosLink2026"
        const visitor = session(),
            other = session()
        const opened = visitor.post(`${LINK}/open`, {form: {password: "family"}, accept: "json"})
        const cookie = opened.cookies.find(one => /boss_share$/.test(one.name))
        const ask = (s, name, params) => s.get(`${LINK}/${name}`, {params, accept: "json"})
        return {
            LINK,
            opened,
            cookie,
            files: ask(visitor, "files", {path: ""}),
            picture: ask(visitor, "download", {path: "beach.png", inline: "true"}),
            none: ask(other, "files", {path: ""}),
            inAddress: ask(other, "files", {path: "", grantToken: cookie?.value, grant: cookie?.value})
        }
    },
    then({LINK, opened, cookie, files, picture, none, inAddress}) {
        opened.status == 200 && opened.json().passwordOk
        cookie.httpOnly && String(cookie.sameSite).toLowerCase() == "strict" && cookie.path == LINK
        cookie.secure == server.url.startsWith("https")
        !opened.text.includes(cookie.value)
        files.status == 200 && files.json().fileList.length > 0
        picture.status == 200 && picture.header("content-type") == "image/png"
        none.status == 400
        inAddress.status == 400
    }
})

// A whole identity document or bank account number is not in what a page or a read answers, to those who may see it either: it
// comes by a step of its own, which asks who may. HR's Qualifications page has a work permit's number masked, and its dialog has
// it whole for HR, and not for a development administrator; an administrator's REST reads of a bank account are masked too.
// The controls: the whole numbers, by the step, to the same users, and the page of the refused reader, who sees the permit itself.
// Does not prove: that the step asks for a sign-in of the last five minutes and is recorded with who saw which number, nor that
// it asks for PAYMENT_NUMBER_VIEW, as this REST path is an administrator's (mr-mantle's Qualifications and PaymentMethodServices,
// in process); nor the files that carry a whole number because their reader needs it (docs/security/Controls.md).
feature("v5.0.0-14.2.6: an identity or bank account number is answered masked, and whole only by a step of its own to who may", {
    when() {
        needsFixtures("the demo's People users, a work permit and a bank account")
        const signedIn = username => {
            const s = session()
            const res = s.formLogin(username, "moqui")
            assert(
                res.status == 302 && !(res.location ?? "").includes("/Login"),
                `the sign-in of ${username} did not succeed: HTTP ${res.status}`
            )
            return s
        }
        const page = "/apps/People/Development/"
        const list = s => s.get(page + "Qualifications", {params: {show: "all"}})
        const number = s =>
            s.get(page + "QualificationNumber", {params: {partyQualificationId: "BOSS_PPL_QL_RAFAEL_PERMIT", dialogId: "D"}})
        const hr = signedIn("people.hr"),
            develop = signedIn("people.develop"),
            admin = signedIn("john.doe")
        const methods = "/rest/s1/mantle/parties/BOSS_PW_PROOF/paymentMethods/"
        const method = name => admin.get(methods + name, {params: {paymentMethodId: "BOSS_NUMBER_PROOF"}, accept: "json"})
        return {
            hrList: list(hr),
            hrNumber: number(hr),
            developList: list(develop),
            developNumber: number(develop),
            info: method("info"),
            infoList: method("infoList"),
            whole: method("number")
        }
    },
    then({hrList, hrNumber, developList, developNumber, info, infoList, whole}) {
        hrList.status == 200 && hrList.text.includes("•••• 2041") && !hrList.text.includes("WP-RET-2041")
        hrNumber.status == 200 && hrNumber.text.includes("WP-RET-2041")
        developList.status == 200 && developList.text.includes("Work permit") && !developList.text.includes("2041")
        !developNumber.text.includes("2041")
        info.status == 200 && info.text.includes("•••• 5432") && !info.text.includes("000198765432")
        infoList.status == 200 && infoList.text.includes("•••• 5432") && !infoList.text.includes("000198765432")
        whole.status == 200 && whole.json().accountNumber == "000198765432"
    }
})
