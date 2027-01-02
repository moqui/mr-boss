## Hiring, transfers and separations

An employment is a person's work for one employer, from a start date to an end date or open-ended. Its terms (department,
position, manager and work location) change by dated employment changes, so the history keeps each one. Hiring and
changing employments is for HR officers of the employer; pay is set separately by payroll.

### Employees

**Employees** lists the people of the employers you read by their work identity: name, employer, job title, department,
manager, location, work email and phone, and their state. Find by **Name**, **Employer**, **Manager** and **As of**; HR
may also include ended employments, or find those that began or ended in the last 30 days, and sees when each started and
ended. A person opens their employee record.

### Hire employee

**Hire employee** (on Employees, on People's Home and in the quick create) is a wizard of three steps. It keeps a draft
as you go, so **Back** loses nothing, and a hire left unfinished is resumed the next time; **Discard it** starts again.

1. **Identity**: the **Employer**, then find the person first. Someone already known (a contractor, a former employee,
   an applicant, a person another employer employs) is hired as they are, not made again. Only when no one found is
   them, give a new person's first and last name, preferred name, work email and phone, and tick **A new person**.
   **Accepted offers to hire from** lists the offers ready to hire; **Start from the offer** fills the hire from one.
2. **Employment terms**: **Starts**, **Ends** (empty for an open-ended employment), **Department**, **Position**,
   **Manager** and **Work location**. A position brings its department.
3. **Confirm**: the plan (a new employment, or a rehire beside the earlier one, which stays as it was), the terms, the
   person's other relationships with the employer, and what to settle **Before hiring**: a person already employed
   there, a seat taken, a manager who is not an employee. A hire that cannot be made as it is says so. Add a **Note** and
   choose **Request an account** to have Admin invite the person to their work email with access to BOSS and their
   self-service; leave it off for someone who only needs to be paid. For a person already known, the address on their
   record is shown: confirm under **Invitation** that it is theirs, or go back and give their work email.

**Hire** makes it once, even if pressed twice, and opens the employee record. The employer's onboarding checklists start.

### Employment changes

On the employee record, **Change employment** offers **Transfer** (department, position, manager, work location),
**Manager change**, **Leave of absence** (with **Returns on** when known), **Return from leave** and **Separation** (the
**Type**, the **Reason for leaving**, the day it **Ends on** and **Close their account**, ticked at first). Each takes
the date it applies from and a note; a transfer or a separation needs a **Why**. **Impact and confirm** shows the terms
**Now** and **From the date**, **What else moves** (the seat left and the one taken; for a separation the reports left
with no manager, the units left with no lead and the account) and **Who decides**.

A manager change, a leave and a return are applied with **Apply**; your own manager is changed by another HR editor, here
and on the org chart, and hiring yourself names none. Where you are the only HR editor, an administrator changes it, or gives
a second person the right for a day; the same holds for your own pay rate and payroll. A transfer and a separation **Ask for approval**:
the person's manager decides unless the employer's approval rules name someone else, and the last approval applies it.
The record's **Employment changes** lists each with its state: **Waiting for approval**, **Applied**, **Refused**,
**Superseded by a change** or **Withdrawn**. An approver may **Approve** or **Refuse** there (with a reason; the
employment stays as it is). HR may **Withdraw** a change set for a later date before it takes effect. **Issue letter**
stores the change's letter, which the person then finds in their self-service.

### Separations, equipment and access

A separation ends the employment on its date. Each piece of equipment the person holds gets a return task, assigned to
the HR officer who asked for the separation; ending the person's assignment on the equipment, to a custodian of the
employer, completes it. The record's **Assigned equipment** lists what is held and the open return task. Admin is asked
to end the person's access at the employer. If an access request fails, **Request access again** retries it without making
a second account or invitation.

With **Close their account** ticked, the person's account closes on the date too: it is disabled, and its sessions, keys,
app passwords, SSH keys and phones end. Untick it for somebody who goes on signing in, such as a customer's contact: then
only their access ends, and they are signed out.

A person who already works for another of your organizations when the separation is recorded keeps the account and its access
either way. One who moves, hired by another organization after the separation was recorded, keeps the account too, with the
access the new hire asks for; other groups end on the separation's date, and the identity operators of the new organization
are told which, to give what is still needed. So does one whom the same employer has back from that date or later, as an employee
or a contractor: the separation leaves that new relationship as it is. When they are separated there too, the separation that takes effect last closes
the account, whichever was entered first. When the account of a person who works on was closed for another reason, it stays
closed, and the identity operators there are told.

An account may also be used for something other than work, as by somebody of a household on the same server. It then stays open
when the last work ends, also with **Close their account** ticked. The person is signed out, their groups from the work end, and what
belongs to the employer waits for a new owner. The access record says that the account is used beside this work, not for what.

A fixed term, an employment hired with an end date (**Ends** on the hire or the offer), needs no separation: on that date the
person's account closes as it does with one. The last day with access is the day before **Ends**. The employer's HR officers and
identity operators are told some days before (two weeks, unless your administrator set another time); for an employer with no HR
officer of its own, those of the organization above it. To keep the person on, move the end with
**Change end of term** on the employee page, with a reason: it takes effect at once, and the position, the department, the teams and
the account go on to the new day, which may be an earlier one too, if it is still to come. A
position goes on to its own end at the latest, and somebody on leave works again on the day of return that was set. Where the
assignment, the department or the position was ended by itself before the term, the move is refused: record a transfer from that day
first. For the same position a transfer is refused, as it changes nothing; the position is then given to the person again from that day,
which the service `mantle.humanres.PositionServices.store#PositionHolder` does and no page yet. Where an earlier end has cut short a team
that had an end of its own, a later end takes the team to the end of the term: set the team's own end again. A term that is over can be moved too, but an account that closed with it stays closed until an administrator opens it. Or hire them again from the end date; a
term renewed like that, or with a separation, is no longer moved, and nobody moves the end of their own. To let the
account go on for another reason, record a separation for that same date with **Close their account** unticked. While a
separation of a fixed term waits for approval, the account stays open. Someone who then works for another of your organizations,
or goes on as a contractor of this one, keeps the account. What belongs to this employer is still handed on when they work for
another one: its identity operators are told, and the employee page says to HR, beside the employment, which kinds of things wait.

The account closes by itself only for a term set here, and only after that notice. An employment ended in Admin, or imported with
an end date, closes nothing by itself: record a separation. When a term whose closing was set already is ended in Admin instead,
the HR officers and identity operators are told once that the account stays open. An employment is separated once for a date:
withdraw that separation to record another. A term entered when its end is already past, and the account of an
administrator, wait for an identity operator, who is told.

When whoever records or approves the separation may not disable accounts, the request waits for an identity operator, who is
told; so they are when the account was restored before the date, or a step fails on it. Withdrawing a separation before its
date gives the account back, unless another separation closes it. A person who has no account yet gets none by a link sent before:
a separation, for a later date too, and the end of a fixed term end the invitations to your organization that are still open.
Withdrawing the separation does not bring them back; an identity operator invites the person again from Admin's **Invitations**, as
for one who still needs an account until the date. An account made during the notice period closes on the date like any other. An account that has closed is opened by an administrator
(**Restore**), also when the person is hired again; keys and app passwords are made anew.

### Checklists

**Checklists** holds each employer's templates: the tasks a hire, a transfer or a separation starts after it is made.
**New checklist** names one and what **Starts with** it. **Add step** sets the **Task**, **What to do**, **Who does it**
(the employee, their manager, the HR officer, IT or a named person), when it is **Due** (days after the date; negative
for before), **Required** or optional, what it **Links to** (IT access, an equipment return or an exit interview), **Who
sees it** (staff only, or the employee too) and **Protected: kept off phones**. **Rename**, **Edit** and **End** change
templates and steps; nothing is deleted, and an ended template or step starts in no new checklist while those already
started stay. HR officers read and change checklists; the employee sees their own tasks in their self-service.
