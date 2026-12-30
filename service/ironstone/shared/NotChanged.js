// Why a record was not changed, in words for the user, for a loop that saves one record at a time and goes on after a failure: each
// with its errors apart (ec.message.pushErrors and popErrors), and the reason read before they are cleared.
//
// A refusal says why itself, and is told without its code ("CODE: words") and without what was thrown to say it again; one of a field is
// told with the field's name, and one by the user's authorizations without the service it names, which the log has. A fault (the
// text of a database's or a script's error) says nothing to a user: they are told where the reason is, and the log has it. A service's
// fault is held in ec.message as a refusal is, so what is held is told by its class (ec.message.errorClass), and not by whether
// something was thrown.
//
// For services that refuse by ec.message.addError or by a marked error (EntityLib.js denied): the words of an unmarked
// `throw new Error("words")` are a fault's.
// the framework's reader of refusal codes, which knows a code (RECORD_UNAVAILABLE, CONFLICT) from another word before a colon (SKU)
const {reasonOf} = ec.resource.script("component://framework/service/org/moqui/admin/AdminCalls.js")
const L = words => ec.l10n.localize(words)
const FAULT = "It could not be changed: the server's log says why"
const NOT_ALLOWED = "You may not do this"

// A line of a refusal in words.
function inWords(line) {
    const words = line.trim().replace(/^(?:Error: )+/, "")
    // the framework's own refusal: "User x is not authorized for AT_SERVICE [name] action ..."
    if (/ is not authorized for AT_[A-Z_]+ \[/.test(words)) return L(NOT_ALLOWED)
    const [start, code] = /^([A-Z][A-Z0-9_]+)(?:\[[^\]\s]+\])?: /.exec(words) || []
    return code && reasonOf(code + ": words") ? words.slice(start.length).trim() : words
}
// The errors held, each in words, once. That of a field is held by its message alone, and thrown again as its stringPretty.
function heldInWords() {
    const ofFields = Array.from(ec.message.validationErrors)
    const named = ({fieldPretty, message}) => (fieldPretty ? L(fieldPretty) + ": " : "") + inWords(message)
    const left = ofFields.slice()
    return Array.from(ec.message.errors).flatMap(text => {
        const at = left.findIndex(error => error.message === text)
        if (at >= 0) return [named(left.splice(at, 1)[0])]
        return String(text)
            .split("\n")
            .map(line => {
                const again = ofFields.find(error => error.stringPretty === line.trim().replace(/^(?:Error: )+/, ""))
                return again ? named(again) : inWords(line)
            })
    })
}

// The reason of the record that was just tried, or null when nothing was refused. `what` names the try for the log; `error` is what was
// caught, if anything was: it decides only where no error is held.
function why(what, error = null) {
    const isHeld = ec.message.hasError()
    if (!isHeld && error == null) return null
    const thrown = error == null ? "" : String(error.message || error)
    const log = [isHeld ? ec.message.getErrorsString() : "", thrown].filter(Boolean).join("; ")
    if (isHeld ? ec.message.hasFault() : ec.message.isFault(error)) {
        ec.logger.error(`${what} failed: ${log}`)
        return L(FAULT)
    }
    ec.logger.warn(`${what} refused: ${log}`)
    const lines = isHeld ? heldInWords() : thrown.split("\n").map(inWords)
    return Array.from(new Set(lines.filter(Boolean))).join("; ") || L(FAULT)
}
// One decision of several of a page, of the record as it was listed (PageDecisions.js of mr-mantle): {out}, what the service answers, or
// {words, changed}: why it was not made, and whether the record changed since. Nothing stays in ec.message, so the others go on.
function decideOne(what, call) {
    ec.message.pushErrors()
    try {
        let out = null
        let error = null
        try {
            out = call.requireNewTransaction(true).call() || {}
        } catch (thrown) {
            error = thrown
        }
        const said = [ec.message.getErrorsString() || "", error == null ? "" : String(error.message || error)].join("\n")
        const words = why(what, error)
        if (words === null) return {out}
        return {words, changed: /^(?:Error: )*(?:REVISION_CHANGED|REVISION_REQUIRED|SOURCE_CHANGED): /m.test(said)}
    } finally {
        ec.message.clearErrors()
        ec.message.popErrors()
    }
}
;({why, decideOne})
