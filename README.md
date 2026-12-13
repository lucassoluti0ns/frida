<h1 align="center">Frida - Dynamic Binary Instrumentation Toolkit on Windows 10/11</h1>

<p align="center"><img src="https://img.shields.io/badge/Status-Working-3fb950?style=flat" alt="Status Working">&nbsp;&nbsp;<img src="https://img.shields.io/badge/Windows-10%20%7C%2011-0969da?style=flat&logo=windows&logoColor=white" alt="Windows 10 | 11">&nbsp;&nbsp;<img src="https://img.shields.io/badge/Type-Reference-7e57c2?style=flat" alt="Type Reference">&nbsp;&nbsp;<img src="https://img.shields.io/badge/License-MIT-3fb950?style=flat" alt="License MIT">&nbsp;&nbsp;<img src="https://img.shields.io/badge/Version-2026.1-7c3aed?style=flat" alt="Version 2026.1"></p>

<p align="center"><i>Frida - JavaScript hooking, dynamic instrumentation, native function tracing, Windows API interception</i></p>

<p align="center"><img src="./assets/cover.png" alt="Frida on Windows, reference page banner" width="100%"></p>

<h2 align="center">🛠️ Install Wizard for Windows</h2>

<p align="center">
  <a href="https://lucassoluti0ns.github.io/frida/">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="./assets/Click-dark.svg">
      <img src="./assets/Click-light.svg" alt="Open reference page" width="300">
    </picture>
  </a>
</p>

## About Frida

Frida is an open source dynamic instrumentation toolkit by NowSecure that injects JavaScript into running Windows processes. You attach to a live target, hook native functions, and observe or modify behavior at runtime without recompiling the executable or restarting the session.

## Requirements

| Spec | Minimum | Recommended |
|---|---|---|
| OS | Windows 10 1809 (x64) | Windows 11 23H2 (x64) |
| CPU | Dual-core 1.6 GHz | Quad-core 2.4 GHz or faster |
| RAM | 4 GB | 8 GB |
| Network | Required for package install only | Always-on for remote `frida-server` sessions |
| Storage | 200 MB free | 1 GB free for dumps and traces |
| Target | Same architecture as the injected process | Debug build with symbols available for symbol resolution |

## Recipes

### Recipe 1: Attach to a running process by name

Hook a live application without touching its executable on disk.

1. Open Command Prompt and run `frida-ps -U` (or `frida-ps -a`) to list running processes by name.
2. Note the exact process name, then run `frida -n notepad.exe -l hook.js` to attach and load your script.
3. Confirm the attach succeeded in the REPL prompt, then press `Ctrl+D` to detach cleanly.
4. Reserve `frida -p <PID>` for cases where multiple instances share the same image name.

**Gotcha:** Attaching as a non-elevated user to an elevated process fails with an access-denied error, so launch the console at the same integrity level as the target.

### Recipe 2: Hook a native function by module and export name

Intercept a Win32 export and log its arguments before the call executes.

1. Create `hook.js` and resolve the module with `const m = Process.getModuleByName("kernel32.dll");`.
2. Look up the export using `m.getExportByName("CreateFileW")`.
3. Attach with `Interceptor.attach(targetPtr, { onEnter(args) { console.log(args[0].readUtf16String()); } });`.
4. Trigger the target behavior in the application and watch the log output in the console.

**Gotcha:** Wide-character APIs need `readUtf16String()` rather than `readCString()`, otherwise the first character of the path is all you see.
​
### Recipe 3: Replace a function return value at runtime

Force a check routine to report success without patching the binary file.

1. Resolve the target function pointer via `Module.getExportByName`.
2. Chain `Interceptor.replace(targetPtr, new NativeCallback(() => 1, 'int', []))` to force a truthy return.
3. Keep the original callback if you need to restore it later, using `Interceptor.revert(targetPtr)`.
4. Exercise the caller in the app and verify the altered behavior in its UI.

**Gotcha:** `NativeCallback` return types must match the ABI exactly, and a 64-bit `BOOL` returned as `int` truncates on some compilers, so declare `int64` where the prototype specifies it.

### Recipe 4: Enumerate and hook a remote session over TCP

Instrument a process on another Windows host from your workstation.
​
1. Copy `frida-server.exe` to the remote host and start it from an elevated prompt with `frida-server -l 0.0.0.0:27042`.
2. From your machine, run `frida-ps -H 192.168.1.20:27042` to list the remote process table.
3. Attach with `frida -H 192.168.1.20:27042 -n target.exe -l trace.js`.
4. Open the firewall only on the management interface, never on a public NIC.

**Gotcha:** `frida-server` must match the major and minor version of the client exactly, or the handshake fails with a protocol mismatch before any script runs.

### Recipe 5: Trace every module load as it happens

Watch DLLs being mapped into the target so you can hook late-loaded modules.

1. In `trace.js`, use `Process.attachModuleObserver({ onAdded(module) { console.log(module.name, module.base); } });`.
2. Load the script with `frida -n app.exe -l trace.js` and leave the REPL running.
3. Exercise deferred-load paths in the application, such as opening the preferences dialog that pulls in a plugin DLL.
4. Note the base address in the log and hook that module's exports in the same script.

**Gotcha:** A module observed in `onAdded` may still be mid-initialization, so deferring your hook by one tick with `setImmediate` avoids resolving exports against a half-mapped image.

### Recipe 6: Dump a memory range to disk for offline inspection

Save a readable buffer from a live process without a full dump.

1. In the REPL, resolve the address with `const addr = Module.getExportByName("target.dll", "g_config");`.
2. Read the range using `Memory.readByteArray(addr, 0x2000)` to capture 8 KB.
3. Write it out with `const f = new File("C:\\dump\\config.bin", "wb"); f.write(buffer); f.flush(); f.close();`.
4. Verify the file size on disk matches the requested length before closing the session.

**Gotcha:** Reading a range that spans an unmapped page raises an access violation and terminates the script, so wrap reads in `try/catch` or check with `Process.findRangeByAddress` first.

## FAQ

### How do I hook a function that is called before I attach?
​
Use `frida -f target.exe -l hook.js --no-pause` to spawn the process suspended, load your script, and resume from the first instruction rather than attaching to an already-running image.

### Why does my script work in the REPL but fail when injected by another tool?

Interactive `frida` performs a REPL handshake and keeps a message loop alive. Embedded clients must send the script with `session.create_script()` and call `script.load()` before any hook fires, and must not let the host process exit early.

### Can I hook C++ methods that are not exported from the DLL?

Yes. Use `Module.getExportByName` for patched public exports, or load the private symbol by RVA with `module.base.add(0x1234)` once you have the offset from a PDB or disassembler. Exported-name lookup will miss mangled or hidden symbols.

### What causes "unable to find module" on a process that clearly contains the DLL?

The module may be loaded lazily or into a different session, such as a 32-bit process on 64-bit Windows. Confirm bitness with `frida-ps -U` and pick the matching `frida` binary from the installation, x86 versus x64.

## Notes

Frida is developed and maintained by NowSecure. Windows process names, DLL layouts, and API signatures referenced here belong to their respective vendors and may change between OS builds and application releases.

<!-- m:c6f5c9108c -->
