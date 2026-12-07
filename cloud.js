// Phase 4a: online account, friends and workout backup (Supabase).
// Everything here is optional: with no config (or no internet) the app keeps working offline.

const cloud = {
  client: null, session: null, profile: null,
  friends: [], incoming: [], outgoing: [],
  mode: 'signup', email: '', busy: false, lastSync: null, ready: false,
  feed: [], feedLoaded: false, feedError: '', people: {}
};

const cloudConfigured = () => !!(typeof SUPABASE_URL !== 'undefined' && SUPABASE_URL && SUPABASE_ANON_KEY);
const cloudAvailable = () => cloudConfigured() && !!window.supabase;
const myId = () => cloud.session?.user?.id;

async function cloudInit() {
  if (!cloudAvailable()) { cloud.ready = true; return; }
  cloud.client = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { persistSession: true, autoRefreshToken: true } });
  const { data } = await cloud.client.auth.getSession();
  cloud.session = data.session;
  cloud.client.auth.onAuthStateChange((_event, session) => { cloud.session = session; });
  if (cloud.session) await cloudAfterSignIn().catch(() => {});
  cloud.ready = true;
}

// ----- Email + password (no emails are sent, so no email service is needed) -----
async function cloudSignUp(email, password) {
  const { data, error } = await cloud.client.auth.signUp({ email, password });
  if (error) throw error;
  if (!data.session) throw new Error('Account created, but the database still requires email confirmation. Turn off "Confirm email" in Supabase (Authentication → Sign In / Providers → Email).');
  cloud.session = data.session;
  await cloudAfterSignIn();
}
async function cloudSignIn(email, password) {
  const { data, error } = await cloud.client.auth.signInWithPassword({ email, password });
  if (error) throw error;
  cloud.session = data.session;
  await cloudAfterSignIn();
}
async function cloudChangePassword(password) {
  const { error } = await cloud.client.auth.updateUser({ password });
  if (error) throw error;
}
async function cloudSignOut() {
  await cloud.client.auth.signOut();
  Object.assign(cloud, { session: null, profile: null, friends: [], incoming: [], outgoing: [], lastSync: null, feed: [], feedLoaded: false, feedError: '', people: {} });
}
async function cloudAfterSignIn() {
  await loadProfile();
  if (cloud.profile) {
    await Promise.all([loadFriends(), syncWorkouts()]);
    await loadFeed().catch(() => {});
  }
}

// ----- Profile -----
async function loadProfile() {
  const { data, error } = await cloud.client.from('profiles').select('*').eq('id', myId()).maybeSingle();
  if (error) throw error;
  cloud.profile = data;
}
async function saveProfile(username, displayName) {
  username = username.trim().toLowerCase();
  if (!/^[a-z0-9_]{3,20}$/.test(username)) throw new Error('Usernames are 3–20 characters: letters, numbers and _ only.');
  if (!displayName.trim()) throw new Error('Add a display name.');
  const row = { id: myId(), username, display_name: displayName.trim().slice(0, 30) };
  const { data, error } = await cloud.client.from('profiles').upsert(row).select().single();
  if (error) throw (error.code === '23505' ? new Error(`@${username} is taken. Try another.`) : error);
  cloud.profile = data;
  if (!state.name) { state.name = data.display_name; save(); }
  await Promise.all([loadFriends(), syncWorkouts()]);
}

// ----- Friends -----
async function loadFriends() {
  const me = myId();
  const { data: rows, error } = await cloud.client.from('friendships').select('*');
  if (error) throw error;
  const otherIds = [...new Set(rows.map((r) => (r.requester === me ? r.addressee : r.requester)))];
  let people = {};
  if (otherIds.length) {
    const { data: profs, error: e2 } = await cloud.client.from('profiles').select('id, username, display_name').in('id', otherIds);
    if (e2) throw e2;
    people = Object.fromEntries(profs.map((p) => [p.id, p]));
  }
  const withPerson = (r) => ({ ...r, person: people[r.requester === me ? r.addressee : r.requester] || { username: '?', display_name: 'Unknown' } });
  cloud.friends = rows.filter((r) => r.status === 'accepted').map(withPerson);
  cloud.incoming = rows.filter((r) => r.status === 'pending' && r.addressee === me).map(withPerson);
  cloud.outgoing = rows.filter((r) => r.status === 'pending' && r.requester === me).map(withPerson);
}
async function sendFriendRequest(username) {
  username = username.trim().toLowerCase().replace(/^@/, '');
  if (!username) throw new Error('Type their username.');
  const { data: them, error } = await cloud.client.from('profiles').select('id, username').eq('username', username).maybeSingle();
  if (error) throw error;
  if (!them) throw new Error(`No one with the username @${username}.`);
  if (them.id === myId()) throw new Error("That's you 😄");
  const existing = [...cloud.friends, ...cloud.incoming, ...cloud.outgoing].find((r) => r.person.username === username);
  if (existing?.status === 'accepted') throw new Error(`You're already rivals with @${username}.`);
  if (existing && cloud.incoming.includes(existing)) return acceptFriend(existing.id); // they already asked you
  if (existing) throw new Error(`Request to @${username} is already sent.`);
  const { error: e2 } = await cloud.client.from('friendships').insert({ requester: myId(), addressee: them.id });
  if (e2) throw e2;
  await loadFriends();
}
async function acceptFriend(id) {
  const { error } = await cloud.client.from('friendships').update({ status: 'accepted' }).eq('id', id);
  if (error) throw error;
  await loadFriends();
}
async function removeFriend(id) {
  const { error } = await cloud.client.from('friendships').delete().eq('id', id);
  if (error) throw error;
  await loadFriends();
}

// ----- Flexes, challenge flags and votes (Phase 4b) -----
const FLAG_HOURS = 48;

// Loads the last 30 days of flexes from you and your rivals, with any flags and votes
async function loadFeed() {
  if (!cloud.profile) return;
  const since = new Date(Date.now() - 30 * 86400000).toISOString();
  const { data: flexes, error } = await cloud.client.from('flexes').select('*').gte('created_at', since).order('created_at', { ascending: false }).limit(60);
  if (error) { cloud.feedError = /flexes/.test(error.message) ? 'setup' : error.message; throw error; }
  cloud.feedError = '';
  const ids = flexes.map((f) => f.id);
  let flags = [], votes = [];
  if (ids.length) {
    const [a, b] = await Promise.all([
      cloud.client.from('flex_flags').select('*').in('flex_id', ids),
      cloud.client.from('flex_votes').select('*').in('flex_id', ids)
    ]);
    if (a.error) throw a.error;
    if (b.error) throw b.error;
    flags = a.data; votes = b.data;
  }
  // Names for everyone involved (posters, flaggers and voters may include rivals of rivals)
  cloud.people[cloud.profile.id] = cloud.profile;
  cloud.friends.forEach((r) => { cloud.people[r.person.id || (r.requester === myId() ? r.addressee : r.requester)] = r.person; });
  const need = [...new Set([...flexes.map((f) => f.user_id), ...flags.map((f) => f.flagger), ...votes.map((v) => v.voter)])].filter((id) => !cloud.people[id]);
  if (need.length) {
    const { data: profs } = await cloud.client.from('profiles').select('id, username, display_name').in('id', need);
    (profs || []).forEach((p) => { cloud.people[p.id] = p; });
  }
  cloud.feed = flexes.map((f) => ({
    ...f,
    flag: flags.find((g) => g.flex_id === f.id) || null,
    votes: votes.filter((v) => v.flex_id === f.id)
  }));
  cloud.feedLoaded = true;
}

async function postFlex(f) {
  const { error } = await cloud.client.from('flexes').insert(f);
  if (error) throw error;
  await loadFeed();
}
async function deleteFlex(id) {
  const { error } = await cloud.client.from('flexes').delete().eq('id', id);
  if (error) throw error;
  await loadFeed();
}
// Throwing the flag also counts as your "cap" vote
async function flagFlex(id) {
  const { error } = await cloud.client.from('flex_flags').insert({ flex_id: id });
  if (error) throw (error.code === '23505' ? new Error('Someone already threw the flag on this one. Go vote.') : error);
  const { error: e2 } = await cloud.client.from('flex_votes').insert({ flex_id: id, legit: false });
  if (e2) throw e2;
  await loadFeed();
}
async function voteFlex(id, legit) {
  const mine = cloud.feed.find((f) => f.id === id)?.votes.find((v) => v.voter === myId());
  const { error } = mine
    ? await cloud.client.from('flex_votes').update({ legit }).eq('flex_id', id).eq('voter', myId())
    : await cloud.client.from('flex_votes').insert({ flex_id: id, legit });
  if (error) throw error;
  await loadFeed();
}

// Where a challenge stands: open (with hours left) or decided. Ties go to the lifter.
function flagStatus(f) {
  if (!f.flag) return null;
  const legit = f.votes.filter((v) => v.legit).length, cap = f.votes.length - legit;
  const msLeft = new Date(f.flag.created_at).getTime() + FLAG_HOURS * 3600000 - Date.now();
  return { legit, cap, open: msLeft > 0, hoursLeft: Math.max(1, Math.ceil(msLeft / 3600000)), verdict: cap > legit ? 'cap' : 'legit' };
}

// ----- Workout backup / sync between devices -----
async function syncWorkouts() {
  const me = myId();
  if (!me || !cloud.profile) return;
  const db = cloud.client.from('workouts');

  // 1. Deletions made on this device
  if (state.deletedIds?.length) {
    const { error } = await cloud.client.from('workouts').delete().eq('user_id', me).in('id', state.deletedIds);
    if (error) throw error;
    state.deletedIds = [];
  }

  // 2. What's already backed up
  const { data: remote, error } = await db.select('id, data').eq('user_id', me);
  if (error) throw error;
  const remoteIds = new Set(remote.map((r) => r.id));

  // 3. Upload workouts this device has that the cloud doesn't.
  //    Never mix two people's workouts: if this device already synced with a different account, stop here.
  if (state.cloudUser && state.cloudUser !== me) {
    throw new Error("This device's workouts belong to a different account, so they weren't synced. Sign in with that account, or delete this device's data in Settings first.");
  }
  const missing = state.workouts.filter((w) => !remoteIds.has(w.id))
    .map((w) => ({ user_id: me, id: w.id, start_at: new Date(w.start).toISOString(), data: w }));
  for (let i = 0; i < missing.length; i += 200) {
    const { error: e2 } = await cloud.client.from('workouts').upsert(missing.slice(i, i + 200));
    if (e2) throw e2;
  }

  // 4. Download workouts from other devices
  const localIds = new Set(state.workouts.map((w) => w.id));
  const fromCloud = remote.filter((r) => !localIds.has(r.id)).map((r) => r.data);
  if (fromCloud.length) state.workouts = state.workouts.concat(fromCloud).sort((a, b) => a.start - b.start);

  state.cloudUser = me;
  save();
  cloud.lastSync = Date.now();
}
