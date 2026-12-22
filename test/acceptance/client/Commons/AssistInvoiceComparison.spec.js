// Mail to Files to the conversation. The browser runs the actual Mail selection handler, composer and
// citation dialogs against recorded tool receipts. The source and format specs cover the underlying reads.
// Run ./moq accept mr-boss --spec AssistInvoiceComparison
spec({server: false})
feature("compare the selected mail invoice and workbook, then reselect the replaced workbook", {
    when() {
        const page = browser.newPage()
        page.setContent(`<!doctype html><html><body>
            <script src="/js/MoquiLib.js"></script><script src="/js/WebrootAssist.js"></script>
            </body></html>`)
        return page.evaluate(async () => {
            const script = await fetch("/files/component/basic-comms/screen/BasicComms/Inbox/Mail.qvue").then(r => r.text())
            const mail = {}
            new Function("module", script.split("<script>")[1].split("</script>")[0])(mail)
            const assist = moqui.assist
            const dialogs = [], turns = []
            const workbook = {driveId: "Purchasing", path: "Prices/July.xlsx", name: "July.xlsx"}
            const invoice = {store: "email", attachmentId: "M-17", kind: "mail"}
            const saved = {kind: "drive", driveId: workbook.driveId, path: workbook.path}
            const evidence = {D1: [invoice, "July.pdf", "Widget 12.00"], D2: [saved, workbook.name, "Widget 10.00"],
                D3: [saved, workbook.name, "Widget 12.00"]}
            assist.state = {available: true, bootstrap: {features: {documents: true}}, off: {},
                attachments: [], convo: assist.emptyState()}
            assist.state.convo.conversationId = "C1"
            assist.vm = {linkBasePath: "/qapps", $q: {dialog(options) { dialogs.push(options); return {onOk() {}} }}}
            assist.openDrawer = () => {}
            assist.currentPageState = () => ({})
            assist.ensureStream = () => {}
            let replaced = false
            assist.call = async (op, p) => {
                if (op === "documentFiles") return {files: p.text === "July" ? [workbook] : []}
                if (op === "turn") {
                    turns.push(p.documents)
                    return {conversationId: "C1", runId: "R" + turns.length, state: "TASK_STATE_WORKING"}
                }
                if (op !== "document" || p.conversationId !== "C1" || (replaced && p.ref === "D2"))
                    throw new Error("changed")
                const [source, fileName, preview] = evidence[p.ref]
                return {source, fileName, preview}
            }
            const cite = (ref, at) => {
                const row = {kind: "step", toolCallId: "T" + ref, name: "run_tool",
                    arguments: JSON.stringify({name: "document_read", parameters: {ref}}), result: JSON.stringify({documentRef: ref,
                    callId: "T" + ref, citations: [{cite: ref + ".1", at}]})}
                const [citation] = assist.documentCitations(row)
                return assist.openDocument(citation.ref, citation.at)
            }
            const choose = async () => {
                await assist.searchDrive("July")
                assist.pickDriveDocument(assist.state.driveSearch.files[0])
            }
            mail.exports.methods.askAttachment({store: invoice.store}, {id: invoice.attachmentId, name: "July.pdf"})
            await choose()
            await assist.send("Compare the price per widget", true)
            const cell = {sheetIndex: 1, cells: "D8"}
            const price = async ref => Number((await cite(ref, ref === "D1" ? {pages: [2, 2]} : cell)).preview.split(" ")[1])
            const billed = await price("D1")
            const before = billed - await price("D2")
            replaced = true
            await cite("D2", cell)
            const changed = !!assist.state.error && dialogs.length === 2
            await choose()
            await assist.send("Check the replacement workbook", true)
            return {turns, before, changed, after: billed - await price("D3"), dialogs}
        })
    },
    then({turns, before, changed, after, dialogs}) {
        turns[0].length == 2 && turns[0][0].attachmentId == "M-17" && turns[0][1].path == "Prices/July.xlsx"
        turns[1].length == 1 && turns[1][0].driveId == "Purchasing"
        before == 2 && changed && after == 0
        dialogs.length == 3 && dialogs.every(d => d.html == false)
        dialogs[0].message.includes("page") && dialogs[1].message.includes("D8")
    }
})
