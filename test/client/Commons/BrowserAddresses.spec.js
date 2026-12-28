// What the browser fetches itself, a picture or a download, has no header that says what the page is of, so its address does
// (moqui.withPageParameters, mr-moqui docs/ui/Qvt-Client.md, "Page parameters"): the .qvue screens that mr-home mounts for one of a
// person's households, and CalcGrid, which opens their files. Each screen's own methods, with nothing drawn.
// Run: ./moq test-client mr-boss --offline --spec BrowserAddresses
let page
spec({
    server: false,
    timeout: 15,
    setupSpec() {
        page = browser.newPage({viewport: {width: 800, height: 600}, settleAfterAction: false})
        page.setContent('<!doctype html><html><body><div id="app"></div></body></html>')
        for (const src of [
            "/libs/vue/vue.global.prod.js",
            "/libs/quasar/quasar.umd.prod.js",
            "/js/MoquiLib.js",
            "/js/WebrootVue.qvt.js"
        ])
            page.addScript(src)
        page.evaluate(() => {
            moqui.pageParameterNames = {Commons: ["householdPartyId"]}
            moqui.pageParameters = {householdPartyId: "H1"}
            moqui.request = async () => ({json: {state: "ready"}})
            // the addresses a screen gives to a link it clicks or a window it opens
            window.asked = []
            HTMLAnchorElement.prototype.click = function () {
                asked.push(this.getAttribute("href"))
            }
            window.open = url => {
                asked.push(url)
            }
            // the screen of a file under Commons, with its data and methods and no template
            window.screenOf = async (file, path, data) => {
                const text = await (await fetch("/files/component/" + file)).text()
                const module = {}
                new Function("module", text.slice(text.indexOf("<script>") + 8, text.lastIndexOf("</script>")))(module)
                const app = Vue.createApp({
                    data: () => ({
                        basePath: "/apps",
                        linkBasePath: "/qapps",
                        currentAppName: "Commons",
                        currentPathList: path,
                        currentParameters: {}
                    }),
                    template: '<tried-screen ref="screen"/>'
                })
                app.use(Quasar)
                app.provide("mRecordPanel", {recordEntity: "moqui.test.Record", recordId: "R1", appRoot: "Commons"})
                app.component(
                    "tried-screen",
                    Object.assign(module.exports, {
                        template: "<i></i>",
                        created: null,
                        mounted: null,
                        beforeUnmount: null,
                        unmounted: null
                    })
                )
                return Object.assign(app.mount(document.createElement("div")).$refs.screen, data)
            }
            // of each address its last part and the household it names
            window.told = urls =>
                urls
                    .map(url => {
                        const at = new URL(url, location.href)
                        return at.pathname.split("/").pop() + ":" + at.searchParams.get("householdPartyId")
                    })
                    .join()
            return true
        })
    }
})

feature("Files: its pictures, downloads, zip and the film or sound made for this browser", {
    when() {
        const addresses = page.evaluate(async () => {
            const files = await screenOf("mr-boss/screen/Commons/Files.qvue", ["Commons", "Files"], {driveId: "D1"})
            const film = {driveId: "D1", path: "a.mov", name: "a.mov", fileType: "video"}
            files.preview.row = film
            files.playVariant()
            await new Promise(resolve => setTimeout(resolve, 20))
            asked = []
            const picture = {driveId: "D1", path: "a.png", name: "a.png", fileType: "image"}
            files.downloadRow(picture)
            // two that are chosen are one zip
            files.rows = [picture, film]
            files.selected = Object.fromEntries(files.rows.map(row => [files.rowKey(row), true]))
            files.downloadSelectedZip()
            return told([files.thumbUrl(picture, 64), files.downloadUrl(picture, true), files.preview.media.src, ...asked])
        })
        return {addresses}
    },
    then({addresses}) {
        addresses == "thumb:H1,download:H1,play:H1,download:H1,downloadZip:H1"
    }
})

feature("Notes and Knowledge: the files of a page, also as pictures in its text", {
    when() {
        const addresses = page.evaluate(async () => {
            const notes = await screenOf("mr-boss/screen/Commons/Notes.qvue", ["Commons", "Notes"], {note: {wikiPageId: "N1"}})
            const knowledge = await screenOf("mr-boss/screen/Commons/Knowledge.qvue", ["Commons", "Knowledge"], {
                page: {wikiPageId: "K1"}
            })
            asked = []
            notes.openFile({filename: "a.pdf"})
            notes.openFile({filename: "a.zip"})
            knowledge.openFile({filename: "a.pdf"})
            knowledge.openFile({filename: "a.zip"})
            return told([notes.imageSource("_attachments/a.png"), knowledge.imageSource("_attachments/a.png"), ...asked])
        })
        return {addresses}
    },
    then({addresses}) {
        addresses == Array(6).fill("attachment:H1").join()
    }
})

feature("a record's files and its Chatter: files, those of its messages, their pictures and versions, and all as a zip", {
    when() {
        const addresses = page.evaluate(async () => {
            const files = await screenOf("mr-boss/screen/Shared/RecordFiles.qvue", ["Commons", "Tasks"], {})
            const chatter = await screenOf("mr-boss/screen/Shared/Chatter.qvue", ["Commons", "Tasks"], {})
            const file = {contentKey: "{}", drivePath: "R1/a.png", fileName: "a.png"}
            asked = []
            chatter.openFile(file)
            chatter.openAttachment({id: "C1", name: "a.zip"})
            return told([
                files.zipUrl,
                files.fileUrl(file, true),
                files.thumbUrl(file, 64),
                files.driveUrl("R1/a.png", "2", false),
                ...asked
            ])
        })
        return {addresses}
    },
    then({addresses}) {
        addresses == "downloadZip:H1,download:H1,thumb:H1,driveDownload:H1,downloadFile:H1,attachment:H1"
    }
})

feature("Calendar's export and the workbook of CalcGrid", {
    when() {
        const addresses = page.evaluate(async () => {
            const calendar = await screenOf("mr-boss/screen/Commons/Calendar.qvue", ["Commons", "Calendar"], {})
            const calc = await screenOf("tools/screen/Dashboards/CalcGrid.qvue", ["Commons", "CalcGrid"], {
                room: {roomId: "C1"},
                profileId: "P1"
            })
            asked = []
            calendar.exportCalendar({calendarId: "C1"})
            calc.exportXlsx()
            return told(asked)
        })
        return {addresses}
    },
    then({addresses}) {
        addresses == "exportCalendar:H1,calcExport:H1"
    }
})
