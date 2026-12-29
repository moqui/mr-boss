// What a POST makes and the page after its redirect shows once: an invitation's link (Admin/Users/Invitations), a
// shared device's registration code (Admin/Security/Devices), a second factor's recovery code (Admin/Users/UserDetail).
// The value waits in the user's session, one for each record it is for, so making a second before the page opens does
// not lose the first. The page marks what it shows with the class m-shown-once, so that a window made wider or narrower does not load
// it again (docs/ui/Qvt-Client.md). It waits ten minutes: an older one is not shown, and goes with the next that is kept or taken.
// Until then it is in clear in the session's row (HttpSession.attributes), as a script has no way to encrypt it.
const WAIT_MILLIS = 10 * 60 * 1000

function waiting(slot) {
    try {
        const all = JSON.parse(ec.web?.sessionAttributes?.get(slot) || "{}")
        return Object.fromEntries(Object.entries(all).filter(([, value]) => value.until > Date.now()))
    } catch (err) {
        return {}
    }
}

function keep(slot, recordId, value) {
    ec.web.sessionAttributes[slot] = JSON.stringify({ ...waiting(slot), [recordId]: { ...value, until: Date.now() + WAIT_MILLIS } })
}

// The values to show, which are then gone: all of them, or for a page of one record its own alone, so that another record's
// waits for its page. A HEAD shows nothing, so it takes nothing.
function take(slot, recordId = null) {
    if (!ec.web || String(ec.web.request?.method).toUpperCase() === "HEAD") return []
    const all = waiting(slot)
    const [taken, left] = [true, false].map(isTaken =>
        Object.entries(all).filter(([id]) => (recordId === null || id === String(recordId)) === isTaken))
    if (left.length) ec.web.sessionAttributes[slot] = JSON.stringify(Object.fromEntries(left))
    else ec.web.sessionAttributes.remove(slot)
    return taken.map(([, value]) => value)
}
;({ keep, take })
