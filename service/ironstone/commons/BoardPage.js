// A whiteboard page (an .excalidraw file) as Knowledge and Notes show it: by its pictures, and drawn in Comms' board editor. Its
// scene is never sent as text.
function isBoard(pageReference) {
    return /\.excalidraw$/i.test(String(pageReference?.location || ""))
}

// In a request of HOME it is in HOME's Comms, with the household that the page is of, and null for who has none there or has it
// off in that household
function editorUrl(wikiPageId) {
    const comms = ec.resource.script("component://framework/service/org/moqui/ui/CommsLinks.js")
    const home = ec.resource.script("component://mr-mantle/service/mantle/party/Households.js").mode()
    const root = home ? comms.appRoots().find(({ suite }) => suite === "home")?.path : comms.appRoot()
    if (!root) return null
    if (home && !ec.resource.script("component://mr-mantle/service/mantle/record/RecordRoutes.js").isAppOn(root.split("/").pop())) return null
    const household = home?.householdPartyId ? "&householdPartyId=" + encodeURIComponent(home.householdPartyId) : ""
    return root + "/Boards/Board?wikiPageId=" + encodeURIComponent(wikiPageId || "") + household
}

// The picture kept of the board as saved last, null when there is none. Who has no editor sees it drawn from its scene.
function pictureUrl(pageReference, wikiPageId) {
    const editor = editorUrl(wikiPageId)
    if (!wikiPageId || !pageReference.getChild("_attachments")?.getChild("_board.svg")?.exists) return null
    if (!editor) return versionPicture(pageReference, null)?.url || null
    return editor.replace("?", "/image?") + "&filename=_board.svg"
}

// What of a board its picture does not show (WikiBoardScene.js draw), for one who judges the board by it; empty when it shows all.
function notShownText({ pages, links, pictures, others }) {
    const L = (text) => ec.l10n.localize(text)
    // the first few addresses, each as far as it says where it goes
    const named = (addresses) => {
        const all = Array.from(new Set(addresses.filter((one) => one)))
        const shown = all.slice(0, 5).map((one) => (one.length > 100 ? one.substring(0, 100) + "…" : one))
        return `(${[addresses.length].concat(shown, all.length > 5 ? ["…"] : []).join(", ")})`
    }
    const parts = []
    if (pages.length) parts.push(L("embedded pages") + " " + named(pages))
    if (links.length) parts.push(L("links") + " " + named(links))
    if (pictures) parts.push(`${L("pictures")} (${pictures})`)
    if (others) parts.push(`${L("other things")} (${others})`)
    return parts.length ? ec.resource.expand("The picture leaves out: ${parts}. Open the board to see them.", "", { parts: parts.join(", ") }) : ""
}

// One version drawn from its own scene: url is the address of an <img> that holds the picture, notShownText what that leaves out;
// null when it is no board that can be read. The files _board-<version>.svg are not asked: a copied or moved page has them under the names of other versions.
function versionPicture(pageReference, versionName) {
    try {
        const scenes = ec.resource.script("component://framework/service/org/moqui/resource/WikiBoardScene.js")
        const { svg, leftOut } = scenes.draw(scenes.parseScene(pageReference.getText(versionName)), pageReference.getChild("_attachments"))
        return { url: "data:image/svg+xml;base64," + StringUtilities.base64Encode(svg), notShownText: notShownText(leftOut) }
    } catch (err) {
        ec.logger.warn(`Version ${versionName} of the whiteboard ${pageReference.location} cannot be drawn: ${err.message || err}`)
        return null
    }
}

;({ isBoard, editorUrl, pictureUrl, versionPicture })
