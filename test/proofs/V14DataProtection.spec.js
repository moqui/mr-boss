// OWASP ASVS 5.0.0 V14 Data Protection: BOSS's proofs, each feature filed under the requirement its name starts with
// (docs/ASVS-Matrix.md, V14). They open a shared link with a password as a visitor with no account does.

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
