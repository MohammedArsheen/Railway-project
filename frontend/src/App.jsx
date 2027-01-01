import React, { useState, useEffect } from 'react';
import { mergeTrains, sourceLabel, usable, displayPercent, displayCount, displayBand, cameraStats } from './telemetry.js';
import { 
  Train, 
  Users, 
  AlertTriangle, 
  TrendingUp, 
  Settings, 
  Tv, 
  Clock, 
  MapPin, 
  Sparkles,
  Camera
} from 'lucide-react';
import './App.css';
import trainBannerImg from './assets/suburban_train_banner.png';

// Helper to generate 13 compartments with realistic details based on image specifications
function generateCoaches(trainId) {
  const dataMap = {
    "12635": [
      { id: "GS1", pct: 78, type: "general" },
      { id: "GS2", pct: 92, type: "general" },
      { id: "D1", pct: 45, type: "disabled" },
      { id: "D2", pct: 48, type: "disabled" },
      { id: "D3", pct: 40, type: "disabled" },
      { id: "FC1", pct: 60, type: "firstclass" },
      { id: "FC2", pct: 55, type: "firstclass" },
      { id: "GS3", pct: 40, type: "general", is_women_only: true },
      { id: "GS4", pct: 35, type: "general" },
      { id: "GS5", pct: 55, type: "general" },
      { id: "GS6", pct: 68, type: "general" },
      { id: "GS7", pct: 72, type: "general" },
      { id: "GS8", pct: 65, type: "general" }
    ],
    "12612": [
      { id: "GS1", pct: 80, type: "general" },
      { id: "GS2", pct: 88, type: "general" },
      { id: "D1", pct: 30, type: "disabled" },
      { id: "D2", pct: 35, type: "disabled" },
      { id: "D3", pct: 40, type: "disabled" },
      { id: "FC1", pct: 50, type: "firstclass" },
      { id: "FC2", pct: 52, type: "firstclass" },
      { id: "GS3", pct: 42, type: "general", is_women_only: true },
      { id: "GS4", pct: 38, type: "general" },
      { id: "GS5", pct: 60, type: "general" },
      { id: "GS6", pct: 65, type: "general" },
      { id: "GS7", pct: 55, type: "general" },
      { id: "GS8", pct: 70, type: "general" }
    ],
    "17230": [
      { id: "GS1", pct: 65, type: "general" },
      { id: "GS2", pct: 78, type: "general" },
      { id: "D1", pct: 22, type: "disabled" },
      { id: "D2", pct: 28, type: "disabled" },
      { id: "D3", pct: 30, type: "disabled" },
      { id: "FC1", pct: 40, type: "firstclass" },
      { id: "FC2", pct: 45, type: "firstclass" },
      { id: "GS3", pct: 30, type: "general", is_women_only: true },
      { id: "GS4", pct: 28, type: "general" },
      { id: "GS5", pct: 45, type: "general" },
      { id: "GS6", pct: 52, type: "general" },
      { id: "GS7", pct: 60, type: "general" },
      { id: "GS8", pct: 65, type: "general" }
    ],
    "12685": [
      { id: "GS1", pct: 90, type: "general" },
      { id: "GS2", pct: 95, type: "general" },
      { id: "D1", pct: 60, type: "disabled" },
      { id: "D2", pct: 65, type: "disabled" },
      { id: "D3", pct: 70, type: "disabled" },
      { id: "FC1", pct: 72, type: "firstclass" },
      { id: "FC2", pct: 75, type: "firstclass" },
      { id: "GS3", pct: 70, type: "general", is_women_only: true },
      { id: "GS4", pct: 68, type: "general" },
      { id: "GS5", pct: 80, type: "general" },
      { id: "GS6", pct: 85, type: "general" },
      { id: "GS7", pct: 90, type: "general" },
      { id: "GS8", pct: 92, type: "general" }
    ]
  };

  const config = dataMap[trainId] || dataMap["12635"];
  return config.map(c => {
    const is_women_only = c.is_women_only || false;
    const is_first_class = c.type === "firstclass";
    const is_differently_abled = c.type === "disabled";

    const maxCapacity = is_first_class ? 50 : is_differently_abled ? 30 : 100;
    const passenger_count = Math.round((c.pct / 100) * maxCapacity);

    let status = "Low";
    let color = "Green";
    if (c.pct >= 80) {
      status = "High";
      color = "Red";
    } else if (c.pct >= 50) {
      status = "Medium";
      color = "Yellow";
    }

    return {
      coach_id: c.id,
      occupancy_percentage: c.pct,
      passenger_count,
      status,
      color,
      is_women_only,
      is_first_class,
      is_differently_abled
    };
  });
}

// 5-Track Platform definition matching the first image's platform layouts
const PLATFORMS_DATA = [
  { id: 1, type: "active", train_id: "12635", name: "Platform 1" },
  { id: 2, type: "active", train_id: "12612", name: "Platform 2" },
  { id: 3, type: "active", train_id: "17230", name: "Platform 3" },
  { id: 4, type: "active", train_id: "12685", name: "Platform 4" },
  { id: 5, type: "empty", name: "Platform 5", info: "No train currently halted" }
];

// Initial train details matching Chennai local routes exactly
const INITIAL_TRAINS = {
  "12635": {
    train_id: "12635",
    train_name: "Chennai Beach - Sengottai Express (MEMU)",
    origin_station: "Chennai Beach",
    departure_time: "08:35 AM",
    current_station: "Tambaram (Platform 1)",
    destination_station: "Sengottai",
    expected_arrival_time: "09:25 AM",
    halt_duration: "03 Minutes",
    platform: 1,
    direction: "rtl",
    coaches: generateCoaches("12635")
  },
  "12612": {
    train_id: "12612",
    train_name: "Chennai Central - Mangalore Central (MEMU)",
    origin_station: "Chennai Central",
    departure_time: "08:37 AM",
    current_station: "Tambaram (Platform 2)",
    destination_station: "Mangalore Central",
    expected_arrival_time: "09:28 AM",
    halt_duration: "02 Minutes",
    platform: 2,
    direction: "ltr",
    coaches: generateCoaches("12612")
  },
  "17230": {
    train_id: "17230",
    train_name: "Kakinada Port - Chennai Egmore (MEMU)",
    origin_station: "Kakinada Port",
    departure_time: "08:40 AM",
    current_station: "Tambaram (Platform 3)",
    destination_station: "Chennai Egmore",
    expected_arrival_time: "09:30 AM",
    halt_duration: "04 Minutes",
    platform: 3,
    direction: "rtl",
    coaches: generateCoaches("17230")
  },
  "12685": {
    train_id: "12685",
    train_name: "Kanniyakumari - Chennai Central (MEMU)",
    origin_station: "Kanniyakumari",
    departure_time: "08:42 AM",
    current_station: "Tambaram (Platform 4)",
    destination_station: "Chennai Central",
    expected_arrival_time: "09:32 AM",
    halt_duration: "02 Minutes",
    platform: 4,
    direction: "ltr",
    coaches: generateCoaches("12685")
  }
};

function App() {
  const emptyLayout = () => Object.fromEntries(Object.entries(INITIAL_TRAINS).map(([id, t]) => [id, { ...t, coaches: [] }]));
  const [activeTab, setActiveTab] = useState('admin');
  const [trains, setTrains] = useState(emptyLayout);
  const [selectedTrainId, setSelectedTrainId] = useState("12635");
  const [selectedCoachId, setSelectedCoachId] = useState("GS1");
  const [mode, setMode] = useState("api");
  const [connection, setConnection] = useState("connecting");
  const [health, setHealth] = useState(null);
  const [platformFilter, setPlatformFilter] = useState("all");
  const [animationSessionId, setAnimationSessionId] = useState(Date.now());
  const apiConnected = connection === "online" && mode === "api";
  const demo = mode === "demo";
  const activeTrain = trains[selectedTrainId] || trains["12635"];
  const pct = c => displayPercent(c, demo, apiConnected);
  const count = c => displayCount(c, demo, apiConnected);
  const band = c => displayBand(c, demo, apiConnected);
  const source = c => sourceLabel(c, demo, apiConnected);
  const current = c => usable(c, demo, apiConnected);

  useEffect(() => {
    if (mode !== "api") return;
    let stopped = false, timer, controller;
    async function poll() {
      controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 5000);
      try {
        const [tr, hr] = await Promise.all([
          fetch("/api/trains", { cache: "no-store", signal: controller.signal }),
          fetch("/api/health", { cache: "no-store", signal: controller.signal })
        ]);
        if (!tr.ok || !hr.ok) throw new Error("API unavailable");
        const payload = mergeTrains(INITIAL_TRAINS, await tr.json());
        const status = await hr.json();
        if (!stopped) {
          setTrains(payload);
          setHealth(status);
          setConnection("online");
        }
      } catch {
        if (!stopped) {
          setConnection("offline");
          setHealth(null);
        }
      } finally {
        clearTimeout(timeout);
        if (!stopped) timer = setTimeout(poll, 2500);
      }
    }
    poll();
    return () => { stopped = true; clearTimeout(timer); controller?.abort(); };
  }, [mode]);

  useEffect(() => {
    if (!activeTrain.coaches.some(c => c.coach_id === selectedCoachId)) {
      setSelectedCoachId(activeTrain.coaches[0]?.coach_id || "");
    }
  }, [activeTrain, selectedCoachId]);

  function changeMode(next) {
    if (next === mode) return;
    setMode(next);
    setHealth(null);
    setConnection("connecting");
    setTrains(next === "demo" ? structuredClone(INITIAL_TRAINS) : emptyLayout());
  }

  function demoScenario(level) {
    if (!demo) return;
    setTrains(prev => {
      const train = prev[selectedTrainId];
      return { ...prev, [selectedTrainId]: { ...train, coaches: train.coaches.map(c => {
        const capacity = c.capacity || (c.is_first_class ? 50 : c.is_differently_abled ? 30 : 100);
        const occupancy_percentage = level === "peak" ? 90 : 25;
        return { ...c, capacity, occupancy_percentage, passenger_count: Math.round(capacity * occupancy_percentage / 100),
          status: level === "peak" ? "High" : "Low", color: level === "peak" ? "Red" : "Green" };
      }) } };
    });
  }

  const handleSelectTrain = (id) => { setSelectedTrainId(id); setSelectedCoachId(trains[id]?.coaches[0]?.coach_id || ""); };
  const allCoaches = Object.values(trains).flatMap(t => t.coaches);
  const currentCoaches = allCoaches.filter(current);
  const activeObserved = activeTrain.coaches.filter(current);
  const totalReported = currentCoaches.reduce((sum,c) => sum + c.passenger_count, 0);
  const activeAlerts = Object.values(trains).flatMap(t => t.coaches.filter(c => current(c) && c.occupancy_percentage >= 75).map(c => ({
    id: t.train_id + "-" + c.coach_id, coach: c.coach_id + " (Platform " + t.platform + ")",
    platform: t.platform, desc: "Reported occupancy " + pct(c) + " · " + source(c),
    time: demo ? "Demo" : new Date(c.observed_at * 1000).toLocaleTimeString()
  })));
  const cameras = cameraStats(trains, apiConnected);
  const onlineCameras = cameras.fresh;
  const totalCameras = cameras.configured;
  const cameraOnlinePercentage = totalCameras ? Math.round(onlineCameras / totalCameras * 100) : 0;
  const apiText = demo ? "DEMO MODE — illustrative values" : apiConnected ? "API connected · telemetry source labeled per coach" :
    connection === "connecting" ? "Connecting to local API — no live readings yet" : "API offline — measurements unavailable (retrying)";

  const getSpecialLabel = (c) => {
    if (c.is_women_only) return 'Women';
    if (c.is_first_class) return '1st Class';
    if (c.is_differently_abled) return 'Divyangjan';
    return band(c) === 'unknown' ? 'Unavailable' : band(c);
  };

  return (
    <div className="app-container">
      {/* Header bar */}
      <header className="header-bar glass">
        <div className="logo-section">
          <div className="logo-icon">
            <Train size={32} strokeWidth={2.5} />
          </div>
          <div className="logo-text">
            <h1>RailVision AI</h1>
            <span>Coach Occupancy Monitoring Prototype</span>
          </div>
        </div>
        <nav className="nav-tabs">
          <button 
            className={`tab-btn ${activeTab === 'platform' ? 'active' : ''}`}
            onClick={() => setActiveTab('platform')}
          >
            <Tv size={16} /> Platform Display
          </button>
          <button 
            className={`tab-btn ${activeTab === 'admin' ? 'active' : ''}`}
            onClick={() => {
              setActiveTab('admin');
              setAnimationSessionId(Date.now());
            }}
          >
            <Settings size={16} /> Admin Console
          </button>
        </nav>
      </header>

      {/* Main Tab Views */}
      <main className="main-content">
        <section className="telemetry-banner" data-testid="telemetry-status" role="status">
          <div><strong>{apiText}</strong><small>Train timetable and platform layout are illustrative, not an official railway feed. Camera reports are supplied by edge clients.</small></div>
          <div className="telemetry-actions">
            <button className={mode === "api" ? "selected-mode" : ""} onClick={() => changeMode("api")}>API telemetry</button>
            <button className={demo ? "selected-mode" : ""} onClick={() => changeMode("demo")}>Illustrative demo</button>
            {demo && <><button onClick={() => demoScenario("peak")}>Demo peak</button><button onClick={() => demoScenario("offpeak")}>Demo off-peak</button></>}
          </div>
        </section>
        {activeTab === 'platform' ? (
          <div className="platform-display animate-fade-in">
            {/* Journey Information Board */}
            <div className="announcement-board glass card-interactive">
              <div className="announcement-item">
                <span className="announcement-label">Active Platform</span>
                <span className="announcement-value highlight">Platform {activeTrain.platform}</span>
              </div>
              <div className="announcement-item">
                <span className="announcement-label">Train Name & ID</span>
                <span className="announcement-value highlight">{activeTrain.train_id} - {activeTrain.train_name}</span>
              </div>
              <div className="announcement-item">
                <span className="announcement-label">Origin & Destination</span>
                <span className="announcement-value">{activeTrain.origin_station} → {activeTrain.destination_station}</span>
              </div>
              <div className="announcement-item">
                <span className="announcement-label">Current Halt Status</span>
                <span className="announcement-value highlight"><MapPin size={16} style={{ marginRight: 4, verticalAlign: 'middle', display: 'inline' }} /> {activeTrain.current_station}</span>
              </div>
              <div className="announcement-item">
                <span className="announcement-label">Schedule timings</span>
                <span className="announcement-value time"><Clock size={16} style={{ marginRight: 4, verticalAlign: 'middle', display: 'inline' }} /> Exp: {activeTrain.expected_arrival_time}</span>
              </div>
              <div className="announcement-item">
                <span className="announcement-label">Scheduled Halt Duration</span>
                <span className="announcement-value time highlight">{activeTrain.halt_duration}</span>
              </div>
            </div>

            {/* 5-Track Yard Layout Panel */}
            <div className="occupancy-grid-container glass card-interactive">
              <div className="grid-header">
                <div className="grid-title">
                  <h2>Illustrative 5-track station layout</h2>
                  <p>Select a configured platform to view its coach reports.</p>
                </div>
                <div className="legend">
                  <div className="legend-item">
                    <div className="legend-dot dot-low"></div> Low (&lt;40%)
                  </div>
                  <div className="legend-item">
                    <div className="legend-dot dot-medium"></div> Medium (40%-74%)
                  </div>
                  <div className="legend-item">
                    <div className="legend-dot dot-high"></div> High (&ge;75%)
                  </div>
                  <div className="legend-item">
                    <span className="badge badge-women" style={{ fontSize: '0.65rem', border: '1.5px solid hsl(var(--women))' }}>Women (Pink Border)</span>
                  </div>
                  <div className="legend-item">
                    <span className="badge badge-firstclass" style={{ fontSize: '0.65rem', border: '1.5px solid hsl(var(--firstclass))' }}>First Class (Gold)</span>
                  </div>
                  <div className="legend-item">
                    <span className="badge badge-disabled" style={{ fontSize: '0.65rem', border: '1.5px solid hsl(var(--disabled))' }}>Divyangjan (Purple)</span>
                  </div>
                </div>
              </div>

              {/* 5 Tracks Rendered */}
              <div className="yard-layout">
                {PLATFORMS_DATA.map((plat) => {
                  const isActive = plat.type === "active";
                  const isSelected = selectedTrainId === plat.train_id;
                  const trainObj = isActive ? trains[plat.train_id] : null;

                  return (
                    <div 
                      key={plat.id}
                      className={`track-row ${isSelected ? 'selected' : ''} ${isActive ? 'active' : ''}`}
                      onClick={() => isActive && handleSelectTrain(plat.train_id)}
                    >
                      <div className="track-info-header">
                        <span className="platform-badge">{plat.name}</span>
                        {isActive ? (
                          <>
                            <span className="train-route-label">
                              <strong>Train {trainObj.train_id}</strong>: {trainObj.origin_station} to {trainObj.destination_station} Local
                            </span>
                            <span className="track-status-tag status-halted">Illustrative schedule</span>
                          </>
                        ) : (
                          <>
                            <span className="empty-track-info">{plat.info}</span>
                            <span className="track-status-tag status-approaching">No configured train</span>
                          </>
                        )}
                      </div>

                      {/* Render Detailed 22-Coach Layout Directly on Track */}
                      {isActive ? (
                        <div 
                          key={`${plat.train_id}-${trainObj.direction}-${isSelected}`}
                          className={`direct-track-visualizer anim-${trainObj.direction}`}
                        >
                          {trainObj.direction === 'rtl' && <div className="direct-engine left"><span>WAP-7</span></div>}
                          
                          <div className="direct-coaches-container">
                            {trainObj.coaches.map(c => {
                              let specialClass = '';
                              if (c.is_women_only) specialClass = 'women-only';
                              else if (c.is_first_class) specialClass = 'firstclass-only';
                              else if (c.is_differently_abled) specialClass = 'disabled-only';

                              return (
                                <div 
                                  key={c.coach_id}
                                  className={`direct-coach-block ${band(c)} ${specialClass}`}
                                  title={`Coach: ${c.coach_id} (${getSpecialLabel(c)}) - Occupancy: ${pct(c)} (${count(c)} passengers) · ${source(c)}`}
                                >
                                  <div className="dc-header">{c.coach_id}</div>
                                  <div className="dc-percent">{pct(c)}</div>
                                </div>
                              );
                            })}
                          </div>

                          {trainObj.direction === 'ltr' && <div className="direct-engine right"><span>WAP-7</span></div>}
                        </div>
                      ) : (
                        <div className="empty-track-line"></div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>


          </div>
        ) : (
          <div className="admin-layout">
            <div className="admin-main-col">
              {/* Welcome Banner */}
              <div className="admin-welcome-banner">
                <div className="banner-left">
                  <h2>Welcome, Admin</h2>
                  <h3>Tambaram Station</h3>
                  <p>
                    <Sparkles size={16} style={{ color: 'hsl(var(--primary))' }} />
                    Local telemetry workspace · MEMU & suburban design prototype
                  </p>
                </div>
                <img 
                  src={trainBannerImg} 
                  alt="Suburban Train Banner" 
                  className="banner-mid-image" 
                />
                <div className="banner-right-stats">
                  <h4>Current reported data</h4>
                  <div className="banner-stat-row">
                    <span className="banner-stat-label">Configured trains</span>
                    <span className="banner-stat-value highlight">{Object.keys(trains).length}</span>
                  </div>
                  <div className="banner-stat-row">
                    <span className="banner-stat-label">Current reported count</span>
                    <span className="banner-stat-value">{currentCoaches.length ? totalReported : "—"}</span>
                  </div>
                </div>
              </div>

              {/* Platform Overview */}
              <div className="platform-overview-panel animate-fade-in card-interactive">
                <div className="platform-overview-header">
                  <div className="grid-title">
                    <h2>Platform Overview</h2>
                    <p>Latest reports from configured train IDs</p>
                  </div>
                  <select className="platform-select-dropdown" value={platformFilter} onChange={e => setPlatformFilter(e.target.value)}>
                    <option value="all">All Platforms</option>
                    <option value="p1">Platform 1</option>
                    <option value="p2">Platform 2</option>
                    <option value="p3">Platform 3</option>
                    <option value="p4">Platform 4</option>
                    <option value="p5">Platform 5</option>
                  </select>
                </div>

                <div key={animationSessionId} className="platform-tracks-list">
                  {PLATFORMS_DATA.filter(p => platformFilter === "all" || platformFilter === "p" + p.id).map((plat) => {
                    const isActive = plat.type === "active";
                    const isSelected = selectedTrainId === plat.train_id;
                    const trainObj = isActive ? trains[plat.train_id] : null;

                    return (
                  <div 
                    key={plat.id}
                    className={`admin-track-row ${isSelected ? 'selected' : ''}`}
                    onClick={() => isActive && handleSelectTrain(plat.train_id)}
                  >
                    <div className="track-info-header">
                      <span className="platform-badge">{plat.name}</span>
                      {isActive ? (
                        <>
                          <span className="train-route-label">
                            <strong>Train {trainObj.train_id}</strong>: {trainObj.origin_station} → {trainObj.destination_station}
                          </span>
                          <span className="track-status-tag status-halted">Configured</span>
                        </>
                      ) : (
                        <>
                          <span className="empty-track-info">{plat.info}</span>
                          <span className="track-status-tag status-approaching">No train halted</span>
                        </>
                      )}
                    </div>

                    {/* Render Detailed 13-Coach Layout */}
                    {isActive ? (
                      <div className={`direct-track-visualizer anim-${trainObj.direction}`}>
                        {trainObj.direction === 'ltr' && (
                              <div className="direct-engine left">
                                <span>WAP-7</span>
                              </div>
                            )}
                            
                            <div className="direct-coaches-container">
                              {trainObj.coaches.map(c => {
                                let borderClass = '';
                                if (c.is_women_only) borderClass = 'women-only';
                                else if (c.is_first_class) borderClass = 'firstclass-only';
                                else if (c.is_differently_abled) borderClass = 'disabled-only';

                                return (
                                  <div 
                                    key={c.coach_id}
                                    className={`direct-coach-block ${band(c)} ${borderClass}`}
                                    title={`Coach: ${c.coach_id} (${c.is_women_only ? 'Women' : c.is_first_class ? '1st Class' : c.is_differently_abled ? 'Divyangjan' : 'General'}) - Occupancy: ${pct(c)} · ${source(c)}`}
                                  >
                                    <div className="dc-header">{c.coach_id}</div>
                                    <div className="dc-percent">{pct(c)}</div>
                                  </div>
                                );
                              })}
                            </div>

                            {trainObj.direction === 'rtl' && (
                              <div className="direct-engine right">
                                <span>WAP-7</span>
                              </div>
                            )}
                          </div>
                        ) : (
                          <div className="empty-track-line"></div>
                        )}
                      </div>
                    );
                  })}
                </div>

                <div className="admin-legend">
                  <div className="legend-item">
                    <div className="legend-dot dot-low"></div> Low (&lt;40%)
                  </div>
                  <div className="legend-item">
                    <div className="legend-dot dot-medium"></div> Medium (40%-74%)
                  </div>
                  <div className="legend-item">
                    <div className="legend-dot dot-high"></div> High (&ge;75%)
                  </div>
                  <div className="legend-item">
                    <span className="badge badge-women" style={{ fontSize: '0.65rem', border: '1.5px solid hsl(var(--women))' }}>WOMEN (Pink Border)</span>
                  </div>
                  <div className="legend-item">
                    <span className="badge badge-firstclass" style={{ fontSize: '0.65rem', border: '1.5px solid hsl(var(--firstclass))' }}>1st CLASS (Gold Border)</span>
                  </div>
                  <div className="legend-item">
                    <span className="badge badge-disabled" style={{ fontSize: '0.65rem', border: '1.5px solid hsl(var(--disabled))' }}>DIVYANGJAN (Purple Border)</span>
                  </div>
                  <div className="legend-item">
                    <span className="badge badge-low" style={{ fontSize: '0.65rem', color: 'hsl(var(--primary))', borderColor: 'hsl(var(--primary))' }}>WAP-7 / Engine (Blue)</span>
                  </div>
                </div>
              </div>

              {/* Selected Train Deep-Dive Analysis */}
              {activeTrain && (
                <div className="selected-train-deepdive animate-fade-in card-interactive">
                  <div className="deepdive-header">
                    <div className="deepdive-train-info">
                      <h3>Train Detail Analysis: {activeTrain.train_id}</h3>
                      <p>{activeTrain.train_name}</p>
                    </div>
                    <span className="badge badge-low" style={{ textTransform: 'none' }}>
                      Platform {activeTrain.platform} • {demo ? "Demo" : apiConnected ? "API connected" : "API unavailable"}
                    </span>
                  </div>

                  {/* Dynamic Stats Grid */}
                  <div className="deepdive-stats-grid">
                    <div className="deepdive-stat-card">
                      <div className="deepdive-stat-icon">
                        <MapPin size={18} />
                      </div>
                      <div className="deepdive-stat-content">
                        <span className="deepdive-stat-label">Origin & Destination</span>
                        <span className="deepdive-stat-val" style={{ fontSize: '0.85rem' }}>
                          {activeTrain.origin_station} → {activeTrain.destination_station}
                        </span>
                      </div>
                    </div>

                    <div className="deepdive-stat-card">
                      <div className="deepdive-stat-icon">
                        <Clock size={18} />
                      </div>
                      <div className="deepdive-stat-content">
                        <span className="deepdive-stat-label">Halt Duration</span>
                        <span className="deepdive-stat-val">{activeTrain.halt_duration}</span>
                      </div>
                    </div>

                    <div className="deepdive-stat-card">
                      <div className="deepdive-stat-icon">
                        <Users size={18} />
                      </div>
                      <div className="deepdive-stat-content">
                        <span className="deepdive-stat-label">Reported passenger count</span>
                        <span className="deepdive-stat-val">
                          {activeObserved.length ? activeObserved.reduce((sum, c) => sum + c.passenger_count, 0) : "—"}
                        </span>
                      </div>
                    </div>

                    <div className="deepdive-stat-card">
                      <div className="deepdive-stat-icon">
                        <TrendingUp size={18} />
                      </div>
                      <div className="deepdive-stat-content">
                        <span className="deepdive-stat-label">Reporting coaches</span>
                        <span className="deepdive-stat-val">
                          {activeObserved.length}/{activeTrain.coaches.length}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Schematic Interactive Selection */}
                  <div className="heatmap-layout-wrapper">
                    <div className="heatmap-instruction">
                      <strong>Coach selection:</strong> Click a coach to view its actual reported metadata and source.
                    </div>
                    <div className="train-schematic-row">
                      {activeTrain.direction === 'ltr' && (
                        <div className="schematic-engine-btn left">
                          WAP-7
                        </div>
                      )}
                      
                      {activeTrain.coaches.map((c) => {
                        const isSelCoach = selectedCoachId === c.coach_id;
                        let coachTypeClass = '';
                        if (c.is_women_only) coachTypeClass = 'women';
                        else if (c.is_first_class) coachTypeClass = 'first';
                        else if (c.is_differently_abled) coachTypeClass = 'divyang';

                        return (
                          <div
                            key={c.coach_id}
                            className={`schematic-coach-btn ${band(c)} ${coachTypeClass} ${isSelCoach ? 'selected' : ''}`}
                            onClick={() => setSelectedCoachId(c.coach_id)}
                          >
                            <span className="schematic-coach-label">{c.coach_id}</span>
                            <span className="schematic-coach-percent">{pct(c)}</span>
                          </div>
                        );
                      })}

                      {activeTrain.direction === 'rtl' && (
                        <div className="schematic-engine-btn right">
                          WAP-7
                        </div>
                      )}
                    </div>

                    {activeTrain.coaches.find(c => c.coach_id === selectedCoachId) && (() => {
                      const coach = activeTrain.coaches.find(c => c.coach_id === selectedCoachId);
                      const capacity = coach.capacity || (coach.is_first_class ? 50 : coach.is_differently_abled ? 30 : 100);
                      return <div className="coach-ai-analytics">
                        <div className="ai-header">
                          <div className="ai-title">
                            <Camera size={18} />
                            <h4>Coach telemetry: {coach.coach_id}</h4>
                          </div>
                          <span className="badge badge-low" style={{textTransform:'none'}} data-testid="coach-source">{source(coach)}</span>
                        </div>
                        <div className="ai-layout-grid">
                          <div className="ai-card-info">
                            <div className="ai-card-title">Reported observation</div>
                            <div className="ai-metric-row"><span className="ai-metric-label">Data source</span><span className="ai-metric-value">{source(coach)}</span></div>
                            <div className="ai-metric-row"><span className="ai-metric-label">Last received</span><span className="ai-metric-value">{!demo && coach.observed_at ? new Date(coach.observed_at * 1000).toLocaleString() : "—"}</span></div>
                            <div className="ai-metric-row"><span className="ai-metric-label">Reported model</span><span className="ai-metric-value">{current(coach) && !demo ? coach.model_name || "Not reported" : "—"}</span></div>
                            <div className="ai-metric-row"><span className="ai-metric-label">Inference latency</span><span className="ai-metric-value">{current(coach) && !demo && coach.inference_ms != null ? coach.inference_ms + " ms" : "—"}</span></div>
                            <div className="ai-metric-row"><span className="ai-metric-label">Passengers / configured capacity</span><span className="ai-metric-value" data-testid="coach-count">{count(coach)} / {capacity}</span></div>
                          </div>
                          <div className="ai-zones-container">
                            <div className="ai-card-title">Reported coach occupancy</div>
                            <div className="ai-zone-info-row"><span className="ai-zone-label">Overall occupancy</span><strong data-testid="coach-occupancy">{pct(coach)}</strong></div>
                            <div className="ai-zone-progress-bg"><div className={"ai-zone-progress-fill " + (band(coach)==="high"?"congested":band(coach)==="medium"?"moderate":"clear")} style={{width: current(coach) ? coach.occupancy_percentage + "%" : "0%"}} /></div>
                            <p className="telemetry-note">Occupancy is based on the configured capacity and reported count. Zone density, luggage, passenger flow, and seat positions are not measured by the current edge pipeline.</p>
                          </div>
                        </div>
                      </div>;
                    })()}
                  </div>
                </div>
              )}
            </div>

            {/* Sidebar Column */}
            <div className="admin-sidebar-col">
              {/* Live Alerts Widget */}
              <div className="sidebar-widget glass card-interactive animate-fade-in">
                <div className="widget-header">
                  <h3>{demo ? "Demo alerts" : "Reported occupancy alerts"}</h3>
                  <span className="widget-badge">{activeAlerts.length}</span>
                </div>
                <div className="sidebar-alerts-list">
                  {activeAlerts.length > 0 ? activeAlerts.map((alert) => (
                    <div key={alert.id} className="sidebar-alert-item">
                      <div className="alert-icon-red">
                        <AlertTriangle size={18} />
                      </div>
                      <div className="alert-item-content">
                        <div className="alert-item-top">
                          <span className="alert-item-title">{alert.coach}</span>
                          <span className="alert-item-time">{alert.time}</span>
                        </div>
                        <span className="alert-item-desc">
                          {alert.desc}
                        </span>
                      </div>
                    </div>
                  )) : (
                    <div className="empty-track-info" style={{ textAlign: 'center', padding: '1rem' }}>
                      No fresh high-occupancy reports available.
                    </div>
                  )}
                </div>
                <span className="widget-link-red">Only current reports are included</span>
              </div>

              {/* Camera Status Donut Widget */}
              <div className="sidebar-widget glass card-interactive animate-fade-in">
                <div className="widget-header">
                  <h3>Camera Reports</h3>
                  <span className="camera-ratio-text" style={{ color: onlineCameras > 0 ? 'hsl(var(--success))' : 'hsl(var(--warning))' }}>
                    {onlineCameras} fresh / {totalCameras} configured
                  </span>
                </div>
                <div className="donut-chart-container">
                  <svg viewBox="0 0 36 36" className="circular-chart">
                    <path className="circle-bg"
                      d="M18 2.0845
                        a 15.9155 15.9155 0 0 1 0 31.831
                        a 15.9155 15.9155 0 0 1 0 -31.831"
                    />
                    <path className="circle-fill-green"
                      strokeDasharray={`${cameraOnlinePercentage}, 100`}
                      style={{ stroke: onlineCameras > 0 ? 'hsl(var(--success))' : 'hsl(var(--warning))' }}
                      d="M18 2.0845
                        a 15.9155 15.9155 0 0 1 0 31.831
                        a 15.9155 15.9155 0 0 1 0 -31.831"
                    />
                  </svg>
                  <div className="donut-legend">
                    <div className="donut-legend-item">
                      <span className="donut-dot green"></span> {onlineCameras} Fresh camera reports
                    </div>
                    <div className="donut-legend-item">
                      <span className="donut-dot red"></span> {totalCameras - onlineCameras} No fresh camera report
                    </div>
                  </div>
                </div>
                <span className="widget-link-blue">Counted from recent camera-source reports</span>
              </div>

              {/* System Health Widget */}
              <div className="sidebar-widget glass card-interactive animate-fade-in">
                <div className="widget-header">
                  <h3>System Health</h3>
                </div>
                <div className="system-health-list">
                  <div className="health-row">
                    <div className="health-row-label">
                      <span className="donut-dot green"></span> Edge camera reports
                    </div>
                    <span className="health-row-val">{onlineCameras}/{totalCameras} fresh</span>
                  </div>
                  <div className="health-row">
                    <div className="health-row-label">
                      <span className="donut-dot green"></span> Server
                    </div>
                    <span className="health-row-val">{apiConnected ? "Online" : demo ? "Not used" : "Offline"}</span>
                  </div>
                  <div className="health-row">
                    <div className="health-row-label">
                      <span className="donut-dot green"></span> Database
                    </div>
                    <span className="health-row-val">{health?.database === "online" ? "Online" : "Unknown"}</span>
                  </div>
                  <div className="health-row">
                    <div className="health-row-label">
                      <span className="donut-dot green"></span> Network
                    </div>
                    <span className="health-row-val">{apiConnected ? "Local API reachable" : "Not verified"}</span>
                  </div>
                </div>
                <span className="widget-link-blue">No production railway connection is claimed</span>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Footer */}
      <footer className="footer-bar">
        <span>RailVision · student engineering prototype (not affiliated with Indian Railways)</span>
        <span>{apiText}</span>
      </footer>
    </div>
  );
}

export default App;
