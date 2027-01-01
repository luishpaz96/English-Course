# Saturday English

An English course from A1 to C2 and a live classroom app to teach it.

| Folder | What's inside |
|---|---|
| `course/pdf/` | The books: Course 1 (A1–B2) student book, teacher's guide and tests; Advanced (C1–C2) student's book, teacher's guide and tests |
| `course/builder/` | The scripts that build the PDFs |
| `classroom/` | The live classroom: the teacher hosts a class, students join from their phone or computer |
| `docs/` | Specification, content schema and development notes |

## Live classroom (work in progress)

```
cd classroom
npm install
npm start
```

The teacher page opens in the browser. Students scan the QR code or type the address shown
on the teacher's screen, on the same Wi-Fi network.

Status: class, content, auto-graded exercises, raised hands, voice chat and practice rooms are
working. Captions, pronunciation practice, audio for the dialogues, online classes and the
Windows package are in progress.
