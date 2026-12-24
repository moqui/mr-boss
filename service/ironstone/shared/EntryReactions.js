/* The people of the entries of a timeline by name, and the reactions to a note as Chatter shows them (ChatterServices.xml
 * get#Timeline and react#Entry). CC0 plus patent grant. */
// The names of parties by id, those the current user may see: another user's personal contact has none here.
function namesOf(partyIds) {
    const names = {}
    if (!partyIds.length) return names
    for (const party of ec.entity.find("mantle.party.PartyDetail").condition("partyId", "in", partyIds).list())
        if (!party.privateOwnerUserId || party.privateOwnerUserId === ec.user.userId)
            names[party.partyId] = (ec.resource.expand("PartyNameOnlyTemplate", "", party) || "").trim() || party.partyId
    return names
}
// Mantle's reactions {reactionKey, partyIds} as {key, count, isMine, names}: one without a name here is counted as Someone.
function shown(reactions, names) {
    const me = ec.user.userAccount?.partyId
    return Array.from(reactions || [], ({reactionKey, partyIds}) => {
        const ids = Array.from(partyIds)
        return {
            key: reactionKey,
            count: ids.length,
            isMine: !!me && ids.includes(me),
            names: ids.map(id => names[id] || ec.l10n.localize("Someone")).join(", ")
        }
    })
}
;({namesOf, shown})
