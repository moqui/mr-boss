// The same grant for the wizard, a shared screen's actions and their services. The Projects launcher's
// inheritable ALLOW alone does not make a manager. An explicit manager screen grant or an inheritable
// ALWAYS on Projects does. A restricted credential cannot recover authority through another screen.
const app = ec.resource.script("component://mr-boss/service/ironstone/shared/AppAccess.js")
function manager(path = "Projects/NewProject") {
    if (ec.user.isPermissionWithheld("PROJECT_MANAGE") || ec.resource.script("component://mr-mantle/service/mantle/Access.js").projectClient()) return false
    const location = "component://mr-boss/screen/Projects.xml"
    const root = app.rootGrants(location)
    if (root.systemAdmin) return true
    const managerGrant = root.allowed.some(row => row.authzTypeEnumId === "AUTHZT_ALWAYS" &&
        row.authzActionEnumId === "AUTHZA_ALL" && row.inheritAuthz === "Y" &&
        ec.artifactExecution.isPermittedOwn(location, "AT_XML_SCREEN", "AUTHZA_ALL", row.artifactAuthzId))
    return managerGrant || (root.read && app.mayOpen("Projects/" + path, root.authzRows) &&
        ec.artifactExecution.isPermittedOwn("component://mr-boss/screen/Projects/" + path + ".xml", "AT_XML_SCREEN", "AUTHZA_ALL"))
}
/* The projects whose worked hours the user may see: null for all of them, and for a client contact the set of those that share
 * their hours with it (WstShareHours). None when they cannot be read. vis is get#VisibleProjectInfo's answer. */
function hoursShared(vis) {
    if (!vis?.isClient) return null
    ec.message.pushErrors()
    try {
        const info = ec.service.sync().name("mantle.work.ProjectServices.get#ClientProjectInfo").call()
        return new Set(ec.message.hasError() ? [] : Array.from(info?.shareHoursProjectIds || []))
    } catch (err) {
        return new Set()
    } finally {
        ec.message.clearErrors()
        ec.message.popErrors()
    }
}
/* Of the projects of a drop-down (key, text) those that a move of the work items may name: an item stays in its organization, and
 * one of none goes to any. Items of several organizations have the projects of each; the move refuses the others. */
function forItems(options, workEffortIds) {
    const [itemIds, projectIds] = [Array.from(workEffortIds || []), Array.from(options || [], ({key}) => key)]
    if (!itemIds.length || !projectIds.length) return Array.from(options || [])
    const rows = ec.entity.find("mantle.work.effort.WorkEffort").condition("workEffortId", "in", itemIds.concat(projectIds))
        .selectField("workEffortId,organizationPartyId").disableAuthz().list()
    const organizationOf = new Map(Array.from(rows, row => [row.workEffortId, row.organizationPartyId || null]))
    const organizationIds = new Set(itemIds.map(id => organizationOf.get(id) || null))
    return organizationIds.has(null) ? Array.from(options) : Array.from(options).filter(({key}) => organizationIds.has(organizationOf.get(key)))
}
;({manager, hoursShared, forItems})
