// Record attachment trash is visible only to operators who could remove the same attachment today.

const files = ec.resource.script("component://mr-mantle/service/mantle/record/RecordContent.js")
const orderFiles = ec.resource.script("component://mr-mantle/service/mantle/order/OrderFiles.js")
// A retained version is read through its own content use. Only a working file of this record may be opened by path.
const working = row => !!row && !row.contentUseId && row.isImmutable !== "Y" && !row.importedEvidenceStatus && files.validLocation(row)
// Only a direct, ordinary file in a request's folder can be an extra. Attachment subdirectories need a current row.
const extra = (content, folderPath, path) => {
    if (content?.recordEntityName !== "mantle.request.Request" || !folderPath || !path.startsWith(folderPath + "/")) return false
    const name = path.slice(folderPath.length + 1)
    return !!name && !/^(content_|summary_|\.)|[\\/%?#\x00-\x1f]/i.test(name)
}
// A merged content row belongs to one entity as well as one key. An ended or unverified row cannot be read.
function query(content, recordId) {
    if (!content.recordEntityName) return ec.entity.find(content.entityName).condition(content.keyField, recordId)
    const query = files.find(content.recordEntityName, recordId)
    return content.clientRequest ? query.condition("audienceEnumId", "RecExternal") : query
}
function rehash(row) {
    if (!row?.recordContentId) return
    const current = files.one(row.recordEntityName, row.recordId, row.recordContentId, true)
    if (!working(current) || current.contentLocation !== row.contentLocation)
        throw new Error("CONTENT_UNAVAILABLE: Reload the attachment")
    files.rehash(row.recordEntityName, row.recordId, row.recordContentId)
}

// What a list of many trash rows reads once for the call, in place of once a row: the records drive's access, for paths
// FileServices.list#Trash found in records the user may see (a share of a path gives no more there), and by record its
// info, content type and whether the user may change it.
function forCall(access) {
    return {access, records: new Map()}
}
// The record's info, content type and change check, read once per record for the call.
function recordOf(recordEntityName, recordId, known) {
    const key = recordEntityName + "\u0000" + recordId
    const cached = known?.records.get(key)
    if (cached) return cached
    const info = ec.service
        .sync()
        .name("ironstone.shared.ChatterServices.get#RecordInfo")
        .parameters({recordEntityName, recordId, forFiles: true})
        .call()
    const visible = !!info.visible && !!info.info
    const record = {
        visible,
        content: visible
            ? ec.service.sync().name("ironstone.shared.RecordFilesServices.get#ContentType").parameter("info", info.info).call()
                  .contentType
            : null,
        mayChangeRecord: null
    }
    if (known) known.records.set(key, record)
    return record
}
// Whether a content row's file is kept as it is, never replaced or removed by anyone: one marked immutable (an issued
// invoice's), a posted payment's, a published production instruction (only ended, Mantle's store#OperationInstruction), an
// agreement's PDF as approved, an order's confirmation, issued documents and suppliers' evidence (Mantle OrderFiles.js), and the
// evidence a check names. content is RecordFilesServices.get#ContentType's contentType.
function kept(content, row, entityName) {
    return (
        row.isImmutable === "Y" ||
        !!row.contentUseId ||
        !!row.importedEvidenceStatus ||
        (content.isExpenseClaim && row.contentTypeEnumId === "IctReceipt") ||
        !!content.paymentContentLocked ||
        (entityName === "mantle.work.effort.WorkEffort" && row.contentTypeEnumId === "WectInstruction") ||
        (entityName === "mantle.party.agreement.Agreement" && row.contentTypeEnumId === "AcntApprovedVersion") ||
        (entityName === "mantle.order.OrderHeader" && orderFiles.issued(row)) ||
        (content.protectedContentIds || []).includes(String(row.workEffortContentId))
    )
}
// Whether the user removes a file that is not kept, and restores it from the trash: one they added, or any by the record's own rule
// for its files where it has one (get#ContentType mayChangeFiles), else with mayChangeRecord (check#MayChangeRecord)
const added = row => !!row?.userId && row.userId === ec.user.userId
const removesFile = (content, row, mayChangeRecord = false) => added(row) || (content.mayChangeFiles ?? mayChangeRecord)
// Whether they give it a new version or restore an earlier one: the same, but the record's own rule decides for one they added too
const replacesFile = (content, row, mayChangeRecord = false) => content.mayChangeFiles ?? (added(row) || mayChangeRecord)
function mayChange(content, row, entityName, recordId, record = null) {
    if (
        !content ||
        content.catalogCanChange === false ||
        kept(content, row, entityName) ||
        (row.contentTypeEnumId === "PctCheckImage" && !content.paymentCanReadCheck)
    )
        return false
    if (added(row)) return true
    if (content.mayChangeFiles != null) return content.mayChangeFiles
    if (record && record.mayChangeRecord != null) return record.mayChangeRecord
    const answer = !!ec.service
        .sync()
        .name("ironstone.shared.ChatterServices.check#MayChangeRecord")
        .parameters({recordEntityName: entityName, recordId, contentType: content})
        .call()?.mayChange
    if (record) record.mayChangeRecord = answer
    return answer
}

// The attachment a trash row restores, or null when the user may not restore it. known (forCall) holds what a list of
// many rows reads once; without it each read is the row's own.
function recoverable(trash, known = null) {
    if (!trash || !trash.recordEntityName || !trash.recordId ||
        trash.restoreServiceName !== "ironstone.shared.RecordFilesServices.restore#RecordFile") return null
    const recordEntityName = trash.recordEntityName,
        recordId = trash.recordId
    const access =
        known?.access ||
        ec.service
            .sync()
            .name("org.moqui.resource.FileServices.get#DriveAccess")
            .parameters({driveId: trash.driveId, path: trash.path})
            .call()
    if (access.level < 1 || access.drive?.driveKindEnumId !== "RdkRecords" || access.drive.readOnly) return null
    if (String(access.drive.driveId) !== String(trash.driveId)) return null
    const record = recordOf(recordEntityName, recordId, known)
    if (!record.visible) return null
    const content = record.content
    if (!content) return null
    let row
    if (content.recordEntityName) {
        if (!trash.recordContentId || trash.attachmentRowJson || content.recordEntityName !== recordEntityName) return null
        const find = files.find(recordEntityName, recordId, true).condition("recordContentId", trash.recordContentId)
        row = (known ? find : find.forUpdate(true)).one()
        const {ms} = ec.resource.script("component://mr-mantle/service/mantle/ledger/EntityLib.js")
        if (!working(row) || row.recordEntityName !== recordEntityName || !row.thruDate || ms(row.thruDate) !== ms(trash.trashedDate) ||
            (trash.originalThruDate && ms(trash.originalThruDate) <= ms(ec.user.nowTimestamp)) ||
            (row.importedEvidenceStatus && row.importedEvidenceStatus !== "verified")) return null
    } else {
        if (!trash.attachmentRowJson || trash.recordContentId) return null
        row = JSON.parse(trash.attachmentRowJson)
    }
    if (
        String(row[content.keyField]) !== String(recordId) ||
        String(row.contentLocation) !== access.drive.rootLocation.replace(/\/+$/, "") + "/" + trash.path ||
        !mayChange(content, row, recordEntityName, recordId, record)
    )
        return null
    return {drive: access.drive, content, row}
}

;({forCall, kept, removesFile, replacesFile, mayChange, recoverable, query, rehash, working, extra})
