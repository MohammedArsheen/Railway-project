"""Local browser regression. Uses isolated synthetic/manual telemetry; no CCTV or external data."""
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import time
from urllib.request import Request, urlopen

from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[1]
BACKEND = "http://127.0.0.1:8000"
FRONTEND = "http://127.0.0.1:5173"


def wait_http(url, timeout=20):
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        try:
            with urlopen(url, timeout=1) as response:
                if response.status == 200:
                    return
        except OSError:
            time.sleep(0.2)
    raise RuntimeError(f"Local development server unavailable: {url}")


def post_observation(count):
    url = f"{BACKEND}/api/train/12635/coach/GS1?occupancy={count}&passenger_count={count}&source=synthetic"
    with urlopen(Request(url, method="POST", data=b""), timeout=3) as response:
        assert json.load(response)["passenger_count"] == count


def stop(p):
    if p and p.poll() is None:
        p.terminate()
        try:
            p.wait(timeout=5)
        except subprocess.TimeoutExpired:
            p.kill()
            p.wait()


def main():
    with tempfile.TemporaryDirectory() as directory:
        env = {**os.environ, "RAILVISION_DB": str(Path(directory) / "test.sqlite3")}
        api = frontend = None
        def start_api():
            return subprocess.Popen([sys.executable, "-m", "uvicorn", "main:app", "--host", "127.0.0.1", "--port", "8000"], cwd=ROOT/"backend", env=env)
        try:
            api = start_api()
            frontend = subprocess.Popen(["node", "node_modules/vite/bin/vite.js", "--host", "127.0.0.1", "--port", "5173", "--strictPort"], cwd=ROOT/"frontend")
            wait_http(BACKEND + "/api/health")
            wait_http(FRONTEND + "/api/health")
            with sync_playwright() as playwright:
                launch = {"headless": True, "args": ["--no-sandbox", "--disable-dev-shm-usage"]}
                if os.environ.get("RAILVISION_BROWSER_PATH"):
                    launch["executable_path"] = os.environ["RAILVISION_BROWSER_PATH"]
                browser = playwright.chromium.launch(**launch)
                page = browser.new_page(viewport={"width":1440,"height":1000})
                errors = []
                page.on("pageerror", lambda e: errors.append(str(e)))
                page.goto(FRONTEND, wait_until="domcontentloaded")
                expect(page.get_by_test_id("telemetry-status")).to_contain_text("API connected", timeout=15000)
                expect(page.locator(".schematic-coach-btn")).to_have_count(13)
                expect(page.get_by_test_id("coach-occupancy")).to_have_text("—")
                print("PASS: initial API layout has 13 coaches, with no invented occupancy", flush=True)

                post_observation(65)
                expect(page.get_by_test_id("coach-occupancy")).to_have_text("65%", timeout=10000)
                expect(page.get_by_test_id("coach-count")).to_have_text("65 / 100")
                expect(page.get_by_test_id("coach-source")).to_contain_text("Synthetic test")
                print("PASS: actual HTTP observation reaches the selected coach UI", flush=True)

                page.locator(".platform-select-dropdown").select_option("p1")
                expect(page.locator(".admin-track-row")).to_have_count(1)
                page.locator(".platform-select-dropdown").select_option("all")
                expect(page.locator(".admin-track-row")).to_have_count(5)
                page.locator(".schematic-coach-btn").filter(has_text="GS2").click()
                expect(page.get_by_test_id("coach-occupancy")).to_have_text("—")
                page.locator(".schematic-coach-btn").filter(has_text="GS1").click()
                expect(page.get_by_test_id("coach-occupancy")).to_have_text("65%")
                print("PASS: platform filter and coach selection are functional", flush=True)

                page.get_by_role("button", name="Illustrative demo").click()
                expect(page.get_by_test_id("telemetry-status")).to_contain_text("DEMO MODE")
                page.get_by_role("button", name="Demo peak").click()
                expect(page.get_by_test_id("coach-occupancy")).to_have_text("90%")
                page.get_by_role("button", name="API telemetry").click()
                expect(page.get_by_test_id("telemetry-status")).to_contain_text("API connected", timeout=10000)
                post_observation(65)
                expect(page.get_by_test_id("coach-occupancy")).to_have_text("65%", timeout=10000)
                print("PASS: explicit demo mode does not overwrite API readings", flush=True)

                page.get_by_test_id("coach-occupancy").scroll_into_view_if_needed()
                page.screenshot(path=str(ROOT/"railvision-verified-ui.png"), full_page=True)
                stop(api)
                api = None
                expect(page.get_by_test_id("telemetry-status")).to_contain_text("API offline", timeout=15000)
                expect(page.get_by_test_id("coach-occupancy")).to_have_text("—")
                print("PASS: disconnect displays OFFLINE and does not substitute simulated counts", flush=True)

                api = start_api()
                wait_http(BACKEND + "/api/health")
                with urlopen(BACKEND + "/api/train/12635", timeout=3) as response:
                    coach = json.load(response)["coaches"][0]
                assert coach["passenger_count"] == 65 and coach["source"] == "synthetic"
                post_observation(42)
                expect(page.get_by_test_id("telemetry-status")).to_contain_text("API connected", timeout=15000)
                expect(page.get_by_test_id("coach-occupancy")).to_have_text("42%", timeout=15000)
                print("PASS: SQLite persistence across restart and UI reconnect", flush=True)
                assert not errors, errors
                browser.close()
        finally:
            stop(frontend)
            stop(api)


if __name__ == "__main__":
    main()
