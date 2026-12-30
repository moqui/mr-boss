## Users, invitations and sessions

Users holds the staff accounts of the organizations you administer. Its tabs are **Users**, **Invitations**,
**Sessions** and **Lifecycle** (disabling and restoring accounts, in its own help). An account that also works for an
organization you do not administer shows only your organizations, the others counted and never named; a change to the
whole account (its email, username, sign-in or credentials) then needs instance-wide identity authority, also for a person
who starts there on a later date.

### Users

Find by **Name or email**, **Organization** and **State**: **Active**, **Access ends** (an end date is set), **Locked**
(too many failed sign-ins), **Disabled** or **Ended**. A user's name opens their page.

- **Invite users** is the usual way to add staff.
- **New staff account** is the exception: it makes the person, their organization membership and an account with no
  password, and mails a reset password so the person sets their own. No password is chosen by an administrator.
- **New display account** is for a shared screen, not a person: no password or email, and nothing signs it in. A device
  registered in Security › Devices runs as it. Where the display shows several organizations, a device is registered by an
  administrator of all of them, and any one's administrator may revoke it.

IronStone BOSS users, the group that opens Commons and Comms, is always included in what a new account gets.

### Inviting staff

**Invite users** takes the **Email**, the **First name** and **Last name** of a new person, the **Organization**, what
they **Works as** (Employee, Agent or Member), the **Access** (the registered bundles you may assign; privileged and
sealed access is never offered, and pay, HR, case handling, treasury and approval bundles only to an access
administrator), when the **Link expires after** (3, 7, 14 or 30 days; 7 by default) and a **Note in the
email**. **Send invitation** mails a link that works once. A second invitation of the same address to the same
organization is refused while one is pending: resend that one. **Invite from a file**, on Invitations, invites many from
a file and needs data import access too.

When the instance has no mail server, Invitations shows the acceptance link once, as text with a copy button, for you to
pass on yourself. It is never shown again; Resend makes a new one.

### Invitations

Each invitation shows the person, address, organization, access, state, expiry, when it was sent and by whom. States are
**Pending**, **Accepted**, **Revoked** and **Expired**. On a pending or expired one, **Resend** mails a new link and the
earlier one stops working; **Revoke** withdraws it.

The person opening the link sees who invited them, the organization and the access, then their account: **Accept
invitation** when signed in with the invited address, **Sign in** when an account already has it, **Sign out** first
when signed in as someone else, or **Create account and accept** with the invited address. When the access needs a
second factor, they set up an authenticator app next. A used, revoked, expired or replaced link shows "This invitation
is no longer valid".

An invitation goes with the employment. When the person is separated, or their employment there ends, their open invitations to
that organization are revoked, and a link still held says to ask the organization for a new one; so does a hire's link when the
person's address on record has changed since. **Resend** refuses such an invitation. One for an **Agent** or **Member** ends with
that work in the same way. When a term ended and the person is employed there again, an invitation not revoked by then stays good. Invite the person again when they are hired
again, or still need an account before they leave.

### A user's page

The header shows the state and markers such as **Password change required**, **IP limited**, **Shared identity** (works
for an organization you do not administer) and **No password yet**, and an employee record link for those People lets
see it.

- **Account**: email, username, **Allowed IPs** (empty allows any), **Password change required**, locale and time zone.
- **Organizations**: **Add organization** gives a dated membership of one of yours; **End** ends it from a date and
  keeps it on record. The account and other organizations are unchanged.
- **Access**: **Add access** gives a registered bundle from a date; **End** ends a membership and keeps it on record.
- **Credentials**, **Sessions and history**: below. **Lifecycle**: disabling, removal and restoring.

### Sign-in problems

- For someone who holds access only an access administrator gives (payroll, HR, treasury, an app's administrator), an
  access administrator with identity management does what is below.
- **Send password reset** mails a reset password that can only set a new one; the current password stays valid.
- **Recover second factor** is for a lost phone. First make sure who asks: in person, by a video call with someone who
  knows them, or by a call to the number on their employee record. Never act on a mail or a chat message. Choose how you
  verified them and write what you did; you get a code, shown once, to hand over in the same conversation. Within the
  hour they sign in with their password, choose **I lost my second factor**, enter the code and set up a new
  authenticator app. Until then their present factor works. They are told by mail, and can cancel it there.
  If the browser closes on the way, they enter the same code again within the hour. For an account that has or lately had
  sealed permissions or a privileged group, another administrator presses **Approve** on the same page within three days, then
  you press **Show the code**. Where there is no other administrator who could, `moqui operator factor-recovery` on the server
  approves it, and starts one for the only administrator. Three recoveries of an account in a week is the most. A warning
  says when the server could not mail the person: tell them yourself.
- **Release sign-in lock** appears when failed sign-ins locked the account.
- **Revoke** on a key, app password, SSH key or phone ends that one; **Revoke all access** signs the user out everywhere
  and revokes all of them, with their mesh radios, the monitoring ingest keys they made (a server that reports with one
  goes silent) and the file, invite and call links they made. What was mailed to them and not used yet ends too: a reset
  password, codes, open invitations, so revoke first and mail a reset after. It says how many of each ended, and the
  account stays enabled.
- **Sign out** ends one session; **Sign out everywhere** ends them all. The next request goes to the sign-in page.

Admin never sets or shows a password or a factor's secret. Each action asks for confirmation. A disabled or
ended account is restored through its lifecycle, not here.

### Sessions

Sessions lists where the staff of your organizations are signed in, by user, organization, signed in now or the last 7
days, with the device, address, start and last seen. **Sign out** ends the selected sessions; a session of an account
you may not change is counted as not yours to end, and the others end.

### Who may do what

Users is for identity operators and the Admin administrator; inviting and changing accounts needs identity management
access. Adding or ending group access needs access management. **Login as** shows only for an instance administrator
given that right, which no Admin role includes; it needs a sign-in in the last few minutes and asks for confirmation. It
is refused for an account in a privileged group you are not in, or holding a sealed permission you do not hold. For a
person who also works, or starts later, for an organization you do not administer, both are for an administrator of every
organization that person works for, one who is limited to no organization, or a holder of `ADMIN_IDENTITY_GLOBAL`.
