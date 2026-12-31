// Transcribe in Commons Files (screen/Commons/Files.xml transcribeFile, transcriptStatus, discardTranscript,
// transcriptOptions and saveTranscript; mr-moqui plans/archive/Machine-Learning.md §2.9, "Made from a file"): the
// answers of mr-moqui's CallTranscriptServices, called with authorization off as the Calls screens do (each checks the
// signed-in user itself), made into what the screen shows. A file's transcript is a job of the user's own: started
// here, polled for its progress, saved from the job (its document never comes to the browser) or discarded. Every
// refusal and every failed job is a plain message by its reasonCode; the services' own text (a provider's or the media
// helper's error) goes to the log, never to the user. CC0 plus patent grant.
const SERVICES = "org.moqui.call.CallTranscriptServices"
const L = text => ec.l10n.localize(text)

// a plain message for each reasonCode the transcript services, the media helper and speech to text give
function plain(reasonCode, subject) {
    switch (reasonCode) {
        case "notSignedIn":
            return L("Sign in to transcribe a file.")
        case "notFound":
            return subject === "job"
                ? L("This transcript is not there any more: it was saved, discarded or expired.")
                : L("This file is not there, or you may not open it.")
        case "transcribeRunning":
            return L("A file is being transcribed for you already. Wait until it is done, or stop it.")
        case "notAvailable":
            return L("Only WAV and Ogg Opus files can be transcribed on this server.")
        case "tooLarge":
            return ec.resource.expand(L("This file is too long to transcribe: its sound is over ${mb} MB."), "", {
                mb: ec.factory.getConfValue("calls/transcript@max-file-mb")
            })
        case "badAudio":
        case "badInput":
        case "invalid":
            return L("The sound of this file could not be read.")
        case "unsupported":
            return L("This kind of file cannot be transcribed on this server.")
        case "busy":
            return L("The server is busy with other media. Try again in a few minutes.")
        case "noSpace":
            return L("The server has no room for the sound of this file now. Try again later.")
        case "failed":
            return L("The speech to text model could not transcribe this file.")
        case "timeout":
            return L("Transcribing took too long and was stopped. Try again later, or a shorter file.")
        case "stale":
            return L("The transcript did not finish: the server stopped while it was made. Try again.")
        case "notConfigured":
            return L("No speech to text model is ready: none is set up, or the built-in one is not downloaded yet.")
        case "notBuiltIn":
            return L("This server was built without speech to text.")
        case "quota":
            return L("Your use of speech to text is at its limit for now. Try again later.")
        case "notTranscribed":
            return L("The transcript is not made yet.")
        case "refused":
            return L("Speech to text is not available to you for this file. Ask someone at this organization to transcribe it.")
        case "noSource":
            return L("There is no transcript to save.")
        case "noSummary":
            return L("No model is set up to make a summary.")
        case "summaryNotLocal":
            return L("The summary would be made outside this server: confirm it in the dialog first.")
        default:
            return null
    }
}

// a service's answer as {out, reasonCode, message}: a refusal's plain message, its raw text logged; ownTransaction for a
// read-only transition's call, so a refusal's error does not mark the transition's transaction rollback-only
function callService(verb, parameters, fallback, subject, ownTransaction) {
    const out =
        ec.service
            .sync()
            .name(`${SERVICES}.${verb}`)
            .parameters(parameters)
            .requireNewTransaction(!!ownTransaction)
            .disableAuthz()
            .call() || {}
    const errors = ec.message.hasError() ? ec.message.errorsString : null
    ec.message.clearErrors()
    if (!out.reasonCode && !errors) return {out}
    ec.logger.info(`Files ${verb} refused (${out.reasonCode || "error"}): ${errors || ""}`)
    return {out, reasonCode: out.reasonCode || null, message: plain(out.reasonCode, subject) || L(fallback)}
}

// what the screen gets of a job: no document, no raw error text
function jobOf(job) {
    if (!job || !job.state) return null
    const shown = {
        fileTranscriptId: job.fileTranscriptId,
        state: job.state,
        progress: Number(job.progress || 0),
        fileName: job.fileName,
        driveId: job.driveId,
        path: job.path,
        mediaItemId: job.mediaItemId,
        turnCount: job.turnCount,
        failedCount: job.failedCount,
        reasonCode: job.reasonCode
    }
    if (job.state === "failed") shown.message = plain(job.reasonCode, "file") || L("The file could not be transcribed.")
    else if (job.state === "done" && !job.turnCount) shown.message = L("No speech was heard in this file.")
    else if (job.state === "done" && job.failedCount) shown.message = L("Some of the file could not be transcribed.")
    return shown
}

// transcribeFile: the job started, or why not; of a drive's file, or with mediaItemId of a video of Media (mr-home)
function start({driveId, path, mediaItemId}) {
    const source = mediaItemId ? {mediaItemId} : {driveId: driveId || "", path: path || ""}
    const got = callService("transcribe#File", source, "The file could not be transcribed.", "file")
    if (got.message) return {reasonCode: got.reasonCode, messageInfos: [{type: "warning", message: got.message}]}
    return {fileTranscript: jobOf(got.out.fileTranscript)}
}

// transcriptStatus: a job by its id, or the user's latest not yet saved or discarded, of one video with mediaItemId (none:
// fileTranscript null)
function status({fileTranscriptId, mediaItemId}) {
    const parameters = {fileTranscriptId: fileTranscriptId || null, mediaItemId: mediaItemId || null}
    const got = callService("get#FileTranscript", parameters, "The transcript could not be read.", "job", true)
    if (got.message) return {reasonCode: got.reasonCode, message: got.message, fileTranscript: null}
    return {fileTranscript: jobOf(got.out.fileTranscript)}
}

// discardTranscript: the job and its document deleted; one running stops
function discard({fileTranscriptId}) {
    const got = callService("discard#FileTranscript", {fileTranscriptId: fileTranscriptId || ""}, "The transcript could not be discarded.", "job")
    if (got.message) return {reasonCode: got.reasonCode, messageInfos: [{type: "warning", message: got.message}]}
    return {discarded: true}
}

// transcriptOptions: the save dialog's defaults; errors is the plain message the dialog shows
function options({fileTranscriptId, driveId, path}) {
    const parameters = fileTranscriptId ? {fileTranscriptId} : {driveId: driveId || null, path: path || null}
    const got = callService("get#TranscriptOptions", parameters, "The transcript is not available.", fileTranscriptId ? "job" : "file", true)
    if (got.message) return {reasonCode: got.reasonCode, errors: got.message, options: null}
    return {reasonCode: null, errors: null, options: got.out.options || null}
}

// saveTranscript: the job's document saved to the user's own notes space or personal drive; the request names no other
// (a posted wikiSpaceId or saveDriveId is not passed on)
function save(p) {
    const parameters = {
        fileTranscriptId: p.fileTranscriptId || null,
        target: p.target === "files" ? "files" : "knowledge",
        pageName: p.pageName || null,
        filePath: p.filePath || null,
        summary: String(p.summary) === "true",
        summaryNoticeSeen: String(p.summaryNoticeSeen) === "true"
    }
    const got = callService("save#Transcript", parameters, "The transcript could not be saved.", "job")
    if (got.message) return {reasonCode: got.reasonCode, errors: got.message, saved: null}
    const saved = got.out.saved || null
    // a summary that failed: the model's own text to the log, a plain one to the dialog
    if (saved && saved.summaryError) {
        ec.logger.info(`Files saveTranscript: the summary was not made: ${saved.summaryError}`)
        saved.summaryError = L("the model did not answer")
    }
    return {reasonCode: null, errors: null, saved}
}

;({plain, start, status, discard, options, save})
