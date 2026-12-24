# Glossary Map

## Contexts

- [Skillset](./GLOSSARY.md): curates and ships the agent skills in the Glass plugin
- [Router](./packages/router/GLOSSARY.md): starts and steers Devin sessions from issue labels

## Relationships

- **Router → Skillset**: a **Skill label** names a **Skill**, which is either a **Pick** or a skill owned by the **Project**'s repo
- **Router ↔ Skillset**: **Skill**, **Pick**, **Issue** and **Issue tracker** mean the same thing in both, and are defined in Skillset
