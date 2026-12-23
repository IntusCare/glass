# The whole document is stored as Context, treated as PHI, and never copyable

When a Redaction is made, the surrounding document (and the page address in a browser) is uploaded as its Context so that Redactions from the same place can be grouped. That document often holds PHI nobody selected, so we store it encrypted like a Redaction and the link page shows only its title and address. "Copy whole text" copies the Redactions on the page joined together, never the Context.

## Considered Options

- Copy the document with PHI put back: convenient, but lets any reader copy unredacted PHI from a source they may not have access to.
- Do not store the document at all: safest, but loses grouping and the record of where a Redaction came from.
