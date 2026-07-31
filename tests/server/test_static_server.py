import contextlib
import http.client
import os
import signal
import shutil
import socket
import subprocess
import sys
import tempfile
import time
import unittest
from pathlib import Path


PROJECT_ROOT = Path(__file__).resolve().parents[2]
SERVER = PROJECT_ROOT / 'scripts' / 'static_server.py'
WINDOWS_LAUNCHER = PROJECT_ROOT / 'portable' / 'launch.bat'
WINDOWS_SHORTCUT_INSTALLER = PROJECT_ROOT / 'portable' / 'Install Desktop Shortcut.bat'
WINDOWS_SHORTCUT_SCRIPT = PROJECT_ROOT / 'portable' / 'install-desktop-shortcut.ps1'
WINDOWS_SHORTCUT_NAME = 'Critical Facilities Lab.lnk'


def available_port() -> int:
    with socket.socket() as candidate:
        candidate.bind(('127.0.0.1', 0))
        return int(candidate.getsockname()[1])


def listening_process(port: int) -> int | None:
    result = subprocess.run(
        ['netstat', '-ano', '-p', 'tcp'],
        check=True,
        capture_output=True,
        text=True,
    )
    for line in result.stdout.splitlines():
        columns = line.split()
        if len(columns) < 5 or columns[-2] != 'LISTENING':
            continue
        if columns[1].endswith(f':{port}'):
            return int(columns[-1])
    return None


def wait_for_response(port: int) -> tuple[int, str]:
    for _ in range(50):
        try:
            connection = http.client.HTTPConnection('127.0.0.1', port, timeout=0.5)
            connection.request('GET', '/')
            response = connection.getresponse()
            body = response.read().decode('utf-8')
            connection.close()
            return response.status, body
        except OSError:
            time.sleep(0.1)
    raise AssertionError('Launcher server did not respond.')


def wait_for_port_to_close(port: int) -> None:
    for _ in range(50):
        if listening_process(port) is None:
            return
        time.sleep(0.1)
    raise AssertionError(f'Launcher server remained listening on port {port}.')


@contextlib.contextmanager
def static_server(directory: Path, close_log_streams: bool = False):
    port = available_port()
    stream = subprocess.PIPE if close_log_streams else subprocess.DEVNULL
    process = subprocess.Popen(
        [sys.executable, str(SERVER), '--directory', str(directory), '--port', str(port)],
        stdout=stream,
        stderr=stream,
    )
    if close_log_streams:
        assert process.stdout is not None
        assert process.stderr is not None
        process.stdout.close()
        process.stderr.close()
    try:
        for _ in range(50):
            connection = http.client.HTTPConnection('127.0.0.1', port, timeout=0.5)
            try:
                connection.request('GET', '/')
                connection.getresponse().read()
                break
            except OSError:
                time.sleep(0.02)
            finally:
                connection.close()
        else:
            raise AssertionError('Static server did not start.')
        yield port
    finally:
        process.terminate()
        process.wait(timeout=5)


class TestStaticServer(unittest.TestCase):
    def request(self, port: int, path: str) -> tuple[int, str]:
        connection = http.client.HTTPConnection('127.0.0.1', port, timeout=2)
        connection.request('GET', path)
        response = connection.getresponse()
        body = response.read().decode('utf-8')
        connection.close()
        return response.status, body

    def test_serves_static_assets_and_spa_routes_without_exposing_parent_paths(self):
        with tempfile.TemporaryDirectory() as temporary_directory:
            directory = Path(temporary_directory)
            (directory / 'index.html').write_text('<h1>Foundation</h1>', encoding='utf-8')
            (directory / 'asset.js').write_text('export {}', encoding='utf-8')

            with static_server(directory) as port:
                self.assertEqual(self.request(port, '/asset.js'), (200, 'export {}'))
                self.assertEqual(self.request(port, '/electrical'), (200, '<h1>Foundation</h1>'))
                self.assertEqual(self.request(port, '/%2e%2e/%2e%2e/AGENTS.md')[0], 403)

    def test_serves_requests_when_inherited_log_streams_are_closed(self):
        with tempfile.TemporaryDirectory() as temporary_directory:
            directory = Path(temporary_directory)
            (directory / 'index.html').write_text('<h1>Foundation</h1>', encoding='utf-8')

            with static_server(directory, close_log_streams=True) as port:
                self.assertEqual(self.request(port, '/'), (200, '<h1>Foundation</h1>'))

    @unittest.skipUnless(os.name == 'nt', 'Windows launcher test runs only on Windows.')
    def test_windows_launcher_serves_port_8000_and_shuts_down_with_console(self):
        port = 8000
        launcher_process: subprocess.Popen[bytes] | None = None
        with tempfile.TemporaryDirectory() as temporary_directory:
            portable_directory = Path(temporary_directory)
            www_directory = portable_directory / 'www'
            www_directory.mkdir()
            (www_directory / 'index.html').write_text('<h1>Foundation</h1>', encoding='utf-8')
            shutil.copy(WINDOWS_LAUNCHER, portable_directory / 'launch.bat')
            shutil.copy(SERVER, portable_directory / 'server.py')

            environment = os.environ.copy()
            environment.pop('APP_PORT', None)
            environment['APP_NO_OPEN'] = '1'
            self.assertIsNone(listening_process(port), 'Port 8000 must be free for launcher test.')
            launcher_process = subprocess.Popen(
                ['cmd.exe', '/d', '/c', 'launch.bat'],
                cwd=portable_directory,
                env=environment,
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
                creationflags=subprocess.CREATE_NEW_PROCESS_GROUP,
            )

            try:
                self.assertEqual(wait_for_response(port), (200, '<h1>Foundation</h1>'))
                self.assertIsNone(launcher_process.poll())
                launcher_process.send_signal(signal.CTRL_BREAK_EVENT)
                launcher_process.wait(timeout=5)
                wait_for_port_to_close(port)
            finally:
                if launcher_process.poll() is None:
                    subprocess.run(
                        ['taskkill', '/f', '/t', '/pid', str(launcher_process.pid)],
                        check=False,
                        capture_output=True,
                        text=True,
                    )

    @unittest.skipUnless(os.name == 'nt', 'Windows shortcut test runs only on Windows.')
    def test_windows_shortcut_installer_creates_launchable_shortcut(self):
        port = available_port()
        server_process_id: int | None = None

        with tempfile.TemporaryDirectory() as temporary_directory:
            temporary_path = Path(temporary_directory)
            portable_directory = temporary_path / 'portable'
            desktop_directory = temporary_path / 'Desktop'
            www_directory = portable_directory / 'www'
            portable_directory.mkdir()
            desktop_directory.mkdir()
            www_directory.mkdir()
            (www_directory / 'index.html').write_text('<h1>Shortcut</h1>', encoding='utf-8')
            shutil.copy(WINDOWS_LAUNCHER, portable_directory / 'launch.bat')
            shutil.copy(WINDOWS_SHORTCUT_INSTALLER, portable_directory / 'Install Desktop Shortcut.bat')
            shutil.copy(WINDOWS_SHORTCUT_SCRIPT, portable_directory / 'install-desktop-shortcut.ps1')
            shutil.copy(SERVER, portable_directory / 'server.py')

            environment = os.environ.copy()
            environment['APP_NO_OPEN'] = '1'
            environment['APP_PORT'] = str(port)
            environment['APP_SHORTCUT_DIRECTORY'] = str(desktop_directory)

            installer = subprocess.run(
                ['cmd.exe', '/d', '/c', 'Install Desktop Shortcut.bat'],
                cwd=portable_directory,
                env=environment,
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
                timeout=10,
            )
            self.assertEqual(installer.returncode, 0)

            shortcut_path = desktop_directory / WINDOWS_SHORTCUT_NAME
            self.assertTrue(shortcut_path.is_file())

            environment['APP_TEST_SHORTCUT'] = str(shortcut_path)
            target = subprocess.run(
                [
                    'powershell.exe',
                    '-NoProfile',
                    '-Command',
                    '$shortcut = (New-Object -ComObject WScript.Shell).CreateShortcut($env:APP_TEST_SHORTCUT); [Console]::Write($shortcut.TargetPath)',
                ],
                env=environment,
                capture_output=True,
                text=True,
                timeout=10,
            )
            self.assertEqual(target.returncode, 0, target.stderr)
            self.assertEqual(Path(target.stdout), portable_directory / 'launch.bat')

            try:
                launched = subprocess.run(
                    [
                        'powershell.exe',
                        '-NoProfile',
                        '-Command',
                        'Start-Process -FilePath $env:APP_TEST_SHORTCUT -WindowStyle Hidden',
                    ],
                    env=environment,
                    stdout=subprocess.DEVNULL,
                    stderr=subprocess.DEVNULL,
                    timeout=10,
                )
                self.assertEqual(launched.returncode, 0)
                self.assertEqual(wait_for_response(port), (200, '<h1>Shortcut</h1>'))
            finally:
                server_process_id = listening_process(port)
                if server_process_id is not None:
                    subprocess.run(
                        ['taskkill', '/f', '/t', '/pid', str(server_process_id)],
                        check=False,
                        capture_output=True,
                        text=True,
                    )
