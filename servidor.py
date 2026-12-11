# Servidor local da Torre de Controle de Compras.
# Igual ao "python -m http.server", mas avisa o navegador para não guardar cópia dos arquivos:
# assim cada atualização do projeto aparece com um F5 comum, sem precisar limpar cache.
# Uso: python servidor.py [porta]   (padrão: 8765)

import http.server
import os
import sys


class SemCache(http.server.SimpleHTTPRequestHandler):
    extensions_map = {
        **http.server.SimpleHTTPRequestHandler.extensions_map,
        '.js': 'text/javascript',
        '.mjs': 'text/javascript',
        '.json': 'application/json',
        '.glb': 'model/gltf-binary',
        '.wasm': 'application/wasm',
    }

    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()

    def log_message(self, formato, *args):
        pass  # sem uma linha por arquivo na janela preta


if __name__ == '__main__':
    os.chdir(os.path.dirname(os.path.abspath(__file__)))
    porta = int(sys.argv[1]) if len(sys.argv) > 1 else 8765
    print(f'Servindo em http://localhost:{porta}/ (Ctrl+C para desligar)')
    http.server.ThreadingHTTPServer(('127.0.0.1', porta), SemCache).serve_forever()
