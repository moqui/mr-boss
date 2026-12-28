// One file of a drive in a terminal (screen/Commons/FilesTui.xml): what is shown of it, and the save of its text.
//   const {view, save, sizeText} = ec.resource.script("component://mr-boss/service/ironstone/commons/TerminalFile.js")
// The text is in the terminal's code editor (docs/ui/TUI.md, Components): it has \n for every line end, scrolls a long line, and
// keeps a tab but shows it as one space. The terminal takes control characters and marks of direction out of all it is given, so a
// text with one would be saved without it: that is not edited here, nor is one that is not the file's bytes as it was read.
const FILES = "org.moqui.resource.FileServices."
const DRIVES = "ironstone.commons.DriveServices."
const {kindOf, adviceFor} = ec.resource.script("component://framework/service/org/moqui/resource/FileKinds.js")
const {reasonOf} = ec.resource.script("component://mr-boss/service/ironstone/shared/FilePreviews.js")
// the most of a text that a terminal's editor is given
const MOST_BYTES = 64 * 1024
const MOST_LINES = 5000
const MOST_NAMES = 200
const MOST_CELL = 80
// crates/moqui-tui model.rs is_unsafe, and a byte order mark, which nobody sees; \r\n is made \n before
const UNSHOWN = /[\x00-\x08\x0b-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069\ufeff]/
const languages = {xml: ["xml", "html", "htm", "svg", "xsd", "xsl"], js: ["js", "mjs", "cjs", "ts", "jsx", "tsx"], json: ["json", "jsonl", "geojson"],
    sql: ["sql"], md: ["md", "markdown"]}
const L = text => ec.l10n.localize(text)
const sizeText = value => {
    const size = value == null ? NaN : Number(value)
    if (Number.isNaN(size)) return ""
    if (size < 1024) return size + " B"
    if (size < 1048576) return (size / 1024).toFixed(1) + " KB"
    return size < 1073741824 ? (size / 1048576).toFixed(1) + " MB" : (size / 1073741824).toFixed(1) + " GB"
}
const extensionOf = name => /\.([^./]+)$/.exec(name)?.[1].toLowerCase() || ""

// In a run of an agent, as Assist's screen tool, or a session narrowed for one.
const inAgentRun = () => !!ec.user.agentAtWork || (ec.factory.hasFeature("llm") && ec.llm.inAgentRun())
// Also agent-apps, a program that drives the terminal with a person's sign-in.
const isAgent = () => ec.screen.isAgentRender() || inAgentRun()

// A read whose refusal is an answer: {out, error}, the caller's transaction left as it is.
function ask(name, parameters) {
    ec.message.pushErrors()
    try {
        const out = ec.service.sync().name(name).parameters(parameters).requireNewTransaction(true).call() || {}
        return ec.message.hasError() ? {out: {}, error: ec.message.errorsString} : {out, error: null}
    } finally {
        ec.message.clearErrors()
        ec.message.popErrors()
    }
}

// What a text of the drive is to the editor: {text, digest, crlf} or, where it is not to be edited here, why (refusal).
function readText({driveId, path}) {
    const {out, error} = ask(DRIVES + "get#ItemText", {driveId, path})
    // no text whatever its name says is told as a file with no preview
    if (error || out.text.includes("\0")) return {text: null, refusal: error}
    const text = out.text.replace(/\r\n/g, "\n")
    // what the save does with line ends of both kinds (create#TextFile), and what a tab is in the editor
    const notes = [[/(^|[^\r])\n/.test(out.text) && text.length < out.text.length, "The lines of this file end in two ways. A line you change takes the way that most have."],
        [text.includes("\t"), "A tab in this file shows as one space here, and the Tab key adds spaces."]]
    const isWhole = !UNSHOWN.test(text) && ec.resource.digestText(out.text) === out.digest
    return {text, digest: out.digest, crlf: out.crlf === true, notes: notes.filter(([is]) => is).map(([, note]) => L(note)).join(" "),
        refusal: isWhole ? null : L("This file has characters that a terminal does not show, so it is not edited here.")}
}

/** What the screen shows of the file at path, for the current user: note alone where there is nothing of it to show. A file that is
 *  not there and one that is not the user's to see are told alike. An agent is shown what fileFor lets it open (no records drive, no
 *  mirror, no folder of the server) and edits nothing; in a run it reads no file here, only one its user gave it. */
function view({driveId, path, sheetName}) {
    const source = {kind: "drive", driveId, path}
    const missing = {note: L("This file is not there, or you may not open it.")}
    if (inAgentRun()) return {note: L("An agent does not read files on this page. A user can add the file to the conversation.")}
    if (isAgent()) {
        const {fileFor} = ec.resource.script("component://framework/service/org/moqui/resource/DocumentSources.js")
        const file = fileFor(source, {infoOnly: true})
        if (file.reasonCode) return {note: file.message}
    }
    // recent for the user, as an open in the browser is
    const info = ask(FILES + "get#ResourceInfo", {driveId, path, opened: true}).out.resource
    if (!info || info.isDirectory) return missing
    const {drive, canWrite} = ask(FILES + "get#DriveAccess", {driveId, path: info.path}).out
    const name = info.name
    const shown = {name, path: info.path, source, kind: "none", sizeText: sizeText(info.size), modified: info.modified, language: "plain"}
    // a record's files are changed on the record
    const mayEdit = canWrite === true && info.isText && drive.driveKindEnumId !== "RdkRecords" && !isAgent()
    const isLarge = Number(info.size) > MOST_BYTES
    if (mayEdit && isLarge) shown.editNote = L("This file is too large to edit in a terminal. Edit it in the browser.")
    if (info.isText && !isLarge) {
        const read = readText(info)
        if (mayEdit) shown.editNote = read.refusal
        if (read.text != null) {
            const lines = read.text.split("\n").length
            if (mayEdit && lines > MOST_LINES) shown.editNote = L("This file is too large to edit in a terminal. Edit it in the browser.")
            const language = Object.keys(languages).find(key => languages[key].includes(extensionOf(name)))
            Object.assign(shown, {kind: "text", text: read.text, lines, language: language || "plain"})
            if (mayEdit && !shown.editNote)
                shown.edit = {expectedDigest: read.digest, crlf: String(read.crlf), notes: read.notes, isVersioned: drive.isVersioned === true}
            return shown
        }
    }
    if (!info.isText && ["image", "video", "audio", "pdf"].includes(kindOf(name, false).fileType)) {
        shown.note = L("Pictures, PDF files and recordings are not shown in a terminal. Download the file, or open it in the browser.")
        return shown
    }
    const {out, error} = ask(FILES + "get#Preview", {driveId, path: info.path, sheetName: sheetName || null})
    const cut = value => { const text = String(value ?? ""); return text.length > MOST_CELL ? text.slice(0, MOST_CELL - 3) + "..." : text }
    if (out.kind === "text") {
        Object.assign(shown, {kind: "text", text: out.text || "", lines: String(out.text || "").split("\n").length})
        if (out.truncated ?? shown.text.length >= 4000) shown.moreNote = L("The first part of the file; download it for the rest.")
    } else if (out.kind === "spreadsheet") {
        const [head = [], ...rows] = Array.from(out.rows || []).map(row => Array.from(row).map(cut))
        Object.assign(shown, {kind: "spreadsheet", columns: head, rows, sheetName: out.sheetName, sheetNames: Array.from(out.sheetNames || []).slice(0, MOST_NAMES)})
        if (!head.length) shown.note = L("This sheet is empty")
        if (out.truncated) shown.moreNote = L("The first rows and columns of the sheet; download it for the rest.")
    } else if (out.kind === "archive") {
        const rows = Array.from(out.rows || [])
        Object.assign(shown, {kind: "archive", nameList: rows.slice(0, MOST_NAMES).map(([itemName, size]) => ({itemName, itemSize: sizeText(size)}))})
        if (!rows.length) shown.note = L("This archive is empty")
        if (out.truncated || rows.length > MOST_NAMES) shown.moreNote = L("The first names of the archive; download it for the rest.")
    } else {
        const reason = reasonOf(error ? "unavailable" : out.reasonCode)
        shown.note = out.advice || adviceFor(name) || reason?.text || L("No preview of this kind of file")
        shown.again = !out.advice && !!reason?.again
    }
    return shown
}

/** The save of the editor's text as the browser's editor makes it (Files.xml saveText): over the file as it was read alone, and
 *  with anyway over what someone else saved meanwhile. A refusal and a conflict are errors, with which a terminal keeps the text. */
function save({driveId, path, text, versionNote, expectedDigest, crlf, anyway}) {
    const error = message => { ec.message.addError(message) }
    const {drive} = ask(FILES + "get#DriveAccess", {driveId, path}).out
    if (!drive || !path || !expectedDigest || isAgent() || drive.driveKindEnumId === "RdkRecords") return error(L("You may not change this file here"))
    const write = parameters => ec.service.sync().name(DRIVES + "create#TextFile")
        .parameters({driveId, path, text: text ?? "", versionNote: versionNote || null, crlf, ...parameters}).call() || {}
    let out = write({replace: true, expectedDigest})
    if (ec.message.hasError()) return
    if (out.conflict && anyway) {
        // over the file as it was then, or anew where it was
        const slash = path.lastIndexOf("/")
        out = out.gone ? write({path: slash < 0 ? "" : path.slice(0, slash), name: path.slice(slash + 1)}) : write({replace: true, expectedDigest: out.currentDigest})
        if (ec.message.hasError()) return
    }
    if (out.conflict) return error([L(out.gone ? "Someone moved or deleted this file after you opened it." : "Someone changed this file after you opened it."),
        L("Your text is kept here and not saved.")].join(" "))
    ec.message.addMessage(L("Saved"), "success")
}

;({view, save, sizeText})
