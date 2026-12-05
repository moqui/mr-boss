// The fields a TaskDetail edit form can replace. Unrelated task activity need not invalidate an open editor.
function revision(task) {
    const due = task.estimatedCompletionDate
    return ec.user.singleUseCodeHash(JSON.stringify([
        task.workEffortName ?? null, task.purposeEnumId ?? null, task.description ?? null,
        String(task.priority ?? ""), String(due?.getTime?.() ?? due ?? ""),
    ]))
}

;({revision})
