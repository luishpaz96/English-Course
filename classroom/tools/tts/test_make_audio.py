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


class Spoken(unittest.TestCase):
    """Lines taken from the course content."""

    def check(self, text, expected, accent="a"):
        self.assertEqual(tool.speakable(text, accent), expected)

    def test_money(self):
        self.check("That's $9.75.", "That's nine dollars and seventy-five cents.")
        self.check("the difference is $95, so $245 altogether.", "the difference is ninety-five dollars, so two hundred forty-five dollars altogether.")
        self.check("so $245 altogether.", "so two hundred and forty-five dollars altogether.", "b")
        self.check("The listing said $2,150 a month.", "The listing said two thousand one hundred fifty dollars a month.")
        self.check("$1.25 each, $4,000, £1 or €40.00", "one dollar and twenty-five cents each, four thousand dollars, one pound or forty euros")
        self.check("the dress is about 1,500 pesos", "the dress is about one thousand five hundred pesos")

    def test_phone_numbers_and_codes(self):
        self.check("It's 713 555 0148.", "It's seven one three, five five five, oh one four eight.")
        self.check("416-555-0187", "four one six, five five five, oh one eight seven")
        self.check("33 4518 2907", "three three, four five one eight, two nine oh seven")
        self.check("911, what's your emergency?", "nine one one, what's your emergency?")
        self.check("Your reference is NS-20931.", "Your reference is N S, two oh nine three one.")

    def test_times(self):
        self.check("10:45, from platform 6.", "ten forty-five, from platform 6.")
        self.check("at 7:05 a.m.", "at seven oh five A M.")
        self.check("We have a table at 7:00 or at 9.", "We have a table at seven o'clock or at 9.")
        self.check("at 11:30 p.m., so we'll be late.", "at eleven thirty P M, so we'll be late.")
        self.check("At 11 a.m. and at 3 p.m. Come early.", "At 11 A M and at 3 P M. Come early.")

    def test_numbered_places(self):
        self.check("You're in room 214. Here's your key.", "You're in room two fourteen. Here's your key.")
        self.check("I'm in Room 305.", "I'm in Room three oh five.")
        self.check("flight BA 2490 to London", "flight B A twenty-four ninety to London")
        self.check("BA 2490 is boarding", "B A twenty-four ninety is boarding")
        self.check("at gate 23", "at gate 23")

    def test_years_titles_and_decimals(self):
        self.check("born on the fourteenth of March, 1996.", "born on the fourteenth of March, nineteen ninety-six.")
        self.check("In 2026 and in 2005.", "In twenty twenty-six and in two thousand five.")
        self.check("In 2005.", "In two thousand and five.", "b")
        self.check("Thank you, Ms. López. Ask Dr. Patel, Mr. Lee or Mrs. Lee.", "Thank you, Miz López. Ask Doctor Patel, Mister Lee or Missus Lee.")
        self.check("an IELTS score of 6.5, or a B2 First certificate, 176 or above", "an IELTS score of six point five, or a B2 First certificate, 176 or above")

    def test_untouched_lines_and_say(self):
        for line in ("Hi! I have a reservation.", "Twelve a month… 30% off, 24 to 48 hours, the 14th."):
            self.check(line, line)
        section = {"type": "dialogue", "lines": [{"speaker": "Sam", "text": "Room 214.", "say": "Room two one four."}]}
        self.assertEqual(tool.segments_for(section), [(0, "Sam", "Room two one four.")])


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
