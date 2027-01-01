"""Casting, script parsing and caching. No model and no ffmpeg: the engine and encoder are stand-ins."""
import json
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import make_audio as tool  # noqa: E402

VOICES = tool.load_voices()


class Engine:
    def __init__(self):
        self.calls = []

    def create(self, text, voice, speed):
        self.calls.append((text, voice, speed))
        return [0.1] * 1000, 1000  # one second


def encode(samples, rate, target):
    target.write_bytes(b"mp3")


class Casting(unittest.TestCase):
    def test_valeria_accent_and_stability(self):
        a = tool.cast_voices(["Receptionist", "Valeria"], "course1", VOICES)
        b = tool.cast_voices(["Valeria", "Receptionist", "Sam"], "course1", VOICES)
        self.assertEqual(a["Valeria"], "af_heart")
        self.assertEqual(a["Receptionist"], b["Receptionist"])
        self.assertTrue(a["Receptionist"].startswith("a"))
        c = tool.cast_voices(["Laura", "Woman", "Valeria"], "advanced", VOICES)
        self.assertEqual(c["Valeria"], "af_heart")
        self.assertTrue(c["Laura"].startswith("bf_") and c["Woman"].startswith("bf_"))

    def test_gender_guess_and_no_shared_voices(self):
        self.assertEqual(tool.gender_of("Mrs. Lee", VOICES), "female")
        self.assertEqual(tool.gender_of("Derek", VOICES), "male")
        names = ["Amy", "Anna", "Carol", "Claire", "Derek", "Mike"]  # more women than female voices
        for course in ("course1", "advanced"):
            cast = tool.cast_voices(names, course, VOICES)
            self.assertEqual(len(set(cast.values())), len(names))


class Text(unittest.TestCase):
    def test_cleaning_and_pauses(self):
        self.assertEqual(tool.clean_text("(laughs) Oh, **really** [pause] ?"), "Oh, really?")
        self.assertEqual(tool.split_pauses("Well… I suppose... yes."), ["Well", "I suppose", "yes."])
        self.assertEqual(tool.split_pauses("…"), [])

    def test_scripts_with_and_without_speakers(self):
        turns = tool.parse_script("# Track 1\n**Ana:** Hi there.\nBen: Hello!\n\nThe line goes dead.\nNote: read twice.")
        self.assertEqual([who for who, _ in turns], ["Ana", "Ben", "Narrator", "Narrator"])


class Generation(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.content = Path(self.tmp.name)
        self.out = self.content / "audio"
        self.out.mkdir()
        folder = self.content / "course1" / "a1"
        folder.mkdir(parents=True)
        self.unit = folder / "a1-01.reallife.json"
        self.write("Hi!")
        exams = self.content / "exams"
        exams.mkdir()
        (exams / "a1-progress.json").write_text(json.dumps({"level": "A1", "parts": [{"title": "Listening", "script": "Man: Hello."}]}))

    def tearDown(self):
        self.tmp.cleanup()

    def write(self, first):
        self.unit.write_text(json.dumps({"id": "a1-01", "sections": [{"id": "dialogue-1", "type": "dialogue", "lines": [
            {"speaker": "Sam", "text": first}, {"note": "Later"}, {"speaker": "Sam", "text": "And… bye."},
            {"speaker": "Valeria", "text": "Bye."}]}]}))

    def run_tool(self, engine, **options):
        jobs = tool.collect_jobs(self.content, VOICES, **options)
        return tool.generate(jobs, self.out, lambda: engine, encode=encode, log=lambda *_: None)

    def test_job_selection(self):
        jobs = tool.collect_jobs(self.content, VOICES)
        self.assertEqual([(j["unit"], j["section"]) for j in jobs], [("a1-01", "dialogue-1"), ("a1-progress", "part-1")])
        self.assertEqual(jobs[0]["speed"], 0.9)
        self.assertEqual(len(tool.collect_jobs(self.content, VOICES, units=["a1-01"])), 1)
        self.assertEqual(len(tool.collect_jobs(self.content, VOICES, units=["a1"])), 2)
        self.assertEqual(len(tool.collect_jobs(self.content, VOICES, kinds=["exam"])), 1)

    def test_cues_gaps_and_cache(self):
        try:
            import numpy  # noqa: F401
        except ImportError:
            self.skipTest("numpy is not installed")
        engine = Engine()
        self.assertEqual(self.run_tool(engine), (2, 0, 0))
        cues = json.loads((self.out / "a1-01" / "dialogue-1.cues.json").read_text())
        self.assertEqual([c["line"] for c in cues], [0, 2, 3])
        self.assertEqual(cues[1]["start"], 1.3)  # same speaker: 300 ms
        self.assertEqual(cues[1]["end"], 3.7)  # two pieces and the ellipsis pause
        self.assertEqual(cues[2]["start"], 4.2)  # new speaker: 500 ms
        calls = len(engine.calls)
        self.assertEqual(self.run_tool(engine), (0, 2, 0))
        self.assertEqual(len(engine.calls), calls, "nothing is synthesised twice")
        self.write("Hello!")
        self.assertEqual(self.run_tool(engine), (1, 1, 0))

    def test_one_failure_does_not_stop_the_run(self):
        try:
            import numpy  # noqa: F401
        except ImportError:
            self.skipTest("numpy is not installed")

        class Broken(Engine):
            def create(self, text, voice, speed):
                if text == "Hi!":
                    raise RuntimeError("boom")
                return super().create(text, voice, speed)

        self.assertEqual(self.run_tool(Broken()), (1, 0, 1))


if __name__ == "__main__":
    unittest.main()
