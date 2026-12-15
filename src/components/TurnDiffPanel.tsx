import React, { useEffect, useMemo, useState } from "react";
import { baseNameFsPath } from "../fsClient";
import {
  ChevronDownIcon,
  ChevronRightIcon,
  DiffIcon,
  FileCodeIcon,
} from "./Icons";
import "./TurnDiffPanel.css";
import "./OutputActivityCards.css";

export interface TurnDiffFile {
  path: string;
  kind: string;
  diff: string;
  additions?: number;
  deletions?: number;
}

export interface TurnDiffPanelProps {
  files: TurnDiffFile[];
  loading?: boolean;
  emptyText?: string;
  onOpenFile?: (path: string) => void;
  /** Retained for backward compatibility; Official 26.1120 `AoaQ` has no refresh button. */
  onRefresh?: () => void;
  /** Open the right-side DiffDrawer focused on the turn or a specific file path. */
  onViewChanges?: (path?: string) => void;
  /** Optional real patch revert action (Official `撤销`). Omitted when unsupported. */
  onRevert?: () => void | Promise<void>;
  /** Optional real patch reapply action (Official `重新应用`). Omitted when unsupported. */
  onReapply?: () => void | Promise<void>;
  reverted?: boolean;
  revertPending?: boolean;
  defaultInlineExpanded?: boolean;
  collapseTestFiles?: boolean;
}

export function isTestFilePath(filePath: string): boolean {
  const norm = filePath.replace(/\\/g, "/").toLowerCase();
  return (
    /(?:^|\/)(?:__tests__|tests?|specs?)\//.test(norm) ||
    /\.(?:test|spec)\.[a-z0-9]+$/.test(norm) ||
    /(?:_test|_spec)\.[a-z0-9]+$/.test(norm)
  );
}

type DiffLineType = "add" | "del" | "hunk" | "meta" | "ctx";
type DiffKind = "add" | "delete" | "update" | "other";

interface ParsedDiffLine {
  type: DiffLineType;
  text: string;
}

interface ParsedTurnDiffFile {
  key: string;
  file: TurnDiffFile;
  lines: ParsedDiffLine[];
  additions: number;
  deletions: number;
}

const MAX_VISIBLE_FILES = 3;

const KIND_LABELS: Record<DiffKind, string> = {
  add: "新增",
  delete: "删除",
  update: "更新",
  other: "变更",
};

const META_PREFIXES = [
  "diff --git ",
  "index ",
  "--- ",
  "+++ ",
  "new file mode",
  "deleted file mode",
  "similarity index",
  "rename from",
  "rename to",
  "old mode",
  "new mode",
  "\\ No newline",
];

function normalizeKind(kind: string): DiffKind {
  const value = (kind || "").trim().toLowerCase();
  if (!value) return "other";
  if (
    value === "a" ||
    value === "add" ||
    value === "added" ||
    value === "create" ||
    value === "created" ||
    value === "new" ||
    value === "untracked"
  ) {
    return "add";
  }
  if (
    value === "d" ||
    value === "delete" ||
    value === "deleted" ||
    value === "remove" ||
    value === "removed"
  ) {
    return "delete";
  }
  if (
    value === "m" ||
    value === "modify" ||
    value === "modified" ||
    value === "update" ||
    value === "updated" ||
    value === "change" ||
    value === "changed" ||
    value === "edit" ||
    value === "edited" ||
    value === "rename" ||
    value === "renamed"
  ) {
    return "update";
  }
  return "other";
}

function parentDirOf(filePath: string): string {
  const normalized = filePath.replace(/\\/g, "/");
  const idx = normalized.lastIndexOf("/");
  return idx > 0 ? normalized.slice(0, idx) : "";
}

/** Parse a unified diff snippet into styled, render-ready lines. */
export function parseUnifiedDiff(diff: string): ParsedDiffLine[] {
  if (!diff || !diff.trim()) return [];
  const rawLines = diff.split("\n");
  // Trailing newline in a git patch produces one empty tail entry; drop it.
  while (rawLines.length > 0 && rawLines[rawLines.length - 1] === "") {
    rawLines.pop();
  }
  let inHunk = false;
  return rawLines.map((raw) => {
    if (raw.startsWith("diff --git ")) inHunk = false;
    if (raw.startsWith("@@")) { inHunk = true; return { type: "hunk", text: raw }; }
    if (raw.startsWith("\\ No newline") || (!inHunk && META_PREFIXES.some((prefix) => raw.startsWith(prefix)))) {
      return { type: "meta", text: raw };
    }
    if (raw.startsWith("+")) return { type: "add", text: raw };
    if (raw.startsWith("-")) return { type: "del", text: raw };
    return { type: "ctx", text: raw };
  });
}

function countDiffLines(lines: ParsedDiffLine[]): { additions: number; deletions: number } {
  let additions = 0;
  let deletions = 0;
  for (const line of lines) {
    if (line.type === "add") additions += 1;
    else if (line.type === "del") deletions += 1;
  }
  return { additions, deletions };
}

function UndoArrowSvg() {
  return (
    <svg
      width={12}
      height={12}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M9 14 4 9l5-5" />
      <path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11" />
    </svg>
  );
}

function RedoArrowSvg() {
  return (
    <svg
      width={12}
      height={12}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="m15 14 5-5-5-5" />
      <path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13" />
    </svg>
  );
}

export const TurnDiffPanel: React.FC<TurnDiffPanelProps> = ({
  files,
  loading = false,
  emptyText,
  onOpenFile,
  onViewChanges,
  onRevert,
  onReapply,
  reverted = false,
  revertPending = false,
  defaultInlineExpanded = false,
  collapseTestFiles = false,
}) => {
  const [expandedKeys, setExpandedKeys] = useState<string[]>([]);
  const [showAllFiles, setShowAllFiles] = useState(false);

  const parsedFiles = useMemo<ParsedTurnDiffFile[]>(() => {
    const seenPaths = new Map<string, number>();
    return (files || []).map((file) => {
      const occurrence = seenPaths.get(file.path) ?? 0;
      seenPaths.set(file.path, occurrence + 1);
      const key = occurrence === 0 ? file.path : `${file.path}#${occurrence}`;
      const lines = parseUnifiedDiff(typeof file.diff === "string" ? file.diff : "");
      const counts = countDiffLines(lines);
      return {
        key,
        file,
        lines,
        additions: typeof file.additions === "number" ? file.additions : counts.additions,
        deletions: typeof file.deletions === "number" ? file.deletions : counts.deletions,
      };
    });
  }, [files]);

  useEffect(() => {
    const validKeys = new Set(parsedFiles.map((entry) => entry.key));
    setExpandedKeys((prev) => {
      if (defaultInlineExpanded && prev.length === 0 && parsedFiles.length > 0) {
        return parsedFiles
          .filter((entry) => !(collapseTestFiles && isTestFilePath(entry.file.path)))
          .map((entry) => entry.key);
      }
      if (prev.length === 0) return prev;
      const next = prev.filter((key) => validKeys.has(key));
      return next.length === prev.length ? prev : next;
    });
  }, [parsedFiles, defaultInlineExpanded, collapseTestFiles]);

  const totalAdditions = useMemo(
    () => parsedFiles.reduce((sum, entry) => sum + entry.additions, 0),
    [parsedFiles]
  );
  const totalDeletions = useMemo(
    () => parsedFiles.reduce((sum, entry) => sum + entry.deletions, 0),
    [parsedFiles]
  );

  const toggleInlineFile = (fileKey: string) => {
    setExpandedKeys((prev) =>
      prev.includes(fileKey) ? prev.filter((item) => item !== fileKey) : [...prev, fileKey]
    );
  };

  const handleHeaderViewChanges = () => {
    if (onViewChanges) {
      onViewChanges(parsedFiles.length === 1 ? parsedFiles[0].file.path : undefined);
      return;
    }
    if (parsedFiles.length === 0) return;
    const allExpanded = parsedFiles.every((entry) => expandedKeys.includes(entry.key));
    setExpandedKeys(allExpanded ? [] : parsedFiles.map((entry) => entry.key));
  };

  const handleRowActivate = (
    entry: ParsedTurnDiffFile,
    event?: React.MouseEvent<HTMLButtonElement>
  ) => {
    if ((event?.ctrlKey || event?.metaKey) && onOpenFile) {
      onOpenFile(entry.file.path);
      return;
    }
    if (onViewChanges) {
      onViewChanges(entry.file.path);
      return;
    }
    toggleInlineFile(entry.key);
  };

  const isEmpty = parsedFiles.length === 0;
  const emptyMessage = loading ? "正在加载更改…" : emptyText || "本轮暂无文件更改";
  const singleFile = parsedFiles.length === 1 ? parsedFiles[0] : null;
  const titleText = singleFile
    ? `已编辑 ${baseNameFsPath(singleFile.file.path) || singleFile.file.path}`
    : "已编辑的文件";

  const visibleFiles = showAllFiles ? parsedFiles : parsedFiles.slice(0, MAX_VISIBLE_FILES);
  const hiddenCount = Math.max(0, parsedFiles.length - visibleFiles.length);
  const revertHandler = reverted ? onReapply : onRevert;
  const showRevertControl = Boolean(revertHandler);

  return (
    <section className="turn-diff-panel" aria-label="已编辑的文件" data-turn-diff-card="true">
      <div className="turn-diff-header">
        <div className="turn-diff-header-main">
          <span className="turn-diff-header-icon" aria-hidden="true">
            <DiffIcon size={15} />
          </span>
          <span className="turn-diff-title" title={singleFile?.file.path || titleText}>
            {titleText}
          </span>
          {!isEmpty && (totalAdditions > 0 || totalDeletions > 0) && (
            <span
              className="turn-diff-summary-stats"
              aria-label={`共新增 ${totalAdditions} 行，删除 ${totalDeletions} 行`}
            >
              {totalAdditions > 0 && <span className="turn-diff-additions">+{totalAdditions}</span>}
              {totalDeletions > 0 && <span className="turn-diff-deletions">-{totalDeletions}</span>}
            </span>
          )}
          {loading && !isEmpty && <span className="turn-diff-loading">更新中…</span>}
        </div>

        <div className="turn-diff-header-actions">
          {showRevertControl && (
            <button
              type="button"
              className="turn-diff-action-btn"
              data-turn-diff-revert
              disabled={revertPending || isEmpty}
              onClick={() => void revertHandler?.()}
              title={reverted ? "重新应用本轮更改" : "撤销本轮更改"}
            >
              {reverted ? <RedoArrowSvg /> : <UndoArrowSvg />}
              <span>{reverted ? "重新应用" : "撤销"}</span>
            </button>
          )}
          {!isEmpty && (
            <button
              type="button"
              className="turn-diff-action-btn turn-diff-action-btn--primary"
              data-turn-diff-view-changes
              onClick={handleHeaderViewChanges}
            >
              查看更改
            </button>
          )}
        </div>
      </div>

      {isEmpty ? (
        <div className={`turn-diff-empty${loading ? " is-loading" : ""}`}>{emptyMessage}</div>
      ) : (
        <div className="turn-diff-files">
          {visibleFiles.map((entry) => {
            const expanded = expandedKeys.includes(entry.key);
            const diffKind = normalizeKind(entry.file.kind);
            const baseName = baseNameFsPath(entry.file.path) || entry.file.path;
            const parentDir = parentDirOf(entry.file.path);
            const showKindBadge = diffKind === "add" || diffKind === "delete";
            return (
              <div
                className={`turn-diff-file${expanded ? " is-expanded" : " is-collapsed"}`}
                key={entry.key}
              >
                <div className="turn-diff-file-head">
                  <button
                    type="button"
                    className="turn-diff-file-toggle"
                    aria-expanded={onViewChanges ? undefined : expanded}
                    onClick={(event) => handleRowActivate(entry, event)}
                    title={
                      onViewChanges
                        ? `查看 ${entry.file.path} 的更改（按住 Ctrl/Cmd 点击打开源文件）`
                        : expanded
                          ? "收起该文件差异"
                          : "展开该文件差异"
                    }
                  >
                    {!onViewChanges &&
                      (expanded ? <ChevronDownIcon size={12} /> : <ChevronRightIcon size={12} />)}
                    <span className="turn-diff-file-path" title={entry.file.path}>
                      {baseName}
                      {parentDir && <span className="turn-diff-file-dir">{parentDir}</span>}
                    </span>
                  </button>
                  {showKindBadge && (
                    <span className={`turn-diff-kind turn-diff-kind--${diffKind}`}>
                      {KIND_LABELS[diffKind]}
                    </span>
                  )}
                  <span
                    className="turn-diff-stats"
                    aria-label={`新增 ${entry.additions} 行，删除 ${entry.deletions} 行`}
                  >
                    {entry.additions > 0 && (
                      <span className="turn-diff-additions">+{entry.additions}</span>
                    )}
                    {entry.deletions > 0 && (
                      <span className="turn-diff-deletions">-{entry.deletions}</span>
                    )}
                  </span>
                  {onOpenFile && (
                    <button
                      type="button"
                      className="turn-diff-open-file"
                      onClick={(event) => {
                        event?.stopPropagation?.();
                        onOpenFile(entry.file.path);
                      }}
                      title={`打开源文件 ${entry.file.path}`}
                      aria-label={`打开文件 ${entry.file.path}`}
                    >
                      <FileCodeIcon size={13} />
                    </button>
                  )}
                </div>

                {expanded && (
                  <div className="turn-diff-code">
                    {entry.lines.length === 0 ? (
                      <div className="turn-diff-file-empty">该文件暂无差异内容</div>
                    ) : (
                      entry.lines.map((line, lineIndex) => (
                        <div
                          key={lineIndex}
                          className={`turn-diff-line turn-diff-line--${line.type}`}
                        >
                          {line.text.length > 0 ? line.text : "\u00A0"}
                        </div>
                      ))
                    )}
                  </div>
                )}
              </div>
            );
          })}

          {parsedFiles.length > MAX_VISIBLE_FILES && (
            <button
              type="button"
              className="turn-diff-show-more-btn"
              data-turn-diff-show-more
              onClick={() => setShowAllFiles((prev) => !prev)}
            >
              {showAllFiles ? "收起文件" : `再显示 ${hiddenCount} 个文件`}
            </button>
          )}
        </div>
      )}
    </section>
  );
};
