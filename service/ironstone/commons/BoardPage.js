// A whiteboard page (an .excalidraw file) as Knowledge and Notes show it: by its pictures, and drawn in Comms' board editor. Its
// scene is never sent as text.
function isBoard(pageReference) {
    return /\.excalidraw$/i.test(String(pageReference?.location || ""))
}

function editorUrl(wikiPageId) {
    const root = (ec.factory.getConfValue("comms@app-root") || "/qapps/BasicComms").replace(/\/+$/, "")
    return root + "/Boards/Board?wikiPageId=" + encodeURIComponent(wikiPageId || "")
}

// The picture kept of the board as saved last, null when there is none.
function pictureUrl(pageReference, wikiPageId) {
    if (!wikiPageId || !pageReference.getChild("_attachments")?.getChild("_board.svg")?.exists) return null
    return editorUrl(wikiPageId).replace("?", "/image?") + "&filename=_board.svg"
}

// One version drawn from its own scene, as the address of an <img> that holds the picture; null when it is no board that can
// be read. The files _board-<version>.svg are not asked: a copied or moved page has them under the names of other versions.
function versionPicture(pageReference, versionName) {
    try {
        const scenes = ec.resource.script("component://framework/service/org/moqui/resource/WikiBoardScene.js")
        const scene = scenes.parseScene(pageReference.getText(versionName))
        return "data:image/svg+xml;base64," + StringUtilities.base64Encode(scenes.preview(scene, pageReference.getChild("_attachments")))
    } catch (err) {
        ec.logger.warn(`Version ${versionName} of the whiteboard ${pageReference.location} cannot be drawn: ${err.message || err}`)
        return null
    }
}

;({ isBoard, editorUrl, pictureUrl, versionPicture })
