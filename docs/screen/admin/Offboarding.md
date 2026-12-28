## Offboarding and account lifecycle

When someone leaves, or leaves one organization, their account goes through a lifecycle operation: **Disable**,
**Organization removal** or **Restore**. Each is reviewed before it is done, recorded with who asked, when and why, and
made of steps that each stand on their own. Nothing is deleted: memberships, history and records stay.

### Choosing the operation

Start one from the **Lifecycle** box of the user's page, or several from Users' **Disable users**.

- **Disable**: the person leaves. With no **Access ends** date it acts at once: signed out everywhere, keys, app
  passwords, SSH keys and phones revoked, and the account disabled. With a date, sign-in stops at that date.
- **Remove from organization**: the person leaves one of your organizations but still works for another. Only that
  organization's relationships end, now or at the date; their account, other access and owned resources stay. When no
  organization is left, they are also signed out and their group memberships end, and what they own waits for a new
  owner. When the account is also used for something other than work, as by somebody of a household on the same server, their
  schedules go on, and what belongs to no organization stays with them. The same goes for a separation in People and a fixed
  term's end, which then leave the account open: its closing steps are **Skipped** and say so.
- **Restore**: enables a disabled account and clears its end date. Nothing revoked comes back: the person makes new keys
  and app passwords, and ended memberships and paused schedules stay as they are. What still waits for a new owner in a
  Disable of the account stays with the person; what you had handed on stays with its new owner.

**Review** shows what the operation does: the live sessions that end and credentials revoked, and what the account owns
that waits for a new owner, by app. **Confirm** (with the operation's name) starts it and opens the operation. A refusal
shows its reason instead:

- your own account;
- an account that also works for an organization you do not administer, without instance-wide identity authority;
- an account in a privileged group you are not in, in a group that only the holders of another permission give (an app's
  administrators, given by an access administrator), or holding a sealed permission you do not hold;
- a change that would leave no administrator who can still sign in.

**Disable users** reviews each chosen person on its own and runs one operation for each allowed one; the refused are
named and left as they are.

### What waits for a new owner

A disable, or a removal that leaves no organization, hands on what the person owned that others rely on. Shared drives,
shared calendars, shared contact books and shared mail accounts wait for a new owner. Open project assignments, sales
and maintenance work, marketing campaigns and People approvals wait to be reassigned. Report schedules and business
alerts are paused, at once or on the date the access ends, and wait for a new owner; a transferred schedule stays paused
until its new owner resumes it.
Personal drives, contact books and mail accounts are never handed on.

When one of a person's two accounts is disabled, as after merging two contacts, what is the person's stays with them:
their calendars, tasks, deals, campaigns and approvals. The review says how much that is. What the account itself owns,
such as a drive, waits for a new owner, who may be the person with the other account.

Of the person's calendars, the ones that others use wait for a new owner: those shared with somebody who can sign in, a
group or an organization. The default calendar (marked **Default** in the person's **Settings**) stays with the person,
shared or not, and so do a calendar that nobody else has (a link for anyone is no share) and their working hours. When
the person makes another calendar the default one, that one stays and the one before goes on if it is shared.

The new owner reads all events of the calendar, also those private to the people on them, and changes the ones the
person could change. An invitation from somebody else is read only, and an event that an app keeps is changed in that
app. The person stays the organizer of the events they made: answers go to them, not to the new owner. For meetings
still to come that matter, make a new event with **Duplicate** and cancel the old one. A calendar handed on counts as a
shared one from then on, beside the new owner's own default calendar.

The links by which anyone could read the person's calendars end with the account, whoever closes it: here, by an end date that
comes, or anywhere else in Admin. A lock for a while after wrong passwords closes nothing. An account you restore has no links
until the person makes new ones. A person who has another account that is open keeps them.

A Disable with a date is looked at again on it: what the person shares or gets until then waits too. Each day, up to 90
days after the date, what waits in a Disable is looked at again. A thing that is gone, that somebody else has already or
that nobody else uses any more is **Skipped**, and so is one you try to hand on after that.

A separation in People does the same for its operation, by itself: what the person owns is looked up when HR records it, and
again on its date for what they got since. You can hand each thing on from then on, before the date or after it, also once
the account is closed. Schedules and alerts pause once the date has come and the access is ended. What waits is looked at
again each day, up to 90 days after the date: a thing that somebody handed on in its own app waits no more.

- **The date changes** (HR withdraws the separation and records another): the things wait in the new operation, once each.
- **HR withdraws it**, or the person is hired again: nothing waits any more. What you had handed on stays with its new owner.
  When the new job comes to nothing, the rest waits again.
- **The person works for another of your organizations too**: only what belongs to the employer they leave waits. The rest
  stays with them, and waits when they leave the last organization. A calendar the person made themselves belongs to no
  organization, whoever it is shared with, so it waits with the last one. After a fixed term that ends this way it waits in an
  operation of its own, a **Hand-over**, see below.
- **Something belongs to a third organization**, for which the person no longer works: once the person has left every
  organization, its own identity operators get a **Hand-over** with what is theirs, and one notice. A person with two
  accounts may have two. They read that the person leaves, not where the person worked or what else waits. When an app could
  not be asked for it on that day, it is asked again each day.
- **A Disable of the person already lists a thing**, or is started later: it waits in one operation only, the Disable's.
- **Only an app's own staff may move it**, as maintenance work and equipment: it waits under a name that says who moves it.
- **An app could not be asked**: the step **What they own** is **Failed** and names it. It is tried again each day for two
  weeks, or with **Retry**. From the date on you are told when it first fails and when it is tried no more. The apps answer
  the organization's identity operators and Admin administrators, and the members of `ADMIN` where these may not read
  something, such as the assignments of a person who works for an organization they do not administer. When none of them
  can sign in, nobody can be asked.

An app you may not read for this account shows in the review with its reason, and its resources stay with the account. In an
operation, a thing of such an app shows its kind without its name, and someone with access to it hands it on.

### Lifecycle operations

The **Lifecycle** tab lists the operations of your organizations: account, kind, scope (the whole account, or one
organization), when it takes effect, who asked and when, source (Admin, or People for a hire or separation), state,
progress and what waits. A hire in People that asked for an account adds a **Provisioning** operation; if the person has an
account that closed when they left before, **Restore** it, then **Retry** the invitation step. A separation in People adds
an **Organization removal**, which also closes the account unless HR unticked that: for a later date the account's end date
is set at once, and its keys and phones end on the date, by the daily job. A fixed term that HR set, with no separation, adds
one some days before it ends, whose steps close the account on the date unless the person is hired on. Those steps wait for you
when the term had ended before anybody was told, and for someone who may act on the account when it is an administrator's. Find by
**Organization**, **Kind** (Disable, Organization removal, Restore, Provisioning or Hand-over), **State** and the requested
dates.

A **Hand-over** lists what belongs to one organization alone and waits for a new owner. The daily job makes it once
a fixed term has ended while the person works on for another of your organizations, and for a third organization as said above.
It changes nothing of the account: the person signs in as before, with the same groups. Its operators are told once. When the employer
extends the term or hires the person again, nothing waits any more. A term that ended more than 90 days ago gets none.

States:

- **Scheduled**: the date has not come yet.
- **Needs attention**: a step failed or a resource waits for a new owner. You are told when a step fails on its date. It is
  tried again each day by the daily job, for two weeks; then it waits for you, and you are told again.
- **Completed**: its date has come and no step failed or waits.
- **Withdrawn**: HR withdrew the separation before its date, or a fixed term was extended or ended by a separation, and the
  steps not done are skipped. When the account had closed before the term was extended, you are told: **Restore** it. When the
  employment was ended in Admin instead, you are told that the account stays open: disable it if nobody is to use it.

### An operation

The operation shows the **Request** (account, kind, scope, takes effect, requested by, source, reason, state) and its
**Steps**: owner app, step and resource, state (**Done**, **Waiting for a new owner**, **Waiting for an identity
operator** on a People request, **On the date**, **Failed**, **Skipped**), attempts, outcome and when.

- After a separation recorded by an identity operator who may not act on the leaver's account, the steps that sign the
  person out, close the account and end the memberships are **Failed**, and say so: the access stays open until someone
  who may runs them with **Retry**. For an app's administrator that is an Admin administrator, who holds identity and
  access management both, or a member of `ADMIN`; for an administrator of the Marble application only a member of
  `ADMIN` or a holder of `ADMIN_IDENTITY_GLOBAL`.
- **Retry** runs a failed step again once its cause is fixed. A failed step never undoes the access already revoked.
- **Transfer** hands a waiting resource to a **New owner**: someone of your organizations other than you who can sign
  in. The owning app checks that they may own it, and refuses with its reason otherwise. The outcome says what else changed:
  the link by which anyone could read a calendar ends, and the new owner can make a new one. Some assignments can be moved
  only by someone with authority in that app; the step then stays failed until such a person transfers it. The open tasks of
  someone who works for none of your organizations any more can be read here for 90 days after they left, and moved while
  their step waits.

### Who may do what

Lifecycle operations are for identity operators and the Admin administrator, for the staff of the organizations they
administer. Disabling or restoring an account that also works elsewhere needs instance-wide identity authority. The
identity operators of the organization are notified when a People hire waits for them; when the person has an account and
also works, or starts later, for another organization, those of them who may give it access, else the members of `ADMIN`.
A separation tells those who may act on the leaver's account: for an administrator's account, or an organization without an
identity operator, the members of `ADMIN` too. The HR officer reads on the employee's page, beside the separation, that access
is still open and whom it waits for, and which kinds of things the person owned wait for a new owner: the kinds alone, no names
and no numbers. After a fixed term's end the same is said beside the employment. The page also says when not all of it could
be looked up. When an organization has no identity operator, the
members of `ADMIN` are told in their place. Of an operation set for a later date, a pause of schedules or alerts included,
those who may act on the account are told when a step of the date first fails and when it waits for an identity operator, and
when things of a leaver to hand on are found later than the separation or could not be looked up. No other notice is sent when
an operation completes or needs attention: check the Lifecycle tab.
