// Whose picture a person is shown by their user id alone (CommonsServices.xml get#UserAvatar), as the shell's avatars ask for it on every
// page, HOME's too: one's own; everybody's to who works on this server or is a client of its projects, but that of somebody who is here for a
// household alone; and that of the people of a household to its members and children. A guest is shown nobody's. CC0 plus patent grant.
const households = ec.resource.script("component://mr-mantle/service/mantle/party/Households.js")
const {find} = ec.resource.script("component://framework/service/org/moqui/ScriptLib.js")
const STAFF = ["ADMIN", "BOSS_USERS", "BOSS_PROJECT_CLIENT"]
const works = userId =>
    find("moqui.security.UserGroupMember", {userId})
        .condition("userGroupId", "in", STAFF)
        .conditionDate("fromDate", "thruDate", ec.user.nowTimestamp)
        .limit(1)
        .list().length > 0

function maySee({userId, partyId}) {
    if (userId === ec.user.userId) return true
    const theirs = households.membershipsOf(partyId).map(row => row.organizationPartyId)
    const homes = households
        .membershipsOf(ec.user.userAccount?.partyId)
        .filter(row => row.memberKindEnumId !== "HmkGuest")
        .map(row => row.organizationPartyId)
    if (theirs.some(id => homes.includes(id))) return true
    return works(ec.user.userId) && (!theirs.length || works(userId))
}

;({maySee})
