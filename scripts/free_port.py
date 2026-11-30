"""Wypisuje pierwszy wolny port TCP od 8000 (używane przez start.bat)."""
import socket


def free_port(start: int = 8000, end: int = 8100) -> int:
    for port in range(start, end):
        with socket.socket() as s:
            if s.connect_ex(("127.0.0.1", port)) != 0:
                return port
    return start


if __name__ == "__main__":
    print(free_port())
