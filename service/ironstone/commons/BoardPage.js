// A whiteboard page (an .excalidraw file) as Knowledge and Notes show it: by its pictures, and drawn in Comms' board editor. Its
// scene is never sent as text.
function isBoard(pageReference) {
    return /\.excalidraw$/i.test(String(pageReference?.location || ""))
}

function editorUrl(wikiPageId) {
    const root = (ec.factory.getConfValue("comms@app-root") || "/qapps/BasicComms").replace(/\/+$/, "")
    return root + "/Boards/Board?wikiPageId=" + encodeURIComponent(wikiPageId || "")
}

// The picture each save keeps of its version, or without a version of the board as saved last; null when there is none.
function pictureUrl(pageReference, wikiPageId, versionName) {
    const name = versionName ? "_board-" + encodeURIComponent(versionName) + ".svg" : "_board.svg"
    if (!wikiPageId || !pageReference.getChild("_attachments")?.getChild(name)?.exists) return null
    return editorUrl(wikiPageId).replace("?", "/image?") + "&filename=" + encodeURIComponent(name)
}

;({ isBoard, editorUrl, pictureUrl })
