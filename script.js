/* ═══════════════════════════════════════════════════════════
   NEURAL SCAN SYSTEM — Application Logic
   ═══════════════════════════════════════════════════════════ */

(function () {
  'use strict';

  // ── State ──
  const state = {
    mode: 'STANDBY',       // STANDBY | LIVE | IMAGE
    webcamActive: false,
    scanning: false,
    sessionStart: Date.now(),
    facesDetected: 0,
    totalConfidence: 0,
    logEntries: [],
    activeFilter: 'all',
    stream: null,
  };

  // ── Sample Identity Database ──
  const IDENTITIES = [
    { name: 'AGENT NAKAMURA', clearance: 'LEVEL-4', id: 'NK-7734' },
    { name: 'DR. ELENA VOSS', clearance: 'LEVEL-5', id: 'EV-2019' },
    { name: 'OPR. JAMES COLE', clearance: 'LEVEL-3', id: 'JC-5581' },
    { name: 'DIR. SARAH CHEN', clearance: 'LEVEL-6', id: 'SC-0012' },
    { name: 'CPL. MARCOS REYES', clearance: 'LEVEL-2', id: 'MR-8847' },
    { name: 'TECH. YUKI TANAKA', clearance: 'LEVEL-3', id: 'YT-3309' },
    { name: 'SGT. ALEX WRIGHT', clearance: 'LEVEL-3', id: 'AW-6621' },
  ];

  // ── DOM References ──
  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => document.querySelectorAll(sel);

  const dom = {
    headerDatetime:   $('#headerDatetime'),
    statusBadge:      $('#statusBadge'),
    btnUpload:        $('#btnUpload'),
    btnWebcam:        $('#btnWebcam'),
    btnScan:          $('#btnScan'),
    webcamLabel:      $('#webcamLabel'),
    fileInput:        $('#fileInput'),
    feedViewport:     $('#feedViewport'),
    feedPlaceholder:  $('#feedPlaceholder'),
    videoFeed:        $('#videoFeed'),
    uploadedImage:    $('#uploadedImage'),
    overlayCanvas:    $('#overlayCanvas'),
    detectionsOverlay:$('#detectionsOverlay'),
    scanLine:         $('#scanLine'),
    logEntries:       $('#logEntries'),
    logEmpty:         $('#logEmpty'),
    logCount:         $('#logCount'),
    btnExportLog:     $('#btnExportLog'),
    btnClearLog:      $('#btnClearLog'),
    // Stats
    statFaces:        $('#statFaces'),
    statConfidence:   $('#statConfidence'),
    statMode:         $('#statMode'),
    statLatency:      $('#statLatency'),
    statSession:      $('#statSession'),
    feedResolution:   $('#feedResolution'),
    feedFps:          $('#feedFps'),
    feedMode:         $('#feedMode'),
    feedTimestamp:     $('#feedTimestamp'),
  };

  // ── Utilities ──
  function formatTime(date) {
    return date.toLocaleTimeString('en-US', { hour12: false });
  }

  function formatDate(date) {
    return date.toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: '2-digit',
    }).toUpperCase();
  }

  function formatDuration(ms) {
    const s = Math.floor(ms / 1000) % 60;
    const m = Math.floor(ms / 60000) % 60;
    const h = Math.floor(ms / 3600000);
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  function randomBetween(min, max) {
    return Math.random() * (max - min) + min;
  }

  function randomInt(min, max) {
    return Math.floor(randomBetween(min, max));
  }

  // ── Clock / Session Timer ──
  function updateClock() {
    const now = new Date();
    dom.headerDatetime.textContent = `${formatDate(now)} ${formatTime(now)}`;
    dom.feedTimestamp.textContent = `T: ${formatTime(now)}`;
    dom.statSession.textContent = formatDuration(Date.now() - state.sessionStart);
  }

  setInterval(updateClock, 1000);
  updateClock();

  // ── Mode Management ──
  function setMode(mode) {
    state.mode = mode;
    dom.statMode.textContent = mode;
    dom.feedMode.textContent = `MODE: ${mode}`;

    // Mode color
    if (mode === 'LIVE') {
      dom.statMode.style.color = '#39ff14';
    } else if (mode === 'IMAGE') {
      dom.statMode.style.color = '#00f5ff';
    } else {
      dom.statMode.style.color = '#ffb700';
    }
  }

  // ── Stats Update ──
  function updateStats() {
    dom.statFaces.textContent = state.facesDetected;
    dom.logCount.textContent = state.logEntries.length;

    if (state.facesDetected > 0) {
      const avg = (state.totalConfidence / state.facesDetected).toFixed(1);
      dom.statConfidence.textContent = `${avg}%`;
    } else {
      dom.statConfidence.textContent = '--';
    }
  }

  // ── Webcam ──
  async function startWebcam() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: 'user' },
        audio: false,
      });

      state.stream = stream;
      state.webcamActive = true;

      dom.videoFeed.srcObject = stream;
      dom.videoFeed.classList.add('active');
      dom.uploadedImage.classList.remove('active');
      dom.feedPlaceholder.classList.add('hidden');
      dom.detectionsOverlay.innerHTML = '';

      dom.btnWebcam.classList.add('active');
      dom.webcamLabel.textContent = 'STOP WEBCAM';

      setMode('LIVE');

      // Update resolution display
      dom.videoFeed.addEventListener('loadedmetadata', () => {
        dom.feedResolution.textContent = `RES: ${dom.videoFeed.videoWidth}x${dom.videoFeed.videoHeight}`;
        dom.feedFps.textContent = 'FPS: 30';
      }, { once: true });

    } catch (err) {
      console.warn('Webcam access denied or not available:', err);
      alert('Could not access webcam. Please ensure camera permissions are granted.');
    }
  }

  function stopWebcam() {
    if (state.stream) {
      state.stream.getTracks().forEach(track => track.stop());
      state.stream = null;
    }
    state.webcamActive = false;

    dom.videoFeed.srcObject = null;
    dom.videoFeed.classList.remove('active');
    dom.btnWebcam.classList.remove('active');
    dom.webcamLabel.textContent = 'START WEBCAM';

    dom.feedResolution.textContent = 'RES: --';
    dom.feedFps.textContent = 'FPS: --';

    if (!dom.uploadedImage.classList.contains('active')) {
      dom.feedPlaceholder.classList.remove('hidden');
      setMode('STANDBY');
    }
  }

  // ── Image Upload ──
  function handleImageUpload(file) {
    if (!file || !file.type.startsWith('image/')) return;

    // Stop webcam if active
    if (state.webcamActive) stopWebcam();

    const reader = new FileReader();
    reader.onload = (e) => {
      dom.uploadedImage.src = e.target.result;
      dom.uploadedImage.classList.add('active');
      dom.videoFeed.classList.remove('active');
      dom.feedPlaceholder.classList.add('hidden');
      dom.detectionsOverlay.innerHTML = '';

      setMode('IMAGE');

      dom.uploadedImage.addEventListener('load', () => {
        dom.feedResolution.textContent = `RES: ${dom.uploadedImage.naturalWidth}x${dom.uploadedImage.naturalHeight}`;
        dom.feedFps.textContent = 'FPS: --';
      }, { once: true });
    };
    reader.readAsDataURL(file);
  }

  // ── Scan Animation ──
  function triggerScan() {
    if (state.scanning) return;
    if (state.mode === 'STANDBY') {
      // If no input, show demo scan
      runDemoScan();
      return;
    }

    state.scanning = true;
    dom.btnScan.classList.add('scanning');

    // Clear previous detections
    dom.detectionsOverlay.innerHTML = '';

    // Start scan line animation
    dom.scanLine.classList.remove('active');
    // Force reflow
    void dom.scanLine.offsetWidth;
    dom.scanLine.classList.add('active');

    // Simulate processing latency
    const latency = randomInt(120, 350);
    dom.statLatency.textContent = `${latency} ms`;

    // Generate detections after scan completes
    setTimeout(() => {
      generateDetections();
      state.scanning = false;
      dom.btnScan.classList.remove('scanning');
    }, 2100);
  }

  // Demo scan when no feed is active
  function runDemoScan() {
    state.scanning = true;
    dom.btnScan.classList.add('scanning');

    // Start scan line animation
    dom.scanLine.classList.remove('active');
    void dom.scanLine.offsetWidth;
    dom.scanLine.classList.add('active');

    const latency = randomInt(180, 420);
    dom.statLatency.textContent = `${latency} ms`;

    setTimeout(() => {
      generateDetections();
      state.scanning = false;
      dom.btnScan.classList.remove('scanning');
    }, 2100);
  }

  // ── Generate Simulated Detections ──
  function generateDetections() {
    const numFaces = randomInt(1, 4); // 1-3 faces
    const viewportRect = dom.feedViewport.getBoundingClientRect();

    for (let i = 0; i < numFaces; i++) {
      const delay = i * 300;
      setTimeout(() => createDetection(viewportRect, i, numFaces), delay);
    }
  }

  function createDetection(viewportRect, index, total) {
    const isIdentified = Math.random() > 0.3; // 70% chance identified
    const confidence = isIdentified
      ? randomBetween(85, 99.9)
      : randomBetween(45, 75);

    const identity = isIdentified
      ? IDENTITIES[randomInt(0, IDENTITIES.length)]
      : { name: 'UNKNOWN SUBJECT', clearance: 'N/A', id: `UNK-${randomInt(1000, 9999)}` };

    // Calculate face box position (avoid overlap)
    const vpWidth = dom.feedViewport.clientWidth;
    const vpHeight = dom.feedViewport.clientHeight;

    const boxW = randomInt(80, 140);
    const boxH = randomInt(90, 150);

    // Distribute faces across the viewport
    const segmentWidth = vpWidth / total;
    const baseX = segmentWidth * index;
    const x = baseX + randomBetween(20, segmentWidth - boxW - 20);
    const y = randomBetween(60, vpHeight - boxH - 60);

    // Create face box element
    const faceBox = document.createElement('div');
    faceBox.className = 'face-box';
    faceBox.style.left = `${x}px`;
    faceBox.style.top = `${y}px`;
    faceBox.style.width = `${boxW}px`;
    faceBox.style.height = `${boxH}px`;

    if (!isIdentified) {
      faceBox.style.borderColor = '#ff3b5c';
      faceBox.style.boxShadow = '0 0 12px rgba(255, 59, 92, 0.2)';
    }

    // Label
    const label = document.createElement('div');
    label.className = 'face-box-label';
    label.textContent = identity.name;
    if (!isIdentified) {
      label.style.background = 'rgba(255, 59, 92, 0.15)';
      label.style.borderColor = '#cc2e48';
      label.style.color = '#ff3b5c';
    }
    faceBox.appendChild(label);

    // Confidence score
    const score = document.createElement('div');
    score.className = `face-box-score ${confidence < 80 ? 'low-confidence' : ''}`;
    score.textContent = `MATCH: ${confidence.toFixed(1)}%`;
    faceBox.appendChild(score);

    dom.detectionsOverlay.appendChild(faceBox);

    // Update state
    state.facesDetected++;
    state.totalConfidence += confidence;
    updateStats();

    // Add log entry
    addLogEntry({
      name: identity.name,
      id: identity.id,
      clearance: identity.clearance,
      confidence: confidence,
      status: isIdentified ? 'identified' : 'unknown',
      timestamp: new Date(),
    });
  }

  // ── Log Entries ──
  function addLogEntry(entry) {
    state.logEntries.unshift(entry);
    dom.logEmpty.classList.add('hidden');
    renderLogEntries();
    updateStats();
  }

  function renderLogEntries() {
    // Filter entries
    const filtered = state.activeFilter === 'all'
      ? state.logEntries
      : state.logEntries.filter(e => e.status === state.activeFilter);

    // Build HTML
    const entriesHTML = filtered.map((entry, i) => {
      const initials = entry.name.split(' ').map(w => w[0]).join('').slice(0, 2);
      const statusClass = entry.status === 'identified' ? 'status-chip--identified' : 'status-chip--unknown';
      const statusLabel = entry.status.toUpperCase();
      const scoreClass = entry.confidence < 80 ? 'low' : '';

      return `
        <div class="log-entry" data-status="${entry.status}">
          <div class="log-entry-avatar">${initials}</div>
          <div class="log-entry-info">
            <div class="log-entry-name">
              ${entry.name}
              <span class="status-chip ${statusClass}">${statusLabel}</span>
            </div>
            <div class="log-entry-meta">
              <span class="log-entry-score ${scoreClass}">${entry.confidence.toFixed(1)}%</span>
              <span>•</span>
              <span>ID: ${entry.id}</span>
              <span>•</span>
              <span class="log-entry-time">${formatTime(entry.timestamp)}</span>
            </div>
          </div>
        </div>
      `;
    }).join('');

    // Preserve empty state reference
    const emptyEl = dom.logEmpty.cloneNode(true);
    dom.logEntries.innerHTML = entriesHTML;

    if (filtered.length === 0) {
      emptyEl.classList.remove('hidden');
      dom.logEntries.appendChild(emptyEl);
    }
  }

  // ── Filter Chips ──
  function initFilters() {
    $$('.filter-chip').forEach(chip => {
      chip.addEventListener('click', () => {
        $$('.filter-chip').forEach(c => c.classList.remove('filter-chip--active'));
        chip.classList.add('filter-chip--active');
        state.activeFilter = chip.dataset.filter;
        renderLogEntries();
      });
    });
  }

  // ── Export Log ──
  function exportLog() {
    if (state.logEntries.length === 0) return;

    const lines = [
      '═══════════════════════════════════════════════════════',
      '  NEURAL SCAN SYSTEM // Recognition Log Export',
      `  Generated: ${new Date().toISOString()}`,
      `  Total Entries: ${state.logEntries.length}`,
      '═══════════════════════════════════════════════════════',
      '',
    ];

    state.logEntries.forEach((entry, i) => {
      lines.push(`[${String(i + 1).padStart(3, '0')}] ${entry.name}`);
      lines.push(`      Status: ${entry.status.toUpperCase()}`);
      lines.push(`      Confidence: ${entry.confidence.toFixed(1)}%`);
      lines.push(`      ID: ${entry.id}`);
      lines.push(`      Clearance: ${entry.clearance}`);
      lines.push(`      Time: ${entry.timestamp.toISOString()}`);
      lines.push('');
    });

    const blob = new Blob([lines.join('\n')], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `neural-scan-log-${Date.now()}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  }

  // ── Clear Log ──
  function clearLog() {
    state.logEntries = [];
    state.facesDetected = 0;
    state.totalConfidence = 0;
    dom.detectionsOverlay.innerHTML = '';
    dom.logEmpty.classList.remove('hidden');
    dom.logEntries.innerHTML = '';
    dom.logEntries.appendChild(dom.logEmpty);
    updateStats();
    dom.statLatency.textContent = '-- ms';
  }

  // ── Drag and Drop ──
  function initDragDrop() {
    const viewport = dom.feedViewport;

    viewport.addEventListener('dragover', (e) => {
      e.preventDefault();
      viewport.style.borderColor = 'var(--cyan)';
      viewport.style.boxShadow = '0 0 30px rgba(0, 245, 255, 0.15)';
    });

    viewport.addEventListener('dragleave', () => {
      viewport.style.borderColor = '';
      viewport.style.boxShadow = '';
    });

    viewport.addEventListener('drop', (e) => {
      e.preventDefault();
      viewport.style.borderColor = '';
      viewport.style.boxShadow = '';

      const file = e.dataTransfer.files[0];
      if (file) handleImageUpload(file);
    });
  }

  // ── Keyboard Shortcuts ──
  function initKeyboard() {
    document.addEventListener('keydown', (e) => {
      if (e.key === 's' || e.key === 'S') {
        if (!e.ctrlKey && !e.metaKey) {
          e.preventDefault();
          triggerScan();
        }
      }
      if (e.key === 'w' || e.key === 'W') {
        if (!e.ctrlKey && !e.metaKey) {
          e.preventDefault();
          if (state.webcamActive) stopWebcam();
          else startWebcam();
        }
      }
    });
  }

  // ── Simulated FPS Counter ──
  let fpsCounter = 0;
  function updateFps() {
    if (state.mode === 'LIVE') {
      const fps = randomInt(28, 32);
      dom.feedFps.textContent = `FPS: ${fps}`;
    }
  }
  setInterval(updateFps, 1000);

  // ── Initialize ──
  function init() {
    // Button events
    dom.btnUpload.addEventListener('click', () => dom.fileInput.click());
    dom.fileInput.addEventListener('change', (e) => {
      if (e.target.files[0]) handleImageUpload(e.target.files[0]);
    });

    dom.btnWebcam.addEventListener('click', () => {
      if (state.webcamActive) stopWebcam();
      else startWebcam();
    });

    dom.btnScan.addEventListener('click', triggerScan);
    dom.btnExportLog.addEventListener('click', exportLog);
    dom.btnClearLog.addEventListener('click', clearLog);

    initFilters();
    initDragDrop();
    initKeyboard();

    // Set initial mode
    setMode('STANDBY');
  }

  // Boot sequence
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

})();
