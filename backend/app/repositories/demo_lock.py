"""Exclusive process lease for local JSON demos. Forked children may not serve."""
import ctypes
import hashlib
import os
import threading

_guard = threading.Lock()
_leases = {}


def _after_fork():
    global _guard, _leases
    # Closing the child's inherited descriptor does not unlock the parent's flock.
    for handle in _leases.values():
        os.close(handle)
    _leases = {}
    _guard = threading.Lock()


if hasattr(os, "register_at_fork"):
    os.register_at_fork(after_in_child=_after_fork)


def acquire_demo_directory(path):
    if int(os.getenv("WEB_CONCURRENCY", "1")) > 1 or "--preload" in os.getenv("GUNICORN_CMD_ARGS", ""):
        raise RuntimeError("JSON demo storage requires a single process. Configure MongoDB for workers.")
    key = str(path.resolve())
    identity = (os.getpid(), key.casefold() if os.name == "nt" else key)
    with _guard:
        if identity in _leases:
            return os.getpid()
        if os.name == "nt":
            from ctypes import wintypes
            kernel = ctypes.WinDLL("kernel32", use_last_error=True)
            kernel.CreateMutexW.argtypes = [ctypes.c_void_p, wintypes.BOOL, wintypes.LPCWSTR]
            kernel.CreateMutexW.restype = wintypes.HANDLE
            kernel.CloseHandle.argtypes = [wintypes.HANDLE]
            name = "Global\\GradPathDemo-" + hashlib.sha256(identity[1].encode()).hexdigest()
            # Existence of the named object is the lease. No thread owns a mutex.
            ctypes.set_last_error(0)
            handle = kernel.CreateMutexW(None, False, name)
            error = ctypes.get_last_error()
            if not handle:
                raise RuntimeError("Cannot lock JSON demo storage.")
            if error == 183:
                kernel.CloseHandle(handle)
                raise RuntimeError("JSON demo storage is already in use by another process.")
        else:
            import fcntl
            handle = os.open(key, os.O_RDONLY)
            try:
                fcntl.flock(handle, fcntl.LOCK_EX | fcntl.LOCK_NB)
            except OSError as exc:
                os.close(handle)
                raise RuntimeError("JSON demo storage is already in use by another process.") from exc
        _leases[identity] = handle
    return os.getpid()
