// Whose picture a person is shown by their user id alone (CommonsServices.xml get#UserAvatar), as the shell's avatars ask for it on every
// page, HOME's too: one's own; that of the people of a household to its members and children; and to who works on this server everybody's, but
// that of somebody who is or was here for a household alone. A client of a project and a guest are shown nobody's but their own. CC0 plus patent grant.
const households = ec.resource.script("component://mr-mantle/service/mantle/party/Households.js")
const {find} = ec.resource.script("component://framework/service/org/moqui/ScriptLib.js")
const STAFF = ["ADMIN", "BOSS_USERS"]
// the contacts of customers, whom Commons is denied (data/BossSetupData02Projects.xml), also where they are staff besides
const CLIENTS = ["BOSS_PROJECT_CLIENT"]
const isIn = (userId, userGroupIds) =>
    find("moqui.security.UserGroupMember", {userId})
        .condition("userGroupId", "in", userGroupIds)
        .conditionDate("fromDate", "thruDate", ec.user.nowTimestamp)
        .limit(1)
        .list().length > 0
const works = userId => isIn(userId, STAFF) && !isIn(userId, CLIENTS)

function maySee({userId, partyId}) {
    if (userId === ec.user.userId) return true
    const theirs = households.membershipsOf(partyId).map(row => row.organizationPartyId)
    const homes = households
        .membershipsOf(ec.user.userAccount?.partyId)
        .filter(row => row.memberKindEnumId !== "HmkGuest")
        .map(row => row.organizationPartyId)
    if (theirs.some(id => homes.includes(id))) return true
    // who left their household is of the business no more than before
    return works(ec.user.userId) && (!households.wasInOne(partyId) || isIn(userId, [...STAFF, ...CLIENTS]))
}

;({maySee})
