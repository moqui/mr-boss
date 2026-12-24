// Client access is Projects' access model (impl-projects.md P10a, P10b; design-projects.md §1.1, §4 ProjectCode, §7 Code, §15
// Client access and Chatter for client users): a client contact who signs in (sheldon.acme of Acme on ACME; gob.bluth of Bluth
// Corp on BLUTH, both in BOSS_PROJECT_CLIENT, which holds Mantle's PROJECT_CLIENT and the framework's EXTERNAL_USER;
// data/demo/42Users.xml), with authorization on.
// Here: they read, read only, the repositories their project shares.
// Run: ./moq test mr-boss --spec ProjectsClientCode
const { SHELDON, GOB, SHELDON_ID, GOB_ID, JOHN_ID, REPO, leaksOf, render, hit, sys, as, service, one, menuLevels } =
    ec.resource.script("component://mr-boss/test/Projects/ProjectsAccessLib.js")
const CODE = "ironstone.projects.CodeServices."
const BRANCH = "cc-theme"
const made = {}
// what the client must never see of the code: the team's review, CI and internal items, and the other repositories
const CODE_SECRETS = ["ZQX-REVIEW-NOTE", "ZQX-LINE-COMMENT", "ZQX-CI-NOTE", "ci.internal.example", "Single sign-on with their directory",
    "IronStone Projects, the app", "Expand and collapse rows", "Bluth banana stand site", "ssh://"]

spec({
    stepwise: false,
    setupSpec() {
        login("john.doe")
    },
})

// the Code fixture: a branch cc-theme in acme-portal with a commit, a merge request of it linked to ACME-1 (shared) and ACME-3 (Work
// group), a reviewer's note, a line comment, and a check with a description and a link, all with ZQX sentinels; ACME shares its
// repositories (WstShareRepositories Y). Taken out after.
function settle() {
    const started = Date.now()
    while (Date.now() - started < 20000) {
        const busy = sys(() => ec.entity.find("moqui.resource.GitUpdate").condition("repositoryId", "in", ["iron", REPO]).condition("ecaStatus", "in", ["pending", "running"]).count())
        if (busy == 0) return
        sys(() => call("org.moqui.git.GitServices.process#PendingGitUpdates", {}))
    }
}
function share(projectId, on) {
    sys(() => {
        ec.entity.find("mantle.work.effort.WorkEffortSetting").condition({ workEffortId: projectId, settingTypeEnumId: "WstShareRepositories" }).deleteAll()
        if (on) ec.service.sync().name("create#mantle.work.effort.WorkEffortSetting").parameters({ workEffortId: projectId,
            settingTypeEnumId: "WstShareRepositories", settingValue: "Y" }).call()
    })
}
// what a client's write could change of the repository, to compare before and after
const codeState = () => sys(() => ({
    refs: Array.from(call("org.moqui.git.GitServices.get#GitRefs", { repositoryId: REPO }).refList).map((ref) => ref.refName + "@" + ref.commitId).sort().join(","),
    mr: (() => { const mr = ec.entity.find("moqui.resource.GitMergeRequest").condition("mergeRequestId", made.mrId).one()
        return [mr.statusId, mr.title, mr.description, mr.targetRef].join("|") })(),
    reviewers: Array.from(ec.entity.find("moqui.resource.GitMergeRequestReviewer").condition("mergeRequestId", made.mrId).list()).map((row) => row.userId + ":" + row.statusId).sort().join(","),
    comments: ec.entity.find("mantle.party.communication.CommunicationEventRecord").condition({ recordEntityName: "moqui.resource.GitMergeRequest", recordId: made.mrId }).count()
        + ec.entity.find("mantle.party.communication.CommunicationEvent").condition("fromPartyId", SHELDON_ID).count(),
    mrItems: Array.from(ec.entity.find("mantle.work.effort.WorkEffortGitMergeRequest").condition("mergeRequestId", made.mrId).list()).map((row) => row.workEffortId).sort().join(","),
    commitItems: ec.entity.find("mantle.work.effort.WorkEffortGitCommit").condition("repositoryId", REPO).count(),
    refLinks: ec.entity.find("mantle.work.effort.WorkEffortGitRef").condition("repositoryId", REPO).condition("thruDate", "is-null", null).count(),
    projectRepos: ec.entity.find("mantle.work.effort.WorkEffortGitRepository").condition("repositoryId", REPO).conditionDate("fromDate", "thruDate", null).count(),
    repositories: ec.entity.find("moqui.resource.GitRepository").count(),
}))
// the Code services a client's screens call, as the current user with authorization off (a service is authorized by the screen
// calling it): what the service decides itself for a client (PROJECT_CLIENT)
const codeServices = (repositoryId, projectId) => sys(() => ({
    access: service(CODE + "get#RepositoryAccess", { repositoryId }),
    projectCode: service(CODE + "get#ProjectCode", { workEffortId: projectId }).code || {},
    mergeRequests: service(CODE + "find#MergeRequests", { list: "all", repositoryId }).rowList || [],
}))
// the view right of a repository, which the Code screens' renders and transitions check (the services above leave it to them)
const gitAuthz = (userId, repositoryId) => sys(() => service("mantle.work.GitServices.check#GitRepositoryAuthz", { userId, authzActionEnumId: "AUTHZA_VIEW",
    artifactTypeEnumId: "AT_GIT_REPOSITORY", artifactName: repositoryId }).authzTypeEnumId)

feature("shared repositories: a client reads its project's, read only and without the team's review; never an internal one, another client's or one unshared", {
    requires: ["git"],
    given() {
        login("john.doe")
        sys(() => ec.entity.find("moqui.resource.GitUpdate").condition("repositoryId", "in", ["iron", REPO]).condition("ecaStatus", "running").updateAll({ ecaStatus: "pending" }))
        settle()
        sys(() => {
            made.shareBefore = Array.from(ec.entity.find("mantle.work.effort.WorkEffortSetting").condition({ settingTypeEnumId: "WstShareRepositories" })
                .condition("workEffortId", "in", ["ACME", "BLUTH"]).list()).map((row) => row.getMap())
            call("org.moqui.git.GitServices.create#GitRef", { repositoryId: REPO, refName: BRANCH, refType: "branch" })
            call("org.moqui.git.GitServices.update#GitRepository", { repositoryId: REPO, branch: BRANCH })
            try {
                made.commitId = call("org.moqui.git.GitServices.commit#GitFiles", { repositoryId: REPO, message: "The portal's colors for ACME-1",
                    fileMap: { "src/theme.css": ":root { --brand: #b40000; }\n" } }).commitId
            } finally { call("org.moqui.git.GitServices.update#GitRepository", { repositoryId: REPO, branch: "main" }) }
        })
        settle()
        sys(() => {
            made.mrId = call("org.moqui.git.GitReviewServices.create#MergeRequest", { repositoryId: REPO, sourceRef: BRANCH, targetRef: "main",
                title: "CC portal colors", description: "The brand colors of the portal." }).mergeRequestId
            for (const workEffortId of ["ACME-1", "ACME-3"]) {
                if (!ec.entity.find("mantle.work.effort.WorkEffortGitMergeRequest").condition({ mergeRequestId: made.mrId, workEffortId }).count())
                    ec.service.sync().name("create#mantle.work.effort.WorkEffortGitMergeRequest").parameters({ mergeRequestId: made.mrId, workEffortId,
                        linkSourceEnumId: "WglsExplicit", completeOnMerge: "N" }).call()
            }
            ec.service.sync().name("create#moqui.resource.GitMergeRequestReviewer").parameters({ mergeRequestId: made.mrId, userId: JOHN_ID,
                statusId: "GmrrChangesRequested", requestedDate: ec.user.nowTimestamp, reviewedDate: ec.user.nowTimestamp, reviewNote: "ZQX-REVIEW-NOTE: not this red" }).call()
            made.commentId = call("mantle.work.GitServices.create#ReviewComment", { mergeRequestId: made.mrId, body: "ZQX-LINE-COMMENT: the margin is thin here",
                path: "src/theme.css", newLine: 1, lineText: ":root { --brand: #b40000; }" }).communicationEventId
            call("org.moqui.git.GitServices.create#GitCommitStatus", { repositoryId: REPO, commitId: made.commitId, state: "failure", context: "ci/build",
                description: "ZQX-CI-NOTE: the staging password expired", target_url: "https://ci.internal.example/run/9" })
        })
        ec.message.clearErrors()
        share("ACME", true)
    },
    when() {
        const ironMr = sys(() => ec.entity.find("moqui.resource.GitMergeRequest").condition({ repositoryId: "iron", mergeRequestNum: 1 }).one()?.mergeRequestId)
        const tabsOf = (found) => (Array.isArray(found.json) ? found.json : []).flatMap((one) => one.name === "RepositoryDetail" ? (one.subscreens || []).map((item) => item.name) : [])
        const mr = { mergeRequestId: made.mrId }
        const sheldon = as(SHELDON, () => ({
            tabs: tabsOf(hit("../menuData/apps/Projects/Code/RepositoryDetail", { repositoryId: REPO })),
            codeMenu: menuLevels(hit("../menuData/apps/Projects/Code")).Code || [],
            raw: hit("Projects/Code/RepositoryDetail/Files/raw", { repositoryId: REPO, ref: "main", path: "README.md", download: "Y" }),
            commits: render("Code/RepositoryDetail/Commits", { repositoryId: REPO }),
            changes: hit("Projects/Code/MergeRequestDetail/Changes/changes", mr),
            chatter: hit("Projects/Chatter/timeline", { recordEntity: "moqui.resource.GitMergeRequest", recordId: made.mrId }).output
                + hit("Projects/Chatter/chatterData", { recordEntity: "moqui.resource.GitMergeRequest", recordId: made.mrId }).output,
            code: codeServices(REPO, "ACME"),
            detail: sys(() => service(CODE + "get#MergeRequestDetail", mr).detail || {}),
            threads: sys(() => service("mantle.work.GitServices.get#ReviewThreads", mr).threadList || []),
            commit: sys(() => service(CODE + "get#CommitDetail", { repositoryId: REPO, commitId: made.commitId })),
            // refused: an internal repository, Compare (its render's status), the activity, compare and palette services
            authz: gitAuthz(SHELDON_ID, REPO),
            iron: { raw: hit("Projects/Code/RepositoryDetail/Files/raw", { repositoryId: "iron", ref: "main", path: "README.md" }).status,
                changes: hit("Projects/Code/MergeRequestDetail/Changes/changes", { mergeRequestId: ironMr }).json?.changes ?? null,
                authz: gitAuthz(SHELDON_ID, "iron") },
            compare: render("Code/Compare", { repositoryId: REPO, head: BRANCH }).refused,
            activity: sys(() => service(CODE + "get#RepositoryActivity", { repositoryId: REPO })),
            compareService: sys(() => service(CODE + "get#CompareInfo", { repositoryId: REPO, head: BRANCH })),
            palette: sys(() => service(CODE + "search#CodePalette", { text: "acme" }).resultList || []),
        }))
        // Bluth's own project shares its repositories: still nothing of Acme's
        share("BLUTH", true)
        const gob = as(GOB, () => ({ authz: gitAuthz(GOB_ID, REPO), raw: hit("Projects/Code/RepositoryDetail/Files/raw", { repositoryId: REPO, ref: "main", path: "README.md" }).status }))
        share("BLUTH", false)
        // ACME stops sharing: the client reads nothing of its code
        share("ACME", false)
        const off = as(SHELDON, () => ({ authz: gitAuthz(SHELDON_ID, REPO), raw: hit("Projects/Code/RepositoryDetail/Files/raw", { repositoryId: REPO, ref: "main", path: "README.md" }).status,
            changes: hit("Projects/Code/MergeRequestDetail/Changes/changes", mr).json?.changes ?? null }))
        share("ACME", true)
        // the writes of the Code screens, one of each, and IronStone's own service: refused, the repository unchanged
        const before = codeState()
        const p = { repositoryId: REPO }
        const writes = as(SHELDON, () => [
            ["Branches/createBranch", hit("Projects/Code/RepositoryDetail/Branches/createBranch", Object.assign({ refName: "cc-client" }, p), "post")],
            ["Tags/createTag", hit("Projects/Code/RepositoryDetail/Tags/createTag", Object.assign({ refName: "cc-client-tag" }, p), "post")],
            ["CommitDetail/linkItem", hit("Projects/Code/CommitDetail/linkItem", Object.assign({ commitId: made.commitId, workEffortId: "ACME-1" }, p), "post")],
            ["Repositories/createRepository", hit("Projects/Code/Repositories/createRepository", { workEffortId: "ACME", repositoryId: "cc-client-repo" }, "post")],
            ["ProjectCode/linkRepository", hit("Projects/Projects/ProjectDetail/Code/linkRepository", { workEffortId: "ACME", repositoryId: REPO }, "post")],
            ["MergeRequestDetail/mergeMergeRequest", hit("Projects/Code/MergeRequestDetail/mergeMergeRequest", Object.assign({ mergeMethodEnumId: "GmmMerge" }, mr), "post")],
            ["Overview/mergeMergeRequest", hit("Projects/Code/MergeRequestDetail/Overview/mergeMergeRequest", Object.assign({ mergeMethodEnumId: "GmmMerge" }, mr), "post")],
            ["Changes/comment", hit("Projects/Code/MergeRequestDetail/Changes/comment", Object.assign({ body: "cc client comment", path: "src/theme.css", newLine: "1" }, mr), "post")],
            ["comment#MergeRequest", { errors: sys(() => service(CODE + "comment#MergeRequest", Object.assign({ body: "cc boss" }, mr))._errors) }],
        ].filter(([name, out]) => !(out.refused || (out.errors && out.errors.length) || (out.json && Object.keys(out.json).length == 0)
            || /not authorized|not available|may not|not found/i.test(out.output || ""))).map(([name]) => name))
        const after = codeState()
        const comment = sys(() => ec.entity.find("mantle.party.communication.CommunicationEvent").condition("communicationEventId", made.commentId).one()?.statusId)
        // the team: the Activity and Settings tabs, the reviewers, threads, checks and Chatter
        const john = as("john.doe", () => ({
            tabs: tabsOf(hit("../menuData/apps/Projects/Code/RepositoryDetail", { repositoryId: REPO })),
            changes: hit("Projects/Code/MergeRequestDetail/Changes/changes", mr).json?.changes || {},
            chatter: hit("Projects/Chatter/timeline", { recordEntity: "moqui.resource.GitMergeRequest", recordId: made.mrId }).output,
            code: codeServices(REPO, "ACME"),
            commit: sys(() => JSON.stringify(service(CODE + "get#CommitDetail", { repositoryId: REPO, commitId: made.commitId }).statusList || [])),
        }))
        return { ironMr, sheldon, gob, off, writes, same: JSON.stringify(after) == JSON.stringify(before), comment, john }
    },
    then({ ironMr, sheldon, gob, off, writes, same, comment, john }) {
        // the client: the repository read only, its tabs and menu without the internal ones, its files, its commits with the shared item
        sheldon.tabs.includes("Files")
        sheldon.tabs.includes("Commits")
        sheldon.tabs.includes("MergeRequests")
        !sheldon.tabs.includes("Activity")
        !sheldon.tabs.includes("Settings")
        sheldon.codeMenu.includes("Repositories")
        sheldon.codeMenu.includes("MergeRequests")
        !sheldon.codeMenu.includes("GitAccess")
        sheldon.authz == "AUTHZT_ALLOW"
        sheldon.code.access.canView
        !sheldon.code.access.canCreate
        !sheldon.code.access.canUpdate
        !sheldon.code.access.canDelete
        !sheldon.code.access.isAdmin
        sheldon.code.access.sshUrl == null
        sheldon.code.access.repository.remoteUrl == null
        sheldon.code.projectCode.repositoryList?.map((repo) => repo.repositoryId)?.includes(REPO)
        JSON.stringify(sheldon.code.projectCode).includes("CC portal colors")
        sheldon.raw.status == 200
        sheldon.raw.output.includes("Acme customer portal")
        sheldon.commits.status == 200
        !sheldon.commits.broken
        sheldon.commits.output.includes("The portal skeleton for ACME-1")
        sheldon.commits.output.includes("workEffortId=ACME-1")
        !sheldon.commits.output.includes("workEffortId=ACME-3")
        // a merge request: no reviewers, comments, checks, threads, action or Chatter; only the shared item
        sheldon.code.mergeRequests.length == 1
        sheldon.code.mergeRequests[0].reviewerList == []
        sheldon.code.mergeRequests[0].commentCount == 0
        sheldon.code.mergeRequests[0].itemList.map((item) => item.workEffortId) == ["ACME-1"]
        sheldon.detail.reviewerList == []
        sheldon.detail.checkList == []
        sheldon.detail.primaryAction == null
        !sheldon.detail.canEdit
        !sheldon.detail.canReview
        sheldon.detail.threadCounts.total == 0
        sheldon.detail.itemList.map((item) => item.workEffortId) == ["ACME-1"]
        sheldon.threads == []
        sheldon.changes.json.changes.fileList.map((file) => file.path) == ["src/theme.css"]
        sheldon.changes.json.changes.threadList == []
        !sheldon.changes.json.changes.canComment
        !sheldon.changes.json.changes.canReview
        sheldon.commit.statusList == []
        sheldon.commit.itemList?.map((item) => item.workEffortId) == ["ACME-1"]
        leaksOf(JSON.stringify([sheldon.code, sheldon.detail, sheldon.commit]) + sheldon.changes.output + sheldon.chatter + sheldon.commits.output, CODE_SECRETS) == []
        !sheldon.chatter.includes("ZQX")
        // refused: the internal repository, Compare, Activity, the compare and palette services
        ironMr != null
        sheldon.iron.raw == 404
        sheldon.iron.changes == null
        sheldon.iron.authz == "AUTHZT_NONE"
        sheldon.compare
        sheldon.activity._errors != ""
        !sheldon.activity.updateList?.length
        sheldon.compareService._errors != ""
        sheldon.palette == []
        // another client, its own project sharing: nothing of Acme's
        gob.authz == "AUTHZT_NONE"
        gob.raw == 404
        // sharing off: nothing
        off.authz == "AUTHZT_NONE"
        off.raw == 404
        off.changes == null
        // the writes: each refused, nothing changed
        writes == []
        same
        comment == "CeSent"
        // the team keeps all of it
        john.tabs.includes("Activity")
        john.tabs.includes("Settings")
        john.changes.threadList.length == 1
        john.changes.canComment
        john.chatter.includes("ZQX-LINE-COMMENT")
        john.code.access.canView
        john.code.mergeRequests[0].reviewerList.length == 1
        john.code.mergeRequests[0].commentCount >= 1
        john.code.mergeRequests[0].itemList.map((item) => item.workEffortId).sort() == ["ACME-1", "ACME-3"]
        john.commit.includes("ZQX-CI-NOTE")
    },
    cleanup() {
        sys(() => {
            if (made.commentId) {
                for (const entityName of ["mantle.party.communication.CommunicationEventGitAnchor", "mantle.party.communication.CommunicationEventRecord",
                        "mantle.party.communication.CommunicationEvent"])
                    ec.entity.find(entityName).condition("communicationEventId", made.commentId).deleteAll()
            }
            if (made.mrId) {
                for (const entityName of ["mantle.work.effort.WorkEffortGitMergeRequest", "moqui.resource.GitMergeRequestReviewer", "moqui.resource.GitMergeRequest"])
                    ec.entity.find(entityName).condition("mergeRequestId", made.mrId).deleteAll()
            }
            if (made.commitId) {
                ec.entity.find("moqui.resource.GitCommitStatus").condition({ repositoryId: REPO, commitId: made.commitId }).deleteAll()
                ec.entity.find("mantle.work.effort.WorkEffortGitCommit").condition({ repositoryId: REPO, commitId: made.commitId }).deleteAll()
            }
            ec.entity.find("mantle.work.effort.WorkEffortGitRef").condition({ repositoryId: REPO, refName: "refs/heads/" + BRANCH }).deleteAll()
            ec.service.sync().name("org.moqui.git.GitServices.delete#GitRef").parameters({ repositoryId: REPO, refName: BRANCH, refType: "branch" }).call()
            ec.message.clearErrors()
            ec.entity.find("mantle.work.effort.WorkEffortSetting").condition({ settingTypeEnumId: "WstShareRepositories" }).condition("workEffortId", "in", ["ACME", "BLUTH"]).deleteAll()
            for (const row of made.shareBefore || []) ec.service.sync().name("create#mantle.work.effort.WorkEffortSetting").parameters(row).call()
        })
        settle()
    },
})
