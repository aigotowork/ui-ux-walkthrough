# Field Notes — reproducible demonstration

The three screenshots are Chrome captures of the bundled fictional workspace, not observations from a customer project. The last state intentionally presents scrollable JSON without a copy button. The expected copy affordance in the ontology documents what is missing.

From the repository root, run `python3 -m http.server 8080 --directory examples/minimal` to explore the fixture. Open the first illustration, then Metadata. The Atlas viewer runs separately with `python3 scripts/ux.py atlas --project-dir examples/minimal --port 8790`.

With Chrome, Python 3.10+, PyYAML and the site dependencies installed (`npm ci --prefix site`), run `node tests/minimal-replay.mjs --capture` to regenerate the PNGs. Run without `--capture` to test the shipped files and hotspot without rewriting evidence.
