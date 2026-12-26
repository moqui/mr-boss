## Lists, segments, consent and suppressions

Audiences decides who a send may reach. A list is a topic people subscribe to; a segment finds people; consent and
suppressions decide whether a message may go to a person's address. A send goes to someone only when all three agree:
an accepted membership of its topic list, an evidenced consent for the purpose, and an address that is not suppressed.
The area is for audience managers; authors and dispatchers open only Audience preview, with addresses masked.

### Lists

**Lists** shows your organizations' lists by type (Marketing, Newsletter, Announcement), active or archived. **New
list** subscribes no one, its creator included. **Import** and **Merge** open the import and merge screens.

A list's Subscription policy says whether it is offered on a published page, its purpose, and whether each person
confirms each request or staff may accept with evidence. A new policy ends the one in effect, which stays in the
history. **Edit list** in More sets whether its members are contacted once (the first send released to it uses it up).
**Archive** takes no new members or sends; its history and unsubscribe links stay.

Templates binds the list's own messages. With a **Subscribe notification** each person who joins is told once, with a
link to leave again where the site has email preferences; with an **Unsubscribe notification** each who leaves is told
once. With none chosen, nothing is sent. A notice never goes to a suppressed address, and an unsubscribe takes effect at
once whatever becomes of its notice. A template must be a published message template of the organization; one that
cannot be sent says why.

Members are Pending, Subscribed or Unsubscribed. **Add members** files a subscription request for each contact chosen,
with the evidence: where it came from (staff, form, import or checkout), its date and its text. What follows is the
policy's to say:

- **The person confirms each request** (also a list with no policy): each gets the list's confirmation message and is
  subscribed once they confirm on the page its link opens. Staff accept nobody, by hand, by an import, by a merge or
  from a contact's record. Who was accepted before stays so.
- **Staff may accept with evidence**: nobody is asked. Each request stays pending until a consent editor accepts it with
  the evidence.

The confirmation message is the policy's **Confirmation message**. It also needs a ready sending profile for
transactional email and a published site with the Marketing app, where the person confirms. A list that lacks one says so
in its policy box and where people are added: they stay pending and get nothing. A list of phone numbers has no
confirmation message, so there only the second choice brings in the people whom staff add.

The link works for seven days, and an address gets at most three confirmation messages a day, those of the public page
included. Who left the list or withdrew its purpose before, and who has a suppressed address, is not asked, whatever the
evidence: they come back only by signing up themselves. A request is refused when the person withdrew after the
evidence's date.

A member's page shows the membership, the requests, with whether the person was asked and until when their link works, and
the consent history. **Ask to confirm** sends the message once more to one who waits, also one added before the list had
a message. **Confirm with evidence** is there where staff may accept, and **Withdraw** takes effect at once.

### Import and merge

**Import members** reads a CSV or vCard file into one list: **1. File and evidence**, **2. Columns and evidence**, **3.
Preview**, then **Apply**. Choosing a list is not consent: give the evidence for the whole file or the column that
gives each row's, with its original date. A row matches an existing contact by address only. Each row is applied on
its own, so a bad row stops no other; **Retry failed rows** and **Download error rows** follow. Import needs audience
import access; the file is kept 30 days and the row outcomes after it.

On a list where each person confirms, an import cannot accept its rows. The people are asked after it: the messages of an
import, a merge or any request for more than one person wait in the queue with the other list mail. At most 200 messages
go out every two minutes, for all lists together, and within the hourly limit and the quiet hours of the sending
profile, so an import of 1,000 people takes at least ten minutes. The seven days of a link count from the import.

**Merge lists** links the members of other lists to one target as their consent allows: an acceptance is carried only
with its evidence and for the same purpose, and never into a list where each person confirms: there everyone waits and is
asked. A withdrawal is never undone. The merged lists may be archived; their history stays.

### Segments

A segment is defined by **Rules and a filter** or by **The people I choose**. Rules are classifications and
geographies (any of each) and dimension bounds (all of them). The filter's conditions, all or any of them, read the
party, contact, purchases, engagement and Sales' leads, opportunities and accounts; only the sources you may read are
offered, and a person whose value is unknown never matches. Explicit members are included, or excluded whatever the
rules say. A segment inside a parent finds only the parent's people. **Evaluate** shows who it matches and who it leaves
out and why; an evaluation over more than 5,000 people is refused, never cut short. A segment never subscribes anyone.

### Audience preview

**Preview** takes the topic list a send would be for and its lists and segments, and puts each person in one bucket,
in this order: Not available, No valid address, Suppressed, Withdrawn or not subscribed, Needs evidence (a member with
no recorded consent), Duplicate address, Eligible. The buckets add up to everyone matched. A preview subscribes no one
and approves nothing.

### Consent

**Consent** lists the contacts of your organizations' lists with whether each allows contact, their lists, the
purposes granted and withdrawn and the last change. **Record consent** records a grant or withdrawal with its evidence;
**Unsubscribe from a list** does so for the contacts selected. Subscribing a contact here is refused for a list where each
person confirms: add them to the list instead. It is for audience managers with consent editing.

### Suppressions

A suppression blocks an address for an organization or for all: Hard bounce, Complaint, Repeated soft failures or Staff
block. Nothing is sent to it while it lasts, whatever list it is on, and a new subscription does not clear it. A hard
bounce blocks every message; the others block promotional ones only. An audience editor adds one with **Add a
suppression**; only a suppression reviewer, such as the Marketing administrator, ends one, with new evidence.
