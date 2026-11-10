/**
 * Layers tab.
 *
 * A store-driven tree of the active scene: the page root frame ("Desktop") with
 * a Primary badge, or a component variant root while editing a component, with
 * frames/text/images/component instances beneath it. Rows support select,
 * inline rename, a context menu, visibility/lock toggles and drag
 * reorder/reparent through the project store so undo/redo sees one entry per
 * gesture. Collapse state is local; Alt+L collapses every group.
 */

import {
  componentSlotNames,
  findNode,
  findParent,
  findSlotContentHost,
  getTargetRoot,
  indexOfNode,
  isSelfOrDescendant,
  moveNode,
  type NodeId,
  renameNode,
  type SceneNode,
  setNodeLocked,
  setNodeVisible,
  walkNodes,
} from "@webfm/model";
import {
  Fragment,
  type DragEvent as ReactDragEvent,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { activeSceneOf, useProjectStore } from "../../state/project-store";
import { Icon, type IconName } from "../icons";
import { useUIStore } from "../ui-store";
import "./LayersPanel.css";

type DropPosition = "before" | "after" | "inside";

interface DropTarget {
  nodeId: NodeId;
  position: DropPosition;
}

interface EditingName {
  id: NodeId;
  value: string;
}

function glyphFor(node: SceneNode): IconName {
  if (node.type === "text") return "text";
  if (node.type === "image") return "image";
  if (node.type === "componentInstance") return "component";
  if (node.type === "codeComponent") return "component";
  if (node.type === "frame") {
    const mode = node.responsive.base.layout?.mode;
    if (mode === "stack") return "stack";
    if (mode === "grid") return "grid";
  }
  return "frame";
}

function isExpandable(node: SceneNode): boolean {
  if (node.type === "frame") return node.children.length > 0;
  if (node.type === "componentInstance" && node.slotContents) {
    return Object.values(node.slotContents).some((children) => children.length > 0);
  }
  return false;
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target.isContentEditable;
}

export function LayersPanel() {
  const project = useProjectStore((state) => state.project);
  const activePageId = useProjectStore((state) => state.activePageId);
  const editingComponent = useProjectStore((state) => state.editingComponent);
  const selection = useProjectStore((state) => state.selection);
  const select = useProjectStore((state) => state.select);
  const selectMany = useProjectStore((state) => state.selectMany);
  const applyRecipe = useProjectStore((state) => state.applyRecipe);
  const renameComponent = useProjectStore((state) => state.renameComponent);

  const scene = activeSceneOf(project, activePageId, editingComponent);
  const root = scene?.root ?? null;
  const isComponentMode = scene?.kind === "component";

  const [query, setQuery] = useState("");
  const [collapsed, setCollapsed] = useState<ReadonlySet<NodeId>>(() => new Set());
  const [editing, setEditing] = useState<EditingName | null>(null);
  const [draggingId, setDraggingId] = useState<NodeId | null>(null);
  const [drop, setDrop] = useState<DropTarget | null>(null);

  const draggedIdsRef = useRef<NodeId[]>([]);
  const cancelRenameRef = useRef<NodeId | null>(null);
  const treeRef = useRef<HTMLDivElement | null>(null);
  const rangeAnchorRef = useRef<NodeId | null>(null);

  const selectionSet = useMemo(() => new Set(selection), [selection]);


  // Canvas selection keeps the tree in sync: expand the ancestors of the
  // selected layer and scroll its row into view, as Framer does.
  useEffect(() => {
    if (!root || selection.length === 0) return;
    const ancestors = new Set<NodeId>();
    for (const id of selection) {
      const host = findSlotContentHost(root, id);
      if (host) ancestors.add(host.instance.id);
      let parent = findParent(root, id);
      while (parent) {
        ancestors.add(parent.id);
        parent = findParent(root, parent.id);
      }
    }
    setCollapsed((current) => {
      if (![...ancestors].some((id) => current.has(id))) return current;
      const next = new Set(current);
      for (const id of ancestors) next.delete(id);
      return next;
    });
    const selected = selection[0];
    const row = selected
      ? treeRef.current?.querySelector<HTMLElement>(`[data-layer-id="${CSS.escape(selected)}"]`)
      : null;
    row?.scrollIntoView({ block: "nearest" });
  }, [selection, root]);

  // Stable ref callback: focus and select the text the moment rename mounts.
  const focusRename = useCallback((element: HTMLInputElement | null) => {
    if (!element) return;
    element.focus();
    element.select();
  }, []);

  // Entering or leaving a component replaces the tree; drop transient UI so a
  // rename never targets a node id from the previous scene.
  // biome-ignore lint/correctness/useExhaustiveDependencies: the session object is the trigger
  useEffect(() => {
    setEditing(null);
  }, [editingComponent]);

  /** Search keeps matches and all of their ancestors; null means no filter. */
  const matching = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!root || needle.length === 0) return null;
    const hits = new Set<NodeId>();
    const visit = (node: SceneNode): boolean => {
      let hit = node.name.toLowerCase().includes(needle);
      if (node.type === "frame") {
        for (const child of node.children) {
          if (visit(child)) hit = true;
        }
      } else if (node.type === "componentInstance" && node.slotContents) {
        for (const children of Object.values(node.slotContents)) {
          for (const child of children) {
            if (visit(child)) hit = true;
          }
        }
      }
      if (hit) hits.add(node.id);
      return hit;
    };
    visit(root);
    return hits;
  }, [root, query]);
  /** Rows currently visible in the tree, in rendered order (for Shift ranges). */
  const visibleOrder = useMemo(() => {
    const order: NodeId[] = [];
    const visit = (node: SceneNode): void => {
      order.push(node.id);
      if (node.type === "frame") {
        if (collapsed.has(node.id) && !matching) return;
        for (const child of node.children) visit(child);
      } else if (node.type === "componentInstance" && node.slotContents) {
        if (collapsed.has(node.id) && !matching) return;
        for (const children of Object.values(node.slotContents)) {
          for (const child of children) visit(child);
        }
      }
    };
    if (root) visit(root);
    return order;
  }, [root, collapsed, matching]);

  // Alt+L collapses every group (the shortcut registry leaves inputs alone).
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      if (!event.altKey || event.metaKey || event.ctrlKey || event.code !== "KeyL") return;
      if (isEditableTarget(event.target) || !root) return;
      event.preventDefault();
      const ids = new Set<NodeId>();
      walkNodes(root, (node) => {
        if (isExpandable(node)) ids.add(node.id);
      });
      setCollapsed(ids);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [root]);

  const toggleCollapsed = (nodeId: NodeId): void => {
    setCollapsed((current) => {
      const next = new Set(current);
      if (next.has(nodeId)) next.delete(nodeId);
      else next.add(nodeId);
      return next;
    });
  };

  const startRename = (node: SceneNode): void => {
    cancelRenameRef.current = null;
    const rootComponent =
      isComponentMode && node.id === root?.id ? (scene?.component ?? null) : null;
    setEditing({
      id: node.id,
      value: rootComponent ? rootComponent.name : node.name,
    });
  };

  const commitRename = (nodeId: NodeId, rawValue: string): void => {
    if (cancelRenameRef.current === nodeId) {
      cancelRenameRef.current = null;
      setEditing((current) => (current?.id === nodeId ? null : current));
      return;
    }
    const name = rawValue.trim();
    const state = useProjectStore.getState();
    const currentScene = activeSceneOf(state.project, state.activePageId, state.editingComponent);
    if (name.length > 0 && currentScene) {
      const renamesComponent = currentScene.kind === "component" && nodeId === currentScene.root.id;
      if (renamesComponent && currentScene.component) {
        if (currentScene.component.name !== name) {
          renameComponent(currentScene.component.id, name);
        }
      } else {
        const node = findNode(currentScene.root, nodeId);
        if (node && node.name !== name) {
          applyRecipe("Rename layer", (draft) => {
            renameNode(draft, { ...currentScene.target, nodeId }, name);
          });
        }
      }
    }
    setEditing((current) => (current?.id === nodeId ? null : current));
  };

  const cancelRename = (nodeId: NodeId): void => {
    cancelRenameRef.current = nodeId;
    setEditing((current) => (current?.id === nodeId ? null : current));
  };

  // The layer context menu dispatches this so "Rename" opens the inline field.
  useEffect(() => {
    const handleRename = (event: Event): void => {
      const nodeId = (event as CustomEvent<NodeId>).detail;
      if (typeof nodeId !== "string" || !root) return;
      const node = findNode(root, nodeId);
      if (!node) return;
      cancelRenameRef.current = null;
      const rootComponent =
        isComponentMode && node.id === root.id ? (scene?.component ?? null) : null;
      setEditing({
        id: node.id,
        value: rootComponent ? rootComponent.name : node.name,
      });
    };
    window.addEventListener("wfm:rename-node", handleRename);
    return () => window.removeEventListener("wfm:rename-node", handleRename);
  }, [root, isComponentMode, scene]);

  const toggleVisibility = (node: SceneNode): void => {
    if (!scene) return;
    applyRecipe(node.visible ? "Hide layer" : "Show layer", (draft) => {
      setNodeVisible(draft, { ...scene.target, nodeId: node.id }, !node.visible);
    });
  };

  const toggleLock = (node: SceneNode): void => {
    if (!scene) return;
    applyRecipe(node.locked ? "Unlock layer" : "Lock layer", (draft) => {
      setNodeLocked(draft, { ...scene.target, nodeId: node.id }, !node.locked);
    });
  };

  const openMenuAt = (clientX: number, clientY: number, node: SceneNode): void => {
    select(node.id);
    useUIStore.getState().openContextMenu({ x: clientX, y: clientY, nodeId: node.id });
  };

  const openMenu = (event: ReactMouseEvent, node: SceneNode): void => {
    event.preventDefault();
    event.stopPropagation();
    const state = useProjectStore.getState();
    if (!state.selection.includes(node.id)) {
      select(node.id, event.shiftKey || event.metaKey || event.ctrlKey);
    }
    useUIStore.getState().openContextMenu({
      x: event.clientX,
      y: event.clientY,
      nodeId: node.id,
    });
  };

  const resolveDropPosition = (
    event: ReactDragEvent<HTMLDivElement>,
    node: SceneNode,
  ): DropPosition => {
    const rect = event.currentTarget.getBoundingClientRect();
    if (!root || node.id === root.id) return "inside";
    const ratio = rect.height > 0 ? (event.clientY - rect.top) / rect.height : 0.5;
    if (node.type === "frame" && ratio > 0.25 && ratio < 0.75) return "inside";
    return ratio < 0.5 ? "before" : "after";
  };

  const canDropOn = (node: SceneNode, draggedIds: NodeId[]): boolean => {
    if (!root || draggedIds.length === 0) return false;
    if (node.locked) return false;
    return draggedIds.every(
      (draggedId) => draggedId !== node.id && !isSelfOrDescendant(root, draggedId, node.id),
    );
  };

  const handleDragStart = (event: ReactDragEvent<HTMLDivElement>, node: SceneNode): void => {
    if (!scene || node.locked || node.id === scene.root.id) {
      event.preventDefault();
      return;
    }
    // Dragging any selected row moves the whole top-level selection, as in
    // Framer. Dragging an unselected row moves just that row.
    const state = useProjectStore.getState();
    const selected = state.selection.includes(node.id) ? state.selection : [node.id];
    const moveIds = selected.filter((id) => {
      if (id === scene.root.id) return false;
      const candidate = findNode(scene.root, id);
      if (!candidate || candidate.locked) return false;
      return !selected.some(
        (other) => other !== id && isSelfOrDescendant(scene.root, other, id),
      );
    });
    if (moveIds.length === 0) {
      event.preventDefault();
      return;
    }
    draggedIdsRef.current = moveIds;
    setDraggingId(node.id);
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("text/plain", moveIds.join(","));
  };

  const handleDragOver = (event: ReactDragEvent<HTMLDivElement>, node: SceneNode): void => {
    const draggedIds = draggedIdsRef.current;
    if (!canDropOn(node, draggedIds)) {
      event.dataTransfer.dropEffect = "none";
      setDrop(null);
      return;
    }
    event.preventDefault();
    event.dataTransfer.dropEffect = "move";
    const position = resolveDropPosition(event, node);
    setDrop((current) =>
      current?.nodeId === node.id && current.position === position
        ? current
        : { nodeId: node.id, position },
    );
  };

  const clearDrag = (): void => {
    draggedIdsRef.current = [];
    setDraggingId(null);
    setDrop(null);
  };

  const handleDrop = (event: ReactDragEvent<HTMLDivElement>, node: SceneNode): void => {
    event.preventDefault();
    const draggedIds = draggedIdsRef.current;
    const position = drop?.nodeId === node.id ? drop.position : resolveDropPosition(event, node);
    clearDrag();
    if (!scene || !canDropOn(node, draggedIds)) return;

    let parentId: NodeId;
    let anchorId: NodeId | null = null;
    if (position === "inside") {
      if (node.type !== "frame") return;
      parentId = node.id;
    } else {
      const parent = findParent(scene.root, node.id);
      if (!parent) return;
      parentId = parent.id;
      anchorId = node.id;
    }

    applyRecipe("Move layer", (draft) => {
      const draftRoot = getTargetRoot(draft, scene.target);
      for (const draggedId of draggedIds) {
        const parentDraft = findNode(draftRoot, parentId);
        if (!parentDraft || parentDraft.type !== "frame") return;
        let index = parentDraft.children.length;
        if (anchorId) {
          const anchorIndex = indexOfNode(parentDraft, anchorId);
          if (anchorIndex === -1) return;
          index = anchorIndex + (position === "after" ? 1 : 0);
          const previousParent = findParent(draftRoot, draggedId);
          if (previousParent && previousParent.id === parentId) {
            const previousIndex = indexOfNode(previousParent, draggedId);
            if (previousIndex !== -1 && previousIndex < index) index -= 1;
          }
        }
        moveNode(draft, { ...scene.target, nodeId: draggedId, parentId, index });
      }
    });
  };

  const slotDropKey = (instanceId: NodeId, slotName: string): string =>
    `slot:${instanceId}:${slotName}`;

  const handleSlotDragOver = (
    event: ReactDragEvent<HTMLDivElement>,
    instanceId: NodeId,
    slotName: string,
  ): void => {
    const draggedIds = draggedIdsRef.current;
    if (!root || draggedIds.length === 0) {
      setDrop(null);
      return;
    }
    // A layer cannot be moved into a slot of its own instance or child.
    const invalid = draggedIds.some(
      (draggedId) =>
        draggedId === instanceId || isSelfOrDescendant(root, draggedId, instanceId),
    );
    if (invalid) {
      event.dataTransfer.dropEffect = "none";
      setDrop(null);
      return;
    }
    event.preventDefault();
    event.dataTransfer.dropEffect = "move";
    const key = slotDropKey(instanceId, slotName);
    setDrop((current) =>
      current?.nodeId === key && current.position === "inside"
        ? current
        : { nodeId: key, position: "inside" },
    );
  };

  const handleSlotDrop = (
    event: ReactDragEvent<HTMLDivElement>,
    instanceId: NodeId,
    slotName: string,
  ): void => {
    event.preventDefault();
    const draggedIds = [...draggedIdsRef.current];
    clearDrag();
    if (!scene || draggedIds.length === 0) return;
    useProjectStore.getState().moveNodesToSlot(draggedIds, instanceId, slotName);
  };

  const handleRowKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>, node: SceneNode): void => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      select(node.id, event.shiftKey || event.metaKey || event.ctrlKey);
      return;
    }
    if (event.key === "ContextMenu" || (event.shiftKey && event.key === "F10")) {
      event.preventDefault();
      const rect = event.currentTarget.getBoundingClientRect();
      openMenuAt(rect.left + 12, rect.top + 12, node);
    }
  };

  const handleRowDoubleClick = (node: SceneNode): void => {
    if (node.type === "componentInstance") {
      useProjectStore
        .getState()
        .enterComponent(node.componentId, node.variantId ?? undefined, node.id);
      return;
    }
    startRename(node);
  };

  const renderNode = (
    node: SceneNode,
    depth: number,
    topLevelSlotContent = false,
  ): ReactNode => {
    if (!root) return null;
    if (matching && !matching.has(node.id)) return null;

    const isRoot = node.id === root.id;
    const isSelected = selectionSet.has(node.id);
    const isEditing = editing?.id === node.id;
    const isInstance = node.type === "componentInstance";
    const instanceComponent = isInstance
      ? (project?.components.find((candidate) => candidate.id === node.componentId) ?? null)
      : null;
    const slotNames = isInstance
      ? instanceComponent
        ? componentSlotNames(instanceComponent)
        : Object.keys(node.slotContents ?? {})
      : [];
    const expandable = isExpandable(node) || slotNames.length > 0;
    const open = matching ? true : !collapsed.has(node.id);
    const dropPosition = drop?.nodeId === node.id ? drop.position : null;
    const rootLabel = isRoot
      ? (scene?.component?.name ?? scene?.variant?.name ?? node.name)
      : node.name;

    const rowClass = ["wfm-list-row", "wfm-layer-row"];
    if (isSelected) rowClass.push("is-selected");
    if (!node.visible) rowClass.push("is-hidden");
    if (isInstance) rowClass.push("is-instance");
    if (draggingId === node.id) rowClass.push("is-dragging");
    if (dropPosition) rowClass.push(`is-drop-${dropPosition}`);

    const row = (
      <div
        key={node.id}
        role="treeitem"
        aria-selected={isSelected}
        aria-level={depth + 1}
        data-layer-id={node.id}
        aria-expanded={expandable ? open : undefined}
        tabIndex={0}
        className={rowClass.join(" ")}
        style={{ paddingLeft: 8 + depth * 12 }}
        draggable={!isEditing && !isRoot && !node.locked && !topLevelSlotContent}
        onClick={(event) => {
          // Shift selects a contiguous run of rows, as in Framer's layer list.
          if (event.shiftKey && rangeAnchorRef.current) {
            const from = visibleOrder.indexOf(rangeAnchorRef.current);
            const to = visibleOrder.indexOf(node.id);
            if (from >= 0 && to >= 0) {
              const [start, end] = from < to ? [from, to] : [to, from];
              selectMany(visibleOrder.slice(start, end + 1));
              return;
            }
          }
          select(node.id, event.metaKey || event.ctrlKey);
          rangeAnchorRef.current = node.id;
        }}
        onDoubleClick={() => handleRowDoubleClick(node)}
        onPointerEnter={() => {
          if (isRoot || node.locked) return;
          useProjectStore.getState().setHovered(node.id);
        }}
        onPointerLeave={() => {
          const store = useProjectStore.getState();
          if (store.hoveredNodeId === node.id) store.setHovered(null);
        }}
        onContextMenu={(event) => openMenu(event, node)}
        onKeyDown={(event) => handleRowKeyDown(event, node)}
        onDragStart={(event) => handleDragStart(event, node)}
        onDragOver={(event) => handleDragOver(event, node)}
        onDrop={(event) => handleDrop(event, node)}
        onDragEnd={clearDrag}
      >
        <span className="wfm-layer-row__lead">
          {expandable ? (
            <button
              type="button"
              className="wfm-layer-row__disclosure"
              tabIndex={-1}
              aria-label={open ? "Collapse layer" : "Expand layer"}
              onClick={(event) => {
                event.stopPropagation();
                toggleCollapsed(node.id);
              }}
            >
              <Icon name={open ? "chevron-down" : "chevron-right"} size={12} />
            </button>
          ) : null}
        </span>
        <Icon
          name={glyphFor(node)}
          size={16}
          className={`wfm-layer-row__glyph${isInstance ? " wfm-layer-row__glyph--component" : ""}`}
        />
        {isEditing ? (
          <input
            className="wfm-layer-row__rename"
            value={editing.value}
            ref={focusRename}
            aria-label="Layer name"
            onClick={(event) => event.stopPropagation()}
            onDoubleClick={(event) => event.stopPropagation()}
            onChange={(event) => setEditing({ id: node.id, value: event.target.value })}
            onBlur={() => commitRename(node.id, editing.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                event.stopPropagation();
                commitRename(node.id, editing.value);
              } else if (event.key === "Escape") {
                event.preventDefault();
                event.stopPropagation();
                cancelRename(node.id);
              }
            }}
          />
        ) : (
          <span className="wfm-list-row__name">{rootLabel}</span>
        )}
        <span
          className={`wfm-layer-row__actions${!node.visible || node.locked ? " is-visible" : ""}`}
        >
          <button
            type="button"
            className="wfm-layer-row__action"
            title={node.visible ? "Hide layer" : "Show layer"}
            aria-label={node.visible ? "Hide layer" : "Show layer"}
            onClick={(event) => {
              event.stopPropagation();
              toggleVisibility(node);
            }}
          >
            <Icon name={node.visible ? "eye" : "eye-off"} size={13} />
          </button>
          <button
            type="button"
            className="wfm-layer-row__action"
            title={node.locked ? "Unlock layer" : "Lock layer"}
            aria-label={node.locked ? "Unlock layer" : "Lock layer"}
            onClick={(event) => {
              event.stopPropagation();
              toggleLock(node);
            }}
          >
            <Icon name={node.locked ? "lock" : "unlock"} size={13} />
          </button>
        </span>
        {isRoot ? (
          isComponentMode && scene?.variant ? (
            <span className="wfm-badge wfm-badge--variant" title={scene.variant.name}>
              {scene.variant.name}
            </span>
          ) : (
            <span className="wfm-badge">Primary</span>
          )
        ) : null}
      </div>
    );

    if (!expandable || !open) return <Fragment key={node.id}>{row}</Fragment>;

    const renderChildren = (parent: SceneNode, childDepth: number): ReactNode => {
      if (parent.type === "frame") {
        return parent.children.map((child) => renderNode(child, childDepth));
      }
      if (parent.type === "componentInstance") {
        return slotNames.flatMap((slotName) => {
          const children = parent.slotContents?.[slotName] ?? [];
          const visibleChildren = matching
            ? children.filter((child) => matching.has(child.id))
            : children;
          if (matching && visibleChildren.length === 0) return [];
          const key = slotDropKey(parent.id, slotName);
          const isDrop = drop?.nodeId === key;
          return [
            <div
              key={key}
              className={`wfm-layer-row wfm-layer-row--slot${isDrop ? " is-drop-inside" : ""}`}
              style={{ paddingLeft: 8 + childDepth * 12 }}
              onDragOver={(event) => handleSlotDragOver(event, parent.id, slotName)}
              onDrop={(event) => handleSlotDrop(event, parent.id, slotName)}
            >
              <span className="wfm-layer-row__lead" />
              <Icon name="component" size={16} className="wfm-layer-row__glyph" />
              <span className="wfm-list-row__name">{slotName}</span>
              {children.length === 0 ? (
                <span className="wfm-layer-row__slot-hint">Drop layers here</span>
              ) : null}
              <span className="wfm-badge wfm-badge--slot">Slot</span>
            </div>,
            ...visibleChildren.map((child) => renderNode(child, childDepth + 1, true)),
          ];
        });
      }
      return null;
    };

    return (
      <Fragment key={node.id}>
        {row}
        {renderChildren(node, depth + 1)}
      </Fragment>
    );
  };

  return (
    <div className="wfm-panel-control">
      {isComponentMode ? (
        <button
          type="button"
          className="wfm-path-button wfm-path-button--component"
          title={scene?.component?.name ?? "Component"}
        >
          <Icon name="component" size={16} className="wfm-path-button__component-glyph" />
          <span>{scene?.component?.name ?? "Component"}</span>
        </button>
      ) : (
        <button type="button" className="wfm-path-button" title="Home">
          <Icon name="home" size={16} />
          <span>Home</span>
          <Icon name="chevron-down" size={14} />
        </button>
      )}

      <div className="wfm-search">
        <Icon name="search" size={14} />
        <input
          type="text"
          value={query}
          placeholder="Search..."
          aria-label="Search layers"
          onChange={(event) => setQuery(event.target.value)}
        />
      </div>

      <div className="wfm-layers__divider" />

      <div className="wfm-layer-tree" role="tree" aria-label="Layers" ref={treeRef}>
        {root ? renderNode(root, 0) : null}
      </div>

    </div>
  );
}
