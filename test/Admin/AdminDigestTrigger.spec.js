// The demo's seeded trigger (data/demo/90AgentDigest.xml; mr-moqui plans/archive/Big-Reviews1.md B-15): a weekly digest an
// administrator copies, which can do nothing by itself. It is paused with no job made for it, a firing of it is skipped, it
// runs as the administrator and not as anyone else, and its agent reads only: no write of any tool is offered to it, so
// what needs doing is a proposal in its digest for a person to act on.
// Run: ./moq test mr-boss --spec AdminDigestTrigger
spec({
    setupSpec() {
        login("john.doe")
    }
})

feature("the seeded digest trigger is paused, has no job, is skipped when fired, and its agent reads only", {
    when() {
        const wasDisabled = ec.artifactExecution.disableAuthz()
        try {
            const trigger = ec.entity.find("moqui.agent.AgentTrigger").condition("triggerId", "BOSS_DIGEST_WEEKLY").one()
            const agent = ec.entity.find("moqui.agent.AgentDefinition").condition("agentId", "boss-digest").one()
            const rules = Array.from(ec.entity.find("moqui.agent.AgentToolPolicy").condition("agentId", "boss-digest").list())
            const jobs = ec.entity
                .find("moqui.service.job.ServiceJob")
                .condition("jobName", "agent_trigger_BOSS_DIGEST_WEEKLY")
                .count()
            const fired =
                ec.service
                    .sync()
                    .name("org.moqui.agent.AgentTriggerServices.fire#AgentTrigger")
                    .parameters({triggerId: "BOSS_DIGEST_WEEKLY", cause: "manual"})
                    .call() || {}
            ec.message.clearErrors()
            return {trigger, agent, rules, jobs, fired}
        } finally {
            if (!wasDisabled) ec.artifactExecution.enableAuthz()
        }
    },
    then({trigger, agent, rules, jobs, fired}) {
        trigger.paused == "Y" && trigger.approvalHold == "Y" && trigger.runAsUserId == "EX_JOHN_DOE"
        trigger.maxRunsPerDay == 1 && trigger.failureLimit == 3
        jobs == 0
        !fired.runId && String(fired.skipped || "").includes("paused")
        agent.surfaces == "job" && !agent.runAsUserId && !agent.chatUserId
        rules.length == 1 && rules[0].toolPattern == "*" && rules[0].classificationEnumId == "AgclRead"
        rules[0].approvalModeEnumId != "AgamPolicy"
    }
})
