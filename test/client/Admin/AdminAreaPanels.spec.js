// The Material shell requests an area's data before it opens the operator's permitted child.
// The parent screen grant alone does not cover its actions transition.
feature("specialist operators can load the tab panels for their delegated screens", {
    expect() {
        const operations = session({user: "admin.operations"})
        operations.get("/apps/Admin/Integrations/actions", {accept: "json"}).status == 200
        operations.get("/apps/Admin/Protocols/actions", {accept: "json"}).status == 200
        const backup = session({user: "admin.backup"})
        backup.get("/apps/Admin/Data/actions", {accept: "json"}).status == 200
    }
})
