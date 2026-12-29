// Somebody who is from outside now (ec.user.isOutsideAccount), with files and notes of their own from before: nothing new comes in, and
// Files and Knowledge still let them take the files out of the trash and delete both (FileServices get#DriveAccess canTrash, WikiServices
// get#WikiPageAccess canDelete).
// Run: ./moq test mr-boss --spec LeftNotesAndFiles
const userId = "SPEC_LEFT_NF"
const rowsOf = (name, fields) => ec.entity.find(name).condition(fields).disableAuthz()
const make = (name, fields) => ec.entity.makeValue(name).setFields(fields, true, null, null).create()

function run(name, parameters) {
    const out = ec.service.sync().name(name).parameters(parameters || {}).disableAuthz().call() || {}
    const error = ec.message.hasError() ? ec.message.getErrorsString().trim() : ""
    ec.message.clearErrors()
    return Object.assign({}, out, {error})
}

spec({
    setupSpec() {
        ec.user.internalLoginUser("john.doe")
        ec.artifactExecution.disableAuthz()
        make("moqui.security.UserAccount", {userId, username: "spec.left.nf", userFullName: "Left", disabled: "N"})
        make("moqui.security.UserGroup", {userGroupId: userId, description: "Staff of the spec"})
        make("moqui.security.UserGroupMember", {userGroupId: userId, userId, fromDate: 0})
    },
    cleanupSpec() {
        ec.user.internalLoginUser("john.doe")
        ec.artifactExecution.disableAuthz()
        rowsOf("moqui.security.UserGroup", {userGroupId: userId}).deleteAll()
    }
})

feature("a drive and notes that take nothing new are still emptied by their owner", {
    when() {
        ec.user.internalLoginUser("spec.left.nf")
        const {driveId} = run("org.moqui.resource.FileServices.ensure#PersonalDrive")
        const root = rowsOf("moqui.resource.ResourceDrive", {driveId}).one().rootLocation
        for (const name of ["a.txt", "b.txt"]) ec.resource.getLocationReference(root + "/" + name).putText(name)
        const {wikiPageId} = run("org.moqui.resource.WikiServices.update#WikiPage", {wikiSpaceId: run("org.moqui.resource.WikiServices.ensure#UserNotesSpace").wikiSpaceId,
            pageName: "Milk", pageText: "milk"})
        rowsOf("moqui.security.UserGroupMember", {userId}).deleteAll()

        const rail = run("ironstone.commons.DriveServices.get#FilesData").driveList.find(drive => drive.driveId === driveId)
        const {folder} = run("ironstone.commons.DriveServices.list#FolderView", {driveId, path: ""})
        const trashed = run("org.moqui.resource.FileServices.trash#Resource", {driveId, path: "a.txt"})
        const trash = run("ironstone.commons.DriveServices.find#FileRows", {view: "trash", driveId})
        const need = name => run("ironstone.commons.KnowledgeServices.get#PageRef", {wikiPageId, need: name}).error
        return {
            rail, folder, trashed: trashed.error, drive: trash.drive, canRestore: trash.fileList.map(row => row.canRestore), update: need("update"), delete: need("delete"),
            deleted: run("ironstone.commons.KnowledgeServices.delete#Page", {wikiPageId}).error, left: rowsOf("moqui.resource.wiki.WikiPage", {wikiPageId}).count()
        }
    },
    then(v) {
        for (const drive of [v.rail, v.folder, v.drive]) assert.deepEqual([drive.canWrite, drive.canTrash], [false, true])
        v.trashed == "" && v.canRestore == [true]
        v.update != "" && v.delete == "" && v.deleted == ""
        v.left == 0
    }
})
