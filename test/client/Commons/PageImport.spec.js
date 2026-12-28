// A document that cannot be made a page (screen/Commons/PageImport.xml): the browser is told the import's own reason and nothing
// else, with the status of a refusal. PagesTui has the form, and the framework's WikiCapture the import.
// Run: ./moq test-client mr-boss --serve --spec PageImport
feature("a document that cannot be made a page is refused with its reason", {
    when() {
        const refused = session({user: "john.doe"}).post("/apps/Commons/PageImport/importPage", {
            multipart: {documentFile: {fileName: "Broken.docx", text: "not a zip"}},
            accept: "json"
        })
        return {status: refused.status, errors: refused.json().errors}
    },
    then({status, errors}) {
        status == 400
        errors == "The file could not be read. It may be damaged."
    }
})
