'use client';

import { useEffect, useMemo, useState } from 'react';
import { demoGroups, demoLocations } from '../lib/demoData';
import { isSupabaseConfigured, supabase } from '../lib/supabaseClient';

const locationTables = [
  'countries',
  'states',
  'cities',
  'residential_areas',
  'office_areas',
  'residential_societies',
  'office_buildings',
];

const locationLabels = {
  countries: 'Country',
  states: 'State',
  cities: 'City',
  residential_areas: 'Residential area',
  office_areas: 'Office area',
  residential_societies: 'Residential society',
  office_buildings: 'Office building',
};

const blankFilters = {
  q: '',
  platform: '',
  group_kind: '',
  category: '',
  country_id: '',
  state_id: '',
  city_id: '',
  residential_area_id: '',
  office_area_id: '',
  residential_society_id: '',
  office_building_id: '',
};

const blankGroupForm = {
  title: '',
  platform: 'whatsapp',
  invite_url: '',
  description: '',
  rules: '',
  owner_display_name: '',
  group_kind: 'general',
  category: 'community',
  country_id: '',
  state_id: '',
  city_id: '',
  residential_area_id: '',
  office_area_id: '',
  residential_society_id: '',
  office_building_id: '',
};

const platformLabels = {
  whatsapp: 'WhatsApp',
  telegram: 'Telegram',
};

const kindLabels = {
  general: 'General',
  residential: 'Residential',
  office: 'Office',
  both: 'Residential + Office',
};

const categoryOptions = [
  { id: 'community', name: 'Community updates' },
  { id: 'buy_sell', name: 'Buy / Sell' },
  { id: 'rentals', name: 'Rentals / Real estate' },
  { id: 'jobs', name: 'Jobs / Referrals' },
  { id: 'commute', name: 'Commute / Carpool' },
  { id: 'events', name: 'Events' },
  { id: 'services', name: 'Services / Recommendations' },
  { id: 'emergency', name: 'Emergency / Safety' },
  { id: 'parents', name: 'Parents / Kids' },
  { id: 'pets', name: 'Pets' },
  { id: 'other', name: 'Other' },
];

const categoryLabels = Object.fromEntries(categoryOptions.map((item) => [item.id, item.name]));

function safeUuid() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID();
  return `id-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function slugify(value) {
  return String(value || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || safeUuid();
}

function normalizeUrl(url) {
  return String(url || '').trim();
}

function validateInviteUrl(platform, url) {
  try {
    const parsed = new URL(normalizeUrl(url));
    const host = parsed.hostname.replace(/^www\./, '').toLowerCase();
    if (platform === 'whatsapp') {
      return host === 'chat.whatsapp.com' || host === 'whatsapp.com' || host.endsWith('.whatsapp.com');
    }
    if (platform === 'telegram') {
      return host === 't.me' || host === 'telegram.me' || host === 'telegram.dog';
    }
    return false;
  } catch {
    return false;
  }
}

function getDemoStore(key, fallback) {
  const read = () => {
    if (typeof window === 'undefined') return fallback;
    const stored = window.localStorage.getItem(key);
    if (!stored) return fallback;
    try {
      const parsed = JSON.parse(stored);
      return Array.isArray(parsed) ? parsed : fallback;
    } catch {
      return fallback;
    }
  };
  const write = (rows) => {
    if (typeof window !== 'undefined') window.localStorage.setItem(key, JSON.stringify(rows));
  };
  return { read, write };
}

export default function HomePage() {
  const [booting, setBooting] = useState(true);
  const [session, setSession] = useState(null);
  const [profile, setProfile] = useState(null);
  const [locations, setLocations] = useState(demoLocations);
  const [groups, setGroups] = useState([]);
  const [reports, setReports] = useState([]);
  const [locationRequests, setLocationRequests] = useState([]);
  const [filters, setFilters] = useState(blankFilters);
  const [activeTab, setActiveTab] = useState('browse');
  const [sortBy, setSortBy] = useState('newest');
  const [toast, setToast] = useState(null);
  const [reportingGroup, setReportingGroup] = useState(null);
  const demoGroupsStore = getDemoStore('demoGroups', demoGroups);
  const demoReportsStore = getDemoStore('demoReports', []);
  const demoLocationRequestsStore = getDemoStore('demoLocationRequests', []);

  const isLoggedIn = Boolean(session?.user);
  const currentUserId = session?.user?.id;
  const currentPhone = session?.user?.phone || profile?.phone || session?.user?.user_metadata?.phone || 'Demo user';
  const isPortalAdmin = profile?.role === 'portal_admin';

  const maps = useMemo(() => {
    const output = {};
    locationTables.forEach((table) => {
      output[table] = Object.fromEntries((locations[table] || []).map((row) => [row.id, row.name]));
    });
    return output;
  }, [locations]);

  useEffect(() => {
    let authSubscription;

    async function boot() {
      setBooting(true);
      if (isSupabaseConfigured) {
        const { data } = await supabase.auth.getSession();
        setSession(data.session || null);
        authSubscription = supabase.auth.onAuthStateChange((_event, nextSession) => {
          setSession(nextSession);
          if (nextSession) loadAppData(nextSession);
        }).data.subscription;
        if (data.session) await loadAppData(data.session);
      } else {
        const savedUser = window.localStorage.getItem('demoUser');
        if (savedUser) {
          const user = JSON.parse(savedUser);
          setSession({ user });
          setProfile({ id: user.id, phone: user.phone, role: 'portal_admin' });
        }
        setLocations(demoLocations);
        setGroups(demoGroupsStore.read());
        setReports(demoReportsStore.read());
        setLocationRequests(demoLocationRequestsStore.read());
      }
      setBooting(false);
    }

    boot();
    return () => authSubscription?.unsubscribe?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!isLoggedIn || !isPortalAdmin) return;
    if (activeTab === 'reports') loadReports();
    if (activeTab === 'locations') loadLocationRequests();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab, isPortalAdmin, isLoggedIn]);

  async function loadAppData(activeSession = session) {
    if (!activeSession?.user) return;
    if (isSupabaseConfigured) {
      await Promise.all([loadLocations(), loadGroups(), loadProfile(activeSession.user.id)]);
    } else {
      setLocations(demoLocations);
      setGroups(demoGroupsStore.read());
      setReports(demoReportsStore.read());
      setLocationRequests(demoLocationRequestsStore.read());
    }
  }

  async function loadLocations() {
    if (!isSupabaseConfigured) {
      setLocations(demoLocations);
      return;
    }
    const results = await Promise.all(
      locationTables.map((table) => supabase.from(table).select('*').order('name', { ascending: true }))
    );
    const next = {};
    results.forEach((result, index) => {
      if (result.error) throw result.error;
      next[locationTables[index]] = result.data || [];
    });
    setLocations(next);
  }

  async function loadGroups() {
    if (!isSupabaseConfigured) {
      setGroups(demoGroupsStore.read());
      return;
    }
    const { data, error } = await supabase
      .from('group_links')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(1000);
    if (error) {
      showToast(error.message, 'error');
      return;
    }
    setGroups(data || []);
  }

  async function loadProfile(userId) {
    if (!isSupabaseConfigured) return;
    const { data, error } = await supabase.from('profiles').select('*').eq('id', userId).maybeSingle();
    if (!error) setProfile(data);
  }

  async function loadReports() {
    if (!isSupabaseConfigured) {
      setReports(demoReportsStore.read());
      return;
    }
    const { data, error } = await supabase
      .from('group_reports')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(500);
    if (error) return showToast(error.message, 'error');
    setReports(data || []);
  }

  async function loadLocationRequests() {
    if (!isSupabaseConfigured) {
      setLocationRequests(demoLocationRequestsStore.read());
      return;
    }
    const { data, error } = await supabase
      .from('location_requests')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(500);
    if (error) return showToast(error.message, 'error');
    setLocationRequests(data || []);
  }

  async function handleLogout() {
    if (isSupabaseConfigured) await supabase.auth.signOut();
    else window.localStorage.removeItem('demoUser');
    setSession(null);
    setProfile(null);
    setActiveTab('browse');
  }

  function showToast(text, type = 'success') {
    setToast({ type, text });
    window.setTimeout(() => setToast(null), 5000);
  }

  function updateGroupsLocally(nextGroups) {
    setGroups(nextGroups);
    if (!isSupabaseConfigured) demoGroupsStore.write(nextGroups);
  }

  function updateReportsLocally(nextReports) {
    setReports(nextReports);
    if (!isSupabaseConfigured) demoReportsStore.write(nextReports);
  }

  function updateLocationRequestsLocally(nextRequests) {
    setLocationRequests(nextRequests);
    if (!isSupabaseConfigured) demoLocationRequestsStore.write(nextRequests);
  }

  const approvedGroups = useMemo(() => {
    const rows = groups.filter((group) => group.status === 'approved' && matchesFilters(group, filters));
    return rows.sort((a, b) => {
      if (sortBy === 'popular') return (b.click_count || 0) - (a.click_count || 0);
      if (sortBy === 'az') return String(a.title).localeCompare(String(b.title));
      return new Date(b.created_at || 0) - new Date(a.created_at || 0);
    });
  }, [groups, filters, sortBy]);

  const myGroups = useMemo(
    () => groups.filter((group) => group.created_by === currentUserId),
    [groups, currentUserId]
  );

  const pendingGroups = useMemo(
    () => groups.filter((group) => group.status === 'pending'),
    [groups]
  );

  const openReports = useMemo(() => reports.filter((report) => report.status !== 'resolved'), [reports]);
  const openLocationRequests = useMemo(() => locationRequests.filter((request) => request.status !== 'completed' && request.status !== 'rejected'), [locationRequests]);

  const stats = useMemo(() => {
    const approvedAll = groups.filter((g) => g.status === 'approved');
    return {
      matches: approvedGroups.length,
      whatsapp: approvedGroups.filter((g) => g.platform === 'whatsapp').length,
      telegram: approvedGroups.filter((g) => g.platform === 'telegram').length,
      mine: myGroups.length,
      totalApproved: approvedAll.length,
      pending: pendingGroups.length,
      reports: openReports.length,
      locations: openLocationRequests.length,
    };
  }, [approvedGroups, groups, myGroups, pendingGroups, openReports, openLocationRequests]);

  if (booting) {
    return (
      <main className="app-shell">
        <Topbar />
        <div className="hero">
          <section className="hero-card"><p className="subtle">Loading your community directory…</p></section>
        </div>
      </main>
    );
  }

  return (
    <main className="app-shell">
      <Topbar phone={isLoggedIn ? currentPhone : null} onLogout={handleLogout} />
      {!isLoggedIn ? (
        <Landing
          onLogin={async (nextSession, nextProfile) => {
            setSession(nextSession);
            if (nextProfile) setProfile(nextProfile);
            if (isSupabaseConfigured) await loadAppData(nextSession);
            else {
              setLocations(demoLocations);
              setGroups(demoGroupsStore.read());
              setReports(demoReportsStore.read());
              setLocationRequests(demoLocationRequestsStore.read());
            }
          }}
        />
      ) : (
        <div className="dashboard">
          <aside className="panel sidebar">
            <div className="panel-title">
              <h3>Search filters</h3>
              <p className="subtle">Search broad or hyperlocal. Broader city/state groups still appear inside narrower searches.</p>
            </div>
            <div className="divider" />
            <FilterPanel filters={filters} setFilters={setFilters} locations={locations} />
            <div className="filter-actions">
              <button className="ghost-btn" onClick={() => setFilters(blankFilters)}>Clear</button>
              <button className="btn" onClick={() => loadGroups()}>Refresh</button>
            </div>
            {!isSupabaseConfigured && (
              <div className="demo-note">
                Demo mode is active. Use OTP <strong>123456</strong>. Configure Supabase for real SMS OTP and database storage.
              </div>
            )}
          </aside>

          <section className="main">
            <div className="panel">
              <div className="panel-header">
                <div className="panel-title">
                  <h3>Community group portal</h3>
                  <p className="subtle">Discover groups, submit links, moderate quality, manage master locations and track reports.</p>
                </div>
                <div className="tabs">
                  <button className={`tab ${activeTab === 'browse' ? 'active' : ''}`} onClick={() => setActiveTab('browse')}>Browse</button>
                  <button className={`tab ${activeTab === 'add' ? 'active' : ''}`} onClick={() => setActiveTab('add')}>Add group</button>
                  <button className={`tab ${activeTab === 'mine' ? 'active' : ''}`} onClick={() => setActiveTab('mine')}>My submissions</button>
                  {isPortalAdmin && <button className={`tab ${activeTab === 'moderate' ? 'active' : ''}`} onClick={() => setActiveTab('moderate')}>Moderation {stats.pending ? `(${stats.pending})` : ''}</button>}
                  {isPortalAdmin && <button className={`tab ${activeTab === 'reports' ? 'active' : ''}`} onClick={() => setActiveTab('reports')}>Reports {stats.reports ? `(${stats.reports})` : ''}</button>}
                  {isPortalAdmin && <button className={`tab ${activeTab === 'locations' ? 'active' : ''}`} onClick={() => setActiveTab('locations')}>Locations {stats.locations ? `(${stats.locations})` : ''}</button>}
                </div>
              </div>
              {toast && <div className={`toast ${toast.type}`}>{toast.text}</div>}
              <div className="stats">
                <div className="stat"><strong>{stats.matches}</strong><span>matching groups</span></div>
                <div className="stat"><strong>{stats.whatsapp}</strong><span>WhatsApp matches</span></div>
                <div className="stat"><strong>{stats.telegram}</strong><span>Telegram matches</span></div>
                <div className="stat"><strong>{stats.mine}</strong><span>submitted by you</span></div>
              </div>
            </div>

            {activeTab === 'browse' && (
              <BrowseGroups
                groups={approvedGroups}
                maps={maps}
                totalApproved={stats.totalApproved}
                sortBy={sortBy}
                setSortBy={setSortBy}
                onReport={setReportingGroup}
              />
            )}

            {activeTab === 'add' && (
              <AddGroup
                locations={locations}
                onRequestLocation={async (payload) => {
                  if (!payload.requested_name.trim()) return showToast('Tell us the missing place name.', 'error');
                  const requestPayload = {
                    ...payload,
                    requested_name: payload.requested_name.trim(),
                    details: payload.details.trim(),
                    requested_by: currentUserId,
                    requester_phone: currentPhone,
                    status: 'open',
                  };
                  if (isSupabaseConfigured) {
                    const { error } = await supabase.from('location_requests').insert(requestPayload);
                    if (error) return showToast(error.message, 'error');
                    showToast('Location request sent to admins.');
                  } else {
                    const row = { ...requestPayload, id: safeUuid(), created_at: new Date().toISOString() };
                    updateLocationRequestsLocally([row, ...locationRequests]);
                    showToast('Demo location request created. Admin can see it in Locations.');
                  }
                }}
                onSubmit={async (form) => {
                  if (!form.country_id) return showToast('Please choose at least a country for the group.', 'error');
                  if (!form.title.trim()) return showToast('Please enter a group name.', 'error');
                  if (!validateInviteUrl(form.platform, form.invite_url)) return showToast(`Please enter a valid ${platformLabels[form.platform]} invite link.`, 'error');
                  const duplicate = groups.find((group) => normalizeUrl(group.invite_url).toLowerCase() === normalizeUrl(form.invite_url).toLowerCase());
                  if (duplicate) return showToast('This invite link already exists in the directory.', 'error');

                  const payload = {
                    ...form,
                    title: form.title.trim(),
                    invite_url: normalizeUrl(form.invite_url),
                    description: form.description.trim(),
                    rules: form.rules.trim(),
                    owner_display_name: form.owner_display_name.trim(),
                    country_id: form.country_id || null,
                    state_id: form.state_id || null,
                    city_id: form.city_id || null,
                    residential_area_id: form.residential_area_id || null,
                    office_area_id: form.office_area_id || null,
                    residential_society_id: form.residential_society_id || null,
                    office_building_id: form.office_building_id || null,
                    created_by: currentUserId,
                    created_by_phone: currentPhone,
                    status: 'pending',
                  };

                  if (isSupabaseConfigured) {
                    const { data, error } = await supabase.from('group_links').insert(payload).select('*').single();
                    if (error) return showToast(error.message, 'error');
                    setGroups((existing) => [data, ...existing]);
                    showToast('Group submitted. It will appear publicly after approval.');
                  } else {
                    const newGroup = {
                      ...payload,
                      id: safeUuid(),
                      status: 'approved',
                      click_count: 0,
                      report_count: 0,
                      created_at: new Date().toISOString(),
                    };
                    updateGroupsLocally([newGroup, ...groups]);
                    showToast('Demo group added and visible immediately. Production submissions require approval.');
                  }
                  setActiveTab('mine');
                }}
              />
            )}

            {activeTab === 'mine' && (
              <MySubmissions
                groups={myGroups}
                maps={maps}
                onDelete={async (groupId) => {
                  if (!window.confirm('Delete this submission? Approved public groups should be rejected by admin instead.')) return;
                  if (isSupabaseConfigured) {
                    const { error } = await supabase.from('group_links').delete().eq('id', groupId);
                    if (error) return showToast(error.message, 'error');
                  }
                  updateGroupsLocally(groups.filter((group) => group.id !== groupId));
                  showToast('Submission deleted.');
                }}
              />
            )}

            {activeTab === 'moderate' && isPortalAdmin && (
              <Moderation
                groups={pendingGroups}
                maps={maps}
                onDecision={async (groupId, status) => {
                  const moderationNote = window.prompt(status === 'approved' ? 'Approval note, optional' : 'Reason for rejection, recommended') || '';
                  const patch = { status, moderation_note: moderationNote };
                  if (isSupabaseConfigured) {
                    patch.reviewed_at = new Date().toISOString();
                    patch.reviewed_by = currentUserId;
                    const { data, error } = await supabase.from('group_links').update(patch).eq('id', groupId).select('*').single();
                    if (error) return showToast(error.message, 'error');
                    setGroups((existing) => existing.map((group) => (group.id === groupId ? data : group)));
                  } else {
                    updateGroupsLocally(groups.map((group) => (group.id === groupId ? { ...group, ...patch, reviewed_at: new Date().toISOString(), reviewed_by: currentUserId } : group)));
                  }
                  showToast(`Group ${status}.`);
                }}
              />
            )}

            {activeTab === 'reports' && isPortalAdmin && (
              <ReportsPanel
                reports={reports}
                groups={groups}
                maps={maps}
                onResolve={async (reportId, groupId, action) => {
                  const adminNote = window.prompt('Admin note, optional') || '';
                  if (isSupabaseConfigured) {
                    const reportPatch = { status: 'resolved', admin_note: adminNote, resolved_at: new Date().toISOString(), resolved_by: currentUserId };
                    const { data, error } = await supabase.from('group_reports').update(reportPatch).eq('id', reportId).select('*').single();
                    if (error) return showToast(error.message, 'error');
                    setReports((existing) => existing.map((report) => (report.id === reportId ? data : report)));
                    if (action === 'reject-group') {
                      const { data: updatedGroup, error: groupError } = await supabase.from('group_links').update({ status: 'rejected', moderation_note: `Rejected after report: ${adminNote}` }).eq('id', groupId).select('*').single();
                      if (groupError) return showToast(groupError.message, 'error');
                      setGroups((existing) => existing.map((group) => (group.id === groupId ? updatedGroup : group)));
                    }
                  } else {
                    updateReportsLocally(reports.map((report) => (report.id === reportId ? { ...report, status: 'resolved', admin_note: adminNote } : report)));
                    if (action === 'reject-group') updateGroupsLocally(groups.map((group) => (group.id === groupId ? { ...group, status: 'rejected', moderation_note: adminNote } : group)));
                  }
                  showToast('Report resolved.');
                }}
              />
            )}

            {activeTab === 'locations' && isPortalAdmin && (
              <LocationsAdmin
                locations={locations}
                locationRequests={locationRequests}
                onAddLocation={async (table, payload) => {
                  if (!payload.name?.trim()) return showToast('Name is required.', 'error');
                  if (table === 'countries' && !payload.code?.trim()) return showToast('Country code is required.', 'error');
                  if (isSupabaseConfigured) {
                    const { error } = await supabase.from(table).insert(payload);
                    if (error) return showToast(error.message, 'error');
                    await loadLocations();
                  } else {
                    const row = { ...payload, id: `demo-${table}-${slugify(payload.name)}`, name: payload.name.trim(), created_at: new Date().toISOString() };
                    setLocations((prev) => ({ ...prev, [table]: [...(prev[table] || []), row].sort((a, b) => a.name.localeCompare(b.name)) }));
                  }
                  showToast(`${locationLabels[table]} added.`);
                }}
                onRequestDecision={async (requestId, status) => {
                  const adminNote = window.prompt(status === 'completed' ? 'Completion note, optional' : 'Reason, optional') || '';
                  if (isSupabaseConfigured) {
                    const { data, error } = await supabase.from('location_requests').update({ status, admin_note: adminNote }).eq('id', requestId).select('*').single();
                    if (error) return showToast(error.message, 'error');
                    setLocationRequests((existing) => existing.map((request) => (request.id === requestId ? data : request)));
                  } else {
                    updateLocationRequestsLocally(locationRequests.map((request) => (request.id === requestId ? { ...request, status, admin_note: adminNote } : request)));
                  }
                  showToast(`Location request ${status}.`);
                }}
              />
            )}
          </section>
        </div>
      )}

      {reportingGroup && (
        <ReportModal
          group={reportingGroup}
          onClose={() => setReportingGroup(null)}
          onSubmit={async (payload) => {
            if (!payload.reason) return showToast('Choose a report reason.', 'error');
            const reportPayload = {
              group_link_id: reportingGroup.id,
              reporter_id: currentUserId,
              reporter_phone: currentPhone,
              reason: payload.reason,
              details: payload.details.trim(),
              status: 'open',
            };
            if (isSupabaseConfigured) {
              const { error } = await supabase.from('group_reports').insert(reportPayload);
              if (error) return showToast(error.message, 'error');
            } else {
              updateReportsLocally([{ ...reportPayload, id: safeUuid(), created_at: new Date().toISOString() }, ...reports]);
            }
            setReportingGroup(null);
            showToast('Thanks. Admins will review this report.');
          }}
        />
      )}
    </main>
  );
}

function Topbar({ phone, onLogout }) {
  return (
    <header className="topbar">
      <div className="brand">
        <div className="logo">LG</div>
        <div>
          <h1>Local Groups Directory</h1>
          <p>Location-aware WhatsApp & Telegram discovery</p>
        </div>
      </div>
      {phone && (
        <div className="user-chip">
          <span className="badge">Signed in: {phone}</span>
          <a className="ghost-btn" href="/terms">Terms</a>
          <a className="ghost-btn" href="/privacy">Privacy</a>
          <button className="ghost-btn" onClick={onLogout}>Logout</button>
        </div>
      )}
    </header>
  );
}

function Landing({ onLogin }) {
  return (
    <div className="hero">
      <section className="hero-card">
        <span className="eyebrow">Production-ready community discovery</span>
        <h2>Find the right local group without searching endless chats.</h2>
        <p className="lead">
          Users log in with mobile OTP, pick their exact country, state, city, residential or office location,
          and see relevant WhatsApp and Telegram invite links. Group owners submit their own links, while admins
          manage quality, reports, and location master data.
        </p>
        <div className="feature-grid">
          <div className="feature"><strong>OTP authentication</strong><span>Supabase phone login with production SMS provider support.</span></div>
          <div className="feature"><strong>Preset location database</strong><span>Country → state → city → areas → societies/buildings.</span></div>
          <div className="feature"><strong>Crowdsourced submissions</strong><span>Any group admin can add a link and choose where it appears.</span></div>
          <div className="feature"><strong>Moderation & reports</strong><span>Approve, reject, resolve reports and keep public links clean.</span></div>
        </div>
      </section>
      <LoginCard onLogin={onLogin} />
    </div>
  );
}

function LoginCard({ onLogin }) {
  const [phone, setPhone] = useState('+91');
  const [otp, setOtp] = useState('');
  const [sent, setSent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState(null);

  async function sendOtp() {
    setMessage(null);
    if (!phone.trim().startsWith('+')) return setMessage({ type: 'error', text: 'Use international format, e.g. +919876543210.' });
    setLoading(true);
    try {
      if (isSupabaseConfigured) {
        const { error } = await supabase.auth.signInWithOtp({ phone: phone.trim() });
        if (error) throw error;
      }
      setSent(true);
      setMessage({ type: 'success', text: isSupabaseConfigured ? 'OTP sent to your phone.' : 'Demo OTP sent. Use 123456.' });
    } catch (error) {
      setMessage({ type: 'error', text: error.message });
    } finally {
      setLoading(false);
    }
  }

  async function verifyOtp() {
    setMessage(null);
    setLoading(true);
    try {
      if (isSupabaseConfigured) {
        const { data, error } = await supabase.auth.verifyOtp({ phone: phone.trim(), token: otp.trim(), type: 'sms' });
        if (error) throw error;
        onLogin(data.session, null);
      } else {
        if (otp.trim() !== '123456') throw new Error('Invalid demo OTP. Use 123456.');
        const user = { id: `demo-${phone.trim()}`, phone: phone.trim() };
        window.localStorage.setItem('demoUser', JSON.stringify(user));
        onLogin({ user }, { id: user.id, phone: user.phone, role: 'portal_admin' });
      }
    } catch (error) {
      setMessage({ type: 'error', text: error.message });
    } finally {
      setLoading(false);
    }
  }

  return (
    <aside className="panel login-card">
      <h3>Login with mobile OTP</h3>
      <p className="subtle">Phone numbers are used for identity, ownership, abuse prevention and moderation history.</p>
      {!isSupabaseConfigured && <div className="demo-note">Preview mode: use any mobile number and OTP <strong>123456</strong>.</div>}
      <div className="form-grid one">
        <div className="field">
          <label>Mobile number</label>
          <input className="input" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+919876543210" />
        </div>
        {sent && (
          <div className="field">
            <label>OTP</label>
            <input className="input" value={otp} onChange={(e) => setOtp(e.target.value)} placeholder="6 digit OTP" inputMode="numeric" />
          </div>
        )}
        {message && <div className={`toast ${message.type}`}>{message.text}</div>}
        {!sent ? (
          <button className="btn full" disabled={loading} onClick={sendOtp}>{loading ? 'Sending…' : 'Send OTP'}</button>
        ) : (
          <button className="btn full" disabled={loading} onClick={verifyOtp}>{loading ? 'Verifying…' : 'Verify & continue'}</button>
        )}
        {sent && <button className="ghost-btn full" onClick={() => { setSent(false); setOtp(''); }}>Change number</button>}
      </div>
    </aside>
  );
}

function FilterPanel({ filters, setFilters, locations }) {
  return (
    <div className="form-grid one">
      <div className="field">
        <label>Search by group name or description</label>
        <input className="input" value={filters.q} onChange={(e) => setFilters({ ...filters, q: e.target.value })} placeholder="e.g. rentals, commute, Powai" />
      </div>
      <SelectField label="Platform" value={filters.platform} onChange={(value) => setFilters({ ...filters, platform: value })} options={[{ id: '', name: 'All platforms' }, { id: 'whatsapp', name: 'WhatsApp' }, { id: 'telegram', name: 'Telegram' }]} />
      <SelectField label="Group type" value={filters.group_kind} onChange={(value) => setFilters({ ...filters, group_kind: value })} options={[{ id: '', name: 'All types' }, { id: 'general', name: 'General' }, { id: 'residential', name: 'Residential' }, { id: 'office', name: 'Office' }, { id: 'both', name: 'Residential + Office' }]} />
      <SelectField label="Category" value={filters.category} onChange={(value) => setFilters({ ...filters, category: value })} options={[{ id: '', name: 'All categories' }, ...categoryOptions]} />
      <LocationSelectors values={filters} setValues={setFilters} locations={locations} includeBlank />
    </div>
  );
}

function LocationSelectors({ values, setValues, locations, includeBlank = true }) {
  const states = (locations.states || []).filter((state) => !values.country_id || state.country_id === values.country_id);
  const cities = (locations.cities || []).filter((city) => !values.state_id || city.state_id === values.state_id);
  const residentialAreas = (locations.residential_areas || []).filter((area) => !values.city_id || area.city_id === values.city_id);
  const officeAreas = (locations.office_areas || []).filter((area) => !values.city_id || area.city_id === values.city_id);
  const societies = (locations.residential_societies || []).filter((society) => !values.residential_area_id || society.residential_area_id === values.residential_area_id);
  const buildings = (locations.office_buildings || []).filter((building) => !values.office_area_id || building.office_area_id === values.office_area_id);

  function patch(next) { setValues({ ...values, ...next }); }

  return (
    <>
      <SelectField label="Country" value={values.country_id || ''} onChange={(value) => patch({ country_id: value, state_id: '', city_id: '', residential_area_id: '', office_area_id: '', residential_society_id: '', office_building_id: '' })} options={withBlank(locations.countries, includeBlank, 'Any country')} />
      <SelectField label="State" value={values.state_id || ''} onChange={(value) => patch({ state_id: value, city_id: '', residential_area_id: '', office_area_id: '', residential_society_id: '', office_building_id: '' })} options={withBlank(states, includeBlank, 'Any state')} disabled={!values.country_id} />
      <SelectField label="City" value={values.city_id || ''} onChange={(value) => patch({ city_id: value, residential_area_id: '', office_area_id: '', residential_society_id: '', office_building_id: '' })} options={withBlank(cities, includeBlank, 'Any city')} disabled={!values.state_id} />
      <SelectField label="Residential area name" value={values.residential_area_id || ''} onChange={(value) => patch({ residential_area_id: value, residential_society_id: '' })} options={withBlank(residentialAreas, includeBlank, 'Any residential area')} disabled={!values.city_id} />
      <SelectField label="Residential society name" value={values.residential_society_id || ''} onChange={(value) => patch({ residential_society_id: value })} options={withBlank(societies, includeBlank, 'Any residential society')} disabled={!values.residential_area_id} />
      <SelectField label="Office area name" value={values.office_area_id || ''} onChange={(value) => patch({ office_area_id: value, office_building_id: '' })} options={withBlank(officeAreas, includeBlank, 'Any office area')} disabled={!values.city_id} />
      <SelectField label="Office building name" value={values.office_building_id || ''} onChange={(value) => patch({ office_building_id: value })} options={withBlank(buildings, includeBlank, 'Any office building')} disabled={!values.office_area_id} />
    </>
  );
}

function withBlank(options = [], includeBlank, label) {
  return includeBlank ? [{ id: '', name: label }, ...options] : options;
}

function SelectField({ label, value, onChange, options = [], disabled = false }) {
  return (
    <div className="field">
      <label>{label}</label>
      <select value={value || ''} onChange={(e) => onChange(e.target.value)} disabled={disabled}>
        {options.map((option) => <option key={option.id || `blank-${label}`} value={option.id}>{option.name}</option>)}
      </select>
    </div>
  );
}

function BrowseGroups({ groups, maps, totalApproved, sortBy, setSortBy, onReport }) {
  return (
    <div className="panel">
      <div className="panel-header">
        <div>
          <h3>Matching groups</h3>
          <p className="subtle">Showing {groups.length} of {totalApproved} approved groups. Click Join to open the invite link.</p>
        </div>
        <div className="field compact-field">
          <label>Sort</label>
          <select value={sortBy} onChange={(e) => setSortBy(e.target.value)}>
            <option value="newest">Newest</option>
            <option value="popular">Most joined</option>
            <option value="az">A-Z</option>
          </select>
        </div>
      </div>
      {groups.length === 0 ? <Empty text="No approved group links match these filters yet. Try broader filters or add the first group for this area." /> : (
        <div className="cards">
          {groups.map((group) => <GroupCard key={group.id} group={group} maps={maps} onReport={onReport} />)}
        </div>
      )}
    </div>
  );
}

function AddGroup({ locations, onSubmit, onRequestLocation }) {
  const [form, setForm] = useState(blankGroupForm);
  return (
    <div className="panel">
      <div className="panel-header">
        <div className="panel-title">
          <h3>Add a group link</h3>
          <p className="subtle">Choose exactly where this group should appear. Leave lower-level filters blank for broad city/state/country groups.</p>
        </div>
      </div>
      <div className="notice">
        <strong>Quality rule:</strong> submit only groups you own/admin or have permission to list. Invalid or spam links can be reported and removed.
      </div>
      <div className="form-grid">
        <SelectField label="Platform" value={form.platform} onChange={(value) => setForm({ ...form, platform: value })} options={[{ id: 'whatsapp', name: 'WhatsApp' }, { id: 'telegram', name: 'Telegram' }]} />
        <SelectField label="Group type" value={form.group_kind} onChange={(value) => setForm({ ...form, group_kind: value })} options={[{ id: 'general', name: 'General' }, { id: 'residential', name: 'Residential' }, { id: 'office', name: 'Office' }, { id: 'both', name: 'Residential + Office' }]} />
        <SelectField label="Category" value={form.category} onChange={(value) => setForm({ ...form, category: value })} options={categoryOptions} />
        <div className="field">
          <label>Your display name / group admin name</label>
          <input className="input" value={form.owner_display_name} onChange={(e) => setForm({ ...form, owner_display_name: e.target.value })} placeholder="Optional" />
        </div>
        <div className="field">
          <label>Group name</label>
          <input className="input" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="e.g. Powai Residents Helpdesk" />
        </div>
        <div className="field">
          <label>Invite link</label>
          <input className="input" value={form.invite_url} onChange={(e) => setForm({ ...form, invite_url: e.target.value })} placeholder="https://chat.whatsapp.com/... or https://t.me/..." />
        </div>
      </div>
      <div className="divider" />
      <div className="form-grid">
        <LocationSelectors values={form} setValues={setForm} locations={locations} includeBlank />
      </div>
      <div className="divider" />
      <div className="form-grid">
        <div className="field">
          <label>Description / purpose</label>
          <textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="Who should join? What is the group for?" />
        </div>
        <div className="field">
          <label>Joining rules / verification</label>
          <textarea value={form.rules} onChange={(e) => setForm({ ...form, rules: e.target.value })} placeholder="Example: Residents only, office ID required, no spam, etc." />
        </div>
      </div>
      <div className="filter-actions">
        <button className="btn" onClick={() => onSubmit(form)}>Submit group for review</button>
        <button className="ghost-btn" onClick={() => setForm(blankGroupForm)}>Reset</button>
      </div>
      <div className="divider" />
      <MissingLocationRequest onSubmit={onRequestLocation} />
    </div>
  );
}

function MissingLocationRequest({ onSubmit }) {
  const [request, setRequest] = useState({ request_type: 'residential_area', requested_name: '', details: '' });
  return (
    <div>
      <h3>Missing a location?</h3>
      <p className="subtle">If the country/state/city/area/society/building is not listed, request it here. Admins can add it from the Locations tab.</p>
      <div className="form-grid">
        <SelectField
          label="Missing item type"
          value={request.request_type}
          onChange={(value) => setRequest({ ...request, request_type: value })}
          options={[
            { id: 'country', name: 'Country' },
            { id: 'state', name: 'State' },
            { id: 'city', name: 'City' },
            { id: 'residential_area', name: 'Residential area' },
            { id: 'office_area', name: 'Office area' },
            { id: 'residential_society', name: 'Residential society' },
            { id: 'office_building', name: 'Office building' },
          ]}
        />
        <div className="field">
          <label>Name to add</label>
          <input className="input" value={request.requested_name} onChange={(e) => setRequest({ ...request, requested_name: e.target.value })} placeholder="e.g. Hiranandani Gardens" />
        </div>
        <div className="field span-2">
          <label>Parent location details</label>
          <textarea value={request.details} onChange={(e) => setRequest({ ...request, details: e.target.value })} placeholder="Example: Powai, Mumbai, Maharashtra, India" />
        </div>
      </div>
      <button className="ghost-btn" onClick={() => onSubmit(request)}>Request missing location</button>
    </div>
  );
}

function MySubmissions({ groups, maps, onDelete }) {
  return (
    <div className="panel">
      <div className="panel-header"><div><h3>My submissions</h3><p className="subtle">Track groups you added and their public status.</p></div></div>
      {groups.length === 0 ? <Empty text="You have not submitted any groups yet." /> : (
        <div className="cards">
          {groups.map((group) => <GroupCard key={group.id} group={group} maps={maps} showStatus onDelete={group.status !== 'approved' ? onDelete : null} />)}
        </div>
      )}
    </div>
  );
}

function Moderation({ groups, maps, onDecision }) {
  return (
    <div className="panel">
      <div className="panel-header">
        <div><h3>Moderation queue</h3><p className="subtle">Review submitted links before they become public. Check the link, location, description and duplicate risk.</p></div>
      </div>
      {groups.length === 0 ? <Empty text="No pending submissions." /> : (
        <div className="table-wrap">
          <table>
            <thead><tr><th>Group</th><th>Location</th><th>Submitted by</th><th>Link</th><th>Action</th></tr></thead>
            <tbody>
              {groups.map((group) => (
                <tr key={group.id}>
                  <td><strong>{group.title}</strong><br /><span className={`badge ${group.platform}`}>{platformLabels[group.platform]}</span> <span className={`badge ${group.group_kind}`}>{kindLabels[group.group_kind]}</span> <span className="badge">{categoryLabels[group.category] || 'Community'}</span><p className="small">{group.description || 'No description.'}</p><p className="small"><strong>Rules:</strong> {group.rules || 'Not specified.'}</p></td>
                  <td><LocationChips group={group} maps={maps} /></td>
                  <td>{group.created_by_phone || 'Unknown'}<br /><span className="small">{group.owner_display_name || 'No display name'}</span></td>
                  <td><a className="badge" href={group.invite_url} target="_blank" rel="noreferrer">Open</a></td>
                  <td><div className="actions"><button className="success-btn" onClick={() => onDecision(group.id, 'approved')}>Approve</button><button className="danger-btn" onClick={() => onDecision(group.id, 'rejected')}>Reject</button></div></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function ReportsPanel({ reports, groups, maps, onResolve }) {
  const groupMap = Object.fromEntries(groups.map((group) => [group.id, group]));
  return (
    <div className="panel">
      <div className="panel-header"><div><h3>Reported groups</h3><p className="subtle">Review reports for broken links, spam, wrong location, harmful content or privacy issues.</p></div></div>
      {reports.length === 0 ? <Empty text="No reports yet." /> : (
        <div className="table-wrap">
          <table>
            <thead><tr><th>Report</th><th>Group</th><th>Location</th><th>Status</th><th>Action</th></tr></thead>
            <tbody>
              {reports.map((report) => {
                const group = groupMap[report.group_link_id];
                return (
                  <tr key={report.id}>
                    <td><strong>{report.reason}</strong><p className="small">{report.details || 'No details.'}</p><span className="small">By {report.reporter_phone || 'unknown'} on {report.created_at ? new Date(report.created_at).toLocaleDateString() : 'recently'}</span></td>
                    <td>{group ? <><strong>{group.title}</strong><br /><a className="badge" href={group.invite_url} target="_blank" rel="noreferrer">Open link</a></> : 'Group not loaded'}</td>
                    <td>{group ? <LocationChips group={group} maps={maps} /> : '-'}</td>
                    <td><span className={`badge ${report.status === 'resolved' ? 'approved' : 'pending'}`}>{report.status || 'open'}</span></td>
                    <td><div className="actions"><button className="success-btn" onClick={() => onResolve(report.id, report.group_link_id, 'resolve-only')}>Resolve</button>{group && <button className="danger-btn" onClick={() => onResolve(report.id, report.group_link_id, 'reject-group')}>Reject group</button>}</div></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function LocationsAdmin({ locations, locationRequests, onAddLocation, onRequestDecision }) {
  const [table, setTable] = useState('countries');
  const [form, setForm] = useState({ name: '', code: '', country_id: '', state_id: '', city_id: '', residential_area_id: '', office_area_id: '' });
  const countryOptions = locations.countries || [];
  const stateOptions = (locations.states || []).filter((state) => !form.country_id || state.country_id === form.country_id);
  const cityOptions = (locations.cities || []).filter((city) => !form.state_id || city.state_id === form.state_id);
  const residentialAreaOptions = (locations.residential_areas || []).filter((area) => !form.city_id || area.city_id === form.city_id);
  const officeAreaOptions = (locations.office_areas || []).filter((area) => !form.city_id || area.city_id === form.city_id);

  function payloadForSelectedTable() {
    const base = { name: form.name.trim() };
    if (table === 'countries') return { ...base, code: form.code.trim().toUpperCase() };
    if (table === 'states') return { ...base, country_id: form.country_id };
    if (table === 'cities') return { ...base, state_id: form.state_id };
    if (table === 'residential_areas') return { ...base, city_id: form.city_id };
    if (table === 'office_areas') return { ...base, city_id: form.city_id };
    if (table === 'residential_societies') return { ...base, residential_area_id: form.residential_area_id };
    if (table === 'office_buildings') return { ...base, office_area_id: form.office_area_id };
    return base;
  }

  return (
    <div className="panel">
      <div className="panel-header"><div><h3>Location master data</h3><p className="subtle">Admins can add preset filters from the portal, not only through SQL.</p></div></div>
      <div className="form-grid">
        <SelectField label="What do you want to add?" value={table} onChange={setTable} options={locationTables.map((item) => ({ id: item, name: locationLabels[item] }))} />
        <div className="field">
          <label>Name</label>
          <input className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Location name" />
        </div>
        {table === 'countries' && <div className="field"><label>Country code</label><input className="input" value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} placeholder="IN" /></div>}
        {['states'].includes(table) && <SelectField label="Parent country" value={form.country_id} onChange={(value) => setForm({ ...form, country_id: value })} options={[{ id: '', name: 'Choose country' }, ...countryOptions]} />}
        {['cities'].includes(table) && <><SelectField label="Parent country" value={form.country_id} onChange={(value) => setForm({ ...form, country_id: value, state_id: '' })} options={[{ id: '', name: 'Choose country' }, ...countryOptions]} /><SelectField label="Parent state" value={form.state_id} onChange={(value) => setForm({ ...form, state_id: value })} options={[{ id: '', name: 'Choose state' }, ...stateOptions]} /></>}
        {['residential_areas', 'office_areas', 'residential_societies', 'office_buildings'].includes(table) && <><SelectField label="Parent country" value={form.country_id} onChange={(value) => setForm({ ...form, country_id: value, state_id: '', city_id: '', residential_area_id: '', office_area_id: '' })} options={[{ id: '', name: 'Choose country' }, ...countryOptions]} /><SelectField label="Parent state" value={form.state_id} onChange={(value) => setForm({ ...form, state_id: value, city_id: '', residential_area_id: '', office_area_id: '' })} options={[{ id: '', name: 'Choose state' }, ...stateOptions]} /><SelectField label="Parent city" value={form.city_id} onChange={(value) => setForm({ ...form, city_id: value, residential_area_id: '', office_area_id: '' })} options={[{ id: '', name: 'Choose city' }, ...cityOptions]} /></>}
        {table === 'residential_societies' && <SelectField label="Parent residential area" value={form.residential_area_id} onChange={(value) => setForm({ ...form, residential_area_id: value })} options={[{ id: '', name: 'Choose residential area' }, ...residentialAreaOptions]} />}
        {table === 'office_buildings' && <SelectField label="Parent office area" value={form.office_area_id} onChange={(value) => setForm({ ...form, office_area_id: value })} options={[{ id: '', name: 'Choose office area' }, ...officeAreaOptions]} />}
      </div>
      <button className="btn" onClick={() => onAddLocation(table, payloadForSelectedTable())}>Add {locationLabels[table]}</button>
      <div className="divider" />
      <h3>Missing location requests</h3>
      {locationRequests.length === 0 ? <Empty text="No missing-location requests." /> : (
        <div className="table-wrap">
          <table>
            <thead><tr><th>Requested</th><th>Details</th><th>By</th><th>Status</th><th>Action</th></tr></thead>
            <tbody>
              {locationRequests.map((request) => (
                <tr key={request.id}>
                  <td><strong>{request.requested_name}</strong><br /><span className="badge">{request.request_type}</span></td>
                  <td>{request.details || '-'}</td>
                  <td>{request.requester_phone || 'Unknown'}</td>
                  <td><span className={`badge ${request.status === 'completed' ? 'approved' : request.status === 'rejected' ? 'rejected' : 'pending'}`}>{request.status}</span></td>
                  <td><div className="actions"><button className="success-btn" onClick={() => onRequestDecision(request.id, 'completed')}>Mark done</button><button className="danger-btn" onClick={() => onRequestDecision(request.id, 'rejected')}>Reject</button></div></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function GroupCard({ group, maps, showStatus = false, onReport, onDelete }) {
  const joinHref = isSupabaseConfigured ? `/api/join/${group.id}` : group.invite_url;
  return (
    <article className="group-card">
      <div className="group-top">
        <div>
          <h4>{group.title}</h4>
          <div className="badges" style={{ marginTop: '.55rem' }}>
            <span className={`badge ${group.platform}`}>{platformLabels[group.platform]}</span>
            <span className={`badge ${group.group_kind}`}>{kindLabels[group.group_kind]}</span>
            <span className="badge">{categoryLabels[group.category] || 'Community updates'}</span>
            {showStatus && <span className={`badge ${group.status}`}>{group.status}</span>}
          </div>
        </div>
      </div>
      <p>{group.description || 'No description added by the group owner.'}</p>
      {group.rules && <p className="small"><strong>Rules:</strong> {group.rules}</p>}
      <LocationChips group={group} maps={maps} />
      <div className="card-footer">
        <span className="small">Added {group.created_at ? new Date(group.created_at).toLocaleDateString() : 'recently'} · Joins {group.click_count || 0} · Reports {group.report_count || 0}</span>
        <div className="actions">
          {group.status === 'approved' ? <a className="btn" href={joinHref} target="_blank" rel="noreferrer">Join group</a> : <span className={`badge ${group.status}`}>{group.status}</span>}
          {onReport && <button className="ghost-btn" onClick={() => onReport(group)}>Report</button>}
          {onDelete && <button className="danger-btn" onClick={() => onDelete(group.id)}>Delete</button>}
        </div>
      </div>
      {group.moderation_note && showStatus && <div className="notice"><strong>Admin note:</strong> {group.moderation_note}</div>}
    </article>
  );
}

function LocationChips({ group, maps }) {
  const chips = [
    maps.countries[group.country_id],
    maps.states[group.state_id],
    maps.cities[group.city_id],
    maps.residential_areas[group.residential_area_id],
    maps.residential_societies[group.residential_society_id],
    maps.office_areas[group.office_area_id],
    maps.office_buildings[group.office_building_id],
  ].filter(Boolean);
  return (
    <div className="location-list">
      {chips.length ? chips.map((chip) => <span className="location-chip" key={chip}>{chip}</span>) : <span className="location-chip">All locations</span>}
    </div>
  );
}

function ReportModal({ group, onClose, onSubmit }) {
  const [form, setForm] = useState({ reason: '', details: '' });
  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true">
      <div className="modal panel">
        <div className="panel-header">
          <div><h3>Report group</h3><p className="subtle">{group.title}</p></div>
          <button className="ghost-btn" onClick={onClose}>Close</button>
        </div>
        <div className="form-grid one">
          <SelectField
            label="Reason"
            value={form.reason}
            onChange={(value) => setForm({ ...form, reason: value })}
            options={[
              { id: '', name: 'Choose reason' },
              { id: 'Broken or expired invite link', name: 'Broken or expired invite link' },
              { id: 'Spam or scam', name: 'Spam or scam' },
              { id: 'Wrong location or category', name: 'Wrong location or category' },
              { id: 'Abusive or harmful content', name: 'Abusive or harmful content' },
              { id: 'Privacy or permission issue', name: 'Privacy or permission issue' },
              { id: 'Other', name: 'Other' },
            ]}
          />
          <div className="field">
            <label>Details</label>
            <textarea value={form.details} onChange={(e) => setForm({ ...form, details: e.target.value })} placeholder="Tell admins what is wrong." />
          </div>
          <button className="danger-btn full" onClick={() => onSubmit(form)}>Submit report</button>
        </div>
      </div>
    </div>
  );
}

function Empty({ text }) {
  return <div className="empty">{text}</div>;
}

function matchesFilters(group, filters) {
  const query = filters.q.trim().toLowerCase();
  if (query) {
    const haystack = [group.title, group.description, group.rules, categoryLabels[group.category]].filter(Boolean).join(' ').toLowerCase();
    if (!haystack.includes(query)) return false;
  }
  if (filters.platform && group.platform !== filters.platform) return false;
  if (filters.group_kind && group.group_kind !== filters.group_kind) return false;
  if (filters.category && group.category !== filters.category) return false;

  const residentialSearch = Boolean(filters.residential_area_id || filters.residential_society_id);
  const officeSearch = Boolean(filters.office_area_id || filters.office_building_id);
  if (residentialSearch && !['residential', 'both', 'general'].includes(group.group_kind)) return false;
  if (officeSearch && !['office', 'both', 'general'].includes(group.group_kind)) return false;

  const keys = [
    'country_id',
    'state_id',
    'city_id',
    'residential_area_id',
    'office_area_id',
    'residential_society_id',
    'office_building_id',
  ];

  return keys.every((key) => {
    if (!filters[key]) return true;
    if (!group[key]) return true; // broader groups remain relevant to narrower searches
    return group[key] === filters[key];
  });
}
