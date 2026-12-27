## Sends, approval and delivery

A send is one email or text message of a campaign to the subscribers of a topic list. It reaches no one until it is
prepared, approved by an approver and released by a dispatcher. The Sends area is for authors, approvers and
dispatchers; **Message templates** beside it holds the templates a send may start from.

### States

**Draft**, **Awaiting approval**, **Approved**, **Scheduled** (released for a later time), **Sending**, **Paused**,
**Sample sent** (an A/B test's samples went out; the rest waits for the winner), **Completed**, **Completed with
failures** and **Cancelled**. The messages an automation sends are its steps, kept with the automation, and are not
listed here. **Due** finds the ones sending
now or scheduled within a day, **Failed or uncertain** those with such a delivery.

The list shows the open sends of your organizations as a list, a board by state or a calendar by schedule, filtered by
name, subject or id, organization, campaign, state, scheduled dates and **Mine** (sends you started).

### Writing a send

**New send** (send editing access) takes the campaign, a name, the topic list, a template and the sending profile; Use
on a published template does the same. The campaign must be open, and the topic is a list of its organization. The
template's content is copied into the send: a later change of the template does not reach it.

**Edit content** in More opens Compose: subject, preheader, body, text alternative and variables. firstName, lastName
and fullName are each recipient's own; any other variable takes its fallback, and a required one with no fallback
stops the preparation. A link to a staff page or a stored file is refused: attach the file instead. **Send a test**
goes only to an address of the organization's test list (set in Campaign defaults), marked TEST, and counts nowhere.

The Audience box chooses the lists and segments the send finds and those it leaves out; with none it goes to all the
topic's members. The Schedule box sets when it may go out once released; empty sends it at release.

A change of the content, sender, audience or schedule ends an approval and returns the send to Draft. Once released,
its content never changes: **Duplicate** it into a new draft, which copies no recipients or approval.

### Preparing and approval

**Prepare** selects the eligible recipients now and keeps the content as it is; the Audience box then counts each
member in one bucket (see the audience help). **Prepare again** selects them anew. Summary's "Before approval" lists
what is missing: a preparation at the current revision, an eligible recipient, an approved campaign, a ready sending
profile for promotional messages, and a subject (or a text for a text message).

**Request approval** sends the request to the approvers; **Approve** shows them the recipient count and subject, to
approve, or refuse with a reason, which returns the send to Draft. Its author never approves it, except under the
one-person team rule: an author there may approve and release their own send to fewer than 500 recipients, recorded
as such.

### Release and delivery

**Release**, a dispatcher's, sends an approved send now or at its schedule. It is refused over the organization's
audience limit and by the same person rule as approval. Each recipient is checked again just before hand-off: the
topic membership, consent, suppression, an address changed since approval and the frequency cap; one who fails is
skipped with the reason, and no one new is added.

The Delivery box counts what was handed off, sent, in flight, failed, uncertain, suppressed, waiting and skipped, and
opens the delivery list. **Pause** stops further hand-offs until **Resume**; **Cancel send** cannot be undone and sends
none of the recipients not yet handed off. Messages already with the delivery service may still go out.

A send completes when nothing waits and nothing is in flight or uncertain: Completed with failures if one failed.
**Retry failures** on the delivery list tries known failures again, for recipients still eligible. A delivery whose
outcome is uncertain is never retried by itself: on the recipient, **Reconcile** records that it went out, failed, or
never went and may be tried again. Whole names and addresses show only to audience readers.

### A/B tests

**Set up an A/B test** on a draft sends two variants (a different subject, preheader, body or text) to equal samples,
the total sample 1 to 90 percent; the rest is held for the winner. After the observation period a dispatcher chooses
the winner with a reason and releases it once; the rest is checked against the audience again. The results show each
variant's counts.

### Text messages

A topic list of phone numbers makes a text message send, offered when the organization has a ready text sending
profile. Its one text is at most 1,600 characters; Summary and the approver see its encoding, segments and cost
estimate. A reply of STOP withdraws the person's consent and suppresses the number.

It goes to the phone that the person's place on the list names, else to the mobile phone, else to the primary one, and needs
a consent for that phone or for none by name.

The **Purpose** of a text sending profile (Settings, Sending profiles) says what its number sends. With **Promotional**, or
none, it is for campaigns. A ready profile with **Transactional** sends no campaign: it turns on the text that tells a
customer of a store that their order shipped, to each one who agreed to text messages, and the provider charges for each.
Set its quiet hours and its limit an hour when you make it; choose Promotional to stop these texts.
