// RecordFiles (screen/Shared/RecordFiles.xml and RecordFiles.qvue, service/ironstone/shared/RecordFilesServices.xml, impl-drawers-commons.md
// M3): the files of a record through the panel's JSON transitions under the Commons app root, as john.doe. The demo request's
// files list with their types, sizes and who added them; an upload to the request and one to the task go through the
// dispatcher to Mantle's create#RequestContent and create#WorkEffortContent (each saving its file), several files at once,
// each standing alone; download answers the file, inline only for a picture or a PDF; remove takes the row and the file away.
// A record type without a content entity is refused with a clear error, and a record the user may not see shows nothing and
// takes no file (IronStone R5). With Files and drives (M8) the record's folder is in the records drive: each file's path there,
// the folder's other files, a file's versions, a new version with its note, a restore, a past version's download, files added
// from Files as copies; none of it for a record the user may not see, nor for a path outside the record's folder.
// Run: ./moq test mr-boss --spec RecordFiles
const commons = "component://mr-boss/screen/Commons.xml"
const request = { recordEntity: "mantle.request.Request", recordId: "BOSS_DEMO_REQUEST" }
const task = { recordEntity: "mantle.work.effort.WorkEffort", recordId: "BOSS_DEMO_TASK" }
let uploadedKey

function call_(name, parameters, method) {
    const str = ec.screen.makeTest().rootScreen(commons).render(name.includes("/") ? name : `RecordFiles/${name}`, parameters || {}, method || null)
    let json = null
    try { json = JSON.parse(str.output) } catch (err) { json = null }
    ec.message.clearErrors()
    return { status: str.status, errors: str.errorMessages.join(" | "), json: json || {}, text: String(str.output || "").substring(0, 300),
        output: String(str.output || "") }
}
function sys(run) {
    const wasDisabled = ec.artifactExecution.disableAuthz()
    try { return run() } finally { if (!wasDisabled) ec.artifactExecution.enableAuthz() }
}
const list = (entityName, fields) => sys(() => Array.from(ec.entity.find(entityName).condition(fields).list()))
const message = (answer) => ((answer.json.messageInfos || [])[0] || {}).message || ""
const fileNamed = (answer, name) => (answer.json.fileList || []).find((file) => file.fileName === name)

spec({
    setupSpec() {
        login("john.doe")
        sys(() => call("ironstone.commons.DemoServices.load#ChatterDemo", {}))
        sys(() => call("ironstone.commons.FilesDemoServices.load#FilesDemo", {}))
    },
})

feature("the demo request's files list with their type, size and who added them, and the upload's type options", {
    when() { return call_("filesData", request) },
    then({ status, errors, json }) {
        status == 200
        errors == ""
        json.visible
        json.hasContent
        json.canUpload
        json.record.title == "Set up the shared team calendar"
        json.typeOptions.some((option) => option.value === "RqCntInternal" && option.label === "Internal")
        json.defaultTypeId == "RqCntInternal"
        fileNamed({ json }, "calendar-options.txt").typeLabel == "Internal"
        fileNamed({ json }, "calendar-options.txt").byName == "John Doe"
        fileNamed({ json }, "calendar-options.txt").description == "The three calendar options compared"
        fileNamed({ json }, "calendar-options.txt").size > 0
        fileNamed({ json }, "calendar-options.txt").canRemove
        fileNamed({ json }, "team-calendar.png").isImage
        // newest first
        json.fileList[0].fileName == "team-calendar.png"
    },
})

feature("an upload to the request goes through create#RequestContent, three files at once", {
    when() {
        const before = list("mantle.record.RecordContent", { recordEntityName: "mantle.request.Request", recordId: "BOSS_DEMO_REQUEST" }).length
        const uploaded = call_("upload", Object.assign({ contentTypeEnumId: "RqCntInternal", description: "Room rules",
            contentFile: [uploadedFile("room-rules.txt", "Book a room for an hour at most."), uploadedFile("room-list.txt", "Room A\nRoom B"),
                uploadedFile("room-map.svg", "<svg><title>Rooms</title></svg>")] }, request), "post")
        const rows = list("mantle.record.RecordContent", { recordEntityName: "mantle.request.Request", recordId: "BOSS_DEMO_REQUEST" })
        const row = rows.find((item) => String(item.contentLocation || "").endsWith("/room-rules.txt"))
        const data = call_("filesData", request)
        uploadedKey = (fileNamed(data, "room-rules.txt") || {}).contentKey
        return { uploaded, before, after: rows.length, row, data, text: row ? sys(() => ec.resource.getLocationReference(row.contentLocation).getText()) : null }
    },
    then({ uploaded, before, after, row, data, text }) {
        uploaded.status == 200
        uploaded.errors == ""
        message(uploaded) == "Added 3 files to Request Set up the shared team calendar"
        after == before + 3
        row.contentTypeEnumId == "RqCntInternal"
        row.description == "Room rules"
        row.userId == "EX_JOHN_DOE"
        row.contentLocation.startsWith("dbresource://mantle/content/request/BOSS_DEMO_REQUEST/content_")
        text == "Book a room for an hour at most."
        fileNamed(data, "room-rules.txt").typeLabel == "Internal"
        uploadedKey != null
    },
})

feature("an upload to the task goes through create#WorkEffortContent", {
    when() {
        const uploaded = call_("upload", Object.assign({ contentTypeEnumId: "WectSupportingMedia",
            contentFile: uploadedFile("answers.txt", "Answers to send") }, task), "post")
        const row = list("mantle.work.effort.WorkEffortContent", { workEffortId: "BOSS_DEMO_TASK" })
            .find((item) => String(item.contentLocation || "").endsWith("/answers.txt"))
        return { uploaded, row, data: call_("filesData", task) }
    },
    then({ uploaded, row, data }) {
        uploaded.status == 200
        uploaded.errors == ""
        message(uploaded) == "Added answers.txt to Task Review the open support requests"
        row.contentTypeEnumId == "WectSupportingMedia"
        row.contentLocation.startsWith("dbresource://mantle/content/work/BOSS_DEMO_TASK/")
        fileNamed(data, "answers.txt").typeLabel == "Supporting Media"
        fileNamed(data, "open-requests.csv") != null
    },
})

feature("restoring a specialized task attachment keeps its typed key and classification", {
    when() {
        const file = fileNamed(call_("filesData", task), "answers.txt")
        const removed = call_("remove", {...task, contentKey: file.contentKey}, "post")
        const trash = list("moqui.resource.ResourceTrash", {driveId: "BOSS_RECORDS", path: file.drivePath})[0]
        const snapshot = JSON.parse(trash.attachmentRowJson)
        const restored = call_("Files/restore", {trashId: trash.trashId}, "post")
        return {file, removed, snapshot, restored, after: fileNamed(call_("filesData", task), "answers.txt")}
    },
    then({file, removed, snapshot, restored, after}) {
        removed.errors == "" && restored.errors == ""
        snapshot.workEffortId == task.recordId && snapshot.contentTypeEnumId == "WectSupportingMedia"
        after.contentKey == file.contentKey && after.typeLabel == "Supporting Media"
    }
})

// SEC-BAP-82: the content roots are Mantle's settings (mantle@content-root, mantle@content-large-root); a user's own
// preference of the old keys, which any user may set, moves no file
feature("an upload is kept under the content root settings, whatever the user's own content-root preferences say", {
    when() {
        const moved = "runtime://tmp/spec-record-files-moved"
        ec.user.setPreference("mantle.content.root", moved)
        ec.user.setPreference("mantle.content.large.root", moved)
        try {
            const uploaded = call_("upload", Object.assign({ contentTypeEnumId: "WectSupportingMedia",
                contentFile: [uploadedFile("preference-root.txt", "Text"), uploadedFile("preference-root.png", "\u0089PNG\r\n\u001a\n", "image/png", true)] }, task), "post")
            const facility = call_("upload", { recordEntity: "mantle.facility.Facility", recordId: "ZIRET_WH",
                contentFile: uploadedFile("preference-root-dock.png", "\u0089PNG\r\n\u001a\n", "image/png", true) }, "post")
            const rows = list("mantle.work.effort.WorkEffortContent", { workEffortId: "BOSS_DEMO_TASK" })
                .filter((item) => /\/preference-root\.(txt|png)$/.test(String(item.contentLocation || "")))
            const dock = list("mantle.record.RecordContent", {recordEntityName: "mantle.facility.Facility", recordId: "ZIRET_WH"})
                .find((item) => String(item.contentLocation || "").endsWith("/preference-root-dock.png"))
            return { uploaded, facility, rows, dock, moved: sys(() => ec.resource.getLocationReference(moved).getExists()) }
        } finally {
            ec.user.setPreference("mantle.content.root", null)
            ec.user.setPreference("mantle.content.large.root", null)
        }
    },
    then({ uploaded, facility, rows, dock, moved }) {
        uploaded.status == 200
        uploaded.errors == ""
        rows.length == 2
        rows.every((row) => row.contentLocation.startsWith("dbresource://mantle/content/work/BOSS_DEMO_TASK/"))
        facility.errors == ""
        dock.contentLocation.startsWith("dbresource://mantle/content/facility/ZIRET_WH/content_")
        !moved
    },
})

feature("download answers the file; inline only for a picture or a PDF", {
    when() {
        const data = call_("filesData", request)
        const textKey = fileNamed(data, "calendar-options.txt").contentKey
        const pictureKey = fileNamed(data, "team-calendar.png").contentKey
        const text = ec.screen.makeTest().rootScreen(commons).render("RecordFiles/download", Object.assign({ contentKey: textKey, inline: "true" }, request), null)
        const picture = ec.screen.makeTest().rootScreen(commons).render("RecordFiles/download", Object.assign({ contentKey: pictureKey, inline: "true" }, request), null)
        const foreign = call_("download", Object.assign({ contentKey: JSON.stringify({ recordContentId: "BOSS_DEMO_WC_LIST" }) }, request))
        ec.message.clearErrors()
        return { text, picture, foreign }
    },
    allowMessageErrors: true,
    then({ text, picture, foreign }) {
        text.status == 200
        String(text.output).includes("Shared calendar in Commons")
        picture.status == 200
        foreign.status == 400
        foreign.json.errors.includes("Not a file of this record")
    },
})

feature("a product's file is downloaded only from its own content folder or as a component's image (SEC-BAP-138)", {
    when() {
        const product = { recordEntity: "mantle.product.Product", recordId: "RF_SPEC_PRODUCT" }
        sys(() => {
            if (!list("mantle.product.Product", { productId: "RF_SPEC_PRODUCT" }).length)
                call("create#mantle.product.Product", { productId: "RF_SPEC_PRODUCT", productName: "Record files spec product", productTypeEnumId: "PtAsset" })
            for (const [productContentId, contentLocation] of [["RF_SPEC_CONF", "component://mr-mantle/MoquiConf.xml"],
                    ["RF_SPEC_IMAGE", "component://mr-marble/screen/ssstatic/images/Sales.png"]])
                if (!list("mantle.product.ProductContent", { productContentId }).length)
                    call("create#mantle.product.ProductContent", { productContentId, productId: "RF_SPEC_PRODUCT", productContentTypeEnumId: "PcntImageSmall",
                        contentLocation })
        })
        const download = (productContentId) => {
            const out = ec.screen.makeTest().rootScreen(commons).render("RecordFiles/download",
                Object.assign({ contentKey: JSON.stringify({ productContentId }) }, product), null)
            const errors = Array.from(out.errorMessages || []).join(" | ")
            ec.message.clearErrors()
            return { status: out.status, errors, output: String(out.output || "") }
        }
        return { conf: download("RF_SPEC_CONF"), image: download("RF_SPEC_IMAGE") }
    },
    allowMessageErrors: true,
    then({ conf, image }) {
        !conf.output.includes("moqui-conf") && conf.status != 200
        image.status == 200 && image.errors == ""
    },
})

feature("v5.0.0-5.2.2: a record's file and its new version hold what the name says", {
    when() {
        const target = {recordEntity: request.recordEntity, recordId: "BOSS_PUR_REQ_A"}
        const page = "<html></html>", pdf = "%PDF-1.7 a spec's file", name = "kinds-of-file.pdf"
        const add = content => call_("upload", {...target, contentTypeEnumId: "RqCntInternal", contentFile: uploadedFile(name, content)}, "post")
        const disguised = add(page), listedThen = !!fileNamed(call_("filesData", target), name)
        const real = add(pdf), file = fileNamed(call_("filesData", target), name)
        // whatever the new version's own name: it is kept under the file's
        const version = content => call_("uploadVersion", {...target, drivePath: file.drivePath, contentFile: uploadedFile("v2.html", content)}, "post")
        const answers = {disguised, real, versionPage: version(page), versionPdf: version(pdf + ", again")}
        call_("remove", {...target, contentKey: file.contentKey}, "post")
        return {listedThen, answers: Object.fromEntries(Object.entries(answers).map(([key, answer]) => [key, answer.errors + message(answer)]))}
    },
    then({listedThen, answers}) {
        answers.disguised.includes("What kinds-of-file.pdf holds is not a .pdf file")
        !listedThen
        answers.versionPage.includes("What kinds-of-file.pdf holds is not a .pdf file")
        // the control: a PDF's bytes, and a new version of them
        !answers.real.includes("holds is not")
        answers.versionPdf == "A new version of kinds-of-file.pdf"
    }
})

feature("Records trash restores the request content, its original key and its versions, only for a file editor", {
    when() {
        const target = {recordEntity: request.recordEntity, recordId: "BOSS_PUR_REQ_A"}
        const name = "restore-request-file.txt"
        call_("upload", {...target, description: "Reviewed attachment", contentTypeEnumId: "RqCntInternal",
            contentFile: uploadedFile(name, "first version")}, "post")
        const file = fileNamed(call_("filesData", target), name)
        const key = JSON.parse(file.contentKey)
        const before = list("mantle.record.RecordContent", key)[0]
        call_("uploadVersion", {...target, drivePath: file.drivePath, contentFile: uploadedFile(name, "second version"), versionNote: "edited"}, "post")
        const removed = call_("remove", {...target, contentKey: file.contentKey}, "post")
        const removedRows = list("mantle.record.RecordContent", key).filter(row => !row.thruDate).length
        const trash = list("moqui.resource.ResourceTrash", {driveId: "BOSS_RECORDS", path: file.drivePath})[0]
        const show = () => (call_("Files/rows", {driveId: "BOSS_RECORDS", view: "trash"}).json.fileList || []).find(r => r.trashId === trash.trashId)
        const restore = () => call_("Files/restore", {trashId: trash.trashId}, "post")
        login("purchasing.read")
        let readerSees, readerRestore
        try { readerSees = !!show(); readerRestore = restore() } finally { login("john.doe") }
        const available = !!show()
        // An occupied destination refuses the move and must leave both the attachment relation and its trash unchanged.
        const location = sys(() => ec.resource.getLocationReference(before.contentLocation))
        sys(() => location.putText("another file"))
        const collision = restore()
        const afterCollision = {saved: sys(() => location.getText()), rows: list("mantle.record.RecordContent", key).filter(row => !row.thruDate).length,
            trashed: list("moqui.resource.ResourceTrash", {trashId: trash.trashId}).length}
        sys(() => location.delete())
        const restored = restore()
        const after = list("mantle.record.RecordContent", key)[0]
        const versions = call_("versions", {...target, drivePath: file.drivePath}).json.versionList
        const first = ec.screen.makeTest().rootScreen(commons).render("RecordFiles/driveDownload",
            {...target, drivePath: file.drivePath, versionName: versions[versions.length - 1].versionName}, null).output
        return {removed, removedRows, readerSees, readerRestore, available, collision, afterCollision, restored, before, after,
            listed: fileNamed(call_("filesData", target), name), text: sys(() => location.getText()), first,
            remaining: list("moqui.resource.ResourceTrash", {trashId: trash.trashId}).length}
    },
    then({removed, removedRows, readerSees, readerRestore, available, collision, afterCollision, restored, before, after, listed, text, first, remaining}) {
        removed.errors == "" && removedRows == 0 && available
        !readerSees && readerRestore.errors != ""
        collision.errors != "" && afterCollision.saved == "another file" && afterCollision.rows == 0 && afterCollision.trashed == 1
        restored.errors == "" && listed.contentKey == JSON.stringify({recordContentId: before.recordContentId})
        after.contentTypeEnumId == before.contentTypeEnumId && after.userId == before.userId && after.description == before.description
        text == "second version" && String(first) == "first version" && remaining == 0
    },
})

feature("a pre-snapshot deletion allows file-only recovery for a drive manager or a matching path edit share", {
    when() {
        const file = fileNamed(call_("filesData", request), "room-rules.txt")
        call_("remove", {...request, contentKey: file.contentKey}, "post")
        const trash = list("moqui.resource.ResourceTrash", {driveId: "BOSS_RECORDS", path: file.drivePath})[0]
        sys(() => {
            trash.restoreServiceName = null
            trash.recordEntityName = null
            trash.recordId = null
            trash.attachmentRowJson = null
            trash.recordContentId = null
            trash.update()
        })
        const row = () => (call_("Files/rows", {view: "trash", driveId: "BOSS_RECORDS"}).json.fileList || []).find(r => r.trashId == trash.trashId)
        const restore = () => call_("Files/restore", {trashId: trash.trashId}, "post")
        const readerSees = !!row(), denied = restore()
        const membership = sys(() => ec.entity.makeValue("moqui.resource.ResourceDriveMember").setAll({resourceDriveMemberId:"BOSS_TEST_TRASH_MANAGE",
            driveId:"BOSS_RECORDS", userId:ec.user.userId, permissionEnumId:"RdpManage", fromDate:new Date(0)}).create())
        let managerOffered
        try { managerOffered = row() } finally { sys(() => membership.delete()) }
        // the share is made by another who may edit the drive, as it works while its maker may
        const userId = ec.user.userId
        const maker = sys(() => ec.entity.makeValue("moqui.resource.ResourceDriveMember").setAll({resourceDriveMemberId:"BOSS_TEST_TRASH_MAKER",
            driveId:"BOSS_RECORDS", userId:"ORG_ZIZI_JD", permissionEnumId:"RdpEdit", fromDate:new Date(0)}).create())
        login("joe.developer")
        const share = sys(() => ec.entity.makeValue("moqui.resource.ResourceShare").setAll({resourceShareId:"BOSS_TEST_TRASH_PATH_EDIT",
            driveId:"BOSS_RECORDS", userId, permissionEnumId:"RspEdit", path:file.drivePath + ".other"}).create())
        login("john.doe")
        try {
            const otherShareSees = !!row()
            sys(() => { share.path = file.drivePath; share.update() })
            const scopedOffered = row(), restored = restore()
            return {readerSees, denied, managerOffered, otherShareSees, scopedOffered, restored, filePresent:!!fileNamed(call_("filesData", request), "room-rules.txt"),
                bytes:sys(() => ec.resource.getLocationReference("dbresource://mantle/content/" + file.drivePath).getText())}
        } finally { sys(() => { share.delete(); maker.delete() }) }
    },
    then({readerSees, denied, managerOffered, otherShareSees, scopedOffered, restored, filePresent, bytes}) {
        !readerSees && denied.errors != "" && !otherShareSees
        managerOffered.fileOnly && scopedOffered.fileOnly && scopedOffered.canRestore && restored.errors == ""
        bytes == "Book a room for an hour at most." && !filePresent
    },
})

feature("a storage move that fails keeps the original request attachment and bytes", {
    when() {
        const brokenRoot = "dbresource://spec-boss-record-move"
        return withConf("mantle@content-root", brokenRoot, () => {
            const name = "attachment-under-test.txt"
            const drive = sys(() => ec.entity.makeValue("moqui.resource.ResourceDrive").setAll({driveId:"BOSS_TEST_MOVE_FAILURE",
                driveName:"Temporary test drive", driveKindEnumId:"RdkRecords", rootLocation:brokenRoot}).create())
            try {
                call_("upload", {...request, contentTypeEnumId:"RqCntInternal", contentFile:uploadedFile(name,"original bytes")}, "post")
                const file = fileNamed(call_("filesData", request), name)
                const row = list("mantle.record.RecordContent", JSON.parse(file.contentKey))[0]
                // This damaged drive has a file where the storage operation requires a trash *directory*.
                sys(() => ec.resource.getLocationReference(brokenRoot + "/.trash").putText("unrelated existing file"))
                const removed = call_("remove", {...request, contentKey:file.contentKey}, "post")
                return {removed, kept:!!fileNamed(call_("filesData", request), name),
                    bytes:sys(() => ec.resource.getLocationReference(row.contentLocation).getText()),
                    trash:list("moqui.resource.ResourceTrash", {driveId:drive.driveId}).length}
            } finally { sys(() => drive.delete()) }
        })
    },
    then({removed, kept, bytes, trash}) {
        removed.errors != "" && kept && bytes == "original bytes" && trash == 0
    },
})

feature("unrecoverable managed storage refuses removal; unlinking a shared external location leaves its bytes", {
    when() {
        const root = "runtime://tmp/boss-record-trash-spec"
        const name = "store-policy.txt"
        const managed = withConf("mantle@content-root", root, () => {
            call_("upload", {...request, contentTypeEnumId:"RqCntInternal", contentFile:uploadedFile(name,"same shared contents")}, "post")
            const file = fileNamed(call_("filesData", request), name)
            const row = list("mantle.record.RecordContent", JSON.parse(file.contentKey))[0]
            const remove = call_("remove", {...request, contentKey:file.contentKey}, "post")
            return {remove, file, location:row.contentLocation, stillLinked:!!fileNamed(call_("filesData", request), name),
                bytes:sys(() => ec.resource.getLocationReference(row.contentLocation).getText())}
        })
        // The location is now outside every configured content root: removing its reference must leave the shared file alone.
        const unlinked = call_("remove", {...request, contentKey:managed.file.contentKey}, "post")
        const ref = ec.resource.getLocationReference(managed.location)
        const bytes = sys(() => ref.getText())
        sys(() => ref.delete())
        return {managed, unlinked, bytes, listed:!!fileNamed(call_("filesData", request), name)}
    },
    then({managed, unlinked, bytes, listed}) {
        managed.remove.errors.includes("cannot retain") && managed.stillLinked && managed.bytes == "same shared contents"
        unlinked.errors == "" && !listed && bytes == "same shared contents"
    },
})

feature("purging an expired deleted attachment discards the saved association and bytes together", {
    when() {
        const file = fileNamed(call_("filesData", request), "room-list.txt")
        const removed = call_("remove", {...request, contentKey:file.contentKey}, "post")
        const trash = list("moqui.resource.ResourceTrash", {driveId:"BOSS_RECORDS", path:file.drivePath})[0]
        const snapshot = trash.getMap(), trashId = trash.trashId, location = trash.trashLocation
        const purged = sys(() => {
            trash.trashedDate = new Date(Date.now() - 35 * 86400000)
            trash.update()
            return call("org.moqui.resource.TrashServices.purge#Trash", {daysToKeep:30})
        })
        return {removed, snapshot, purged, rows:list("moqui.resource.ResourceTrash", {trashId}).length,
            saved:sys(() => ec.resource.getLocationReference(location).getExists())}
    },
    then({removed, snapshot, purged, rows, saved}) {
        removed.errors == "" && snapshot.recordId == request.recordId && snapshot.recordContentId && !snapshot.attachmentRowJson
        purged.deletedCount >= 1 && rows == 0 && !saved
    },
})

feature("a record type without a content entity takes no file, with a clear error; an entity that is no record type shows none (SEC-BOS-87)", {
    allowMessageErrors: true,
    when() {
        const record = { recordEntity: "moqui.security.UserGroup", recordId: "ADMIN" }
        const notRecord = { recordEntity: "moqui.basic.Enumeration", recordId: "RqtSupport" }
        return { data: call_("filesData", record),
            refused: call_("upload", Object.assign({ contentFile: uploadedFile("x.txt", "x") }, record), "post"),
            notRecord: call_("filesData", notRecord),
            notRecordUpload: call_("upload", Object.assign({ contentFile: uploadedFile("x.txt", "x") }, notRecord), "post") }
    },
    then({ data, refused, notRecord, notRecordUpload }) {
        data.status == 200
        data.json.visible
        !data.json.hasContent
        refused.status == 400
        refused.json.errors.includes("has no files: its record type has no content entity")
        notRecord.status == 200
        !notRecord.json.visible
        notRecordUpload.status == 400
        notRecordUpload.json.errors.includes("is not a record type")
    },
})

feature("a record the user may not see shows no files and takes none", {
    allowMessageErrors: true,
    when() {
        sys(() => {
            if (!list("mantle.party.Party", { partyId: "BOSS_TEST_FILES_PRIVATE" }).length)
                call("create#mantle.party.Party", { partyId: "BOSS_TEST_FILES_PRIVATE", partyTypeEnumId: "PtyPerson", privateOwnerUserId: "ORG_ZIZI_JD" })
        })
        const hidden = { recordEntity: "mantle.party.Party", recordId: "BOSS_TEST_FILES_PRIVATE" }
        return { data: call_("filesData", hidden),
            refused: call_("upload", Object.assign({ contentFile: uploadedFile("secret.txt", "secret") }, hidden), "post"),
            rows: list("mantle.party.PartyContent", { partyId: "BOSS_TEST_FILES_PRIVATE" }).length }
    },
    then({ data, refused, rows }) {
        data.status == 200
        data.json.visible === false
        data.json.fileList === undefined
        refused.status == 400
        rows == 0
    },
})

feature("an order before its first attachment can take files without creating or linking to a missing folder", {
    when() {
        const data = call_("filesData", { recordEntity: "mantle.order.OrderHeader", recordId: "BOSS_CS_SO_HELD" })
        return { data, folder: ec.resource.getLastChange("dbresource://mantle/content/order/BOSS_CS_SO_HELD") }
    },
    then({ data, folder }) {
        data.status == 200
        data.errors == ""
        data.json.visible
        data.json.canUpload
        data.json.recordsDriveId == "BOSS_RECORDS"
        data.json.recordFolderPath == "order/BOSS_CS_SO_HELD"
        data.json.extraList.length == 0
        !data.json.filesUrl
        folder == null
    },
})

feature("the request's folder in the records drive: each file's place there, the folder's other files, a file's versions", {
    when() {
        const data = call_("filesData", request)
        const options = fileNamed(data, "calendar-options.txt")
        return { data, options, versions: call_("versions", Object.assign({ drivePath: options.drivePath }, request)) }
    },
    then({ data, options, versions }) {
        data.json.recordsDriveId == "BOSS_RECORDS"
        data.json.recordFolderPath == "request/BOSS_DEMO_REQUEST"
        data.json.filesUrl == "/qapps/Commons/Files?drive=BOSS_RECORDS&path=request%2FBOSS_DEMO_REQUEST"
        options.drivePath == "request/BOSS_DEMO_REQUEST/content_BOSS_DEMO_RC_OPTIONS/calendar-options.txt"
        options.location === undefined
        data.json.extraList.some((item) => item.name === "signed-quote.txt" && item.drivePath === "request/BOSS_DEMO_REQUEST/signed-quote.txt")
        !data.json.extraList.some((item) => item.name === "calendar-options.txt")
        versions.status == 200
        versions.json.versionList.length >= 2
        versions.json.versionList.some((version) => version.note === "Marked the option we chose")
        versions.json.canChange
    },
})

feature("a new version of a record's file with its note, a past one restored, a past one downloaded", {
    when() {
        const drivePath = "request/BOSS_DEMO_REQUEST/content_BOSS_DEMO_RC_OPTIONS/calendar-options.txt"
        const uploaded = call_("uploadVersion", Object.assign({ drivePath, versionNote: "Prices of 2027", contentFile: uploadedFile("whatever-name.txt", "Calendar options, 2027 prices\n") }, request), "post")
        const afterUpload = call_("versions", Object.assign({ drivePath }, request))
        const old = afterUpload.json.versionList[1]
        const oldText = ec.screen.makeTest().rootScreen(commons).render("RecordFiles/driveDownload", Object.assign({ drivePath, versionName: old.versionName }, request), null)
        const restored = call_("restoreVersion", Object.assign({ drivePath, versionName: old.versionName }, request), "post")
        const afterRestore = call_("versions", Object.assign({ drivePath }, request))
        const current = sys(() => ec.resource.getLocationReference("dbresource://mantle/content/" + drivePath).getText())
        return { uploaded, afterUpload, old, oldText, restored, afterRestore, current }
    },
    then({ uploaded, afterUpload, old, oldText, restored, afterRestore, current }) {
        uploaded.status == 200
        message(uploaded) == "A new version of calendar-options.txt"
        afterUpload.json.versionList[0].note == "Prices of 2027"
        afterUpload.json.versionList[0].userName == "John Doe"
        oldText.status == 200
        !String(oldText.output).includes("2027 prices")
        restored.status == 200
        afterRestore.json.versionList.length == afterUpload.json.versionList.length + 1
        afterRestore.json.versionList[0].note.startsWith("Restored version")
        current == String(oldText.output)
    },
})

feature("an approved agreement's PDF is kept as approved: its storer neither replaces, restores over nor removes it; another document stays theirs to change", {
    when() {
        const agreementId = sys(() => call("create#mantle.party.agreement.Agreement", { agreementTypeEnumId: "AgrPurchase",
            fromPartyId: "ORG_ZIZI_RETAIL", toPartyId: "ORG_ACME", fromDate: ec.user.nowTimestamp })).agreementId
        const record = { recordEntity: "mantle.party.agreement.Agreement", recordId: agreementId }
        const stored = contentTypeEnumId => sys(() => {
            const files = ec.resource.script("component://mr-mantle/service/mantle/record/RecordContent.js")
            const contentFile = uploadedFile("Agreement.txt", "first")
            const recordContentId = contentTypeEnumId === "AcntApprovedVersion"
                ? files.retain(record.recordEntity, agreementId, {contentTypeEnumId, fileName: "Agreement.txt"},
                    new Uint8Array([102,105,114,115,116]))
                : files.create(record.recordEntity, agreementId, {contentTypeEnumId, contentFile})
            const contentLocation = files.one(record.recordEntity, agreementId, recordContentId).contentLocation
            const drivePath = contentLocation.substring("dbresource://mantle/content/".length)
            return { drivePath, contentLocation, contentKey: JSON.stringify({recordContentId}), contentTypeEnumId }
        })
        const tries = (file) => {
            const versionName = sys(() => ec.resource.getLastChange(file.contentLocation).versionName)
            return {
                listed: (call_("filesData", record).json.fileList || []).find((item) => item.contentKey === file.contentKey),
                upload: call_("uploadVersion", { ...record, drivePath: file.drivePath, contentFile: uploadedFile("Agreement.txt", "second") }, "post"),
                text: sys(() => ec.resource.getLocationReference(file.contentLocation).getText()),
                restore: call_("restoreVersion", { ...record, drivePath: file.drivePath, versionName }, "post"),
                remove: call_("remove", { ...record, contentKey: file.contentKey }, "post"),
                exists: sys(() => ec.resource.getLocationReference(file.contentLocation).getExists())
            }
        }
        return { approved: tries(stored("AcntApprovedVersion")), other: tries(stored("AcntDocument")) }
    },
    then({ approved, other }) {
        approved.listed.isImmutable
        !approved.listed.canRemove
        approved.upload.errors.includes("You may not change the files")
        approved.text == "first"
        approved.restore.errors.includes("You may not change the files")
        approved.remove.errors.includes("You may not remove")
        approved.exists
        other.listed.canRemove
        other.upload.errors == ""
        other.text == "second"
        other.remove.errors == ""
        !other.exists
    },
})

feature("Add from Files: a copy of a drive file on the record, with its content row", {
    when() {
        const driveId = sys(() => call("org.moqui.resource.FileServices.ensure#PersonalDrive", {})).driveId
        const before = list("mantle.record.RecordContent", { recordEntityName: "mantle.request.Request", recordId: "BOSS_DEMO_REQUEST" }).length
        const added = call_("addFromFiles", Object.assign({ itemsJson: JSON.stringify([{ driveId, path: "Documents/Budget 2027.csv" }]), contentTypeEnumId: "RqCntInternal" }, request), "post")
        const rows = list("mantle.record.RecordContent", { recordEntityName: "mantle.request.Request", recordId: "BOSS_DEMO_REQUEST" })
        const row = rows.find((item) => String(item.contentLocation || "").endsWith("/Budget 2027.csv"))
        const picker = call_("pickerFolder", Object.assign({ driveId, path: "Documents" }, request))
        return { before, added, after: rows.length, row, picker, text: row ? sys(() => ec.resource.getLocationReference(row.contentLocation).getText()) : null }
    },
    then({ before, added, after, row, picker, text }) {
        added.status == 200
        message(added) == "Added Budget 2027.csv to Request Set up the shared team calendar"
        after == before + 1
        row.contentLocation.startsWith("dbresource://mantle/content/request/BOSS_DEMO_REQUEST/content_")
        row.userId == "EX_JOHN_DOE"
        row.contentTypeEnumId == "RqCntInternal"
        text.startsWith("month,income")
        picker.json.fileList.some((item) => item.name === "Budget 2027.csv")
    },
})

feature("the record folder's versions and files: refused outside the record's folder", {
    allowMessageErrors: true,
    when() {
        const outside = call_("versions", Object.assign({ drivePath: "request/OTHER_REQUEST/content_X/x.txt" }, request))
        const climb = call_("driveDownload", Object.assign({ drivePath: "request/BOSS_DEMO_REQUEST/../BOSS_OTHER/x.txt" }, request))
        return { outside, climb }
    },
    then({ outside, climb }) {
        outside.status == 400
        outside.errors.includes("Not a file of this record")
        climb.status == 400
    },
})

// Big-Reviews1 6.4 (Joins A2-01, A2-06): a file of the record's folder previews by its kind after the record's check of its
// path, an image's picture comes from thumb, a path outside the folder is refused; and the record's files as one zip
feature("a record folder's file previews by its kind, a path outside the folder is refused, and the files download as one zip", {
    allowMessageErrors: true,
    when() {
        const data = call_("filesData", request)
        const text = call_("preview", Object.assign({ drivePath: fileNamed(data, "calendar-options.txt").drivePath }, request))
        const picture = call_("thumb", Object.assign({ drivePath: fileNamed(data, "team-calendar.png").drivePath, size: "64" }, request))
        const map = call_("preview", Object.assign({ drivePath: fileNamed(data, "room-map.svg").drivePath }, request))
        const outside = call_("preview", Object.assign({ drivePath: "request/OTHER_REQUEST/content_X/x.txt" }, request))
        const zip = call_("downloadZip", request)
        const hidden = call_("downloadZip", { recordEntity: "mantle.party.Party", recordId: "BOSS_TEST_FILES_PRIVATE" })
        // the files of one zip are held to the size that a drive's are
        const large = withConf("resource-facade/drive-share@user-zip-max-bytes", "10", () => call_("downloadZip", request))
        return { text, picture, map, outside, zip, hidden, large }
    },
    then({ text, picture, map, outside, zip, hidden, large }) {
        text.status == 200
        text.json.kind == "text"
        text.json.text.includes("Shared calendar in Commons")
        text.json.previewLocation === undefined
        picture.status == 200
        picture.output.length > 0
        !picture.output.startsWith("{")
        // an SVG is given as its text, for the page to draw in an image
        [map.json.kind, map.json.svgText] == ["image", "<svg><title>Rooms</title></svg>"]
        outside.status == 400
        outside.errors.includes("Not a file of this record")
        zip.status == 200
        zip.output.startsWith("PK")
        hidden.status == 400
        large.status == 400 && large.errors.includes("too large to download as one zip")
    },
})

// ACC-UI-006: in the terminal a record screen's record-files element loads the app root's RecordFiles panel on its record, as the
// qvt client does, rather than a placeholder whose browser key followed the focused link
feature("a record's Files tab in the terminal loads the app's RecordFiles panel on that record", {
    when() {
        const out = ec.screen.makeTest().rootScreen("component://mr-boss/screen/Projects.xml").renderMode("tui")
            .render("Projects/ProjectDetail/Files", { workEffortId: "IRON", lastStandalone: "true" }, null)
        return { status: out.status, output: String(out.output || "") }
    },
    then({ status, output }) {
        status == 200
        /"t":"dynamicContainer"/.test(output)
        /RecordFiles\?[^"]*recordEntity=mantle\.work\.effort\.WorkEffort/.test(output)
        /recordId=IRON/.test(output)
        !/"t":"placeholder"[^}]*record-files/.test(output)
    }
})

// Big-Reviews1 small faults 6: the terminal twin (RecordFilesTui) offers what a terminal can of the browser's zip and previews,
// as links that download: all the files as one zip, and a picture's or a PDF's preview (a file of the record's folder by its
// thumb, another inline); one tui render of the demo request's files
feature("the terminal's files have the zip and the previews as download links", {
    when() {
        const out = ec.screen.makeTest().rootScreen(commons).renderMode("tui").render("RecordFiles/RecordFilesTui", request, null)
        ec.message.clearErrors()
        return { status: out.status, output: String(out.output || "") }
    },
    then({ status, output }) {
        status == 200
        !output.includes("Error rendering") && !output.includes("Exception in render")
        output.includes("team-calendar.png")
        /RecordFiles\/downloadZip\?[^"]*recordId=BOSS_DEMO_REQUEST/.test(output)
        /RecordFiles\/thumb\?[^"]*drivePath=[^"]*team-calendar\.png/.test(output)
        !/RecordFiles\/thumb\?[^"]*calendar-options\.txt/.test(output)
    }
})
