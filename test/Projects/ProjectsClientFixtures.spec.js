// The data of the client spec ProjectsGitPush (test/client/Projects), set on the --serve server before it: two repositories, both of the
// projects CGPA and CGPB, whose commits log time; Ann, who works on CGPA alone, and Bea, who works on both; and what john.doe reads and
// changes over REST for the spec.
// Run: ./moq test mr-boss --spec ProjectsClientFixtures
const password = "Lantern-quartz-41!"

feature("the projects, their repositories and the two people who push are there", {
    when() {
        login("john.doe")
        ec.artifactExecution.disableAuthz()
        try {
            const projects = ["CGPA", "CGPB"]
            for (const workEffortId of projects) call("mantle.work.ProjectServices.create#Project", { workEffortId, workEffortName: workEffortId, vendorPartyId: "ORG_ZIZI_SERVICES" })
            const repositories = projects.map((workEffortId) => call("mantle.work.GitServices.create#ProjectRepository", { workEffortId, repositoryKind: "db" }).repositoryId)
            call("mantle.work.GitServices.add#ProjectRepository", { workEffortId: "CGPB", repositoryId: repositories[0] })
            call("mantle.work.GitServices.add#ProjectRepository", { workEffortId: "CGPA", repositoryId: repositories[1] })
            for (const repositoryId of repositories) call("org.moqui.git.GitServices.commit#GitFiles", { repositoryId, message: "First", fileMap: { "a.txt": "a\n" } })
            for (const [name, of] of [["ann", ["CGPA"]], ["bea", projects]]) {
                const { partyId } = call("mantle.party.PartyServices.create#Account", { firstName: name, lastName: "Push", emailAddress: `cgp.${name}@test.com`, username: `cgp.${name}`,
                    newPassword: password, newPasswordVerify: password, loginAfterCreate: false })
                for (const workEffortId of of) call("create#mantle.work.effort.WorkEffortParty", { workEffortId, partyId, roleTypeId: "Programmer", fromDate: ec.user.nowTimestamp })
            }
            const task = (rootWorkEffortId, workEffortName) => call("mantle.work.TaskServices.create#Task", { rootWorkEffortId, workEffortName, statusId: "WeInProgress", estimatedWorkTime: 99 })
            // merge requests, each for an item of the project that Ann does not work on: hers, and Bea's own
            const items = ["raced", "absent", "own"].map((name) => [name, task("CGPB", "CGP " + name).workEffortId])
            for (const [name, item] of items) {
                login(name === "own" ? "cgp.bea" : "cgp.ann", password)
                ec.artifactExecution.disableAuthz()
                call("org.moqui.git.GitServices.commit#GitFiles", { repositoryId: "cgpa", message: name, fileMap: { [name + ".txt"]: name + "\n" }, newBranch: name })
                call("org.moqui.git.GitReviewServices.create#MergeRequest", { repositoryId: "cgpa", sourceRef: name, targetRef: "main", title: "Closes " + name, description: "Closes " + item })
            }
            login("john.doe")
            ec.artifactExecution.disableAuthz()
            for (const name of ["timed", "slow"]) task("CGPA", "CGP " + name)
            call("mantle.work.ProjectPolicyServices.store#ProjectSetting", { organizationPartyId: "ORG_ZIZI_SERVICES", settingTypeId: "ProjConventions", setting: { keywordComplete: "Y", commitTime: "Y" } })
            call("create#moqui.security.ArtifactGroup", { artifactGroupId: "CGP_REST", description: "Client spec ProjectsGitPush" })
            for (const artifactName of ["mantle.work.effort.WorkEffort", "mantle.work.time.TimeEntry", "moqui.resource.GitUpdate", "moqui.resource.GitMergeRequest", "moqui.security.UserAccount"])
                call("create#moqui.security.ArtifactGroupMember", { artifactGroupId: "CGP_REST", artifactName, artifactTypeEnumId: "AT_ENTITY", inheritAuthz: "Y" })
            call("create#moqui.security.ArtifactAuthz", { artifactAuthzId: "CGP_REST", userGroupId: "ADMIN", artifactGroupId: "CGP_REST", authzTypeEnumId: "AUTHZT_ALWAYS", authzActionEnumId: "AUTHZA_ALL" })
            return { made: repositories.join(" ") }
        } finally { ec.artifactExecution.enableAuthz() }
    },
    then({ made }) {
        made == "cgpa cgpb"
    },
})
