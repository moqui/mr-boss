// Record attachment trash is visible only to operators who could remove the same attachment today.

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
// agreement's PDF as approved, and the evidence a check names. content is RecordFilesServices.get#ContentType's contentType.
function kept(content, row, entityName) {
    return (
        row.isImmutable === "Y" ||
        !!content.paymentContentLocked ||
        (entityName === "mantle.work.effort.WorkEffort" && row.contentTypeEnumId === "WectInstruction") ||
        (entityName === "mantle.party.agreement.Agreement" && row.contentTypeEnumId === "AcntApprovedVersion") ||
        (content.protectedContentIds || []).includes(String(row.workEffortContentId))
    )
}
function mayChange(content, row, entityName, recordId, record = null) {
    if (
        !content ||
        content.catalogCanChange === false ||
        kept(content, row, entityName) ||
        (row.contentTypeEnumId === "PctCheckImage" && !content.paymentCanReadCheck)
    )
        return false
    if (row.userId && row.userId === ec.user.userId) return true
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
    if (!trash || !trash.attachmentRowJson || !trash.attachmentRecordEntity || !trash.attachmentRecordId) return null
    const recordEntityName = trash.attachmentRecordEntity,
        recordId = trash.attachmentRecordId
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
    const row = JSON.parse(trash.attachmentRowJson)
    if (
        !content ||
        String(row[content.keyField]) !== String(recordId) ||
        String(row.contentLocation) !== access.drive.rootLocation.replace(/\/+$/, "") + "/" + trash.path ||
        !mayChange(content, row, recordEntityName, recordId, record)
    )
        return null
    return {drive: access.drive, content, row}
}

;({forCall, kept, mayChange, recoverable})
