// The hour's grant of a link with a password (screen/PublicShare.xml, over FileServices.open#PublicShare), kept in the visitor's
// browser as a cookie of the link's own path: no script of the page reads it (HttpOnly), no other site's page sends it
// (SameSite=Strict), and it is in no address, where a browser's history and a proxy's log would keep it (ASVS 14.2.1). Each
// link's cookie goes to that link alone, so several open at once do not mix. CC0 1.0 Universal plus Grant of Patent License.
const NAME = "boss_share"
// over https under a name that a page of plain http can neither set nor shadow
const nameOf = request => (request.secure ? "__Secure-" : "") + NAME
const SECONDS = 3600
// The grant sent back with the answer that opened the link, for the page's address: /s/<token>, the token-route of MoquiConf.xml
function give(token, grant) {
    if (!grant || !/^[A-Za-z0-9_-]+$/.test(String(token))) return
    const request = ec.web.request
    ec.web.response.addHeader(
        "Set-Cookie",
        `${nameOf(request)}=${encodeURIComponent(grant)}; Path=/s/${token}; Max-Age=${SECONDS}; HttpOnly; SameSite=Strict` +
            (request.secure ? "; Secure" : "")
    )
}
// The grant the request carries, else null
function held() {
    const request = ec.web.request
    const cookie = Array.from(request.getCookies() || []).find(({name}) => name === nameOf(request))
    if (!cookie) return null
    try {
        return decodeURIComponent(String(cookie.value)) || null
    } catch (error) {
        return null
    }
}
;({give, held})
