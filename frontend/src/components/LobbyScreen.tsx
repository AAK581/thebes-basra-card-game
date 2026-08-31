import { useCallback, useEffect, useRef, useState } from 'react';
import { Copy, DoorOpen, Globe, Loader2, Lock, Play, Users, Check } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { getSender } from '../thebes';
import {
  createPresenceTracker,
  createRoom,
  joinRoom,
  leaveRoom,
  listPublicRooms,
  pingRoom,
  roomStatus,
  setActiveRoom,
  setReady,
  startGame,
  PING_MS,
  type PublicRoom,
  type RoomStatus,
} from '../lib/multiplayer';
import { useLang } from '../lib/i18n';
import type { Profile } from '../useProfile';

export interface MpSession {
  role: 'host' | 'guest';
  roomId: string;
  hostName: string;
  guestName: string;
}

interface LobbyScreenProps {
  profile: Profile;
  onEnterGame: (session: MpSession) => void;
  onExit: () => void;
}

const POLL_MS = 1500;
const LIST_POLL_MS = 2500;

type Stage = 'choose' | 'hostMode' | 'joinMode' | 'joinPrivate' | 'joinPublic' | 'lobby';

export default function LobbyScreen({ profile, onEnterGame, onExit }: LobbyScreenProps) {
  const [stage, setStage] = useState<Stage>('choose');
  const [role, setRole] = useState<'host' | 'guest'>('host');
  const [roomId, setRoomId] = useState('');
  const [isPublicRoom, setIsPublicRoom] = useState(false);
  const [joinInput, setJoinInput] = useState('');
  const [publicRooms, setPublicRooms] = useState<PublicRoom[] | null>(null);
  const [status, setStatus] = useState<RoomStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const { t } = useLang();

  const playerName =
    profile.displayName || `Guest-${getSender().slice(0, 4).toUpperCase()}`;

  const goto = (s: Stage) => {
    setError(null);
    setStage(s);
  };

  const enterGuard = useRef(false);
  const maybeEnter = useCallback(
    (s: RoomStatus) => {
      if (s.phase === 'playing' && !enterGuard.current) {
        enterGuard.current = true;
        onEnterGame({
          role,
          roomId,
          hostName: s.hostName ?? 'Host',
          guestName: s.guestName ?? 'Guest',
        });
      }
    },
    [role, roomId, onEnterGame]
  );

  // Lobby polling + presence heartbeat.
  const otherGone = useRef<((s: RoomStatus) => boolean) | null>(null);
  useEffect(() => {
    if (stage !== 'lobby' || !roomId) return;
    setActiveRoom(roomId);
    otherGone.current = createPresenceTracker(role === 'host' ? 'guest' : 'host');
    let cancelled = false;
    const tick = async () => {
      try {
        const s = await roomStatus(roomId);
        if (cancelled) return;
        setStatus(s);
        if (s.phase === 'dead' || s.phase === 'gone') {
          setError(t('lobby.roomClosed'));
          return;
        }
        // Heartbeat silence from the other side = they vanished.
        if (otherGone.current?.(s)) {
          setError(t('lobby.otherDisconnected'));
          return;
        }
        maybeEnter(s);
      } catch {
        /* transient poll failure — keep trying */
      }
    };
    void tick();
    void pingRoom(roomId).catch(() => {});
    const iv = setInterval(() => void tick(), POLL_MS);
    const pingIv = setInterval(() => void pingRoom(roomId).catch(() => {}), PING_MS);
    return () => {
      cancelled = true;
      clearInterval(iv);
      clearInterval(pingIv);
    };
  }, [stage, roomId, role, maybeEnter, t]);

  // Public-room browser polling.
  useEffect(() => {
    if (stage !== 'joinPublic') return;
    setPublicRooms(null);
    let cancelled = false;
    const tick = async () => {
      try {
        const rooms = await listPublicRooms();
        if (!cancelled) setPublicRooms(rooms);
      } catch {
        /* transient poll failure — keep trying */
      }
    };
    void tick();
    const iv = setInterval(() => void tick(), LIST_POLL_MS);
    return () => {
      cancelled = true;
      clearInterval(iv);
    };
  }, [stage]);

  async function onHost(isPublic: boolean) {
    setBusy(true);
    setError(null);
    try {
      const id = await createRoom(playerName, isPublic);
      setRole('host');
      setRoomId(id);
      setIsPublicRoom(isPublic);
      setStage('lobby');
    } catch (e) {
      setError(String(e instanceof Error ? e.message : e));
    } finally {
      setBusy(false);
    }
  }

  async function onJoin(id: string, isPublic: boolean) {
    setBusy(true);
    setError(null);
    try {
      await joinRoom(id, playerName);
      setRole('guest');
      setRoomId(id);
      setIsPublicRoom(isPublic);
      setStage('lobby');
    } catch (e) {
      setError(String(e instanceof Error ? e.message : e));
      // The room may have filled or expired — refresh the list right away.
      if (isPublic) {
        void listPublicRooms().then(setPublicRooms).catch(() => {});
      }
    } finally {
      setBusy(false);
    }
  }

  function onJoinPrivate() {
    const id = joinInput.trim().toUpperCase();
    if (id.length !== 6) {
      setError(t('lobby.codeLen'));
      return;
    }
    void onJoin(id, false);
  }

  const myReady = status ? (role === 'host' ? !!status.hostReady : !!status.guestReady) : false;

  async function onToggleReady() {
    setBusy(true);
    setError(null);
    try {
      await setReady(roomId, !myReady);
      setStatus(await roomStatus(roomId));
    } catch (e) {
      setError(String(e instanceof Error ? e.message : e));
    } finally {
      setBusy(false);
    }
  }

  async function onStart() {
    setBusy(true);
    setError(null);
    try {
      await startGame(roomId);
      const s = await roomStatus(roomId);
      setStatus(s);
      maybeEnter({ ...s, phase: 'playing' });
    } catch (e) {
      setError(String(e instanceof Error ? e.message : e));
    } finally {
      setBusy(false);
    }
  }

  async function onLeave() {
    setActiveRoom(null);
    try {
      if (roomId) await leaveRoom(roomId);
    } catch {
      /* leaving is best-effort */
    }
    onExit();
  }

  function copyRoomId() {
    void navigator.clipboard?.writeText(roomId).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    });
  }

  const bothReady = !!status?.hostReady && !!status?.guestReady && !!status?.guestName;
  const publicLobby = status?.isPublic ?? isPublicRoom;

  return (
    <div className="flex min-h-[calc(100vh-6rem)] items-center justify-center px-4">
      <Card className="w-full max-w-md game-board-felt border-0 shadow-2xl">
        <CardContent className="flex flex-col gap-5 p-8 landscape-mobile:gap-2 landscape-mobile:p-4">
          <div className="flex items-center gap-3">
            <Users className="h-6 w-6 text-white" />
            <h2 className="text-2xl font-bold text-white landscape-mobile:text-base">{t('lobby.title')}</h2>
          </div>

          {stage === 'choose' && (
            <>
              <div className="rounded-lg bg-black/20 p-4">
                <h3 className="mb-2 font-semibold text-white">{t('lobby.hostRoom')}</h3>
                <p className="mb-3 text-sm text-white/70">
                  {t('lobby.hostDesc')}
                </p>
                <Button onClick={() => goto('hostMode')} disabled={busy} className="w-full min-h-[48px]">
                  <Play className="me-2 h-4 w-4" />
                  {t('lobby.host')}
                </Button>
              </div>
              <div className="rounded-lg bg-black/20 p-4">
                <h3 className="mb-2 font-semibold text-white">{t('lobby.joinRoom')}</h3>
                <p className="mb-3 text-sm text-white/70">
                  {t('lobby.joinDesc')}
                </p>
                <Button onClick={() => goto('joinMode')} disabled={busy} className="w-full min-h-[48px]">
                  <DoorOpen className="me-2 h-4 w-4" />
                  {t('lobby.join')}
                </Button>
              </div>
              <Button variant="outline" onClick={onExit} className="w-full">
                {t('lobby.back')}
              </Button>
            </>
          )}

          {(stage === 'hostMode' || stage === 'joinMode') && (
            <>
              <div className="rounded-lg bg-black/20 p-4">
                <h3 className="mb-2 flex items-center gap-2 font-semibold text-white">
                  <Globe className="h-4 w-4" /> {t('lobby.public')}
                </h3>
                <p className="mb-3 text-sm text-white/70">
                  {stage === 'hostMode' ? t('lobby.hostPublicDesc') : t('lobby.joinPublicDesc')}
                </p>
                <Button
                  onClick={() => (stage === 'hostMode' ? void onHost(true) : goto('joinPublic'))}
                  disabled={busy}
                  className="w-full min-h-[48px]"
                >
                  {busy && stage === 'hostMode' ? (
                    <Loader2 className="me-2 h-4 w-4 animate-spin" />
                  ) : (
                    <Globe className="me-2 h-4 w-4" />
                  )}
                  {t('lobby.public')}
                </Button>
              </div>
              <div className="rounded-lg bg-black/20 p-4">
                <h3 className="mb-2 flex items-center gap-2 font-semibold text-white">
                  <Lock className="h-4 w-4" /> {t('lobby.private')}
                </h3>
                <p className="mb-3 text-sm text-white/70">
                  {stage === 'hostMode' ? t('lobby.hostPrivateDesc') : t('lobby.joinPrivateDesc')}
                </p>
                <Button
                  onClick={() => (stage === 'hostMode' ? void onHost(false) : goto('joinPrivate'))}
                  disabled={busy}
                  className="w-full min-h-[48px]"
                >
                  <Lock className="me-2 h-4 w-4" />
                  {t('lobby.private')}
                </Button>
              </div>
              <Button variant="outline" onClick={() => goto('choose')} className="w-full" disabled={busy}>
                {t('lobby.back')}
              </Button>
            </>
          )}

          {stage === 'joinPrivate' && (
            <>
              <div className="rounded-lg bg-black/20 p-4">
                <h3 className="mb-2 font-semibold text-white">{t('lobby.joinPrivateTitle')}</h3>
                <form
                  className="flex gap-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    onJoinPrivate();
                  }}
                >
                  <input
                    value={joinInput}
                    onChange={(e) => setJoinInput(e.target.value.toUpperCase())}
                    placeholder={t('lobby.roomCodePlaceholder')}
                    maxLength={6}
                    dir="ltr"
                    aria-label={t('lobby.roomCode')}
                    className="h-12 min-w-0 flex-1 rounded-md border border-input bg-background px-3 text-center font-mono text-lg tracking-[0.3em] uppercase focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  />
                  <Button type="submit" disabled={busy || joinInput.trim().length !== 6} className="min-h-[48px] flex-shrink-0">
                    {t('lobby.join')}
                  </Button>
                </form>
              </div>
              <Button variant="outline" onClick={() => goto('joinMode')} className="w-full" disabled={busy}>
                {t('lobby.back')}
              </Button>
            </>
          )}

          {stage === 'joinPublic' && (
            <>
              <div className="rounded-lg bg-black/20 p-4">
                <h3 className="mb-2 flex items-center gap-2 font-semibold text-white">
                  <Globe className="h-4 w-4" /> {t('lobby.openRooms')}
                </h3>
                {publicRooms === null ? (
                  <div className="flex items-center justify-center py-6 text-white/70">
                    <Loader2 className="me-2 h-4 w-4 animate-spin" /> {t('lobby.searching')}
                  </div>
                ) : publicRooms.length === 0 ? (
                  <p className="py-6 text-center text-sm text-white/70">
                    {t('lobby.noRooms')}
                  </p>
                ) : (
                  <ul className="max-h-64 space-y-2 overflow-y-auto pe-1">
                    {publicRooms.map((r) => (
                      <li
                        key={r.roomId}
                        className="flex items-center justify-between gap-2 rounded-md bg-black/20 px-4 py-2"
                      >
                        <span className="min-w-0 truncate text-sm text-white">{r.hostName}</span>
                        <Button
                          size="sm"
                          onClick={() => void onJoin(r.roomId, true)}
                          disabled={busy}
                          className="flex-shrink-0"
                        >
                          {t('lobby.join')}
                        </Button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <Button variant="outline" onClick={() => goto('joinMode')} className="w-full" disabled={busy}>
                {t('lobby.back')}
              </Button>
            </>
          )}

          {stage === 'lobby' && (
            <>
              {publicLobby ? (
                <div className="rounded-lg bg-black/20 p-4 text-center">
                  <p className="flex items-center justify-center gap-2 text-sm text-white/80">
                    <Globe className="h-4 w-4" /> {t('lobby.publicRoom')}
                  </p>
                  {!status?.guestName && (
                    <p className="mt-1 text-xs text-white/60">{t('lobby.publicHint')}</p>
                  )}
                </div>
              ) : (
                <div className="rounded-lg bg-black/20 p-4 text-center">
                  <p className="mb-1 text-xs uppercase tracking-wide text-white/60">{t('lobby.roomCode')}</p>
                  <div className="flex items-center justify-center gap-2">
                    <span dir="ltr" className="font-mono text-4xl font-bold tracking-[0.3em] text-white landscape-mobile:text-xl">
                      {roomId}
                    </span>
                    <Button variant="ghost" size="icon" onClick={copyRoomId} aria-label={t('lobby.copyCode')} className="text-white">
                      {copied ? <Check className="h-5 w-5" /> : <Copy className="h-5 w-5" />}
                    </Button>
                  </div>
                  <p className="mt-1 text-xs text-white/60">{t('lobby.shareCode')}</p>
                </div>
              )}

              <div className="space-y-2">
                <div className="flex items-center justify-between rounded-md bg-black/20 px-4 py-2">
                  <span className="text-sm text-white">
                    {status?.hostName ?? '…'} <span className="text-white/50">{t('lobby.hostTag')}</span>
                  </span>
                  <Badge variant={status?.hostReady ? 'default' : 'outline'} className="text-white">
                    {status?.hostReady ? t('lobby.ready') : t('lobby.notReady')}
                  </Badge>
                </div>
                <div className="flex items-center justify-between rounded-md bg-black/20 px-4 py-2">
                  <span className="text-sm text-white">
                    {status?.guestName ?? <em className="text-white/50">{t('lobby.waitingOpponent')}</em>}
                  </span>
                  <Badge variant={status?.guestReady ? 'default' : 'outline'} className="text-white">
                    {status?.guestName ? (status?.guestReady ? t('lobby.ready') : t('lobby.notReady')) : '—'}
                  </Badge>
                </div>
              </div>

              <div className="flex gap-2">
                <Button
                  onClick={() => void onToggleReady()}
                  disabled={busy}
                  variant={myReady ? 'secondary' : 'default'}
                  className="min-h-[48px] flex-1"
                >
                  {myReady ? t('lobby.cancelReady') : t('lobby.ready')}
                </Button>
                {role === 'host' && (
                  <Button
                    onClick={() => void onStart()}
                    disabled={busy || !bothReady}
                    className="min-h-[48px] flex-1"
                  >
                    <Play className="me-2 h-4 w-4" />
                    {t('lobby.start')}
                  </Button>
                )}
              </div>
              {role === 'guest' && bothReady && (
                <p className="text-center text-sm text-white/70">{t('lobby.waitingHostStart')}</p>
              )}

              <Button variant="outline" onClick={() => void onLeave()} className="w-full">
                <DoorOpen className="me-2 h-4 w-4" />
                {t('lobby.leave')}
              </Button>
            </>
          )}

          {error && <p className="text-sm text-red-300">{error}</p>}
        </CardContent>
      </Card>
    </div>
  );
}
