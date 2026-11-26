"""Start a process that keeps running after this helper exits.

The helper is used by the staging Quick Tunnel scripts so a path that contains
spaces is passed as one argument. It does not record request URLs.
"""

from __future__ import annotations

import subprocess
import sys

CREATE_NEW_PROCESS_GROUP = 0x00000200
DETACHED_PROCESS = 0x00000008
CREATE_BREAKAWAY_FROM_JOB = 0x01000000
CREATE_NO_WINDOW = 0x08000000


def main(argv: list[str]) -> int:
    if len(argv) < 3:
        print("usage: spawn_detached.py <logfile> <executable> [args...]", file=sys.stderr)
        return 2
    log_path = argv[1]
    command = argv[2:]
    flag_sets = (
        CREATE_NEW_PROCESS_GROUP | DETACHED_PROCESS | CREATE_BREAKAWAY_FROM_JOB | CREATE_NO_WINDOW,
        CREATE_NEW_PROCESS_GROUP | CREATE_NO_WINDOW,
    )
    log = open(log_path, "a", encoding="utf-8", errors="replace")
    try:
        last_error: OSError | None = None
        for flags in flag_sets:
            try:
                proc = subprocess.Popen(
                    command,
                    stdout=log,
                    stderr=subprocess.STDOUT,
                    stdin=subprocess.DEVNULL,
                    creationflags=flags,
                    close_fds=True,
                )
            except OSError as exc:
                last_error = exc
                continue
            print(proc.pid)
            return 0
        print(str(last_error or "could not start process"), file=sys.stderr)
        return 1
    finally:
        log.close()


if __name__ == "__main__":
    raise SystemExit(main(sys.argv))
