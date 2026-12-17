# Recordings of the calendar task

`calendar/<task>-1.jsonl` is what `moqui test mr-boss --agents --replay runtime/components/addon/mr-boss/test/agent/replay`
plays, for the task of `../calendar.agent.js`. **The model replies are hand-authored, not recorded from a model.** The `tool`
lines are what the tools answered when the replies were played on a `moqui test` database; a replay notes a difference as
drift. How to record a task with a model is in mr-moqui's `docs/Build-Test.md`, "Agent evaluation".
