// The addresses of Commons' and Comms' pages that services answer are in one place, service/ironstone/shared/AppPaths.js, so that
// mr-home, which calls the same services, has its own (mr-home plan/design-core-apps.md §6.1).
// Run: ./moq test mr-boss --spec AppPaths
const appPaths = () => ec.resource.script("component://mr-boss/service/ironstone/shared/AppPaths.js")

feature("every page of a business is there, with what it is asked after it", {
    when() {
        const paths = appPaths()
        return {
            missing: paths.names.filter(name => ec.screen.pathTarget("", paths.path(name).replace("/qapps/", "apps/")) !== "screen"),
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

feature("no service that mr-home calls writes an address of Commons or Comms itself", {
    when() {
        // the script itself; what get#RecordLink answers for a business; the demo's messages
        const own = /(AppPaths\.js|PaletteServices\.xml|DemoServices\.xml)$/
        const written = /['"`(]\/q?apps\/(Commons|Comms)\b/
        const [found, read] = [[], []]
        const look = ref => {
            if (ref.isDirectory()) return Array.from(ref.getDirectoryEntries() || []).forEach(look)
            const location = String(ref.getLocation())
            if (!/\.(xml|js)$/.test(location) || own.test(location)) return
            read.push(location)
            if (written.test(String(ref.getText()))) found.push(location)
        }
        for (const directory of ["commons", "comms", "shared"])
            look(ec.resource.getLocationReference("component://mr-boss/service/ironstone/" + directory))
        return {found, read: read.length}
    },
    then({found, read}) {
        read > 20
        found.join("\n") == ""
    }
})
