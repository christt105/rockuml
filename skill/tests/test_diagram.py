import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "plantuml-diagrams" / "scripts"))

import diagram  # noqa: E402

EXAMPLES = Path(__file__).resolve().parents[1] / "plantuml-diagrams" / "examples"


def warnings(rep):
    return "\n".join(rep.warnings)


class PlantUmlLint(unittest.TestCase):
    def test_examples_are_within_budget(self):
        for path in EXAMPLES.glob("*.puml"):
            rep = diagram.lint_plantuml(path.read_text(encoding="utf-8"))
            self.assertEqual(rep.warnings, [], path.name)
            self.assertLessEqual(len(rep.boxes), diagram.BUDGET_BOXES, path.name)
            self.assertLessEqual(rep.arrows, diagram.BUDGET_ARROWS, path.name)

    def test_counts_boxes_arrows_and_hidden_links(self):
        rep = diagram.lint_plantuml(
            "@startuml\ntitle q\ntop to bottom direction\n"
            "[Map Controller] as mc\npackage P {\n  [A] as a\n  [B]\n}\n"
            "mc --> a\nmc -down-> P : uses\na -[hidden]right- B\n@enduml\n"
        )
        self.assertEqual(rep.boxes, {"mc", "a", "B"})
        self.assertEqual(rep.arrows, 2)
        self.assertEqual(rep.hidden, 1)
        self.assertEqual(rep.warnings, [])

    def test_flags_tangle_patterns(self):
        rep = diagram.lint_plantuml(
            "@startuml\n"
            "package Outer {\n  package Inner {\n    [Deep] as deep\n  }\n}\n"
            "[Hub] as hub\n"
            "hub <--> deep : 54 refs from hub to deep\n"
            "hub --> a1\nhub --> a2\nhub --> a3\nhub --> a4\nhub --> a5\n"
            "@enduml\n"
        )
        text = warnings(rep)
        self.assertIn("two-way arrow", text)
        self.assertIn("number on an arrow", text)
        self.assertIn("words (max 3)", text)
        self.assertIn("nested 2 deep", text)
        self.assertIn("nested two packages deep", text)
        self.assertIn("`hub` has 5 outgoing arrows", text)
        self.assertIn("no `top to bottom direction`", text)
        self.assertIn("no title or caption", text)

    def test_reverse_arrow_counts_for_the_right_side(self):
        rep = diagram.lint_plantuml("@startuml\na <-- b\na <-- c\n@enduml\n")
        self.assertEqual(rep.fan_out, {"b": 1, "c": 1})

    def test_skips_notes_legends_and_skinparam_blocks(self):
        rep = diagram.lint_plantuml(
            "@startuml\ntitle q\nleft to right direction\n"
            "skinparam component {\n  BackgroundColor #fff\n}\n"
            "[A] --> [B]\n"
            "note right of A\n  x --> y : not an arrow\nend note\n"
            "legend right\n  |a --> b| c |\nendlegend\n@enduml\n"
        )
        self.assertEqual(rep.arrows, 1)
        self.assertEqual(rep.boxes, {"A", "B"})

    def test_sequence_and_activity_budgets(self):
        seq = "@startuml\ntitle q\n" + "".join(f"participant P{i}\n" for i in range(9)) + "P0 -> P1 : go\n@enduml\n"
        rep = diagram.lint_plantuml(seq)
        self.assertEqual(rep.kind, "sequence")
        self.assertIn("9 participants", warnings(rep))
        act = "@startuml\ntitle q\nstart\n" + ":step;\n" * 21 + "stop\n@enduml\n"
        rep = diagram.lint_plantuml(act)
        self.assertEqual(rep.kind, "activity")
        self.assertIn("21 actions", warnings(rep))


class MermaidLint(unittest.TestCase):
    def test_example_is_within_budget(self):
        rep = diagram.lint_mermaid((EXAMPLES / "overworld-step.mmd").read_text(encoding="utf-8"))
        self.assertEqual(rep.warnings, [])
        self.assertEqual(len(rep.boxes), 9)
        self.assertEqual(rep.arrows, 7)

    def test_flags_tangle_patterns(self):
        rep = diagram.lint_mermaid(
            "flowchart\n  A <--> B\n  A -->|54 refs from events| C\n  A --> D & E & F & G\n"
            "  subgraph X\n    subgraph Y\n      H\n    end\n  end\n  A ~~~ H\n"
        )
        text = warnings(rep)
        self.assertEqual(rep.arrows, 6)
        self.assertEqual(rep.hidden, 1)
        self.assertNotIn("X", rep.boxes)
        self.assertIn("no direction", text)
        self.assertIn("no `title:`", text)
        self.assertIn("two-way link", text)
        self.assertIn("number on an arrow", text)
        self.assertIn("nested 2 deep", text)
        self.assertIn("`A` has 6 outgoing links", text)

    def test_sequence_counts_messages(self):
        rep = diagram.lint_mermaid("sequenceDiagram\n  participant A\n  A->>B: hi\n  B-->>A: ok\n")
        self.assertEqual(rep.kind, "sequence")
        self.assertEqual(rep.arrows, 2)
        self.assertEqual(rep.boxes, {"A", "B"})


class Input(unittest.TestCase):
    def test_markdown_blocks(self):
        import tempfile

        with tempfile.TemporaryDirectory() as tmp:
            note = Path(tmp) / "My note.md"
            note.write_text(
                "# t\n\n```plantuml\n[A] --> [B]\n```\n\ntext\n\n```mermaid\nflowchart TD\n  A --> B\n```\n",
                encoding="utf-8",
            )
            ds = diagram.load(note)
        self.assertEqual([d.lang for d in ds], ["plantuml", "mermaid"])
        self.assertEqual([d.name for d in ds], ["My_note-1", "My_note-2"])
        self.assertTrue(ds[0].source.startswith("@startuml"))
        self.assertEqual(ds[0].first_line, 4)


if __name__ == "__main__":
    unittest.main()
