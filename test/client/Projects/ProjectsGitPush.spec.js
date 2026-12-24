// Pushes over HTTP, as git makes them, to the server with its rules (mr-mantle service/mantle/work/WorkCommits.js): whose a merge is when
// another's push runs its events first, a merger who may not sign in by then, one commit in two repositories at once, and a message
// made to be slow to read. ProjectsClientFixtures makes the repositories, the people and the items. What each rule does is
// WorkGit's (mr-mantle, a server spec), which orders the events; here their order is the server's, and what is asked holds in any.
const password = "Lantern-quartz-41!"
const [ANN, BEA] = ["cgp.ann", "cgp.bea"]

// ---- what a push sends ----
const text = value => Array.from(unescape(encodeURIComponent(value)), char => char.charCodeAt(0))
const hexBytes = hex => hex.match(/../g).map(pair => parseInt(pair, 16))
function sha1(bytes) {
    const rotate = (value, by) => ((value << by) | (value >>> (32 - by))) >>> 0
    const data = bytes.concat([0x80])
    while (data.length % 64 !== 56) data.push(0)
    const bits = bytes.length * 8
    for (const shift of [32, 24, 16, 8, 0]) if (shift < 32) data.push(Math.floor(bits / 2 ** shift) & 255)
    // the length is of eight bytes, and none here takes more than four
    data.splice(data.length - 4, 0, 0, 0, 0, 0)
    const state = [0x67452301, 0xefcdab89, 0x98badcfe, 0x10325476, 0xc3d2e1f0]
    for (let at = 0; at < data.length; at += 64) {
        const words = Array.from({length: 16}, (_, i) => ((data[at + i * 4] << 24) | (data[at + i * 4 + 1] << 16) | (data[at + i * 4 + 2] << 8) | data[at + i * 4 + 3]) >>> 0)
        for (let i = 16; i < 80; i++) words.push(rotate(words[i - 3] ^ words[i - 8] ^ words[i - 14] ^ words[i - 16], 1))
        let [a, b, c, d, e] = state
        words.forEach((word, i) => {
            const [f, k] =
                i < 20 ? [(b & c) | (~b & d), 0x5a827999] : i < 40 ? [b ^ c ^ d, 0x6ed9eba1] : i < 60 ? [(b & c) | (b & d) | (c & d), 0x8f1bbcdc] : [b ^ c ^ d, 0xca62c1d6]
            const next = (rotate(a, 5) + (f >>> 0) + e + k + word) >>> 0
            ;[a, b, c, d, e] = [next, a, rotate(b, 30), c, d]
        })
        ;[a, b, c, d, e].forEach((value, i) => (state[i] = (state[i] + value) >>> 0))
    }
    return state.map(value => value.toString(16).padStart(8, "0")).join("")
}
function base64(bytes) {
    const digits = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/"
    let out = ""
    for (let at = 0; at < bytes.length; at += 3) {
        const [one, two, three] = [bytes[at], bytes[at + 1], bytes[at + 2]]
        out += digits[one >> 2] + digits[((one & 3) << 4) | ((two ?? 0) >> 4)]
        out += (two == null ? "=" : digits[((two & 15) << 2) | ((three ?? 0) >> 6)]) + (three == null ? "=" : digits[three & 63])
    }
    return out
}
// zlib with nothing compressed
function stored(bytes) {
    const out = [0x78, 0x01]
    for (let at = 0; at === 0 || at < bytes.length; at += 65535) {
        const part = bytes.slice(at, at + 65535)
        out.push(at + 65535 >= bytes.length ? 1 : 0, part.length & 255, part.length >> 8, ~part.length & 255, (~part.length >> 8) & 255)
        for (const byte of part) out.push(byte)
    }
    let [low, high] = [1, 0]
    for (const byte of bytes) {
        low = (low + byte) % 65521
        high = (high + low) % 65521
    }
    return out.concat([high >> 8, high & 255, low >> 8, low & 255])
}
// A commit on what is there already, with no file of its own: {id, bytes}.
let clock = Math.floor(Date.now() / 1000)
function commit(who, parents, message) {
    const person = `${who} <${who}@test.com> ${++clock} +0000`
    const bytes = text(`tree ${tree}\n${parents.map(id => `parent ${id}\n`).join("")}author ${person}\ncommitter ${person}\n\n${message}`)
    return {id: sha1(text(`commit ${bytes.length}\0`).concat(bytes)), bytes}
}
function pack(commits) {
    let bytes = text("PACK").concat([0, 0, 0, 2], [24, 16, 8, 0].map(shift => (commits.length >> shift) & 255))
    for (const {bytes: body} of commits) {
        let size = body.length >> 4
        const head = [(1 << 4) | (body.length & 15)]
        for (; size > 0; size >>= 7) {
            head[head.length - 1] |= 128
            head.push(size & 127)
        }
        bytes = bytes.concat(head, stored(body))
    }
    return bytes.concat(hexBytes(sha1(bytes)))
}
const NONE = "0".repeat(40)
const pushBody = (branch, from, commits) => {
    const line = `${from || NONE} ${commits[commits.length - 1].id} refs/heads/${branch}\0report-status`
    return base64(text((line.length + 4).toString(16).padStart(4, "0") + line + "0000").concat(pack(commits)))
}
const pushTo = repository => `/git/${repository}.git/git-receive-pack`
const options = (who, body) => ({basic: [who, password], base64: body, headers: {"Content-Type": "application/x-git-receive-pack-request"}, timeout: 60})
function push(who, repository, branch, from, commits) {
    const answer = session().post(pushTo(repository), options(who, pushBody(branch, from, commits)))
    if (!answer.ok || !answer.text.includes(`ok refs/heads/${branch}`)) throw new Error(`${who} did not push ${branch}: ${answer.status} ${answer.text.slice(0, 300)}`)
}

// ---- what the server has ----
let john = null
let tree = null
const rows = (entity, params) => {
    const found = john.get(`/rest/e1/${entity}`, {params: {pageSize: 200, ...params}, accept: "json"}).json()
    return Array.isArray(found) ? found : found ? [found] : []
}
const head = (repository, branch = "main") => {
    const refs = session().get(`/git/${repository}.git/info/refs`, {params: {service: "git-upload-pack"}, basic: [BEA, password]}).text
    return new RegExp(`([0-9a-f]{40}) refs/heads/${branch}\\b`).exec(refs)?.[1]
}
const settled = () =>
    waitUntil(() => !["recording", "pending", "running"].some(ecaStatus => ["cgpa", "cgpb"].some(repositoryId => rows("moqui.resource.GitUpdate", {repositoryId, ecaStatus}).length)), {timeout: 40})
const item = name => rows("mantle.work.effort.WorkEffort", {workEffortName: "CGP " + name})[0]
const statusOf = name => item(name).statusId
const userIdOf = username => rows("moqui.security.UserAccount", {username})[0].userId
const mergeRequest = title => rows("moqui.resource.GitMergeRequest", {repositoryId: "cgpa", title})[0]
// a push of Bea's with much to go through, and right after it Ann's of a merge of a branch
function busyThenMerge(branch) {
    const from = head("cgpa")
    const busy = []
    for (let i = 0; i < 80; i++) busy.push(commit(BEA, [busy[i - 1]?.id || from], `Small ${i}`))
    const last = busy[busy.length - 1].id
    push(BEA, "cgpa", "main", from, busy)
    push(ANN, "cgpa", "main", last, [commit(ANN, [last, head("cgpa", branch)], `Merge ${branch}`)])
}

spec({
    timeout: 60,
    setupSpec() {
        john = session()
        john.login("john.doe")
        const blob = hexBytes(sha1(text("blob 2\0a\n")))
        const files = text("100644 a.txt\0").concat(blob)
        tree = sha1(text(`tree ${files.length}\0`).concat(files))
    }
})

feature("one commit pushed to two repositories at once logs its time once", {
    when() {
        const {workEffortId} = item("timed")
        const rounds = 4
        for (let round = 0; round < rounds; round++) {
            const body = pushBody("timed" + round, null, [commit(ANN, [], `${workEffortId} @1h round ${round}`)])
            const {results, errors} = parallel(
                2,
                (index, {paths, ask}) => http.post(paths[index], ask).text.includes("ok refs/heads/"),
                {paths: ["cgpa", "cgpb"].map(pushTo), ask: options(ANN, body)}
            )
            if (!results.every(Boolean)) throw new Error("Not pushed: " + errors)
        }
        settled()
        return {rounds, comments: rows("mantle.work.time.TimeEntry", {workEffortId}).map(row => row.comments.split("@")[1]).sort()}
    },
    then({rounds, comments}) {
        comments == Array.from({length: rounds}, (_, round) => `1h round ${round}`)
    }
})

feature("a message made to be slow to read holds up nothing", {
    when() {
        const {workEffortId} = item("slow")
        push(ANN, "cgpa", "slow", null, [commit(ANN, [], `Slow ${workEffortId}${"-".repeat(200000)}b`)])
        const started = Date.now()
        settled()
        return {seconds: (Date.now() - started) / 1000, failed: rows("moqui.resource.GitUpdate", {repositoryId: "cgpa", ecaStatus: "failed"}).length}
    },
    then({seconds, failed}) {
        failed == 0
        seconds < 10
    }
})

feature("a merge is of who pushed it, whoever's push runs its events first, and of nobody who may not sign in by then", {
    when() {
        const ann = userIdOf(ANN)
        const account = transition => {
            const answer = john.post("/apps/system/Security/UserAccount/UserAccountDetail/" + transition, {form: {userId: ann}, accept: "json"})
            const {disabled} = rows("moqui.security.UserAccount", {username: ANN})[0]
            if ((disabled === "Y") !== (transition === "disableUserAccount")) throw new Error(`${transition}: ${answer.status} ${answer.text.slice(0, 200)}`)
        }
        busyThenMerge("raced")
        settled()
        const raced = [mergeRequest("Closes raced"), statusOf("raced")]
        busyThenMerge("absent")
        account("disableUserAccount")
        settled()
        account("enableUserAccount")
        const absent = [mergeRequest("Closes absent"), statusOf("absent")]
        // and one that Bea wrote and merges, who may change the item
        const from = head("cgpa")
        push(BEA, "cgpa", "main", from, [commit(BEA, [from, head("cgpa", "own")], "Merge own")])
        settled()
        const own = [mergeRequest("Closes own"), statusOf("own")]
        return {ann, bea: userIdOf(BEA), said: [raced, absent, own].map(([{statusId, mergedByUserId}, status]) => [statusId, mergedByUserId, status])}
    },
    then({ann, bea, said}) {
        said[0] == ["GmrMerged", ann, "WeInProgress"]
        said[1] == ["GmrMerged", ann, "WeInProgress"]
        said[2] == ["GmrMerged", bea, "WeComplete"]
    }
})
