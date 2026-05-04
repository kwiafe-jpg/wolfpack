import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Camera, Trophy, Users, Target, Plus, X, Check, Video, Hand, Sparkles, TrendingUp, Zap, ChevronRight, Copy, LogOut, UserPlus, ArrowLeft } from 'lucide-react';

// ============================================================
// SUPABASE CONFIG
// ============================================================
const SUPABASE_URL = 'https://nvbrqatsweqottkuwbpg.supabase.co';
const SUPABASE_KEY = 'sb_publishable_dm8hMP5LMeZOvGA3qffWng_GHiaq2Ur';

// Lazy-load supabase-js from CDN
let supabasePromise = null;
const getSupabase = () => {
  if (!supabasePromise) {
    supabasePromise = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.0/dist/umd/supabase.min.js';
      s.onload = () => {
        const client = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
        resolve(client);
      };
      s.onerror = reject;
      document.head.appendChild(s);
    });
  }
  return supabasePromise;
};

// ============================================================
// CONSTANTS
// ============================================================
const AVATAR_OPTIONS = ['🦊', '🐯', '🐻', '🦅', '🐺', '🦁', '🐸', '🦉', '🦝', '🐼', '🦦', '🐨', '🦄', '🐲', '🦖'];
const COLOR_OPTIONS = ['#A3E635', '#FB923C', '#60A5FA', '#C084FC', '#F472B6', '#FBBF24', '#34D399', '#F87171', '#A78BFA', '#FB7185'];
const REACTIONS = ['🔥', '💪', '👀', '🐐', '😤'];

const methodMeta = {
  camera: { label: 'Auto', icon: Camera, color: '#A3E635' },
  video:  { label: 'Video', icon: Video, color: '#60A5FA' },
  manual: { label: 'Self', icon: Hand, color: '#FBBF24' },
};

// ============================================================
// HELPERS
// ============================================================
const timeAgo = (iso) => {
  const mins = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  if (mins < 1440) return `${Math.floor(mins / 60)}h ago`;
  return `${Math.floor(mins / 1440)}d ago`;
};

const startOfDay = (d) => { const x = new Date(d); x.setHours(0,0,0,0); return x; };
const startOfWeek = () => { const d = new Date(); const day = d.getDay(); d.setDate(d.getDate() - day); d.setHours(0,0,0,0); return d; };
const dateKey = (d) => new Date(d).toISOString().slice(0, 10);

const generateInviteCode = () => {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no confusing chars
  let code = '';
  for (let i = 0; i < 6; i++) code += chars[Math.floor(Math.random() * chars.length)];
  return code;
};

const getDeviceId = () => {
  let id = localStorage.getItem('pushup_device_id');
  if (!id) {
    id = 'dev_' + Math.random().toString(36).slice(2) + Date.now().toString(36);
    localStorage.setItem('pushup_device_id', id);
  }
  return id;
};

// ============================================================
// MAIN APP
// ============================================================
function PushupApp() {
  const [supabase, setSupabase] = useState(null);
  const [session, setSession] = useState(() => {
    const s = localStorage.getItem('pushup_session');
    return s ? JSON.parse(s) : null;
  });
  const [bootError, setBootError] = useState(null);

  useEffect(() => {
    getSupabase().then(setSupabase).catch(e => setBootError(e.message));
  }, []);

  const handleJoined = (newSession) => {
    localStorage.setItem('pushup_session', JSON.stringify(newSession));
    setSession(newSession);
  };

  const handleLeave = () => {
    localStorage.removeItem('pushup_session');
    setSession(null);
  };

  if (bootError) {
    return <div style={{ ...styles.app, padding: 40, color: '#F472B6' }}>
      <style>{globalCSS}</style>
      Failed to connect: {bootError}
    </div>;
  }

  if (!supabase) {
    return <div style={styles.bootScreen}>
      <style>{globalCSS}</style>
      <div style={styles.spinner} />
      <div style={{ marginTop: 16, color: '#94A3B8' }}>Warming up…</div>
    </div>;
  }

  if (!session) {
    return <OnboardScreen supabase={supabase} onJoined={handleJoined} />;
  }

  return <PackApp supabase={supabase} session={session} onLeave={handleLeave} />;
}

// ============================================================
// ONBOARDING — create or join a pack
// ============================================================
function OnboardScreen({ supabase, onJoined }) {
  const [step, setStep] = useState('intro'); // intro | profile | create | join
  const [name, setName] = useState('');
  const [avatar, setAvatar] = useState(AVATAR_OPTIONS[0]);
  const [color, setColor] = useState(COLOR_OPTIONS[0]);
  const [packName, setPackName] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [intent, setIntent] = useState(null); // 'create' | 'join'

  const goToProfile = (which) => {
    setIntent(which);
    setStep('profile');
    setErr('');
  };

  const submit = async () => {
    setErr('');
    if (!name.trim()) return setErr('Pick a name');
    setBusy(true);
    try {
      const deviceId = getDeviceId();
      let pack;

      if (intent === 'create') {
        if (!packName.trim()) { setErr('Name your pack'); setBusy(false); return; }
        // Try a few times in case of code collision
        for (let attempt = 0; attempt < 5; attempt++) {
          const code = generateInviteCode();
          const { data, error } = await supabase
            .from('packs')
            .insert({ name: packName.trim(), invite_code: code })
            .select()
            .single();
          if (!error) { pack = data; break; }
          if (attempt === 4) throw error;
        }
      } else {
        const code = inviteCode.trim().toUpperCase();
        if (!code) { setErr('Enter the invite code'); setBusy(false); return; }
        const { data, error } = await supabase
          .from('packs')
          .select('*')
          .eq('invite_code', code)
          .maybeSingle();
        if (error) throw error;
        if (!data) { setErr('No pack with that code'); setBusy(false); return; }
        pack = data;
      }

      // Insert/upsert membership
      const { data: member, error: mErr } = await supabase
        .from('members')
        .upsert({
          pack_id: pack.id,
          device_id: deviceId,
          name: name.trim(),
          avatar,
          color,
        }, { onConflict: 'pack_id,device_id' })
        .select()
        .single();
      if (mErr) throw mErr;

      onJoined({
        packId: pack.id,
        packName: pack.name,
        inviteCode: pack.invite_code,
        memberId: member.id,
        deviceId,
        name: member.name,
        avatar: member.avatar,
        color: member.color,
      });
    } catch (e) {
      setErr(e.message || 'Something went wrong');
      setBusy(false);
    }
  };

  return (
    <div style={styles.app}>
      <style>{globalCSS}</style>

      {step === 'intro' && (
        <div style={styles.onboardScreen}>
          <div style={styles.onboardHero}>
            <div style={styles.onboardLogo}>
              <Sparkles size={28} color="#0F1014" strokeWidth={3} />
            </div>
            <div style={styles.onboardTitle}>Wolfpack</div>
            <div style={styles.onboardTagline}>pushup challenges with your friends</div>
          </div>

          <div style={styles.onboardActions}>
            <button onClick={() => goToProfile('create')} style={{ ...styles.choiceBtn, ...styles.choicePrimary }}>
              <div style={styles.choiceIconWrap}>
                <UserPlus size={22} color="#0F1014" strokeWidth={2.5} />
              </div>
              <div style={{ flex: 1, textAlign: 'left' }}>
                <div style={styles.choiceTitle}>Start a pack</div>
                <div style={styles.choiceSub}>get a code to share with friends</div>
              </div>
              <ChevronRight size={20} color="#0F1014" strokeWidth={2.5} />
            </button>

            <button onClick={() => goToProfile('join')} style={{ ...styles.choiceBtn, ...styles.choiceSecondary }}>
              <div style={{ ...styles.choiceIconWrap, background: '#1F2128' }}>
                <Users size={22} color="#A3E635" strokeWidth={2.5} />
              </div>
              <div style={{ flex: 1, textAlign: 'left' }}>
                <div style={{ ...styles.choiceTitle, color: '#fff' }}>Join a pack</div>
                <div style={{ ...styles.choiceSub, color: '#94A3B8' }}>got a code from a friend?</div>
              </div>
              <ChevronRight size={20} color="#94A3B8" strokeWidth={2.5} />
            </button>
          </div>

          <div style={styles.onboardFooter}>
            no signup · no email · just pushups 💪
          </div>
        </div>
      )}

      {step === 'profile' && (
        <div style={styles.onboardScreen}>
          <button onClick={() => setStep('intro')} style={styles.backBtn}>
            <ArrowLeft size={18} strokeWidth={2.5} />
          </button>

          <div style={styles.onboardForm}>
            <div style={styles.formTitle}>Who are you?</div>
            <div style={styles.formSub}>this is how the pack will see you</div>

            <input
              value={name}
              onChange={e => setName(e.target.value)}
              placeholder="your name"
              style={styles.bigTextInput}
              maxLength={20}
              autoFocus
            />

            <div style={styles.pickerLabel}>Pick your animal</div>
            <div style={styles.avatarGrid}>
              {AVATAR_OPTIONS.map(a => (
                <button
                  key={a}
                  onClick={() => setAvatar(a)}
                  style={{
                    ...styles.avatarOption,
                    background: avatar === a ? color : '#1F2128',
                    transform: avatar === a ? 'scale(1.08)' : 'scale(1)',
                  }}
                >
                  {a}
                </button>
              ))}
            </div>

            <div style={styles.pickerLabel}>Pick your color</div>
            <div style={styles.colorGrid}>
              {COLOR_OPTIONS.map(c => (
                <button
                  key={c}
                  onClick={() => setColor(c)}
                  style={{
                    ...styles.colorOption,
                    background: c,
                    border: color === c ? '3px solid #fff' : '3px solid transparent',
                  }}
                />
              ))}
            </div>

            {intent === 'create' && (
              <>
                <div style={styles.pickerLabel}>Name your pack</div>
                <input
                  value={packName}
                  onChange={e => setPackName(e.target.value)}
                  placeholder="e.g. The Wolfpack"
                  style={styles.bigTextInput}
                  maxLength={30}
                />
              </>
            )}

            {intent === 'join' && (
              <>
                <div style={styles.pickerLabel}>Invite code</div>
                <input
                  value={inviteCode}
                  onChange={e => setInviteCode(e.target.value.toUpperCase())}
                  placeholder="ABC123"
                  style={{ ...styles.bigTextInput, fontFamily: 'monospace', letterSpacing: 4, textAlign: 'center' }}
                  maxLength={6}
                />
              </>
            )}

            {err && <div style={styles.errorBox}>{err}</div>}

            <button onClick={submit} disabled={busy} style={{ ...styles.submitBtn, opacity: busy ? 0.5 : 1, marginTop: 4 }}>
              {busy ? 'One sec…' : intent === 'create' ? 'Create pack →' : 'Join pack →'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

// ============================================================
// MAIN PACK APP
// ============================================================
function PackApp({ supabase, session, onLeave }) {
  const [tab, setTab] = useState('feed');
  const [members, setMembers] = useState([]);
  const [posts, setPosts] = useState([]);
  const [reactions, setReactions] = useState([]);
  const [logging, setLogging] = useState(false);
  const [showInvite, setShowInvite] = useState(false);
  const [confetti, setConfetti] = useState(null);
  const [loaded, setLoaded] = useState(false);

  // Initial load
  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      const [mRes, pRes, rRes] = await Promise.all([
        supabase.from('members').select('*').eq('pack_id', session.packId),
        supabase.from('posts').select('*').eq('pack_id', session.packId).order('created_at', { ascending: false }).limit(100),
        supabase.from('reactions').select('*, posts!inner(pack_id)').eq('posts.pack_id', session.packId),
      ]);
      if (cancelled) return;
      if (mRes.data) setMembers(mRes.data);
      if (pRes.data) setPosts(pRes.data);
      if (rRes.data) setReactions(rRes.data);
      setLoaded(true);
    };
    load();
    return () => { cancelled = true; };
  }, [supabase, session.packId]);

  // Realtime subscriptions
  useEffect(() => {
    const channel = supabase
      .channel(`pack:${session.packId}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'posts', filter: `pack_id=eq.${session.packId}` },
        (payload) => setPosts(prev => [payload.new, ...prev.filter(p => p.id !== payload.new.id)]))
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'reactions' },
        (payload) => setReactions(prev => [...prev.filter(r => r.id !== payload.new.id), payload.new]))
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'reactions' },
        (payload) => setReactions(prev => prev.filter(r => r.id !== payload.old.id)))
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'members', filter: `pack_id=eq.${session.packId}` },
        (payload) => setMembers(prev => [...prev.filter(m => m.id !== payload.new.id), payload.new]))
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'members', filter: `pack_id=eq.${session.packId}` },
        (payload) => setMembers(prev => prev.map(m => m.id === payload.new.id ? payload.new : m)))
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [supabase, session.packId]);

  // Computed: reactions grouped by post
  const reactionsByPost = useCallback(() => {
    const map = {};
    reactions.forEach(r => {
      if (!map[r.post_id]) map[r.post_id] = {};
      if (!map[r.post_id][r.emoji]) map[r.post_id][r.emoji] = [];
      map[r.post_id][r.emoji].push(r);
    });
    return map;
  }, [reactions])();

  // Computed: stats
  const memberMap = Object.fromEntries(members.map(m => [m.id, m]));
  const me = memberMap[session.memberId];

  const weekStart = startOfWeek();
  const totalsWeek = {};
  const myPostsByDay = {};
  members.forEach(m => totalsWeek[m.id] = 0);

  posts.forEach(p => {
    const created = new Date(p.created_at);
    if (created >= weekStart && totalsWeek[p.member_id] !== undefined) {
      totalsWeek[p.member_id] += p.reps;
    }
    if (p.member_id === session.memberId) {
      const k = dateKey(created);
      myPostsByDay[k] = (myPostsByDay[k] || 0) + p.reps;
    }
  });

  // Streak: consecutive days ending today (or yesterday) with at least 1 rep
  const computeStreak = (memberId) => {
    const days = {};
    posts.forEach(p => {
      if (p.member_id !== memberId) return;
      days[dateKey(p.created_at)] = true;
    });
    let streak = 0;
    const today = startOfDay(new Date());
    let cursor = new Date(today);
    if (!days[dateKey(cursor)]) cursor.setDate(cursor.getDate() - 1); // grace day
    while (days[dateKey(cursor)]) {
      streak++;
      cursor.setDate(cursor.getDate() - 1);
    }
    return streak;
  };

  const streaks = {};
  members.forEach(m => streaks[m.id] = computeStreak(m.id));

  const myToday = myPostsByDay[dateKey(new Date())] || 0;
  const dailyTarget = 50;
  const packGoalTarget = 1500;
  const packGoalCurrent = Object.values(totalsWeek).reduce((a, b) => a + b, 0);

  // Actions
  const handleLogged = async ({ reps, method, note }) => {
    const { data, error } = await supabase.from('posts').insert({
      pack_id: session.packId,
      member_id: session.memberId,
      reps, method, note: note || null,
    }).select().single();
    if (error) { alert('Failed to post: ' + error.message); return; }
    // Optimistic — realtime will also fire but we add immediately
    setPosts(prev => [data, ...prev.filter(p => p.id !== data.id)]);
    setLogging(false);
    setConfetti(reps);
    setTimeout(() => setConfetti(null), 1800);
  };

  const handleReact = async (postId, emoji) => {
    // Toggle: if I already reacted with this emoji, delete; else insert
    const mine = reactions.find(r => r.post_id === postId && r.member_id === session.memberId && r.emoji === emoji);
    if (mine) {
      await supabase.from('reactions').delete().eq('id', mine.id);
      setReactions(prev => prev.filter(r => r.id !== mine.id));
    } else {
      const { data, error } = await supabase.from('reactions').insert({
        post_id: postId, member_id: session.memberId, emoji,
      }).select().single();
      if (!error && data) setReactions(prev => [...prev, data]);
    }
  };

  if (!loaded || !me) {
    return <div style={styles.bootScreen}>
      <style>{globalCSS}</style>
      <div style={styles.spinner} />
      <div style={{ marginTop: 16, color: '#94A3B8' }}>Loading the pack…</div>
    </div>;
  }

  return (
    <div style={styles.app}>
      <style>{globalCSS}</style>

      <header style={styles.header}>
        <button onClick={() => setShowInvite(true)} style={styles.logoBtn}>
          <div style={styles.logoIcon}>
            <Sparkles size={16} color="#0F1014" strokeWidth={3} />
          </div>
          <div style={{ textAlign: 'left' }}>
            <div style={styles.logoText}>{session.packName}</div>
            <div style={styles.logoSub}>{members.length} member{members.length !== 1 ? 's' : ''} · tap to invite</div>
          </div>
        </button>
        <div style={styles.streakBadge}>
          <span style={{ fontSize: 16 }}>🔥</span>
          <span style={styles.streakBadgeNum}>{streaks[session.memberId] || 0}</span>
        </div>
      </header>

      <nav style={styles.tabs}>
        {[
          { id: 'feed', label: 'Feed', icon: Users },
          { id: 'today', label: 'Today', icon: Target },
          { id: 'board', label: 'Ranks', icon: Trophy },
          { id: 'goal', label: 'Pack', icon: Zap },
        ].map(t => {
          const Ic = t.icon;
          const active = tab === t.id;
          return (
            <button key={t.id} onClick={() => setTab(t.id)} style={{ ...styles.tab, ...(active ? styles.tabActive : {}) }}>
              <Ic size={18} strokeWidth={active ? 2.5 : 2} />
              <span>{t.label}</span>
            </button>
          );
        })}
      </nav>

      <main style={styles.main}>
        {tab === 'feed' && <FeedView posts={posts} memberMap={memberMap} reactionsByPost={reactionsByPost} myMemberId={session.memberId} onReact={handleReact} />}
        {tab === 'today' && <TodayView dailyTarget={dailyTarget} myToday={myToday} streak={streaks[session.memberId] || 0} totalsWeek={totalsWeek} myMemberId={session.memberId} members={members} />}
        {tab === 'board' && <BoardView totalsWeek={totalsWeek} streaks={streaks} members={members} myMemberId={session.memberId} />}
        {tab === 'goal' && <GoalView target={packGoalTarget} current={packGoalCurrent} totalsWeek={totalsWeek} members={members} />}
      </main>

      {confetti && (
        <div style={styles.confettiWrap}>
          <div style={styles.confettiCard} className="confetti-pop">
            <div style={{ fontSize: 48 }}>🎉</div>
            <div style={styles.confettiNum}>+{confetti}</div>
            <div style={styles.confettiLabel}>nice work!</div>
          </div>
        </div>
      )}

      <button onClick={() => setLogging(true)} style={styles.fab} aria-label="Log pushups">
        <Plus size={26} strokeWidth={3} color="#0F1014" />
      </button>

      {logging && <LogModal onClose={() => setLogging(false)} onLogged={handleLogged} />}
      {showInvite && <InviteModal session={session} onClose={() => setShowInvite(false)} onLeave={onLeave} />}
    </div>
  );
}

// ============================================================
// FEED VIEW
// ============================================================
function FeedView({ posts, memberMap, reactionsByPost, myMemberId, onReact }) {
  if (posts.length === 0) {
    return (
      <div style={styles.feedList}>
        <div style={styles.feedHeader}>
          <div style={styles.sectionTitle}>The feed</div>
          <div style={styles.sectionSub}>see what your pack is up to</div>
        </div>
        <div style={styles.emptyState}>
          <div style={{ fontSize: 48, marginBottom: 12 }}>💪</div>
          <div style={styles.emptyTitle}>Be the first!</div>
          <div style={styles.emptySub}>tap the + to log your first set</div>
        </div>
      </div>
    );
  }

  return (
    <div style={styles.feedList}>
      <div style={styles.feedHeader}>
        <div style={styles.sectionTitle}>The feed</div>
        <div style={styles.sectionSub}>see what your pack is up to</div>
      </div>

      {posts.map((post, idx) => {
        const user = memberMap[post.member_id];
        if (!user) return null;
        const meta = methodMeta[post.method];
        const MIcon = meta.icon;
        const verified = post.method === 'camera' || post.method === 'video';
        const myReactions = reactionsByPost[post.id] || {};

        return (
          <article key={post.id} style={{ ...styles.post, animationDelay: `${idx * 70}ms` }} className="card-in">
            <div style={styles.postHead}>
              <div style={{ ...styles.avatar, background: user.color }}>
                <span>{user.avatar}</span>
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={styles.postNameRow}>
                  <span style={styles.postName}>{user.name}{user.id === myMemberId && ' (you)'}</span>
                  <span style={styles.postTime}>· {timeAgo(post.created_at)}</span>
                </div>
                <div style={styles.postMeta}>
                  <span style={{ ...styles.methodChip, background: meta.color + '20', color: meta.color }}>
                    <MIcon size={11} strokeWidth={2.5} />
                    <span>{meta.label}</span>
                    {verified && <Check size={10} strokeWidth={3} />}
                  </span>
                </div>
              </div>
            </div>

            <div style={styles.repBlock}>
              <div style={styles.repNum}>{post.reps}</div>
              <div style={styles.repLabel}>pushup{post.reps !== 1 ? 's' : ''}</div>
            </div>

            {post.note && <div style={styles.postNote}>{post.note}</div>}

            <div style={styles.reactionRow}>
              {Object.entries(myReactions).map(([e, list]) => {
                const iReacted = list.some(r => r.member_id === myMemberId);
                return (
                  <button
                    key={e}
                    onClick={() => onReact(post.id, e)}
                    style={{
                      ...styles.reactionPill,
                      background: iReacted ? '#A3E63520' : '#1F2128',
                      border: iReacted ? '1px solid #A3E63540' : '1px solid #FFFFFF08',
                    }}
                    className="hover-lift"
                  >
                    <span style={{ fontSize: 14 }}>{e}</span>
                    <span style={styles.reactionCount}>{list.length}</span>
                  </button>
                );
              })}
              {REACTIONS.filter(e => !myReactions[e]).slice(0, 3).map(e => (
                <button key={e} onClick={() => onReact(post.id, e)} style={styles.reactionAdd} className="hover-lift">
                  {e}
                </button>
              ))}
            </div>
          </article>
        );
      })}
    </div>
  );
}

// ============================================================
// TODAY VIEW
// ============================================================
function TodayView({ dailyTarget, myToday, streak, totalsWeek, myMemberId, members }) {
  const pct = Math.min(100, (myToday / dailyTarget) * 100);
  const done = myToday >= dailyTarget;
  const remaining = Math.max(0, dailyTarget - myToday);

  // Compute my rank
  const sorted = [...members].sort((a, b) => (totalsWeek[b.id] || 0) - (totalsWeek[a.id] || 0));
  const myRank = sorted.findIndex(m => m.id === myMemberId) + 1;
  const rankSuffix = myRank === 1 ? 'st' : myRank === 2 ? 'nd' : myRank === 3 ? 'rd' : 'th';

  return (
    <div style={styles.todayWrap}>
      <div style={styles.ringCard}>
        <div style={styles.ringHead}>
          <div>
            <div style={styles.ringLabel}>Daily challenge</div>
            <div style={styles.ringTimer}>⏱ resets at midnight</div>
          </div>
        </div>

        <div style={styles.ringWrap}>
          <svg width="220" height="220" viewBox="0 0 220 220">
            <defs>
              <linearGradient id="ringGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#A3E635" />
                <stop offset="100%" stopColor="#65D3A7" />
              </linearGradient>
            </defs>
            <circle cx="110" cy="110" r="92" stroke="#1F2128" strokeWidth="18" fill="none" />
            <circle
              cx="110" cy="110" r="92"
              stroke="url(#ringGrad)" strokeWidth="18" fill="none"
              strokeLinecap="round"
              strokeDasharray={2 * Math.PI * 92}
              strokeDashoffset={2 * Math.PI * 92 * (1 - pct / 100)}
              transform="rotate(-90 110 110)"
              style={{ transition: 'stroke-dashoffset 1s cubic-bezier(.2,.8,.2,1)' }}
            />
          </svg>
          <div style={styles.ringCenter}>
            <div style={styles.ringNum}>{myToday}</div>
            <div style={styles.ringDenom}>of {dailyTarget}</div>
            <div style={styles.ringPct}>{pct.toFixed(0)}%</div>
          </div>
        </div>

        {done ? (
          <div style={styles.doneBanner}>
            <span style={{ fontSize: 18 }}>🎯</span>
            <span>Challenge crushed!</span>
          </div>
        ) : (
          <div style={styles.remainingBanner}>
            <span style={styles.remainingNum}>{remaining}</span>
            <span style={styles.remainingLabel}>more to hit today's goal</span>
          </div>
        )}
      </div>

      <div style={styles.streakCard}>
        <div style={styles.streakLeft}>
          <div style={styles.streakFire}>🔥</div>
          <div>
            <div style={styles.streakNum}>{streak} day{streak !== 1 ? 's' : ''}</div>
            <div style={styles.streakSub}>{streak === 0 ? 'start your streak today!' : 'keep it going!'}</div>
          </div>
        </div>
        <div style={styles.streakDots}>
          {[...Array(7)].map((_, i) => {
            const filled = i < (streak >= 7 ? 7 : streak);
            return (
              <div key={i} style={{
                ...styles.streakDot,
                background: filled ? '#FB923C' : '#1F2128',
                boxShadow: filled ? '0 0 8px rgba(251,146,60,0.5)' : 'none',
              }} />
            );
          })}
        </div>
      </div>

      <div style={styles.statsRow}>
        <div style={styles.statCard}>
          <TrendingUp size={16} color="#A3E635" />
          <div style={styles.statNum}>{totalsWeek[myMemberId] || 0}</div>
          <div style={styles.statLabel}>this week</div>
        </div>
        <div style={styles.statCard}>
          <Trophy size={16} color="#FBBF24" />
          <div style={styles.statNum}>{myRank}{rankSuffix}</div>
          <div style={styles.statLabel}>in the pack</div>
        </div>
      </div>
    </div>
  );
}

// ============================================================
// BOARD VIEW
// ============================================================
function BoardView({ totalsWeek, streaks, members, myMemberId }) {
  const sorted = [...members].sort((a, b) => (totalsWeek[b.id] || 0) - (totalsWeek[a.id] || 0));
  const podium = sorted.slice(0, 3);
  const rest = sorted.slice(3);

  return (
    <div style={styles.boardWrap}>
      <div style={styles.feedHeader}>
        <div style={styles.sectionTitle}>Weekly ranks</div>
        <div style={styles.sectionSub}>last 7 days · resets sunday</div>
      </div>

      {podium.length > 0 && (
        <div style={styles.podium}>
          {[1, 0, 2].map(idx => {
            const u = podium[idx];
            if (!u) return <div key={idx} />;
            const heights = { 0: 110, 1: 80, 2: 64 };
            const medals = ['🥇', '🥈', '🥉'];
            const colors = ['#FBBF24', '#94A3B8', '#D97757'];
            return (
              <div key={u.id} style={styles.podiumCol}>
                <div style={{ ...styles.avatar, ...styles.podiumAvatar, background: u.color, marginBottom: 8 }}>
                  {u.avatar}
                </div>
                <div style={styles.podiumName}>{u.name}{u.id === myMemberId && ' (you)'}</div>
                <div style={styles.podiumTotal}>{totalsWeek[u.id] || 0}</div>
                <div style={{
                  ...styles.podiumBlock,
                  height: heights[idx],
                  background: `linear-gradient(180deg, ${colors[idx]}40 0%, ${colors[idx]}10 100%)`,
                  borderTop: `3px solid ${colors[idx]}`,
                }}>
                  <div style={styles.podiumMedal}>{medals[idx]}</div>
                  <div style={styles.podiumRank}>{idx + 1}</div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {rest.length > 0 && (
        <div style={styles.restList}>
          {rest.map((u, i) => {
            const rank = i + 4;
            return (
              <div key={u.id} style={{ ...styles.rankRow, animationDelay: `${i * 80}ms` }} className="card-in">
                <div style={styles.rankNum}>{rank}</div>
                <div style={{ ...styles.avatar, background: u.color, width: 40, height: 40, fontSize: 22 }}>
                  {u.avatar}
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={styles.rankName}>
                    {u.name}
                    {u.id === myMemberId && <span style={styles.youTag}>you</span>}
                  </div>
                  <div style={styles.rankMeta}>
                    <span>🔥 {streaks[u.id] || 0} day{streaks[u.id] !== 1 ? 's' : ''}</span>
                  </div>
                </div>
                <div style={styles.rankTotal}>{totalsWeek[u.id] || 0}</div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ============================================================
// GOAL VIEW
// ============================================================
function GoalView({ target, current, totalsWeek, members }) {
  const pct = Math.min(100, (current / target) * 100);
  const remaining = Math.max(0, target - current);
  const sorted = [...members].sort((a, b) => (totalsWeek[b.id] || 0) - (totalsWeek[a.id] || 0));

  return (
    <div style={styles.goalWrap}>
      <div style={styles.feedHeader}>
        <div style={styles.sectionTitle}>Pack goal</div>
        <div style={styles.sectionSub}>this week · everyone counts</div>
      </div>

      <div style={styles.goalHero}>
        <div style={styles.goalEmoji}>🎯</div>
        <div style={styles.goalNumRow}>
          <span style={styles.goalCurrent}>{current.toLocaleString()}</span>
          <span style={styles.goalSlash}>/</span>
          <span style={styles.goalTarget}>{target.toLocaleString()}</span>
        </div>
        <div style={styles.goalSub}>combined pushups</div>

        <div style={styles.goalBar}>
          <div style={{ ...styles.goalFill, width: `${pct}%` }}>
            <div style={styles.goalShine} />
          </div>
        </div>
        <div style={styles.goalPct}>{pct.toFixed(0)}% there</div>

        <div style={styles.goalRemaining}>
          <span style={styles.goalRemainingNum}>{remaining}</span>
          <span style={styles.goalRemainingLabel}>reps to victory 🏆</span>
        </div>
      </div>

      <div style={styles.contributors}>
        <div style={styles.contribHead}>Who's carrying</div>
        {sorted.map((u) => {
          const contribPct = current > 0 ? ((totalsWeek[u.id] || 0) / current) * 100 : 0;
          return (
            <div key={u.id} style={styles.contribRow}>
              <div style={{ ...styles.avatar, background: u.color, width: 36, height: 36, fontSize: 18 }}>
                {u.avatar}
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={styles.contribTopRow}>
                  <div style={styles.contribName}>{u.name}</div>
                  <div style={styles.contribNum}>{totalsWeek[u.id] || 0}</div>
                </div>
                <div style={styles.contribBar}>
                  <div style={{ ...styles.contribFill, width: `${contribPct}%`, background: u.color }} />
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ============================================================
// INVITE MODAL
// ============================================================
function InviteModal({ session, onClose, onLeave }) {
  const [copied, setCopied] = useState(false);

  const copyCode = async () => {
    try {
      await navigator.clipboard.writeText(session.inviteCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {}
  };

  const copyLink = async () => {
    try {
      const msg = `Join my pushup pack on Wolfpack 💪\nInvite code: ${session.inviteCode}`;
      await navigator.clipboard.writeText(msg);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {}
  };

  return (
    <div style={styles.modalBg} onClick={onClose}>
      <div style={styles.modal} onClick={e => e.stopPropagation()} className="sheet-in">
        <div style={styles.modalHandle} />
        <button onClick={onClose} style={styles.modalClose}>
          <X size={18} strokeWidth={2.5} />
        </button>

        <div style={styles.modalTitle}>Invite friends 👋</div>
        <div style={styles.modalSub}>share this code so they can join {session.packName}</div>

        <div style={styles.inviteCodeBox} onClick={copyCode}>
          <div style={styles.inviteCodeText}>{session.inviteCode}</div>
          <div style={styles.inviteCodeHint}>{copied ? '✓ copied!' : 'tap to copy'}</div>
        </div>

        <button onClick={copyLink} style={{ ...styles.submitBtn, marginTop: 16 }}>
          <Copy size={16} strokeWidth={2.5} style={{ marginRight: 8, verticalAlign: 'middle' }} />
          Copy invite message
        </button>

        <div style={styles.tipBox}>
          📲 Friends open the app and tap "Join a pack" with this code
        </div>

        <button onClick={() => { if (confirm('Leave this pack? Your data stays but you\'ll need the code to rejoin.')) onLeave(); }} style={styles.leaveBtn}>
          <LogOut size={14} strokeWidth={2.5} />
          <span>Leave pack</span>
        </button>
      </div>
    </div>
  );
}

// ============================================================
// LOG MODAL (with pose detection)
// ============================================================
function LogModal({ onClose, onLogged }) {
  const [mode, setMode] = useState('choose');
  const [reps, setReps] = useState(0);
  const [note, setNote] = useState('');
  const [manualReps, setManualReps] = useState('');
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const [cameraReady, setCameraReady] = useState(false);
  const [cameraError, setCameraError] = useState(null);
  const stateRef = useRef({ phase: 'up', smoothAngle: 180 });

  useEffect(() => {
    if (mode !== 'camera') return;

    let stream;
    let detector;
    let raf;
    let cancelled = false;

    const setup = async () => {
      try {
        const loadScript = (src) => new Promise((res, rej) => {
          if (document.querySelector(`script[src="${src}"]`)) { res(); return; }
          const s = document.createElement('script');
          s.src = src; s.onload = res; s.onerror = rej;
          document.head.appendChild(s);
        });

        await loadScript('https://cdn.jsdelivr.net/npm/@tensorflow/tfjs-core@4.15.0/dist/tf-core.min.js');
        await loadScript('https://cdn.jsdelivr.net/npm/@tensorflow/tfjs-converter@4.15.0/dist/tf-converter.min.js');
        await loadScript('https://cdn.jsdelivr.net/npm/@tensorflow/tfjs-backend-webgl@4.15.0/dist/tf-backend-webgl.min.js');
        await loadScript('https://cdn.jsdelivr.net/npm/@tensorflow-models/pose-detection@2.1.3/dist/pose-detection.min.js');

        if (cancelled) return;
        await window.tf.ready();
        await window.tf.setBackend('webgl');

        detector = await window.poseDetection.createDetector(
          window.poseDetection.SupportedModels.MoveNet,
          { modelType: window.poseDetection.movenet.modelType.SINGLEPOSE_LIGHTNING }
        );

        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'user', width: 640, height: 480 },
          audio: false,
        });
        if (cancelled) { stream.getTracks().forEach(t => t.stop()); return; }
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }
        setCameraReady(true);

        const detect = async () => {
          if (cancelled || !videoRef.current || !detector) return;
          try {
            const poses = await detector.estimatePoses(videoRef.current);
            if (poses.length > 0) processPose(poses[0]);
            drawOverlay(poses[0]);
          } catch (e) { /* ignore */ }
          raf = requestAnimationFrame(detect);
        };
        detect();
      } catch (err) {
        console.error(err);
        setCameraError(err.message || 'Camera unavailable');
      }
    };

    const processPose = (pose) => {
      const kp = {};
      pose.keypoints.forEach(k => { kp[k.name] = k; });

      const angle = (a, b, c) => {
        const ab = { x: a.x - b.x, y: a.y - b.y };
        const cb = { x: c.x - b.x, y: c.y - b.y };
        const dot = ab.x * cb.x + ab.y * cb.y;
        const mag = Math.sqrt(ab.x ** 2 + ab.y ** 2) * Math.sqrt(cb.x ** 2 + cb.y ** 2);
        return Math.acos(dot / mag) * (180 / Math.PI);
      };

      const tryArm = (s, e, w) => {
        if (kp[s]?.score > 0.3 && kp[e]?.score > 0.3 && kp[w]?.score > 0.3) {
          return angle(kp[s], kp[e], kp[w]);
        }
        return null;
      };

      const left = tryArm('left_shoulder', 'left_elbow', 'left_wrist');
      const right = tryArm('right_shoulder', 'right_elbow', 'right_wrist');
      let armAngle = null;
      if (left != null && right != null) armAngle = (left + right) / 2;
      else armAngle = left ?? right;
      if (armAngle == null) return;

      stateRef.current.smoothAngle = stateRef.current.smoothAngle * 0.6 + armAngle * 0.4;
      const a = stateRef.current.smoothAngle;

      if (stateRef.current.phase === 'up' && a < 100) {
        stateRef.current.phase = 'down';
      } else if (stateRef.current.phase === 'down' && a > 150) {
        stateRef.current.phase = 'up';
        setReps(r => r + 1);
      }
    };

    const drawOverlay = (pose) => {
      const canvas = canvasRef.current;
      const video = videoRef.current;
      if (!canvas || !video) return;
      const ctx = canvas.getContext('2d');
      canvas.width = video.videoWidth || 640;
      canvas.height = video.videoHeight || 480;
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      if (!pose) return;

      const edges = [
        ['left_shoulder', 'left_elbow'], ['left_elbow', 'left_wrist'],
        ['right_shoulder', 'right_elbow'], ['right_elbow', 'right_wrist'],
        ['left_shoulder', 'right_shoulder'], ['left_shoulder', 'left_hip'],
        ['right_shoulder', 'right_hip'], ['left_hip', 'right_hip'],
      ];
      const kp = {};
      pose.keypoints.forEach(k => { kp[k.name] = k; });

      ctx.strokeStyle = '#A3E635';
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      edges.forEach(([a, b]) => {
        if (kp[a]?.score > 0.3 && kp[b]?.score > 0.3) {
          ctx.beginPath();
          ctx.moveTo(kp[a].x, kp[a].y);
          ctx.lineTo(kp[b].x, kp[b].y);
          ctx.stroke();
        }
      });

      pose.keypoints.forEach(k => {
        if (k.score > 0.3) {
          ctx.fillStyle = '#fff';
          ctx.beginPath();
          ctx.arc(k.x, k.y, 4, 0, 2 * Math.PI);
          ctx.fill();
        }
      });
    };

    setup();
    return () => {
      cancelled = true;
      if (raf) cancelAnimationFrame(raf);
      if (stream) stream.getTracks().forEach(t => t.stop());
    };
  }, [mode]);

  const submitCamera = () => {
    if (reps === 0) return;
    onLogged({ reps, method: 'camera', note });
  };

  const submitManual = () => {
    const n = parseInt(manualReps, 10);
    if (!n || n < 1) return;
    onLogged({ reps: n, method: 'manual', note });
  };

  return (
    <div style={styles.modalBg} onClick={onClose}>
      <div style={styles.modal} onClick={e => e.stopPropagation()} className="sheet-in">
        <div style={styles.modalHandle} />
        <button onClick={onClose} style={styles.modalClose}>
          <X size={18} strokeWidth={2.5} />
        </button>

        {mode === 'choose' && (
          <div style={styles.modalChoose}>
            <div style={styles.modalTitle}>Log your reps 💪</div>
            <div style={styles.modalSub}>How'd you knock 'em out?</div>

            <button style={{ ...styles.choiceBtn, ...styles.choicePrimary }} onClick={() => { setMode('camera'); setReps(0); }}>
              <div style={styles.choiceIconWrap}>
                <Camera size={22} color="#0F1014" strokeWidth={2.5} />
              </div>
              <div style={{ flex: 1, textAlign: 'left' }}>
                <div style={styles.choiceTitle}>Auto count</div>
                <div style={styles.choiceSub}>camera tracks your form ✨</div>
              </div>
              <ChevronRight size={20} color="#0F1014" strokeWidth={2.5} />
            </button>

            <button style={{ ...styles.choiceBtn, ...styles.choiceSecondary }} onClick={() => setMode('manual')}>
              <div style={{ ...styles.choiceIconWrap, background: '#1F2128' }}>
                <Hand size={22} color="#FBBF24" strokeWidth={2.5} />
              </div>
              <div style={{ flex: 1, textAlign: 'left' }}>
                <div style={{ ...styles.choiceTitle, color: '#fff' }}>Honor system</div>
                <div style={{ ...styles.choiceSub, color: '#94A3B8' }}>self-report · no camera</div>
              </div>
              <ChevronRight size={20} color="#94A3B8" strokeWidth={2.5} />
            </button>

            <div style={styles.modalNote}>
              💡 The pack sees how each rep was logged — auto-counted ones get a verified badge.
            </div>
          </div>
        )}

        {mode === 'camera' && (
          <div style={styles.cameraView}>
            <div style={styles.cameraTitle}>Auto counter</div>
            <div style={styles.cameraSub}>position phone · get in frame · go</div>

            <div style={styles.videoBox}>
              <video ref={videoRef} style={styles.video} playsInline muted />
              <canvas ref={canvasRef} style={styles.canvas} />
              {!cameraReady && !cameraError && (
                <div style={styles.videoOverlay}>
                  <div style={styles.spinner} />
                  <div>Loading the AI…</div>
                  <div style={{ fontSize: 11, color: '#94A3B8', marginTop: 4 }}>this takes ~5 seconds</div>
                </div>
              )}
              {cameraError && (
                <div style={styles.videoOverlay}>
                  <div style={{ fontSize: 32, marginBottom: 8 }}>📷</div>
                  <div style={{ color: '#F472B6', fontWeight: 600 }}>Camera blocked</div>
                  <div style={{ fontSize: 11, marginTop: 6, opacity: 0.7 }}>{cameraError}</div>
                </div>
              )}

              <div style={styles.repCounter}>
                <div style={styles.repCounterNum}>{reps}</div>
                <div style={styles.repCounterLabel}>reps</div>
              </div>
            </div>

            <input
              type="text"
              placeholder="add a note (optional)"
              value={note}
              onChange={e => setNote(e.target.value)}
              style={styles.noteInput}
              maxLength={60}
            />

            <button onClick={submitCamera} disabled={reps === 0} style={{ ...styles.submitBtn, opacity: reps === 0 ? 0.4 : 1 }}>
              Lock in {reps} rep{reps !== 1 ? 's' : ''} →
            </button>

            <div style={styles.tipBox}>
              💡 Side-on view of your body. Full arm visible. Lighting helps.
            </div>
          </div>
        )}

        {mode === 'manual' && (
          <div style={styles.manualView}>
            <div style={styles.modalTitle}>Honor system 🤝</div>
            <div style={styles.modalSub}>How many did you knock out?</div>

            <input
              type="number"
              value={manualReps}
              onChange={e => setManualReps(e.target.value)}
              style={styles.bigInput}
              placeholder="0"
              autoFocus
            />

            <input
              type="text"
              placeholder="add a note (optional)"
              value={note}
              onChange={e => setNote(e.target.value)}
              style={styles.noteInput}
              maxLength={60}
            />

            <button onClick={submitManual} disabled={!manualReps} style={{ ...styles.submitBtn, opacity: !manualReps ? 0.4 : 1 }}>
              Post to the pack →
            </button>

            <div style={styles.tipBox}>
              👀 The pack sees this as unverified. Don't be that guy.
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// ============================================================
// STYLES
// ============================================================
const globalCSS = `
  @import url('https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap');
  * { box-sizing: border-box; -webkit-tap-highlight-color: transparent; }
  body { margin: 0; background: #0F1014; }
  @keyframes cardIn { from { transform: translateY(12px); opacity: 0; } to { transform: translateY(0); opacity: 1; } }
  .card-in { animation: cardIn 0.5s cubic-bezier(.2,.8,.2,1) both; }
  @keyframes sheetIn { from { transform: translateY(100%); } to { transform: translateY(0); } }
  .sheet-in { animation: sheetIn 0.35s cubic-bezier(.2,.8,.2,1) both; }
  @keyframes spin { to { transform: rotate(360deg); } }
  @keyframes pop { 0% { transform: scale(0.6); opacity: 0; } 50% { transform: scale(1.08); } 100% { transform: scale(1); opacity: 1; } }
  .confetti-pop { animation: pop 0.6s cubic-bezier(.2,1.6,.4,1) both; }
  @keyframes shine { 0% { transform: translateX(-100%); } 100% { transform: translateX(300%); } }
  .hover-lift { transition: transform 0.15s ease, background 0.15s ease; }
  .hover-lift:hover { transform: translateY(-1px); }
  .hover-lift:active { transform: scale(0.96); }
  ::-webkit-scrollbar { width: 0; }
  input:focus { outline: none; border-color: #A3E635 !important; }
  button { transition: transform 0.12s ease, opacity 0.15s ease; cursor: pointer; }
  button:active { transform: scale(0.97); }
`;

const FONT = "'Plus Jakarta Sans', -apple-system, sans-serif";
const BG = '#0F1014';
const CARD = '#181A20';
const CARD2 = '#1F2128';
const ACCENT = '#A3E635';
const TEXT = '#F5F7FA';
const MUTED = '#94A3B8';

const styles = {
  app: {
    fontFamily: FONT, background: BG, color: TEXT,
    minHeight: '100vh', maxWidth: 480, margin: '0 auto',
    paddingBottom: 110, position: 'relative',
  },
  bootScreen: {
    minHeight: '100vh', background: BG, color: TEXT,
    display: 'flex', flexDirection: 'column',
    alignItems: 'center', justifyContent: 'center',
    fontFamily: FONT,
  },

  // Onboarding
  onboardScreen: {
    minHeight: '100vh', display: 'flex', flexDirection: 'column',
    padding: '40px 24px',
  },
  onboardHero: {
    textAlign: 'center', marginTop: 60, marginBottom: 60,
  },
  onboardLogo: {
    width: 72, height: 72, borderRadius: 22,
    background: ACCENT, display: 'inline-flex',
    alignItems: 'center', justifyContent: 'center',
    boxShadow: '0 8px 30px rgba(163,230,53,0.4)',
    marginBottom: 20,
  },
  onboardTitle: {
    fontSize: 40, fontWeight: 800, letterSpacing: -1.2, marginBottom: 8,
  },
  onboardTagline: { fontSize: 15, color: MUTED, fontWeight: 500 },
  onboardActions: { display: 'flex', flexDirection: 'column', gap: 12 },
  onboardFooter: {
    textAlign: 'center', fontSize: 12, color: MUTED,
    marginTop: 'auto', paddingTop: 40,
  },
  onboardForm: { display: 'flex', flexDirection: 'column', gap: 12, marginTop: 32 },
  formTitle: { fontSize: 32, fontWeight: 800, letterSpacing: -0.8 },
  formSub: { fontSize: 14, color: MUTED, marginBottom: 12 },
  pickerLabel: { fontSize: 13, color: MUTED, fontWeight: 600, marginTop: 8, marginBottom: 4 },
  bigTextInput: {
    background: CARD2, border: '2px solid #FFFFFF10', color: TEXT,
    padding: '16px 18px', borderRadius: 14,
    fontFamily: FONT, fontSize: 16, fontWeight: 600,
  },
  avatarGrid: {
    display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 8,
  },
  avatarOption: {
    aspectRatio: '1', borderRadius: 14,
    border: 'none', fontSize: 28,
    display: 'flex', alignItems: 'center', justifyContent: 'center',
    transition: 'all 0.15s',
  },
  colorGrid: {
    display: 'grid', gridTemplateColumns: 'repeat(10, 1fr)', gap: 6,
  },
  colorOption: {
    aspectRatio: '1', borderRadius: 100, padding: 0,
    transition: 'all 0.15s',
  },
  backBtn: {
    background: CARD2, border: 'none', color: TEXT,
    width: 40, height: 40, borderRadius: 100,
    display: 'flex', alignItems: 'center', justifyContent: 'center',
    alignSelf: 'flex-start',
  },
  errorBox: {
    background: '#F4717120', color: '#F87171',
    padding: '12px 14px', borderRadius: 12,
    fontSize: 13, fontWeight: 600,
  },

  // Header
  header: {
    display: 'flex', justifyContent: 'space-between', alignItems: 'center',
    padding: '18px 20px 12px',
  },
  logoBtn: {
    display: 'flex', alignItems: 'center', gap: 12,
    background: 'transparent', border: 'none', padding: 0,
    color: TEXT,
  },
  logoIcon: {
    width: 38, height: 38, borderRadius: 12, background: ACCENT,
    display: 'flex', alignItems: 'center', justifyContent: 'center',
    boxShadow: '0 4px 16px rgba(163,230,53,0.3)',
  },
  logoText: { fontSize: 17, fontWeight: 800, letterSpacing: -0.4 },
  logoSub: { fontSize: 11, color: MUTED, marginTop: 1 },
  streakBadge: {
    display: 'flex', alignItems: 'center', gap: 6,
    background: CARD, padding: '8px 14px', borderRadius: 100,
    border: '1px solid #FB923C30',
  },
  streakBadgeNum: { fontSize: 14, fontWeight: 700, color: '#FB923C' },

  tabs: {
    display: 'flex', gap: 4, padding: '6px',
    margin: '8px 16px 16px', background: CARD, borderRadius: 14,
  },
  tab: {
    flex: 1, background: 'transparent', color: MUTED, border: 'none',
    padding: '10px 4px', borderRadius: 10,
    fontFamily: FONT, fontSize: 12, fontWeight: 600,
    display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4,
  },
  tabActive: {
    background: CARD2, color: TEXT,
    boxShadow: '0 2px 8px rgba(0,0,0,0.2)',
  },
  main: { padding: '0 16px' },

  feedHeader: { marginBottom: 16, marginTop: 4 },
  sectionTitle: { fontSize: 22, fontWeight: 800, letterSpacing: -0.5 },
  sectionSub: { fontSize: 13, color: MUTED, marginTop: 2 },

  emptyState: {
    background: CARD, borderRadius: 18, padding: '40px 24px',
    border: '1px solid #FFFFFF08', textAlign: 'center',
  },
  emptyTitle: { fontSize: 20, fontWeight: 800, letterSpacing: -0.4 },
  emptySub: { fontSize: 14, color: MUTED, marginTop: 4 },

  feedList: { display: 'flex', flexDirection: 'column', gap: 12 },
  post: {
    background: CARD, borderRadius: 18, padding: 18,
    border: '1px solid #FFFFFF08',
  },
  postHead: { display: 'flex', alignItems: 'center', gap: 12 },
  avatar: {
    width: 44, height: 44, borderRadius: 14,
    display: 'flex', alignItems: 'center', justifyContent: 'center',
    fontSize: 24, flexShrink: 0,
  },
  postNameRow: { display: 'flex', alignItems: 'baseline', gap: 6 },
  postName: { fontSize: 15, fontWeight: 700 },
  postTime: { fontSize: 12, color: MUTED },
  postMeta: { display: 'flex', alignItems: 'center', gap: 6, marginTop: 4 },
  methodChip: {
    display: 'inline-flex', alignItems: 'center', gap: 4,
    padding: '3px 8px', borderRadius: 100,
    fontSize: 11, fontWeight: 600,
  },
  repBlock: {
    display: 'flex', alignItems: 'baseline', gap: 8,
    marginTop: 14, marginBottom: 4,
  },
  repNum: { fontSize: 44, fontWeight: 800, color: ACCENT, lineHeight: 1, letterSpacing: -1.5 },
  repLabel: { fontSize: 14, color: MUTED, fontWeight: 500 },
  postNote: { fontSize: 14, color: '#CBD5E1', marginTop: 8, lineHeight: 1.4 },
  reactionRow: {
    display: 'flex', alignItems: 'center', gap: 6,
    marginTop: 14, flexWrap: 'wrap',
  },
  reactionPill: {
    display: 'inline-flex', alignItems: 'center', gap: 5,
    padding: '6px 11px', borderRadius: 100,
    fontFamily: FONT, color: TEXT,
  },
  reactionCount: { fontSize: 12, color: MUTED, fontWeight: 600 },
  reactionAdd: {
    background: 'transparent', border: '1px solid #FFFFFF12',
    padding: '6px 10px', borderRadius: 100, fontSize: 14, opacity: 0.5,
  },

  todayWrap: { display: 'flex', flexDirection: 'column', gap: 14 },
  ringCard: {
    background: CARD, borderRadius: 22, padding: '20px 18px 18px',
    border: '1px solid #FFFFFF08',
  },
  ringHead: { display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' },
  ringLabel: { fontSize: 13, color: MUTED, fontWeight: 600 },
  ringTimer: { fontSize: 13, color: '#FBBF24', fontWeight: 600, marginTop: 4 },
  ringWrap: {
    position: 'relative', display: 'flex',
    alignItems: 'center', justifyContent: 'center', margin: '12px 0',
  },
  ringCenter: { position: 'absolute', textAlign: 'center' },
  ringNum: { fontSize: 56, fontWeight: 800, lineHeight: 1, letterSpacing: -2, color: TEXT },
  ringDenom: { fontSize: 14, color: MUTED, marginTop: 4, fontWeight: 500 },
  ringPct: {
    fontSize: 12, color: ACCENT, fontWeight: 700,
    marginTop: 6, padding: '2px 10px', borderRadius: 100,
    background: '#A3E63520', display: 'inline-block',
  },
  doneBanner: {
    background: '#A3E63520', color: ACCENT,
    padding: '12px', borderRadius: 12,
    fontSize: 14, fontWeight: 700,
    display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
  },
  remainingBanner: {
    display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
    padding: '12px', borderRadius: 12, background: CARD2,
  },
  remainingNum: { fontSize: 18, fontWeight: 800, color: ACCENT },
  remainingLabel: { fontSize: 13, color: MUTED },

  streakCard: {
    background: CARD, borderRadius: 18, padding: '16px 18px',
    display: 'flex', alignItems: 'center', justifyContent: 'space-between',
    border: '1px solid #FFFFFF08',
  },
  streakLeft: { display: 'flex', alignItems: 'center', gap: 14 },
  streakFire: { fontSize: 32 },
  streakNum: { fontSize: 17, fontWeight: 800, letterSpacing: -0.3 },
  streakSub: { fontSize: 12, color: MUTED, marginTop: 2 },
  streakDots: { display: 'flex', gap: 5 },
  streakDot: { width: 10, height: 10, borderRadius: '50%' },

  statsRow: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 },
  statCard: {
    background: CARD, borderRadius: 16, padding: '14px 16px',
    border: '1px solid #FFFFFF08',
  },
  statNum: { fontSize: 22, fontWeight: 800, marginTop: 8, letterSpacing: -0.5 },
  statLabel: { fontSize: 12, color: MUTED, marginTop: 2 },

  boardWrap: {},
  podium: {
    display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8,
    alignItems: 'flex-end', marginBottom: 18,
  },
  podiumCol: { display: 'flex', flexDirection: 'column', alignItems: 'center' },
  podiumAvatar: { width: 52, height: 52, borderRadius: 16, fontSize: 28 },
  podiumName: { fontSize: 13, fontWeight: 700, marginBottom: 2, textAlign: 'center' },
  podiumTotal: { fontSize: 18, fontWeight: 800, color: ACCENT, marginBottom: 8, letterSpacing: -0.5 },
  podiumBlock: {
    width: '100%', borderRadius: '12px 12px 0 0',
    display: 'flex', flexDirection: 'column',
    alignItems: 'center', justifyContent: 'flex-start',
    padding: '12px 0', gap: 4,
  },
  podiumMedal: { fontSize: 24 },
  podiumRank: { fontSize: 11, fontWeight: 700, color: MUTED },

  restList: { display: 'flex', flexDirection: 'column', gap: 8 },
  rankRow: {
    display: 'flex', alignItems: 'center', gap: 12,
    padding: '12px 14px', background: CARD,
    borderRadius: 14, border: '1px solid #FFFFFF08',
  },
  rankNum: { width: 24, fontSize: 14, fontWeight: 700, color: MUTED, textAlign: 'center' },
  rankName: { fontSize: 14, fontWeight: 700, display: 'flex', alignItems: 'center' },
  youTag: {
    fontSize: 10, background: ACCENT, color: '#0F1014',
    padding: '2px 7px', marginLeft: 8, fontWeight: 700, borderRadius: 100,
  },
  rankMeta: { fontSize: 12, color: MUTED, marginTop: 2 },
  rankTotal: { fontSize: 18, fontWeight: 800, color: ACCENT, letterSpacing: -0.5 },

  goalWrap: {},
  goalHero: {
    background: 'linear-gradient(135deg, #1F2128 0%, #181A20 100%)',
    borderRadius: 22, padding: '24px 20px',
    border: '1px solid #FFFFFF08', textAlign: 'center', marginBottom: 20,
  },
  goalEmoji: { fontSize: 40, marginBottom: 8 },
  goalNumRow: { display: 'flex', alignItems: 'baseline', justifyContent: 'center', gap: 6 },
  goalCurrent: { fontSize: 52, fontWeight: 800, color: ACCENT, letterSpacing: -2, lineHeight: 1 },
  goalSlash: { fontSize: 32, color: '#3F4150', fontWeight: 700 },
  goalTarget: { fontSize: 28, color: MUTED, fontWeight: 700 },
  goalSub: { fontSize: 13, color: MUTED, marginTop: 6, fontWeight: 500 },
  goalBar: {
    height: 14, background: '#0F1014', borderRadius: 100,
    marginTop: 18, overflow: 'hidden', position: 'relative',
  },
  goalFill: {
    height: '100%', borderRadius: 100,
    background: 'linear-gradient(90deg, #A3E635 0%, #65D3A7 100%)',
    transition: 'width 1s cubic-bezier(.2,.8,.2,1)',
    position: 'relative', overflow: 'hidden',
  },
  goalShine: {
    position: 'absolute', inset: 0,
    background: 'linear-gradient(90deg, transparent, rgba(255,255,255,0.3), transparent)',
    width: '40%', animation: 'shine 2.5s ease-in-out infinite',
  },
  goalPct: { fontSize: 13, color: ACCENT, fontWeight: 700, marginTop: 10 },
  goalRemaining: {
    marginTop: 16, padding: '12px',
    background: '#A3E63515', borderRadius: 12,
    display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
  },
  goalRemainingNum: { fontSize: 18, fontWeight: 800, color: ACCENT },
  goalRemainingLabel: { fontSize: 13, color: TEXT, fontWeight: 500 },

  contributors: {},
  contribHead: { fontSize: 14, fontWeight: 700, marginBottom: 10, color: MUTED },
  contribRow: { display: 'flex', alignItems: 'center', gap: 12, padding: '10px 0' },
  contribTopRow: { display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 6 },
  contribName: { fontSize: 14, fontWeight: 700 },
  contribNum: { fontSize: 15, fontWeight: 800, color: TEXT, letterSpacing: -0.3 },
  contribBar: { height: 6, background: CARD2, borderRadius: 100, overflow: 'hidden' },
  contribFill: { height: '100%', borderRadius: 100, transition: 'width 0.8s ease' },

  fab: {
    position: 'fixed', bottom: 28, left: '50%', transform: 'translateX(-50%)',
    width: 60, height: 60, borderRadius: 20,
    background: ACCENT, color: '#0F1014', border: 'none',
    boxShadow: '0 10px 30px rgba(163,230,53,0.4), 0 4px 12px rgba(0,0,0,0.4)',
    display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 50,
  },

  modalBg: {
    position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)',
    backdropFilter: 'blur(8px)',
    display: 'flex', alignItems: 'flex-end', justifyContent: 'center', zIndex: 100,
  },
  modal: {
    background: CARD, width: '100%', maxWidth: 480, maxHeight: '92vh',
    borderRadius: '24px 24px 0 0', padding: '12px 20px 28px',
    position: 'relative', overflowY: 'auto',
  },
  modalHandle: { width: 40, height: 4, background: '#3F4150', borderRadius: 100, margin: '0 auto 18px' },
  modalClose: {
    position: 'absolute', top: 16, right: 16,
    background: CARD2, color: TEXT, border: 'none',
    width: 34, height: 34, borderRadius: 100,
    display: 'flex', alignItems: 'center', justifyContent: 'center',
  },
  modalChoose: { display: 'flex', flexDirection: 'column', gap: 12 },
  modalTitle: { fontSize: 26, fontWeight: 800, letterSpacing: -0.6 },
  modalSub: { fontSize: 14, color: MUTED, marginBottom: 12, marginTop: 2 },

  inviteCodeBox: {
    background: 'linear-gradient(135deg, #1F2128 0%, #181A20 100%)',
    borderRadius: 18, padding: '24px',
    border: `2px solid ${ACCENT}40`, textAlign: 'center',
    marginTop: 8, cursor: 'pointer',
  },
  inviteCodeText: {
    fontFamily: 'monospace', fontSize: 44, fontWeight: 800,
    color: ACCENT, letterSpacing: 6,
  },
  inviteCodeHint: { fontSize: 12, color: MUTED, marginTop: 8, fontWeight: 600 },
  leaveBtn: {
    background: 'transparent', color: '#F87171',
    border: '1px solid #F4717140', padding: '10px',
    borderRadius: 12, marginTop: 16,
    fontFamily: FONT, fontSize: 13, fontWeight: 600,
    display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6,
  },

  choiceBtn: {
    display: 'flex', alignItems: 'center', gap: 14,
    padding: '16px', borderRadius: 16, border: 'none', fontFamily: FONT,
  },
  choicePrimary: {
    background: ACCENT, color: '#0F1014',
    boxShadow: '0 4px 14px rgba(163,230,53,0.25)',
  },
  choiceSecondary: { background: CARD2, color: TEXT, border: '1px solid #FFFFFF10' },
  choiceIconWrap: {
    width: 44, height: 44, borderRadius: 12, background: '#0F101430',
    display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
  },
  choiceTitle: { fontSize: 16, fontWeight: 800, letterSpacing: -0.3 },
  choiceSub: { fontSize: 12, opacity: 0.7, fontWeight: 500, marginTop: 2 },
  modalNote: {
    fontSize: 12, color: MUTED, textAlign: 'center',
    marginTop: 8, lineHeight: 1.5, padding: '0 8px',
  },

  cameraView: { display: 'flex', flexDirection: 'column', gap: 12 },
  cameraTitle: { fontSize: 24, fontWeight: 800, letterSpacing: -0.5 },
  cameraSub: { fontSize: 13, color: MUTED, marginTop: 2, marginBottom: 4 },
  videoBox: {
    position: 'relative', background: '#000',
    borderRadius: 18, aspectRatio: '4/3', overflow: 'hidden',
    border: '1px solid #FFFFFF10',
  },
  video: { width: '100%', height: '100%', objectFit: 'cover', transform: 'scaleX(-1)' },
  canvas: { position: 'absolute', inset: 0, width: '100%', height: '100%', transform: 'scaleX(-1)' },
  videoOverlay: {
    position: 'absolute', inset: 0,
    display: 'flex', flexDirection: 'column',
    alignItems: 'center', justifyContent: 'center', gap: 12,
    background: 'rgba(15,16,20,0.85)',
    fontSize: 14, fontWeight: 600, color: TEXT, textAlign: 'center', padding: 20,
  },
  spinner: {
    width: 28, height: 28, border: '3px solid #FFFFFF20',
    borderTopColor: ACCENT, borderRadius: '50%',
    animation: 'spin 0.8s linear infinite',
  },
  repCounter: {
    position: 'absolute', top: 12, right: 12,
    background: 'rgba(15,16,20,0.85)', border: '1px solid #A3E63540',
    backdropFilter: 'blur(8px)', padding: '8px 16px', borderRadius: 12, textAlign: 'center',
  },
  repCounterNum: { fontSize: 32, fontWeight: 800, color: ACCENT, lineHeight: 1, letterSpacing: -1 },
  repCounterLabel: { fontSize: 10, color: MUTED, fontWeight: 600, marginTop: 2 },

  noteInput: {
    background: CARD2, border: '1px solid #FFFFFF10', color: TEXT,
    padding: '14px 16px', borderRadius: 12, fontFamily: FONT, fontSize: 14,
  },
  bigInput: {
    background: CARD2, border: '2px solid #FFFFFF10', color: ACCENT,
    padding: '24px', borderRadius: 16,
    fontFamily: FONT, fontSize: 56, fontWeight: 800,
    textAlign: 'center', width: '100%', letterSpacing: -2,
  },
  submitBtn: {
    background: ACCENT, color: '#0F1014', border: 'none',
    padding: '16px', borderRadius: 14,
    fontFamily: FONT, fontSize: 15, fontWeight: 800,
    boxShadow: '0 4px 14px rgba(163,230,53,0.25)',
  },
  tipBox: {
    fontSize: 12, color: MUTED, padding: '12px',
    background: CARD2, borderRadius: 12,
    textAlign: 'center', lineHeight: 1.5,
  },
  manualView: { display: 'flex', flexDirection: 'column', gap: 14 },

  confettiWrap: {
    position: 'fixed', inset: 0, display: 'flex',
    alignItems: 'center', justifyContent: 'center',
    pointerEvents: 'none', zIndex: 200,
  },
  confettiCard: {
    background: CARD, padding: '28px 36px', borderRadius: 24,
    border: `2px solid ${ACCENT}`,
    boxShadow: '0 20px 60px rgba(163,230,53,0.4)', textAlign: 'center',
  },
  confettiNum: { fontSize: 44, fontWeight: 800, color: ACCENT, letterSpacing: -1.5, marginTop: 4 },
  confettiLabel: { fontSize: 14, color: MUTED, fontWeight: 600 },
};
export default PushupApp;
