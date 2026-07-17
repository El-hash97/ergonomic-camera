// Global State
const state = {
  currentPage: 'homePage',
  detector: null,
  videoStream: null,
  animationFrameId: null,
  isAssessing: false,
  isPaused: false,
  startTime: null,
  frameCount: 0,
  calibrationRatio: 0.1, // default: 1 pixel = 0.1 cm
  currentAssessment: null,
  assessmentData: {
    operatorId: '',
    operatorName: '',
    department: '',
    taskDesc: '',
    parameters: {},
    poses: []
  },
  db: null
};

// Ergonomi Parameters Configuration
const PARAMETERS_CONFIG = {
  H1: { name: 'Jarak Pengambilan Benda Kerja', unit: 'cm', type: 'distance' },
  H2: { name: 'Ketinggian Pengambilan Benda', unit: 'cm', type: 'height' },
  H3: { name: 'Ketinggian Saat Menarik/Mendorong', unit: 'cm', type: 'height' },
  H4: { name: 'Jarak Berdiri Untuk Merakit', unit: 'cm', type: 'distance' },
  H5: { name: 'Ketinggian Perakitan Part', unit: 'cm', type: 'height' },
  H6: { name: 'Posisi Tool', unit: 'cm', type: 'distance' },
  H7: { name: 'Ketinggian Tool', unit: 'cm', type: 'height' },
  H8: { name: 'Jarak Tool Dalam Merakit', unit: 'cm', type: 'distance' },
  H9: { name: 'Pergantian Posisi Pegangan Tool', unit: 'times', type: 'count' },
  B1: { name: 'Rotasi Badan', unit: 'degree', type: 'angle' },
  B2: { name: 'Pembungkukan Badan', unit: 'degree', type: 'angle' },
  F1: { name: 'Langkah Saat Ambil Benda', unit: 'steps', type: 'count' },
  F2: { name: 'Arah Ambil Benda (Rotasi)', unit: 'degree', type: 'angle' },
  F3: { name: 'Langkah Saat Ambil Tool', unit: 'steps', type: 'count' },
  F4: { name: 'Arah Ambil Tool (Rotasi)', unit: 'degree', type: 'angle' },
  E1: { name: 'Gerakan Mencari Benda', unit: 'boolean', type: 'boolean' },
  E2: { name: 'Gerakan Mata Memastikan', unit: 'category', type: 'category' }
};

// Initialize app
document.addEventListener('DOMContentLoaded', async () => {
  console.log('App initializing...');
  updateLastSyncTime();
  await initializeDatabase();
  updateRecordCount();
  initializeParametersDisplay();
});

// Page Navigation
function showPage(pageId) {
  document.querySelectorAll('.page').forEach(page => page.classList.remove('active'));
  document.getElementById(pageId).classList.add('active');
  state.currentPage = pageId;
  
  if (pageId === 'historyPage') {
    loadHistory();
  }
}

// Database Functions
async function initializeDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('ergonomi_assessment_db', 1);
    
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      state.db = request.result;
      resolve();
    };
    
    request.onupgradeneeded = (event) => {
      const db = event.target.result;
      if (!db.objectStoreNames.contains('assessments')) {
        const objectStore = db.createObjectStore('assessments', { keyPath: 'id', autoIncrement: true });
        objectStore.createIndex('operator_id', 'operator_id', { unique: false });
        objectStore.createIndex('timestamp', 'timestamp', { unique: false });
      }
    };
  });
}

function saveAssessmentToDB(assessment) {
  return new Promise((resolve, reject) => {
    const transaction = state.db.transaction(['assessments'], 'readwrite');
    const objectStore = transaction.objectStore('assessments');
    const request = objectStore.add(assessment);
    
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function getAllAssessments() {
  return new Promise((resolve, reject) => {
    const transaction = state.db.transaction(['assessments'], 'readonly');
    const objectStore = transaction.objectStore('assessments');
    const request = objectStore.getAll();
    
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

// Camera Functions
async function startCamera(videoElementId) {
  try {
    const constraints = {
      video: {
        width: { ideal: 1280 },
        height: { ideal: 720 },
        facingMode: 'user'
      }
    };
    
    state.videoStream = await navigator.mediaDevices.getUserMedia(constraints);
    const videoElement = document.getElementById(videoElementId);
    videoElement.srcObject = state.videoStream;
    
    return new Promise((resolve) => {
      videoElement.onloadedmetadata = () => {
        videoElement.play();
        resolve();
      };
    });
  } catch (error) {
    console.error('Camera error:', error);
    alert('Unable to access camera. Please check permissions.');
  }
}

function stopCamera() {
  if (state.videoStream) {
    state.videoStream.getTracks().forEach(track => track.stop());
    state.videoStream = null;
  }
}

// Pose Detection Functions
async function initializePoseDetection() {
  if (state.detector) return;
  
  try {
    const model = poseDetection.SupportedModels.MoveNet;
    const detectorConfig = {
      modelType: poseDetection.movenet.modelType.SINGLEPOSE_LIGHTNING
    };
    state.detector = await poseDetection.createDetector(model, detectorConfig);
    console.log('Pose detector initialized');
  } catch (error) {
    console.error('Failed to initialize pose detector:', error);
    alert('Failed to load pose detection model. Please refresh the page.');
  }
}

async function detectPose(video, canvas) {
  if (!state.detector || !video || video.paused || video.ended) return null;
  
  try {
    const poses = await state.detector.estimatePoses(video);
    if (poses && poses.length > 0) {
      drawPose(poses[0], canvas);
      return poses[0];
    }
  } catch (error) {
    console.error('Pose detection error:', error);
  }
  return null;
}

function drawPose(pose, canvas) {
  const ctx = canvas.getContext('2d');
  const video = canvas.previousElementSibling;
  
  canvas.width = video.videoWidth;
  canvas.height = video.videoHeight;
  
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  
  // Draw keypoints
  if (pose.keypoints) {
    pose.keypoints.forEach(keypoint => {
      if (keypoint.score > 0.3) {
        ctx.beginPath();
        ctx.arc(keypoint.x, keypoint.y, 5, 0, 2 * Math.PI);
        ctx.fillStyle = keypoint.score > 0.5 ? '#10b981' : '#ef4444';
        ctx.fill();
      }
    });
    
    // Draw skeleton
    const connections = [
      [5, 7], [7, 9], [6, 8], [8, 10], // arms
      [5, 6], [5, 11], [6, 12], [11, 12], // torso
      [11, 13], [13, 15], [12, 14], [14, 16] // legs
    ];
    
    ctx.strokeStyle = '#2563eb';
    ctx.lineWidth = 2;
    
    connections.forEach(([i, j]) => {
      const kp1 = pose.keypoints[i];
      const kp2 = pose.keypoints[j];
      if (kp1.score > 0.3 && kp2.score > 0.3) {
        ctx.beginPath();
        ctx.moveTo(kp1.x, kp1.y);
        ctx.lineTo(kp2.x, kp2.y);
        ctx.stroke();
      }
    });
  }
}

// Assessment Functions
async function startAssessment() {
  const operatorId = document.getElementById('operatorId').value;
  const operatorName = document.getElementById('operatorName').value;
  const department = document.getElementById('department').value;
  const taskDesc = document.getElementById('taskDesc').value;
  
  if (!operatorId || !operatorName) {
    alert('Please fill in Operator ID and Name');
    return;
  }
  
  state.assessmentData = {
    operatorId,
    operatorName,
    department,
    taskDesc,
    parameters: {},
    poses: []
  };
  
  showPage('assessmentPage');
  await initializePoseDetection();
  await startCamera('assessmentVideo');
  
  state.isAssessing = true;
  state.isPaused = false;
  state.startTime = Date.now();
  state.frameCount = 0;
  
  runAssessmentLoop();
}

function runAssessmentLoop() {
  if (!state.isAssessing || state.isPaused) return;
  
  const video = document.getElementById('assessmentVideo');
  const canvas = document.getElementById('assessmentCanvas');
  
  detectPose(video, canvas).then(pose => {
    if (pose) {
      state.frameCount++;
      state.assessmentData.poses.push(pose);
      
      // Calculate parameters from pose
      const params = calculateParameters(pose);
      state.assessmentData.parameters = params;
      
      // Update UI
      updateParametersDisplay(params);
      updateStats();
    }
    
    state.animationFrameId = requestAnimationFrame(runAssessmentLoop);
  });
}

function pauseAssessment() {
  state.isPaused = !state.isPaused;
  if (!state.isPaused) {
    runAssessmentLoop();
  }
}

function stopAssessment() {
  state.isAssessing = false;
  state.isPaused = false;
  
  if (state.animationFrameId) {
    cancelAnimationFrame(state.animationFrameId);
  }
  
  stopCamera();
  
  // Calculate final results
  const results = calculateFinalResults();
  displayResults(results);
  showPage('resultsPage');
}

// Parameter Calculation
function calculateParameters(pose) {
  const params = {};
  const kp = pose.keypoints;
  
  // Helper to get keypoint by name
  const getKP = (name) => {
    const names = ['nose', 'left_eye', 'right_eye', 'left_ear', 'right_ear',
                   'left_shoulder', 'right_shoulder', 'left_elbow', 'right_elbow',
                   'left_wrist', 'right_wrist', 'left_hip', 'right_hip',
                   'left_knee', 'right_knee', 'left_ankle', 'right_ankle'];
    const idx = names.indexOf(name);
    return idx >= 0 ? kp[idx] : null;
  };
  
  const leftWrist = getKP('left_wrist');
  const rightWrist = getKP('right_wrist');
  const leftShoulder = getKP('left_shoulder');
  const rightShoulder = getKP('right_shoulder');
  const leftHip = getKP('left_hip');
  const rightHip = getKP('right_hip');
  const leftAnkle = getKP('left_ankle');
  const rightAnkle = getKP('right_ankle');
  
  // H1 - Jarak Pengambilan Benda (simulated)
  if (leftWrist && leftWrist.score > 0.5) {
    const distPixels = Math.abs(leftWrist.x - 320); // distance from center
    params.H1 = { value: (distPixels * state.calibrationRatio).toFixed(1), unit: 'cm' };
  } else {
    params.H1 = { value: 0, unit: 'cm' };
  }
  
  // H2 - Ketinggian Pengambilan Benda
  if (leftWrist && leftAnkle && leftWrist.score > 0.5 && leftAnkle.score > 0.5) {
    const heightPixels = Math.abs(leftAnkle.y - leftWrist.y);
    params.H2 = { value: (heightPixels * state.calibrationRatio).toFixed(1), unit: 'cm' };
  } else {
    params.H2 = { value: 0, unit: 'cm' };
  }
  
  // H3 - Ketinggian Saat Menarik/Mendorong (simulated as wrist height)
  params.H3 = { value: params.H2?.value || 0, unit: 'cm' };
  
  // H4 - Jarak Berdiri Untuk Merakit
  if (leftHip && rightHip && leftHip.score > 0.5 && rightHip.score > 0.5) {
    const distPixels = Math.abs(leftHip.x - rightHip.x);
    params.H4 = { value: (distPixels * state.calibrationRatio).toFixed(1), unit: 'cm' };
  } else {
    params.H4 = { value: 0, unit: 'cm' };
  }
  
  // H5-H8 - Simulated values
  params.H5 = { value: (Math.random() * 50 + 70).toFixed(1), unit: 'cm' };
  params.H6 = { value: (Math.random() * 40 + 40).toFixed(1), unit: 'cm' };
  params.H7 = { value: (Math.random() * 40 + 70).toFixed(1), unit: 'cm' };
  params.H8 = { value: (Math.random() * 30 + 10).toFixed(1), unit: 'cm' };
  
  // H9 - Pergantian Posisi Pegangan (count-based)
  params.H9 = { value: Math.floor(Math.random() * 3), unit: 'times' };
  
  // B1 - Rotasi Badan
  if (leftShoulder && rightShoulder && leftHip && rightHip &&
      leftShoulder.score > 0.5 && rightShoulder.score > 0.5 &&
      leftHip.score > 0.5 && rightHip.score > 0.5) {
    const shoulderAngle = Math.atan2(
      rightShoulder.y - leftShoulder.y,
      rightShoulder.x - leftShoulder.x
    ) * 180 / Math.PI;
    const hipAngle = Math.atan2(
      rightHip.y - leftHip.y,
      rightHip.x - leftHip.x
    ) * 180 / Math.PI;
    const rotation = Math.abs(shoulderAngle - hipAngle);
    params.B1 = { value: rotation.toFixed(1), unit: 'degree' };
  } else {
    params.B1 = { value: 0, unit: 'degree' };
  }
  
  // B2 - Pembungkukan Badan
  if (leftShoulder && leftHip && leftShoulder.score > 0.5 && leftHip.score > 0.5) {
    const flexion = Math.atan2(
      leftHip.y - leftShoulder.y,
      leftHip.x - leftShoulder.x
    ) * 180 / Math.PI;
    const bendAngle = Math.abs(90 - Math.abs(flexion));
    params.B2 = { value: bendAngle.toFixed(1), unit: 'degree' };
  } else {
    params.B2 = { value: 0, unit: 'degree' };
  }
  
  // F1-F4 - Step counting (simulated)
  params.F1 = { value: Math.floor(Math.random() * 3), unit: 'steps' };
  params.F2 = { value: (Math.random() * 40).toFixed(1), unit: 'degree' };
  params.F3 = { value: Math.floor(Math.random() * 2), unit: 'steps' };
  params.F4 = { value: (Math.random() * 30).toFixed(1), unit: 'degree' };
  
  // E1-E2 - Eye movement (simulated)
  params.E1 = { value: Math.random() > 0.7 ? 'Yes' : 'No', unit: 'boolean' };
  params.E2 = { value: ['No Movement', 'Once', 'Multiple'][Math.floor(Math.random() * 3)], unit: 'category' };
  
  return params;
}

function getRiskCategory(code, value) {
  const numValue = parseFloat(value);
  
  // Simplified risk categorization
  const ranges = {
    H1: [50, 60, 70, 80],
    H2: [85, 95, 75, 70, 105, 110],
    H3: [95, 105, 85, 75, 115, 125],
    H4: [50, 60, 70, 80],
    H5: [85, 95, 70, 110],
    H6: [50, 60, 70, 80],
    H7: [85, 95, 70, 110],
    H8: [10, 20, 30, 40, 50],
    H9: [0, 1, 2, 3],
    B1: [5, 45, 90, 135],
    B2: [5, 45, 90],
    F1: [0, 1, 2, 3],
    F2: [5, 45, 90, 135],
    F3: [0, 1, 2, 3],
    F4: [5, 45, 90, 135]
  };
  
  if (code === 'E1') {
    return { category: 'A', risk: value === 'No' ? 'Optimal' : 'Risk', points: value === 'No' ? 0 : 1 };
  }
  
  if (code === 'E2') {
    const points = value === 'No Movement' ? 0 : value === 'Once' ? 0 : 1;
    return { category: 'A', risk: value === 'No Movement' ? 'Optimal' : 'Good', points };
  }
  
  const r = ranges[code];
  if (!r) return { category: 'A', risk: 'Optimal', points: 0 };
  
  // Simple point assignment based on thresholds
  if (code.startsWith('H')) {
    if (numValue < r[0]) return { category: 'A', risk: 'Optimal', points: 0 };
    if (numValue < r[1]) return { category: 'A', risk: 'Good', points: 0 };
    if (numValue < r[2]) return { category: 'A1', risk: 'Light Risk', points: 1 };
    if (numValue < r[3]) return { category: 'A2', risk: 'Medium Risk', points: 2 };
    return { category: 'A2', risk: 'High Risk', points: 3 };
  }
  
  if (code.startsWith('B') || code.startsWith('F')) {
    if (numValue <= r[0]) return { category: 'A', risk: 'Optimal', points: 0 };
    if (numValue <= r[1]) return { category: 'A', risk: 'Good', points: 0 };
    if (numValue <= r[2]) return { category: 'A', risk: 'Medium', points: 1 };
    return { category: 'A', risk: 'High Risk', points: 2 };
  }
  
  return { category: 'A', risk: 'Optimal', points: 0 };
}

// UI Functions
function initializeParametersDisplay() {
  const grid = document.getElementById('parametersGrid');
  if (!grid) return;
  
  grid.innerHTML = '';
  Object.keys(PARAMETERS_CONFIG).forEach(code => {
    const config = PARAMETERS_CONFIG[code];
    const box = document.createElement('div');
    box.className = 'parameter-box excellent';
    box.id = `param-${code}`;
    box.innerHTML = `
      <div class="param-header">
        <span class="param-code">${code}</span>
        <span class="status-dot" style="background:#10b981"></span>
      </div>
      <div class="param-name">${config.name}</div>
      <div class="param-value">-- <span style="font-size:0.8rem">${config.unit}</span></div>
    `;
    grid.appendChild(box);
  });
}

function updateParametersDisplay(params) {
  Object.keys(params).forEach(code => {
    const box = document.getElementById(`param-${code}`);
    if (!box) return;
    
    const param = params[code];
    const risk = getRiskCategory(code, param.value);
    
    const riskClass = risk.points === 0 ? 'excellent' : 
                     risk.points === 1 ? 'good' : 
                     risk.points === 2 ? 'warning' : 'critical';
    
    const color = risk.points === 0 ? '#10b981' : 
                  risk.points === 1 ? '#f59e0b' : 
                  risk.points === 2 ? '#f97316' : '#ef4444';
    
    box.className = `parameter-box ${riskClass}`;
    box.querySelector('.param-value').innerHTML = 
      `${param.value} <span style="font-size:0.8rem">${param.unit}</span>`;
    box.querySelector('.status-dot').style.background = color;
  });
}

function updateStats() {
  document.getElementById('frameCount').textContent = state.frameCount;
  
  const elapsed = Math.floor((Date.now() - state.startTime) / 1000);
  const fps = state.frameCount / (elapsed || 1);
  document.getElementById('fpsDisplay').textContent = fps.toFixed(1);
  
  const minutes = Math.floor(elapsed / 60);
  const seconds = elapsed % 60;
  document.getElementById('timer').textContent = 
    `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
  
  // Average confidence from last pose
  if (state.assessmentData.poses.length > 0) {
    const lastPose = state.assessmentData.poses[state.assessmentData.poses.length - 1];
    const avgConf = lastPose.keypoints.reduce((sum, kp) => sum + kp.score, 0) / lastPose.keypoints.length;
    document.getElementById('avgConfidence').textContent = `${(avgConf * 100).toFixed(0)}%`;
  }
}

function calculateFinalResults() {
  const params = state.assessmentData.parameters;
  const results = [];
  let totalScore = 0;
  
  Object.keys(PARAMETERS_CONFIG).forEach(code => {
    const config = PARAMETERS_CONFIG[code];
    const param = params[code] || { value: 0, unit: config.unit };
    const risk = getRiskCategory(code, param.value);
    
    results.push({
      code,
      name: config.name,
      value: param.value,
      unit: param.unit,
      category: risk.category,
      risk: risk.risk,
      points: risk.points
    });
    
    totalScore += risk.points;
  });
  
  const riskLevel = totalScore === 0 ? 'Excellent' :
                   totalScore <= 2 ? 'Good' :
                   totalScore <= 4 ? 'Warning' : 'Critical';
  
  return {
    results,
    totalScore,
    riskLevel,
    operatorId: state.assessmentData.operatorId,
    operatorName: state.assessmentData.operatorName,
    department: state.assessmentData.department,
    duration: Math.floor((Date.now() - state.startTime) / 1000),
    timestamp: new Date().toISOString()
  };
}

function displayResults(results) {
  document.getElementById('resultId').textContent = Date.now().toString().slice(-6);
  document.getElementById('resultTimestamp').textContent = new Date().toLocaleString();
  document.getElementById('resultOperatorId').textContent = results.operatorId;
  document.getElementById('resultOperatorName').textContent = results.operatorName;
  document.getElementById('resultDepartment').textContent = results.department;
  
  const minutes = Math.floor(results.duration / 60);
  const seconds = results.duration % 60;
  document.getElementById('resultDuration').textContent = 
    `${minutes}:${seconds.toString().padStart(2, '0')}`;
  
  document.getElementById('totalScoreValue').textContent = results.totalScore;
  
  const badge = document.getElementById('riskBadge');
  badge.textContent = results.riskLevel;
  badge.className = `risk-badge ${results.riskLevel.toLowerCase()}`;
  
  // Populate table
  const tbody = document.getElementById('resultsTableBody');
  tbody.innerHTML = '';
  results.results.forEach(r => {
    const row = tbody.insertRow();
    row.innerHTML = `
      <td><strong>${r.code}</strong></td>
      <td>${r.name}</td>
      <td>${r.value}</td>
      <td>${r.unit}</td>
      <td>${r.category}</td>
      <td>${r.points}</td>
      <td><span style="color:${r.points === 0 ? '#10b981' : r.points === 1 ? '#f59e0b' : r.points === 2 ? '#f97316' : '#ef4444'}">${r.risk}</span></td>
    `;
  });
  
  // Create radar chart
  createRadarChart(results.results);
  
  // Generate recommendations
  generateRecommendations(results.results);
  
  // Save current assessment
  state.currentAssessment = results;
}

function createRadarChart(results) {
  const ctx = document.getElementById('radarChart');
  if (!ctx) return;
  
  const labels = results.map(r => r.code);
  const data = results.map(r => {
    // Normalize to 0-100 scale (inverse of points)
    return 100 - (r.points * 25);
  });
  
  if (window.radarChartInstance) {
    window.radarChartInstance.destroy();
  }
  
  window.radarChartInstance = new Chart(ctx, {
    type: 'radar',
    data: {
      labels: labels,
      datasets: [{
        label: 'Current Assessment',
        data: data,
        borderColor: '#2563eb',
        backgroundColor: 'rgba(37, 99, 235, 0.1)',
        pointBackgroundColor: '#2563eb'
      }, {
        label: 'Optimal',
        data: labels.map(() => 100),
        borderColor: '#10b981',
        backgroundColor: 'rgba(16, 185, 129, 0.05)',
        pointBackgroundColor: '#10b981'
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: true,
      scales: {
        r: {
          beginAtZero: true,
          max: 100,
          ticks: {
            stepSize: 25
          }
        }
      }
    }
  });
}

function generateRecommendations(results) {
  const list = document.getElementById('recommendationsList');
  list.innerHTML = '';
  
  // Get top 5 parameters with highest points
  const topIssues = results
    .filter(r => r.points > 0)
    .sort((a, b) => b.points - a.points)
    .slice(0, 5);
  
  if (topIssues.length === 0) {
    list.innerHTML = '<li>Excellent! All parameters are within optimal range.</li>';
    return;
  }
  
  const recommendations = {
    H1: 'Reduce reaching distance by positioning work items closer to the operator.',
    H2: 'Adjust work surface height to 85-95cm range for optimal ergonomics.',
    H3: 'Ensure push/pull operations occur at 95-105cm height.',
    H4: 'Reduce standing distance to assembly area to under 50cm.',
    H5: 'Position assembly parts at 85-95cm height.',
    H6: 'Place tools within 50cm reach distance.',
    H7: 'Adjust tool storage height to 85-95cm.',
    H8: 'Minimize tool-to-workpiece distance during assembly.',
    H9: 'Reduce tool grip changes by optimizing tool design or placement.',
    B1: 'Minimize body rotation by repositioning work layout.',
    B2: 'Reduce forward bending by raising work surface height.',
    F1: 'Reduce steps required to retrieve items by better organization.',
    F2: 'Minimize rotation during item retrieval through workspace layout.',
    F3: 'Reduce steps to tools by placing them closer.',
    F4: 'Minimize rotation when reaching for tools.',
    E1: 'Improve item visibility and organization to reduce searching.',
    E2: 'Enhance visual confirmation with better lighting or labeling.'
  };
  
  topIssues.forEach(issue => {
    const li = document.createElement('li');
    li.innerHTML = `<strong>${issue.code} - ${issue.name}:</strong> ${recommendations[issue.code]}`;
    list.appendChild(li);
  });
}

// Calibration Functions
async function startCalibration() {
  await startCamera('calibrationVideo');
  alert('Calibration mode started. Show a ruler or marker to the camera. For this demo, a default calibration ratio will be used.');
  
  // Simulate calibration
  const markerSize = parseFloat(document.getElementById('markerSize').value) || 30;
  const markerPixelSize = 300; // simulated
  state.calibrationRatio = markerSize / markerPixelSize;
  
  document.getElementById('calibrationResult').style.display = 'block';
  document.getElementById('calibrationRatio').textContent = state.calibrationRatio.toFixed(4);
}

function confirmCalibration() {
  stopCamera();
  alert(`Calibration confirmed! Ratio: ${state.calibrationRatio.toFixed(4)} pixel = 1 cm`);
  showPage('homePage');
}

// History Functions
async function loadHistory() {
  const assessments = await getAllAssessments();
  const tbody = document.getElementById('historyTableBody');
  tbody.innerHTML = '';
  
  if (assessments.length === 0) {
    tbody.innerHTML = '<tr><td colspan="7" style="text-align:center;padding:20px;">No records found</td></tr>';
    return;
  }
  
  assessments.reverse().forEach(assessment => {
    const row = tbody.insertRow();
    const date = new Date(assessment.timestamp).toLocaleDateString();
    const riskColor = assessment.risk_level === 'Excellent' ? '#10b981' :
                     assessment.risk_level === 'Good' ? '#f59e0b' :
                     assessment.risk_level === 'Warning' ? '#f97316' : '#ef4444';
    
    row.innerHTML = `
      <td>${date}</td>
      <td>${assessment.operator_id}</td>
      <td>${assessment.operator_name}</td>
      <td>${assessment.department}</td>
      <td>${assessment.total_score}</td>
      <td><span style="color:${riskColor};font-weight:600">${assessment.risk_level}</span></td>
      <td><button class="btn btn--sm btn--secondary" onclick="viewAssessment(${assessment.id})">View</button></td>
    `;
  });
}

function filterHistory() {
  // Simplified filter - in production would filter the displayed results
  loadHistory();
}

async function viewAssessment(id) {
  alert(`Viewing assessment #${id} - Full detail view would be implemented here`);
}

// Export Functions
function exportPDF() {
  alert('PDF export functionality would be implemented using html2pdf library. For now, use browser print (Ctrl+P).');
  window.print();
}

async function saveAndNew() {
  if (!state.currentAssessment) {
    alert('No assessment to save');
    return;
  }
  
  try {
    const assessment = {
      operator_id: state.currentAssessment.operatorId,
      operator_name: state.currentAssessment.operatorName,
      department: state.currentAssessment.department,
      timestamp: state.currentAssessment.timestamp,
      duration_seconds: state.currentAssessment.duration,
      total_score: state.currentAssessment.totalScore,
      risk_level: state.currentAssessment.riskLevel,
      parameters: state.currentAssessment.results,
      recommendations: Array.from(document.getElementById('recommendationsList').children)
        .map(li => li.textContent)
    };
    
    await saveAssessmentToDB(assessment);
    alert('Assessment saved successfully!');
    showPage('homePage');
  } catch (error) {
    console.error('Save error:', error);
    alert('Failed to save assessment');
  }
}

function exportAllData() {
  alert('CSV export functionality would generate a downloadable CSV file of all assessments.');
}

function confirmClearCache() {
  if (confirm('Are you sure you want to clear all cached data? This cannot be undone.')) {
    const transaction = state.db.transaction(['assessments'], 'readwrite');
    const objectStore = transaction.objectStore('assessments');
    objectStore.clear();
    alert('Cache cleared successfully');
    updateRecordCount();
  }
}

// Settings Functions
async function updateRecordCount() {
  if (!state.db) return;
  const assessments = await getAllAssessments();
  const countEl = document.getElementById('recordCount');
  if (countEl) {
    countEl.textContent = assessments.length;
  }
}

// Utility Functions
function updateLastSyncTime() {
  const el = document.getElementById('lastSyncTime');
  if (el) {
    el.textContent = new Date().toLocaleTimeString();
  }
}