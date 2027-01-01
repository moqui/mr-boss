// Commons Files (screen/Commons/Files.xml and Files.qvue, Drives, DriveSettings, service/ironstone/commons/DriveServices.xml,
// impl-drawers-commons.md M8): the browser's JSON transitions under the Commons app root as john.doe on the files demo
// (data/demo/20FilesKnowledgeAndMail.xml): the rail, folders with their versions, tags and favorites; new folders and text files,
// rename, move and copy; an edit of a file someone else saved meanwhile; uploads with the replace, keep both and skip answers; versions, compare and restore; the trash;
// search, tags, favorites and recent; downloads and zips; the drives screens; the records drive, which shows only the
// records a user may see; and another user (joe.developer) refused on john.doe's private files. The palette's files and
// Compose's Attach from Files too (Commons Home's recent files are CommonsSettings' render of Home).
// Run: ./moq test mr-boss --spec Files
const commons = "component://mr-boss/screen/Commons.xml"
const comms = "component://mr-boss/screen/Comms.xml"
const FILES = "org.moqui.resource.FileServices"
let personalDriveId

function render(root, path, parameters, method) {
    const str = ec.screen.makeTest().rootScreen(root).render(path, parameters || {}, method || null)
    let json = null
    try { json = JSON.parse(str.output) } catch (err) { json = null }
    const errors = (json && !Array.isArray(json) && json.errors) || str.errorMessages.join(" | ")
    ec.message.clearErrors()
    return { status: str.status, errors: errors || "", json: json || {}, output: String(str.output || "") }
}
const get = (name, parameters) => render(commons, `Files/${name}`, parameters, null)
const post = (name, parameters) => render(commons, `Files/${name}`, parameters, "post")
function sys(run) {
    const wasDisabled = ec.artifactExecution.disableAuthz()
    try { return run() } finally { if (!wasDisabled) ec.artifactExecution.enableAuthz() }
}
const names = (answer) => (answer.json.fileList || []).map((row) => row.name)
const row = (answer, name) => (answer.json.fileList || []).find((item) => item.name === name)
const message = (answer) => ((answer.json.messageInfos || [])[0] || {}).message || ""

spec({
    setupSpec() {
        sys(() => call("ironstone.commons.FilesDemoServices.load#FilesDemo", {}))
        login("john.doe")
        personalDriveId = sys(() => call(`${FILES}.ensure#PersonalDrive`, {})).driveId
    },
    cleanupSpec() { login("john.doe") },
})

feature("the rail: My files first, the shared drives, Records, the tags and the shares waiting; the open drive's storage on request", {
    when() {
        return { rail: get("filesData"), team: get("usage", { driveId: "BOSS_DEMO_TEAM" }), records: get("usage", { driveId: "BOSS_RECORDS" }) }
    },
    then({ rail, team, records }) {
        const { status, errors, json } = rail
        status == 200
        errors == ""
        json.personalDriveId == personalDriveId
        json.driveList[0].isPersonal
        json.driveList.some((drive) => drive.driveId === "BOSS_DEMO_TEAM" && drive.quotaBytes == 52428800)
        json.driveList.every((drive) => drive.usedBytes == null)
        team.json.usage.usedBytes > 0
        team.json.usage.quotaBytes == 52428800
        team.json.usage.usedPercent != null
        records.json.usage == null
        json.recordsDriveId == "BOSS_RECORDS"
        json.tagList.map((tag) => tag.tagName).includes("Work")
        json.pendingShareCount >= 1
    },
})

feature("the website drive is git in the database", {
    requires: ["git"],
    when() { return get("filesData") },
    then({ status, errors, json }) {
        status == 200
        errors == ""
        json.driveList.some((drive) => drive.driveId === "BOSS_DEMO_WEB" && drive.storage === "git-db")
    },
})

// another with every commit, it would have a page that is told of one offer a refresh that shows nothing new
feature("what the page reads of a git drive has not its head commit", {
    when() {
        const driveId = "BOSS_DEMO_WEB"
        const [folder, trash] = [get("folder", { driveId, path: "" }), get("rows", { view: "trash", driveId })]
        return { drives: [get("filesData").json.driveList.find((drive) => drive.driveId === driveId), folder.json.drive, trash.json.drive] }
    },
    then({ drives }) {
        drives.map((drive) => [drive.driveId, drive.headCommitId]) == Array(3).fill(["BOSS_DEMO_WEB", undefined])
    },
})

feature("a folder lists its files: folders first, versions with notes, tags, favorites, shared", {
    when() {
        return { top: get("folder", { driveId: personalDriveId, path: "" }), documents: get("folder", { driveId: personalDriveId, path: "Documents" }),
            projects: get("folder", { driveId: personalDriveId, path: "Projects" }) }
    },
    then({ top, documents, projects }) {
        top.status == 200
        names(top).slice(0, 3) == ["Documents", "Pictures", "Projects"]
        top.json.folder.canWrite
        top.json.breadcrumbList.length == 1
        names(documents) == ["Budget 2027.csv", "Meeting notes.md", "Welcome.txt"]
        row(documents, "Budget 2027.csv").favorite
        row(documents, "Budget 2027.csv").tags.map((tag) => tag.tagName) == ["Work"]
        row(documents, "Budget 2027.csv").shared
        row(documents, "Budget 2027.csv").fileType == "spreadsheet"
        row(documents, "Budget 2027.csv").isEditableText == true
        row(projects, "Office move").isEditableText == false
        row(documents, "Meeting notes.md").versionNote == "Dates confirmed with Bob"
        row(documents, "Meeting notes.md").modifiedByName == "John Doe"
        row(projects, "Office move").shared
        row(projects, "Office move").favorite
        row(projects, "Office move").icon == "sym_o_folder"
    },
})

feature("a new folder and a text file, renamed, moved, copied into another drive", {
    when() {
        const made = post("newFolder", { driveId: personalDriveId, path: "", name: "Spec folder" })
        const text = post("saveText", { driveId: personalDriveId, path: "", name: "spec note.md", text: "# Spec\n\nFirst line\n" })
        const twice = post("saveText", { driveId: personalDriveId, path: "", name: "spec note.md", text: "again" })
        const renamed = post("rename", { driveId: personalDriveId, path: "spec note.md", newName: "renamed note.md" })
        const moved = post("moveCopy", { mode: "move", driveId: personalDriveId, pathListJson: JSON.stringify(["renamed note.md"]), toPath: "Spec folder" })
        const copied = post("moveCopy", { mode: "copy", driveId: personalDriveId, pathListJson: JSON.stringify(["Spec folder/renamed note.md"]),
            toDriveId: "BOSS_DEMO_TEAM", toPath: "" })
        const edited = post("saveText", { driveId: personalDriveId, path: "Spec folder/renamed note.md", text: "# Spec\n\nSecond line\n", versionNote: "Edited", replace: "true" })
        return { made, text, twice, renamed, moved, copied, edited, folder: get("folder", { driveId: personalDriveId, path: "Spec folder" }),
            team: get("folder", { driveId: "BOSS_DEMO_TEAM", path: "" }), body: get("text", { driveId: personalDriveId, path: "Spec folder/renamed note.md" }) }
    },
    allowMessageErrors: true,
    then({ made, text, twice, renamed, moved, copied, edited, folder, team, body }) {
        made.status == 200
        message(made) == "Folder Spec folder made"
        text.json.newPath == "spec note.md"
        twice.status == 400
        twice.errors.includes("Something by that name is already there")
        renamed.json.newPath == "renamed note.md"
        message(moved) == "Moved 1 of 1"
        message(copied) == "Copied 1 of 1"
        edited.status == 200
        names(folder) == ["renamed note.md"]
        row(folder, "renamed note.md").versionNote == "Edited"
        names(team).includes("renamed note.md")
        body.json.text == "# Spec\n\nSecond line\n"
    },
})

feature("an edit of a file someone else saved, or moved away, since it was read is not saved but answered with what is there", {
    when() {
        const path = "spec checked.txt"
        post("saveText", { driveId: personalDriveId, path: "", name: path, text: "one\ntwo\n" })
        const body = () => get("text", { driveId: personalDriveId, path }).json
        const save = (text, expectedDigest) => post("saveText", { driveId: personalDriveId, path, text, replace: "true", expectedDigest })
        const read = body()
        const first = save("one\nfirst\n", read.digest)
        const second = save("one\nsecond\n", read.digest)
        const kept = body()
        // compared again before it is saved anyway: nothing is written, and the digest is the one that save expects
        const compared = post("compareText", { driveId: personalDriveId, path, text: "one\nboth\n" })
        // the first save once more, as when its answer was lost
        const repeated = save("one\nfirst\n", read.digest)
        const anyway = save("one\nsecond\n", second.json.digest)
        const saved = body()
        post("rename", { driveId: personalDriveId, path, newName: "spec moved.txt" })
        const gone = save("one\nthird\n", saved.digest)
        return { read, first, second, kept, compared, repeated, anyway, saved, gone, names: names(get("folder", { driveId: personalDriveId, path: "" })) }
    },
    then({ read, first, second, kept, compared, repeated, anyway, saved, gone, names }) {
        read.digest == ec.resource.digestText("one\ntwo\n")
        message(first) == "Saved"
        first.json.changed == null
        second.status == 200
        second.errors == ""
        second.json.changed == true
        second.json.gone == false
        second.json.messageInfos == null
        second.json.newPath == null
        second.json.diff.html.includes("<del>first</del>")
        second.json.diff.html.includes("<ins>second</ins>")
        kept.text == "one\nfirst\n"
        second.json.digest == kept.digest
        compared.errors == ""
        compared.json.digest == kept.digest
        compared.json.gone == false
        compared.json.diff.html.includes("<ins>both</ins>")
        message(repeated) == "Saved"
        repeated.json.changed == null
        message(anyway) == "Saved"
        saved.text == "one\nsecond\n"
        gone.json.changed == true
        gone.json.gone == true
        gone.json.digest == null
        gone.json.diff == null
        !names.includes("spec checked.txt")
    },
})

feature("a text on a drive that is a folder of the server's disk, with a byte order mark, is a conflict only when it was changed; one in Latin-1 is not opened to edit, there or on a drive in the database or in git, nor are its versions compared", {
    when() {
        const root = "runtime://tmp/spec-files-disk", drive = { driveId: "SPEC_FILES_DISK" }
        const file = (name) => ec.resource.getLocationReference(`${root}/${name}`)
        sys(() => {
            const row = ec.entity.makeValue("moqui.resource.ResourceDrive")
            row.setFields({ ...drive, driveName: "Spec disk", rootLocation: root, ownerUserId: ec.user.userId }, true, null, null)
            row.createOrUpdate()
        })
        const edit = (path, bytes) => {
            const read = () => get("text", { ...drive, path }).json.digest
            const save = (text, expectedDigest) => post("saveText", { ...drive, path, text, replace: "true", expectedDigest })
            sys(() => file(path).putBytes(new Uint8Array(bytes)))
            const digest = read()
            const unchanged = save("mine", digest)
            sys(() => file(path).putBytes(new Uint8Array(bytes)))
            const met = save("yours", read() === digest ? ec.resource.digestText("mine") : null)
            const anyway = save("yours", met.json.digest)
            return { unchanged, met, anyway, text: sys(() => file(path).getText()) }
        }
        const latin = [drive.driveId, personalDriveId, "BOSS_DEMO_WEB"].map((driveId) => ({ driveId, path: "spec latin.txt" }))
        const latinFile = ({ driveId, path }) => ec.resource.getLocationReference(
            `${ec.entity.find("moqui.resource.ResourceDrive").condition("driveId", driveId).one().rootLocation.replace(/\/+$/, "")}/${path}`)
        try {
            sys(() => { for (const item of latin) latinFile(item).putBytes(new Uint8Array([0x63, 0x61, 0x66, 0xe9])) })
            // the drive in the database keeps versions
            sys(() => latinFile(latin[1]).putBytes(new Uint8Array([0x63, 0x61, 0x66, 0xe8])))
            // the second has U+FFFD itself, which is no loss
            return { edits: [edit("mark.csv", [0xef, 0xbb, 0xbf, 0x6f, 0x6e, 0x65]), edit("replaced.txt", [0xef, 0xbb, 0xbf, 0xef, 0xbf, 0xbd])],
                latin: latin.map((item) => get("text", item)), compared: get("diff", { ...latin[1], fromVersion: "01", toVersion: "" }),
                // what the editor goes by where it says that the old file stays as a version
                versioned: [get("filesData").json.driveList.find((item) => item.driveId === drive.driveId).isVersioned,
                    get("folder", { ...drive, path: "" }).json.drive.isVersioned, get("folder", { driveId: personalDriveId, path: "" }).json.drive.isVersioned] }
        } finally {
            sys(() => {
                for (const name of ["mark.csv", "replaced.txt"]) file(name).delete()
                for (const item of latin) {
                    latinFile(item).delete()
                    ec.entity.find("moqui.resource.ResourceRecent").condition({ driveId: item.driveId, path: item.path }).deleteAll()
                }
                ec.entity.find("moqui.resource.ResourceRecent").condition(drive).deleteAll()
                ec.entity.find("moqui.resource.ResourceDrive").condition(drive).deleteAll()
            })
        }
    },
    allowMessageErrors: true,
    then({ edits, latin, compared, versioned }) {
        edits.map((edit) => message(edit.unchanged)).join() == "Saved,Saved"
        edits.every((edit) => edit.met.json.changed === true && !!edit.met.json.diff)
        edits.map((edit) => message(edit.anyway)).join() == "Saved,Saved"
        edits.every((edit) => edit.text === "yours")
        latin.map((answer) => answer.status).join() == "400,400,400"
        latin.every((answer) => answer.errors.includes("This file is not UTF-8 text"))
        latin.every((answer) => answer.json.text == null && answer.json.digest == null)
        compared.status == 400
        compared.errors.includes("its versions are not compared here")
        versioned.join() == "false,false,true"
    },
})

feature("an upload: a new file, then replace (a version with its note), keep both, skip; a picture kept as a PNG beside it", {
    when() {
        const first = post("upload", { driveId: personalDriveId, path: "Spec folder", contentFile: uploadedFile("plan.txt", "one\n") })
        const check = post("uploadCheck", { driveId: personalDriveId, path: "Spec folder", nameListJson: JSON.stringify(["plan.txt", "other.txt"]) })
        const replaced = post("upload", { driveId: personalDriveId, path: "Spec folder", conflictPolicy: "replace", versionNote: "The second plan",
            contentFile: uploadedFile("plan.txt", "two\n") })
        const both = post("upload", { driveId: personalDriveId, path: "Spec folder", conflictPolicy: "keepBoth", contentFile: uploadedFile("plan.txt", "three\n") })
        const skipped = post("upload", { driveId: personalDriveId, path: "Spec folder", conflictPolicy: "skip",
            contentFile: [uploadedFile("plan.txt", "four\n"), uploadedFile("new.txt", "new\n")] })
        const folderUpload = post("upload", { driveId: personalDriveId, path: "Spec folder", contentFile: [uploadedFile("a.txt", "a"), uploadedFile("b.txt", "b")],
            relativePath: ["Sub/a.txt", "Sub/deeper/b.txt"] })
        // two pixels of a BMP
        const bmp = [66, 77, 62, 0, 0, 0, 0, 0, 0, 0, 54, 0, 0, 0, 40, 0, 0, 0, 2, 0, 0, 0, 1, 0, 0, 0, 1, 0, 24, 0, 0, 0, 0, 0, 8, 0, 0, 0,
            0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 255, 0, 255, 0, 0, 0]
        post("upload", { driveId: personalDriveId, path: "Spec folder/Sub", contentFile: uploadedFile("Scan.bmp", String.fromCharCode(...bmp), "image/bmp", true) })
        const convert = (path) => post("convertImage", { driveId: personalDriveId, path })
        const png = { made: convert("Spec folder/Sub/Scan.bmp"), text: convert("Spec folder/Sub/a.txt"), sub: get("folder", { driveId: personalDriveId, path: "Spec folder/Sub" }) }
        return { png, first, check, replaced, both, skipped, folderUpload, versions: get("versions", { driveId: personalDriveId, path: "Spec folder/plan.txt" }),
            folder: get("folder", { driveId: personalDriveId, path: "Spec folder" }), deeper: get("folder", { driveId: personalDriveId, path: "Spec folder/Sub/deeper" }) }
    },
    then({ png, first, check, replaced, both, skipped, folderUpload, versions, folder, deeper }) {
        png.made.json.newPath == "Spec folder/Sub/Scan.png"
        /^Saved as Scan\.png, \d+ B$/.test(message(png.made))
        png.text.errors.includes("This file is not a picture")
        names(png.sub) == ["deeper", "Scan.bmp", "Scan.png", "a.txt"]
        message(first) == "Uploaded plan.txt"
        check.json.conflictList.map((item) => item.name) == ["plan.txt"]
        replaced.json.uploadedList[0].outcome == "replaced"
        both.json.uploadedList[0].outcome == "renamed"
        both.json.uploadedList[0].name == "plan (2).txt"
        skipped.json.uploadedList.map((item) => item.outcome) == ["skipped", "created"]
        message(skipped) == "Upload: 1 added, 1 skipped"
        folderUpload.json.uploadedList.map((item) => item.path) == ["Spec folder/Sub/a.txt", "Spec folder/Sub/deeper/b.txt"]
        versions.json.versionList.map((version) => version.note) == ["The second plan", null]
        names(folder) == ["Sub", "new.txt", "plan (2).txt", "plan.txt", "renamed note.md"]
        names(deeper) == ["b.txt"]
    },
})

feature("the page sends a file in parts: the screen's start, then the webroot's parts, for any user and their own alone", {
    when() {
        const parts = (name, parameters) => render("component://webroot/screen/webroot.xml", `qapps/${name}`, { uploadId: "spec-parts", ...parameters }, "post")
        const part = (text, offset) => parts("uploadPart", { offset, finish: "true", uploadPart: uploadedFile("part", text) })
        return withConf("resource-facade/upload-parts@min-part-bytes", "4", () => {
            const start = post("uploadStart", { uploadId: "spec-parts", fileName: "long.txt", relativePath: "Parts/long.txt", totalSize: "11", modifiedDate: "1700000000000",
                driveId: personalDriveId, path: "Spec folder", conflictPolicy: "replace" })
            const first = part("hello ", 0)
            login("joe.developer")
            const other = { state: parts("uploadState"), part: part("hello world", 0), list: parts("uploadList"),
                start: post("uploadStart", { uploadId: "spec-parts", fileName: "a.txt", totalSize: "1", driveId: personalDriveId, path: "" }) }
            login("john.doe")
            const list = parts("uploadList")
            const last = part("world", 6)
            return { start, first, other, list, last, finish: parts("uploadFinish"), folder: get("folder", { driveId: personalDriveId, path: "Spec folder/Parts" }),
                cancel: parts("uploadCancel") }
        })
    },
    then({ start, first, other, list, last, finish, folder, cancel }) {
        start.errors == "" && start.json.status == "open" && start.json.receivedSize == 0
        first.errors == "" && first.json.receivedSize == 6 && first.json.status == "open"
        other.state.json.found == false && other.part.json.found == false && other.list.json.uploadList.length == 0
        other.start.errors == "Folder not found"
        list.json.uploadList.map((row) => [row.uploadId, row.fileName, row.receivedSize, row.modifiedDate].join()) == ["spec-parts,long.txt,6,1700000000000"]
        last.errors == "" && last.json.status == "finished" && last.json.result.path == "Spec folder/Parts/long.txt"
        finish.json.result.path == last.json.result.path && cancel.json.status == "finished"
        names(folder) == ["long.txt"] && row(folder, "long.txt").size == 11
    },
})

feature("versions: compare two, restore one as the newest, download a past one", {
    when() {
        const versions = get("versions", { driveId: personalDriveId, path: "Documents/Meeting notes.md" })
        const list = versions.json.versionList || []
        const diff = get("diff", { driveId: personalDriveId, path: "Documents/Meeting notes.md", fromVersion: list[2].versionName, toVersion: list[1].versionName })
        const old = ec.screen.makeTest().rootScreen(commons).render("Files/download", { driveId: personalDriveId, path: "Documents/Meeting notes.md",
            versionName: list[2].versionName }, null)
        const restored = post("restoreVersion", { driveId: personalDriveId, path: "Documents/Meeting notes.md", versionName: list[2].versionName })
        const after = get("versions", { driveId: personalDriveId, path: "Documents/Meeting notes.md" })
        const activity = get("activity", { driveId: personalDriveId, path: "Documents/Meeting notes.md" })
        return { list, diff, old, restored, after, activity }
    },
    then({ list, diff, old, restored, after, activity }) {
        list.map((version) => version.note) == ["Dates confirmed with Bob", "Added the action items", "First notes"]
        list[0].isCurrent
        list[0].userName == "John Doe"
        diff.json.diff.stats.insertions > 0
        diff.json.diff.html.includes("moqui-diff")
        old.status == 200
        String(old.output).startsWith("# Weekly team meeting\n\n- The calendar rollout\n- The open requests\n")
        // the past version downloads under the file's own name, kept by no shared cache
        String(old.header("Content-Disposition")).includes("Meeting%20notes.md")
        String(old.header("Cache-Control")).includes("no-store")
        !String(old.output).includes("Action items")
        message(restored) == "Restored as the newest version"
        after.json.versionList.length == 4
        after.json.versionList[0].note.startsWith("Restored version")
        activity.json.activityList.filter((entry) => entry.action === "version").length == 4
    },
})

feature("the trash: trashed items list there, restore one, delete one for good, empty it", {
    when() {
        const trashed = post("trash", { driveId: personalDriveId, pathListJson: JSON.stringify(["Spec folder/new.txt", "Spec folder/plan (2).txt"]) })
        const trash = get("rows", { view: "trash", driveId: personalDriveId })
        const entry = (name) => (trash.json.fileList || []).find((item) => item.name === name)
        const restored = post("restore", { trashId: entry("new.txt").trashId })
        const forever = post("deleteForever", { trashId: entry("plan (2).txt").trashId })
        const before = get("rows", { view: "trash", driveId: personalDriveId })
        const emptied = post("emptyTrash", { driveId: personalDriveId })
        return { trashed, trash, restored, forever, before, emptied, after: get("rows", { view: "trash", driveId: personalDriveId }),
            folder: get("folder", { driveId: personalDriveId, path: "Spec folder" }) }
    },
    then({ trashed, trash, restored, forever, before, emptied, after, folder }) {
        message(trashed) == "2 items moved to the trash"
        names(trash).includes("new.txt")
        names(trash).includes("Old draft.txt")
        names(trash).includes("Scratch")
        message(restored) == "new.txt restored"
        message(forever) == "Deleted for good"
        !names(before).includes("plan (2).txt")
        !names(before).includes("new.txt")
        emptied.json.deletedCount >= 2
        names(after) == []
        names(folder).includes("new.txt")
        !names(folder).includes("plan (2).txt")
    },
})

feature("search by name, a tag, favorites and recent across the drives", {
    when() {
        return { search: get("rows", { view: "search", text: "budget" }), inFolder: get("rows", { view: "search", text: "plan", driveId: personalDriveId, path: "Projects" }),
            tag: get("rows", { view: "tag", tagId: sys(() => ec.entity.find("moqui.resource.ResourceTag").condition("tagName", "Important").one().resourceTagId) }),
            favorites: get("rows", { view: "favorites" }), recent: get("rows", { view: "recent" }), shared: get("rows", { view: "shared" }),
            sharedByMe: get("rows", { view: "sharedByMe" }) }
    },
    then({ search, inFolder, tag, favorites, recent, shared, sharedByMe }) {
        names(search) == ["Budget 2027.csv"]
        search.json.fileList[0].driveName == "My files"
        search.json.fileList[0].folderPath == "Documents"
        [search, favorites, recent].map((answer) => row(answer, "Budget 2027.csv")?.isEditableText ?? null).join() == "true,true,true"
        names(inFolder) == ["Plan.md"]
        names(tag) == ["Meeting notes.md"]
        names(favorites).includes("Budget 2027.csv")
        names(favorites).includes("Office move")
        names(recent).includes("Meeting notes.md")
        shared.json.fileList.some((item) => item.name === "Ideas.md" && item.pending && item.fromName === "Joe Developer")
        sharedByMe.json.fileList.some((item) => item.name === "Budget 2027.csv" && item.withText === "Joe Developer")
        sharedByMe.json.fileList.some((item) => item.isLink && item.linkLabel === "Photos for the family" && item.hasPassword)
    },
})

feature("downloads: a file as it is, a picture inline, a folder and a selection as zips", {
    when() {
        const test = (parameters, name) => ec.screen.makeTest().rootScreen(commons).render(name || "Files/download", parameters, null)
        return { text: test({ driveId: personalDriveId, path: "Documents/Welcome.txt" }), picture: test({ driveId: personalDriveId, path: "Pictures/beach.png", inline: "true" }),
            folder: test({ driveId: personalDriveId, path: "Pictures" }),
            selection: test({ driveId: personalDriveId, pathListJson: JSON.stringify(["Documents/Welcome.txt", "Pictures/beach.png"]) }, "Files/downloadZip"),
            thumb: test({ driveId: personalDriveId, path: "Pictures/beach.png", size: "64" }, "Files/thumb"),
            preview: get("preview", { driveId: personalDriveId, path: "Documents/Welcome.txt" }) }
    },
    then({ text, picture, folder, selection, thumb, preview }) {
        text.status == 200
        String(text.output).startsWith("Welcome to My files.")
        picture.status == 200
        String(picture.header("Content-Disposition")).startsWith("inline")
        String(text.header("Content-Disposition")).includes("Welcome.txt")
        folder.status == 200
        String(folder.output).startsWith("PK")
        String(folder.header("Content-Disposition")).includes("Pictures.zip")
        selection.status == 200
        String(selection.output).startsWith("PK")
        String(selection.header("Content-Disposition")).includes(".zip")
        thumb.status == 200
        preview.json.kind == "text"
        preview.json.text.startsWith("Welcome to My files.")
    },
})

feature("joe.developer is refused on john.doe's private files, and reaches the folder john shared with him", {
    allowMessageErrors: true,
    when() {
        login("joe.developer")
        // the drive's access is one rule for a folder, a file and a write (the framework's FileServices): one read, a download, one write
        const out = { folder: get("folder", { driveId: personalDriveId, path: "Documents" }),
            download: render(commons, "Files/download", { driveId: personalDriveId, path: "Documents/Welcome.txt" }),
            convert: post("convertImage", { driveId: personalDriveId, path: "Pictures/beach.png" }),
            trash: post("trash", { driveId: personalDriveId, pathListJson: JSON.stringify(["Documents/Welcome.txt"]) }),
            search: get("rows", { view: "search", text: "welcome" }),
            shared: get("folder", { driveId: personalDriveId, path: "Projects/Office move" }),
            sharedFile: get("detail", { driveId: personalDriveId, path: "Projects/Office move/Plan.md" }),
            team: get("folder", { driveId: "BOSS_DEMO_TEAM", path: "" }),
            teamWrite: post("newFolder", { driveId: "BOSS_DEMO_TEAM", path: "", name: "Joe was here" }) }
        login("bob.developer")
        out.bobWrite = post("newFolder", { driveId: "BOSS_DEMO_TEAM", path: "", name: "Bob was here" })
        out.bobRead = get("folder", { driveId: "BOSS_DEMO_TEAM", path: "" })
        login("john.doe")
        out.stillThere = get("folder", { driveId: personalDriveId, path: "Documents" })
        return out
    },
    then(v) {
        v.folder.status == 400
        v.folder.errors.includes("Folder not found")
        v.download.json.fileList === undefined
        !String(v.download.output).includes("Welcome to My files")
        v.convert.errors.includes("File not found")
        v.trash.json.trashList[0].outcome == "failed"
        v.trash.json.trashList[0].error == "not found"
        v.search.json.fileList.length == 0
        v.shared.status == 200
        names(v.shared).includes("Plan.md")
        v.shared.json.folder.canWrite
        v.shared.json.breadcrumbList[0].name == "Shared with me"
        v.sharedFile.status == 200
        v.sharedFile.json.item.canWrite
        v.sharedFile.json.access.viaShareId != null
        v.team.status == 200
        v.teamWrite.status == 200
        v.bobWrite.status == 400
        v.bobWrite.errors.includes("You may not change this folder")
        v.bobRead.status == 200
        names(v.stillThere).includes("Welcome.txt")
    },
})

feature("the records drive shows each user the records they may see, by kind, with the records' files", {
    allowMessageErrors: true,
    when() {
        // a private contact of john.doe's with a file: joe.developer may not see the record, so not its folder
        sys(() => {
            if (!ec.entity.find("mantle.party.Party").condition("partyId", "BOSS_TEST_DRIVE_PRIVATE").count())
                call("create#mantle.party.Party", { partyId: "BOSS_TEST_DRIVE_PRIVATE", partyTypeEnumId: "PtyPerson", privateOwnerUserId: "EX_JOHN_DOE" })
            ec.resource.getLocationReference("dbresource://mantle/content/party/BOSS_TEST_DRIVE_PRIVATE/content_X1/secret.txt").putText("secret")
        })
        const out = { top: get("folder", { driveId: "BOSS_RECORDS", path: "" }), requests: get("folder", { driveId: "BOSS_RECORDS", path: "request" }),
            request: get("folder", { driveId: "BOSS_RECORDS", path: "request/BOSS_DEMO_REQUEST" }),
            unmapped: get("folder", { driveId: "BOSS_RECORDS", path: "employment" }),
            parties: get("folder", { driveId: "BOSS_RECORDS", path: "party" }),
            privateFile: get("detail", { driveId: "BOSS_RECORDS", path: "party/BOSS_TEST_DRIVE_PRIVATE/content_X1/secret.txt" }),
            requestFile: get("detail", { driveId: "BOSS_RECORDS", path: "request/BOSS_DEMO_REQUEST/content_BOSS_DEMO_RC_OPTIONS/calendar-options.txt" }),
            requestDownload: render(commons, "Files/download", { driveId: "BOSS_RECORDS",
                path: "request/BOSS_DEMO_REQUEST/content_BOSS_DEMO_RC_OPTIONS/calendar-options.txt" }),
            write: post("newFolder", { driveId: "BOSS_RECORDS", path: "request/BOSS_DEMO_REQUEST", name: "x" }) }
        login("joe.developer")
        out.joeParties = get("folder", { driveId: "BOSS_RECORDS", path: "party" })
        out.joePrivate = get("folder", { driveId: "BOSS_RECORDS", path: "party/BOSS_TEST_DRIVE_PRIVATE" })
        out.joeFile = render(commons, "Files/download", { driveId: "BOSS_RECORDS", path: "party/BOSS_TEST_DRIVE_PRIVATE/content_X1/secret.txt" })
        out.joeZip = render(commons, "Files/downloadZip", { driveId: "BOSS_RECORDS", pathListJson: JSON.stringify(["party"]) })
        out.joeSearch = get("rows", { view: "search", text: "secret" })
        login("john.doe")
        return out
    },
    then(v) {
        names(v.top).includes("Requests")
        names(v.top).includes("Messages")
        v.top.json.fileList.find((item) => item.name === "Requests").path == "request"
        v.requests.json.fileList.some((item) => item.recordId === "BOSS_DEMO_REQUEST" && item.recordTitle === "Set up the shared team calendar")
        v.request.json.record.recordId == "BOSS_DEMO_REQUEST"
        v.request.json.breadcrumbList[2].name == "Set up the shared team calendar"
        row(v.request, "calendar-options.txt").description == "The three calendar options compared"
        row(v.request, "calendar-options.txt").contentTypeLabel == "Internal"
        row(v.request, "calendar-options.txt").contentFolder == "request/BOSS_DEMO_REQUEST/content_BOSS_DEMO_RC_OPTIONS"
        names(v.request).includes("signed-quote.txt")
        v.unmapped.status == 400
        v.parties.json.fileList.some((item) => item.recordId === "BOSS_TEST_DRIVE_PRIVATE")
        v.requests.json.hiddenCount == 0
        v.privateFile.status == 200
        v.privateFile.json.record.recordId == "BOSS_TEST_DRIVE_PRIVATE"
        v.requestFile.json.record.title == "Set up the shared team calendar"
        v.requestFile.json.record.url.startsWith("/qapps/Commons/Requests/RequestDetail")
        v.requestFile.json.access.canShare == false
        v.requestDownload.status == 200
        v.write.status == 400
        !v.joeParties.json.fileList.some((item) => item.recordId === "BOSS_TEST_DRIVE_PRIVATE")
        v.joePrivate.status == 400
        v.joePrivate.errors.includes("Folder not found")
        !String(v.joeFile.output).includes("secret")
        !String(v.joeZip.output).includes("secret.txt")
        v.joeSearch.json.fileList.length == 0
    },
})

feature("the drives: a new folder drive with members, its settings, a member added, archived and back", {
    when() {
        const created = render(commons, "Files/Drives/createDrive", { driveName: "Spec drive", storage: "folder", quotaMb: "5", quotaFiles: "3", memberUserIds: "ORG_ZIZI_JD",
            memberPermissionEnumId: "RdpView" }, "post")
        const drive = sys(() => ec.entity.find("moqui.resource.ResourceDrive").condition("driveName", "Spec drive").one())
        const setFiles = (quotaFiles) => {
            const saved = render(commons, "Files/DriveSettings/updateDrive", { driveId: drive.driveId, driveName: "Spec drive", quotaMb: "5", quotaFiles }, "post")
            const row = sys(() => ec.entity.find("moqui.resource.ResourceDrive").condition("driveId", drive.driveId).one())
            return [saved.errors, row.quotaFiles, row.quotaBytes].join()
        }
        const limits = [setFiles("7"), setFiles("")]
        setFiles("12")
        const added = render(commons, "Files/DriveSettings/addMember", { driveId: drive.driveId, memberValue: "user:ORG_ZIZI_BD", permissionEnumId: "RdpEdit" }, "post")
        const settings = sys(() => call("ironstone.commons.DriveServices.get#DriveSettings", { driveId: drive.driveId }))
        const archived = render(commons, "Files/DriveSettings/archiveDrive", { driveId: drive.driveId, archived: "true" }, "post")
        const rail = get("filesData")
        const back = render(commons, "Files/DriveSettings/archiveDrive", { driveId: drive.driveId, archived: "false" }, "post")
        const drivesPage = ec.screen.makeTest().rootScreen(commons).renderMode("qvt").withStaticData().render("Files/Drives", { lastStandalone: "-2" }, null)
        const settingsPage = ec.screen.makeTest().rootScreen(commons).renderMode("qvt").withStaticData().render("Files/DriveSettings", { driveId: drive.driveId, lastStandalone: "-2" }, null)
        const exported = ec.screen.makeTest().rootScreen(commons).render("Files/DriveSettings/exportZip", { driveId: "BOSS_DEMO_TEAM" }, "post")
        ec.message.clearErrors()
        return { created, drive, limits, added, settings, archived, rail, back, drivesPage, settingsPage, exported }
    },
    then({ created, drive, limits, added, settings, archived, rail, back, drivesPage, settingsPage, exported }) {
        exported.status == 200
        String(exported.output).startsWith("PK")
        String(exported.header("Content-Disposition")).includes("Team.zip")
        created.errors == ""
        drive.quotaBytes == 5242880
        drive.quotaFiles == 3
        // empty takes the limit away, and leaves the one of bytes
        limits.join(" ") == ",7,5242880 ,,5242880"
        settings.drive.quotaFiles == 12
        settingsPage.output.includes("Most files")
        drive.ownerUserId == "EX_JOHN_DOE"
        settings.memberList.map((member) => member.name + ":" + member.permissionEnumId).sort() == ["Bob Developer:RdpEdit", "Joe Developer:RdpView"]
        archived.errors == ""
        added.errors == ""
        !rail.json.driveList.some((item) => item.driveId === drive.driveId)
        back.errors == ""
        drivesPage.status == 200
        drivesPage.errorMessages.length == 0
        drivesPage.output.includes("Spec drive")
        drivesPage.output.includes("Team")
        settingsPage.status == 200
        settingsPage.errorMessages.length == 0
        settingsPage.output.includes("Bob Developer")
        // The Files parent's drive parameter stays a scalar selection, not the loaded settings record.
        settingsPage.output.includes("/Files/Drives?drive=" + drive.driveId)
        // the drive's WebDAV folder on a device
        settingsPage.output.includes("On your devices")
        settingsPage.output.includes("/dav/files/john.doe/Spec%20drive/")
    },
})

feature("a drive is made on a directory of the server by who administers it, for its members to view unless more is chosen", {
    when() {
        const PLACE = "spec-boss-drive-place"
        const directory = `${ec.factory.getRuntimePath()}/${PLACE}`
        sys(() => ec.resource.getLocationReference(`runtime://${PLACE}/one.txt`).putText("there before"))
        const add = more => render(commons, "Files/Drives/createDirectoryDrive", { driveName: "Spec directory", directory, memberUserIds: "ORG_ZIZI_JD", ...more }, "post")
        const rows = () => sys(() => Array.from(ec.entity.find("moqui.resource.ResourceDrive").condition("driveName", "Spec directory").useCache(false).list()))
        const settingsOf = (driveId) => sys(() => call("ironstone.commons.DriveServices.get#DriveSettings", { driveId }))
        const drivesData = () => sys(() => call("ironstone.commons.DriveServices.get#DrivesData", {}))
        try {
            const refused = [add({ directory: "" }), add({ directory: directory + "/none" })].map((answer) => answer.errors)
            const before = rows().length
            const made = add({ filesMay: "read" })
            const [drive] = rows()
            const list = drivesData()
            const settings = settingsOf(drive.driveId)
            login("joe.developer")
            const joe = { may: drivesData().mayUseDirectory, errors: add({}).errors,
                settings: settingsOf(drive.driveId), names: names(get("folder", { driveId: drive.driveId, path: "" })).join() }
            return { refused, before, made, list, settings, joe, count: rows().length, directory, driveId: drive.driveId }
        } finally {
            login("john.doe")
            sys(() => {
                for (const { driveId } of rows()) {
                    for (const name of ["ResourceDriveMember", "ResourceDrive"]) ec.entity.find("moqui.resource." + name).condition("driveId", driveId).deleteAll()
                    ec.entity.find("moqui.resource.ResourceDiskRoot").condition("diskRootName", "dir_" + driveId).deleteAll()
                }
                ec.resource.makeChangeSet("runtime://").delete(PLACE).commit(null)
            })
        }
    },
    then({ refused, before, made, list, settings, joe, count, directory, driveId }) {
        refused[0].includes("Give the full path") && refused[1].includes("/none: ") && before == 0
        made.errors == "" && count == 1
        list.mayUseDirectory == true
        list.driveList.find((row) => row.driveId == driveId).storageLabel == "Folder of the server"
        settings.directoryPath == directory && settings.drive.readOnly == true
        settings.memberList.length == 1 && settings.memberList[0].permissionEnumId == "RdpView"
        joe.may == false && joe.errors.includes("DATABASE_ADMIN")
        joe.settings.level == 1 && joe.settings.directoryPath == null && joe.names == "one.txt"
    },
})

feature("a directory of the server is imported into a folder by who administers it, and nobody else is offered it", {
    when() {
        const PLACE = "spec-boss-import-place"
        const directory = `${ec.factory.getRuntimePath()}/${PLACE}`
        sys(() => ec.resource.getLocationReference(`runtime://${PLACE}/one.txt`).putText("one"))
        const rail = get("filesData").json
        const bring = (more) => render(commons, "Files/importDirectory", { driveId: rail.personalDriveId, path: "", directory, ...more }, "post")
        try {
            const none = bring({ directory: " " }).errors
            const done = bring({})
            const inside = names(get("folder", { driveId: rail.personalDriveId, path: PLACE })).join()
            login("joe.developer")
            const joe = get("filesData").json
            return { none, done: done.errors, inside, may: [rail.mayUseDirectory, joe.mayUseDirectory].join(), joe: bring({ driveId: joe.personalDriveId }).errors }
        } finally {
            login("john.doe")
            sys(() => {
                ec.resource.makeChangeSet("runtime://").delete(PLACE).commit(null)
                const drive = ec.entity.find("moqui.resource.ResourceDrive").condition("driveId", rail.personalDriveId).one()
                ec.resource.makeChangeSet(drive.rootLocation).delete(PLACE).commit(null)
            })
        }
    },
    then({ none, done, inside, may, joe }) {
        none.includes("Give the full path")
        done == "" && inside == "one.txt"
        may == "true,false" && joe.includes("DATABASE_ADMIN")
    },
})

// DC-UI-041: Export the repository is shown to the drive's managers, and the transition refuses anyone else; joe.developer, who
// edits the website drive, is refused with the same call that exports it for john.doe, its owner
feature("a git drive's repository is exported by its manager, not by a member who only edits it", {
    requires: ["git"],
    when() {
        const exportGit = () => render(commons, "Files/DriveSettings/exportGit", {driveId: "BOSS_DEMO_WEB"}, "post")
        login("joe.developer")
        const joe = exportGit()
        const joeZip = ec.screen
            .makeTest()
            .rootScreen(commons)
            .render("Files/DriveSettings/exportZip", {driveId: "BOSS_DEMO_WEB"}, "post")
        ec.message.clearErrors()
        login("john.doe")
        const john = exportGit()
        return {joe, joeZip, john}
    },
    then({joe, joeZip, john}) {
        joe.errors.includes("You may not export this drive")
        joeZip.errorMessages.join(" ").includes("You may not export this drive")
        john.errors == ""
    }
})

// Commons Home's recent files are on CommonsSettings' render of Home
feature("the palette finds files", {
    when() {
        return { palette: sys(() => call("ironstone.commons.DriveServices.search#PaletteFiles", { text: "meeting", limit: 5 })) }
    },
    then({ palette }) {
        palette.rows[0].title == "Meeting notes.md"
        palette.rows[0].url.startsWith("/qapps/Commons/Files?drive=")
    },
})

feature("Compose: Attach from Files copies the file onto an email draft or an internal message, and a link for one too large", {
    when() {
        const capture = ec.factory.getTool("MailCapture")
        const accountId = sys(() => call("org.moqui.mail.EmailClientServices.create#EmailAccount", { accountKindEnumId: "EakHosted", emailAddress: "john.files@biziwork.example",
            accountName: "Files", smtpHost: "127.0.0.1", smtpPort: "1", smtpStartTls: "N" })).emailAccountId
        const identity = "identity:" + sys(() => ec.entity.find("moqui.basic.email.EmailIdentity").condition("emailAccountId", accountId).one().emailIdentityId)
        const draft = render(comms, "Inbox/Compose/saveDraft", { fromValue: identity, toJson: JSON.stringify([{ value: "bob@example.com", label: "bob@example.com" }]),
            subject: "The budget" }, "post")
        const emailMessageId = draft.json.emailMessageId
        const items = JSON.stringify([{ driveId: personalDriveId, path: "Documents/Budget 2027.csv" }])
        const email = render(comms, "Inbox/Compose/attachFromFiles", { emailMessageId, itemsJson: items }, "post")
        const internal = render(comms, "Inbox/Compose/attachFromFiles", { itemsJson: items }, "post")
        const big = sys(() => call("ironstone.comms.ComposeServices.attach#DriveFiles", { itemList: [{ driveId: personalDriveId, path: "Pictures/beach.png" }], maxAttachBytes: 10 }))
        const rows = sys(() => Array.from(ec.entity.find("moqui.basic.email.EmailMessageAttachment").condition("emailMessageId", emailMessageId).list()))
        const picker = render(comms, "Inbox/Compose/pickerFolder", { driveId: personalDriveId, path: "Documents" })
        capture.reset()
        return { email, internal, big, rows, picker }
    },
    then({ email, internal, big, rows, picker }) {
        email.status == 200
        email.json.attachmentList.map((file) => file.name) == ["Budget 2027.csv"]
        rows[0].attachmentLocation.startsWith("dbresource://email/")
        sys(() => ec.resource.getLocationReference(rows[0].attachmentLocation).getText()).startsWith("month,income")
        internal.json.uploadList[0].name == "Budget 2027.csv"
        internal.json.uploadList[0].location.startsWith("dbresource://ironstone/compose/EX_JOHN_DOE/")
        big.linkList.map((link) => link.name) == ["beach.png"]
        big.failedList.length == 0
        big.linkList[0].linkPath.startsWith("/s/")
        names(picker).includes("Budget 2027.csv")
    },
})

feature("Attach from Files refuses a file the user may not open", {
    allowMessageErrors: true,
    when() {
        login("joe.developer")
        const out = sys(() => call("ironstone.comms.ComposeServices.attach#DriveFiles", { itemList: [{ driveId: personalDriveId, path: "Documents/Welcome.txt" }] }))
        login("john.doe")
        return out
    },
    then(out) {
        out.uploadList.length == 0
        out.failedList[0].name == "Welcome.txt"
    },
})

// the bytes of a file under test/files, uploaded to a folder of My files as the demo loads its pictures
function uploadFixture(folder, name) {
    const stream = ec.resource.getLocationReference(`component://mr-boss/test/files/${name}`).openStream()
    let bytes
    try { bytes = stream.readAllBytes() } finally { if (stream && stream.close) stream.close() }
    return sys(() => call(`${FILES}.upload#Resource`, { driveId: personalDriveId, path: folder, fileList: [bytes], relativePathList: [name],
        conflictPolicy: "replace" }))
}

feature("a spreadsheet previews as its first rows with a tab per sheet", {
    requires: ["xlsx"],
    when() {
        uploadFixture("Spec previews", "Move costs.xlsx")
        const path = "Spec previews/Move costs.xlsx"
        post("upload", { driveId: personalDriveId, path: "Spec previews", contentFile: [uploadedFile("broken.xlsx", "PK\x03\x04 and no more")] })
        // no sheet of this name, in a workbook over the limit of the document reader, which says why: it is still read for another
        const noSheet = withConf("resource-facade/document-reader@max-bytes", "100",
            () => ["Nope", "Costs"].map((sheetName) => get("preview", { driveId: personalDriveId, path, sheetName }).json.kind))
        return { noSheet, first: get("preview", { driveId: personalDriveId, path }), again: get("preview", { driveId: personalDriveId, path }),
            notes: get("preview", { driveId: personalDriveId, path, sheetName: "Notes" }),
            // also when the reason is kept
            broken: [1, 2].map(() => get("preview", { driveId: personalDriveId, path: "Spec previews/broken.xlsx" }).json),
            folder: get("folder", { driveId: personalDriveId, path: "Spec previews" }) }
    },
    then({ noSheet, first, again, notes, broken, folder }) {
        noSheet == ["none", "spreadsheet"]
        broken.map(({ kind, reasonCode }) => [kind, reasonCode]) == [["none", "malformed"], ["none", "malformed"]]
        first.status == 200
        first.errors == ""
        first.json.kind == "spreadsheet"
        first.json.sheetNames == ["Costs", "Notes"]
        first.json.sheetName == "Costs"
        first.json.rows[0] == ["Item", "Cost"]
        first.json.rows[1] == ["Movers", 1200]
        first.json.rows[2] == ["Boxes", 85.5]
        first.json.truncated == false
        again.json.rows == first.json.rows
        notes.json.sheetName == "Notes"
        notes.json.rows == [["Book the movers by Friday"]]
        row(folder, "Move costs.xlsx").fileType == "spreadsheet"
    },
})

feature("a calendar file is edited as text with its line ends kept, a file of a text's name that is none has no preview, one of an older Office format says what to save it as, and a damaged one why", {
    when() {
        const at = (name) => ({ driveId: personalDriveId, path: "Spec previews/" + name })
        const files = { "days.ics": "BEGIN:VCALENDAR\r\nEND:VCALENDAR\r\n", "clip.ts": "G\0\0", "old letter.DOC": "x", "query.sql": "select 1\n", "broken.zip": "PK\x03\x04 and no more",
            "broken.docx": "PK\x03\x04 and no more",
            "parts.csv": 'Id,Note\r\n1,"left\nright"\r\n\r\n2,old\r\n3,"\n"\r\n' }
        post("upload", { driveId: personalDriveId, path: "Spec previews", contentFile: Object.entries(files).map(([name, text]) => uploadedFile(name, text)) })
        const read = get("text", at("days.ics"))
        const saved = post("saveText", { ...at("days.ics"), text: "BEGIN:VCALENDAR\nVERSION:2.0\r\nEND:VCALENDAR\n", replace: "true", expectedDigest: read.json.digest, crlf: "true" })
        const lf = get("text", at("query.sql"))
        post("saveText", { ...at("query.sql"), text: "select 2\r\n", replace: "true", expectedDigest: lf.json.digest, crlf: "false" })
        // rows end with \r\n and a line in a cell with \n; an editor gives every end as \n
        const csv = get("text", at("parts.csv")).json
        const saveCsv = (from, to) => { const now = get("text", at("parts.csv")).json
            return post("saveText", { ...at("parts.csv"), text: now.text.replace(/\r\n/g, "\n").replace(from, to), replace: "true", expectedDigest: now.digest, crlf: String(now.crlf) }) }
        saveCsv("2,old", "2,new\n4,more")
        const csvAfter = get("text", at("parts.csv")).json
        // the same save sent again, with the digest it had: saved, and nothing is changed
        const again = post("saveText", { ...at("parts.csv"), text: csvAfter.text.replace(/\r\n/g, "\n"), replace: "true", expectedDigest: csv.digest, crlf: "true" })
        const againText = get("text", at("parts.csv")).json.text
        // an empty line more at the top takes no other line's end
        saveCsv("Id,Note", "\nId,Note")
        const csvTop = get("text", at("parts.csv")).json.text
        // many short lines, near the size that opens to edit
        const many = "12345678\r\n".repeat(180000)
        post("upload", { driveId: personalDriveId, path: "Spec previews", contentFile: [uploadedFile("many.csv", many)] })
        const manyRead = get("text", at("many.csv")).json
        const manySaved = post("saveText", { ...at("many.csv"), text: manyRead.text.replace(/\r\n/g, "\n") + "end\n", replace: "true", expectedDigest: manyRead.digest, crlf: "true" })
        const manyKept = get("text", at("many.csv")).json.text === many + "end\r\n"
        const [ics, clip, doc, sql, ...broken] = Object.keys(files).slice(0, 6).map((name) => get("preview", at(name)).json)
        return { read, saved, csv: csv.crlf, csvAfter: csvAfter.text, again, againText, csvTop, manySaved, manyKept, after: get("text", at("days.ics")), ics, clip, doc, sql, broken, lf, folder: get("folder", { driveId: personalDriveId, path: "Spec previews" }),
            detail: get("detail", at("days.ics")).json.item }
    },
    then({ read, saved, csv, csvAfter, again, againText, csvTop, manySaved, manyKept, after, ics, clip, doc, sql, broken, lf, folder, detail }) {
        read.json.crlf == true && lf.json.crlf == false
        message(saved) == "Saved"
        after.json.text == "BEGIN:VCALENDAR\r\nVERSION:2.0\r\nEND:VCALENDAR\r\n"
        csv == true
        csvAfter == 'Id,Note\r\n1,"left\nright"\r\n\r\n2,new\r\n4,more\r\n3,"\n"\r\n'
        [message(again), againText] == ["Saved", csvAfter]
        csvTop == "\r\n" + csvAfter
        [message(manySaved), manyKept] == ["Saved", true]
        [ics.kind, ics.text] == ["text", after.json.text]
        [sql.kind, sql.text] == ["text", "select 2\n"]
        [clip.kind, clip.text, clip.advice] == ["none", null, null]
        [doc.kind, doc.advice] == ["none", "Save it as DOCX or ODT to read or import it here"]
        // why there is no preview, in the page's words
        broken.map(({ kind, reasonCode, reason }) => [kind, reasonCode, reason]) == Array(2).fill(["none", "malformed", { text: "The file could not be read. It may be damaged.", again: false }])
        ["days.ics", "old letter.DOC"].map((name) => [row(folder, name).fileType, row(folder, name).isEditableText]) == [["other", true], ["document", false]]
        [detail.fileType, detail.isEditableText, detail.isText] == ["other", true, true]
    },
})

feature("a PDF previews as its first page with the page count when there is a PDF engine, and as kind pdf without one", {
    when() {
        uploadFixture("Spec previews", "Movers quote.pdf")
        const path = "Spec previews/Movers quote.pdf"
        const preview = get("preview", { driveId: personalDriveId, path, size: "320" })
        const thumb = ec.screen.makeTest().rootScreen(commons).render("Files/thumb", { driveId: personalDriveId, path, size: "320" }, null)
        return { preview, thumb, mimeIsImage: String(thumb.header("Content-Type") || "").startsWith("image/png"), again: get("preview", { driveId: personalDriveId, path, size: "320" }) }
    },
    then({ preview, thumb, mimeIsImage, again }) {
        preview.status == 200
        preview.errors == ""
        preview.json.kind == "pdf"
        preview.json.hasImage ? preview.json.pages == 1 : preview.json.pages == null
        mimeIsImage == preview.json.hasImage
        again.json.hasImage == preview.json.hasImage
    },
})
