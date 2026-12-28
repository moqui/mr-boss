// The real Files view with made-up answers: it fills its page even when space is reserved without resizing the browser, and its
// text editor keeps a text whose save was not taken and goes by the file's name.
// Run ./moq test-client mr-boss --offline --spec FilesLayout
spec({server: false, timeout: 15})

// the view on a page of its own, with window.answers by transition name (else {}) and window.calls of what was asked
function filesPage(viewport) {
    const page = browser.newPage({viewport})
    page.setContent(`<!doctype html><html><head><link rel="stylesheet" href="/libs/quasar/quasar.prod.css">
        <link rel="stylesheet" href="/css/WebrootVue.qvt.css"></head><body>
        <header id="top" style="height:51px"></header>
        <main class="q-page m-layout-page q-pa-sm"><div id="app"></div></main></body></html>`)
    for (const src of ["/libs/vue/vue.global.prod.js", "/libs/quasar/quasar.umd.prod.js", "/js/MoquiLib.js", "/js/WebrootExt.js", "/js/WebrootVue.qvt.js"]) page.addScript(src)
    page.evaluate(async () => {
        const text = await (await fetch("/files/component/mr-boss/screen/Commons/Files.qvue")).text()
        const part = tag => text.slice(text.indexOf("<" + tag + ">") + tag.length + 2, text.lastIndexOf("</" + tag + ">"))
        const module = {}
        new Function("module", part("script"))(module)
        window.answers = {}
        window.calls = []
        moqui.request = async (url, options) => {
            const name = url.split("/").pop(), params = {...options?.params}
            calls.push({name, params})
            return {json: answers[name] ? await answers[name](params) : {}}
        }
        const app = Vue.createApp({
            data() { return {basePath: "/apps", linkBasePath: "/qapps", currentPathList: ["Commons", "Files"], currentParameters: {}} },
            methods: {addSubscreen() {}},
            template: '<files-screen ref="files"/>'
        })
        app.use(Quasar)
        // where what loads later, as the code editor, is registered
        moqui.qvt.app = app
        Object.entries({...moqui.qvt.components, ...moqui.qvtComponents}).forEach(([name, component]) => app.component(name, component))
        app.component("files-screen", Object.assign(module.exports, {template: part("template")}))
        window.vm = app.mount("#app")
        return true
    })
    return page
}

feature("Files follows the page bottom and the edge of the reserved area in the same window", {
    expect() {
        const page = filesPage({width: 1080, height: 1920})
        page.waitFor(() => document.querySelector(".boss-files-frame")?.getBoundingClientRect().bottom === innerHeight)
        // The empty child screen below the browser used to add a second scrollable page.
        page.evaluate(() => document.documentElement.scrollHeight === innerHeight)
        page.evaluate(() => {
            document.body.classList.add("m-layout-open")
            document.body.style.setProperty("--m-layout-height", "1449px")
            return true
        })
        page.waitFor(() => document.querySelector(".boss-files-frame").getBoundingClientRect().bottom === innerHeight - 420)
        // Wait out Files' one-time delayed measurement before changing the reserved space again.
        page.evaluate(async () => {
            await new Promise(resolve => setTimeout(resolve, 350))
            document.body.style.setProperty("--m-layout-height", "1609px")
            return true
        })
        page.waitFor(() => document.querySelector(".boss-files-frame").getBoundingClientRect().bottom === innerHeight - 260)
        page.evaluate(() => {
            const page = document.querySelector(".m-layout-page")
            return page.scrollHeight === page.clientHeight
        })
        page.evaluate(() => getComputedStyle(document.querySelector(".m-layout-page")).paddingBottom === "0px")
        page.close()
    }
})

feature("a text edit that meets someone else's save keeps the editor and its text, open until the answer: Compare, also of a text edited since, and Save anyway over what was compared", {
    when() {
        const page = filesPage({width: 1080, height: 900})
        const html = text => `<table class="moqui-diff"><tbody><tr class="diff-ins"><td class="code">${text}</td></tr></tbody></table>`
        page.evaluate(([first, second, edited]) => {
            // two others save one after the other, then the file is moved away
            const met = [{changed: true, gone: false, digest: "D2", diff: {html: first, stats: {insertions: 1, deletions: 0}}},
                {changed: true, gone: false, digest: "D3", diff: {html: second, stats: {insertions: 2, deletions: 0}}}, {changed: true, gone: true}, {newPath: "Docs/plan.txt"}]
            answers.text = () => ({text: "as it was", digest: "D1"})
            // the first answer waits for the spec
            answers.saveText = params => params.expectedDigest === "D1" ? new Promise(resolve => { window.answer = () => resolve(met.shift()) }) : met.shift()
            // one more save by someone else, met by Compare
            const newer = digest => ({gone: false, digest, diff: {html: edited, stats: {insertions: 1, deletions: 0}}})
            answers.compareText = params => params.text === "left" ? new Promise(resolve => { window.compared = () => resolve(newer("D9")) }) : newer("D2b")
            vm.$refs.files.openEditor({driveId: "DR", path: "Docs/plan.txt", name: "plan.txt"})
            return true
        }, [html("theirs"), html("a third one's"), html("mine and theirs")])
        const button = name => page.getByRole("button", {name, exact: true})
        const area = page.locator('textarea[name="textBody"]')
        const seen = () => page.evaluate(() => ({open: vm.$refs.files.editor.open, text: document.querySelector('textarea[name="textBody"]')?.value,
            banner: document.querySelector(".boss-files-changed")?.innerText || "", compares: calls.filter(call => call.name === "compareText").map(call => call.params), saves: calls.filter(call => call.name === "saveText").map(call => call.params)}))
        const saves = count => page.waitFor(count => calls.filter(call => call.name === "saveText").length === count && !vm.$refs.files.editor.saving, {arg: count})
        area.fill("mine")
        button("Save").click()
        // it does not close while its save is on its way
        page.waitFor(() => !!window.answer)
        button("Close dialog").click()
        page.evaluate(async () => { await new Promise(resolve => setTimeout(resolve, 50)); answer(); return true })
        saves(1)
        const met = seen()
        // Compare and out of it again with Esc, which once more leaves the editor open
        const compare = text => {
            button("Compare").click()
            page.waitFor(text => document.querySelector(".moqui-diff")?.innerText.trim() === text, {arg: text})
            page.keyboard.press("Escape")
            page.waitFor(() => !document.querySelector(".moqui-diff"))
        }
        compare("theirs")
        page.keyboard.press("Escape")
        page.evaluate(async () => { await new Promise(resolve => setTimeout(resolve, 50)); return true })
        const escaped = seen()
        // edited since, and Compare left before its answer comes: that one was never seen, so Save anyway does not go by it
        area.fill("left")
        button("Compare").click()
        page.waitFor(() => !!window.compared)
        page.keyboard.press("Escape")
        page.waitFor(() => !vm.$refs.files.diff.open)
        const left = page.evaluate(async () => {
            compared()
            await new Promise(resolve => setTimeout(resolve, 50))
            const {editor, diff} = vm.$refs.files
            return {open: diff.open, digest: editor.changed.digest}
        })
        // compared again
        area.fill("mine and theirs")
        compare("mine and theirs")
        const compared = seen()
        button("Save anyway").click()
        saves(2)
        const again = seen()
        button("Save anyway").click()
        saves(3)
        const gone = seen()
        const compareGone = button("Compare").count()
        button("Save anyway").click()
        saves(4)
        const done = seen()
        page.close()
        return {met, escaped, left, compared, again, gone, compareGone, done}
    },
    then({met, escaped, left, compared, again, gone, compareGone, done}) {
        met.open
        met.text == "mine"
        met.banner.includes("Someone changed this file after you opened it. Your text is kept here and not saved.")
        met.saves[0].expectedDigest == "D1"
        met.saves[0].text == "mine"
        escaped.open
        escaped.text == "mine"
        // the save's own answer was shown
        escaped.compares.length == 0
        !left.open
        left.digest == "D2"
        compared.open
        compared.compares.length == 2
        compared.compares[1].path == "Docs/plan.txt"
        compared.compares[1].text == "mine and theirs"
        compared.saves.length == 1
        again.open
        again.text == "mine and theirs"
        again.saves[1].expectedDigest == "D2b"
        gone.open
        gone.text == "mine and theirs"
        gone.banner.includes("Someone moved or deleted this file after you opened it.")
        gone.saves[2].expectedDigest == "D3"
        compareGone == 0
        // made anew, where it was
        done.saves[3].path == "Docs"
        done.saves[3].name == "plan.txt"
        done.saves[3].text == "mine and theirs"
        done.saves[3].replace == null
        !done.open
    }
})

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

feature("Save anyway and Replace say that the old file stays as a version only on a drive that keeps versions", {
    when() {
        const page = filesPage({width: 1080, height: 900})
        page.waitFor(() => vm.$refs.files.rail.loaded)
        page.evaluate(() => {
            // the rail has not the drive of which the user has only a folder
            vm.$refs.files.rail.drives = [{driveId: "KEEPS", isVersioned: true}, {driveId: "DISK", isVersioned: false}]
            answers.folder = ({driveId}) => ({fileList: [], folder: {path: "", canWrite: true, canUpload: true}, drive: {driveId, isVersioned: driveId !== "DISK"}})
            answers.uploadCheck = () => ({conflictList: [{name: "plan.txt", path: "plan.txt"}]})
            answers.text = () => ({text: "as it was", digest: "D1"})
            answers.saveText = () => ({changed: true, gone: false, digest: "D2"})
            // the words shown over a button, if any
            window.button = name => [...document.querySelectorAll(".q-dialog button")].find(item => item.innerText.trim().endsWith(name))
            window.over = async name => {
                const button = window.button(name)
                button.dispatchEvent(new PointerEvent("pointerenter", {pointerType: "mouse"}))
                await new Promise(resolve => setTimeout(resolve, 100))
                const text = document.querySelector(".q-tooltip")?.innerText || ""
                button.dispatchEvent(new PointerEvent("pointerleave", {pointerType: "mouse"}))
                return text
            }
            return true
        })
        const dialog = name => page.waitFor(name => !!button(name), {arg: name})
        const closed = () => page.waitFor(() => !document.querySelector(".q-dialog") && !document.querySelector(".q-tooltip"))
        const seen = {}
        for (const driveId of ["KEEPS", "DISK", "SHARED"]) {
            page.evaluate(driveId => { vm.currentParameters = {drive: driveId}; return true }, driveId)
            page.waitFor(driveId => vm.$refs.files.drive?.driveId === driveId && !vm.$refs.files.loading, {arg: driveId})
            page.evaluate(async driveId => {
                const files = vm.$refs.files
                files.openEditor({driveId, path: "plan.txt", name: "plan.txt"})
                await new Promise(resolve => setTimeout(resolve, 0))
                files.saveEditor(false)
                return true
            }, driveId)
            dialog("Save anyway")
            const anyway = page.evaluate(() => over("Save anyway"))
            page.evaluate(() => { vm.$refs.files.editor.open = false; return true })
            closed()
            page.evaluate(() => { vm.$refs.files.startUpload([{file: {name: "plan.txt"}}]); return true })
            dialog("Replace")
            seen[driveId] = [anyway, page.evaluate(() => over("Replace"))]
            page.evaluate(() => { vm.$refs.files.resolveConflicts(null); return true })
            closed()
        }
        page.close()
        return seen
    },
    then(seen) {
        seen.KEEPS.join() == "The old file stays as a version,The old file stays as a version"
        seen.SHARED.join() == "The old file stays as a version,The old file stays as a version"
        seen.DISK.join() == ","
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
        page.keyboard.press("Control+f")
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
