// The same grant for the wizard, a shared screen's actions and their services. The Projects launcher's
// inheritable ALLOW alone does not make a manager. An explicit manager screen grant or an inheritable
// ALWAYS on Projects does. A restricted credential cannot recover authority through another screen.
const app = ec.resource.script("component://mr-boss/service/ironstone/shared/AppAccess.js")
function manager(path = "Projects/NewProject") {
    if (ec.user.isPermissionWithheld("PROJECT_MANAGE") || ec.user.hasPermission("PROJECT_CLIENT")) return false
    const location = "component://mr-boss/screen/Projects.xml"
    const root = app.rootGrants(location)
    if (root.systemAdmin) return true
    const managerGrant = root.allowed.some(row => row.authzTypeEnumId === "AUTHZT_ALWAYS" &&
        row.authzActionEnumId === "AUTHZA_ALL" && row.inheritAuthz === "Y" &&
        ec.artifactExecution.isPermittedOwn(location, "AT_XML_SCREEN", "AUTHZA_ALL", row.artifactAuthzId))
    return managerGrant || (root.read && app.mayOpen("Projects/" + path, root.authzRows) &&
        ec.artifactExecution.isPermittedOwn("component://mr-boss/screen/Projects/" + path + ".xml", "AT_XML_SCREEN", "AUTHZA_ALL"))
}
// The projects that share their logged hours with the client contact who asks (mantle.work.ProjectServices
// get#ClientProjectInfo), none when that has no answer; null for everybody else, who is shown the hours of all.
function sharedHours() {
    if (!ec.user.userId || !ec.user.hasPermission("PROJECT_CLIENT")) return null
    ec.message.pushErrors()
    try {
        const info = ec.service.sync().name("mantle.work.ProjectServices.get#ClientProjectInfo").call()
        return new Set(Array.from(info?.shareHoursProjectIds || []).map(String))
    } catch (err) {
        return new Set()
    } finally {
        ec.message.clearErrors()
        ec.message.popErrors()
    }
}
;({manager, sharedHours})
