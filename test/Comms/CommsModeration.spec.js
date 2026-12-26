// Comms Moderation (screen/Comms/Moderation.xml with Queue and Review, service/ironstone/comms/ModerationServices.xml;
// mr-pass design-forum.md §13.4): an internal list moderator works the forum's review queue for a bound category and
// approves a held first post through the same Mantle decision the public forum uses; an internal user who moderates
// nothing sees a note and the forum refuses the decision; a public account that moderates a public site has no scopes
// here. Authorization stays on for the screens.
// Run: ./moq test mr-boss mr-mantle --spec CommsModeration
const webroot = 'component://webroot/screen/webroot.xml'
const S = 'mantle.public.SiteServices.',
    F = 'mantle.forum.ForumServices.',
    B = 'ironstone.comms.ModerationServices.'
const op = () => ec.user.randomString(32)
const party = {}
let siteId, categoryId, rootId, reviewId, appeals
function sys(work) {
    const old = ec.artifactExecution.disableAuthz()
    try {
        return work()
    } finally {
        if (!old) ec.artifactExecution.enableAuthz()
    }
}
function as(username, work) {
    if (username.startsWith('boss.mod.')) login(username, 'Lantern-quartz-41!')
    else login(username)
    try {
        return work()
    } finally {
        login('john.doe')
    }
}
/* The Comms services as the signed-in user: the forum decides who may by that party, not by artifact authorization,
   which the screens below exercise. */
const boss = (verb, params) => sys(() => call(B + verb, params))
function errorOf(name, params) {
    try {
        sys(() => call(name, params))
    } catch (e) {
        ec.message.clearErrors()
        return String(e.message)
    }
    return null
}
// the Comms menu's items the user is offered (menuData, as the shell reads it)
function commsMenu() {
    const menu = ec.screen.makeTest().rootScreen(webroot).render('menuData/apps/Comms/Inbox', {}, null)
    ec.message.clearErrors()
    const level = JSON.parse(menu.output).find((level) => level.name === 'Comms')
    return level ? level.subscreens.filter((item) => item.menuInclude).map((item) => item.name) : []
}
function render(path, parameters) {
    const str = ec.screen
        .makeTest()
        .rootScreen(webroot)
        .renderMode('qvt')
        .withStaticData()
        .render(
            path,
            Object.assign({ lastStandalone: 'true' }, parameters || {}),
            null,
        )
    const output = String(str.output || '')
    ec.message.clearErrors()
    return {
        errors: str.errorMessages.join(' | '),
        output,
        broken: /Error rendering|Exception in render/.test(output),
    }
}
const run = (name, input) => call(name, { input }).result
const at = Date.now()
spec({
    stepwise: true,
    setupSpec() {
        login('john.doe')
    },
    cleanup() {
        login('john.doe')
    },
})
feature("a public member's first post in a bound category waits in the queue", {
    when() {
        party.owner = ec.user.userAccount.partyId
        siteId = run(S + 'create#Site', {
            name: 'Comms moderation',
            ownerOrganizationId: 'ORG_ZIZI_SERVICES',
            ownerPartyId: party.owner,
        }).siteId
        run(S + 'update#Site', {
            siteId,
            state: 'published',
            expectedRevision: 1,
        })
        categoryId = run(F + 'store#Category', {
            siteId,
            name: 'Help desk',
            operationId: op(),
        }).contactListId
        run(F + 'set#CategoryAccess', {
            siteId,
            contactListId: categoryId,
            visibility: 'public',
            publicationState: 'published',
            expectedRevision: 1,
            confirm: true,
        })
        sys(() => {
            for (const [name, group] of [
                ['ivy', 'BOSS_PROJECT_TEAM'],
                ['pat', null],
                ['max', null],
            ]) {
                party[name] = call('mantle.party.PartyServices.create#Person', {
                    firstName: name,
                    lastName: 'Moderation',
                }).partyId
                call('mantle.party.PartyServices.create#PartyUserAccount', {
                    partyId: party[name],
                    username: 'boss.mod.' + name,
                    emailAddress: name + '.mod@example.test',
                    newPassword: 'Lantern-quartz-41!',
                    newPasswordVerify: 'Lantern-quartz-41!',
                })
                const userId = ec.entity
                    .find('moqui.security.UserAccount')
                    .condition('username', 'boss.mod.' + name)
                    .one().userId
                // an internal user is in BOSS_USERS too, which opens Comms
                for (const userGroupId of group ? ['BOSS_USERS', group] : [])
                    call('create#moqui.security.UserGroupMember', {
                        userGroupId,
                        userId,
                        fromDate: at - 1000,
                    })
                call('create#mantle.public.PublicSiteParty', {
                    siteId,
                    partyId: party[name],
                    statusId: 'PspActive',
                    // Max moderates the public site, as a public account.
                    roleEnumId: name === 'max' ? 'PsroModerator' : 'PsroMember',
                    joinedDate: at,
                    revision: 1,
                })
                call('create#mantle.public.PublicSiteProfile', {
                    siteId,
                    partyId: party[name],
                    handle: name,
                    displayName: name,
                    discoverabilityEnumId: 'PpdMembers',
                    revision: 1,
                })
            }
            // Ivy is an internal list moderator of the bound category; Pat is a plain public member.
            call('create#mantle.marketing.contact.ContactListParty', {
                contactListId: categoryId,
                partyId: party.ivy,
                roleTypeId: 'ListModerator',
                statusId: 'CLPT_ACCEPTED',
                fromDate: at - 1000,
            })
            call('create#mantle.marketing.contact.ContactListParty', {
                contactListId: categoryId,
                partyId: party.pat,
                statusId: 'CLPT_ACCEPTED',
                fromDate: at - 1000,
            })
        })
        const posted = as('boss.mod.pat', () =>
            run(F + 'publish#Post', {
                siteId,
                contactListId: categoryId,
                title: 'First question here',
                // a member's text with {{ }}, which a qvt page (a Vue template) would run as an expression
                body: '<p>How do I reset it? {{7*191}}</p>',
                operationId: op(),
            }),
        )
        rootId = posted.rootCommEventId
        return { posted }
    },
    then({ posted }) {
        posted.state === 'pending'
    },
})
feature(
    'an internal list moderator sees the item in Comms and approves it through the forum',
    {
        when() {
            // a report on Ivy's own post is another's to decide
            const ivys = as('boss.mod.ivy', () =>
                run(F + 'publish#Post', {siteId, contactListId: categoryId, title: 'From the moderator', body: '<p>Hello</p>', operationId: op()}))
            sys(() => ec.entity.find('mantle.forum.ForumPostState').condition('communicationEventId', ivys.postId).updateAll({statusId: 'FpsApproved'}))
            as('boss.mod.pat', () =>
                run('mantle.forum.ModerationServices.flag#Post', {siteId, postId: ivys.postId, reason: 'Rude', operationId: op()}))
            // two more of Pat's, refused and appealed; retention took the text of the second
            appeals = ['Opening hours', 'Lost parcel'].map((title) => {
                sys(() => ec.entity.find('mantle.forum.ForumMemberState').condition({ siteId, partyId: party.pat }).updateAll({ lastPostedDate: null }))
                const {postId} = as('boss.mod.pat', () =>
                    run(F + 'publish#Post', {siteId, contactListId: categoryId, title, body: '<p>Asked twice</p>', operationId: op()}))
                const first = () => sys(() => Array.from(ec.entity.find('mantle.forum.ForumReviewItem').condition({ siteId, targetRecordId: postId }).list()))[0]
                as('boss.mod.ivy', () => boss('decide#Review', {siteId, reviewId: first().forumReviewItemId,
                    expectedRevision: Number(first().revision), decision: 'rejected', reason: 'Asked before'}))
                const appeal = as('boss.mod.pat', () => run('mantle.forum.ModerationServices.appeal#Review',
                    {siteId, reviewId: first().forumReviewItemId, reason: 'It is not', operationId: op()}))
                return { postId, reviewId: appeal.reviewId }
            })
            sys(() => ec.entity.find('mantle.forum.ForumPostState').condition('communicationEventId', appeals[1].postId).updateAll({ textRemovedDate: at }))
            const scopes = as('boss.mod.ivy', () => boss('find#Scopes'))
            const menu = as('boss.mod.ivy', commsMenu)
            const scope = scopes.scopeList[0]?.key
            const queue = as(
                'boss.mod.ivy',
                () => boss('find#Reviews', { scope }).reviewList,
            )
            reviewId = queue.find((r) => r.targetId === rootId)?.reviewId
            const page = as('boss.mod.ivy', () =>
                render('apps/Comms/Moderation/Queue', { scope }),
            )
            as('boss.mod.ivy', () =>
                boss('add#ReviewNote', {siteId, reviewId, noteText: 'Review timestamp check'}),
            )
            const detail = as('boss.mod.ivy', () =>
                render('apps/Comms/Moderation/Review', {
                    siteId,
                    reviewId,
                    scope,
                }),
            )
            const review = as('boss.mod.ivy', () =>
                boss('get#Review', { siteId, reviewId }),
            )
            const dates = as('boss.mod.ivy', () => ({
                queued: ec.l10n.format(new Date(Number(queue.find(row => row.reviewId === reviewId).createdDate)), 'yyyy-MM-dd HH:mm'),
                noted: ec.l10n.format(new Date(Number(review.noteList[0].createdDate)), 'yyyy-MM-dd HH:mm'),
            }))
            as('boss.mod.ivy', () =>
                boss('decide#Review', {
                    siteId,
                    reviewId,
                    expectedRevision: Number(review.review.revision),
                    decision: 'approved',
                    reason: 'Fine first post',
                }),
            )
            const state = sys(
                () =>
                    ec.entity
                        .find('mantle.forum.ForumPostState')
                        .condition('communicationEventId', rootId)
                        .one().statusId,
            )
            const audit = sys(() =>
                Array.from(
                    ec.entity
                        .find('mantle.forum.ForumModerationAction')
                        .condition({ siteId, staffPartyId: party.ivy })
                        .list(),
                ),
            )
            return { ivys, scopes, menu, scope, queue, page, detail, review, dates, state, audit }
        },
        then({ ivys, scopes, menu, scope, queue, page, detail, review, dates, state, audit }) {
            scopes.internal
            menu.includes('Moderation')
            scope === siteId + '|' + categoryId
            queue.some(
                (r) =>
                    r.targetId === rootId && r.title === 'First question here',
            )
            !page.broken && page.output.includes('First question here')
            // an appeal waits in the queue; the item opened is none
            page.output.includes('Approving an appeal shows its post again.')
            !detail.output.includes('Approving the appeal')
            queue.some((r) => r.targetId === ivys.postId && r.ownPost && r.stateText.includes('decides on it'))
            page.output.includes('This is your own post')
            page.output.includes(dates.queued)
            queue.find(row => row.reviewId === reviewId).createdAtText === dates.queued
            Number.isFinite(Number(queue.find(row => row.reviewId === reviewId).createdDate))
            !detail.broken && detail.output.includes('How do I reset it? &#123;&#123;7*191}}') && !detail.output.includes('{{7*191}}')
            detail.output.includes('Review timestamp check')
            detail.output.includes(dates.noted)
            review.noteList[0].createdAtText === dates.noted
            Number.isFinite(Number(review.noteList[0].createdDate))
            review.post.title === 'First question here'
            state === 'FpsApproved'
            audit.length > 0
        },
    },
)
feature('several appeals approved at once show their posts again, and one that cannot come back is named with the reason', {
    when() {
        const out = as('boss.mod.ivy', () => {
            const decided = ec.screen.makeTest().rootScreen(webroot).render('apps/Comms/Moderation/Queue/decideReviews', {
                scope: siteId + '|' + categoryId,
                // and one that is not there
                selectedReviewIds: appeals.map((row) => row.reviewId).concat('NO_REVIEW').join(','),
                decision: 'approved',
                reason: 'Fine',
            }, 'post')
            const said = Array.from(ec.message.messages || []).map(String)
            ec.message.clearAll()
            return { errors: Array.from(decided.errorMessages || []).join(' | '), said }
        })
        const statusOf = (row) => sys(() => ec.entity.find('mantle.forum.ForumPostState').condition('communicationEventId', row.postId).one().statusId)
        return { ...out, states: appeals.map(statusOf) }
    },
    then({ errors, said, states }) {
        errors === ''
        said.some((text) => text.includes('1 decided, 2 not changed'))
        said.some((text) => text.startsWith('NO_REVIEW: '))
        said.some((text) => text.startsWith('Lost parcel: ') && text.includes('Retention removed'))
        !said.some((text) => text.includes('Opening hours'))
        states == ['FpsApproved', 'FpsRejected']
    },
})
feature(
    'an internal user who moderates nothing, and a public moderator, have no Comms moderation',
    {
        when() {
            const joe = as('joe.developer', () => boss('find#Scopes'))
            const joePage = as('joe.developer', () =>
                render('apps/Comms/Moderation/Queue', {}),
            )
            const joeDecides = as('joe.developer', () =>
                errorOf(B + 'decide#Review', {
                    siteId,
                    reviewId,
                    expectedRevision: 1,
                    decision: 'rejected',
                    reason: 'No',
                }),
            )
            const max = as('boss.mod.max', () => boss('find#Scopes'))
            const joeMenu = as('joe.developer', commsMenu)
            return { joe, joePage, joeDecides, max, joeMenu }
        },
        then({ joe, joePage, joeDecides, max, joeMenu }) {
            joe.internal && joe.scopeList.length === 0
            // the menu offers Moderation only to a moderator (the Inbox is there for everyone)
            joeMenu.includes('Inbox') && !joeMenu.includes('Moderation')
            joePage.output.includes('You moderate no forum site or category')
            joeDecides != null
            !max.internal && max.scopeList.length === 0
        },
    },
)
