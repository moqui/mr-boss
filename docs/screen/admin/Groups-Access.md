## Groups, capabilities and access review

Access in IronStone BOSS is given through groups. A group is a bundle of grants: its members get its permissions and its
app gates (an app gate opens an app). Each app registers its bundles, such as an app's readers or its approvers, and a
person gets access by becoming a member of one. The Access area has **Groups**, **Capabilities** and **Row rules**, with
a group's page and the access review opened from them.

### Groups

Find groups by **Name or ID**, **App**, **Type** (registered bundles, custom groups, both, or other groups) and
**Permission**. The list shows each group's app, type, members, app gates, sign-in rules and markers:

- **Privileged**: only the group's own members may add or end its memberships.
- **Sealed grants**: it grants a sealed permission, which only a holder of that permission may grant, or give a
  membership in.

**New group** makes a custom group: an **Identifier**, a **Description** and a **Purpose** (such as a team, a job role
or a project). It starts with no members or grants, is never privileged, and takes its grants from the registered
bundles.

### A group's page

A group is the same in every organization: it has one set of grants, so a change of them, also of a custom group's, reaches
all of its members, those of organizations you do not administer among them. For access that only your own people should
get, make a custom group of its own.

The header shows the markers (registered bundle, custom, privileged, sealed grants, factor required, IP limited), the
member count, and **Access review** and **Compare** (Capabilities for this group). When you may not change the group,
the reason is shown under the header.

- **Profile**: **Description**, a custom group's **Purpose**, **Factor required** (members must complete a second factor
  to sign in) and **Allowed IPs**, saved with a reason.
- **Members**: **Add member** gives the group from a date, until a date or open; **End** ends a membership from a date
  and keeps it on record. Only members who work for your organizations are named; the others are counted. A member who
  also works, or starts later, for an organization you do not administer is added or ended by an administrator of every
  organization that person works for (with all organizations chosen), one who is limited to no organization, or a holder
  of `ADMIN_IDENTITY_GLOBAL`. A group for people from outside, such as the village's visitors, is given by an instance
  administrator: type a part of the customer's name, username or address, as nothing is listed before. Who works here, or
  will, or is in a group that is not for customers is not found, and is refused with the reason if asked for otherwise. For
  anybody else **Add member** is off and says why. Who registered at a public site is found once the code from the mail has
  been entered. When a member comes to work for you, end the membership: until then their account stays one from outside,
  with no Assist, record rooms or drives, which whoever invites or hires them is told. Where a single sign-on gives the group, take the role away in the directory too, as the next
  sign-in gives it again. The group is offered for no account of staff and in no invitation. The
  dialog says what is still checked for a member.
- **Capabilities**: the permissions granted, each with its kind and whether it is sealed, and the app gates with their
  row rules. **Grant** chooses a registered bundle and the whole bundle, one of its permissions or one of its app gates;
  **Preview** shows the effect, and **Apply** makes the change with a reason. **End** ends a grant the same way.
- **Preferences**: defaults for the members, such as a setting's value, with a **Priority** that wins when a member's
  groups disagree.

### Capabilities

Capabilities shows what groups hold, by app: choose an **App**, up to eight **Groups**, a **Kind**, and **Show as** a
matrix or a list (the list on a phone and in the terminal). A launcher opens an app and grants nothing in it; view,
change, export and sensitive values are each granted on their own. A cell reads **Granted** (with an end date when it
has one), **From** a later date, **Not granted**, or an advanced rule.

**Grant** or **End** on a cell adds it to the **Proposed changes**, which show each change's effect; **Withdraw** takes
it back out. **Apply** (with a reason, after a confirmation naming the count) changes each group on its own: a group
that is refused keeps its changes proposed with the reason, and the others apply. **Advanced rules (read only)** lists
what the groups hold that no registered bundle describes; an instance administrator changes those in System.

### Row rules

A row rule narrows the records a group's members read through an app, for example to their own organizations. Rules come
with a registered bundle's app gate. **Rules in effect** lists each rule with its group, app gate, state (**Bound** or
**Not bound**) and source. **Bind** adds a missing rule that the bundle registers, with a reason; it takes effect at
once. Writing a new rule or removing one is done by an instance administrator.

### Access review

The access review lists, as of a date and time (**As of**, empty for now), each group's permission grants, app gates
with their row rules and members, with from and until dates. Sealed grants are marked, and each group notes whether it
is privileged, how many sealed grants it has and how many members are not listed. **Print** gives it as a record; the
list exports as CSV. Open it from Capabilities with groups or an app chosen, or from a group's page.

### Rules every change follows

- Grants come only from registered bundles you may assign. The bundles of Admin, each app's administrator bundle, and
  those that open pay, personnel records, cases, people reports, or paying, approving or reporting money are assigned by
  an access administrator, who also changes the sign-in of the people who hold them.
- A sealed permission is granted only by someone who holds it; a privileged group's membership only by its members.
- A change that would leave no administrator who can still sign in, now or at a date it names, is refused.
- A grant changed by someone else since you opened it is refused; open it again.

A refused change is shown with its reason and nothing is written.

### Who may do what

The Access area is for access administrators and the Admin administrator. Any change also needs access management, which
is itself a sealed permission. Explaining why one person may or may not do something is not available yet: read their
groups on the user's page and the groups' capabilities here.
