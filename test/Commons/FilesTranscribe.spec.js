// Commons Files' Transcribe (screen/Commons/Files.xml transcribeFile, transcriptStatus, discardTranscript,
// transcriptOptions and saveTranscript, service/ironstone/commons/FileTranscripts.js, over mr-moqui's
// CallTranscriptServices; plans/archive/Machine-Learning.md §2.9, "Made from a file"): a WAV in john.doe's files transcribed by a
// job on the fake speech model (the built-in engine's local endpoint), its status and the user's latest job, the save
// dialog's options, the transcript saved to his Files and to a page of his Knowledge notes space from the job; the
// messages of a job done with no speech or with parts not transcribed; the refusals and failed jobs as plain messages (a
// missing file, a file not WAV or Ogg Opus with no media helper, one over calls/transcript@max-file-mb, no speech
// model, a second job while one runs), never the services' own text; and joe.developer refused on john.doe's file and
// job, his save landing in his own notes space and drive whatever space or drive he posts. The services' own rules (Ogg
// Opus, the helper, the progress, the expiry, the summary) are the framework's CallTranscript spec.
// Run: ./moq test mr-boss --spec FilesTranscribe
const commons = "component://mr-boss/screen/Commons.xml"
const FOLDER = "Spec transcripts"
const STT = "files-transcribe-spec-stt"
const JOB = "moqui.call.CallFileTranscript"
const PAGE = "Spec talk transcript"
let driveId
let driveRoot
let johnId
let joeId
let keptBindings = []

function render(path, parameters, method) {
    const str = ec.screen
        .makeTest()
        .rootScreen(commons)
        .render(path, parameters || {}, method || null)
    let json = null
    try {
        json = JSON.parse(str.output)
    } catch (err) {
        json = null
    }
    const errors = (json && !Array.isArray(json) && json.errors) || str.errorMessages.join(" | ")
    ec.message.clearErrors()
    return {status: str.status, errors: errors || "", json: json || {}, output: str.output || ""}
}
const get = (name, parameters) => render(`Files/${name}`, parameters, null)
const post = (name, parameters) => render(`Files/${name}`, parameters, "post")
const message = answer => ((answer.json.messageInfos || [])[0] || {}).message || ""
function sys(run) {
    const wasDisabled = ec.artifactExecution.disableAuthz()
    try {
        return run()
    } finally {
        if (!wasDisabled) ec.artifactExecution.enableAuthz()
    }
}
const put = (path, bytes) => sys(() => ec.resource.getLocationReference(`${driveRoot}/${path}`).putBytes(bytes))
const textOf = path => sys(() => ec.resource.getLocationReference(`${driveRoot}/${path}`).getText())
const userIdOf = username => sys(() => ec.entity.find("moqui.security.UserAccount").condition("username", username).one()).userId
const personalDrive = () => sys(() => call("org.moqui.resource.FileServices.ensure#PersonalDrive", {})).driveId
const rootOf = id => String(sys(() => ec.entity.find("moqui.resource.ResourceDrive").condition("driveId", id).one()).rootLocation).replace(/\/+$/, "")
const job = id => sys(() => ec.entity.find(JOB).condition("fileTranscriptId", id).one())
const makeJob = fields =>
    sys(() => {
        const row = ec.entity.makeValue(JOB)
        row.setSequencedIdPrimary()
        row.setAll(Object.assign({driveId, path: `${FOLDER}/talk.wav`, fileName: "talk.wav", requestedDate: new Date(), progress: 0}, fields))
        row.create()
        return row.fileTranscriptId
    })
const cleanJobs = () => sys(() => ec.entity.find(JOB).condition("userId", "in", [johnId, joeId]).deleteAll())

/**
 * A file's transcript job run until it ended: each waiting job the drain has not taken is claimed and run here as its
 * requester; then the user who asked is signed in again.
 */
function ran(fileTranscriptId, username) {
    const until = Date.now() + 10000
    while (["CrxPending", "CrxRunning"].includes(job(fileTranscriptId)?.statusId) && Date.now() < until) {
        const claimed = sys(() => call("org.moqui.call.CallTranscriptServices.claim#FileTranscript", {}))
        if (claimed?.fileTranscriptId) {
            login(claimed.username)
            sys(() => call("org.moqui.call.CallTranscriptServices.run#FileTranscript", {fileTranscriptId: claimed.fileTranscriptId}))
        } else sleep(20)
    }
    login(username || "john.doe")
    return job(fileTranscriptId)
}
/** transcribeFile, its job run, and transcriptStatus of it. */
function transcribed(path, username) {
    const started = post("transcribeFile", {driveId, path})
    const id = started.json.fileTranscript?.fileTranscriptId
    if (id) ran(id, username)
    return {started, status: id ? get("transcriptStatus", {fileTranscriptId: id}) : null, id}
}

/** The transcribe feature bound to the fake speech to text model on the built-in engine, or unbound (no model). */
function bindFake(on) {
    sys(() => {
        ec.entity.find("moqui.llm.LlmFeatureBinding").condition("featureId", "transcribe").deleteAll()
        if (!on) return
        if (!ec.entity.find("moqui.llm.LlmModel").condition("modelId", STT).one()) {
            ec.entity
                .makeValue("moqui.llm.LlmModel")
                .setAll({modelId: STT, llmEndpointId: "local", providerModel: "fake:stt", tier: "fast"})
                .create()
        }
        ec.entity
            .makeValue("moqui.llm.LlmFeatureBinding")
            .setAll({featureId: "transcribe", modelId: STT, reasoningLevel: "none"})
            .create()
    })
}

/** A WAV, 16 kHz mono: for each pair, that many seconds of silence and then of a 300 Hz tone, loud as speech. */
function wav(parts) {
    const count = parts.reduce((sum, [silence, tone]) => sum + (silence + tone) * 16000, 0)
    const bytes = new Uint8Array(44 + count * 2)
    const view = new DataView(bytes.buffer)
    const text = (at, value) => {
        for (let i = 0; i < value.length; i++) bytes[at + i] = value.charCodeAt(i)
    }
    text(0, "RIFF")
    view.setUint32(4, 36 + count * 2, true)
    text(8, "WAVEfmt ")
    view.setUint32(16, 16, true)
    view.setUint16(20, 1, true)
    view.setUint16(22, 1, true)
    view.setUint32(24, 16000, true)
    view.setUint32(28, 32000, true)
    view.setUint16(32, 2, true)
    view.setUint16(34, 16, true)
    text(36, "data")
    view.setUint32(40, count * 2, true)
    let at = 44
    for (const [silence, tone] of parts) {
        at += silence * 16000 * 2
        for (let i = 0; i < tone * 16000; i++, at += 2)
            view.setInt16(at, Math.round(Math.sin((2 * Math.PI * 300 * i) / 16000) * 6000), true)
    }
    return bytes
}

/** The pages named PAGE in a notes space, deleted with their files. */
function deletePages(wikiSpaceId) {
    sys(() => {
        for (const page of Array.from(
            ec.entity.find("moqui.resource.wiki.WikiPage").condition("wikiSpaceId", wikiSpaceId).condition("pagePath", "like", `${PAGE}%`).list()
        ))
            call("org.moqui.resource.WikiServices.delete#WikiPage", {wikiPageId: page.wikiPageId})
    })
}

spec({
    setupSpec() {
        login("john.doe")
        johnId = userIdOf("john.doe")
        joeId = userIdOf("joe.developer")
        driveId = personalDrive()
        driveRoot = rootOf(driveId)
        keptBindings = sys(() =>
            Array.from(ec.entity.find("moqui.llm.LlmFeatureBinding").condition("featureId", "transcribe").list()).map(row =>
                row.getMap()
            )
        )
        cleanJobs()
        put(
            `${FOLDER}/talk.wav`,
            wav([
                [0.5, 1],
                [1, 1]
            ])
        )
        put(`${FOLDER}/quiet.wav`, wav([[2, 0]]))
        // 40 s of silence: 1.28 MB of sound, over a 1 MB cap
        put(`${FOLDER}/long.wav`, wav([[40, 0]]))
        put(`${FOLDER}/talk.mp3`, StringUtilities.base64Decode("SUQzBAAAAAAAAP/7kGQAAAAAAAAAAAAAAAAAAAAA"))
    },
    cleanupSpec() {
        cleanJobs()
        // each page by its own user, who may delete it
        login("joe.developer")
        deletePages("NOTES_" + joeId)
        login("john.doe")
        deletePages("NOTES_" + johnId)
        sys(() => {
            for (const root of [driveRoot, rootOf(sys(() => call("org.moqui.resource.FileServices.ensure#PersonalDrive", {userId: joeId})).driveId)]) {
                const folder = ec.resource.getLocationReference(`${root}/${FOLDER}`)
                if (!folder.getExists()) continue
                for (const file of folder.getDirectoryEntries()) file.delete()
                folder.delete()
            }
            ec.entity.find("moqui.llm.LlmFeatureBinding").condition("featureId", "transcribe").deleteAll()
            ec.entity.find("moqui.llm.LlmModel").condition("modelId", STT).deleteAll()
            for (const row of keptBindings) ec.entity.makeValue("moqui.llm.LlmFeatureBinding").setAll(row).create()
        })
    }
})

feature("a WAV in Files is transcribed by a job, and its transcript is saved from the job to Files and to a Knowledge page", {
    requires: ["llm"],
    when() {
        bindFake(true)
        const made = transcribed(`${FOLDER}/talk.wav`)
        const latest = get("transcriptStatus", {})
        const options = get("transcriptOptions", {fileTranscriptId: made.id, driveId, path: `${FOLDER}/talk.wav`})
        const save = {summary: "false", summaryNoticeSeen: "false"}
        const toFiles = post("saveTranscript", Object.assign({fileTranscriptId: made.id, target: "files", filePath: `${FOLDER}/talk.md`}, save))
        const afterSave = get("transcriptStatus", {fileTranscriptId: made.id})
        const again = transcribed(`${FOLDER}/talk.wav`)
        const toKnowledge = post("saveTranscript", Object.assign({fileTranscriptId: again.id, target: "knowledge", pageName: PAGE}, save))
        const saved = toKnowledge.json.saved || {}
        const page = sys(() =>
            ec.entity
                .find("moqui.resource.wiki.WikiPage")
                .condition({wikiSpaceId: saved.wikiSpaceId || "", pagePath: saved.pagePath || ""})
                .one()
        )
        return {
            made,
            latest,
            options,
            toFiles,
            fileText: toFiles.json.saved ? textOf(toFiles.json.saved.path) : "",
            afterSave,
            toKnowledge,
            page
        }
    },
    then({made, latest, options, toFiles, fileText, afterSave, toKnowledge, page}) {
        made.started.status == 200
        made.started.errors == ""
        made.started.json.fileTranscript.state == "pending"
        made.started.json.fileTranscript.fileName == "talk.wav"
        made.status.json.fileTranscript.state == "done"
        made.status.json.fileTranscript.turnCount == 2
        made.status.json.fileTranscript.message == null
        // the document stays on the server
        !made.status.output.includes("Fake transcript")
        latest.json.fileTranscript.fileTranscriptId == made.id
        options.json.reasonCode == null
        options.json.options.kind == "file"
        options.json.options.pageName == "talk"
        options.json.options.notesSpaceId == "NOTES_EX_JOHN_DOE"
        toFiles.json.reasonCode == null
        toFiles.json.saved.target == "files"
        toFiles.json.saved.driveId == driveId
        toFiles.json.saved.path == `${FOLDER}/talk.md`
        fileText.includes("Speaker: Fake transcript of")
        afterSave.json.reasonCode == "notFound"
        afterSave.json.message == "This transcript is not there any more: it was saved, discarded or expired."
        toKnowledge.json.reasonCode == null
        toKnowledge.json.saved.target == "knowledge"
        toKnowledge.json.saved.wikiSpaceId == "NOTES_EX_JOHN_DOE"
        toKnowledge.json.saved.pagePath.startsWith(PAGE)
        page != null
    }
})

feature("a job done with no speech, or with parts not transcribed, says so; Discard drops a job", {
    requires: ["llm"],
    when() {
        bindFake(true)
        const quiet = transcribed(`${FOLDER}/quiet.wav`)
        const discarded = post("discardTranscript", {fileTranscriptId: quiet.id})
        const left = job(quiet.id)
        const partial = makeJob({userId: johnId, statusId: "CrxDone", endedDate: new Date(), progress: 1, turnCount: 2, failedCount: 1, document: "x"})
        const partialStatus = get("transcriptStatus", {fileTranscriptId: partial})
        cleanJobs()
        return {quiet, discarded, left, partialStatus}
    },
    then({quiet, discarded, left, partialStatus}) {
        quiet.status.json.fileTranscript.state == "done"
        quiet.status.json.fileTranscript.turnCount == 0
        quiet.status.json.fileTranscript.message == "No speech was heard in this file."
        discarded.json.discarded == true
        left == null
        partialStatus.json.fileTranscript.message == "Some of the file could not be transcribed."
    }
})

feature("the refusals and failed jobs are plain messages, never the services' own text", {
    requires: ["llm"],
    when() {
        bindFake(true)
        const missing = post("transcribeFile", {driveId, path: `${FOLDER}/gone.wav`})
        const mp3 = withConf("media@enabled", "false", () => transcribed(`${FOLDER}/talk.mp3`))
        const long = withConf("calls/transcript@max-file-mb", "1", () => withConf("media@enabled", "false", () => transcribed(`${FOLDER}/long.wav`)))
        // a failed job's own text (a provider's error) stays in the log
        const raw = makeJob({userId: johnId, statusId: "CrxFailed", endedDate: new Date(), reasonCode: "failed", errorText: "provider said: secret-detail-42"})
        const rawStatus = get("transcriptStatus", {fileTranscriptId: raw})
        const unknown = makeJob({userId: johnId, statusId: "CrxFailed", endedDate: new Date(), reasonCode: "crashed", errorText: "helper crashed: secret-detail-43"})
        const unknownStatus = get("transcriptStatus", {fileTranscriptId: unknown})
        // a second while one runs
        makeJob({userId: johnId, statusId: "CrxRunning", runDate: new Date()})
        const second = post("transcribeFile", {driveId, path: `${FOLDER}/talk.wav`})
        cleanJobs()
        bindFake(false)
        const noModel = post("transcribeFile", {driveId, path: `${FOLDER}/talk.wav`})
        return {missing, mp3, long, rawStatus, unknownStatus, second, noModel}
    },
    then({missing, mp3, long, rawStatus, unknownStatus, second, noModel}) {
        missing.status == 200
        missing.json.reasonCode == "notFound"
        message(missing) == "This file is not there, or you may not open it."
        missing.json.fileTranscript == null
        mp3.status.json.fileTranscript.state == "failed"
        mp3.status.json.fileTranscript.message == "Only WAV and Ogg Opus files can be transcribed on this server."
        long.status.json.fileTranscript.state == "failed"
        long.status.json.fileTranscript.message == "This file is too long to transcribe: its sound is over 1 MB."
        rawStatus.json.fileTranscript.message == "The speech to text model could not transcribe this file."
        !rawStatus.output.includes("secret-detail-42")
        unknownStatus.json.fileTranscript.message == "The file could not be transcribed."
        !unknownStatus.output.includes("secret-detail-43")
        second.json.reasonCode == "transcribeRunning"
        message(second) == "A file is being transcribed for you already. Wait until it is done, or stop it."
        noModel.json.reasonCode == "notConfigured"
        message(noModel) == "No speech to text model is ready: none is set up, or the built-in one is not downloaded yet."
    }
})

feature("joe.developer may not transcribe john.doe's file nor reach his job; joe's save lands in his own space and drive", {
    requires: ["llm"],
    when() {
        bindFake(true)
        const johnJob = makeJob({userId: johnId, statusId: "CrxDone", endedDate: new Date(), progress: 1, turnCount: 1, title: "Transcript: talk.wav",
            baseName: "talk", document: "# Transcript: talk.wav\n\n00:00:00 Speaker: John's words.\n"})
        login("joe.developer")
        const joeDrive = personalDrive()
        const made = post("transcribeFile", {driveId, path: `${FOLDER}/talk.wav`})
        const options = get("transcriptOptions", {driveId, path: `${FOLDER}/talk.wav`})
        const johnsStatus = get("transcriptStatus", {fileTranscriptId: johnJob})
        const johnsSave = post("saveTranscript", {fileTranscriptId: johnJob, target: "files"})
        const joeJob = () => makeJob({userId: joeId, driveId: joeDrive, statusId: "CrxDone", endedDate: new Date(), progress: 1, turnCount: 1,
            title: "Transcript: talk.wav", baseName: "talk", document: "# Transcript: talk.wav\n\n00:00:00 Speaker: Joe's words.\n"})
        // a space and a drive of john.doe's posted: not passed on, so joe's own notes space and personal drive
        const toKnowledge = post("saveTranscript", {fileTranscriptId: joeJob(), target: "knowledge", pageName: PAGE, wikiSpaceId: "NOTES_" + johnId,
            summary: "false", summaryNoticeSeen: "false"})
        const toFiles = post("saveTranscript", {fileTranscriptId: joeJob(), target: "files", filePath: `${FOLDER}/joe.md`, saveDriveId: driveId,
            summary: "false", summaryNoticeSeen: "false"})
        login("john.doe")
        const johnsFile = sys(() => ec.resource.getLocationReference(`${driveRoot}/${FOLDER}/joe.md`).getExists())
        const johnsJobLeft = job(johnJob) != null
        return {made, options, johnsStatus, johnsSave, toKnowledge, toFiles, joeDrive, johnsFile, johnsJobLeft}
    },
    then({made, options, johnsStatus, johnsSave, toKnowledge, toFiles, joeDrive, johnsFile, johnsJobLeft}) {
        made.json.reasonCode == "notFound"
        message(made) == "This file is not there, or you may not open it."
        made.json.fileTranscript == null
        options.json.reasonCode == "notFound"
        options.json.options == null
        johnsStatus.json.reasonCode == "notFound"
        johnsStatus.json.fileTranscript == null
        johnsSave.json.reasonCode == "notFound"
        johnsSave.json.saved == null
        johnsJobLeft == true
        toKnowledge.json.saved.wikiSpaceId == "NOTES_" + joeId
        toFiles.json.saved.driveId == joeDrive
        toFiles.json.saved.driveId != driveId
        johnsFile == false
    }
})
