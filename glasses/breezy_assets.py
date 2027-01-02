"""Pinned Breezy release downloads. Nothing from the renderer chooses a URL or command."""
import hashlib
from pathlib import Path
import re
import ssl
import time
from urllib.error import URLError
from urllib.parse import urlsplit
from urllib.request import build_opener, HTTPRedirectHandler, Request

VERSION = 'v2.13.1'
BASE = 'https://github.com/wheaney/breezy-desktop/releases/download/' + VERSION + '/'
ASSETS = {
    'breezyGNOME-x86_64.tar.gz': '049fec4f738c1c98f62dec48554e76d8246fb949a6efa9854fa678ab8f54972e',
    'breezyGNOME-libs-x86_64.tar.gz': '76f48ad04bf871a76d4934914b4219fbf4f1de0f79b2358141b37346e67ea717',
    'breezyKWin-libs-x86_64.tar.gz': '9d606e94a04f4c7978391e113c3a32552aa0ad32b3658bd094444eb9bf09e380',
}
LIMIT = 320 * 1024**2


def check_url(url):
    parts = urlsplit(url)
    if parts.scheme != 'https' or parts.netloc not in {
        'github.com', 'codeload.github.com', 'release-assets.githubusercontent.com',
        'objects.githubusercontent.com', 'raw.githubusercontent.com', 'api.github.com'
    }:
        raise RuntimeError('Unexpected download location. No installer was run.')


class GitHubRedirects(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        check_url(newurl)
        return super().redirect_request(req, fp, code, msg, headers, newurl)


def download(url: str, target: Path, sha256: str) -> Path:
    """Stream into a new file in the installer's private temporary directory."""
    check_url(url)
    if not re.fullmatch('[a-f0-9]{64}', sha256):
        raise ValueError('A pinned digest is required.')
    client = build_opener(GitHubRedirects())
    for attempt in range(3):
        digest = hashlib.sha256()
        size = 0
        with target.open('xb') as output:
            try:
                with client.open(Request(url, headers={'User-Agent': 'Wired-Workspace-Setup'}), timeout=45) as response:
                    check_url(response.geturl())
                    deadline = time.monotonic() + 900
                    while block := response.read(512 * 1024):
                        size += len(block)
                        if size > LIMIT or time.monotonic() > deadline:
                            raise RuntimeError('The download exceeded its time or size limit. Try again.')
                        digest.update(block)
                        output.write(block)
                if digest.hexdigest() != sha256:
                    raise RuntimeError('A package failed verification. Check for a newer Workspace release.')
                return target
            except (TimeoutError, URLError, ConnectionError, ssl.SSLError) as error:
                target.unlink()
                if attempt == 2:
                    raise RuntimeError('Could not download Breezy. Check network access to GitHub and retry.') from error
                time.sleep(attempt + 1)
            except Exception:
                target.unlink()
                raise


def release(directory, name):
    return download(BASE + name, directory / name, ASSETS[name])
