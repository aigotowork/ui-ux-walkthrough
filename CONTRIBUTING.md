# Contributing to ui-ux-walkthrough

Thank you for your interest in improving `ui-ux-walkthrough`.

## Development Setup

```bash
git clone https://github.com/aigotowork/ui-ux-walkthrough.git
cd ui-ux-walkthrough
python3 -m pip install -e .
```

## Running Checks

```bash
# Python unit tests
python3 -m unittest discover -s tests -v

# JavaScript syntax check for UX Atlas and browser probes
for f in viewer/*.js scripts/*.js; do node --check "$f"; done

# Smoke test CLI against the minimal example
python3 scripts/ux.py lint examples/minimal/.pm/ux-scene-graph.yaml
python3 scripts/ux.py validate examples/minimal/.pm/experiments/onboarding-frames.yaml \
  --ontology examples/minimal/.pm/ux-scene-graph.yaml
```

## Principles

1. **Contracts first**: Update `references/*-spec.md`, validators, tests, and UX Atlas consumers in the same change.
2. **No hardcoded local environment paths**: Keep all scripts, examples, and docs portable across machines and browser tools.
3. **Root-cause fixes**: Prefer fixing ontology/schema/model gaps over UI patches or ad-hoc heuristics.

## License

By contributing, you agree that your contributions will be licensed under the repository's `LICENSE` (PolyForm Noncommercial License 1.0.0).
