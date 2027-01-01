"""Edge telemetry client; real observations never silently become simulated data."""
import argparse
import math
import os
import time
from pathlib import Path
from urllib.parse import quote, urlencode
from urllib.request import Request, urlopen
from urllib.error import URLError
import json
import yaml


class RailVisionEdgeAI:
    def __init__(self, config_path):
        with open(config_path, encoding="utf-8") as f:
            self.config = yaml.safe_load(f)
        system, server, constraints = self.config["system"], self.config["server"], self.config["constraints"]
        self.train_id = str(system["train_id"])
        self.coach_id = str(system["coach_id"])
        self.update_interval = float(system["update_interval_seconds"])
        self.api_url = server["api_url"].rstrip("/")
        self.timeout = float(server["timeout_seconds"])
        self.max_capacity = int(constraints["max_capacity"])
        if not self.train_id or not self.coach_id or self.max_capacity <= 0 or self.update_interval <= 0:
            raise ValueError("Invalid train, coach, capacity or update interval.")
        self.model = None

    def send_metadata(self, passenger_count, source, model_name=None, inference_ms=None):
        count = int(passenger_count)
        if count < 0:
            raise ValueError("Passenger count cannot be negative")
        params = {
            "occupancy": min(100, round(count * 100 / self.max_capacity)),
            "passenger_count": count, "source": source,
        }
        if model_name:
            params["model_name"] = model_name
        if inference_ms is not None:
            params["inference_ms"] = round(inference_ms, 2)
        url = f"{self.api_url}/{quote(self.train_id, safe='')}/coach/{quote(self.coach_id, safe='')}?{urlencode(params)}"
        try:
            with urlopen(Request(url, method="POST", data=b""), timeout=self.timeout) as response:
                data = json.load(response)
            print(f"[{source}] Server accepted coach {data['coach_id']}: {count} passengers", flush=True)
            return True
        except (URLError, OSError, ValueError, KeyError):
            print("Telemetry not accepted; check API, coach mapping and capacity.", flush=True)
            return False

    def run_demo(self, once=False):
        """Explicit synthetic mode; no camera, ML inference or fake live labels."""
        print("SYNTHETIC DEMO — no camera or model used.", flush=True)
        i = 0
        while True:
            fraction = [0.25, 0.65, 0.90, 0.40][i % 4]
            accepted = self.send_metadata(round(self.max_capacity * fraction), "synthetic")
            if once:
                return 0 if accepted else 1
            i += 1
            time.sleep(self.update_interval)

    def capture_and_process(self, input_source, source, once=False):
        """Real inference on explicitly selected video/camera. Failure stops or retries without invented data."""
        try:
            import cv2
            from ultralytics import YOLO
        except ImportError as exc:
            raise RuntimeError("Real inference needs OpenCV and Ultralytics. Install the camera requirements.") from exc
        if source == "recorded" and not Path(input_source).is_file():
            raise ValueError("The selected video file does not exist.")
        model_cfg = self.config["model"]
        self.model = YOLO(model_cfg["weights_path"])
        model_name = Path(model_cfg["weights_path"]).name
        cap = None
        last_publish = -math.inf
        try:
            while True:
                if cap is None:
                    cap = cv2.VideoCapture(input_source)
                    if not cap.isOpened():
                        cap.release()
                        cap = None
                        if source == "recorded":
                            raise RuntimeError("Unable to open selected video.")
                        print("Camera unavailable; retrying without publishing invented values.", flush=True)
                        if once:
                            return 1
                        time.sleep(2)
                        continue
                ok, frame = cap.read()
                if not ok:
                    cap.release()
                    cap = None
                    if source == "recorded":
                        print("Recorded video finished.", flush=True)
                        return 0
                    print("Camera disconnected; no observation published.", flush=True)
                    if once:
                        return 1
                    time.sleep(2)
                    continue
                start = time.perf_counter()
                results = self.model.predict(source=frame, classes=[0],
                    conf=float(model_cfg["confidence_threshold"]), device=model_cfg.get("device", "cpu"), verbose=False)
                inference_ms = (time.perf_counter() - start) * 1000
                if not results or results[0].boxes is None:
                    print("No valid model result; no observation published.", flush=True)
                    if once:
                        return 1
                    continue
                count = len(results[0].boxes)
                now = time.monotonic()
                if now - last_publish >= self.update_interval:
                    accepted = self.send_metadata(count, source, model_name, inference_ms)
                    last_publish = now
                    if once:
                        return 0 if accepted else 1
        finally:
            if cap is not None:
                cap.release()


def main():
    parser = argparse.ArgumentParser(description="RailVision — select a real input or explicit synthetic demo.")
    parser.add_argument("--config", default=str(Path(__file__).with_name("config.yaml")))
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument("--demo", action="store_true", help="Explicitly send synthetic telemetry")
    mode.add_argument("--video", help="Path to an authorized local recording")
    mode.add_argument("--camera", action="store_true", help="Use authorized source from local config or environment")
    parser.add_argument("--once", action="store_true", help="Send one observation and exit")
    args = parser.parse_args()
    try:
        edge = RailVisionEdgeAI(args.config)
        if args.demo:
            return edge.run_demo(args.once)
        if args.video:
            return edge.capture_and_process(args.video, "recorded", args.once)
        camera = os.environ.get("RAILVISION_CAMERA") or edge.config["camera"].get("source")
        if camera is None or camera == "":
            raise ValueError("Configure an authorized camera source locally; none is configured.")
        if isinstance(camera, str) and camera.isdigit():
            camera = int(camera)
        return edge.capture_and_process(camera, "camera", args.once)
    except (ValueError, RuntimeError, OSError, KeyError) as exc:
        print(f"RailVision stopped: {exc}", flush=True)
        return 1
    except KeyboardInterrupt:
        return 0


if __name__ == "__main__":
    raise SystemExit(main())
