// Issued evidence stays exact through the same Files services that permit ordinary supporting-file changes.
const helper = () => ec.resource.script("component://mr-boss/test/Accounting/AccountingSpecLib.js")
const lib = () => ec.resource.script("component://mr-mantle/service/mantle/ledger/AccountingPolicy.js")
const invoke = (name, parameters) => helper().call(name, parameters)
const files = (operation, parameters = {}) =>
    invoke("ironstone.shared.RecordFilesServices." + operation, {...record, ...parameters})
const refuse = (operation, parameters = {}) =>
    helper().refusal("ironstone.shared.RecordFilesServices." + operation, {...record, ...parameters})
const as = (user, action) => helper().asUser(user, action, false)
const bytes = location => {
    const stream = ec.resource.getLocationReference(location).getInputStream()
    try {
        return StringUtilities.base64Encode(stream.readAllBytes())
    } finally {
        stream.close()
    }
}
let record, issued, support, supportArchive, issuedBytes, supportBytes, sentCopyId
spec({
    stepwise: true,
    setupSpec() {
        login("john.doe")
        ec.artifactExecution.disableAuthz()
        ec.factory.getTool("MailCapture").enable()
        as("finance.ar", () => {
            const made = invoke("mantle.account.InvoiceServices.create#Receivable", {
                organizationPartyId: "BOSS_ACCT_ORG",
                customerPartyId: "ORG_ACME",
                description: "Issued files integrity"
            })
            record = {recordEntityName: "mantle.account.invoice.Invoice", recordId: made.invoiceId}
            invoke("mantle.account.InvoiceServices.store#InvoiceDraftItem", {
                invoiceId: made.invoiceId,
                itemTypeEnumId: "ItemTimeEntry",
                quantity: "1",
                amount: "19"
            })
            const invoiceContentId = "BOSS_ISSUED_LIVE_SUPPORT"
            const contentLocation =
                "dbresource://mantle/content/invoice/" + made.invoiceId + "/content_" + invoiceContentId + "/Scope.txt"
            ec.resource.getLocationReference(contentLocation).putText("Original supporting scope")
            invoke("create#mantle.record.RecordContent", {
                recordContentId: invoiceContentId,
                ...record,
                contentLocation,
                contentTypeEnumId: "IctInvoiceDocument"
            })
            support = lib().one("mantle.record.RecordContent", {recordContentId: invoiceContentId}).getMap()
            const reviewed = invoke("mantle.account.InvoiceServices.get#InvoiceDeliveryAttachments", {invoiceId: made.invoiceId})
            const detail = invoke("mantle.account.InvoiceServices.get#InvoiceFinanceDetail", {invoiceId: made.invoiceId})
            const sent = invoke("mantle.account.InvoiceServices.send#Invoice", {
                invoiceId: made.invoiceId,
                lastUpdatedStamp: detail.invoice.lastUpdatedStamp,
                operationKey: "boss-issued-file-proof",
                toAddresses: "issued-file@example.test",
                attachmentContentIdList: [invoiceContentId],
                attachmentVersions: {[invoiceContentId]: reviewed.attachmentRows[0].attachmentVersion}
            })
            issued = lib().one("mantle.record.RecordContent", {recordContentId: sent.invoiceContentId}).getMap()
            sentCopyId = sent.attachmentRows[0].invoiceContentId
            supportArchive = lib().one("mantle.record.RecordContent", {recordContentId: sentCopyId}).contentLocation
            issuedBytes = bytes(issued.contentLocation)
            supportBytes = bytes(supportArchive)
        })
    },
    cleanupSpec() {
        ec.factory.getTool("MailCapture").reset()
        login("john.doe")
    }
})

feature("issued files are read only and invoice view alone permits no Files mutations even with artifact authz disabled", {
    when() {
        const ar = as("finance.ar", () => files("get#RecordFiles"))
        const reader = as("finance.read", () => files("get#RecordFiles"))
        const parameters = {contentFile: uploadedFile("Extra.txt", "Ordinary invoice evidence"), contentTypeEnumId: "IctNote"}
        const denied = as("finance.read", () => refuse("upload#RecordFile", parameters))
        const allowed = as("finance.ar", () => files("upload#RecordFile", parameters))
        return {ar, reader, denied, allowed}
    },
    then({ar, reader, denied, allowed}) {
        ar.canUpload == true
        ar.fileList.find(row => row.contentKey.includes(issued.recordContentId)).canRemove == false
        !ar.fileList.find(row => row.contentKey.includes(issued.recordContentId)).drivePath
        ar.fileList.find(row => row.contentKey.includes(support.recordContentId)).canRemove == true
        reader.canUpload == false
        reader.fileList.every(row => !row.canRemove)
        denied.includes("may not add files")
        allowed.createdList.length == 1
        allowed.failedList.length == 0
    }
})

feature("generic remove and version writes cannot delete or overwrite main or supporting issued evidence", {
    when() {
        return as("finance.ar", () => {
            const remove = refuse("remove#RecordFile", {contentKey: JSON.stringify({recordContentId: issued.recordContentId})})
            const paths = [issued.contentLocation, supportArchive].map(location =>
                location.slice("dbresource://mantle/content/".length)
            )
            const refusals = paths.map(drivePath => ({
                upload: refuse("upload#RecordFileVersion", {
                    drivePath,
                    contentFile: uploadedFile("Tampered.pdf", "%PDF-1.7 Tampered bytes")
                }),
                restore: refuse("restore#RecordFileVersion", {drivePath, versionName: "1111111111111111111111111111111111111111"})
            }))
            return {
                remove,
                refusals,
                after: bytes(issued.contentLocation),
                supportAfter: bytes(supportArchive),
                row: lib().one("mantle.record.RecordContent", {recordContentId: issued.recordContentId})
            }
        })
    },
    then({remove, refusals, after, supportAfter, row}) {
        remove.includes("may not remove")
        refusals.every(result => !!result.upload && !!result.restore)
        after == issuedBytes
        supportAfter == supportBytes
        row.recordContentId == issued.recordContentId
        row.contentLocation == issued.contentLocation
        row.isImmutable == "Y"
    }
})

feature("ordinary supporting evidence remains versionable and removable while its sent copy stays exact", {
    when() {
        return as("finance.ar", () => {
            const drivePath = support.contentLocation.slice("dbresource://mantle/content/".length)
            files("upload#RecordFileVersion", {drivePath, contentFile: uploadedFile("Scope.txt", "Updated supporting scope")})
            const versions = files("get#RecordFileVersions", {drivePath})
            const old = versions.versionList[1]
            if (!old?.versionName) throw new Error("A real prior supporting-file version is required")
            const restored = files("restore#RecordFileVersion", {drivePath, versionName: old.versionName})
            const restoredText = ec.resource.getLocationReference(support.contentLocation).getText()
            const removed = files("remove#RecordFile", {contentKey: JSON.stringify({recordContentId: support.recordContentId})})
            return {
                versions,
                restored,
                restoredText,
                removed,
                liveExists: ec.resource.getLocationReference(support.contentLocation).getExists(),
                // a removed file goes to the records drive's trash, with its versions (TrashServices.trash#Location)
                trashed: ec.entity.find("moqui.resource.ResourceTrash").condition({driveId: "BOSS_RECORDS", path: drivePath}).disableAuthz().one(),
                archive: bytes(supportArchive),
                main: bytes(issued.contentLocation)
            }
        })
    },
    then({versions, restored, restoredText, removed, liveExists, trashed, archive, main}) {
        versions.canChange == true
        versions.versionList.length >= 2
        restored.message.toLowerCase().includes("restored")
        restoredText == "Original supporting scope"
        !!removed.message
        liveExists == false
        trashed != null && ec.resource.getLocationReference(trashed.trashLocation).getText() == "Original supporting scope"
        archive == supportBytes
        main == issuedBytes
    }
})

feature("the original working attachment can be restored by an editor, while issued files read the preserved bytes", {
    when() {
        const trashForSupport = () => ec.entity.find("moqui.resource.ResourceTrash")
            .condition("recordContentId", support.recordContentId).disableAuthz().list()[0]
        const trash = trashForSupport()
        const hidden = as("finance.read", () => files("get#RecordFiles")).fileList
        const expired = as("finance.ar", () => refuse("get#RecordFile", {contentKey: JSON.stringify({recordContentId: support.recordContentId})}))
        const denied = as("finance.read", () => refuse("restore#RecordFile", {trashId: trash.trashId}))
        const restored = as("finance.ar", () => {
            files("restore#RecordFile", {trashId: trash.trashId})
            const row = lib().one("mantle.record.RecordContent", {recordContentId: support.recordContentId})
            const result = {active: !row.thruDate, digest: row.contentHash, text: ec.resource.getLocationReference(row.contentLocation).getText()}
            files("remove#RecordFile", {contentKey: JSON.stringify({recordContentId: support.recordContentId})})
            return result
        })
        const stale = trashForSupport()
        stale.trashedDate = new Date(Date.now() - 35 * 86400000)
        stale.update()
        invoke("org.moqui.resource.TrashServices.purge#Trash", {daysToKeep: 30})
        const ended = lib().one("mantle.record.RecordContent", {recordContentId: support.recordContentId})
        const purged = !trashForSupport() && !ec.resource.getLocationReference(stale.trashLocation).getExists()
        ec.resource.getLocationReference(issued.contentLocation).putText("Changed working copy")
        ec.resource.getLocationReference(supportArchive).putText("Changed support copy")
        const download = recordContentId => as("finance.read", () => {
            const file = files("get#RecordFile", {contentKey: JSON.stringify({recordContentId})})
            return StringUtilities.base64Encode(file.contentBytes)
        })
        return {trash, hidden, denied, expired, restored, ended, purged, main: download(issued.recordContentId), archive: download(sentCopyId)}
    },
    then({trash, hidden, denied, expired, restored, ended, purged, main, archive}) {
        trash.recordEntityName == record.recordEntityName && trash.recordId == record.recordId
        !trash.attachmentRowJson && !!denied && !!expired
        !hidden.some(row => row.contentKey.includes(support.recordContentId))
        restored.active && restored.text == "Original supporting scope"
        restored.digest == ec.resource.digestText(restored.text)
        purged && !!ended.thruDate
        main == issuedBytes
        archive == supportBytes
    }
})
