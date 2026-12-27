"""Verify HTTP routing and loopback checks. Run engine tests when binaries are installed."""
import http.client
import json
from pathlib import Path
from subprocess import run
from tempfile import TemporaryDirectory
from threading import Thread
import unittest

from server import APPS, Handler, ThreadingHTTPServer, convert, executable


class TestBridge(unittest.TestCase):
    def test_http(self):
        with ThreadingHTTPServer(('127.0.0.1', 0), Handler) as server:
            worker = Thread(target=server.serve_forever, daemon=True)
            worker.start()
            try:
                client = http.client.HTTPConnection(*server.server_address, timeout=5)
                for path in ['/', '/app.js', '/model.js', '/office.js', '/cloud.js', '/style.css', '/icons.js', '/engines']:
                    client.request('GET', path)
                    response = client.getresponse()
                    self.assertEqual(response.status, 200)
                    body = response.read()
                    self.assertTrue(body)
                    if path == '/engines':
                        self.assertEqual(set(json.loads(body)), set(APPS))
                client.request('POST', '/import/docx', b'test', {'Origin': 'https://example.org'})
                self.assertEqual(client.getresponse().status, 403)
                client.close()
            finally:
                server.shutdown()
                worker.join()

    @unittest.skipUnless(executable('deckcraft'), 'DeckCraft not installed')
    def test_deck(self):
        self.assertEqual(len(convert('pptx', Path('test.pptx').read_bytes())['images']), 2)

    @unittest.skipUnless(executable('gridcraft'), 'GridCraft not installed')
    def test_grid(self):
        with TemporaryDirectory() as tmp:
            src = Path(tmp) / 'test.csv'
            src.write_text('Item,Quantity\nPaper,2\n')
            dst = src.with_suffix('.xlsx')
            run([executable('gridcraft'), 'convert', src, dst], check=True)
            self.assertEqual(convert('xlsx', dst.read_bytes())['rows'][1][0], 'Paper')

    @unittest.skipUnless(executable('wordcraft'), 'WordCraft not installed')
    def test_word(self):
        with TemporaryDirectory() as tmp:
            src = Path(tmp) / 'test.txt'
            src.write_text('Folio test document')
            dst = src.with_suffix('.docx')
            run([executable('wordcraft'), 'convert', src, dst], check=True)
            self.assertIn('Folio test document', convert('docx', dst.read_bytes())['text'])


if __name__ == '__main__':
    unittest.main()
