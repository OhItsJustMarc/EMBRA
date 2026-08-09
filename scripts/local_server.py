#!/usr/bin/env python3
"""Minimal static SPA server for the offline portable package; contains no application logic."""

import argparse
import errno
import webbrowser
from http import HTTPStatus
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path, PurePosixPath
from urllib.parse import unquote, urlsplit


class OfflineStaticRequestHandler(SimpleHTTPRequestHandler):
    """Serve one static build directory with a safe client-side-route fallback."""

    def log_message(self, format: str, *arguments: object) -> None:
        try:
            super().log_message(format, *arguments)
        except (BrokenPipeError, OSError, ValueError):
            # A caller can close inherited console streams after startup.
            # Logging must not interrupt a successful static-file response.
            return

    def end_headers(self) -> None:
        self.send_header('Cache-Control', 'no-store')
        self.send_header('X-Content-Type-Options', 'nosniff')
        super().end_headers()

    def do_GET(self) -> None:  # noqa: N802 - inherited HTTP handler name
        requested_path = unquote(urlsplit(self.path).path)
        path_parts = PurePosixPath(requested_path).parts
        if '..' in path_parts:
            self.send_error(HTTPStatus.FORBIDDEN, 'Parent paths are not allowed.')
            return

        requested_file = Path(self.translate_path(requested_path))
        if requested_file.is_file() or requested_file.is_dir():
            super().do_GET()
            return

        if '.' not in PurePosixPath(requested_path).name:
            self.path = '/index.html'
            super().do_GET()
            return

        self.send_error(HTTPStatus.NOT_FOUND, 'Static file not found.')


class OfflineThreadingHTTPServer(ThreadingHTTPServer):
    """Threaded server that can exit without waiting for abandoned browser requests."""

    daemon_threads = True


def parse_arguments() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description='Serve a static Critical Facilities Lab build.')
    parser.add_argument('--directory', default='www', help='Static build directory to serve.')
    parser.add_argument('--host', default='127.0.0.1', help='Host interface to bind.')
    parser.add_argument('--port', default=8000, type=int, help='TCP port to bind.')
    parser.add_argument(
        '--open-browser', action='store_true', help='Open the local application after binding.'
    )
    return parser.parse_args()


def main() -> None:
    arguments = parse_arguments()
    directory = Path(arguments.directory).resolve()
    if not directory.is_dir():
        raise SystemExit(f'Static build directory does not exist: {directory}')

    handler = lambda *args, **kwargs: OfflineStaticRequestHandler(
        *args, directory=str(directory), **kwargs
    )
    try:
        server = OfflineThreadingHTTPServer((arguments.host, arguments.port), handler)
    except OSError as error:
        address_in_use = {errno.EADDRINUSE, 10048}
        windows_port_unavailable = {10013, 10048}
        if error.errno in address_in_use or getattr(error, 'winerror', None) in windows_port_unavailable:
            raise SystemExit(
                f'Cannot start Critical Facilities Lab: port {arguments.port} is already in use. '
                'Close the other local application or choose a free port.'
            ) from None
        raise

    try:
        try:
            print(f'Serving {directory} at http://{arguments.host}:{arguments.port}/')
        except (BrokenPipeError, OSError, ValueError):
            pass
        if arguments.open_browser:
            try:
                webbrowser.open(f'http://{arguments.host}:{arguments.port}/')
            except (OSError, webbrowser.Error):
                pass
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()


if __name__ == '__main__':
    main()
