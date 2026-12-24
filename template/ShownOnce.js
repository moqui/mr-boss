// What a POST makes and the page after its redirect shows once: an invitation's link (Admin/Users/Invitations), a
// shared device's registration code (Admin/Security/Devices), a second factor's recovery code (Admin/Users/UserDetail).
// The value waits in the user's session, one for each record it is for, so making a second before the page opens does
// not lose the first. It waits ten minutes: an older one is not shown, and goes with the next that is kept or taken.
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

// The values to show, which are then gone. A HEAD shows nothing, so it takes nothing.
function take(slot) {
    if (!ec.web || String(ec.web.request?.method).toUpperCase() === "HEAD") return []
    const values = Object.values(waiting(slot))
    ec.web.sessionAttributes.remove(slot)
    return values
}
;({ keep, take })
