import json
import ast
from http.server import BaseHTTPRequestHandler, HTTPServer
from urllib.parse import urlparse

class LinterHandler(BaseHTTPRequestHandler):
    def do_OPTIONS(self):
        self.send_response(200)
        self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Access-Control-Allow-Methods', 'POST, GET, OPTIONS')
        self.send_header('Access-Control-Allow-Headers', 'Content-Type')
        self.end_headers()

    def do_POST(self):
        content_length = int(self.headers['Content-Length'])
        post_data = self.rfile.read(content_length)
        
        try:
            payload = json.loads(post_data.decode('utf-8'))
        except Exception as e:
            self.send_json({'error': 'Invalid JSON'}, 400)
            return

        code = payload.get('code', '')
        language = payload.get('language', 'javascript')
        errors = []

        if language == 'python':
            try:
                # Real compile check on Python code using Python AST
                ast.parse(code)
            except SyntaxError as e:
                errors.append({
                    'line': e.lineno or 1,
                    'column': e.offset or 1,
                    'message': f"SyntaxError: {e.msg}",
                    'severity': 'error'
                })
            except IndentationError as e:
                errors.append({
                    'line': e.lineno or 1,
                    'column': e.offset or 1,
                    'message': f"IndentationError: {e.msg}",
                    'severity': 'error'
                })
        else:
            # JavaScript/Generic syntax checks
            lines = code.split('\n')
            brace_count = 0
            paren_count = 0
            
            for idx, line in enumerate(lines):
                line_num = idx + 1
                brace_count += line.count('{') - line.count('}')
                paren_count += line.count('(') - line.count(')')
                
                trimmed = line.strip()
                if trimmed.startswith('const ') and '=' not in trimmed and not trimmed.endswith(';'):
                    errors.append({
                        'line': line_num,
                        'column': 1,
                        'message': 'const declarations must be initialized.',
                        'severity': 'error'
                    })
                if 'console.log' in line and '(' in line and ')' not in line:
                    errors.append({
                        'line': line_num,
                        'column': line.find('console.log') + 1,
                        'message': 'Unclosed parenthesis on console statement.',
                        'severity': 'error'
                    })

            if brace_count != 0:
                errors.append({
                    'line': len(lines),
                    'column': 1,
                    'message': f"SyntaxWarning: Unbalanced curly brackets ({'{' if brace_count > 0 else '}'} is missing).",
                    'severity': 'warning'
                })
            if paren_count != 0:
                errors.append({
                    'line': len(lines),
                    'column': 1,
                    'message': f"SyntaxWarning: Unbalanced parenthesis.",
                    'severity': 'warning'
                })

        self.send_json({'errors': errors})

    def send_json(self, data, status=200):
        self.send_response(status)
        self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Content-Type', 'application/json')
        self.end_headers()
        self.wfile.write(json.dumps(data).encode('utf-8'))

def run(port=8000):
    server_address = ('', port)
    try:
        httpd = HTTPServer(server_address, LinterHandler)
        print(f"Python Linter Microservice running on port {port}...")
        httpd.serve_forever()
    except Exception as e:
        print(f"Failed to start Python server: {e}")

if __name__ == '__main__':
    run()
