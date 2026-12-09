---
title: Overview
---

`siphai-core` is a Python library for SOC alert triage: Elasticsearch-backed alert/case access, IOC enrichment (VirusTotal, AbuseIPDB, GreyNoise), Redis caching/rate limiting, and alert aggregation.

It is a library, not an application. There is no bundled server, MCP endpoint, or bot. Import the services you need into your own app.
