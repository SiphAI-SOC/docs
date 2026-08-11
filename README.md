# SipHAI

The Obsidian vault repository for the **SipHAI** project. Contains training materials, architectural design documents, and specifications for the SOC L1 AI agent project.

## What Is This?

This repository contains documentation only; no code lives here. Code is developed in the `siphai-soc/siphai-soc` repository under the `siphai-soc` organization, and this vault references that code.

## Structure

Folders are organized by content type. When adding new documents, follow the rules below:

| Folder | Contents |
|--------|----------|
| `design/` | Architecture, design, and development environment decisions; specifications |
| `training/` | Training materials prepared for the team's learning process |

- If a suitable subfolder exists for the topic, place the document there.
- If a new topic requires creating a subfolder, the folder name should clearly reflect its contents.
- Documents are grouped under the topic they belong to; the root directory is reserved for vault-wide files only.

## Authoritative Sources

- `design/software/mcp-pseudo-code.md` is the **authoritative document** for the MCP server + REST API specification. The LangChain AI Agent layer in the architecture diagram is out of scope.
- If a document conflicts with the specification, the authoritative document prevails.

## Important Notes

- `.obsidian/` (Obsidian configuration and plugins) is not tracked in version control.
- Development environment decisions are kept under `design/development/`.
