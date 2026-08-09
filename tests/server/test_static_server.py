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
LOCAL_SERVER = PROJECT_ROOT / 'scripts' / 'local_server.py'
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


def assert_port_is_rebindable(port: int) -> None:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as rebound_socket:
        rebound_socket.bind(('127.0.0.1', port))


def process_exists(process_id: int) -> bool:
    result = subprocess.run(
        ['tasklist', '/fi', f'PID eq {process_id}', '/nh'],
        check=False,
        capture_output=True,
        text=True,
    )
    return result.returncode == 0 and str(process_id) in result.stdout


def wait_for_process_to_close(process_id: int) -> None:
    for _ in range(50):
        if not process_exists(process_id):
            return
        time.sleep(0.1)
    raise AssertionError(f'Process {process_id} remained running.')


def terminate_process_tree_by_id(process_id: int) -> None:
    subprocess.run(
        ['taskkill', '/f', '/t', '/pid', str(process_id)],
        check=False,
        capture_output=True,
        text=True,
    )
    wait_for_process_to_close(process_id)


def terminate_process_tree(process: subprocess.Popen[bytes]) -> None:
    if process.poll() is None:
        terminate_process_tree_by_id(process.pid)

    try:
        process.wait(timeout=5)
    except subprocess.TimeoutExpired:
        # This cleanup path is deliberately best-effort: do not leave an unreaped Popen instance
        # behind if a failing assertion interrupted the graceful-shutdown test.
        terminate_process_tree_by_id(process.pid)
        process.wait(timeout=5)


@contextlib.contextmanager
def static_server(directory: Path, close_log_streams: bool = False):
    port = available_port()
    stream = subprocess.PIPE if close_log_streams else subprocess.DEVNULL
    process = subprocess.Popen(
        [sys.executable, str(LOCAL_SERVER), '--directory', str(directory), '--port', str(port)],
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

    def test_reports_a_clear_error_when_the_requested_port_is_already_in_use(self):
        with tempfile.TemporaryDirectory() as temporary_directory:
            directory = Path(temporary_directory)
            (directory / 'index.html').write_text('<h1>Foundation</h1>', encoding='utf-8')

            with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as occupied_socket:
                occupied_socket.bind(('127.0.0.1', 0))
                occupied_socket.listen()
                occupied_port = int(occupied_socket.getsockname()[1])
                result = subprocess.run(
                    [
                        sys.executable,
                        str(LOCAL_SERVER),
                        '--directory',
                        str(directory),
                        '--port',
                        str(occupied_port),
                    ],
                    check=False,
                    capture_output=True,
                    text=True,
                    timeout=5,
                )

            self.assertNotEqual(result.returncode, 0)
            self.assertIn(f'port {occupied_port} is already in use', result.stderr)

    @unittest.skipUnless(os.name == 'nt', 'Windows server shutdown test runs only on Windows.')
    def test_local_server_handles_ctrl_break_and_releases_port(self):
        port = 8000
        server_process: subprocess.Popen[bytes] | None = None
        with tempfile.TemporaryDirectory() as temporary_directory:
            package_directory = Path(temporary_directory)
            www_directory = package_directory / 'www'
            www_directory.mkdir()
            (www_directory / 'index.html').write_text('<h1>Foundation</h1>', encoding='utf-8')
            shutil.copy(LOCAL_SERVER, package_directory / 'local_server.py')

            self.assertIsNone(listening_process(port), 'Port 8000 must be free for server test.')
            server_process = subprocess.Popen(
                [sys.executable, '-u', 'local_server.py'],
                cwd=package_directory,
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
                creationflags=subprocess.CREATE_NEW_PROCESS_GROUP,
            )

            try:
                self.assertEqual(wait_for_response(port), (200, '<h1>Foundation</h1>'))
                self.assertIsNone(server_process.poll())
                self.assertEqual(listening_process(port), server_process.pid)
                server_process.send_signal(signal.CTRL_BREAK_EVENT)
                server_process.wait(timeout=5)
                self.assertIn(server_process.returncode, (0, -1073741510, 3221225786))
                wait_for_port_to_close(port)
                self.assertFalse(process_exists(server_process.pid))
                assert_port_is_rebindable(port)
            finally:
                if server_process is not None:
                    terminate_process_tree(server_process)
                wait_for_port_to_close(port)
                assert_port_is_rebindable(port)

    @unittest.skipUnless(os.name == 'nt', 'Windows launcher test runs only on Windows.')
    def test_windows_launcher_starts_server_on_port_8000(self):
        port = 8000
        launcher_process: subprocess.Popen[bytes] | None = None
        with tempfile.TemporaryDirectory() as temporary_directory:
            package_directory = Path(temporary_directory)
            www_directory = package_directory / 'www'
            www_directory.mkdir()
            (www_directory / 'index.html').write_text('<h1>Foundation</h1>', encoding='utf-8')
            shutil.copy(WINDOWS_LAUNCHER, package_directory / 'launch.bat')
            shutil.copy(LOCAL_SERVER, package_directory / 'local_server.py')

            self.assertIsNone(listening_process(port), 'Port 8000 must be free for launcher test.')
            launcher_process = subprocess.Popen(
                ['cmd.exe', '/d', '/c', 'launch.bat'],
                cwd=package_directory,
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
            )

            try:
                self.assertEqual(wait_for_response(port), (200, '<h1>Foundation</h1>'))
                self.assertIsNone(launcher_process.poll())
            finally:
                if launcher_process is not None:
                    terminate_process_tree(launcher_process)
                wait_for_port_to_close(port)
                assert_port_is_rebindable(port)

    @unittest.skipUnless(os.name == 'nt', 'Windows shortcut test runs only on Windows.')
    def test_windows_shortcut_installer_creates_launchable_shortcut(self):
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
            shutil.copy(LOCAL_SERVER, portable_directory / 'local_server.py')

            environment = os.environ.copy()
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
