"""Run the React DOM integration regression against the local real FastAPI + Vite proxy."""
import os
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import time
from urllib.request import urlopen

ROOT = Path(__file__).resolve().parents[1]
PORT = "5173"


def wait_http(url):
    deadline = time.monotonic() + 20
    while time.monotonic() < deadline:
        try:
            with urlopen(url, timeout=1) as response:
                if response.status == 200:
                    return
        except OSError:
            time.sleep(0.15)
    raise RuntimeError("Local server unavailable: " + url)


def stop(proc):
    if proc and proc.poll() is None:
        proc.terminate()
        try:
            proc.wait(timeout=5)
        except subprocess.TimeoutExpired:
            proc.kill()
            proc.wait()


def main():
    with tempfile.TemporaryDirectory() as temp:
        api = web = None
        try:
            env = {**os.environ, "RAILVISION_DB": str(Path(temp)/"state.sqlite3")}
            api = subprocess.Popen([sys.executable, "-m", "uvicorn", "main:app", "--host", "127.0.0.1", "--port", "8000"], cwd=ROOT/"backend", env=env)
            web = subprocess.Popen(["node", "node_modules/vite/bin/vite.js", "--host", "127.0.0.1", "--port", PORT, "--strictPort"], cwd=ROOT/"frontend")
            wait_http("http://127.0.0.1:8000/api/health")
            wait_http("http://127.0.0.1:"+PORT+"/api/health")
            result = subprocess.call(["node","node_modules/vitest/vitest.mjs","run","src/App.integration.test.jsx"], cwd=ROOT/"frontend",
                env={**env, "RAILVISION_TEST_BASE":"http://127.0.0.1:"+PORT})
            if result:
                return result
            stop(api)
            api = subprocess.Popen([sys.executable, "-m", "uvicorn", "main:app", "--host", "127.0.0.1", "--port", "8000"], cwd=ROOT/"backend", env=env)
            wait_http("http://127.0.0.1:8000/api/health")
            with urlopen("http://127.0.0.1:8000/api/train/12635") as response:
                coach = json.load(response)["coaches"][0]
            assert coach["passenger_count"] == 42 and coach["source"] == "synthetic"
            print("PASS: actual API process restart preserved the stored observation", flush=True)
            subprocess.check_call([sys.executable, str(ROOT/"edge_ai/inference.py"), "--demo", "--once"], cwd=ROOT)
            with urlopen("http://127.0.0.1:8000/api/train/12635") as response:
                accepted = json.load(response)["coaches"][0]
            assert accepted["passenger_count"] == 25 and accepted["source"] == "synthetic"
            result = subprocess.run([sys.executable, str(ROOT/"edge_ai/inference.py"), "--camera", "--once"], cwd=ROOT,
                env={**env, "RAILVISION_CAMERA":""})
            assert result.returncode != 0
            with urlopen("http://127.0.0.1:8000/api/train/12635") as response:
                assert json.load(response)["coaches"][0] == accepted
            print("PASS: explicit edge demo sends synthetic data; missing camera cannot generate fake telemetry", flush=True)
            return 0
        finally:
            stop(web)
            stop(api)


if __name__ == "__main__":
    raise SystemExit(main())
