---
title: Homebrew Installation
description: Install siphai-mcp using Homebrew.
---

Official SiphAI-SOC CLI tools are distributed through the [`SiphAI-SOC/homebrew-tap`](https://github.com/SiphAI-SOC/homebrew-tap) repository.

## Prerequisites

- [Homebrew](https://brew.sh/) installed on macOS or Linux.

## Installing `siphai-mcp`

| Formula | Description | Supported Platforms |
| --- | --- | --- |
| [`siphai-mcp`](https://github.com/SiphAI-SOC/mcp) | MCP server exposing `siphai-core` SOC workflows (Python virtualenv; includes `.env.example` in `pkgshare`) | macOS, Linux (Homebrew `python@3.14`) |

First, add and trust the tap:

```sh
brew tap siphai-soc/tap
brew trust siphai-soc/tap # required on Homebrew 7+
```

Then install `siphai-mcp`:

```sh
brew install siphai-soc/tap/siphai-mcp
```

## Post-Install Setup

- **`siphai-mcp`**: A sample configuration file is installed at `$(brew --prefix)/share/siphai-mcp/.env.example`. Copy it to `.env` in your working directory and edit it before running `siphai-mcp`:

  ```sh
  cp "$(brew --prefix)/share/siphai-mcp/.env.example" .env
  ```

## Updating

```sh
brew update
brew upgrade siphai-mcp
```

## Uninstalling

```sh
brew uninstall siphai-mcp
brew untap siphai-soc/tap
```

## Development Tools

`atomic-installer` and `log-streamer` are only required for SiphAI-SOC development and testing. End users do not need to install these packages.

| Formula | Description | Supported Platforms |
| --- | --- | --- |
| [`atomic-installer`](https://github.com/SiphAI-SOC/atomic-installer) | Single-binary CLI for user-local PowerShell and Atomic Red Team setup (includes bash/zsh/fish completions) | macOS (arm64), Linux (x86_64, arm64) |
| [`log-streamer`](https://github.com/SiphAI-SOC/log-streamer) | Synthetic ECS log generator and Elastic Security detection rule seeder (includes `.env.example` in `pkgshare`) | macOS (arm64), Linux (x86_64, arm64) |

Assuming you have already added and trusted the tap (`brew tap siphai-soc/tap`), install them individually:

```sh
brew install siphai-soc/tap/atomic-installer
brew install siphai-soc/tap/log-streamer
```

Or install both in a single command:

```sh
brew install siphai-soc/tap/atomic-installer siphai-soc/tap/log-streamer
```

### Post-Install Notes

- **`atomic-installer`**: Bash, Zsh, and Fish shell completions are installed automatically.
- **`log-streamer`**: A sample configuration file is installed at `$(brew --prefix)/share/log-streamer/.env.example`. Copy it to `.env` in your working directory and edit it before running `log-streamer`:

  ```sh
  cp "$(brew --prefix)/share/log-streamer/.env.example" .env
  ```

### Updating & Uninstalling

```sh
brew update
brew upgrade atomic-installer log-streamer
```

```sh
brew uninstall atomic-installer log-streamer
```
