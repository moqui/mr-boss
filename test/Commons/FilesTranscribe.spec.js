// Commons Files' Transcribe (screen/Commons/Files.xml transcribeFile, transcriptOptions and saveTranscript over mr-moqui's
// CallTranscriptServices; plans/Machine-Learning.md §2.9, "Made from a file"): a WAV in john.doe's files transcribed on
// the fake speech model (the built-in engine's local endpoint), the save dialog's options, the transcript saved to his
// Files and to a page of his Knowledge notes space; the refusals as plain messages (a missing file, a file not WAV or Ogg
// Opus with no media helper, one over calls/transcript@max-file-mb, no speech model); and joe.developer refused on
// john.doe's file. The services' own rules (Ogg Opus, the helper, the summary) are the framework's CallTranscript spec.
// Run: ./moq test mr-boss --spec FilesTranscribe
const commons = "component://mr-boss/screen/Commons.xml"
const FOLDER = "Spec transcripts"
const STT = "files-transcribe-spec-stt"
let driveId
let driveRoot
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
    return {status: str.status, errors: errors || "", json: json || {}}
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

/** The transcribe feature bound to the fake speech to text model on the built-in engine, or unbound (no model). */
function bindFake(on) {
    sys(() => {
        ec.entity.find("moqui.llm.LlmFeatureBinding").condition("featureId", "transcribe").deleteAll()
        if (!on) return
        if (!ec.entity.find("moqui.llm.LlmModel").condition("modelId", STT).one()) {
            ec.entity
                .makeValue("moqui.llm.LlmModel")
                .setAll({modelId: STT, endpointId: "local", providerModel: "fake:stt", tier: "fast"})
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

spec({
    setupSpec() {
        login("john.doe")
        driveId = sys(() => call("org.moqui.resource.FileServices.ensure#PersonalDrive", {})).driveId
        driveRoot = String(
            sys(() => ec.entity.find("moqui.resource.ResourceDrive").condition("driveId", driveId).one()).rootLocation
        ).replace(/\/+$/, "")
        keptBindings = sys(() =>
            Array.from(ec.entity.find("moqui.llm.LlmFeatureBinding").condition("featureId", "transcribe").list()).map(row =>
                row.getMap()
            )
        )
        put(
            `${FOLDER}/talk.wav`,
            wav([
                [0.5, 1],
                [1, 1]
            ])
        )
        // 40 s of silence: 1.28 MB of sound, over a 1 MB cap
        put(`${FOLDER}/long.wav`, wav([[40, 0]]))
        put(`${FOLDER}/talk.mp3`, StringUtilities.base64Decode("SUQzBAAAAAAAAP/7kGQAAAAAAAAAAAAAAAAAAAAA"))
    },
    cleanupSpec() {
        login("john.doe")
        sys(() => {
            const folder = ec.resource.getLocationReference(`${driveRoot}/${FOLDER}`)
            if (folder.getExists()) {
                for (const file of folder.getDirectoryEntries()) file.delete()
                folder.delete()
            }
            ec.entity.find("moqui.llm.LlmFeatureBinding").condition("featureId", "transcribe").deleteAll()
            ec.entity.find("moqui.llm.LlmModel").condition("modelId", STT).deleteAll()
            for (const row of keptBindings) ec.entity.makeValue("moqui.llm.LlmFeatureBinding").setAll(row).create()
        })
    }
})

feature("a WAV in Files is transcribed, and its transcript is saved to Files and to a Knowledge page", {
    requires: ["llm"],
    when() {
        bindFake(true)
        const made = post("transcribeFile", {driveId, path: `${FOLDER}/talk.wav`})
        const options = get("transcriptOptions", {driveId, path: `${FOLDER}/talk.wav`})
        const source = {document: made.json.document, title: made.json.title, summary: "false", summaryNoticeSeen: "false"}
        const toFiles = post("saveTranscript", Object.assign({target: "files", filePath: `${FOLDER}/talk.md`}, source))
        const toKnowledge = post("saveTranscript", Object.assign({target: "knowledge", pageName: "Spec talk transcript"}, source))
        const saved = toKnowledge.json.saved || {}
        const page = sys(() =>
            ec.entity
                .find("moqui.resource.wiki.WikiPage")
                .condition({wikiSpaceId: saved.wikiSpaceId || "", pagePath: saved.pagePath || ""})
                .one()
        )
        return {
            made,
            notes: (made.json.messageInfos || []).length,
            options,
            toFiles,
            fileText: toFiles.json.saved ? textOf(toFiles.json.saved.path) : "",
            toKnowledge,
            page
        }
    },
    then({made, notes, options, toFiles, fileText, toKnowledge, page}) {
        made.status == 200
        made.errors == ""
        made.json.turnCount == 2
        made.json.title == "Transcript: talk.wav"
        made.json.document.startsWith("# Transcript: talk.wav")
        made.json.document.includes("\n00:00:00 Speaker: Fake transcript of")
        notes == 0
        options.json.reasonCode == null
        options.json.options.kind == "file"
        options.json.options.pageName == "talk"
        options.json.options.notesSpaceId == "NOTES_EX_JOHN_DOE"
        toFiles.json.reasonCode == null
        toFiles.json.saved.target == "files"
        toFiles.json.saved.driveId == driveId
        toFiles.json.saved.path == `${FOLDER}/talk.md`
        fileText.includes("Speaker: Fake transcript of")
        toKnowledge.json.reasonCode == null
        toKnowledge.json.saved.target == "knowledge"
        toKnowledge.json.saved.wikiSpaceId == "NOTES_EX_JOHN_DOE"
        toKnowledge.json.saved.pagePath.startsWith("Spec talk transcript")
        page != null
    }
})

feature("the refusals are plain messages: a missing file, a file the server cannot read, one too long, no speech model", {
    requires: ["llm"],
    when() {
        bindFake(true)
        const missing = post("transcribeFile", {driveId, path: `${FOLDER}/gone.wav`})
        const mp3 = withConf("media@enabled", "false", () => post("transcribeFile", {driveId, path: `${FOLDER}/talk.mp3`}))
        const long = withConf("calls/transcript@max-file-mb", "1", () =>
            withConf("media@enabled", "false", () => post("transcribeFile", {driveId, path: `${FOLDER}/long.wav`}))
        )
        bindFake(false)
        const noModel = post("transcribeFile", {driveId, path: `${FOLDER}/talk.wav`})
        return {missing, mp3, long, noModel}
    },
    then({missing, mp3, long, noModel}) {
        missing.status == 200
        missing.json.reasonCode == "notFound"
        message(missing) == "This file is not there, or you may not open it."
        missing.json.document == null
        mp3.json.reasonCode == "notAvailable"
        message(mp3) == "Only WAV and Ogg Opus files can be transcribed on this server."
        long.json.reasonCode == "tooLarge"
        message(long) == "This file is too long to transcribe: its sound is over 1 MB."
        noModel.json.reasonCode == "notConfigured"
        message(noModel) == "No speech to text model is ready: none is set up, or the built-in one is not downloaded yet."
    }
})

feature("joe.developer may not transcribe john.doe's file, nor read its save options", {
    requires: ["llm"],
    when() {
        bindFake(true)
        login("joe.developer")
        const made = post("transcribeFile", {driveId, path: `${FOLDER}/talk.wav`})
        const options = get("transcriptOptions", {driveId, path: `${FOLDER}/talk.wav`})
        login("john.doe")
        return {made, options}
    },
    then({made, options}) {
        made.json.reasonCode == "notFound"
        message(made) == "This file is not there, or you may not open it."
        made.json.document == null
        options.json.reasonCode == "notFound"
        options.json.options == null
    }
})
