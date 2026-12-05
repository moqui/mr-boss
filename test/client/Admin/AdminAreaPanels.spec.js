// The Material shell requests an area's data (its implicit actions transition) before it opens the operator's permitted child.
// ADM-UI-001: that request was refused for an operator granted the parent screen without inheritance, and the data granted the
// actions transitions as a workaround; the framework now decides the implicit actions transition by view of its screen, so the
// grants are gone. The configuration administrator's Operations (Topics, BOSS_ADM_OPERATIONS_TOPICS) had the same defect and
// no workaround.
feature("specialist operators can load the tab panels for their delegated screens", {
    expect() {
        const operations = session({user: "admin.operations"})
        operations.get("/apps/Admin/Integrations/actions", {accept: "json"}).status == 200
        operations.get("/apps/Admin/Protocols/actions", {accept: "json"}).status == 200
        const backup = session({user: "admin.backup"})
        backup.get("/apps/Admin/Data/actions", {accept: "json"}).status == 200
        const configure = session({user: "admin.configure"})
        configure.get("/apps/Admin/Operations/actions", {accept: "json"}).status == 200
    }
})
