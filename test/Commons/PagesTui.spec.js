// The pages of Knowledge and the notes in a terminal (screen/Commons/KnowledgeTui.xml and NotesTui.xml, service/ironstone/commons/
// KnowledgeServices.xml get#PageLive, get#PageEdit, rewrite#Page): a page someone writes is read as they write it, with who they are;
// who may change it saves their own text of it, or of a section, with what others wrote meanwhile in it; where both changed the same
// lines nothing is written until they say so. Bob Developer, who may only read the handbook, is told what the browser tells him.
// Run: ./moq test mr-boss --spec PagesTui
const commons = "component://mr-boss/screen/Commons.xml"
const RUN = Date.now().toString(36).slice(-3).toUpperCase()

const call_ = (path, parameters, method, mode) => {
    const test = ec.screen.makeTest().rootScreen(commons)
    const str = (mode ? test.renderMode(mode) : test).render(path, parameters || {}, method || null)
    ec.message.clearErrors()
    return { errors: str.errorMessages.join(" | "), output: String(str.output || "") }
}
function sys(run) {
    const wasDisabled = ec.artifactExecution.disableAuthz()
    try { return run() } finally { if (!wasDisabled) ec.artifactExecution.enableAuthz() }
}
function as(username, run) {
    login(username)
    try { return run() } finally { login("john.doe") }
}
const service = (name, parameters) => {
    const out = sys(() => ec.service.sync().name(name).parameters(parameters).call()) || {}
    const errors = ec.message.errorsString
    ec.message.clearErrors()
    return { ...out, errors }
}
const pages = "ironstone.commons.KnowledgeServices."
const editing = (parameters) => service(pages + "get#PageEdit", parameters)
const fileText = (wikiPageId) => service(pages + "get#PageView", { wikiPageId }).page.text
/** Someone else's edit of the page where it is edited together. */
const write = (username, wikiPageId, from, to) => as(username, () => service("org.moqui.resource.CollabServices.edit#CollabPage", {
    documentKey: "WikiPage:" + wikiPageId, rewrite: { from, to } }))
/** The nodes of a terminal's screen. */
function nodes(output) {
    const all = []
    const walk = (node) => {
        if (Array.isArray(node)) return node.forEach(walk)
        if (!node || typeof node !== "object") return
        if (node.t) all.push(node)
        Object.values(node).forEach(walk)
    }
    walk(JSON.parse(output))
    return all
}

spec({ setupSpec() { login("john.doe") }, cleanup() { login("john.doe") } })

const TEXT = `# Terminal page ${RUN}\n\nFirst words.\n\n## Tasks\n\n- one\n- two\n\n## Notes\n\nNone.\n`

feature("a page that someone writes is read as they write it, and written together with them", {
    when() {
        const { wikiPageId } = service(pages + "save#Page", { wikiSpaceId: "BOSSKB", pagePath: `Terminal page ${RUN}`, pageText: TEXT })
        const at = { wikiPageId, wikiSpaceId: "BOSSKB", pagePath: `Terminal page ${RUN}` }
        const quiet = service(pages + "get#PageLive", { wikiPageId })
        const opened = editing({ wikiPageId })
        write("joe.developer", wikiPageId, TEXT, TEXT.replace("None.", "See [[Policies]]."))
        const live = call_("KnowledgeTui", { wikiPageId }, null, "tui")
        const file = fileText(wikiPageId)

        const save = (parameters) => call_("KnowledgeTui/savePage", { ...at, ...parameters }, "post")
        const saved = save({ pageText_base: opened.editing.pageText, pageText: TEXT.replace("First words.", "My words."), versionNote: "From a terminal" })
        const both = fileText(wikiPageId)
        const saidNow = service(pages + "get#PageLive", { wikiPageId })
        const versions = service(pages + "get#PageView", { wikiPageId }).page.versionCount

        // a section, while another is changed; then the same line by both
        const part = editing({ wikiPageId, section: "Tasks" })
        write("joe.developer", wikiPageId, both, both.replace("My words.", "Our words."))
        const section = save({ section: "Tasks", pageText_base: part.editing.pageText, pageText: part.editing.pageText.replace("- one", "- one, done") })
        const more = fileText(wikiPageId)
        write("joe.developer", wikiPageId, more, more.replace("- two", "- two by Joe"))
        const mine = { pageText_base: more, pageText: more.replace("- two", "- two by John").replace("Our words.", "Our own words.") }
        const clash = save(mine)
        const kept = service(pages + "get#PageLive", { wikiPageId }).text
        const over = save({ ...mine, mine: "Y" })
        return { quiet, opened, live, file, saved, both, saidNow, versions, part, section, more, clash, kept, over, last: fileText(wikiPageId),
            gone: editing({ wikiPageId, section: "Nowhere" }) }
    },
    then({ quiet, opened, live, file, saved, both, saidNow, versions, part, section, more, clash, kept, over, last, gone }) {
        quiet.text == null
        opened.errors == ""
        opened.editing.pageText == TEXT
        opened.sectionList.map((one) => one.section) == [`Terminal page ${RUN}`, "Tasks", "Notes"]
        live.errors == ""
        nodes(live.output).filter((node) => node.t === "markdown").map((node) => node.live) == [true]
        nodes(live.output).find((node) => node.t === "markdown").text.includes("See [Policies](")
        nodes(live.output).some((node) => node.text === "Being edited by Joe Developer: this is the text as it is written.")
        nodes(live.output).filter((node) => node.t === "dynamicDialog").map((node) => node.button) == ["Edit", "Edit a section"]
        file == TEXT
        saved.errors == ""
        both == TEXT.replace("First words.", "My words.").replace("None.", "See [[Policies]].")
        // all of it is in a version
        saidNow.text == null
        versions == 2
        part.editing.pageText == "## Tasks\n\n- one\n- two\n"
        section.errors == ""
        more == both.replace("My words.", "Our words.").replace("- one", "- one, done")
        clash.errors.includes("Joe Developer changed the same lines of this page.")
        clash.errors.includes('It is now: "- two by Joe". Your text is kept here.')
        kept == more.replace("- two", "- two by Joe")
        over.errors == ""
        last == more.replace("- two", "- two by John").replace("Our words.", "Our own words.")
        gone.errors.includes("Someone took this section out of the page")
    },
})

feature("a page that is a file with no document is saved when nobody else changed the file", {
    when() {
        const dir = `spec-pages-tui-${RUN}`
        const file = () => ec.resource.getLocationReference(`runtime://tmp/${dir}/README.md`)
        sys(() => {
            file().putText("# Folder home\n")
            ec.entity.makeValue("moqui.resource.wiki.WikiSpace").setAll({ wikiSpaceId: `SPKT${RUN}`, description: "Spec terminal folder",
                rootPageLocation: `runtime://tmp/${dir}` }).create()
        })
        try {
            const at = { wikiSpaceId: `SPKT${RUN}`, pagePath: "" }
            const opened = editing(at)
            sys(() => file().putText("# Folder home\n\nBy hand.\n"))
            const mine = { ...at, pageText_base: opened.editing.pageText, pageText: "# Folder home\n\nMine.\n" }
            const clash = call_("KnowledgeTui/savePage", mine, "post")
            const kept = sys(() => file().getText())
            const again = call_("KnowledgeTui/savePage", { ...mine, pageText_base: kept, pageText: kept + "\nMine too.\n" }, "post")
            return { opened, clash, kept, again, last: sys(() => file().getText()) }
        } finally { sys(() => ec.resource.makeChangeSet("runtime://tmp").delete(dir).commit(null)) }
    },
    then({ opened, clash, kept, again, last }) {
        opened.errors == ""
        opened.editing.pageText == "# Folder home\n"
        clash.errors.includes("Someone saved this page since you opened it. Your text is kept here.")
        kept.includes("By hand.")
        again.errors == ""
        last.includes("By hand.")
        last.includes("Mine too.")
    },
})

feature("who may only read a page is refused with the browser's words, and a note is its user's alone", {
    when() {
        const wikiPageId = service(pages + "save#Page", { wikiSpaceId: "BOSSKB", pagePath: `Read only ${RUN}`, pageText: TEXT }).wikiPageId
        const bob = as("bob.developer", () => ({ opened: editing({ wikiPageId }),
            saved: call_("KnowledgeTui/savePage", { wikiPageId, pageText_base: TEXT, pageText: "Mine\n" }, "post"),
            browser: call_("Knowledge/savePage", { wikiPageId, pageText: "Mine\n" }, "post") }))
        const noteId = service(pages + "create#Note", { title: `Terminal note ${RUN}` }).wikiPageId
        const start = editing({ wikiPageId: noteId, notesOnly: true })
        write("john.doe", noteId, start.editing.pageText, start.editing.pageText + "\nFrom the browser.\n")
        const live = call_("NotesTui", { wikiPageId: noteId }, null, "tui")
        const saved = call_("NotesTui/saveNote", { wikiPageId: noteId, pageText_base: start.editing.pageText, pageText: "Mine first.\n\n" + start.editing.pageText }, "post")
        return { bob, page: fileText(wikiPageId), live, saved, note: fileText(noteId),
            other: as("joe.developer", () => call_("NotesTui/saveNote", { wikiPageId: noteId, pageText: "Joe's" }, "post")),
            page_: call_("NotesTui/saveNote", { wikiPageId, pageText_base: TEXT, pageText: "Mine\n" }, "post") }
    },
    then({ bob, page, live, saved, note, other, page_ }) {
        bob.opened.editing == null
        bob.opened.errors.includes("You may not change this page")
        bob.saved.errors.includes("You may not change this page")
        bob.browser.errors.includes("You may not change this page")
        page == TEXT
        live.errors == ""
        nodes(live.output).find((node) => node.t === "markdown").text.includes("From the browser.")
        nodes(live.output).some((node) => node.text === "Being edited by you: this is the text as it is written.")
        saved.errors == ""
        note.startsWith("Mine first.")
        note.includes("From the browser.")
        other.errors.includes("Page not found")
        page_.errors.includes("Note not found")
    },
})
