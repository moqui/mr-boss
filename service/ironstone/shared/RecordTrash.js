// Record attachment trash is visible only to operators who could remove the same attachment today.
function mayChange(content, row, entityName, recordId) {
    if (!content || content.catalogCanChange === false || row.isImmutable === 'Y' || content.paymentContentLocked ||
        (row.contentTypeEnumId === 'PctCheckImage' && !content.paymentCanReadCheck) ||
        (entityName === 'mantle.work.effort.WorkEffort' && row.contentTypeEnumId === 'WectInstruction') ||
        (content.protectedContentIds || []).includes(String(row.workEffortContentId))) return false
    if (row.userId && row.userId === ec.user.userId) return true
    return !!ec.service.sync().name('ironstone.shared.ChatterServices.check#MayChangeRecord')
        .parameters({recordEntityName: entityName, recordId, contentType: content}).call()?.mayChange
}

function recoverable(trash) {
    if (!trash || !trash.attachmentRowJson || !trash.attachmentRecordEntity || !trash.attachmentRecordId) return null
    const recordEntityName = trash.attachmentRecordEntity, recordId = trash.attachmentRecordId
    const access = ec.service.sync().name('org.moqui.resource.FileServices.get#DriveAccess')
        .parameters({driveId: trash.driveId, path: trash.path}).call()
    if (access.level < 1 || access.drive?.driveKindEnumId !== 'RdkRecords' || access.drive.readOnly) return null
    const info = ec.service.sync().name('ironstone.shared.ChatterServices.get#RecordInfo')
        .parameters({recordEntityName, recordId, forFiles: true}).call()
    if (!info.visible || !info.info) return null
    const content = ec.service.sync().name('ironstone.shared.RecordFilesServices.get#ContentType').parameter('info', info.info).call().contentType
    const row = JSON.parse(trash.attachmentRowJson)
    if (!content || String(row[content.keyField]) !== String(recordId) ||
        String(row.contentLocation) !== access.drive.rootLocation.replace(/\/+$/, '') + '/' + trash.path ||
        !mayChange(content, row, recordEntityName, recordId)) return null
    return {drive: access.drive, content, row}
}

;({mayChange, recoverable})
