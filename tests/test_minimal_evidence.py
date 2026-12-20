"""Check evidence in the distributed example without requiring Chrome."""
import struct
import unittest
import zlib
from pathlib import Path

import yaml


class MinimalEvidence(unittest.TestCase):
    def test_scene_previews_match_recorded_frames(self):
        root = Path(__file__).resolve().parents[1] / 'examples/minimal'
        graph = yaml.safe_load((root / '.pm/ux-scene-graph.yaml').read_text())
        trace = yaml.safe_load((root / '.pm/experiments/onboarding-frames.yaml').read_text())
        previews = {s['id']: s['preview_image'] for s in graph['scenes']}
        self.assertEqual(len(set(previews.values())), 3)
        self.assertEqual(set(previews), {f['scene_id'] for f in trace['frames']})
        for frame in trace['frames']:
            with self.subTest(frame=frame['frame_id']):
                path = root / frame['image_path']
                self.assertEqual(previews[frame['scene_id']], frame['image_path'])
                self.assertEqual(path.resolve().parent, root / 'screens')
                data = path.read_bytes()
                self.assertTrue(data.startswith(b'\x89PNG\r\n\x1a\n'))
                width, height = struct.unpack_from('>II', data, 16)
                self.assertEqual(f'{width}x{height}', frame['viewport'])
                offset = 8
                while offset < len(data):
                    length, kind = struct.unpack_from('>I4s', data, offset)
                    end = offset + 8 + length
                    self.assertEqual(zlib.crc32(data[offset+4:end]), struct.unpack_from('>I', data, end)[0])
                    offset = end + 4
                self.assertEqual(kind, b'IEND')
