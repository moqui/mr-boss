// Why a file has no preview, in the words of the screens that show files (Files, a record's files, FilesTui): the reasonCode
// of FileServices.get#Preview and what the user can do about it.
//   const {reasonOf} = ec.resource.script("component://mr-boss/service/ironstone/shared/FilePreviews.js")
const reasons = {
    limit: "The file is too large to show here.",
    encrypted: "The file is protected with a password, so it is not shown here.",
    malformed: "The file could not be read. It may be damaged.",
    unsupportedFormat: "What is in the file is not what its name says.",
    featureOff: "This server does not read files of this kind.",
    busy: "The server is reading other files. Try again in a moment.",
    timeout: "The file takes too long to read.",
    canceled: "The file could not be opened.",
    unavailable: "The file could not be opened."
}
// what may be otherwise the next time
const again = ["busy", "timeout", "canceled", "unavailable"]

/** {text, again}: the reason in the user's language, and whether to offer to try again; null with no reasonCode. */
function reasonOf(reasonCode) {
    if (!reasonCode) return null
    const code = Object.hasOwn(reasons, reasonCode) ? reasonCode : "malformed"
    return {text: ec.l10n.localize(reasons[code]), again: again.includes(code)}
}

;({reasonOf})
