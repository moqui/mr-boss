// Client access is Projects' access model (impl-projects.md P10a, P10b; design-projects.md §1.1, §4 ProjectCode, §7 Code, §15
// Client access and Chatter for client users): a client contact who signs in (sheldon.acme of Acme on ACME; gob.bluth of Bluth
// Corp on BLUTH, both in BOSS_PROJECT_CLIENT, which holds Mantle's PROJECT_CLIENT and the framework's EXTERNAL_USER;
// data/demo/42Users.xml), with authorization on.
// Here: they reach no record chat room, records drive, internal presence or agent, nor a file of the team's on their own request
// or a milestone; and internal users keep what they had: Commons and Comms are AUTHZT_ALLOW for BOSS_USERS (not ALWAYS), so the
// client group's deny reaches; an account in no group but ALL_USERS (a public account) opens neither
// (impl-drawers-commons.md R29).
// Run: ./moq test mr-boss --spec ProjectsClientRooms
const { SHELDON, GOB, SHELDON_ID, GOB_ID, JOHN_ID, ACME_SECRETS, leaksOf, render, hit, sys, as, asOff, service, refusedHit, one, menuLevels, internalRecords } =
    ec.resource.script("component://mr-boss/test/Projects/ProjectsAccessLib.js")
const CHAT = "org.moqui.chat.ChatServices"
const FILES = "org.moqui.resource.FileServices"
const ROOM_SECRET = "ZQX-ROOM-SECRET"
const DRIVE_FILE = "work/ACME-1/zqx/drive-secret.txt"
const made = {}
const level = (roomId) => Number(service(`${CHAT}.get#RoomAccess`, { chatRoomId: roomId }).level || 0)
const setTypes = (type) => sys(() => {
    for (const id of ["BOSS_COMMONS_USERS", "BOSS_COMMS_USERS"]) {
        const row = ec.entity.find("moqui.security.ArtifactAuthz").condition("artifactAuthzId", id).one()
        row.authzTypeEnumId = type
        row.update()
    }
})

spec({
    stepwise: false,
    setupSpec() {
        login("john.doe")
        Object.assign(made, internalRecords.make())
        sys(() => {
            // Public and internal files on the same visible request: record visibility is not file audience.
            for (const [suffix, contentTypeEnumId] of [["PUBLIC", "RqCntUserDefined"], ["INTERNAL", "RqCntInternal"], ["UNTYPED", null]]) {
                const requestContentId = "BOSS_TEST_CLIENT_FILE_" + suffix
                const contentLocation = "dbresource://mantle/content/request/BOSS_DEMO_PREQ_ACME1/content_BOSS_TEST_CLIENT_FILE_" + suffix + "/test.txt"
                ec.resource.getLocationReference(contentLocation).putText("ZQX-REQUEST-FILE-" + suffix)
                call("create#mantle.record.RecordContent", { recordEntityName: "mantle.request.Request", recordContentId: requestContentId, recordId: "BOSS_DEMO_PREQ_ACME1", contentTypeEnumId,
                    contentLocation, contentHash: ec.resource.digest(contentLocation), userId: JOHN_ID })
            }
            // a user in no group but ALL_USERS
            if (!ec.entity.find("moqui.security.UserAccount").condition("userId", "BOSS_TEST_ALLUSERS").one())
                ec.service.sync().name("create#moqui.security.UserAccount").parameters({ userId: "BOSS_TEST_ALLUSERS", username: "boss.test.allusers",
                    userFullName: "Bob Acme", partyId: "ORG_ACME_BA", currentPassword: "16ac58bbfa332c1c55bd98b53e60720bfa90d394", passwordHashType: "SHA" }).call()
            // the record rooms of a work item shared with Acme (ACME-1) and of one shared with Bluth (BLUTH-1), with a member row of
            // each client as one made before P10b (or by a path that did not ask), and a public room the clients are not in
            for (const [key, recordId, userId] of [["acmeRoom", "ACME-1", SHELDON_ID], ["bluthRoom", "BLUTH-1", GOB_ID]]) {
                made[key] = ec.service.sync().name(`${CHAT}.create#Room`).parameters({ roomTypeEnumId: "CrtRecord",
                    recordEntityName: "mantle.work.effort.WorkEffort", recordId }).call().chatRoomId
                if (!ec.entity.find("moqui.chat.ChatRoomMember").condition("chatRoomId", made[key]).condition("userId", userId).one()) {
                    const chatActorId = ec.service.sync().name(`${CHAT}.get#LocalActors`).parameter("userIdList", [userId]).call().actorMap[userId]
                    ec.service.sync().name("create#moqui.chat.ChatRoomMember").parameters({ chatRoomId: made[key], chatActorId, userId, roleEnumId: "CmrMember",
                        joinedDate: ec.user.nowTimestamp, lastReadEventSeq: 0, notificationLevelEnumId: "CnlAll", isPinned: "N", isMuted: "N" }).call()
                }
            }
            made.publicRoom = ec.service.sync().name(`${CHAT}.create#Room`).parameters({ roomTypeEnumId: "CrtPublic", roomName: "ZQX Lobby" }).call().chatRoomId
            // a file in the records drive's folder of ACME-1, which Acme's client sees as a work item
            ec.resource.getLocationReference(`dbresource://mantle/content/${DRIVE_FILE}`).putText("ZQX-DRIVE-SECRET")
            // the agent permission granted to the client group: the framework must withhold it
            if (!ec.entity.find("moqui.security.UserGroupPermission").condition("userGroupId", "BOSS_PROJECT_CLIENT").condition("userPermissionId", "AgentUse").one()) {
                ec.service.sync().name("create#moqui.security.UserGroupPermission").parameters({ userGroupId: "BOSS_PROJECT_CLIENT",
                    userPermissionId: "AgentUse", fromDate: 0 }).call()
                made.agentGrant = true
            }
        })
        // john.doe's message in each room, mentioning the client
        for (const [roomId, clientId] of [[made.acmeRoom, SHELDON_ID], [made.bluthRoom, GOB_ID]]) {
            sys(() => ec.service.sync().name(`${CHAT}.send#Message`).parameters({ chatRoomId: roomId,
                body: `<p>${ROOM_SECRET}: the margin is thin, <span data-mention-id="${clientId}">@client</span></p>` }).call())
            ec.message.clearErrors()
        }
    },
    cleanupSpec() {
        setTypes("AUTHZT_ALLOW")
        internalRecords.remove()
        sys(() => {
            for (const suffix of ["PUBLIC", "INTERNAL", "UNTYPED"]) {
                ec.entity.find("mantle.record.RecordContent").condition("recordContentId", "BOSS_TEST_CLIENT_FILE_" + suffix).deleteAll()
                ec.resource.getLocationReference("dbresource://mantle/content/request/BOSS_DEMO_PREQ_ACME1/content_BOSS_TEST_CLIENT_FILE_" + suffix + "/test.txt").delete()
            }
            ec.entity.find("moqui.security.UserAccount").condition("userId", "BOSS_TEST_ALLUSERS").deleteAll()
            if (made.agentGrant) ec.entity.find("moqui.security.UserGroupPermission").condition("userGroupId", "BOSS_PROJECT_CLIENT")
                .condition("userPermissionId", "AgentUse").deleteAll()
            for (const userId of [SHELDON_ID, GOB_ID]) ec.entity.find("moqui.chat.ChatRoomMember").condition("userId", userId)
                .condition("chatRoomId", "in", [made.acmeRoom, made.bluthRoom].filter((id) => id)).deleteAll()
            try { ec.resource.getLocationReference(`dbresource://mantle/content/${DRIVE_FILE}`).delete() } catch (err) { /* gone */ }
        })
    },
})

feature("internal users are unchanged by client access: Commons and Comms as under ALWAYS, the team's menus, denies, items, rooms and drive; an ALL_USERS-only account is refused both roots", {
    when() {
        const types = sys(() => ["BOSS_COMMONS_USERS", "BOSS_COMMS_USERS", "BOSS_COMMONS_CLIENT", "BOSS_COMMS_CLIENT"].map((id) =>
            ec.entity.find("moqui.security.ArtifactAuthz").condition("artifactAuthzId", id).one()?.authzTypeEnumId))
        // a project manager and a team member: the menu data of the apps' main screens (each level lists the subscreens the user
        // may open) are the same with the records as ALWAYS (put back for the comparison) and as ALLOW
        const USERS = ["john.doe", "joe.developer"]
        const MAIN = ["Commons", "Comms", "Commons/Home", "Commons/Tasks", "Commons/Contacts", "Commons/Calendar", "Commons/Knowledge", "Commons/Notes",
            "Commons/Files", "Commons/Settings", "Comms/Home", "Comms/Inbox", "Comms/Chat", "Comms/Settings"]
        const fingerprint = () => MAIN.map((path) => {
            const found = hit("../menuData/apps/" + path)
            return `${path} ${found.status} ${JSON.stringify((Array.isArray(found.json) ? found.json : []).map((one) => one.name + ":" + (one.subscreens || []).map((item) => item.name).join(",")))}`
        })
        setTypes("AUTHZT_ALWAYS")
        const always = USERS.map((user) => as(user, fingerprint))
        setTypes("AUTHZT_ALLOW")
        const allow = USERS.map((user) => as(user, fingerprint))
        // a user in no group but ALL_USERS, as a PASS public account is: neither root, nor any screen under them
        const allUsers = as("boss.test.allusers", fingerprint)
        const problems = []
        USERS.forEach((user, index) => allow[index].forEach((line, at) => {
            if (line !== always[index][at]) problems.push(`${user}: ALWAYS ${always[index][at]} / ALLOW ${line}`)
            if (!/^\S+ 200 /.test(line)) problems.push(`${user} refused: ${line}`)
        }))
        // the Projects menus, and the team's denies
        const john = as("john.doe", () => menuLevels(hit("../menuData/apps/Projects/WorkItems")))
        const joe = as("joe.developer", () => ({ menu: menuLevels(hit("../menuData/apps/Projects/WorkItems")), settings: hit("../menuData/apps/Projects/Settings").status,
            // no client filter reaches the team: Joe sees the Work group item (ACME-3) the client does not, and IronStone's own project
            vis: sys(() => service("mantle.work.ProjectServices.get#VisibleProjectInfo")),
            workGroupItem: hit("Projects/Chatter/chatterData", { recordEntity: "mantle.work.effort.WorkEffort", recordId: "ACME-3" }).json?.visible }))
        // the record rooms and the records drive: John reads the room of his item and lists it, Joe reads it without joining
        const johnChat = asOff("john.doe", () => {
            const timeline = service(`${CHAT}.get#Timeline`, { chatRoomId: made.acmeRoom })
            return { level: level(made.acmeRoom), errors: timeline._errors, read: JSON.stringify(timeline.eventList || []).includes(ROOM_SECRET),
                listed: Array.from(service(`${CHAT}.find#Rooms`, {}).roomList || []).map((room) => room.chatRoomId).includes(made.acmeRoom),
                chatter: Array.from(service("mantle.party.CommunicationServices.get#RecordTimeline", { recordEntityName: "mantle.work.effort.WorkEffort",
                    recordId: "ACME-1", kinds: "chat" }).entryList || []).filter((entry) => entry.kind === "chat").length,
                recordVisible: service(`${CHAT}.check#RecordVisible`, { recordEntityName: "mantle.work.effort.WorkEffort", recordId: "ACME-1" }).recordVisible }
        })
        const joeChat = asOff("joe.developer", () => ({ record: level(made.acmeRoom), lobby: level(made.publicRoom) }))
        const johnDrive = as("john.doe", () => {
            const info = service(`${FILES}.get#ResourceInfo`, { driveId: "BOSS_RECORDS", path: DRIVE_FILE })
            return { drives: Array.from(service(`${FILES}.get#UserDrives`, {}).driveList || []).map((drive) => drive.driveId), errors: info._errors,
                name: info.resource ? info.resource.name : null, agentUse: ec.user.hasPermission("AgentUse") }
        })
        return { types, problems, allUsers, john, joe, johnChat, joeChat, johnDrive }
    },
    then({ types, problems, allUsers, john, joe, johnChat, joeChat, johnDrive }) {
        types == ["AUTHZT_ALLOW", "AUTHZT_ALLOW", "AUTHZT_DENY", "AUTHZT_DENY"]
        problems.join("\n") == ""
        allUsers.length == 14
        allUsers.filter((line) => /^\S+ 200 /.test(line)).join("\n") == ""
        john.Projects == ["Home", "Projects", "WorkItems", "Requests", "Code", "Time", "Resources", "Billing", "Reports", "Settings"]
        john.WorkItems == ["Backlog", "Timeline", "Import"]
        joe.menu.Projects == ["Home", "Projects", "WorkItems", "Requests", "Code", "Time", "Resources", "Reports"]
        joe.menu.WorkItems == ["Backlog", "Timeline"]
        joe.settings == 403
        joe.vis.isClient == false
        joe.vis.itemVisibilityIds == null
        joe.vis.visibleProjectIds.includes("IRON")
        joe.workGroupItem === true
        johnChat.level >= 2
        johnChat.errors == ""
        johnChat.read
        johnChat.listed
        johnChat.chatter > 0
        johnChat.recordVisible === true
        joeChat.record >= 1
        joeChat.lobby == 1
        johnDrive.drives.includes("BOSS_RECORDS")
        johnDrive.errors == ""
        johnDrive.name == "drive-secret.txt"
        johnDrive.agentUse === true
    },
})

feature("a client's request files exclude internal and unclassified content from lists and direct downloads", {
    when() {
        const parameters = { recordEntity: "mantle.request.Request", recordId: "BOSS_DEMO_PREQ_ACME1" }
        const download = suffix => hit("Projects/RecordFiles/download", Object.assign({}, parameters,
            { contentKey: JSON.stringify({ recordContentId: "BOSS_TEST_CLIENT_FILE_" + suffix }) }))
        const client = as(SHELDON, () => ({ list: hit("Projects/RecordFiles/filesData", parameters),
            publicFile: download("PUBLIC"), internalFile: download("INTERNAL"), untypedFile: download("UNTYPED") }))
        const staff = as("john.doe", () => ({ list: hit("Projects/RecordFiles/filesData", parameters),
            internalFile: download("INTERNAL"), untypedFile: download("UNTYPED") }))
        const other = as(GOB, () => ({ list: hit("Projects/RecordFiles/filesData", parameters), publicFile: download("PUBLIC") }))
        const direct = asOff(SHELDON, () => service("ironstone.shared.RecordFilesServices.get#RecordFiles",
            { recordEntityName: "mantle.request.Request", recordId: parameters.recordId }))
        const drive = asOff(SHELDON, () => service("ironstone.shared.RecordFilesServices.check#RecordDrivePath",
            { recordEntityName: "mantle.request.Request", recordId: parameters.recordId,
                drivePath: "request/" + parameters.recordId + "/private.txt" }))
        return { client, staff, other, direct, drive }
    },
    then({ client, staff, other, direct, drive }) {
        client.list.json.visible
        client.list.json.fileList.length == 1
        client.list.json.fileCount == 1
        client.list.json.fileList[0].contentTypeEnumId == "RqCntUserDefined"
        client.list.json.fileList[0].typeLabel == "User Defined"
        client.publicFile.output == "ZQX-REQUEST-FILE-PUBLIC"
        !client.internalFile.output.includes("ZQX-REQUEST-FILE-INTERNAL")
        refusedHit(client.internalFile)
        !client.untypedFile.output.includes("ZQX-REQUEST-FILE-UNTYPED")
        refusedHit(client.untypedFile)
        drive._errors.includes("not available")
        staff.list.json.fileList.length == 3
        staff.internalFile.output == "ZQX-REQUEST-FILE-INTERNAL"
        staff.untypedFile.output == "ZQX-REQUEST-FILE-UNTYPED"
        !other.list.json.visible
        refusedHit(other.publicFile)
        direct.fileList.length == 1
        direct.fileCount == 1
        direct.typeOptions.length == 0
        direct.extraList.length == 0
        direct.recordsDriveId == null
        !direct.fileList[0].canRemove
    },
})

feature("a client's chat and drive: Chatter without notes, no record room, records drive, internal presence or agent", {
    when() {
        const sheldon = as(SHELDON, () => ({
            // Chatter: the message to the client, never the note, its attachment, or a following of the team
            timeline: hit("Projects/Chatter/timeline", { recordEntity: "mantle.work.effort.WorkEffort", recordId: "ACME-1" }),
            notesOnly: hit("Projects/Chatter/timeline", { recordEntity: "mantle.work.effort.WorkEffort", recordId: "ACME-1", kinds: "notes" }),
            project: hit("Projects/Chatter/timeline", { recordEntity: "mantle.work.effort.WorkEffort", recordId: "ACME" }),
            request: hit("Projects/Chatter/timeline", { recordEntity: "mantle.request.Request", recordId: "BOSS_DEMO_PREQ_ACME1" }),
            data: hit("Projects/Chatter/chatterData", { recordEntity: "mantle.work.effort.WorkEffort", recordId: "ACME-1" }),
            attachment: hit("Projects/Chatter/attachment", { recordEntity: "mantle.work.effort.WorkEffort", recordId: "ACME-1", communicationEventContentId: made.attachmentId }),
            tui: render("Chatter", { recordEntity: "mantle.work.effort.WorkEffort", recordId: "ACME-1" }, "tui"),
            // record files: those of its request, not of a work item, a project, another client's request or a party
            files: [["mantle.request.Request", "BOSS_DEMO_PREQ_ACME1"], ["mantle.work.effort.WorkEffort", "ACME-1"], ["mantle.work.effort.WorkEffort", "ACME"],
                ["mantle.request.Request", "BOSS_DEMO_PREQ_IRON1"], ["mantle.party.Party", "ORG_ACME"]].map(([recordEntity, recordId]) =>
                hit("Projects/RecordFiles/filesData", { recordEntity, recordId }).json?.visible === true),
            // the records drive: none among its drives (the WebDAV and SFTP home), no level, list, file, upload, download or version
            drives: Array.from(service(`${FILES}.get#UserDrives`, {}).driveList || []).map((drive) => drive.driveId),
            levels: [null, "", "work", "work/ACME-1", DRIVE_FILE].map((path) => Number(service(`${FILES}.get#DriveAccess`,
                path == null ? { driveId: "BOSS_RECORDS" } : { driveId: "BOSS_RECORDS", path }).level || 0)),
            listed: service(`${FILES}.list#Folder`, { driveId: "BOSS_RECORDS", path: "work/ACME-1/zqx" }),
            info: service(`${FILES}.get#ResourceInfo`, { driveId: "BOSS_RECORDS", path: DRIVE_FILE }),
            upload: service(`${FILES}.upload#Resource`, { driveId: "BOSS_RECORDS", path: "work/ACME-1/zqx", fileList: [uploadedFile("client.txt", "from the client")] }),
            driveFile: service("ironstone.shared.RecordFilesServices.get#RecordDriveFile", { recordEntityName: "mantle.work.effort.WorkEffort", recordId: "ACME-1", drivePath: DRIVE_FILE }),
            versions: (service("ironstone.shared.RecordFilesServices.get#RecordFileVersions", { recordEntityName: "mantle.work.effort.WorkEffort",
                recordId: "ACME-1", drivePath: DRIVE_FILE }).versionList || []).length,
            download: hit("Projects/RecordFiles/driveDownload", { recordEntity: "mantle.work.effort.WorkEffort", recordId: "ACME-1", drivePath: DRIVE_FILE }),
            agentUse: ec.user.hasPermission("AgentUse"),
            a2a: ec.user.hasPermission("A2aServerUse"),
        }))
        // record rooms: none reached, its own shared item's nor another client's, as a member neither, with authorization on (every
        // chat service refused: they are authorized through the Comms screens) or off (as the webroot chat transitions call them: not found)
        const rooms = []
        for (const [mode, run] of [["on", as], ["off", asOff]]) run(SHELDON, () => {
            const refusal = mode === "on" ? "not authorized" : "not found"
            for (const roomId of [made.acmeRoom, made.bluthRoom, made.publicRoom]) {
                const timeline = service(`${CHAT}.get#Timeline`, { chatRoomId: roomId })
                if (level(roomId) !== 0) rooms.push(`${mode} ${roomId}: level`)
                if (JSON.stringify(timeline.eventList || []).includes(ROOM_SECRET)) rooms.push(`${mode} ${roomId}: read`)
                if (!timeline._errors.includes(refusal)) rooms.push(`${mode} ${roomId}: timeline ${timeline._errors}`)
                if (mode === "off") {
                    if (!service(`${CHAT}.send#Message`, { chatRoomId: roomId, body: "<p>hello</p>" })._errors.includes(refusal)) rooms.push(`${roomId}: sent`)
                    if (!service(`${CHAT}.add#Member`, { chatRoomId: roomId })._errors.includes(refusal)) rooms.push(`${roomId}: joined`)
                    if (service(`${CHAT}.signal#Typing`, { chatRoomId: roomId, typing: true })._errors === "") rooms.push(`${roomId}: typing taken`)
                }
            }
            if (service(`${CHAT}.get#Room`, { recordEntityName: "mantle.work.effort.WorkEffort", recordId: "ACME-1" }).room != null) rooms.push(`${mode}: got its item's room`)
            if (service(`${CHAT}.create#Room`, { roomTypeEnumId: "CrtRecord", recordEntityName: "mantle.work.effort.WorkEffort", recordId: "ACME-1" }).chatRoomId != null)
                rooms.push(`${mode}: made or joined its item's room`)
            // and none in its room list, counts, search or Chatter timeline
            const listed = Array.from(service(`${CHAT}.find#Rooms`, { includeJoinable: true }).roomList || []).map((room) => room.chatRoomId)
                .concat(Object.keys(service(`${CHAT}.get#UnreadCounts`, {}).roomCounts || {}))
            for (const roomId of [made.acmeRoom, made.bluthRoom, made.publicRoom]) if (listed.includes(roomId)) rooms.push(`${mode} ${roomId}: listed or counted`)
            if (JSON.stringify(service(`${CHAT}.search#ChatEvents`, { searchText: ROOM_SECRET }).eventList || []).includes(ROOM_SECRET)) rooms.push(`${mode}: search found the room's message`)
            if (Array.from(service("mantle.party.CommunicationServices.get#RecordTimeline", { recordEntityName: "mantle.work.effort.WorkEffort", recordId: "ACME-1",
                kinds: "chat" }).entryList || []).some((entry) => entry.kind === "chat")) rooms.push(`${mode}: Chatter showed a chat entry`)
        })
        // Mantle's get#RecordLinkInfo applies the client rule with authorization disabled too; the framework's check answers false
        // for a client though Mantle shows it its shared item
        const linkInfo = asOff(SHELDON, () => ({
            visible: [["mantle.work.effort.WorkEffort", "ACME-1"], ["mantle.work.effort.WorkEffort", "ACME-3"], ["mantle.work.effort.WorkEffort", "BLUTH-1"],
                ["mantle.work.effort.WorkEffort", "BLUTH"], ["mantle.party.Party", "ORG_ZIZI_SERVICES"]].map(([recordEntityName, recordId]) =>
                service("mantle.party.CommunicationServices.get#RecordLinkInfo", { recordEntityName, recordId, checkOnly: true }).recordVisible === true),
            framework: service(`${CHAT}.check#RecordVisible`, { recordEntityName: "mantle.work.effort.WorkEffort", recordId: "ACME-1" }).recordVisible,
        }))
        // nobody adds a client to a record room, and a mention of a client in one counts for nothing
        const added = asOff("john.doe", () => [service(`${CHAT}.add#Member`, { chatRoomId: made.acmeRoom, userId: GOB_ID })._errors,
            service(`${CHAT}.create#Room`, { roomTypeEnumId: "CrtRecord", recordEntityName: "mantle.work.effort.WorkEffort", recordId: "ACME-2", memberUserIdList: [SHELDON_ID] })._errors])
        const mentions = sys(() => {
            let notified = ec.entity.find("moqui.chat.ChatEventMention").condition("chatRoomId", "in", [made.acmeRoom, made.bluthRoom])
                .condition("userId", "in", [SHELDON_ID, GOB_ID]).count()
            for (const message of ec.entity.find("moqui.security.user.NotificationMessage").condition("topic", "ChatMention").list())
                notified += ec.entity.find("moqui.security.user.NotificationMessageUser").condition("notificationMessageId", message.notificationMessageId)
                    .condition("userId", "in", [SHELDON_ID, GOB_ID]).count()
            return notified
        })
        // notices: a client following a work item is told of a message for it, never of a note or a mention in one
        const notices = sys(() => {
            ec.service.sync().name("create#mantle.record.RecordFollower").parameters({ recordEntityName: "mantle.work.effort.WorkEffort",
                recordId: "ACME-1", userId: SHELDON_ID, notifyMessages: "Y", notifyNotes: "Y", notifyActivities: "Y", notifyChanges: "Y" }).call()
            try {
                const notify = (parameters) => Array.from(service("mantle.party.CommunicationServices.notify#RecordFollowers", Object.assign({
                    recordEntityName: "mantle.work.effort.WorkEffort", recordId: "ACME-1" }, parameters)).notifiedUserIds || [])
                return { note: notify({ kind: "notes", communicationEventId: made.notes[0], subject: "ZQX", body: "ZQX-INTERNAL-NOTE" }),
                    message: notify({ kind: "messages", communicationEventId: "BOSS_DEMO_ACME_MSG1", subject: "Customer sign-in", body: "test accounts" }),
                    mention: Array.from(service("mantle.party.CommunicationServices.notify#RecordMention", { recordEntityName: "mantle.work.effort.WorkEffort", recordId: "ACME-1",
                        communicationEventId: made.notes[0], mentionUserIds: [SHELDON_ID, "ORG_ZIZI_JD"], subject: "ZQX", body: "ZQX-INTERNAL-NOTE" }).notifiedUserIds || []) }
            } finally {
                ec.entity.find("mantle.record.RecordFollower").condition({ recordEntityName: "mantle.work.effort.WorkEffort", recordId: "ACME-1", userId: SHELDON_ID }).deleteAll()
            }
        })
        // presence: a client sees only its own, through the webroot chat store and the service; an internal user sees both
        hit("../userStatusHeartbeat", { idleSeconds: "0" }, "post")
        login(SHELDON)
        hit("../userStatusHeartbeat", { idleSeconds: "0" }, "post")
        const store = Object.keys(hit("../userStatuses", { userIds: `${JOHN_ID},${GOB_ID},${SHELDON_ID}` }).json?.statusMap || {})
        const unread = Object.keys(hit("../chatUnread", {}).json?.roomCounts || {})
        // the agent: no Assist drawer
        const assist = hit("../assist/bootstrap", {})
        login("john.doe")
        const presence = { store, service: asOff(SHELDON, () => Object.keys(service(`${CHAT}.get#UserStatuses`, { userIdList: [JOHN_ID, SHELDON_ID] }).statusMap || {})),
            internal: Object.keys(hit("../userStatuses", { userIds: `${JOHN_ID},${SHELDON_ID}` }).json?.statusMap || {}).sort() }
        // and no model call (an internal user's call is not refused as external; it may fail for want of a model in the test conf)
        const summarize = () => {
            let message = ""
            try { ec.llm.summarize("the record's text") } catch (err) { message = String(err && err.message ? err.message : err) }
            ec.message.clearErrors()
            return message
        }
        const model = { client: as(SHELDON, summarize), internal: as("john.doe", summarize) }
        const written = sys(() => ec.resource.getLocationReference("dbresource://mantle/content/work/ACME-1/zqx/client.txt").exists)
        return { sheldon, rooms, linkInfo, added, mentions, notices, unread, presence, assist, model, written }
    },
    then({ sheldon, rooms, linkInfo, added, mentions, notices, unread, presence, assist, model, written }) {
        sheldon.timeline.output.includes("Could you send us two test accounts")
        sheldon.project.output.includes("Sign-in is late by a week")
        leaksOf([sheldon.timeline, sheldon.project, sheldon.request, sheldon.data, sheldon.tui].map((found) => found.output).join("\n"), ACME_SECRETS) == []
        sheldon.notesOnly.json?.entryList == []
        sheldon.data.json?.forClient == true
        sheldon.data.json?.canMessage == true
        !(sheldon.data.json?.followerList?.length > 0)
        !sheldon.attachment.output.includes("ZQX")
        sheldon.attachment.errors.includes("not found") || sheldon.attachment.json?.errors != null
        sheldon.files == [true, false, false, false, false]
        !sheldon.drives.includes("BOSS_RECORDS")
        sheldon.levels == [0, 0, 0, 0, 0]
        !JSON.stringify(sheldon.listed.fileList || []).includes("drive-secret")
        sheldon.listed._errors != ""
        sheldon.info.resource == null
        sheldon.info._errors != ""
        sheldon.upload._errors != ""
        !written
        sheldon.driveFile.location == null
        sheldon.driveFile._errors != ""
        sheldon.versions == 0
        !sheldon.download.output.includes("ZQX-DRIVE-SECRET")
        rooms.join("\n") == ""
        !unread.includes(made.acmeRoom)
        linkInfo.visible == [true, false, false, false, false]
        linkInfo.framework === false
        added.filter((errors) => !errors.includes("may not be in a record room")) == []
        mentions == 0
        !notices.note.includes(SHELDON_ID)
        notices.message.includes(SHELDON_ID)
        !notices.mention.includes(SHELDON_ID)
        notices.mention.includes("ORG_ZIZI_JD")
        presence.store == [SHELDON_ID]
        presence.service == [SHELDON_ID]
        presence.internal == [JOHN_ID, SHELDON_ID].sort()
        // the agent permissions are withheld though the client's group was granted AgentUse
        sheldon.agentUse === false
        sheldon.a2a === false
        assist.status == 403 || assist.status == 401 || /AgentUse/.test(assist.output + assist.errors)
        model.client.includes("not available to this user")
        !model.internal.includes("not available to this user")
    },
})

feature("a client approver downloads from a milestone only the estimate a live approval request to them names, never another file on it (SEC-BOS-96)", {
    when() {
        const file = (suffix, text, workEffortId = "ACME-MS-1") => {
            const location = "dbresource://test/projects-milestone-" + suffix + ".txt"
            sys(() => ec.resource.getLocationReference(location).putText(text))
            return sys(() => ec.service.sync().name("create#mantle.work.effort.WorkEffortContent").parameters({ workEffortId,
                contentLocation: location, contentTypeEnumId: "WectDesign", contentDate: ec.user.nowTimestamp }).call().workEffortContentId)
        }
        const estimate = file("estimate", "ZQX-ESTIMATE the figures to approve")
        const internal = file("internal", "ZQX-MILESTONE-INTERNAL our margin notes")
        // the estimate asked of Sheldon; the internal file named by a cancelled request to him, and by one to another approver
        const cancelled = file("cancelled", "ZQX-MILESTONE-CANCELLED withdrawn")
        // a gate's request is an approval of the one model (kind WakMilestone) with its MilestoneApprovalFact
        const approval = (id, approverPartyId, statusId, workEffortContentId) => sys(() => {
            ec.service.sync().name("create#mantle.approval.Approval").parameters({ approvalId: id, approvalKindEnumId: "WakMilestone",
                recordEntityName: "mantle.work.effort.WorkEffort", recordId: "ACME-MS-1", recordRevision: "gate:" + approverPartyId, statusId,
                requestedDate: ec.user.nowTimestamp }).call()
            ec.service.sync().name("create#mantle.work.effort.MilestoneApprovalFact").parameters({ approvalId: id, workEffortId: "ACME-MS-1",
                approverPartyId, workEffortContentId }).call()
        })
        approval("BOSS_TEST_EST_AP", SHELDON_ID, "ApvPending", estimate)
        approval("BOSS_TEST_EST_AP2", SHELDON_ID, "ApvSuperseded", cancelled)
        approval("BOSS_TEST_EST_AP3", JOHN_ID, "ApvPending", internal)
        try {
            const get = (workEffortContentId) => hit("Projects/Projects/MilestoneDetail/estimateFile", { workEffortId: "ACME-MS-1", workEffortContentId })
            // one who manages money opens any file of the milestone, and not one filed on other work through it
            const elsewhere = file("elsewhere", "ZQX-ELSEWHERE another project's file", "HIRE")
            const money = { own: get(internal), elsewhere: get(elsewhere) }
            return { money, ...as(SHELDON, () => ({ named: get(estimate), other: get(internal), withdrawn: get(cancelled) })) }
        } finally {
            sys(() => {
                const ids = ["BOSS_TEST_EST_AP", "BOSS_TEST_EST_AP2", "BOSS_TEST_EST_AP3"]
                ec.entity.find("mantle.work.effort.MilestoneApprovalFact").condition("approvalId", "in", ids).deleteAll()
                ec.entity.find("mantle.approval.Approval").condition("approvalId", "in", ids).deleteAll()
            })
        }
    },
    then({ money, named, other, withdrawn }) {
        money.own.output.includes("ZQX-MILESTONE-INTERNAL")
        !money.elsewhere.output.includes("ZQX-ELSEWHERE")
        named.output.includes("ZQX-ESTIMATE")
        !other.output.includes("ZQX-MILESTONE-INTERNAL")
        other.output.includes("The file is not available")
        !withdrawn.output.includes("ZQX-MILESTONE-CANCELLED")
    },
})
