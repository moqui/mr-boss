## Admin overview

Admin is where the people, access and setup of the business are administered: staff accounts and invitations, groups and
what they grant, sign-in security, organizations and settings, integrations and mail, jobs and health, imports and
backups, and the audit record. It is for the system administrator and for people given one part of that work.

### Who opens what

Each person sees only the areas their role opens, and in each area only the organizations they administer. An
organization's administrator manages that organization's staff and access; a change to a whole account that also works
for another organization needs instance-wide identity authority. Every screen and action checks its own permission, so
opening an area does not by itself allow its changes.

- **Administrative reader**: Home's summaries and Operations' Health and Monitoring, read only.
- **Identity operator**: Users (accounts, invitations, sessions and lifecycle).
- **Access administrator**: Access (groups, capabilities, row rules and the access review) and Security.
- **Configuration administrator**: Settings' organizations, Constitution, instance settings and localization, Security
  and the notification topics.
- **Integration administrator**: Integrations, Mail and protocols, and Security.
- **Operations operator**: Operations, the system messages, and the protocols, mail queue and server configuration of
  Mail and protocols.
- **Data operator**: Data's imports and exports; the **backup operator**: Backups.
- **Audit reader**: Audit.
- **Admin administrator**: every area, and Agents.
- **Instance administrator**: System as well.

The Settings index is open to every BOSS user; each setting on it opens only for those who may change it.

### Home

Home starts with shortcuts to the areas you open: Health, Monitoring, Users, Settings, Agents, System, and Tools when
your own access opens it. For an administrative reader it then shows:

- **Needs attention**: the failing and warning checks you may read, worst first, each with its source, summary,
  severity, when it was checked and a Fix link to the place that resolves it, when you may open that place.
- **Setup checks**: the instance's first-run checks, such as an outgoing mail server, a daily backup and its off-site
  copy, report delivery, a sign-in factor for every administrator, and job runs that fail or run late.
- **Health**: failed job runs, unresolved transports, backup coverage and sign-in failures; each card opens the list
  behind it.

A check that could not run is named under "Could not be checked"; the others still show. There is no Fix all: each item
is fixed where it belongs. Without the reader role, Home says the summaries are shown to administrative readers.

### The areas

**Users**, **Access**, **Security**, **Settings**, **Integrations**, **Mail and protocols**, **Operations**, **Data**,
**Audit** and **Agents** are Admin's areas, in that order on the menu. Several of them show the framework's own
administration screens (jobs, capabilities, row rules, sign-in policy, exports and others) inside Admin. There they
offer only what a delegated administrator may do, scoped to your organizations; a group's privileged or sealed grants
and the last usable administrator stay protected whoever acts.

### System

**System** is the framework's own administration app, whole, for the instance administrator alone. It holds what has no
organization or business owner in it and what changes records directly, with no delegation rule or review: any group,
permission or authorization, any user's account, and records no registered setting covers. Use Admin's areas for
ordinary work and System only for what they do not offer.

### Shortcuts and Assist

Invite users is in the quick create and the command palette, which also finds the users, groups and organizations you
administer. In the Admin keymap, `g a` opens Home, `g o` Monitoring, `g n` Agents and `g y` System, each only when it
opens to you. Assist offers "What is failing?" on Health, "Why can't this user sign in?" on a user and "What can members
do?" on a group, answered with your own permissions; "Log as note" files an answer as a note on the user or group.
