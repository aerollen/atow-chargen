import json
import os
from pathlib import Path, PurePosixPath
import re
import shutil
import stat
import subprocess
import tempfile
import time
from urllib.error import URLError
from urllib.request import urlopen
from zipfile import ZipFile

SOURCE = "aerollen/atow-chargen"
DESTINATION = "rdgbeatty/atow-chargen-previews"
PAGES_URL = "https://atow-chargen-previews.ryanbeatty.net"
LIVE_URL = "https://aerollen.github.io/atow-chargen/"
BUILD_WORKFLOW = ".github/workflows/pr-preview-build.yml"
PUBLISH_BRANCH = "gh-pages"
COMMENT_MARKER = "<!-- atow-pages-preview -->"
REVISION_FILE = "preview-revision.txt"
MAX_BYTES = 10 * 1024 * 1024
MAX_FILES = 500
STATIC_EXTENSIONS = set(
    ".avif .css .gif .html .ico .jpeg .jpg .js .json .map .mjs .otf "
    ".png .svg .ttf .txt .wasm .webmanifest .webp .woff .woff2".split()
)


def run(*command, **kwargs):
    return subprocess.run(command, check=True, **kwargs)


def api(endpoint, *options):
    result = run("gh", "api", endpoint, *options, capture_output=True)
    return json.loads(result.stdout)


def pages(endpoint, *options):
    return [
        item
        for page in api(endpoint, "--paginate", "--slurp", *options)
        for item in page
    ]


def current_pull(number):
    return api(f"repos/{SOURCE}/pulls/{number}")


def matches_run(pull, build):
    repository = pull["head"]["repo"]
    return (
        pull["state"] == "open"
        and pull["base"]["ref"] == "master"
        and repository is not None
        and repository["id"] == build["head_repository"]["id"]
        and pull["head"]["ref"] == build["head_branch"]
        and pull["head"]["sha"] == build["head_sha"]
    )


def pull_for_build(build):
    # GitHub can leave workflow_run.pull_requests empty for forks.
    head = f'{build["head_repository"]["owner"]["login"]}:{build["head_branch"]}'
    pulls = pages(
        f"repos/{SOURCE}/pulls", "--method", "GET",
        "-f", "state=open", "-f", "base=master", "-f", f"head={head}",
    )
    matches = [pull for pull in pulls if matches_run(pull, build)]
    if len(matches) != 1:
        print("No matching open pull request at this revision.")
        return None
    return matches[0]["number"]


def download_build(build, work):
    endpoint = f'repos/{SOURCE}/actions/runs/{build["id"]}/artifacts'
    artifacts = api(endpoint, "--method", "GET", "-f", "name=pr-preview")
    matches = [item for item in artifacts["artifacts"] if not item["expired"]]
    if len(matches) != 1 or matches[0]["size_in_bytes"] > MAX_BYTES:
        raise ValueError("Expected one current preview artifact within the size limit")
    archive = work / "preview.zip"
    with archive.open("wb") as output:
        run("gh", "api", f'repos/{SOURCE}/actions/artifacts/{matches[0]["id"]}/zip',
            stdout=output, timeout=60)
    if archive.stat().st_size > MAX_BYTES:
        raise ValueError("Preview archive is too large")
    return archive


def extract_site(archive, destination):
    destination.mkdir()
    with ZipFile(archive) as bundle:
        entries = bundle.infolist()
        if len(entries) > MAX_FILES or sum(entry.file_size for entry in entries) > MAX_BYTES:
            raise ValueError("Preview exceeds the file or size limit")
        for entry in entries:
            relative = PurePosixPath(entry.filename)
            mode = stat.S_IFMT(entry.external_attr >> 16)
            if (
                not all(re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9._-]*", part)
                        for part in entry.filename.rstrip("/").split("/"))
                or mode not in (0, stat.S_IFDIR if entry.is_dir() else stat.S_IFREG)
            ):
                raise ValueError("Preview contains an unsafe path or file type")
            if entry.is_dir():
                continue
            if relative.suffix not in STATIC_EXTENSIONS or relative.name == REVISION_FILE:
                raise ValueError("Preview contains an unsupported or reserved filename")
            output = destination / relative
            output.parent.mkdir(parents=True, exist_ok=True)
            with bundle.open(entry) as content, output.open("xb") as file:
                shutil.copyfileobj(content, file)
    if not (destination / "index.html").is_file():
        raise ValueError("Preview is missing index.html")


def update_branch(work, number, site, still_current):
    token = os.environ["PREVIEW_PUBLISH_TOKEN"]
    if not token:
        raise RuntimeError("Configure the PREVIEW_PUBLISH_TOKEN environment secret")
    repository = work / "pages"
    git_environment = {**os.environ, "GH_TOKEN": token, "GIT_TERMINAL_PROMPT": "0"}

    def git(*args, **kwargs):
        return subprocess.run(
            ("git", "-c", "credential.helper=", "-c",
             "credential.helper=!gh auth git-credential", *args),
            env=git_environment, **kwargs,
        )

    git("clone", "--depth=1", "--branch", PUBLISH_BRANCH,
        f"https://github.com/{DESTINATION}.git", str(repository), check=True)
    path = repository / f"pr-{number}"
    if path.is_symlink():
        raise ValueError("Preview path is a symbolic link")
    if path.exists():
        shutil.rmtree(path)
    if site is not None:
        shutil.copytree(site, path)
    if git("status", "--porcelain", "--", path.name, cwd=repository,
           capture_output=True, check=True).stdout:
        git("add", "--all", "--", path.name, cwd=repository, check=True)
        git("-c", "user.name=rdgbeatty", "-c",
            "user.email=73397851+rdgbeatty@users.noreply.github.com", "commit",
            "-m", f"Update preview for PR #{number}", cwd=repository, check=True)
        if not still_current():
            return False
        git("push", "origin", f"HEAD:refs/heads/{PUBLISH_BRANCH}", cwd=repository, check=True)
    return True


def wait_for_pages(number, sha):
    for attempt in range(24):
        url = f"{PAGES_URL}/pr-{number}/{REVISION_FILE}?revision={sha}&attempt={attempt}"
        try:
            with urlopen(url, timeout=5) as response:
                if response.read(128).decode("ascii", errors="replace").strip() == sha:
                    return
        except (URLError, TimeoutError):
            pass
        time.sleep(8)
    raise RuntimeError("Pages did not serve the expected preview revision in time")


def update_comment(number, body, *, create=True):
    endpoint = f"repos/{SOURCE}/issues/{number}/comments"
    for comment in pages(endpoint):
        if comment["user"]["login"] == "github-actions[bot]" and comment["body"].startswith(COMMENT_MARKER):
            if comment["body"] != body:
                api(f'repos/{SOURCE}/issues/comments/{comment["id"]}', "--method", "PATCH", "-f", f"body={body}")
            return
    if create:
        api(endpoint, "--method", "POST", "-f", f"body={body}")


def main():
    event = json.loads(Path(os.environ["GITHUB_EVENT_PATH"]).read_text())
    with tempfile.TemporaryDirectory(prefix="atow-preview-") as directory:
        work = Path(directory)
        if os.environ["GITHUB_EVENT_NAME"] == "pull_request_target":
            number = event["pull_request"]["number"]

            def is_closed():
                return current_pull(number)["state"] == "closed"

            if is_closed() and update_branch(work, number, None, is_closed):
                update_comment(number, f"{COMMENT_MARKER}\nThe preview was removed when this PR closed.", create=False)
            return

        build = event["workflow_run"]
        if build["event"] != "pull_request" or build["conclusion"] != "success":
            return
        if build["path"].split("@", 1)[0] != BUILD_WORKFLOW or not build["head_repository"]:
            return
        number = pull_for_build(build)
        if number is None:
            return

        def is_current():
            return matches_run(current_pull(number), build)

        sha = build["head_sha"]
        site = work / "site"
        extract_site(download_build(build, work), site)
        (site / REVISION_FILE).write_text(f"{sha}\n", encoding="ascii")
        if is_current() and update_branch(work, number, site, is_current):
            wait_for_pages(number, sha)
            if is_current():
                update_comment(
                    number,
                    f"{COMMENT_MARKER}\n[Preview]({PAGES_URL}/pr-{number}/) for `{sha[:12]}`"
                    f" · [Live site]({LIVE_URL})",
                )


if __name__ == "__main__":
    main()
