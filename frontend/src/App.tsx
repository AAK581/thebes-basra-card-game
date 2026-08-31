import { useEffect, useState } from 'react';
import GameBoard from './components/GameBoard';
import Header from './components/Header';
import Footer from './components/Footer';
import HomePage from './components/HomePage';
import LobbyScreen, { type MpSession } from './components/LobbyScreen';
import MultiplayerBoard from './components/MultiplayerBoard';
import { useMemphis } from './useMemphis';
import { useProfile } from './useProfile';
import { leaveActiveRoom } from './lib/multiplayer';
import { preloadCardAssets } from './lib/preload';

type Screen = 'home' | 'ai' | 'lobby' | 'mp';

export default function App() {
  const auth = useMemphis();
  const profile = useProfile(auth);
  const [screen, setScreen] = useState<Screen>('home');
  const [mpSession, setMpSession] = useState<MpSession | null>(null);

  // Warm the card art cache the moment the app opens, long before any
  // game needs it.
  useEffect(() => {
    void preloadCardAssets();
  }, []);

  const goHome = () => {
    // Any route home abandons whatever room we were in, so the other
    // player finds out instead of waiting on a ghost.
    leaveActiveRoom();
    setScreen('home');
    setMpSession(null);
  };

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <Header auth={auth} profile={profile} onHome={goHome} />
      <main className="flex-1 overflow-y-auto overflow-x-hidden">
        {screen === 'home' && (
          <HomePage
            auth={auth}
            profile={profile}
            onPlayAI={() => setScreen('ai')}
            onPlayMultiplayer={() => setScreen('lobby')}
          />
        )}
        {screen === 'ai' && <GameBoard auth={auth} profile={profile} />}
        {screen === 'lobby' && (
          <LobbyScreen
            profile={profile}
            onEnterGame={(session) => {
              setMpSession(session);
              setScreen('mp');
            }}
            onExit={goHome}
          />
        )}
        {screen === 'mp' && mpSession && (
          <MultiplayerBoard session={mpSession} onExit={goHome} />
        )}
      </main>
      <Footer />
    </div>
  );
}
