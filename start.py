"""Single-command launcher for Robot Deployment Readiness & Spatial Compatibility.

Starts both:
  1. FastAPI backend  -> http://127.0.0.1:8000  (docs at /docs)
  2. React Vite UI    -> http://localhost:5173

Usage:
  python start.py   (or: npm start)
"""

import shutil
import subprocess
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent
BACKEND_DIR = ROOT / "backend"


def main() -> int:
    npm_cmd = shutil.which("npm.cmd") or shutil.which("npm")
    if not npm_cmd:
        print("Error: npm was not found on PATH. Please install Node.js.", file=sys.stderr)
        return 1

    print("============================================================")
    print("  Robot Deployment Readiness & Spatial Compatibility")
    print("  Assess Buildings. Match Robots. Enable Deployment.")
    print("------------------------------------------------------------")
    print("  Backend API : http://127.0.0.1:8000/docs")
    print("  Frontend UI : http://localhost:5173")
    print("  Press Ctrl+C to stop both servers.")
    print("============================================================\n")

    backend_proc = subprocess.Popen(
        [sys.executable, "-m", "uvicorn", "app.main:app", "--reload", "--port", "8000"],
        cwd=str(BACKEND_DIR),
    )
    frontend_proc = subprocess.Popen(
        [npm_cmd, "run", "dev"],
        cwd=str(ROOT),
    )

    try:
        while True:
            b_code = backend_proc.poll()
            f_code = frontend_proc.poll()
            if b_code is not None or f_code is not None:
                break
            time.sleep(0.5)
    except KeyboardInterrupt:
        print("\nShutting down backend and frontend...")
    finally:
        for proc in (backend_proc, frontend_proc):
            if proc.poll() is None:
                proc.terminate()
        for proc in (backend_proc, frontend_proc):
            try:
                proc.wait(timeout=5)
            except subprocess.TimeoutExpired:
                proc.kill()

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
