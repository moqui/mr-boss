// Why a record was not changed, in words for the user, for a loop that saves one record at a time and goes on after a failure: each
// with its errors apart (ec.message.pushErrors and popErrors), and the reason read before they are cleared.
//
// A refusal says why itself, and is told without its code ("CODE: words") and without what was thrown to say it again. A fault (the
// text of a database's or a script's error) says nothing to a user: they are told where the reason is, and the log has it. A service's
// fault is held in ec.message as a refusal is, so what is held is told by its class (ec.message.errorClass), and not by whether
// something was thrown.
//
// For services that refuse by ec.message.addError or by a marked error (EntityLib.js denied): the words of an unmarked
// `throw new Error("words")` are a fault's.
const CODE = /^(?:Error: )*(?:[A-Z][A-Z0-9_]+: )?/
const FAULT = "It could not be changed: the server's log says why"

// The reason of the record that was just tried, or null when nothing was refused. `what` names the try for the log; `error` is what was
// caught, if anything was: it decides only where no error is held.
function why(what, error = null) {
    const held = Array.from(ec.message.errors)
    if (!held.length && error == null) return null
    const texts = held.length ? held : [String(error.message || error)]
    const fault = held.length ? ec.message.hasFault() : ec.message.isFault(error)
    const log = texts.concat(held.length && error != null ? String(error.message || error) : []).join("; ")
    if (fault) {
        ec.logger.error(`${what} failed: ${log}`)
        return ec.l10n.localize(FAULT)
    }
    ec.logger.warn(`${what} refused: ${log}`)
    const lines = texts.flatMap(text => String(text).split("\n")).map(line => line.trim().replace(CODE, "").trim())
    return Array.from(new Set(lines.filter(Boolean))).join("; ") || ec.l10n.localize(FAULT)
}
;({why})
