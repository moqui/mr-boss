// A bookmarked Marketing route redirects both the Material shell's screen request and a normal page request.
feature("the former newsletter and segment bookmarks open their current screens", {
    when() {
        const admin = session({user: "marketing.admin"})
        return {
            newsletters: admin.get("/apps/Marketing/Newsletters.qvt"),
            segments: admin.get("/apps/Marketing/Segments.qvt"),
            newslettersHtml: admin.get("/apps/Marketing/Newsletters"),
            segmentsHtml: admin.get("/apps/Marketing/Segments")
        }
    },
    then({newsletters, segments, newslettersHtml, segmentsHtml}) {
        newsletters.status == 205 && newsletters.header("X-Redirect-To") == "/apps/Marketing/Sends/Sends"
        segments.status == 205 && segments.header("X-Redirect-To") == "/apps/Marketing/Audiences/Segments"
        newslettersHtml.status == 302 && newslettersHtml.location == "/apps/Marketing/Sends/Sends"
        segmentsHtml.status == 302 && segmentsHtml.location == "/apps/Marketing/Audiences/Segments"
    }
})
