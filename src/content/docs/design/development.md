---
title: Development
---

# Development Environment Decisions

This document records the decisions and conventions for the development environment shared by the team.

## Shared ELK Stack

A single shared Elastic stack (Elasticsearch, Kibana, Fleet Server) is provisioned for the whole team. It is the one and only development Elasticsearch instance; no per-developer instances are spun up.

### Components

All three components run on the same server:

| Component       | Purpose                                                                |
|-----------------|------------------------------------------------------------------------|
| Elasticsearch   | Stores and indexes logs, alerts, and other test data                   |
| Kibana          | Web UI for exploring Elasticsearch data, dashboards, and management    |
| Fleet Server    | Manages agents (e.g., Elastic Agents) and their integration policies   |

### Access

| Component     | Endpoint                                                              |
| ------------- | --------------------------------------------------------------------- |
| Elasticsearch | `https://<PUBLIC_IP>:<ES_PORT>` (via public IP and dedicated port)    |
| Fleet Server  | `https://<PUBLIC_IP>:<FLEET_PORT>` (via public IP and dedicated port) |
| Kibana        | `https://kib.ofesec.net`                                              |

### Usage

Anyone on the team may use this stack for development purposes:

- **Generating test data** — produce test logs and ship them to Elasticsearch.
- **Exploring existing data** — query logs, alerts, and any other data already ingested into the cluster.

### Notes

- This is a shared resource: be mindful of other team members when running heavy queries or ingesting large volumes of data.
- Treat credentials and indices as shared; avoid destructive operations (deleting/recreating indices) unless coordinated with the team.
