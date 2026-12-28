// The real Files view with made-up answers: a file's menu has the screens that take its kind and a picture its markup, and its text editor
// goes by the file's name.
// Run ./moq test-client mr-boss --offline --spec FilesOpeners
spec({server: false, timeout: 15})

// the view on a page of its own, with window.answers by transition name (else {}) and window.calls of what was asked
function filesPage(viewport) {
    const page = browser.newPage({viewport})
    page.setContent(`<!doctype html><html><head><link rel="stylesheet" href="/libs/quasar/quasar.prod.css">
        <link rel="stylesheet" href="/css/WebrootVue.qvt.css"></head><body>
        <header id="top" style="height:51px"></header>
        <main class="q-page m-layout-page q-pa-sm"><div id="app"></div></main></body></html>`)
    for (const src of ["/libs/vue/vue.global.prod.js", "/libs/quasar/quasar.umd.prod.js", "/js/MoquiLib.js", "/js/WebrootExt.js", "/js/WebrootVue.qvt.js"]) page.addScript(src)
    page.evaluate(files.read("test/client/pages/FilesPage.js"))
    return page
}

feature("a file's menu and its preview open the screens of the user's apps that take its kind, and a picture's its markup, the preview closed first", {
    when() {
        const page = filesPage({width: 1080, height: 900})
        // no picture is there for the markup
        page.allowProblems(/404[^\n]*\/Files\/(download|thumb)/)
        page.waitFor(() => vm.$refs.files.rail.loaded)
        const menu = page.evaluate(() => {
            const files = vm.$refs.files, went = []
            const opener = (name, label, extensions, dialog, app = "Hub") => ({name, label, icon: null, url: `/qapps/${app}/${name}`, extensions, dialog})
            moqui.webrootVue = {basePath: "/apps", linkBasePath: "/qapps", setUrl: url => went.push(url), shellLoadPath: url => url.replace("/qapps/", "/apps/"),
                shellData: {apps: [{name: "Hub", providers: {fileOpeners: [opener("sheet", "Open in a sheet", ["csv"]), opener("page", "Make a page", ["csv", "md"], true)]}},
                    {name: "Insights", providers: {fileOpeners: [opener("sheet", "Open in Insights", ["csv", "xlsx"], false, "Insights")]}}]}}
            window.row = {driveId: "DR", path: "Docs/rates.csv", name: "rates.csv", fileType: "text"}
            const openers = row => files.rowActions(row).filter(action => action.key.startsWith("opener:")).map(action => action.label)
            files.runRowAction("opener:sheet", row)
            const book = {...row, path: "Docs/rates.xlsx", name: "rates.xlsx"}
            files.runRowAction("opener:sheet", book)
            const shown = {file: openers(row), book: openers(book), other: openers({...row, name: "rates.zip"}), folder: openers({...row, isDirectory: true}), pending: openers({...row, pending: true})}
            files.openPreview(row)
            return {...shown, went}
        })
        page.getByRole("button", {name: "Open with rates.csv", exact: true}).click()
        page.locator('[data-file-opener="page"]').click()
        const dialog = page.waitFor(() => moqui.webrootVue.quickCreateShow && {open: vm.$refs.files.preview.open, url: moqui.webrootVue.quickCreateUrl})
        const pictures = page.evaluate(async () => {
            const files = vm.$refs.files
            window.photo = {driveId: "DR", path: "Docs/shelf.v2.jpg", name: "shelf.v2.jpg", fileType: "image"}
            const keys = () => ["a.png", "a.HEIC", "a.tif", "a.svg", "a.pdf"].map(name => files.rowActions({...photo, name}).map(action => action.key).filter(key => /markUp|savePng/.test(key)).join())
            const reader = keys()
            files.rail.drives = [{driveId: "DR", canWrite: true}]
            files.$root.currentParameters = {view: "recent"}
            await Vue.nextTick()
            const writer = keys()
            moqui.notifyMessages = () => {}
            files.openPreview(photo)
            return {reader, writer}
        })
        page.getByRole("button", {name: "Mark up", exact: true}).click()
        const over = page.waitFor(() => document.querySelector(".m-image-markup") && {dialogs: document.querySelectorAll(".q-dialog").length, name: document.querySelector(".m-image-markup strong").innerText})
        // it stays until the copy is kept
        const saves = page.evaluate(async () => {
            const files = vm.$refs.files, sent = [], real = window.XMLHttpRequest
            window.XMLHttpRequest = class {
                upload = {}
                open() {}
                setRequestHeader() {}
                getResponseHeader() { return null }
                send(form) {
                    const file = form.get("contentFile")
                    sent.push([form.get("driveId"), form.get("path"), form.get("conflictPolicy"), file.name, file.type])
                    Object.assign(this, sent.length === 1 ? {status: 400, responseText: '{"errors": "The drive is full"}'} : {status: 200, responseText: '{"uploadedList": [{"outcome": "created"}]}'})
                    setTimeout(() => this.onload(), 0)
                }
            }
            const open = []
            for (let i = 0; i < 2; i++) {
                files.saveMarkup(new Blob(["png"]))
                await new Promise(resolve => setTimeout(resolve, 20))
                open.push(!!files.markup.row)
            }
            window.XMLHttpRequest = real
            return {sent, open}
        })
        page.waitFor(() => !document.querySelector(".m-image-markup"))
        page.close()
        return {menu, dialog, pictures, over, saves}
    },
    then({menu, dialog, pictures, over, saves}) {
        pictures.reader == ["", "", "", "", ""]
        pictures.writer == ["markUp", "markUp,savePng", "markUp,savePng", "", ""]
        over == {dialogs: 1, name: "shelf.v2.jpg"}
        saves.sent == Array(2).fill(["DR", "Docs", "keepBoth", "shelf.v2 (marked).png", "image/png"])
        saves.open == [true, false]
        const source = "?fileSource=" + encodeURIComponent('{"kind":"drive","driveId":"DR","path":"Docs/rates.csv"}')
        menu.file == ["Open in a sheet", "Make a page"]
        // the first app's sheet does not take it, the second's of the same name does
        menu.book == ["Open in Insights"]
        menu.other.length == 0
        menu.folder.length == 0
        menu.pending.length == 0
        menu.went == ["/qapps/Hub/sheet" + source, "/qapps/Insights/sheet" + source.replace("rates.csv", "rates.xlsx")]
        dialog.url == "/apps/Hub/page" + source
        !dialog.open
    }
})

feature("a file is edited by its name: markdown, plain text or code, also as a new file is named; a table and a picture say it is their text, and an SVG is drawn from it", {
    when() {
        const page = filesPage({width: 1080, height: 900})
        const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="20"><rect width="40" height="20" fill="#0a0"/></svg>'
        const first = page.evaluate(async svg => {
            const files = vm.$refs.files
            answers.text = params => /svg$/.test(params.path) ? {text: svg} : {text: "BEGIN:VCALENDAR\nEND:VCALENDAR", digest: "D1", crlf: true}
            answers.saveText = () => ({newPath: "days.ics"})
            const row = (name, fileType, more) => ({driveId: "DR", path: name, name, fileType, isEditableText: true, icon: "sym_o_draft", ...more})
            files.rail.drives = [{driveId: "DR", canWrite: true}]
            files.$root.currentParameters = {view: "recent"}
            await Vue.nextTick()
            const labels = [row("a.csv", "spreadsheet"), row("a.svg", "image"), row("a.sql", "other"), row("a.xlsx", "spreadsheet", {isEditableText: false})]
                .map(row => files.canEditText(row) ? files.editLabel(row) : "")
            files.openPreview(Vue.reactive(row("a.svg", "image")))
            return {labels, thumb: files.hasThumb(row("a.svg", "image")), types: ["a.md", "a.txt", "a.LOG", "noname", "a.ics", "a.csv"].map(files.editorType)}
        }, svg)
        const drawn = page.waitFor(() => {
            const image = document.querySelector('img[alt="a.svg"]')
            return image?.src.startsWith("data:image/svg+xml") && image.naturalWidth === 40
        })
        // a new file starts as plain text and becomes code by its name, for which the code editor loads
        page.evaluate(() => { Object.assign(vm.$refs.files.editor, {open: true, isNew: true, name: "Untitled.txt", text: "select 1"}); return true })
        page.waitFor(() => document.querySelector('textarea[name="textBody"]')?.value === "select 1")
        page.evaluate(() => { vm.$refs.files.editor.name = "query.sql"; return true })
        page.waitFor(() => document.querySelector(".cm-content")?.innerText.includes("select 1"))
        page.evaluate(() => { vm.$refs.files.openEditor({driveId: "DR", path: "days.ics", name: "days.ics"}); return true })
        page.waitFor(() => document.querySelector(".cm-content")?.innerText.includes("END:VCALENDAR"))
        // an Escape that closes the editor's search is not the dialog's too, and one with nothing to close in the editor is
        const search = () => page.evaluate(() => [!!document.querySelector(".cm-search"), vm.$refs.files.editor.open])
        page.locator(".cm-content").click()
        page.keyboard.press(page.evaluate(() => (/Mac/.test(navigator.platform) ? "Meta+f" : "Control+f")))
        const searching = search()
        page.keyboard.press("Escape")
        const closed = search()
        page.locator(".cm-content").fill("BEGIN:VCALENDAR\nVERSION:2.0\nEND:VCALENDAR")
        page.getByRole("button", {name: "Save", exact: true}).click()
        page.waitFor(() => calls.some(call => call.name === "saveText") && !vm.$refs.files.editor.open)
        const saved = page.evaluate(() => calls.find(call => call.name === "saveText").params)
        page.evaluate(() => { vm.$refs.files.openEditor({driveId: "DR", path: "days.ics", name: "days.ics"}); return true })
        page.waitFor(() => document.querySelector(".cm-content")?.innerText.includes("END:VCALENDAR"))
        page.locator(".cm-content").click()
        page.keyboard.press("Escape")
        const left = page.waitFor(() => !vm.$refs.files.editor.open)
        page.close()
        return {first, drawn, saved, searches: [searching, closed], left}
    },
    then({first, drawn, saved, searches, left}) {
        first.labels == ["Edit as text", "Edit as text", "Edit", ""]
        first.thumb == false
        first.types == ["md", null, null, null, "code", "code"]
        !!drawn
        searches == [[true, true], [false, true]] && !!left
        [saved.text, saved.crlf, saved.expectedDigest] == ["BEGIN:VCALENDAR\nVERSION:2.0\nEND:VCALENDAR", "true", "D1"]
    }
})
