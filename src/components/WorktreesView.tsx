import React, { useEffect } from "react";

interface WorktreesViewProps {
  onRedirectToSettings?: () => void;
}

/**
 * @deprecated Standalone `/worktrees` custom wheel retired to match Official
 * Codex App 26.1120 (`Settings -> Worktrees`: `WorktreeSettings` + `WorktreeInventory`).
 */
export const WorktreesView: React.FC<WorktreesViewProps> = ({
  onRedirectToSettings,
}) => {
  useEffect(() => {
    onRedirectToSettings?.();
  }, [onRedirectToSettings]);

  return null;
};
