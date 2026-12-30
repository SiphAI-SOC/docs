---
title: Homebrew Installation
description: Install SiphAI-SOC CLI tools (atomic-installer, log-streamer, siphai-mcp) using Homebrew.
---

Official SiphAI-SOC CLI tools are distributed through the [`SiphAI-SOC/homebrew-tap`](https://github.com/SiphAI-SOC/homebrew-tap) repository.

## Prerequisites

- [Homebrew](https://brew.sh/) installed on macOS or Linux.

## Available Packages

| Formula | Description | Supported Platforms |
| --- | --- | --- |
| [`atomic-installer`](https://github.com/SiphAI-SOC/atomic-installer) | Single-binary CLI for user-local PowerShell and Atomic Red Team setup (includes bash/zsh/fish completions) | macOS (arm64), Linux (x86_64, arm64) |
| [`log-streamer`](https://github.com/SiphAI-SOC/log-streamer) | Synthetic ECS log generator and Elastic Security detection rule seeder (includes `.env.example` in `pkgshare`) | macOS (arm64), Linux (x86_64, arm64) |
| [`siphai-mcp`](https://github.com/SiphAI-SOC/mcp) | MCP server exposing `siphai-core` SOC workflows (Python virtualenv; includes `.env.example` in `pkgshare`) | macOS, Linux (Homebrew `python@3.14`) |

## Adding the Tap & Installing Packages

First, add and trust the tap:

```sh
brew tap siphai-soc/tap
brew trust siphai-soc/tap # required on Homebrew 7+
```

Install individual packages as needed:

```sh
brew install siphai-soc/tap/atomic-installer
brew install siphai-soc/tap/log-streamer
brew install siphai-soc/tap/siphai-mcp
```

Or install all packages in a single command:

```sh
brew install siphai-soc/tap/atomic-installer siphai-soc/tap/log-streamer siphai-soc/tap/siphai-mcp
```

## Post-Install Setup

- **`atomic-installer`**: Bash, Zsh, and Fish shell completions are installed automatically.
- **`log-streamer`**: A sample configuration file is installed at `$(brew --prefix)/share/log-streamer/.env.example`. Copy it to `.env` in your working directory and edit it before running `log-streamer`:

  ```sh
  cp "$(brew --prefix)/share/log-streamer/.env.example" .env
  ```

- **`siphai-mcp`**: A sample configuration file is installed at `$(brew --prefix)/share/siphai-mcp/.env.example`. Copy it to `.env` in your working directory and edit it before running `siphai-mcp`:

  ```sh
  cp "$(brew --prefix)/share/siphai-mcp/.env.example" .env
  ```

## Updating Packages

```sh
brew update
brew upgrade atomic-installer log-streamer siphai-mcp
```

## Uninstalling

```sh
brew uninstall atomic-installer log-streamer siphai-mcp
brew untap siphai-soc/tap
```
