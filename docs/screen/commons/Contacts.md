## Contacts and contact books

Contacts are people and organizations. The **Directory** is the contacts of the business (customers, suppliers,
employees, their contacts), the same ones every other app shows. A **contact book** is a named collection of
contacts, with **groups** inside it. A **personal contact** is one that is only in your own books: nobody else sees it,
in Contacts or in any other app, and it is left out of the duplicate scan.

### The list

The list sits beside the open contact. **Show** chooses **All contacts**, **My contacts**, **Directory**, one of your
books, **Recently contacted** or **Not in a group**; a book shows its groups as chips. The search line finds by name,
email, phone or organization, and the letters jump through the alphabet. On a phone the list shows alone until you
choose a contact.

Selecting rows offers **Add to group**, **Add to book**, **Remove from this book** (in a book you may change),
**Export vCard**, **Export CSV**, **Merge two** (exactly two selected) and **Delete**. **Print** prints the list as
found as a contact sheet of up to 200 rows. **New contact** adds one, **Import** reads contacts from a CSV or vCard
file (at most 5,000 contacts and 10 MB), and **Find duplicates** opens Duplicates.

While one of your vaults is open, its private contacts are listed too, marked as private. They are decrypted in
your browser only and never reach the server's search, mail address completion or a phone's contacts.

### A contact

The header shows the photo, name, organization and title, and a star that marks a favorite. A personal contact says
**Private** and which book it is in. The actions:

- **Email** opens a message to the contact's email; **Chat** opens a chat with a contact who is a user.
- **New event** and **New task** open quick create, linked to the contact.
- Under **More**: **Add to a book or group**, **Merge with…**, **Add a photo** or **Change photo** (PNG, JPEG, GIF
  or WebP, at most 5 MB), **Export vCard**, **Print** (a printed card), **Link to a directory party** for a personal
  contact, and **Delete**.

The tabs are **Overview** (names, contact info with purposes, addresses with **View map**, organization and title,
relationships, books and groups, notes; for an employee a read-only directory card, the employee record being in
People), **Activity** (messages and notes), **Calendar** (events with the contact), **Tasks**, **Requests**, **Files**
and **Consent**. The contact info's purposes say what each email, phone or address is for; **Show expired** lists the
ones that ended.

An **employee's birthday, home phone, mobile phone and home address** are shown only to the employee and to HR, as in
People. Everyone else sees the employee with their work contacts, here and in the list, search, exports, printed cards,
duplicates, chat, mail address completion and a phone's contacts. An employee's **Primary Email** is left out too while
they have a **Work Email**, since it may be a personal address; without a work one it is shown. The same holds for someone
who was an employee before. A contact admin may still add a home or mobile number or a home address to an employee: it is
saved, and then shown to the employee and HR only. The Consent tab lists what was answered for such an address as
**Private to the employee**. Their birthday is changed by them or HR, in People.

An address may have a **Door or gate code**, which only the person who ships to it sees, in Warehouse. The form says that
one is on file, not which. When you change an address, leave the code empty to keep the one there is, enter a new one, or
tick **Remove the door or gate code**. Another street, number, unit, city, postal code, state or country removes it, since
it belongs to the old place; other capitals, punctuation or a usual abbreviation (St. for Street) do not.

### Books and sharing

Settings > Contact books lists your books and the ones shared with you. **New book** makes one, **Personal (only I see
it)** or **Shared (I choose who sees it)**; one of them is your default, where new personal contacts go. A book's
**Groups** are edited there. A shared book's **Share** gives a user or a user group **View and export**, **Edit
members and groups** or **Manage the book and its shares**; **Stop sharing** takes it back. Deleting a book (not your
default) removes its groups and shares; deleting a group leaves its contacts in the book.

Where this server offers it, a phone or contacts app signed in with your username and an app password (Settings >
Sync) reads the books from the address shown there. A contact made or changed on the device is a personal contact
of yours; a shared book is read on the device and changed here.

**Link to a directory party** makes a personal contact one your organization sees, or merges it into a directory
contact that is the same person or organization.

### Duplicates and merging

Duplicates (for contact admins) lists possible pairs among the directory, by reason: **Same email**, **Same phone**,
**Same name**, **Same address** or **Same identification**, with a score; **Run the scan** looks again. The scan
runs in the background, one at a time: the page shows it, and a notification tells you when it has ended. Narrow the list
by reason, book and **Minimum score**. Each pair is marked **Not a duplicate**, or opened with **Compare**.

**Compare and merge** shows both side by side. Choose which one to **Keep** and, for each field both have, which value
to keep, then **Merge**. The kept contact gets the other's emails, phones, addresses, books, groups, relationships,
tasks, events, requests and messages; the other is disabled. An account that the other signs in with is the kept
contact's from then on, and so are their calendars and those shared with them: a link to one of their own ends once the
kept contact has no open account any more. Of the working hours of two persons those of the kept contact count. A merge
cannot be undone, and is refused with its reason when the two are of different kinds or of different organizations.

Of two people, the kept one also gets what the other has as an employee: employments and assignments, pay and payslips, tax
statements, rates, time, attendance, shifts, leave, expense claims, reviews, goals, training, skills, qualifications,
applications, letters and holds of their records. The people they manage and what they are asked to approve follow too. No
amount, date or decision changes, and a request that waits for approval goes on waiting. What one person has only once is
joined: the level of a skill (an evaluation counts before what the person said, then the later one), a reminder, the tax
details, and an open week of time. Two weeks that were submitted or approved, two holds and the statements and overlapping
employments of the past stay as they are, since they are the record of what happened.

A merge of two people is refused while:

- both work for the same employer now or later: end one of the two employments;
- one of them is in a pay run that waits for approval or for payment: finish the run;
- both have a payslip of the same pay period and employer: pay history does not change, so these two stay apart;
- they have different rates for the same work, or different tax details: end one rate, make the details the same;
- both have time in one week, submitted or approved for one and open for the other: submit that week, or return the other;
- one manages the other, or answers in an open review of the other: choose somebody else for it;
- both are in one training session that is not completed: take one out of it.

### Who may change contacts

You change and delete your own personal contacts. Directory contacts are changed, merged and deleted by contact
admins; anyone else reads them. A Sales account editor also changes the names, emails, phones and addresses of a
contact of one of their accounts; an organization of your own business is changed only by a settings administrator.
A contact that other records refer to is disabled and taken out of its books rather than removed, and one with a user
account is not deleted. Another person's personal contact is not available.
