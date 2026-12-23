import io
import tempfile
import unittest
from contextlib import redirect_stderr, redirect_stdout
from pathlib import Path

from treehash.__main__ import main


class CliTest(unittest.TestCase):
    def test_prints_hash_and_check(self):
        with tempfile.TemporaryDirectory() as d:
            (Path(d) / "a.txt").write_text("hi")
            out = io.StringIO()
            with redirect_stdout(out):
                self.assertEqual(main([d]), 0)
            digest = out.getvalue().strip()
            self.assertEqual(main([d, "--check", digest]), 0)
            with redirect_stderr(io.StringIO()):
                self.assertEqual(main([d, "--check", "0" * 64]), 1)

    def test_config_file(self):
        with tempfile.TemporaryDirectory() as d:
            (Path(d) / "a.txt").write_text("hi")
            (Path(d) / "noise.log").write_text("x")
            (Path(d) / ".treehash.toml").write_text('exclude = ["*.log", ".treehash.toml"]\n')
            out = io.StringIO()
            with redirect_stdout(out):
                main([d])
            with tempfile.TemporaryDirectory() as e:
                (Path(e) / "a.txt").write_text("hi")
                out2 = io.StringIO()
                with redirect_stdout(out2):
                    main([e])
            self.assertEqual(out.getvalue(), out2.getvalue())


if __name__ == "__main__":
    unittest.main()
