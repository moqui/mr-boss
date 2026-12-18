// Mail sent or purged after commit needs the signed-in user's actual Comms grant on replay.
function asComms(run) {
    ec.artifactExecution.push("component://mr-boss/screen/Comms.xml", "AT_XML_SCREEN", "AUTHZA_VIEW", true)
    try {
        return run()
    } finally {
        ec.artifactExecution.pop()
    }
}
;({asComms})
