---
title: Architecture
---

The SipHAI SOC agent is a SOC L1 AI agent. Code lives in the `siphai-soc/siphai-soc` repository; this site documents the shared libraries.

- `siphai-core`: reusable Python library (settings, models, services, integrations).
- `siphai-mcp`: MCP server adapter exposing core capabilities as tools.
