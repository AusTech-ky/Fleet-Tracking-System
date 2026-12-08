'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useLivePositions } from '@/lib/useLivePositions';
import { DeviceTree } from '@/components/DeviceTree';
import { DeviceDetail } from '@/components/DeviceDetail';
import { AddDeviceDialog } from '@/components/AddDeviceDialog';
import { DeviceEditDialog, type DeviceEdit } from '@/components/DeviceEditDialog';
import { AlertsPanel } from '@/components/AlertsPanel';
import { GeofencePanel } from '@/components/GeofencePanel';
import { Playback } from '@/components/Playback';
import { HistoryDialog, type HistoryRange } from '@/components/HistoryDialog';
import { ThemeToggle } from '@/components/ThemeToggle';
import { useAction } from '@/components/Toast';
import type { Position, DrawMode, DrawnShape, Device, AssetType } from '@/lib/types';
import { motionState, type MotionState } from '@/lib/motion';
import { useInactiveAfterSec } from '@/lib/fleet-settings';
import { BrandLockup } from '@/components/BrandMark';
import { ProfileMenu } from '@/components/ProfileMenu';
import { BottomNav } from '@/components/BottomNav';

const MapView = dynamic(() => import('@/components/MapView').then((m) => m.MapView), {
  ssr: false,
  loading: () => <div className="grid h-full place-items-center text-fg-subtle">Loading map…</div>,
});

export default function Dashboard() {
  const { token, ready, isAuthed } = useAuth();
  const router = useRouter();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [playbackPos, setPlaybackPos] = useState<Position | null>(null);
  /**
   * An explicit request to draw a device's past track. Selecting a device no
   * longer implies this: fetching a day of positions and zooming out to fit
   * them is the wrong answer to "where is this van right now?".
   */
  const [historyRange, setHistoryRange] = useState<HistoryRange | null>(null);
  const [historyPickerFor, setHistoryPickerFor] = useState<string | null>(null);
  const [rightPanel, setRightPanel] = useState<'none' | 'alerts' | 'geofences'>('none');
  const [drawMode, setDrawMode] = useState<DrawMode>('none');
  const [pendingShape, setPendingShape] = useState<DrawnShape | null>(null);
  const [followId, setFollowId] = useState<string | null>(null);
  const [focus, setFocus] = useState<{ deviceIds: string[]; nonce: number; tighten?: boolean } | null>(null);
  /**
   * Which vehicles are ticked in the sidebar. Lives here, not in DeviceTree,
   * because it now drives the map camera and is reported on the map itself —
   * two consumers, so neither of them should own it.
   */
  const [checkedDevices, setCheckedDevices] = useState<Set<string>>(new Set());
  const clearSelection = () => {
    setCheckedDevices(new Set());
    setFocus({ deviceIds: [], nonce: Date.now(), tighten: true });
  };
  const [sidebarOpen, setSidebarOpen] = useState(false); // mobile drawer
  const [addDeviceOpen, setAddDeviceOpen] = useState(false);
  const [editDevice, setEditDevice] = useState<Device | null>(null);
  const [focusMode, setFocusMode] = useState(false);
  const [statusFilter, setStatusFilter] = useState<Set<MotionState>>(new Set());
  const toggleStatus = useCallback((sState: MotionState) => {
    setStatusFilter((prev) => {
      const next = new Set(prev);
      next.has(sState) ? next.delete(sState) : next.add(sState);
      return next;
    });
  }, []);
  const clearStatus = useCallback(() => setStatusFilter(new Set()), []);
  const mainRef = useRef<HTMLElement>(null);
  const queryClient = useQueryClient();
  const run = useAction();

  useEffect(() => {
    if (ready && !isAuthed) router.replace('/login');
  }, [ready, isAuthed, router]);

  // Deep-links from the Overview page: ?status=<state> pre-applies the filter,
  // ?device=<id> selects a device. Read once on mount.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const q = new URLSearchParams(window.location.search);
    const st = q.get('status');
    if (st && ['moving', 'stopped', 'parked', 'inactive'].includes(st)) setStatusFilter(new Set([st as MotionState]));
    const dev = q.get('device');
    if (dev) setSelectedId(dev);
    // ?panel= opens a map panel, so the Alerts tab in the phone's bottom bar
    // can land on the map with the panel already up.
    const panel = q.get('panel');
    if (panel === 'alerts' || panel === 'geofences') setRightPanel(panel);
    if (st || dev || panel) window.history.replaceState(null, '', '/tracking'); // clean the URL
  }, []);

  /**
   * Full-screen focus mode: hide the top menu and sidebar and let the map fill
   * the screen. Backed by the browser Fullscreen API so Esc exits natively;
   * fullscreenchange is the single source of truth, so the browser's own exit
   * (Esc, or leaving fullscreen any other way) and our button stay in sync.
   */
  useEffect(() => {
    const onChange = () => setFocusMode(document.fullscreenElement === mainRef.current);
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);
  const toggleFullscreen = useCallback(() => {
    const el = mainRef.current;
    if (!el) return;
    // Keyed on focusMode, not just document.fullscreenElement: when the browser
    // refused real fullscreen we're in the CSS-only fallback, where there is no
    // fullscreenElement — the exit button must still turn focus mode off.
    if (focusMode) {
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
      else setFocusMode(false);
    } else if (el.requestFullscreen) {
      el.requestFullscreen().catch(() => setFocusMode(true)); // fall back to CSS-only
    } else {
      setFocusMode(true);
    }
  }, [focusMode]);
  // Esc must exit even when the browser Fullscreen API wasn't used (fallback path).
  useEffect(() => {
    if (!focusMode || document.fullscreenElement) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setFocusMode(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [focusMode]);

  const devicesQuery = useQuery({ queryKey: ['devices'], queryFn: api.listDevices, enabled: isAuthed });
  const geofencesQuery = useQuery({ queryKey: ['geofences'], queryFn: api.listGeofences, enabled: isAuthed });
  const departmentsQuery = useQuery({ queryKey: ['departments'], queryFn: api.listDepartments, enabled: isAuthed, retry: false });
  const deletedQuery = useQuery({ queryKey: ['devices', 'deleted'], queryFn: api.listDeletedDevices, enabled: isAuthed, retry: false });

  const { positions, alerts, state, seed, seedAlerts } = useLivePositions(token);

  // Seed markers + recent alerts on load.
  useEffect(() => {
    const devices = devicesQuery.data;
    if (!devices?.length) return;
    Promise.all(devices.map((d) => api.latest(d.id).catch(() => null))).then((list) =>
      seed(list.filter((p): p is Position => !!p)),
    );
    api.listAlerts(undefined, 50).then(seedAlerts).catch(() => {});
  }, [devicesQuery.data, seed, seedAlerts]);

  const historyQuery = useQuery({
    queryKey: ['history', historyRange?.deviceId, historyRange?.from, historyRange?.to],
    enabled: !!historyRange,
    queryFn: () => api.history(historyRange!.deviceId, historyRange!.from, historyRange!.to),
  });

  const imeiFor = useCallback(
    (deviceId: string) => devicesQuery.data?.find((d) => d.id === deviceId)?.imei ?? deviceId,
    [devicesQuery.data],
  );

  const onShapeDrawn = useCallback((shape: DrawnShape) => {
    setPendingShape(shape);
    setDrawMode('none');
  }, []);

  const refreshGeofences = () => queryClient.invalidateQueries({ queryKey: ['geofences'] });

  async function saveGeofence(name: string) {
    if (!pendingShape) return;
    const body = pendingShape.kind === 'circle'
      ? { name, kind: 'circle' as const, centerLat: pendingShape.centerLat, centerLon: pendingShape.centerLon, radiusM: pendingShape.radiusM }
      : { name, kind: 'polygon' as const, ring: pendingShape.ring };
    await run(async () => {
      await api.createGeofence(body);
      setPendingShape(null);
      await refreshGeofences();
    }, `Geofence “${name}” created`);
  }
  async function deleteGeofence(id: string) {
    await run(async () => {
      await api.deleteGeofence(id);
      await refreshGeofences();
    }, 'Geofence deleted');
  }

  const refreshGroups = () => queryClient.invalidateQueries({ queryKey: ['departments'] });

  async function createGroup(name: string, parentId: string | null) {
    await run(async () => {
      await api.createDepartment({ name, parentId });
      await refreshGroups();
    }, `Group “${name}” created`);
  }
  async function renameGroup(id: string, name: string) {
    await run(async () => {
      await api.updateDepartment(id, { name });
      await refreshGroups();
    }, `Group renamed to “${name}”`);
  }
  async function moveGroup(id: string, parentId: string | null) {
    await run(async () => {
      await api.updateDepartment(id, { parentId });
      await refreshGroups();
    }, parentId ? 'Group moved' : 'Group moved to top level');
  }
  /**
   * Deleting cascades to subgroups (org_unit.parent_id is ON DELETE CASCADE), so
   * confirm with the subtree size rather than a bare "are you sure?". Devices are
   * ON DELETE SET NULL — they survive as ungrouped.
   */
  async function deleteGroup(id: string) {
    const groups = departmentsQuery.data ?? [];
    const doomed = [id];
    for (let i = 0; i < doomed.length; i++) {
      for (const g of groups) if (g.parentId === doomed[i]) doomed.push(g.id);
    }
    const name = groups.find((g) => g.id === id)?.name ?? 'this group';
    const extra = doomed.length - 1;
    const msg = extra > 0
      ? `Delete “${name}” and its ${extra} subgroup${extra === 1 ? '' : 's'}? Devices inside become ungrouped.`
      : `Delete “${name}”? Devices inside become ungrouped.`;
    if (!window.confirm(msg)) return;
    await run(async () => {
      await api.deleteDepartment(id);
      await Promise.all([refreshGroups(), queryClient.invalidateQueries({ queryKey: ['devices'] })]);
    }, `Group “${name}” deleted`);
  }
  async function moveDevices(deviceIds: string[], departmentId: string | null) {
    const label = deviceIds.length === 1 ? 'Device' : `${deviceIds.length} devices`;
    await run(async () => {
      // Sequential: the API is per-device, and a burst of parallel writes against
      // the same tenant row buys nothing at sidebar-sized selections.
      for (const id of deviceIds) await api.assignDeviceDepartment(id, departmentId);
      await queryClient.invalidateQueries({ queryKey: ['devices'] });
    }, departmentId ? `${label} moved` : `${label} removed from group`);
  }
  async function setAssetType(deviceId: string, assetType: AssetType) {
    await run(async () => {
      await api.setAssetType(deviceId, assetType);
      await queryClient.invalidateQueries({ queryKey: ['devices'] });
    }, 'Icon updated');
  }
  async function clearAlerts() {
    if (!window.confirm(`Clear all ${alerts.length} alert${alerts.length === 1 ? '' : 's'}? This permanently deletes them.`)) return;
    await run(async () => {
      const { deleted } = await api.clearAlerts();
      seedAlerts([]); // empty the live panel immediately
      return deleted;
    }, 'Alerts cleared');
  }
  /**
   * Save the edit dialog. Errors are rethrown so the dialog stays open on a
   * rejected IMEI — a 409 the operator cannot see or correct is worse than no
   * dialog at all. `run` has already toasted the reason.
   */
  async function saveDeviceEdit(deviceId: string, patch: DeviceEdit) {
    const ok = await run(async () => {
      await api.updateDevice(deviceId, patch);
      await queryClient.invalidateQueries({ queryKey: ['devices'] });
    }, 'Device updated');
    if (!ok) throw new Error('failed');
  }

  async function renameDevice(deviceId: string, name: string) {
    await run(async () => {
      await api.renameDevice(deviceId, name);
      await queryClient.invalidateQueries({ queryKey: ['devices'] });
    }, `Renamed to “${name}”`);
  }
  /**
   * Soft delete. The confirm says exactly what happens — the device is hidden
   * and stops reporting, but its history is kept and it can be restored —
   * because "delete" usually means gone forever and this deliberately doesn't.
   */
  async function deleteDevice(device: Device) {
    const label = device.name?.trim() || `${device.model} ${device.imei}`;
    if (!window.confirm(
      `Remove “${label}” from your fleet?

` +
      `It will disappear from the map and lists and the tracker will stop being accepted. ` +
      `Its position history, trips and alerts are kept, and you can restore it from “Recently deleted”.`,
    )) return;
    await run(async () => {
      await api.deleteDevice(device.id);
      if (selectedId === device.id) { setSelectedId(null); setFollowId(null); }
      await queryClient.invalidateQueries({ queryKey: ['devices'] }); // covers ['devices','deleted'] too
    }, `“${label}” removed — restore it any time from Recently deleted`);
  }
  async function restoreDevice(device: Device) {
    const label = device.name?.trim() || `${device.model} ${device.imei}`;
    await run(async () => {
      await api.restoreDevice(device.id);
      await queryClient.invalidateQueries({ queryKey: ['devices'] });
    }, `“${label}” restored`);
  }

  /**
   * Provision a tracker. Throws on failure so the dialog stays open with the
   * user's input intact — the error itself is surfaced as a toast (duplicate
   * IMEI, plan quota reached, insufficient role, …).
   */
  async function addDevice(input: {
    imei: string; model: string; name: string | null; departmentId: string | null;
    assetType: AssetType; iccid: string | null; msisdn: string | null;
  }) {
    const created = await api.createDevice(input);
    await queryClient.invalidateQueries({ queryKey: ['devices'] });
    setSelectedId(created.id);
    return created;
  }

  /** Selecting a device pans the map to it (and opens nothing else). */
  const selectDevice = useCallback((id: string) => {
    setSelectedId(id);
    setFocus({ deviceIds: [id], nonce: Date.now() });
    setSidebarOpen(false);
  }, []);

  const online = state === 'open';
  const deviceCount = devicesQuery.data?.length ?? 0;
  // Same classifier as the map markers and the fleet-status tiles, so this
  // number always equals the count of green dots (speed alone would call a
  // vehicle whose last fix was hours ago "moving").
  const inactiveAfterSec = useInactiveAfterSec();
  const movingCount = useMemo(
    () => (devicesQuery.data ?? []).filter((d) => motionState(d, positions[d.id], Date.now(), inactiveAfterSec) === 'moving').length,
    [devicesQuery.data, positions, inactiveAfterSec],
  );
  // Only ever show a track that belongs to the device it was requested for.
  const history = historyRange ? historyQuery.data ?? [] : [];
  const historyDevice = devicesQuery.data?.find((d) => d.id === historyRange?.deviceId) ?? null;
  const pickerDevice = devicesQuery.data?.find((d) => d.id === historyPickerFor) ?? null;
  /**
   * The detail card describes ONE vehicle. Tick several and it is reporting on
   * whichever happened to be clicked last, beside a map framing all of them —
   * worse than showing nothing. So the single-vehicle selection stands down
   * while several are ticked, and comes back when the selection is one or none.
   *
   * Suspended at the source rather than by hiding the card, because the same
   * id also shifts the status pills clear of the card and highlights the
   * marker and the sidebar row. Hiding only the card would leave the pills
   * shunted aside for a card that isn't there.
   */
  const cardId = checkedDevices.size > 1 ? null : selectedId;
  const selectedDevice = devicesQuery.data?.find((d) => d.id === cardId) ?? null;
  const selectedGroup = departmentsQuery.data?.find((g) => g.id === selectedDevice?.departmentId)?.name;

  // Stop following when the selection changes or clears — and when several
  // vehicles are ticked, since a camera chasing one of them fights the frame
  // that holds the whole set.
  useEffect(() => {
    if (followId && (followId !== cardId)) setFollowId(null);
  }, [cardId, followId]);

  // A drawn track belongs to one device. Selecting another would leave the
  // line and the playback marker looking like they describe the new one.
  useEffect(() => {
    if (historyRange && selectedId && historyRange.deviceId !== selectedId) {
      setHistoryRange(null);
      setPlaybackPos(null);
    }
  }, [selectedId, historyRange]);

  /**
   * The wide-screen header row. The map's own panels (geofences, alerts) sit
   * here beside the pages, because on this screen they are peers — both are
   * "show me a different thing". On a phone the bottom bar carries the pages
   * and these two stay with the map.
   */
  const navItems: {
    key: string; label: string; href?: string;
    onClick?: () => void; active?: boolean; badge?: number;
  }[] = [
    { key: 'dashboard', label: 'Dashboard', href: '/dashboard' },
    { key: 'reports', label: 'Reports', href: '/reports' },
    {
      key: 'geofences', label: 'Geofences', active: rightPanel === 'geofences',
      onClick: () => setRightPanel((p) => (p === 'geofences' ? 'none' : 'geofences')),
    },
    {
      key: 'alerts', label: 'Alerts', active: rightPanel === 'alerts', badge: alerts.length,
      onClick: () => setRightPanel((p) => (p === 'alerts' ? 'none' : 'alerts')),
    },
  ];

  if (!ready) return null;

  return (
    <main ref={mainRef} className="flex h-full flex-col bg-bg">
      <header className={`items-center justify-between gap-2 border-b border-border bg-surface px-3 py-2.5 sm:gap-4 sm:px-4 ${focusMode ? 'hidden' : 'flex'}`}>
        <div className="flex min-w-0 items-center gap-2 sm:gap-3">
          <button
            onClick={() => setSidebarOpen((o) => !o)}
            aria-label="Toggle device list"
            className="-ml-1 rounded-lg px-2 py-1.5 text-fg-muted hover:bg-surface-2 hover:text-fg md:hidden"
          >
            ☰
          </button>
          <BrandLockup />
          <span className="flex items-center gap-1.5 rounded-full bg-surface-2 px-2 py-1 text-xs text-fg-muted">
            <span className={`h-1.5 w-1.5 rounded-full ${online ? 'bg-success' : 'bg-fg-subtle'}`} />
            {online ? 'Live' : state}
          </span>
          <div className="hidden items-center gap-3 text-xs text-fg-muted lg:flex">
            <span><span className="font-semibold text-fg">{deviceCount}</span> devices</span>
            <span><span className="font-semibold text-fg">{movingCount}</span> moving</span>
          </div>
        </div>

        {/* The same destinations twice: a row of pills where there is room,
            and a menu where there is not. They share `navItems` so the two
            can't drift apart — the row was 524px wide on a 375px phone, which
            is what used to scroll the whole page sideways. */}
        <nav className="hidden items-center gap-1 text-sm md:flex">
          {navItems.map((it) =>
            it.href ? (
              <Link key={it.key} href={it.href} className="rounded-lg px-2.5 py-1.5 text-fg-muted hover:bg-surface-2 hover:text-fg">
                {it.label}
              </Link>
            ) : (
              <button
                key={it.key}
                onClick={it.onClick}
                className={`rounded-lg px-2.5 py-1.5 hover:bg-surface-2 ${it.active ? 'bg-surface-2 text-fg' : 'text-fg-muted hover:text-fg'}`}
              >
                {it.label}
                {!!it.badge && (
                  <span className="ml-1 rounded-full bg-danger/10 px-1.5 text-xs font-medium text-danger">{it.badge}</span>
                )}
              </button>
            ),
          )}
          <ThemeToggle className="ml-1" />
        </nav>

        <div className="flex shrink-0 items-center gap-1.5">
          <ThemeToggle className="md:hidden" />
          <ProfileMenu />
        </div>
      </header>

      <div className="relative flex min-h-0 flex-1">
        {/* Mobile scrim */}
        {sidebarOpen && (
          <div className="absolute inset-0 z-20 bg-black/40 md:hidden" onClick={() => setSidebarOpen(false)} />
        )}
        <aside
          className={`absolute inset-y-0 left-0 z-30 w-72 shrink-0 border-r border-border bg-surface transition-transform md:static md:translate-x-0 ${
            sidebarOpen ? 'translate-x-0 shadow-lg' : '-translate-x-full'
          } ${focusMode ? 'hidden md:hidden' : ''}`}
        >
          <DeviceTree
            devices={devicesQuery.data ?? []}
            positions={positions}
            departments={departmentsQuery.data ?? []}
            selectedId={cardId}
            loading={devicesQuery.isLoading}
            onSelect={selectDevice}
            onCreateGroup={createGroup}
            onRenameGroup={renameGroup}
            onMoveGroup={moveGroup}
            onDeleteGroup={deleteGroup}
            onMoveDevices={moveDevices}
            onRenameDevice={renameDevice}
            onDeleteDevice={deleteDevice}
            onEditDevice={(d) => { setEditDevice(d); setSidebarOpen(false); }}
            onRestoreDevice={restoreDevice}
            deletedDevices={deletedQuery.data ?? []}
            statusFilter={statusFilter}
            onAddDevice={() => { setAddDeviceOpen(true); setSidebarOpen(false); }}
            onViewHistory={(id) => setHistoryPickerFor(id)}
            onZoomTo={(ids, tighten) => setFocus({ deviceIds: ids, nonce: Date.now(), tighten })}
            checked={checkedDevices}
            setChecked={setCheckedDevices}
          />
        </aside>
        <section className="relative min-w-0 flex-1">
          <MapView
            positions={positions}
            devices={devicesQuery.data ?? []}
            selectedId={cardId}
            history={history}
            geofences={geofencesQuery.data ?? []}
            playback={playbackPos}
            drawMode={drawMode}
            followId={followId}
            focus={focus}
            selectedIds={checkedDevices}
            onClearSelection={clearSelection}
            onFocusDevices={(ids) => setFocus({ deviceIds: ids, nonce: Date.now(), tighten: true })}
            onSelect={selectDevice}
            onShapeDrawn={onShapeDrawn}
            fullscreen={focusMode}
            onToggleFullscreen={toggleFullscreen}
            statusFilter={statusFilter}
            onToggleStatus={toggleStatus}
            onClearStatus={clearStatus}
          />
          {/*
            * The card, the history banner and the playback bar.
            *
            * On a wide screen each one places itself over the map, as before —
            * `md:contents` makes this wrapper disappear and leaves their own
            * absolute positioning to do the work. On a phone there is no room
            * to float a 288px card over a 375px map without burying it, so the
            * wrapper becomes a bottom stack and they sit in a column above the
            * thumb, in the order they are read.
            */}
          <div className="pointer-events-none absolute inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-10 flex flex-col gap-2 p-2 md:contents">
            {selectedDevice && drawMode === 'none' && !pendingShape && (
              <DeviceDetail
                device={selectedDevice}
                position={positions[selectedDevice.id]}
                groupName={selectedGroup}
                following={followId === selectedDevice.id}
                onRename={(name) => renameDevice(selectedDevice.id, name)}
                onAssetType={(t) => setAssetType(selectedDevice.id, t)}
                onDeviceChanged={() => { void queryClient.invalidateQueries({ queryKey: ['devices'] }); }}
                onViewHistory={() => setHistoryPickerFor(selectedDevice.id)}
                onCenter={() => setFocus({ deviceIds: [selectedDevice.id], nonce: Date.now() })}
                onToggleFollow={() => setFollowId((f) => (f === selectedDevice.id ? null : selectedDevice.id))}
                onClose={() => { setSelectedId(null); setFollowId(null); }}
              />
            )}
            {historyRange && drawMode === 'none' && !pendingShape && (
              <div className="pointer-events-auto flex w-full items-center gap-2 rounded-lg border border-border bg-surface/95 px-3 py-1.5 text-xs shadow-lg backdrop-blur md:absolute md:bottom-[5.5rem] md:left-1/2 md:z-10 md:w-[min(680px,90%)] md:-translate-x-1/2">
                <span className="text-fg-muted">
                  History · <span className="font-medium text-fg">{historyDevice?.name?.trim() || historyDevice?.model}</span>
                  {' · '}{historyRange.label}
                </span>
                <span className="tabular-nums text-fg-subtle">
                  {historyQuery.isFetching ? 'loading…' : `${history.length} points`}
                </span>
                <button
                  onClick={() => { setHistoryRange(null); setPlaybackPos(null); }}
                  className="ml-auto rounded px-1.5 py-0.5 font-medium text-fg-muted hover:bg-surface-2 hover:text-fg"
                >
                  Clear
                </button>
              </div>
            )}
            {historyRange && drawMode === 'none' && !pendingShape && <Playback history={history} onScrub={setPlaybackPos} />}
          </div>
          <AlertsPanel alerts={alerts} open={rightPanel === 'alerts'} imeiFor={imeiFor} onClear={clearAlerts} />
          <GeofencePanel
            open={rightPanel === 'geofences'}
            geofences={geofencesQuery.data ?? []}
            drawMode={drawMode}
            pending={pendingShape}
            onDraw={(mode) => { setRightPanel('geofences'); setDrawMode(mode); }}
            onCancelDraw={() => setDrawMode('none')}
            onSave={saveGeofence}
            onDiscard={() => setPendingShape(null)}
            onDelete={deleteGeofence}
          />
        </section>
      </div>

      <HistoryDialog
        device={pickerDevice}
        open={!!historyPickerFor}
        onClose={() => setHistoryPickerFor(null)}
        onApply={(range) => { setSelectedId(range.deviceId); setHistoryRange(range); setFollowId(null); }}
      />

      {/* The Alerts tab lands here with the panel open, so it stays lit while
          that panel is up rather than handing the highlight back to Tracking. */}
      {!focusMode && (
        <BottomNav active={rightPanel === 'alerts' ? 'alerts' : 'tracking'} alertCount={alerts.length} />
      )}

      {/* Re-read from the live list so the form seeds from fresh data if the
          device changed between opening the menu and the dialog rendering. */}
      <DeviceEditDialog
        device={(editDevice && (devicesQuery.data ?? []).find((d) => d.id === editDevice.id)) || editDevice}
        departments={departmentsQuery.data ?? []}
        open={!!editDevice}
        onClose={() => setEditDevice(null)}
        onSave={saveDeviceEdit}
      />

      <AddDeviceDialog
        open={addDeviceOpen}
        departments={departmentsQuery.data ?? []}
        onClose={() => setAddDeviceOpen(false)}
        onCreate={async (input) => {
          // Let failures propagate so the dialog stays open; `run` toasts them.
          const ok = await run(() => addDevice(input), `Device “${input.name || input.imei}” added`);
          if (!ok) throw new Error('failed');
        }}
      />
    </main>
  );
}
