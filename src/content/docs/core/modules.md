---
title: Package Layout
---

```
src/siphai_core/
├── core/          # config, models, interfaces, services (aggregator)
├── integrations/  # elasticsearch, external (enrichment), telegram, slack, wazuh
├── agent/         # agent scaffolding (optional, unused by default)
└── utils/
```

## Conventions

- Services never raise; on error return `{"source": ..., "error": ...}`.
- Logging via inline `structlog.get_logger()`.
- Async tests use `pytest-asyncio` (`asyncio_mode = "auto"`).
