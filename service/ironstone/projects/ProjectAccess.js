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
;({manager})
