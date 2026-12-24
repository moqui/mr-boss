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

The detail shows the stages with the next move as its main button, and Hold and Cancel beside it. A move the flow
does not have is refused with the flow's message, on the board too. A done item keeps a **Resolution** (Completed,
Won't Complete, Duplicate and others), set in **Edit**. In a project whose settings say so, a merge request moves its
items to In Review when opened and to Complete when merged, and a commit with a fixes keyword completes its item.

An item is not completed while a sub-item is open or an item it is blocked by is, and not cancelled while a sub-item is
open: the message names them, and only counts those you may not see. This holds wherever the status is changed. A bulk
change takes the selected sub-items and blockers first, so a parent and its sub-items can be completed together.
Completing an item completes its duplicates right after it, with the same resolution; one that may not be completed, that
repeats, or that you may not change stays open, and the message names it as a duplicate and says why. A client contact, or someone in a public issue
tracker, is told only that other work is still open.

Settings › Workflows (managers) shows each flow with the projects using it, its moves (**Add or rename a move**,
**Remove**) and the work statuses with their sequence and color. All organizations on the server share the statuses and flows,
and the labels of no organization: where there are several, a Projects administrator who is not limited to one of them makes
and changes them, and the pages leave the buttons out for others. The moves of the Default flow are an administrator's of
Projects to change in any case, those of another app's flow are changed in Tools, and a move that a flow keeps for a
permission is not added without it.

### Finding work

The list's chips are **Open**, **Assigned to me**, **Reported by me**, **Watching**, **Unassigned**, **Due this
week**, **Overdue**, **Recently changed**, **Done** and **All**. **Find** narrows by text or key, project, type,
status, priority band, assignee, milestone, release, sprint, label, an item it is under, top-level only, due, visibility
and repeating; saved finds keep a find, and typing a key offers to open that item. The totals of estimated, remaining
and actual hours of the find show above the rows.

The views show the same find:

- **List**, with columns to choose, CSV and XLSX export, and due and priority changed in place.
- **Board**, by status along each item's flow, or grouped by assignee, priority, sprint, milestone or release; a drag
  sets that field.
- **Calendar**, by due date; a drag moves the due date.
- **Tree**, the work breakdown with each branch's roll-ups; a parent the find leaves out is shown muted. A drag, or
  Tab and Shift+Tab, moves an item under another or back up.

**Peek** opens a row beside the list on a wide screen, with **Open full** for the whole detail.

The add row at the top takes type, title, assignee, project and sprint. Selected rows take **Assign**, **Unassign**,
**Status**, **Priority**, **Due**, **Milestone**, **Release**, **Sprint**, **Label**, **Unlabel**, **Visibility**,
**Move to project**, **Move under** and **Delete** (the item's owner or a manager). Each item changes on its own: one
refused is named and the others go on. A project's Work items tab is this list with the project fixed.

### The work item

Above the title is the item's path: the project and each item above it. The facts row shows assignees, due,
priority, the estimate (and with sub-items), milestone, release, sprint, labels and the repeat rule.

- **Start timer** or **Stop timer**, **Assign to me**, **Edit** (every field, the due date, the parent and plan items
  included) and **Reassign**; under **More**, **Repeat**, **Watch**, **Move to project** (with its sub-items), Create
  branch (when the project uses code), Clone, Convert to request and Delete. **Clone** gives the copy the project's next
  number, and is for those who may add items to the project.
- **Delete** is for the owner or the project's manager, and is refused for an item with time logged, sub-items,
  comments or files: cancel it instead.
- **Repeat** makes the next item when one is completed or cancelled, counted from the due date or the day it is
  completed; **Stop repeating** keeps the items made.

The tabs are **Overview** (description, details, labels, requests, requirements, linked records, people and the
conversation),
**Sub-items** (the subtree with its roll-ups and an add row), **Links** (blocks, is blocked by, relates to,
duplicates and others; a dependency has a lag in working days), **Development** (branches, merge requests, commits
and tags, when the project uses code), **Time** (your entries and everyone's on the item) and **Files**.

On the Overview, **Requirements** lists the project's requirements the item meets and how (implements, fixes, tests,
deploys or delivers). **Link requirement** picks one of the project's, **Add requirement** records a new one and links
the item to it, and **Unlink** removes the link, for those who may change the item.

### History

The conversation shows each save of the item as one entry: who, when, and each thing it changed with its old
and new value, the assignees, labels, links and plan items included; a note written in the same save is under its changes.
Logged time, with the hours it left remaining, and, when the project uses code, the commits linked to the item are there too. The buttons above it show only
**Comments**, **Changes**, **Time** or **Commits**; your choice stays for every item.

**Attach files** under a note sends files with it; a private note takes none. In a comment's menu, **Quote** starts a reply
with its text and **Copy link** copies an address that opens the item at that comment. The smile under another person's note
adds a reaction: like, thanks, insightful, agree or laugh. Nobody gets a notice of one, and a second click takes yours off. **Show the changes** opens the change of the
description line by line. A linked item, a parent or a project that you may not open is not named, and a client contact
sees only the status changes.

Those who follow the item, its assignees and its reporter are told of a save made by someone else, in one notice that
lists its changes. A bulk change or an import gives one notice for all its items and the duplicates it completes with
them, with their number and the first five. A link between two items you are on gives one notice too. A note saved
together with changes is quoted in their notice, for those who may read it.
**Follow** in the conversation chooses what you hear of (messages, notes, activities, changes); turning **changes** off
there stops these notices for an item you are assigned to or reported too. The topic **Work Item Changed** in
**Notification settings** says how they reach you.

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
