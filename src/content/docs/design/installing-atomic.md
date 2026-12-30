---
title: Installing Atomic
---

# Installing Atomic Red Team

This guide documents how to set up [Atomic Red Team](https://atomicredteam.io/) — specifically the **Invoke-AtomicRedTeam** execution framework — on a development server. Atomic Red Team provides a library of security tests mapped to the MITRE ATT&CK framework, and Invoke-AtomicRedTeam is the PowerShell execution framework that runs those tests.

:::tip
The `atomic-installer` CLI automates this user-local PowerShell and Atomic Red Team setup and can be installed via [Homebrew](/docs/homebrew/).
:::

## Overview

The execution framework is **cross-platform** and runs on Windows, Linux, and macOS. It is built on PowerShell, so PowerShell (or PowerShell Core) must be installed first. The **minimum supported PowerShell version is 5.0**.

| Component | Role |
|-----------|------|
| PowerShell / PowerShell Core | Runtime required by the framework |
| Invoke-AtomicRedTeam | Execution framework that runs the atomic tests |
| Atomics Folder (optional) | Test definitions (YAML) and payloads downloaded from `atomic-red-team` |

## Prerequisites

- A Linux, macOS, or Windows machine (commands below are platform-specific).
- PowerShell installed (see Step 1 for Linux, or the platform-specific sections below).
- Outbound internet access to `github.com` and `www.powershellgallery.com`.

## Step 1 — Install PowerShell Core

PowerShell does not ship with Linux or macOS; it must be installed from the [official PowerShell releases](https://github.com/PowerShell/PowerShell/releases). The release page provides packages (`.tar.gz`, `.deb`, `.rpm`, `.pkg`) for every supported platform and CPU architecture (`x64`, `arm64`, ...).

### Linux example (arm64)

The following commands install PowerShell into the current user's `~/.local` directory. This example targets **PowerShell 7.6.4 for Linux on arm64**:

```bash
# 1. Create the installation directory
mkdir -p ~/.local/share/powershell

# 2. Move into it
cd ~/.local/share/powershell

# 3. Download the PowerShell binary archive for the target version/architecture
wget https://github.com/PowerShell/PowerShell/releases/download/v7.6.4/powershell-7.6.4-linux-arm64.tar.gz

# 4. Extract the archive
tar xaf powershell-7.6.4-linux-arm64.tar.gz

# 5. Expose the pwsh binary on PATH
mkdir -p ~/.local/bin
ln -s ~/.local/share/powershell/pwsh ~/.local/bin/pwsh
```

**What each step does:**

1. `mkdir -p ~/.local/share/powershell` — creates the install location (`-p` also creates any missing parent directories).
2. `cd ~/.local/share/powershell` — changes into the install directory.
3. `wget <url>` — downloads the PowerShell archive. **Adjust the URL to match your target version, operating system, and CPU architecture.** The archive name follows the pattern `powershell-<version>-<os>-<arch>.tar.gz` (e.g., `linux-x64`, `linux-arm64`, `osx-x64`, `osx-arm64`).
4. `tar xaf <archive>` — extracts the archive (the `a` flag auto-detects compression; the `f` flag specifies the file).
5. `ln -s ...` — creates a symbolic link so `pwsh` can be launched from anywhere. Ensure `~/.local/bin` is on your `PATH`; add `export PATH="$HOME/.local/bin:$PATH"` to your shell profile if needed.

**Verify the installation:**

```bash
pwsh --version
```

### Windows

PowerShell is pre-installed on Windows (version 5.1 by default). No additional setup is required.

### macOS

Download the appropriate package from the [PowerShell releases page](https://github.com/PowerShell/PowerShell/releases) — either the `.pkg` installer or the `osx-<arch>.tar.gz` archive — and install it. After installation, launch `pwsh` from a terminal.

## Step 2 — Install Invoke-AtomicRedTeam

Once `pwsh` is available, install the execution framework from inside a PowerShell session:

```bash
pwsh
```

Then, within the PowerShell prompt:

```powershell
IEX (IWR 'https://raw.githubusercontent.com/redcanaryco/invoke-atomicredteam/master/install-atomicredteam.ps1' -UseBasicParsing);
Install-AtomicRedTeam
```

**What this does:**

- `IWR '...'` (`Invoke-WebRequest`) downloads the installer script `install-atomicredteam.ps1` from the official repository.
- `-UseBasicParsing` makes the request work without a full web browser engine (required on Linux/macOS and older Windows PowerShell).
- `IEX` (`Invoke-Expression`) executes the downloaded script, defining the `Install-AtomicRedTeam` function.
- `Install-AtomicRedTeam` downloads and installs the execution framework to `~/AtomicRedTeam` on Linux/macOS or `C:\AtomicRedTeam` on Windows.

### Install the Atomics folder as well

The installer **does not** download the atomic test definitions by default. To also install the Atomics folder (test definitions + payloads), add the `-getAtomics` switch:

```powershell
Install-AtomicRedTeam -getAtomics
```

If a previous installation already exists on disk, add `-Force` to replace it:

```powershell
Install-AtomicRedTeam -getAtomics -Force
```

### Import the module

The `Install-AtomicRedTeam` method does not auto-import the module in every session. Import it explicitly:

```powershell
Import-Module "$HOME/AtomicRedTeam/invoke-atomicredteam/Invoke-AtomicRedTeam.psd1"
```

Alternatively, install from the PowerShell Gallery, which places the module in the default module folder so it can be loaded automatically:

```powershell
Install-Module -Name invoke-atomicredteam,powershell-yaml -Scope CurrentUser
```

## Platform-Specific Quick Reference

| Platform | PowerShell installation | Install framework |
|----------|-------------------------|-------------------|
| **Windows** | Built-in (5.1+). No action needed. | Run the `IEX ... Install-AtomicRedTeam` command directly from a PowerShell prompt. |
| **Linux** | Step 1 commands (adjust version/arch in the URL). | Launch `pwsh`, then run the `IEX ... Install-AtomicRedTeam` command. |
| **macOS** | Install the `.pkg` or `osx-<arch>.tar.gz` from the PowerShell releases page. | Launch `pwsh`, then run the `IEX ... Install-AtomicRedTeam` command. |

## Troubleshooting

- **"Running scripts is disabled on this system"** — start PowerShell with an execution policy bypass: `powershell -exec bypass`, or use one of the documented bypass methods, then retry.
- **"Could not create SSL/TLS secure channel."** — force TLS 1.2 before running the install commands:

  ```powershell
  [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
  ```

- **Missing PSRepository error during `Install-Module`** — register the default repository first:

  ```powershell
  Register-PSRepository -Default
  ```

- **`pwsh` not found after install** — verify `~/.local/bin` is on your `PATH`, or run `~/.local/share/powershell/pwsh` explicitly.

## References

- PowerShell releases: <https://github.com/PowerShell/PowerShell/releases>
- Installing Invoke-AtomicRedTeam (official wiki): <https://github.com/redcanaryco/invoke-atomicredteam/wiki/Installing-Invoke-AtomicRedTeam>
