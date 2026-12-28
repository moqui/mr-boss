## Work items: types, workflows and views

A work item is a piece of work in a project: a task, a bug, a feature, a document. Its key is the project's key and a
number (**IRON-12**). Commons shows the same record as a task. Work items nest to any depth: an item with sub-items
is a parent, and its numbers are shown with the roll-up of its sub-items beside its own.

### Types

The type says what kind of work it is, with its icon in the lists, boards and backlog. Settings › Work item types
(managers) chooses the types offered and their order, with **Offer**, **Stop offering**, **Up**, **Down** and
**Icon**; **New type** adds one of the organization's own. A project may offer its own choice of types in its
settings.

### Status and workflows

A work item moves along its project's work item flow:

- **Default**: In Planning, Approved, In Progress, On Hold, Complete, Closed, Cancelled.
- **Development**: the same with **In Review** and **In Testing** between In Progress and Complete, and moves back
  (Return, Back to Review) when a review or a test sends the work back.
- any other flow made for projects.

A manager of the project chooses its flow in its Settings, and may give a type a flow of its own under **Flow of each type**.
An item keeps its status when its flow is changed; from a status the new flow does not have it goes to any open one of it, but
those that a kept move leads to, and Settings says how many items that is.

The detail shows the stages with the next move as its main button, and Hold and Cancel beside it. A move the flow
does not have is refused with the flow's message, on the board too. A done item keeps a **Resolution** (Completed,
Won't Complete, Duplicate and others), set in **Edit**. In a project whose settings say so, a merge request moves its
items to In Review when opened and to Complete when merged.

**Words in commits** change a status too: **Fixes IRON-12, IRON-13** completes both once the commit is on the default branch. The
words, and the status each asks for, are the organization's (**Settings › Code**); a project can turn them off in its own
settings. A commit acts once on an item, also after a rebase, and a revert does nothing. A word that the text denies does nothing
either: **don't fix IRON-12**, **not yet fixed**, **won't fix**. It has your rights: an item that you may
not change, or whose flow has no such move, stays as it is, and a notice tells you, and nobody else, why. A push or a merge that
an agent makes for you changes no item either, and tells you what it asked. The words of commits that others wrote act when you
merge them, so a merge request's page says before the merge what it does: "Merging completes IRON-3 (from commit abc1234567)".
If you merge it with a push instead, an item that the merge request names is completed only when whoever named it there may change
the item too; else you are told, and complete it yourself.

**Time in commits:** where the organization has it on (**Settings › Code**), **IRON-12 @2h** in a commit logs two hours on the item, on
the day the commit was written; **@1h30**, **@90m** and **@1.5h** work too. It is your time, so it is logged when you push a
commit that you wrote and committed, by the address of your account, and not when you push someone else's. It is logged once, when the
commit first arrives, on any branch, and a notice tells you what a push logged, with a link to the week; changing the commit afterwards changes no time, which you correct in **My time**. A submitted week or a
closed project takes none, and you are told. If you squash commits by hand and keep their lines in the new message, their time is
logged again: take the **@** out.

An item is not completed while a sub-item is open or an item it is blocked by is, and not cancelled while a sub-item is
open: the message names them, and only counts those you may not see. This holds wherever the status is changed. A bulk
change takes the selected sub-items and blockers first, so a parent and its sub-items can be completed together.
Completing an item completes its duplicates right after it, with the same resolution; one that may not be completed, that
repeats, or that you may not change stays open, and the message names it as a duplicate and says why. A client contact, or someone in a public issue
tracker, is told only that other work is still open.

Settings › Workflows (managers) shows the flows that projects take, with how many use each. The one chosen is drawn: its statuses in
order, with an arrow for each move and the move's name beside it. Below the drawing the same moves are a list.

- **New flow** makes one with the moves of another. A project then chooses it in its Settings. **Offer no more** ends a flow:
  projects that have it keep it.
- In the drawing, drag from the handle at a status's corner to another status to add a move, and click an arrow to rename or remove
  it, or to choose **Edit** and say who may make the move. Anyone who may change the item may make a move just drawn. A status with no
  move yet is there too, for its first one. With the keyboard, choose a status and press A for its arrows.
- **Add a move**, **Edit** and **Remove** change the moves in the list. **Who may** keeps a move for roles on the project (a quality lead) or
  on the item (its reporter, assignee or owner). The managers of the project may make every move of the flow. Others are not
  offered the move, and a commit or merge request of theirs does not make it. The flow itself holds for everybody. It limits the
  one move, not the status: the dialog names the other moves to it that anyone may make.
  - While a flow keeps a move for a role, only a manager gives an item with that flow another type or project that has a
    different flow, unless work on it has not begun (it is in the flow's first status).
  - Where a move is kept for the reporter or the owner, a manager says who that is. Who makes an item is its reporter. Anyone who
    may change an item can make themselves its assignee.
  - Taking out the last move of a status says how many open items are in it. They go to any open status of the flow.
- **Rules of fields** are sentences such as "In Review, Estimate is required, but not for Owner of the item": a field is required or read
  only in a status, or in every one, and for a type, or for every one. See [Required and read-only fields](#required-and-read-only-fields).
- **New status** adds a status of open work, such as one waiting for a supplier; done work is always Complete, Closed or
  Cancelled. A status that no flow, no work and no history of work has can be deleted.
- **New items start here** marks the statuses that a person may make an item in, all of the open ones until one is taken off. An
  import brings items in with the status they have.

All organizations on the server share the statuses and flows, and the labels of no organization: where there are several, a
Projects administrator who is not limited to one of them makes and changes them, and the pages leave the buttons out for
others. The Default flow is other work's too: an administrator of Projects changes its moves, and it has no roles, rules of
fields or first statuses of its own. The flow of another app is not changed here. Tools › Status Flows shows it and makes copies, and
changes the flows that are the server's own.

### Required and read-only fields

A flow made for projects may have rules of fields (Settings › Workflows, **Add a rule**). Each holds for everyone, the managers of the
project too, but for the roles named on it.

- **Required.** An item does not go to the status while the field is empty, and is not made in it so. From the stages of the page the
  Edit form opens at the new status with the field marked with *, and one save fills it and moves the item. Elsewhere the message names
  the field: the board puts the card back, a bulk change or an import names each item it left, a commit leaves its item as it is
  with the reason in the server's log, and a phone's task list gets its change back. An item that was in the status before the rule can
  be read, commented, moved on and changed in one field at a time; the Edit form asks for the field, and nobody empties it. Zero counts
  as a value. An item made from an email is made without it, with a note that tells who triages.
- **Read only.** The page and the Edit form show the value as text and say why, and a change of it is refused while the item is in
  the status. What is worked out goes on: the hours left as time is logged, or a sprint or a release that carries its items over.
- Where one rule requires a field and another has it read only, it is read only; Settings says so beside the rule. Where the field is
  read only in one status and required in the next, an item without it is given it in the move, in the Edit form that opens; Settings
  says that too. A rule may be of a [custom field](#custom-fields) of Projects' work items; one of a field that has ended does
  nothing, which Settings says too.
- While a flow has rules, only a manager gives an item with that flow another type or project with other rules once work on it has begun, or
  makes someone its reporter or owner where a rule leaves that role out.
- A rule reads the status the item has before a save for what is read only, and the one it has after it for what is required.

### Custom fields

A project manager who changes the settings makes [fields of your own](../admin/Custom-Fields.md) for work items in Settings › Custom
fields, for some types alone if you like. They are the last of the facts under **Details**, where **Change** opens the Edit form at
the field, and they are in **Edit**, in **New work item**, in the list (as columns, find options, the order and in the export) and in
the bulk **Edit**, where **Clear these** empties them. A field for one type shows as you choose the type; in the bulk Edit it is there
when the list is of that type alone.

- A save has them with the item's own fields, so one save fills a field that a status asks for and moves the item there. When someone
  else changed the same field meanwhile, nothing is saved and the message says who and to what.
- **New work item** asks for the required ones. The add row and Quick create go on in that form when there is one, and when a rule of the
  type's flow requires a field in the first status. An item made without a form, by an import, an email, a commit or a sub-item's row,
  gets the defaults and is not asked for a field that is required by itself; an import is asked for those of the rules.
- A copy has the values that you see and may change, and the rules of its first status are asked of them. One that you may not see stays
  behind: the message says how many there are, not which, and the item is made though a rule requires it.
- The history and the notices name the fields that their reader sees, and a client contact is told of none anywhere. A saved find that
  is shared shows nobody a field they do not see: it finds without it.
- An import fills a field from a column that has its label or key as the heading, if you see and may change it; the preview says which.
  A list takes the label or the key of an option, and a user or party the ID, alone or before the name as the list's export has it. A
  value that is none of the field fails its row, with the reason.

### Finding work

The list's chips are **Open**, **Assigned to me**, **Reported by me**, **Watching**, **Unassigned**, **Due this
week**, **Overdue**, **Recently changed**, **Done** and **All**. The bar under them has text or key, project, type,
assignee, release and **Group by**, applied as you choose. Typing a key offers to open that item. On a phone the bar is
the text alone, the chips are Open, Assigned to me, Overdue, All and the one shown, and **Show** in Find Options has the others.

**Find Options** has every filter: what the item is (title, description, type, status, priority, resolution, label,
visibility), who (assignee, reporter), where (project, milestone, release, sprint, component, an item it is under), when
(due, start, created, updated, closed) and numbers (estimate, % done). Choose several values in one filter to find items
with any of them, and turn on **Not** for all the others, those that have none too. **Me** follows whoever uses the find, **Next release** and
**Current sprint** follow the project's plan, and **Nobody**, **No release** and **Has no** find what is missing.

**Saved Finds** keeps a find with its filters, order and groups, for you or for a group. **My bugs, next release** is one
that is there. How many rows a page shows is your own choice for every list.

**Group by** shows the groups of the find with their counts and estimated hours; a click shows the items of one, and
**All groups** goes back. The rows stand in the order of the groups. By assignee, an item with several is counted and
listed once, under one of them, while a click shows every item the person is on, so it can show more than the
count. The totals of estimated, remaining and actual hours
of the whole find show above the rows.

The views show the same find:

- **List**, with columns to choose (reporter, component, resolution, % done, points and the dates among them), CSV and XLSX
  export of every item of the find, and status, priority, assignee and due changed in place. Several assignees
  open the dialog to change them.
- **Board**, by status along each item's flow, or grouped by assignee, priority, sprint, milestone or release; a drag
  sets that field. It shows the first 500 items: narrow the find when there are more.
- **Calendar**, by due date; a drag moves the due date.
- **Tree**, the work breakdown with each branch's roll-ups; a parent the find leaves out is shown muted, and an item under one you may not see
  stands at the top. A drag, or
  Tab and Shift+Tab on a row you clicked or reached with the arrow keys, moves an item under another or back up.

A change in a row or a drag follows the rules of the item's own page. A due date before the start is refused, and an
item with several assignees is not dropped on one of them: change them with **Edit**. When someone else changed the
value since your list showed it, nothing is saved and the message says who.

**Peek** opens a row beside the list on a wide screen, with **Open full** for the whole detail.

Selected rows take **Edit**, **Assign**, **Status**, **Move to project**, **Copy** and **Delete** (the item's owner or a manager), 200 items at once at most. **Edit** has the
fields that several items can share: one left empty stays as it is on each item, **None** or **Clear** empties it, and a note
goes on every item. People are set, added, taken off or all taken off; labels are added or taken off. An item that moves
takes its sub-items along; it goes to a project of its own organization, and stays while a sub-item's milestone, release, sprint
or component is read only. **Copy** puts a copy of each beside it, or in the project you choose, as the item's own Copy does. Each item changes on its own: the message counts those changed and names the others with why, and a link lists
those. A change of more than 25 items runs on by itself: the list shows how far it is, and you may leave it.
Those who are on the items get one notice for all.

The menu at the end of a row has **Edit** (the item's own dialog), **Log time**, **Add sub-item**, **Start timer** and **Copy**; each comes
back to the list as it was. A project's Work items tab is this list with the project fixed.

### New work item

The add row at the top of the list takes type, title, assignee, project and sprint. **New work item** has every field: also the
priority, milestone, release, component, the item it goes under, labels, dates, points, hours, who sees it, followers, a
description and files. It fills in what the page is of: the list's project, release, milestone and sprint (**Next release** and
**Current sprint** as they are now; in a find of several projects, the first of them you may add to), the release or
milestone it is opened from (**New**), or the item (**Add sub-item** in a row's menu, **All fields** in the item's **Sub-item**).
You need to be on the project, or to manage projects.

The description starts with the text that Settings › Work item types has for the type (**Template**); choosing another type
changes it as long as you have not typed in it. With a component and no assignee, the item is its lead's, if they still work on
the project, and the message says so.

**Create** opens the new item. **Create and add another** keeps the form open, with the project, type, milestone, release,
sprint, component, parent and labels of the last one. When something is refused, nothing is made and what you typed stays. An
assignee is told once.

### Import

**Import** makes items from a file of Jira, Redmine, GitHub or any other CSV, and updates those that the project has already, when you
choose so in its options. A file's row is that of the item with its key as the original key, which an import keeps. In a file that is no
tracker's, such as the list's own CSV export, it is also that of the item with the key itself, so an export that you edit goes back into
its items. Where a key is one item's own and another's original one, the row is that of the item with its title, and the preview says so;
with neither title the row fails.

- An update changes what the file says. A column that the file lacks and an empty cell leave the item as it is, so a file empties nothing.
- A cell that still has what the export shows changes nothing either: a day keeps its time, and an estimate its smaller digits.
- An assignee, reporter or label of the file is added to those there. A milestone, release, sprint, component or parent takes the place of
  the one there.
- A new item gets the type Task, the status In Planning and priority 5 where the file does not say.

### The work item

A work item is one page. Above the title is its path: the project and each item above it. The title, and each fact under
**Details**, is changed where it stands: click it, or Enter on it. When someone changed the same field since you opened it,
nothing is saved and the message says who and to what; what you typed stays in the editor.

Priority, assignees, milestone, due date and estimate always show, the other facts when they have a value. **Show all
fields** shows the empty ones too, so that you can fill them in; the page stays that way for you until **Show fewer**.
**Assign to me** is beside the assignee.

- **Edit** has every field, the time you spent and a note in one dialog, saved together. A field someone else
  changed meanwhile, and you did not, stays as they left it; one you both changed opens the dialog again with what you typed and
  who changed it to what. **Log time** and **Start timer** or **Stop timer** are beside it.
- **More** has **Repeat**, **Create branch** (when the project uses code), **Move to project** (with its sub-items; to a project of its own organization),
  **Copy**, **Convert to request** and **Delete**.
- **Copy** makes a new item with the title, in the project you choose of those you may add to, and opens it. It has the original's
  description, type, priority, dates, estimate, points, budget and labels; in the same project also its parent, its visibility and the milestone,
  release, sprint and component that are still open. You choose what comes with it: the **Sub-items**, each copied the same way, the **Files**, the
  **People**, who each get one notice of what is theirs, and a **Link to the original**. It starts in the first status with you as its reporter.
  Notes, time and history stay with the original, cancelled sub-items and those you may not see are left out, and those on the
  original are told nothing. A copy has 200 items at most.
- **Delete** is for the owner or the project's manager. The item's links and labels go with it, and its logged time moves to an
  open item of the same project that you choose. An item with sub-items, comments, files, requests, branches, commits or merge
  requests is not deleted: cancel it instead.
- **Repeat** makes the next item when one is completed or cancelled, counted from the due date or the day it is
  completed. Counted from the due date, dates that have passed are skipped: an item finished late makes one next item, due
  today or later. **Stop repeating** keeps the items made.

Under the facts are the description and what the item has: **Sub-items** (the tree with its roll-ups, where status, priority,
assignee and due date change in place, and a drag moves an item; ten show, the open ones first, then a hundred more at a
time), **Links** (blocks, is blocked by, relates to, duplicates and
others; a dependency has a lag in working days), **Requirements** and **Files**. What it has not yet is a row of buttons:
**Sub-item**, **Link**, **Description**, **File**, **Branch**, **Requirement**. **Find** beside **Sub-item** puts an item that
is there under this one. In a search you type a key or some words.

Beside them, or below them on a small screen, are **People** (a group for each role and one for the followers; **Add**
puts someone on the item in a role or as a follower, and **Watch** makes you one), **Time** (your last entries and any
timer that runs; **All time** has everyone's), **Development** (branches, merge requests, commits and tags) and
**Related** (its requests and the other records it is on). The conversation is last.

**Requirements** lists the project's requirements the item meets and how (implements, fixes, tests,
deploys or delivers). **Link requirement** picks one of the project's, **Add requirement** records a new one and links
the item to it, and **Unlink** removes the link, for those who may change the item.

### History

The conversation shows each save of the item as one entry: who, when, and each thing it changed with its old
and new value, the assignees, labels, links and plan items included; a note written in the same save is under its changes.
Logged time, with the hours it left remaining, and, when the project uses code, the commits linked to the item are there too. The buttons above it show only
**Comments**, **Changes**, **Time** or **Commits**; your choice stays for every item. **Show the changes** opens the change of
the description line by line. A linked item, a parent or a project that you may not open is not named, and a client contact
sees only the status changes.

**Attach files** under a note sends files with it; a private note takes none. In a comment's menu, **Quote** starts a reply
with its text and **Copy link** copies an address that opens the item at that comment. The smile under another person's note
adds a reaction: like, thanks, insightful, agree or laugh. Nobody gets a notice of one, and a second click takes yours off.

Those who follow the item, its assignees and its reporter are told of a save made by someone else, in one notice that
lists its changes. A bulk change or an import gives one notice for all its items and the duplicates it completes with
them, with their number and the first five. A link between two items you are on gives one notice too. A note saved
together with changes is quoted in their notice, for those who may read it. Once you watch an item, **Notify me of**
in **People** chooses what you hear of (messages, notes, activities, changes); turning **changes** off there stops
these notices for an item you are assigned to or reported too. The topic **Work Item Changed** in **Notification
settings** says how they reach you.

### Private notes

**Log note** has a **Private** box for those who may write private notes, by default the project managers and
administrators. A private note is read by its author and by those who may read private notes, on the item's conversation
alone, where it is named **Private note** with a lock. A reply to one is private too. To anyone else, a client contact
included, it is not there: not in the conversation or its counts, in search, in the project's activity, in exports, nor
in a notice, even if they wrote it before they became a client contact. Someone mentioned in one who may not read it is
told nothing, and the message after **Log** says so.

Its author changes it; its author, or an administrator who may read it, deletes it, and the replies stay. It holds no files,
and it goes with the item when that is deleted. The two rights are **Record Note Private View** and **Record Note Private
Add**, granted apart to a user group in Admin.

### Visibility and who may change it

**General** shares an item with the project's client, **Work group** keeps it internal, and **Restricted** keeps it to
its people and the project's managers. The project's team, the item's owner and its assignees change it; others who
see it read it. A client contact sees the items shared with them, without bulk changes, adding, time or links.
