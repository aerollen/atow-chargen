## Moving files

Prefer `git mv` for moves and renames of tracked files within the repository, including documentation and directories. Avoid deleting and recreating files. If files were already moved, stage only the affected paths and verify rename detection with `git diff --cached --name-status -M`.
