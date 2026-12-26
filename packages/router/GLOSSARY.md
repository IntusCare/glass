# Router

Runs skills against a project in Devin when labels are added to an issue in Jira or Linear. Terms shared with the skillset (**Skill**, **Pick**, **Issue**, **Issue tracker**) are defined in the [root glossary](../../GLOSSARY.md).

## Language

### Routing

**Router**:
The automation that handles **Router labels** in one Devin organization. There is one for no-phi work and one for secure work.

### Labels

**Router label**:
A label on the fixed list the router responds to. Every one starts with `r-` and is a **Model label**, a **Project label**, or a **Skill label**.
_Avoid_: command, tag

**Model label**:
A **Router label** that names the **Model** for an **Issue**'s **Session**, such as `r-ultra`.

**Project label**:
A **Router label** that names the **Project** for an **Issue** and starts its **Session**, such as `r-chomp` or `r-chomp-secure`.

**Skill label**:
A **Router label** that requests one **Skill run**, such as `r-eng-implement`.

### Work

**Model**:
The Devin agent mode a **Session** runs in, such as Normal or Ultra.
_Avoid_: mode (use only when quoting Devin)

**Project**:
A whole repository that a **Session** works in, such as `chomp`. A package nested inside a repository is not a **Project**.
_Avoid_: package, app

**Session**:
The one Devin session tied to an **Issue**, in which every **Skill run** for that **Issue** happens.

**Secure session**:
A **Session** in the secure Devin organization, started by a **Project label** ending in `-secure`.
_Avoid_: PHI session

**Skill run**:
One execution of a **Skill** in a **Session**, requested by adding a **Skill label**.

### Outcomes

**Lock**:
The permanent binding of a **Model** or **Project** to an **Issue**, made when its label succeeds.

**Rejection**:
The router's refusal of a **Router label**: a comment explaining the error, and removal of the label. A rejected label creates no **Lock**.
_Avoid_: failure, ignored label

## Relationships

- An **Issue** has at most one **Model**, one **Project** and one **Session**
- A **Session** has many **Skill runs**, one at a time

## Flagged ambiguities

- "project" could mean a repository, a Jira project, a Linear project, or a package. Resolved: a **Project** is a repository. Say "Jira project" or "Linear project" in full for the others.
- "model" and "mode" were both used for what Devin calls an agent mode. Resolved: **Model**.
