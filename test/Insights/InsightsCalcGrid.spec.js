// CalcGrid under Insights (screen/Insights.xml, mounted by location; mr-moqui docs/tools/Database.md, CalcGrid and access
// profiles): a Sales administrator who is an Insights user holds the sales profile (data/BossSetupData01GroupsAndLaunchers.xml), authors, and reads
// the orders of the organization they work in on a data sheet; an Insights reader who holds no profile is offered none and
// reads nothing; and the Tools app's own access is not offered under the mount. The profile's own rules (the entities offered,
// another organization's rows, an entity no filter applies to) are Mantle's spec's, mr-mantle test/order/CalcGridSales.spec.js.
// A saved document's range is read as a panel over the framework's dataset calcgrid (data/BossSetupData09DatasetAccess.xml),
// and a saved document is scheduled on Insights' schedules screen. And Commons' CalcGrid (screen/Commons.xml): a user's own
// files under the profile files, which offers no data, opened by fileSource and saved to Files.
// Run: ./moq test mr-boss --spec InsightsCalcGrid
const {ids, users, asUser, system, transition} = ec.resource.script("component://mr-boss/test/Insights/InsightsSpecLib.js")
const ROOT = "component://mr-boss/screen/Insights.xml"
const ORDERS = "mantle.order.OrderHeaderAndPart"
// the Insights users made sales users for the spec
const SALES_MEMBERS = [["BOSS_SALES_ADMIN", users.author], ["BOSS_SALES_MANAGER", users.distributor], ["BOSS_SALES_READ", users.flow]]
// a panel's query over the dataset calcgrid as the user: the frame's fields by name, and the refusal
const panel = (user, parameters) => asUser(user, () => {
    let out = {}
    let errors = ""
    try {
        out = ec.service.sync().name("org.moqui.report.ReportServices.run#Query").parameters({query: {datasetId: "calcgrid", parameters}}).call() || {}
    } catch (error) {
        errors = String(error.message || error)
    }
    if (ec.message.hasError()) errors += ec.message.getErrorsString()
    const fields = Array.from((Array.from(out.frames || [])[0] || {}).fields || [])
    return {errors, names: fields.map((field) => field.name), values: fields.map((field) => Array.from(field.values || []))}
})
const json = (answer) => { try { return JSON.parse(answer.output) } catch (e) { return {} } }
const COMMONS = "component://mr-boss/screen/Commons.xml"
const ask = (user, name, parameters, method, root) => {
    const answer = transition(user, root || ROOT, "CalcGrid/" + name, parameters || {}, method === undefined ? null : method)
    return {status: answer.status, json: json(answer)}
}
// a saved document of the author's over the spec's orders, with a Summary sheet counting them: its id
function saveOrders(title) {
    const opened = ask(users.author, "calcOpen", {profileId: "sales", entityName: ORDERS, conditionsJson: JSON.stringify({orderId: "INSCG-O", orderId_op: "begins"})}, "post")
    ask(users.author, "calcEdit", {profileId: "sales", roomId: opened.json.roomId, opsJson: JSON.stringify([{op: "addSheet"},
        {op: "renameSheet", sheet: 1, name: "Summary"}, {op: "input", sheet: 1, row: 1, column: 1, value: "Label"},
        {op: "input", sheet: 1, row: 1, column: 2, value: "Orders"}, {op: "input", sheet: 1, row: 2, column: 1, value: "Placed"},
        {op: "input", sheet: 1, row: 2, column: 2, value: "=COUNTA(OrderHeaderAndPart[orderId])"}])}, "post")
    const saved = ask(users.author, "calcSave", {profileId: "sales", roomId: opened.json.roomId, title}, "post")
    ask(users.author, "calcClose", {roomId: saved.json.roomId || opened.json.roomId}, "post")
    if (saved.json.definitionId) made.push(String(saved.json.definitionId))
    return {definitionId: saved.json.definitionId, errors: saved.json.errors}
}
// the documents a feature saved, removed in its cleanup with any schedule of them, whatever happened before
const made = []
function removeMade() {
    for (const definitionId of made.splice(0)) {
        system(() => {
            for (const schedule of ec.entity.find("moqui.report.ReportSchedule").condition("reportDefinitionId", definitionId).useCache(false).list()) {
                const key = {screenScheduledId: schedule.screenScheduledId}
                for (const occurrence of ec.entity.find("moqui.report.ReportOccurrence").condition(key).list())
                    ec.entity.find("moqui.report.ReportRecipientDelivery").condition("reportOccurrenceId", occurrence.reportOccurrenceId).deleteAll()
                for (const entity of ["moqui.report.ReportOccurrence", "moqui.report.ReportScheduleRecipient", "moqui.screen.ScreenScheduledLock", "moqui.report.ReportSchedule", "moqui.screen.ScreenScheduled"])
                    ec.entity.find(entity).condition(key).deleteAll()
            }
        })
        // the engine holds a definition's deletion to its owner
        ask(users.author, "calcDelete", {definitionId}, "post")
    }
}
// the report template's mail server for the spec (captured, never connected), and what it was
const MAIL = {serverId: "INS_CG_MAIL", templateId: "BOSS_INSIGHTS_REPORT"}
const capture = ec.factory.getTool("MailCapture")

spec({
    setupSpec() {
        login("john.doe")
        // the author of the demo is made a Sales administrator for the spec, the distributor a sales manager and the flow
        // editor a sales reader, and one order is sold by each organization
        system(() => {
            for (const [userGroupId, username] of SALES_MEMBERS) {
                const user = ec.entity.find("moqui.security.UserAccount").condition("username", username).one()
                // a rerun on an existing database keeps the open period an earlier run made: a second would overlap it
                const member = {userGroupId, userId: user.userId}
                if (!ec.entity.find("moqui.security.UserGroupMember").condition({...member, thruDate: null}).count())
                    ec.entity.makeValue("moqui.security.UserGroupMember").setAll({...member, fromDate: ec.user.nowTimestamp}).create()
            }
            for (const [orderId, vendorPartyId] of [["INSCG-O1", ids.organizationId], ["INSCG-O2", ids.otherOrganizationId]]) {
                ec.entity.makeValue("mantle.order.OrderHeader").setAll({orderId, orderName: "CalcGrid " + vendorPartyId, statusId: "OrderPlaced", currencyUomId: "USD"}).createOrUpdate()
                ec.entity.makeValue("mantle.order.OrderPart").setAll({orderId, orderPartSeqId: "01", vendorPartyId, statusId: "OrderPlaced"}).createOrUpdate()
            }
            ec.entity.makeValue("moqui.basic.email.EmailServer").setAll({emailServerId: MAIL.serverId, smtpHost: "127.0.0.1", smtpPort: 25}).createOrUpdate()
            const template = ec.entity.find("moqui.basic.email.EmailTemplate").condition("emailTemplateId", MAIL.templateId).useCache(false).one()
            MAIL.wasServerId = template.emailServerId
            MAIL.wasFrom = template.fromAddress
            template.setAll({emailServerId: MAIL.serverId, fromAddress: "insights@biziwork.example"}).update()
        })
        capture.enable()
    },
    cleanupSpec() {
        capture.reset()
        // the users' memberships and the orders first, so a failed restore of the template leaves no sales member
        system(() => {
            for (const [userGroupId, username] of SALES_MEMBERS) {
                const user = ec.entity.find("moqui.security.UserAccount").condition("username", username).one()
                if (user) ec.entity.find("moqui.security.UserGroupMember").condition("userGroupId", userGroupId).condition("userId", user.userId).deleteAll()
            }
            for (const orderId of ["INSCG-O1", "INSCG-O2"]) {
                ec.entity.find("mantle.order.OrderPart").condition("orderId", orderId).deleteAll()
                ec.entity.find("mantle.order.OrderHeader").condition("orderId", orderId).deleteAll()
            }
        })
        system(() => {
            // only when setupSpec read what the template had: else it is as the data left it
            if ("wasServerId" in MAIL) {
                ec.entity.find("moqui.basic.email.EmailTemplate").condition("emailTemplateId", MAIL.templateId).useCache(false).one()
                    .setAll({emailServerId: MAIL.wasServerId, fromAddress: MAIL.wasFrom}).update()
            }
            ec.entity.find("moqui.basic.email.EmailServer").condition("emailServerId", MAIL.serverId).deleteAll()
        })
    }
})

feature("a Sales administrator holds the sales profile under Insights and reads their own organization's orders; a reader with no profile reads nothing", {
    when() {
        const access = ask(users.author, "calcAccess")
        const offered = Array.from(ask(users.author, "calcEntities", {profileId: "sales", term: "mantle.order"}).json.entityNames || [])
        const opened = ask(users.author, "calcOpen", {profileId: "sales", entityName: ORDERS, conditionsJson: JSON.stringify({orderId: "INSCG-O", orderId_op: "begins"})}, "post")
        const cells = ask(users.author, "calcCells", {profileId: "sales", roomId: opened.json.roomId, sheet: 0, row: 1, column: 1, width: 40, height: 20})
        const texts = Array.from(cells.json.texts || []).map((text) => String(text.text))
        ask(users.author, "calcClose", {roomId: opened.json.roomId}, "post")
        // the Tools app's own access (no profile) is not this user's, and not offered under a mount
        const noProfile = ask(users.author, "calcOpen", {entityName: ORDERS}, "post")
        const reader = ask(users.reader, "calcAccess")
        const readerOpen = ask(users.reader, "calcOpen", {profileId: "sales", entityName: ORDERS}, "post")
        const system = ask(users.system, "calcAccess")
        return {access, profileIds: Array.from(access.json.profiles || []).map((profile) => profile.profileId), offered, opened, texts, noProfile, reader,
            readerProfiles: Array.from(reader.json.profiles || []).length, readerOpen, system}
    },
    then({access, profileIds, offered, opened, texts, noProfile, reader, readerProfiles, readerOpen, system}) {
        access.status == 200
        // their own files too, last: what they read under when they chose nothing is the sales data
        profileIds.join(",") == "sales,files"
        access.json.current == "sales"
        access.json.tools === false
        access.json.canAuthor === true
        access.json.canSave === true
        offered.includes(ORDERS)
        !opened.json.errors
        opened.json.sheets[0].dataRows == 1
        texts.includes("INSCG-O1")
        !texts.includes("INSCG-O2")
        !!noProfile.json.errors
        !noProfile.json.roomId
        reader.status == 200
        readerProfiles == 1
        // they author over their own files, and the report engine saves no document of theirs: Save document is not offered
        reader.json.current == "files"
        reader.json.canAuthor === true
        reader.json.canSave === false
        String(readerOpen.json.errors).includes("Not available")
        !readerOpen.json.roomId
        // an instance administrator has the Tools app, which a mount does not offer
        system.json.tools === false
    },
})

feature("a Sales administrator reads a saved document's range as a panel over the dataset calcgrid, past the report engine's deny, and schedules it; a reader with no profile reads none", {
    when() {
        const saved = saveOrders("Insights CalcGrid orders")
        const definitionId = saved.definitionId
        // the saved document opens again and is read: each call asks again whether its reader may still read it
        const again = ask(users.author, "calcOpen", {profileId: "sales", definitionId}, "post")
        const againCells = ask(users.author, "calcCells", {profileId: "sales", roomId: again.json.roomId, sheet: 1, row: 1, column: 1, width: 2, height: 2})
        ask(users.author, "calcClose", {roomId: again.json.roomId}, "post")
        // the author is in the Insights root group, which BOSS_INS_REPORT_ENGINE denies every ReportServices operation; the
        // dataset's artifact and get#CalcFrame are not among them, and run#Query is the readers' ALWAYS
        const author = panel(users.author, {definitionId, range: "Summary!A1:B2", profileId: "sales"})
        // every Insights group holds the dataset, and get#CalcFrame decides: a reader who holds no profile but their own files'
        // and a sales reader who holds the sales profile are each refused the document, which is not shared with them
        const reader = panel(users.reader, {definitionId, range: "Summary!A1:B2"})
        const salesReader = panel(users.flow, {definitionId, range: "Summary!A1:B2", profileId: "sales"})
        // a saved document is scheduled on Insights' Scheduled reports (the mount's schedules link), which preselects it: a
        // link from the request's root, asked here through webroot's apps as the browser does
        const access = {json: json(transition(users.author, "component://webroot/screen/webroot.xml", "apps/Insights/CalcGrid/calcAccess", {}, null))}
        return {saved, againCells, author, reader, salesReader, access}
    },
    then({saved, againCells, author, reader, salesReader, access}) {
        !saved.errors
        !!saved.definitionId
        !againCells.json.errors
        Array.from(againCells.json.texts || []).map((text) => String(text.text)).includes("Placed")
        author.errors == ""
        author.names.join(",") == "Label,Orders"
        author.values[0].join(",") == "Placed"
        // the author's own organization's order alone
        Number(String(author.values[1][0])) == 1
        // refused by get#CalcFrame itself, not by the dataset's grant
        reader.errors.includes("may not read")
        !reader.errors.includes("not authorized")
        reader.values.length == 0
        salesReader.errors.includes("may not read")
        !salesReader.errors.includes("not authorized")
        salesReader.values.length == 0
        access.json.canSchedule === true
        access.json.schedulesPath == "/apps/Insights/ScheduledReports/Schedules"
    },
    cleanup() {
        removeMade()
    },
})

// Assist's tools on a sheet are the framework screen's (its SheetTools spec has their rules): under Insights they read and edit
// under the user's profile and organization, in the room the user's own page has open, which stays theirs.
feature("Assist reads and edits a sheet under the user's sales profile, in the room their page has open", {
    when() {
        const {definitionId} = saveOrders("Insights Assist orders")
        const opened = ask(users.author, "calcOpen", {profileId: "sales", definitionId}, "post").json
        const tools = asUser(users.author, () => {
            const page = "/apps/Insights/CalcGrid"
            const read = agentTool(page, "sheet_read", {documentId: definitionId, range: "Summary!A1:B2"})
            const told = ec.service.sync().name("moqui.tools.AssistToolServices.get#SheetReaders").parameters({documentId: read.roomId}).disableAuthz().call()
            const edit = {roomId: read.roomId, seq: read.seq, cells: [{range: "Summary!C2", formula: "=B2*2"}]}
            return {read, readers: told.readers, preview: agentTool(page, "sheet_edit", edit, {preview: true}), made: agentTool(page, "sheet_edit", edit)}
        })
        const after = ask(users.author, "calcCells", {profileId: "sales", roomId: opened.roomId, sheet: 1, row: 2, column: 3}).json
        ask(users.author, "calcClose", {roomId: opened.roomId}, "post")
        return {opened, tools, after}
    },
    then({opened, tools, after}) {
        tools.read.roomId === opened.roomId
        tools.read.cells[2].join() === "2,Placed,=COUNTA(OrderHeaderAndPart[orderId]) → 1"
        tools.readers === "only you"
        tools.preview.includes('Types Summary!C2 with "=B2*2"') && tools.preview.includes('comes to "2"')
        tools.made.cells[0].texts[0][0] === "2"
        !after.errors && after.texts[0].text === "2"
    },
    cleanup() {
        removeMade()
    },
})

// The panel editor offers the dataset calcgrid's parameters with their choices, each read by the viewer's own grant of
// its service (mr-moqui plans/archive/IronCalc-DB2.md CG4.1): the documents through list#Definitions
// (BOSS_INS_REPORT_READ) and the access profiles the viewer holds through get#CalcProfiles (BOSS_INS_CALC_DATASET), so
// neither falls back to a text field.
feature("a Sales administrator's dataset listing under Insights offers calcgrid's documents and the sales profile as choices", {
    when() {
        const saved = saveOrders("Insights CalcGrid choices")
        const listed = asUser(users.author, () => Array.from(ec.service.sync().name("org.moqui.report.ReportServices.list#Datasets")
            .parameters({parameterChoices: true}).call().datasets || []))
        ec.message.clearErrors()
        const calcgrid = listed.find((dataset) => dataset.id == "calcgrid") || {}
        const choices = (name) => Array.from((Array.from(calcgrid.parameters || []).find((parameter) => parameter.name == name) || {}).choices || [])
        return {saved, profiles: choices("profileId").map((choice) => choice.value), documents: choices("definitionId").map((choice) => choice.value)}
    },
    then({saved, profiles, documents}) {
        !saved.errors
        profiles.join(",") == "sales,files"
        documents.includes(saved.definitionId)
    },
    cleanup() {
        removeMade()
    },
})

feature("a sales manager and a sales reader who are Insights users hold the sales profile to read, and do not author", {
    when() {
        const manager = ask(users.distributor, "calcAccess")
        const reader = ask(users.flow, "calcAccess")
        const managerNew = ask(users.distributor, "calcOpen", {profileId: "sales", entityName: ORDERS}, "post")
        // nor do they open a spreadsheet of their own under it: a blank one, or a workbook file (refused before it is read)
        const readerBlank = ask(users.flow, "calcOpen", {profileId: "sales", blank: "true"}, "post")
        const readerFile = asUser(users.flow, () => {
            const out = ec.service.sync().name("org.moqui.calc.CalcServices.open#CalcDocument")
                .parameters({profileId: "sales", workbookBytes: new Uint8Array([80, 75]), workbookName: "own.xlsx"}).disableAuthz().call() || {}
            return {roomId: out.roomId, errors: ec.message.getErrorsString()}
        })
        ec.message.clearErrors()
        return {manager, reader, managerNew, readerBlank, readerFile,
            authors: [manager, reader].map((access) => Array.from(access.json.profiles || []).find((profile) => profile.profileId === "sales").canAuthor),
            profiles: [manager, reader].map((access) => Array.from(access.json.profiles || []).map((profile) => profile.profileId).join(","))}
    },
    then({manager, reader, managerNew, readerBlank, readerFile, authors, profiles}) {
        profiles.join(";") == "sales,files;sales,files"
        manager.json.canAuthor === false
        reader.json.canAuthor === false
        String(managerNew.json.errors).includes("Not available")
        !managerNew.json.roomId
        authors.join() == "false,false"
        String(readerBlank.json.errors).includes("Not available")
        !readerBlank.json.roomId
        readerFile.errors.trim() == "Not available"
        !readerFile.roomId
    },
})

feature("a saved document an Insights author schedules for themselves is run and sent as its workbook, with their own organization's rows alone", {
    when() {
        const saved = saveOrders("Insights CalcGrid scheduled")
        const definitionId = saved.definitionId
        // the schedule through Insights' route, as CalcGrid's Schedule opens it; the run renders in a context of its own,
        // signed in as the owner, outside any Insights screen
        const created = transition(users.author, ROOT, "ScheduledReports/Schedules/createSchedule",
            {newDefinitionId: definitionId, cronSelected: "0 0 6 ? * MON", renderMode: "xlsx", audienceKind: "personal"})
        const screenScheduledId = (/screenScheduledId=([^&]+)/.exec(created.location) || [])[1] || ""
        capture.clear()
        const sent = transition(users.author, ROOT, "ScheduledReports/ScheduledReportDetail/sendNow", {screenScheduledId})
        const messages = Array.from(capture.getMessages())
        const authorId = system(() => ec.entity.find("moqui.security.UserAccount").condition("username", users.author).one().userId)
        const delivery = system(() => {
            const occurrence = ec.entity.find("moqui.report.ReportOccurrence").condition("screenScheduledId", screenScheduledId).useCache(false).one()
            const row = occurrence ? ec.entity.find("moqui.report.ReportRecipientDelivery").condition({reportOccurrenceId: occurrence.reportOccurrenceId, userId: authorId})
                .useCache(false).one() : null
            return {occurrence: occurrence ? occurrence.getMap() : null, deliveryId: row ? row.reportRecipientDeliveryId : null, status: row ? row.statusId : null}
        })
        // the author's own report again, rendered as themselves in a context of its own: the workbook, read back
        const report = asUser(users.author, () => ec.service.sync().name("org.moqui.report.ReportServices.get#RecipientReport")
            .parameters({deliveryId: delivery.deliveryId}).call() || {})
        const bytes = report.contentBase64 ? StringUtilities.base64Decode(String(report.contentBase64)) : null
        const sheet = bytes ? system(() => ec.service.sync().name("org.moqui.resource.SpreadsheetServices.read#Spreadsheet")
            .parameters({contentBytes: bytes, sheetName: "OrderHeaderAndPart"}).call() || {}) : {}
        const orderIds = Array.from(sheet.rowList || []).map((row) => String(row.orderId))
        return {saved, created, screenScheduledId, sent, messages, delivery, report, orderIds}
    },
    then({saved, created, screenScheduledId, sent, messages, delivery, report, orderIds}) {
        !saved.errors
        created.errors == ""
        screenScheduledId != ""
        sent.errors == ""
        // the author was sent the workbook
        messages.length == 1
        Array.from(messages[0].attachmentNames || []).some((name) => String(name).endsWith(".xlsx"))
        !!delivery.deliveryId
        report.available === true
        report.contentType == "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        orderIds.join(",") == "INSCG-O1"
    },
    // the schedule (its runs, recipients and lock) and the document, whatever happened: a schedule left behind would send
    // real mail once the template's server is put back
    cleanup() {
        removeMade()
    },
})

// CalcGrid over one's own files (the file-opener calcgrid): the flow editor, a sales reader and so no author of anything else,
// opens a CSV of their drive in Commons, saves it beside as an XLSX and then as new versions of that, and finds no other
// person's file. The access is the profile files alone (data/BossSetupData01GroupsAndLaunchers.xml BOSS_USERS_CALC_FILES).
feature("a user opens a file of theirs in Commons under a profile with no data, saves a copy and new versions to Files, and is told of another's change", {
    when() {
        const FILES = "org.moqui.resource.FileServices."
        const run = (user, name, parameters) => asUser(user, () => ec.service.sync().name(FILES + name).parameters(parameters).disableAuthz().call() || {})
        const [driveId, otherDriveId] = [users.flow, users.author].map((user) => run(user, "ensure#PersonalDrive", {}).driveId)
        for (const [user, drive] of [[users.flow, driveId], [users.author, otherDriveId]])
            run(user, "upload#Resource", {driveId: drive, path: "INSCG", fileList: ["item,cost\nTea,5\n"], relativePathList: ["budget.csv"]})
        const drive = (path, id) => JSON.stringify({kind: "drive", driveId: id || driveId, path})
        const commons = (name, parameters, method) => ask(users.flow, name, parameters, method === undefined ? "post" : method, COMMONS).json
        const type = (roomId, value) => commons("calcEdit", {roomId, opsJson: JSON.stringify([{op: "input", sheet: 0, row: 3, column: 1, value}])})
        const texts = (roomId) => Array.from(commons("calcCells", {roomId, sheet: 0, row: 1, column: 1, width: 3, height: 5}, null).texts || []).map((text) => String(text.text)).join()
        try {
            const access = commons("calcAccess", {}, null)
            const opened = commons("calcOpenFile", {fileSource: drive("INSCG/budget.csv")})
            const roomId = opened.roomId
            type(roomId, "Milk")
            const copy = commons("calcSaveFile", {roomId, fileSource: opened.file.fileSource, mode: "copy", name: "../my/budget.csv"})
            // a new version of the copy; the same digest again is stale, as another's change is
            type(roomId, "Bread")
            const replace = (expectedDigest) => commons("calcSaveFile", {roomId, fileSource: copy.fileSource, mode: "replace", expectedDigest})
            const replaced = replace(copy.digest)
            run(users.flow, "upload#Resource", {driveId, path: "INSCG", fileList: ["another's"], relativePathList: [copy.name]})
            type(roomId, "Salt")
            const conflict = replace(replaced.digest)
            const unchecked = replace("")
            const anyway = replace(conflict.currentDigest)
            const again = commons("calcOpenFile", {fileSource: copy.fileSource})
            const csv = commons("calcSaveFile", {roomId, fileSource: drive("INSCG/budget.csv"), mode: "replace", expectedDigest: opened.file.digest})
            const document = commons("calcSave", {roomId, title: "Not here"})
            // an xlsx shared with them alone, to change: a new version may go into it, and a copy goes to their own files
            const bytes = system(() => ec.resource.getLocationReference(run(users.flow, "get#ResourceInfo", {driveId, path: copy.path}).resource.location).openStream().readAllBytes())
            run(users.author, "upload#Resource", {driveId: otherDriveId, path: "INSCG", fileList: [bytes], relativePathList: ["shared.xlsx"]})
            const flowId = system(() => ec.entity.find("moqui.security.UserAccount").condition("username", users.flow).one().userId)
            run(users.author, "share#Resource", {driveId: otherDriveId, path: "INSCG/shared.xlsx", sharedWithUserId: flowId, permissionEnumId: "RspEdit"})
            const shared = commons("calcOpenFile", {fileSource: drive("INSCG/shared.xlsx", otherDriveId)})
            const sharedSave = commons("calcSaveFile", {roomId: shared.roomId, fileSource: shared.file?.fileSource, mode: "replace", expectedDigest: shared.file?.digest})
            // a workbook larger than a save takes is refused by its size (maxBytes, 32 MB in CalcGrid.js)
            const large = asUser(users.flow, () => {
                ec.service.sync().name("org.moqui.calc.CalcServices.export#CalcDocument").parameters({roomId, profileId: "files", maxBytes: 100}).disableAuthz().call()
                const errors = String(ec.message.getErrorsString())
                ec.message.clearErrors()
                return errors
            })
            const versions = Array.from(run(users.flow, "get#Versions", {driveId, path: copy.path}).versionList || []).length
            const seen = texts(again.roomId)
            const denied = [drive("INSCG/budget.csv", otherDriveId), drive("INSCG/none.csv")].map((fileSource) => commons("calcOpenFile", {fileSource}))
            // under Insights the sales figures stay the current data, and a file opens under the one access they author under
            const insights = ask(users.flow, "calcAccess").json
            const underSales = ask(users.flow, "calcOpenFile", {profileId: "sales", fileSource: copy.fileSource}, "post").json
            const underFiles = ask(users.flow, "calcOpenFile", {profileId: insights.fileAccess, fileSource: copy.fileSource}, "post").json
            const offer = (user) => asUser(user, () => ec.service.sync().name("org.moqui.calc.CalcServices.offer#FileOpener").parameters({kind: "calcgrid"}).disableAuthz().call()?.offer)
            const client = {offer: offer(users.client), refused: transition(users.client, COMMONS, "CalcGrid/calcAccess", {}, null).errors}
            // a terminal draws the file's sheet, with Save to Files (the one render of Commons' CalcGrid)
            const terminal = asUser(users.flow, () => String(ec.screen.makeTest().rootScreen(COMMONS).renderMode("tui").render("CalcGrid", {fileSource: copy.fileSource}, null).output))
            return {access, opened, copy, replaced, conflict, unchecked, anyway, seen, again, csv, document, shared, sharedSave, large, versions, denied, insights, underSales, underFiles, offered: offer(users.flow), client, terminal}
        } finally {
            run(users.flow, "trash#Resource", {driveId, pathList: ["INSCG"]})
            run(users.author, "trash#Resource", {driveId: otherDriveId, pathList: ["INSCG"]})
            ec.message.clearErrors()
        }
    },
    then({access, opened, copy, replaced, conflict, unchecked, anyway, seen, again, csv, document, shared, sharedSave, large, versions, denied, insights, underSales, underFiles, offered, client, terminal}) {
        access.profiles.map((profile) => profile.profileId + profile.canAuthor) == ["filestrue"]
        access.documents === false
        access.canSave === false
        access.canShare === false
        !opened.errors
        opened.file.name == "budget.csv"
        opened.file.canReplace === false
        opened.file.folder.endsWith(" / INSCG")
        // a name brings no path with it
        !copy.errors
        copy.path == "INSCG/_my_budget.xlsx"
        copy.canReplace === true
        !replaced.errors
        !replaced.conflict
        replaced.path == copy.path
        replaced.digest != copy.digest
        conflict.conflict === true
        conflict.gone === false
        !conflict.path
        unchecked.errors.includes("Open the file again")
        !anyway.conflict
        anyway.path == copy.path
        versions >= 4
        seen == "item,cost,Tea,5,Salt"
        again.file.canReplace === true
        csv.errors.includes("save a copy")
        document.errors.includes("Save to Files")
        !document.definitionId
        shared.file.canReplace === true
        shared.file.folder == "My files"
        !sharedSave.errors
        sharedSave.path == "INSCG/shared.xlsx"
        large.includes("download it as XLSX instead")
        // another person's file and one that is not there: the same answer
        denied[0].errors.includes("not there")
        denied[0].errors == denied[1].errors
        !denied[0].roomId
        insights.current == "sales"
        insights.canAuthor === false
        insights.fileAccess == "files"
        underSales.errors.includes("Not available")
        !underFiles.errors
        offered === true
        client.offer === false
        client.refused.includes("not authorized")
        terminal.includes('"saveToFiles":true')
        terminal.includes("Changes stay here until you choose Save to Files")
        !terminal.includes("All documents")
    },
})

// a search dataset's query as a data sheet under Insights (mr-moqui plans/archive/IronCalc-DB2.md CG5.5): the sales
// profile, which offers the spec's dataset for the feature, reads its documents as the author under the dataset's own
// row filter; its scope is asked of get#DatasetScope, which Insights' report-engine deny would refuse but for its grant
// to the readers (data/BossSetupData07InsightsAndAdminAccess.xml BOSS_INS_REPORT_READ)
feature("an Insights author opens a dataset's documents as a data sheet under the sales profile, the ones of their own groups", {
    when() {
        const R = "org.moqui.report.ReportServices."
        const author = system(() => ec.entity.find("moqui.security.UserAccount").condition("username", users.author).one().userId)
        const rows = [["moqui.security.UserGroup", {userGroupId: "INSCG_DS", description: "InsightsCalcGrid dataset readers"}],
            ["moqui.security.UserGroupMember", {userGroupId: "INSCG_DS", userId: author, fromDate: ec.user.nowTimestamp}],
            ["moqui.basic.EnumerationType", {enumTypeId: "InscgDocs", description: "InsightsCalcGrid dataset spec"}],
            ["moqui.entity.document.DataDocument", {dataDocumentId: "InscgDocs", indexName: "inscg_docs", documentName: "InscgDocs",
                primaryEntityName: "moqui.basic.Enumeration"}],
            ["moqui.entity.document.DataDocumentField", {dataDocumentId: "InscgDocs", fieldSeqId: "01", fieldPath: "enumId"}],
            ["moqui.entity.document.DataDocumentField", {dataDocumentId: "InscgDocs", fieldSeqId: "02", fieldPath: "enumCode"}],
            ["moqui.entity.document.DataDocumentUserGroup", {dataDocumentId: "InscgDocs", userGroupId: "INSCG_DS"}],
            ["moqui.security.ArtifactGroup", {artifactGroupId: "INSCG_DS", description: "InsightsCalcGrid dataset"}],
            ["moqui.security.ArtifactGroupMember", {artifactGroupId: "INSCG_DS", artifactName: "org.moqui.report.dataset.inscg-docs",
                artifactTypeEnumId: "AT_SERVICE", nameIsPattern: "N", inheritAuthz: "N"}],
            ["moqui.security.ArtifactAuthz", {artifactAuthzId: "INSCG_DS", artifactGroupId: "INSCG_DS", userGroupId: "INSCG_DS",
                authzTypeEnumId: "AUTHZT_ALLOW", authzActionEnumId: "AUTHZA_VIEW"}],
            // offered by the sales profile for the feature
            ["moqui.security.ArtifactGroupMember", {artifactGroupId: "CALC_PROFILE_SALES", artifactName: "org.moqui.calc.dataset.inscg-docs",
                artifactTypeEnumId: "AT_SERVICE", nameIsPattern: "N", inheritAuthz: "N"}]]
        system(() => {
            for (const [entityName, fields] of rows) ec.entity.makeValue(entityName).setAll(fields).createOrUpdate()
        })
        try {
            call(R + "save#Definition", {definition: {id: "inscg-docs", type: "dataset", title: "inscg-docs", userGroupId: "INSCG_DS",
                body: {documentType: "InscgDocs", timeField: "_timestamp", rowFilterService: R + "get#UserGroupRowFilter",
                    rowFilterParameters: {groupField: "enumCode"}}}})
            system(() => ec.search.indexDocuments([["INSCG-D1", "INSCG_DS"], ["INSCG-D2", "INSCG_OTHER"]]
                .map(([enumId, enumCode]) => ({_type: "InscgDocs", _id: enumId, enumId, enumCode}))))
            const opened = ask(users.author, "calcOpen", {profileId: "sales", datasetId: "inscg-docs"}, "post")
            const cells = ask(users.author, "calcCells", {profileId: "sales", roomId: opened.json.roomId, sheet: 0, row: 1, column: 1, width: 5, height: 5})
            const texts = Array.from(cells.json.texts || []).map((text) => String(text.text))
            if (opened.json.roomId) ask(users.author, "calcClose", {roomId: opened.json.roomId}, "post")
            return {opened, texts}
        } finally {
            system(() => {
                for (const enumId of ["INSCG-D1", "INSCG-D2"]) ec.search.deleteDocument("InscgDocs", enumId)
                for (const entityName of ["moqui.report.ReportDefinitionVersion", "moqui.report.ReportDefinition"])
                    ec.entity.find(entityName).condition("definitionId", "inscg-docs").deleteAll()
                for (const [entityName, fields] of rows.slice().reverse()) ec.entity.find(entityName).condition(fields).deleteAll()
            })
        }
    },
    then({opened, texts}) {
        !opened.json.errors
        opened.json.sheets[0].dataRows == 1
        texts.includes("INSCG-D1")
        !texts.includes("INSCG-D2")
    },
})
