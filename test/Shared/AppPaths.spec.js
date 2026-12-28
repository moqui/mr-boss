// The addresses of Commons' and Comms' pages that services answer are in one place, service/ironstone/shared/AppPaths.js, so that
// mr-home, which calls the same services, has its own (mr-home plan/design-core-apps.md §6.1).
// Run: ./moq test mr-boss --spec AppPaths
const appPaths = () => ec.resource.script("component://mr-boss/service/ironstone/shared/AppPaths.js")

feature("every page of a business is there, with what it is asked after it", {
    when() {
        const paths = appPaths()
        return {
            missing: paths.names.filter(
                name => ec.screen.pathTarget("", paths.path(name).replace("/qapps/", "apps/")) !== "screen"
            ),
            count: paths.names.length,
            event: paths.path("event", {workEffortId: "A B", instanceStart: null}),
            stored: paths.stored("files", {drive: "D1", path: "", file: "a/b.txt"}),
            record: paths.storedRecord("mantle.party.Party", "P1")
        }
    },
    then({missing, count, event, stored, record}) {
        count > 20
        missing.join() == ""
        event == "/qapps/Commons/Calendar/EventDetail?workEffortId=A%20B"
        stored == "/qapps/Commons/Files?drive=D1&path=&file=a%2Fb.txt"
        record == null
    }
})

// the files under these places of mr-boss, of these kinds, whose text has what is looked for
function filesWith(places, kinds, pattern, skip = null) {
    const [found, read] = [[], []]
    const look = ref => {
        if (ref.isDirectory()) return Array.from(ref.getDirectoryEntries() || []).forEach(look)
        const location = String(ref.getLocation())
        if (!kinds.test(location) || skip?.test(location)) return
        read.push(location)
        if (pattern.test(String(ref.getText()))) found.push(location.replace("component://mr-boss/", ""))
    }
    places.forEach(place => look(ec.resource.getLocationReference("component://mr-boss/" + place)))
    return {found: found.sort(), read: read.length}
}

feature("no service that mr-home calls writes an address of Commons or Comms itself", {
    when() {
        // the script itself; what get#RecordLink answers for a business; the demo's messages
        const own = /(AppPaths\.js|PaletteServices\.xml|DemoServices\.xml)$/
        const places = ["commons", "comms", "shared"].map(name => "service/ironstone/" + name)
        return filesWith(places, /\.(xml|js)$/, /['"`(]\/q?apps\/(Commons|Comms)\b/, own)
    },
    then({found, read}) {
        read > 20
        found.join("\n") == ""
    }
})

// Each of these names the app on purpose: a new one is a link within the app, which is relative, or one that AppPaths.js answers
const NAMED = [
    // the branch of a business
    "screen/Commons/Calendar.qvue",
    "template/ContactRecord.xml",
    // Commons' knowledge and vault, which mr-home does not mount
    "screen/Commons/Contacts/VaultContacts.qvue",
    "screen/Commons/Knowledge.qvue",
    "screen/Commons/Vault.qvue",
    // from the Approvals of another app of BOSS to all of them
    "screen/Commons/Notifications.xml",
    // a card that leads to the other app's settings
    "screen/Commons/Settings/Index.xml"
]
feature("a page of Commons that mr-home may mount links within its app by a relative address", {
    when() {
        const places = [
            "screen/Commons",
            "screen/Shared/Chatter.xml",
            "screen/Shared/Chatter.qvue",
            "screen/Shared/RecordFiles.xml"
        ]
        return filesWith(
            [...places, "screen/Shared/RecordFiles.qvue", "template/ContactRecord.xml"],
            /\.(xml|js|qvue)$/,
            /['"`](\/\/|\/q?apps\/|\/)(Commons|Comms)\//
        )
    },
    then({found, read}) {
        read > 40
        found.join("\n") == NAMED.slice().sort().join("\n")
    }
})
