'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Button, Input } from './ui';
import { relativeTime } from '@/lib/format';
import { motionState, motionHint, MOTION_BG, type MotionState } from '@/lib/motion';
import { useInactiveAfterSec } from '@/lib/fleet-settings';
import { AssetGlyph } from './AssetTypePicker';
import { ASSET_LABEL } from '@/lib/asset-icons';
import type { Device, Position, Department } from '@/lib/types';

export function displayName(d: Device): string {
  return d.name?.trim() || d.model;
}

/**
 * A folder, drawn rather than typed.
 *
 * This was an emoji (📁 / 📂), which meant it could not be coloured, sized or
 * aligned with anything — and rendered as a different picture on every OS,
 * beside vehicle glyphs that are all SVG. Two tones give it the same slight
 * depth the status pills have: the body in the inherited colour, the front
 * panel lighter, so the shape still reads at 16px.
 */
function FolderGlyph({ open, size = 16 }: { open: boolean; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden className="shrink-0">
      {/*
        Back of the folder including the tab, drawn translucent so the solid
        front reads against it. It has to be THIS layer that is translucent:
        the same colour at partial alpha over an opaque copy of itself
        composites back to the same colour, and the shape disappears.
      */}
      <path
        fill="currentColor"
        opacity="0.45"
        d="M3 6.75A2.25 2.25 0 0 1 5.25 4.5h3.19c.6 0 1.17.24 1.59.66l1.06 1.06c.14.15.33.23.53.23h7.13A2.25 2.25 0 0 1 21 8.7v9.05A2.25 2.25 0 0 1 18.75 20H5.25A2.25 2.25 0 0 1 3 17.75V6.75Z"
      />
      {/* Front panel, solid. Leans out of the folder when open, so the state
          reads from the silhouette and not only from the chevron. */}
      <path
        fill="currentColor"
        d={
          open
            ? 'M5.9 11.2h15.4a1.3 1.3 0 0 1 1.25 1.66l-1.55 5.3A2.25 2.25 0 0 1 18.74 20H5.25A2.25 2.25 0 0 1 3 17.75v-3.2c0-.2.03-.4.09-.6l.37-1.24a1.5 1.5 0 0 1 1.44-1.07Z'
            : 'M3 11.2h18v6.55A2.25 2.25 0 0 1 18.75 20H5.25A2.25 2.25 0 0 1 3 17.75V11.2Z'
        }
      />
    </svg>
  );
}

/** Pseudo-group id for devices with no department. Never sent to the API as-is. */
const UNGROUPED = '__ungrouped__';

/**
 * Indent geometry, in px. A group row spends its first ~16px on the chevron, so
 * a device indented by one plain step would put its checkbox at the same x as
 * its parent's — the nesting reads as flat. DEVICE_INSET steps devices past the
 * chevron *and* one level in, landing them level with a subgroup at the same
 * depth, which is what they are.
 */
const INDENT = 16;
const ROW_PAD = 4;
const DEVICE_INSET = 32;
const groupPad = (depth: number) => depth * INDENT + ROW_PAD;
const devicePad = (depth: number) => depth * INDENT + ROW_PAD + DEVICE_INSET;

/** What a drag is carrying. Kept in a ref — dataTransfer is only used to satisfy HTML5 DnD. */
type DragPayload =
  | { kind: 'devices'; ids: string[] }
  | { kind: 'group'; id: string };

interface TreeNode {
  id: string;
  name: string;
  /** Ungrouped is a rendering convenience, not a real group: no rename/delete/re-parent. */
  real: boolean;
  children: TreeNode[];
  devices: Device[];
  /** Devices in this node *and* everything beneath it — what the count badge shows. */
  subtreeDevices: Device[];
}

/** Sidebar dot: same classifier as the map marker, so the two never disagree. */
function statusTone(d: Device, pos: Position | undefined, inactiveAfterSec: number): { cls: string; title: string } {
  // A plain helper, not a component: it is called once per device inside a
  // render loop, so the threshold is passed in rather than read from context.
  const state = motionState(d, pos, Date.now(), inactiveAfterSec);
  return { cls: MOTION_BG[state], title: motionHint(state, pos, relativeTime) };
}

/** Checkbox that can render the third, "some but not all" state. */
function TriCheck({
  state, onChange, label,
}: {
  state: 'on' | 'off' | 'partial';
  onChange: () => void;
  label: string;
}) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (ref.current) ref.current.indeterminate = state === 'partial';
  }, [state]);
  return (
    <input
      ref={ref}
      type="checkbox"
      aria-label={label}
      checked={state === 'on'}
      onChange={onChange}
      onClick={(e) => e.stopPropagation()}
      className="h-3.5 w-3.5 shrink-0 accent-brand touch:h-[18px] touch:w-[18px]"
    />
  );
}

/**
 * The row-menu glyph set.
 *
 * Local to this file and grouped under one object: they exist only to label
 * these menu items, and a flat list of eight similarly-named exports in the
 * shared icon module would invite them being used as general-purpose icons,
 * which they are not drawn for — they are all 14px, stroke 1.8, and tuned to
 * read at that one size.
 */
const mi = {
  width: 14,
  height: 14,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.8,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  'aria-hidden': true,
};

const MenuIcon = {
  /** Edit — a pencil. Every property of the thing, not just its name. */
  Edit: () => (
    <svg {...mi}><path d="M4 20h4L19.5 8.5a2.1 2.1 0 0 0-3-3L5 17v3Z" /><path d="M14.5 6.5 17.5 9.5" /></svg>
  ),
  /** Rename — a text cursor, because this edits the label in place. */
  Rename: () => (
    <svg {...mi}><path d="M12 5v14" /><path d="M8.5 5h7M8.5 19h7" /></svg>
  ),
  /** Show on map — the same pin as the product mark. */
  Pin: () => (
    <svg {...mi}><path d="M12 21s7-6.2 7-11a7 7 0 1 0-14 0c0 4.8 7 11 7 11Z" /><circle cx="12" cy="10" r="2.5" /></svg>
  ),
  /** History — a clock turned back. */
  History: () => (
    <svg {...mi}><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></svg>
  ),
  /** Move — into a folder. */
  Move: () => (
    <svg {...mi}><path d="M3 7.5A1.5 1.5 0 0 1 4.5 6h4L10 8h9.5A1.5 1.5 0 0 1 21 9.5v8a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17.5v-10Z" /></svg>
  ),
  /** Remove from group — out of the folder, rather than deleted. */
  Ungroup: () => (
    <svg {...mi}><path d="M3 7.5A1.5 1.5 0 0 1 4.5 6h4L10 8h9.5A1.5 1.5 0 0 1 21 9.5v8a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17.5v-10Z" /><path d="M9 13.5h6" /></svg>
  ),
  /** New subgroup — a folder with a plus. */
  NewGroup: () => (
    <svg {...mi}><path d="M3 7.5A1.5 1.5 0 0 1 4.5 6h4L10 8h9.5A1.5 1.5 0 0 1 21 9.5v8a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17.5v-10Z" /><path d="M12 11v6M9 14h6" /></svg>
  ),
  /**
   * Delete — a bin. This replaces the 🗑 emoji that was being used elsewhere
   * in this file: an emoji is rendered by the platform's font, so it was a
   * different glyph on every OS and could not take the row's red.
   */
  Trash: () => (
    <svg {...mi}><path d="M4.5 7h15" /><path d="M9.5 7V5.5A1.5 1.5 0 0 1 11 4h2a1.5 1.5 0 0 1 1.5 1.5V7" /><path d="M6.5 7l.8 11.1A1.5 1.5 0 0 0 8.8 19.5h6.4a1.5 1.5 0 0 0 1.5-1.4L17.5 7" /></svg>
  ),
};

/**
 * Small popover anchored under its trigger. Closes on outside click or Escape.
 *
 * Every item carries a glyph. A menu where only some rows have one reads as a
 * mistake, so `icon` is required rather than optional — if a new action has no
 * obvious glyph, that is a sign the action needs a clearer name.
 *
 * Labels never wrap. "Remove from group" was folding onto a second line and
 * making one row twice the height of its neighbours, which is worse than a
 * wider menu: a list of actions is scanned down the left edge, and a ragged
 * right edge costs nothing. `min-w-44` fits the longest label this menu has,
 * and `whitespace-nowrap` means a longer one widens the box instead of
 * breaking. No label ends in an ellipsis — "opens a dialog" is not something
 * the reader needs told, and three dots on half the rows is just noise.
 */
function RowMenu({ items }: { items: Array<{ label: string; icon: React.ReactNode; onClick: () => void; danger?: boolean }> }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', away);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', away); document.removeEventListener('keydown', esc); };
  }, [open]);

  return (
    <div ref={box} className="relative shrink-0">
      <button
        aria-label="Actions"
        onClick={(e) => { e.stopPropagation(); setOpen((o) => !o); }}
        className={`rounded px-1 text-fg-subtle hover:bg-surface-2 hover:text-fg touch:px-2.5 touch:py-1.5 ${open ? 'bg-surface-2 text-fg' : ''}`}
      >
        ⋮
      </button>
      {open && (
        <div className="absolute right-0 top-full z-40 mt-0.5 min-w-44 overflow-hidden rounded-lg border border-border bg-surface py-1 shadow-lg">
          {items.map((it) => (
            <button
              key={it.label}
              onClick={(e) => { e.stopPropagation(); setOpen(false); it.onClick(); }}
              className={`flex w-full items-center gap-2.5 whitespace-nowrap px-3 py-1.5 text-left text-sm hover:bg-surface-2 ${
                it.danger ? 'text-danger' : 'text-fg'
              }`}
            >
              {/* The glyph inherits the row's colour, so the destructive row's
                  icon is red too rather than a neutral mark beside red text. */}
              <span className={`shrink-0 ${it.danger ? '' : 'text-fg-subtle'}`}>{it.icon}</span>
              {it.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function DeviceTree({
  devices, positions, departments, selectedId, loading = false,
  onSelect, onCreateGroup, onRenameGroup, onMoveGroup, onDeleteGroup, onMoveDevices, onRenameDevice, onDeleteDevice, onEditDevice,
  onRestoreDevice, deletedDevices = [], statusFilter, onAddDevice, onViewHistory, onZoomTo,
  checked, setChecked,
}: {
  devices: Device[];
  positions: Record<string, Position>;
  departments: Department[];
  selectedId: string | null;
  loading?: boolean;
  onSelect: (id: string) => void;
  onCreateGroup: (name: string, parentId: string | null) => Promise<void>;
  onRenameGroup: (id: string, name: string) => Promise<void>;
  onMoveGroup: (id: string, parentId: string | null) => Promise<void>;
  onDeleteGroup: (id: string) => Promise<void>;
  onMoveDevices: (deviceIds: string[], departmentId: string | null) => Promise<void>;
  onRenameDevice: (deviceId: string, name: string) => Promise<void>;
  /** Open the full property editor for this device. */
  onEditDevice: (device: Device) => void;
  /** Soft delete — the device is hidden, its history kept; it appears under "Recently deleted". */
  onDeleteDevice: (device: Device) => Promise<void>;
  onRestoreDevice: (device: Device) => Promise<void>;
  /** Soft-deleted devices, shown in a collapsed section so restore is discoverable. */
  deletedDevices?: Device[];
  /** active motion-state filter from the map tiles; empty = show all */
  statusFilter: Set<MotionState>;
  onAddDevice: () => void;
  /** Open the period picker for this device's past track. */
  onViewHistory: (deviceId: string) => void;
  /**
   * Frame these devices without opening any device's card. Called with the
   * whole ticked selection — empty when the last one is cleared, which sends
   * the map back to its opening view. `tighten` says the selection shrank, so
   * the camera should close in on what is left rather than hold its distance.
   */
  onZoomTo: (deviceIds: string[], tighten?: boolean) => void;
  /**
   * The ticked devices. Owned by the page rather than by this tree: ticking is
   * no longer a sidebar-local affair now that it aims the map camera and is
   * reported back on the map itself.
   */
  checked: Set<string>;
  setChecked: React.Dispatch<React.SetStateAction<Set<string>>>;
}) {
  const [query, setQuery] = useState('');
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [renaming, setRenaming] = useState<string | null>(null);
  const [addingUnder, setAddingUnder] = useState<string | null | undefined>(undefined); // undefined = not adding
  const [draftName, setDraftName] = useState('');
  const [dropTarget, setDropTarget] = useState<string | null>(null);
  const drag = useRef<DragPayload | null>(null);

  const inactiveAfterSec = useInactiveAfterSec();
  const q = query.trim().toLowerCase();

  const matches = (d: Device) => {
    const hay = `${d.name ?? ''} ${d.imei} ${d.model} ${d.status}`.toLowerCase();
    return q.split(/\s+/).every((t) => hay.includes(t));
  };

  // ---- build the tree ------------------------------------------------------
  const { roots, allDevices } = useMemo(() => {
    const now = Date.now();
    const passesStatus = (d: Device) => statusFilter.size === 0 || statusFilter.has(motionState(d, positions[d.id], now, inactiveAfterSec));
    const visible = devices.filter((d) => passesStatus(d) && (!q || matches(d)));
    const known = new Set(departments.map((g) => g.id));

    const byParent = new Map<string, Department[]>();
    for (const g of departments) {
      // Defensive: a group whose parent vanished is shown at the root rather than lost.
      const key = g.parentId && known.has(g.parentId) ? g.parentId : '';
      byParent.set(key, [...(byParent.get(key) ?? []), g]);
    }

    const devicesByGroup = new Map<string, Device[]>();
    for (const d of visible) {
      const key = d.departmentId && known.has(d.departmentId) ? d.departmentId : UNGROUPED;
      devicesByGroup.set(key, [...(devicesByGroup.get(key) ?? []), d]);
    }

    const build = (g: Department): TreeNode => {
      const children = (byParent.get(g.id) ?? []).map(build);
      const own = devicesByGroup.get(g.id) ?? [];
      return {
        id: g.id, name: g.name, real: true, children, devices: own,
        subtreeDevices: [...own, ...children.flatMap((c) => c.subtreeDevices)],
      };
    };

    const tree = (byParent.get('') ?? []).map(build);
    const loose = devicesByGroup.get(UNGROUPED) ?? [];
    if (loose.length > 0 || departments.length > 0) {
      tree.push({ id: UNGROUPED, name: 'Ungrouped', real: false, children: [], devices: loose, subtreeDevices: loose });
    }
    return { roots: tree, allDevices: visible };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [devices, departments, positions, q, statusFilter]);

  // While searching, everything is open — a collapsed branch would hide hits.
  const isOpen = (id: string) => (q ? true : expanded.has(id));
  const toggleOpen = (id: string) =>
    setExpanded((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });

  // ---- selection -----------------------------------------------------------
  const checkState = (ids: string[]): 'on' | 'off' | 'partial' => {
    if (ids.length === 0) return 'off';
    const hits = ids.filter((id) => checked.has(id)).length;
    return hits === 0 ? 'off' : hits === ids.length ? 'on' : 'partial';
  };
  const setMany = (ids: string[], on: boolean) =>
    setChecked((prev) => {
      const next = new Set(prev);
      for (const id of ids) (on ? next.add(id) : next.delete(id));
      return next;
    });

  // Devices can disappear (deleted, or filtered out of the tenant); don't let
  // the selection keep phantom ids that would be sent in a bulk move.
  useEffect(() => {
    setChecked((prev) => {
      const live = new Set(devices.map((d) => d.id));
      const next = new Set([...prev].filter((id) => live.has(id)));
      return next.size === prev.size ? prev : next;
    });
  }, [devices]);

  // ---- drag & drop ---------------------------------------------------------
  function startDeviceDrag(e: React.DragEvent, d: Device) {
    // Dragging one of several checked devices moves the whole selection.
    const ids = checked.has(d.id) ? [...checked] : [d.id];
    drag.current = { kind: 'devices', ids };
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', ids.join(','));
  }
  function startGroupDrag(e: React.DragEvent, id: string) {
    drag.current = { kind: 'group', id };
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', id);
  }
  /** A group may not be dropped into itself or any of its own descendants. */
  function canDropGroup(dragId: string, targetId: string, nodes: TreeNode[] = roots): boolean {
    if (dragId === targetId) return false;
    const find = (list: TreeNode[]): TreeNode | null => {
      for (const n of list) {
        if (n.id === dragId) return n;
        const hit = find(n.children);
        if (hit) return hit;
      }
      return null;
    };
    const subtree = find(nodes);
    if (!subtree) return true;
    const contains = (n: TreeNode): boolean => n.id === targetId || n.children.some(contains);
    return !contains(subtree);
  }
  /**
   * Takes the payload explicitly rather than reading `drag.current`: handleDrop
   * clears the ref before validating, so a ref-reading version would always
   * report "not allowed" and silently swallow every drop.
   */
  function allows(p: DragPayload, targetId: string): boolean {
    if (p.kind === 'devices') return true;
    if (targetId === UNGROUPED) return true; // means "move to the root"
    return canDropGroup(p.id, targetId);
  }
  const dropAllowed = (targetId: string) => (drag.current ? allows(drag.current, targetId) : false);

  async function handleDrop(targetId: string) {
    const p = drag.current;
    drag.current = null;
    setDropTarget(null);
    if (!p || !allows(p, targetId)) return;
    const dest = targetId === UNGROUPED ? null : targetId;
    if (p.kind === 'devices') {
      await onMoveDevices(p.ids, dest);
      setChecked(new Set());
      onZoomTo([], true);
    } else {
      await onMoveGroup(p.id, dest);
    }
  }

  // ---- rename (groups and devices share one inline editor) -----------------
  // `renaming` holds the id being edited; ids are UUIDs on both sides so a
  // single slot can't collide. The kind decides which handler commits it.
  async function commitRename(id: string, kind: 'group' | 'device' = 'group') {
    const name = draftName.trim();
    setRenaming(null);
    if (!name) return;
    if (kind === 'device') await onRenameDevice(id, name);
    else await onRenameGroup(id, name);
  }
  async function commitCreate() {
    const name = draftName.trim();
    const parent = addingUnder ?? null;
    setAddingUnder(undefined);
    setDraftName('');
    if (name) {
      await onCreateGroup(name, parent);
      if (parent) setExpanded((prev) => new Set(prev).add(parent));
    }
  }

  // ---- rendering -----------------------------------------------------------
  const renderDevice = (d: Device, depth: number) => {
    const pos = positions[d.id];
    const tone = statusTone(d, pos, inactiveAfterSec);
    const active = d.id === selectedId;
    return (
      <div
        key={d.id}
        draggable
        onDragStart={(e) => startDeviceDrag(e, d)}
        onDragEnd={() => { drag.current = null; setDropTarget(null); }}
        style={{ paddingLeft: devicePad(depth) }}
        className={`group relative flex cursor-grab items-center gap-2 rounded py-1 pr-1 text-[13px] touch:py-2 active:cursor-grabbing ${
          active ? 'bg-brand/10 text-fg' : 'text-fg-muted hover:bg-surface-2'
        }`}
      >
        {/* guide line linking the device back to its group's chevron column */}
        <span aria-hidden className="absolute bottom-0 top-0 w-px bg-border" style={{ left: groupPad(depth) + 7 }} />
        <TriCheck
          state={checked.has(d.id) ? 'on' : 'off'}
          onChange={() => {
            const next = !checked.has(d.id);
            setMany([d.id], next);
            // The camera always frames exactly what is ticked. A second tick
            // zooms out to hold both rather than jumping off the first; an
            // untick drops that vehicle back out of view, and unticking the
            // last one returns to the map's opening view.
            const sel = new Set(checked);
            if (next) sel.add(d.id); else sel.delete(d.id);
            onZoomTo([...sel], !next);
          }}
          label={`Select ${displayName(d)}`}
        />
        {renaming === d.id ? (
          <input
            autoFocus
            value={draftName}
            onChange={(e) => setDraftName(e.target.value)}
            onBlur={() => void commitRename(d.id, 'device')}
            onKeyDown={(e) => {
              if (e.key === 'Enter') void commitRename(d.id, 'device');
              if (e.key === 'Escape') setRenaming(null);
            }}
            onClick={(e) => e.stopPropagation()}
            aria-label={`Rename ${displayName(d)}`}
            className="min-w-0 flex-1 rounded border border-brand bg-surface px-1 py-0.5 text-[13px] text-fg outline-none"
          />
        ) : (
          <button
            onClick={() => onSelect(d.id)}
            onDoubleClick={(e) => { e.preventDefault(); setDraftName(d.name ?? ''); setRenaming(d.id); }}
            data-tip="Double-click to rename"
            className="flex min-w-0 flex-1 items-center gap-1.5 py-1 text-left"
          >
            {/* The same mark the map draws (.fleet-dot): a disc in the motion
                colour with a white asset glyph inside. The ring is the panel
                colour rather than hard white so it reads as a cut-out in both
                themes. */}
            <span
              className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 border-surface text-white shadow-sm ${tone.cls}`}
              data-tip={`${ASSET_LABEL[d.assetType ?? 'car']} — ${tone.title}`}
            >
              <AssetGlyph type={d.assetType ?? 'car'} size={14} />
            </span>
            <span className={`truncate ${active ? 'font-medium' : ''}`}>{displayName(d)}</span>
            {pos && pos.speedKph > 0 && (
              // Current speed. The unit rides along at a smaller size: a bare
              // number here reads as a mystery, and it is the only place in the
              // app where a speed was shown without one.
              <span
                className="ml-auto shrink-0 whitespace-nowrap text-[11px] tabular-nums text-fg-subtle"
                data-tip={`Travelling at ${pos.speedKph} km/h`}
              >
                {pos.speedKph}
                <span className="ml-0.5 text-[9px]">km/h</span>
              </span>
            )}
          </button>
        )}
        <RowMenu
          items={[
            { label: 'Edit', icon: <MenuIcon.Edit />, onClick: () => onEditDevice(d) },
            { label: 'Rename', icon: <MenuIcon.Rename />, onClick: () => { setDraftName(d.name ?? ''); setRenaming(d.id); } },
            { label: 'Show on map', icon: <MenuIcon.Pin />, onClick: () => onSelect(d.id) },
            { label: 'View history', icon: <MenuIcon.History />, onClick: () => onViewHistory(d.id) },
            { label: 'Move to group', icon: <MenuIcon.Move />, onClick: () => setMany([d.id], true) },
            ...(d.departmentId ? [{ label: 'Remove from group', icon: <MenuIcon.Ungroup />, onClick: () => void onMoveDevices([d.id], null) }] : []),
            { label: 'Delete', icon: <MenuIcon.Trash />, danger: true, onClick: () => void onDeleteDevice(d) },
          ]}
        />
      </div>
    );
  };

  const renderNode = (n: TreeNode, depth: number): React.ReactNode => {
    if (q && n.subtreeDevices.length === 0) return null; // hide branches with no hits
    const open = isOpen(n.id);
    const ids = n.subtreeDevices.map((d) => d.id);
    const isTarget = dropTarget === n.id;

    return (
      <div key={n.id}>
        <div
          draggable={n.real}
          onDragStart={(e) => n.real && startGroupDrag(e, n.id)}
          onDragEnd={() => { drag.current = null; setDropTarget(null); }}
          onDragOver={(e) => { if (dropAllowed(n.id)) { e.preventDefault(); setDropTarget(n.id); } }}
          onDragLeave={() => setDropTarget((t) => (t === n.id ? null : t))}
          onDrop={(e) => { e.preventDefault(); void handleDrop(n.id); }}
          style={{ paddingLeft: groupPad(depth) }}
          className={`flex items-center gap-1.5 rounded py-1 pr-1 text-[13px] touch:py-2 ${
            isTarget ? 'bg-brand/15 ring-1 ring-brand/40' : 'hover:bg-surface-2'
          }`}
        >
          <button
            onClick={() => toggleOpen(n.id)}
            aria-label={open ? 'Collapse' : 'Expand'}
            className={`w-3 shrink-0 text-fg-subtle transition-transform touch:w-6 touch:py-1 ${open ? 'rotate-90' : ''} ${
              n.children.length === 0 && n.devices.length === 0 ? 'invisible' : ''
            }`}
          >
            ▸
          </button>
          <TriCheck state={checkState(ids)} onChange={() => {
              const on = checkState(ids) !== 'on';
              setMany(ids, on);
              const sel = new Set(checked);
              ids.forEach((id) => (on ? sel.add(id) : sel.delete(id)));
              onZoomTo([...sel], !on);
            }}
            label={`Select all in ${n.name}`} />
          {/* The brand blue, as a token rather than a fixed Tailwind blue, so
              it tracks the theme — sky-600 on light, sky-400 on dark, which
              keeps the folder legible against both backgrounds. */}
          <span className="shrink-0 text-brand">
            <FolderGlyph open={open} />
          </span>

          {renaming === n.id ? (
            <input
              autoFocus
              value={draftName}
              onChange={(e) => setDraftName(e.target.value)}
              onBlur={() => void commitRename(n.id)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') void commitRename(n.id);
                if (e.key === 'Escape') setRenaming(null);
              }}
              className="min-w-0 flex-1 rounded border border-brand bg-surface px-1 py-0.5 text-[13px] text-fg outline-none"
            />
          ) : (
            <button onClick={() => toggleOpen(n.id)} className="min-w-0 flex-1 truncate py-1 text-left font-normal text-fg">
              {n.name}
            </button>
          )}

          <span className="shrink-0 rounded-full bg-surface-2 px-1.5 text-[11px] tabular-nums text-fg-muted">
            {n.subtreeDevices.length}
          </span>

          {n.real && (
            <RowMenu
              items={[
                { label: 'Rename', icon: <MenuIcon.Rename />, onClick: () => { setDraftName(n.name); setRenaming(n.id); } },
                { label: 'New subgroup', icon: <MenuIcon.NewGroup />, onClick: () => { setDraftName(''); setAddingUnder(n.id); setExpanded((p) => new Set(p).add(n.id)); } },
                { label: 'Move to top level', icon: <MenuIcon.Move />, onClick: () => void onMoveGroup(n.id, null) },
                { label: 'Delete group', icon: <MenuIcon.Trash />, danger: true, onClick: () => void onDeleteGroup(n.id) },
              ]}
            />
          )}
        </div>

        {open && (
          <div>
            {addingUnder === n.id && (
              <div style={{ paddingLeft: groupPad(depth + 1) }} className="py-1 pr-1">
                <Input
                  autoFocus
                  placeholder="Subgroup name"
                  value={draftName}
                  onChange={(e) => setDraftName(e.target.value)}
                  onBlur={() => void commitCreate()}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') void commitCreate();
                    if (e.key === 'Escape') { setAddingUnder(undefined); setDraftName(''); }
                  }}
                  className="py-1 text-sm"
                />
              </div>
            )}
            {n.children.map((c) => renderNode(c, depth + 1))}
            {n.devices.map((d) => renderDevice(d, depth + 1))}
            {n.subtreeDevices.length === 0 && n.children.length === 0 && !q && (
              <p style={{ paddingLeft: devicePad(depth) }} className="py-1 text-xs text-fg-subtle">
                Empty — drag devices here
              </p>
            )}
          </div>
        )}
      </div>
    );
  };

  const selectedCount = checked.size;

  return (
    <div className="flex h-full flex-col">
      {/* header */}
      <div className="flex flex-col gap-2 border-b border-border p-2.5">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold uppercase tracking-wide text-fg-subtle">Devices</span>
          <div className="flex items-center gap-1">
            <button onClick={onAddDevice}
              className="rounded-md px-1.5 py-0.5 text-[13px] font-medium text-brand hover:bg-brand/10">+ Device</button>
            <button onClick={() => { setDraftName(''); setAddingUnder(null); }}
              className="rounded-md px-1.5 py-0.5 text-[13px] text-fg-muted hover:bg-surface-2 hover:text-fg">+ Group</button>
          </div>
        </div>
        <Input type="search" placeholder="Search name, IMEI, model, status…" value={query}
          onChange={(e) => setQuery(e.target.value)} className="py-1.5 text-[13px]" />
        {addingUnder === null && (
          <Input autoFocus placeholder="Group name" value={draftName} className="py-1.5 text-[13px]"
            onChange={(e) => setDraftName(e.target.value)}
            onBlur={() => void commitCreate()}
            onKeyDown={(e) => {
              if (e.key === 'Enter') void commitCreate();
              if (e.key === 'Escape') { setAddingUnder(undefined); setDraftName(''); }
            }} />
        )}
      </div>

      {/* tree */}
      {/*
        No onDragOver here: dragover bubbles up from the row, and clearing
        dropTarget on the container wiped the row's own highlight every time.
      */}
      <div className="flex-1 overflow-y-auto py-1.5">
        {loading && devices.length === 0 && (
          <div className="flex flex-col gap-1.5 px-2" aria-busy="true" aria-label="Loading devices">
            {[0, 1, 2, 3, 4].map((i) => <div key={i} className="h-5 animate-pulse rounded bg-surface-2" />)}
          </div>
        )}
        {!loading && devices.length === 0 && (
          <div className="px-3 py-4 text-center">
            <p className="text-base text-fg-muted">No devices yet.</p>
            <p className="mt-1 text-sm text-fg-subtle">Register a tracker by its IMEI before powering it on.</p>
            <Button className="mt-3" onClick={onAddDevice}>+ Add your first device</Button>
          </div>
        )}
        {roots.map((n) => renderNode(n, 0))}
        {q && allDevices.length === 0 && devices.length > 0 && (
          <p className="px-3 pt-2 text-base text-fg-muted">No devices match “{query}”.</p>
        )}
      </div>

      {/* recently deleted — collapsed by default; restore lives here */}
      {deletedDevices.length > 0 && (
        <div className="border-t border-border">
          <button
            onClick={() => toggleOpen('__deleted__')}
            className="flex w-full items-center gap-1 px-2 py-1.5 text-sm text-fg-subtle hover:bg-surface-2"
          >
            <span className={`w-3 transition-transform ${isOpen('__deleted__') ? 'rotate-90' : ''}`}>▸</span>
            <MenuIcon.Trash />
            <span className="font-medium">Recently deleted</span>
            <span className="ml-auto rounded-full bg-surface-2 px-1.5 text-xs tabular-nums text-fg-muted">{deletedDevices.length}</span>
          </button>
          {isOpen('__deleted__') && (
            <div className="pb-1">
              {deletedDevices.map((d) => (
                <div key={d.id} className="flex items-center gap-1.5 py-1 pl-7 pr-1 text-sm text-fg-subtle">
                  <span className="min-w-0 flex-1 truncate line-through" data-tip={`${d.model} · ${d.imei}`}>{displayName(d)}</span>
                  <span className="shrink-0 text-xs" data-tip={d.deletedAt ? new Date(d.deletedAt).toLocaleString() : ''}>
                    {d.deletedAt ? relativeTime(d.deletedAt) : ''}
                  </span>
                  <button
                    onClick={() => void onRestoreDevice(d)}
                    className="shrink-0 rounded px-1.5 py-0.5 text-xs font-medium text-brand hover:bg-brand/10"
                    data-tip="Restore this device and its history"
                  >
                    Restore
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* bulk action bar */}
      {selectedCount > 0 && (
        <div className="flex items-center gap-2 border-t border-border bg-surface-2/60 px-2.5 py-2">
          <select
            defaultValue=""
            onChange={(e) => {
              const v = e.target.value;
              e.currentTarget.value = '';
              if (!v) return;
              void onMoveDevices([...checked], v === UNGROUPED ? null : v)
                .then(() => { setChecked(new Set()); onZoomTo([], true); });
            }}
            className="min-w-0 flex-1 rounded-md border border-border bg-surface px-1.5 py-1 text-sm text-fg"
          >
            <option value="">Move {selectedCount} to…</option>
            {departments.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
            <option value={UNGROUPED}>— Ungrouped —</option>
          </select>
          <button onClick={() => { setChecked(new Set()); onZoomTo([], true); }}
            className="shrink-0 rounded-md px-1.5 py-1 text-sm text-fg-muted hover:bg-surface hover:text-fg">Clear</button>
        </div>
      )}

      {/* footer */}
      <div className="flex items-center justify-between border-t border-border px-2.5 py-1.5 text-xs text-fg-subtle">
        <span>Total: <span className="font-medium text-fg-muted">{devices.length}</span></span>
        {q && <span>{allDevices.length} shown</span>}
        <span>Selected: <span className="font-medium text-fg-muted">{selectedCount}</span></span>
      </div>
    </div>
  );
}
