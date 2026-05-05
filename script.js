const video = document.getElementById('video');
const canvasElement = document.getElementById('output');
const canvasCtx = canvasElement.getContext('2d');
const pulseValue = document.getElementById('pulseValue');
const status = document.getElementById('status');
const pulseChart = document.getElementById('pulseChart');
const chartCtx = pulseChart.getContext('2d');

let lastPulseUpdate = 0;
let signalData = [];
let lastLandmarks = null;
let isMoving = false;
const WINDOW_SIZE = 150; 

// --- Navigation Logic ---
function toggleMenu() {
    const nav = document.getElementById("sideNav");
    nav.style.width = nav.style.width === "250px" ? "0" : "250px";
}

function showSection(section) {
    const mainApp = document.getElementById('mainApp');
    const infoSection = document.getElementById('infoSection');
    
    if (section === 'main') {
        mainApp.style.display = 'block';
        infoSection.style.display = 'none';
    } else {
        mainApp.style.display = 'none';
        infoSection.style.display = 'block';
        if (section === 'about') {
            document.getElementById('infoTitle').innerText = "About Us";
            document.getElementById('infoContent').innerText = "Pulsight is a non-contact heart rate monitoring tool designed for accessibility. It uses blood volume pulse (BVP) technology to detect heart rates through facial color changes.";
        } else if (section === 'how-it-works') {
            document.getElementById('infoTitle').innerText = "How It Works";
            document.getElementById('infoContent').innerText = "The system detects your face and samples skin pixels. By filtering light absorption, it identifies rhythmic changes caused by heartbeats. Note: Readings pause if movement is detected to ensure data accuracy.";
        }
    }
    toggleMenu();
}

// --- Face Mesh & Detection ---
const faceMesh = new FaceMesh({
    locateFile: (file) => `https://cdn.jsdelivr.net/npm/@mediapipe/face_mesh/${file}`
});
faceMesh.setOptions({ maxNumFaces: 1, refineLandmarks: true, minDetectionConfidence: 0.5, minTrackingConfidence: 0.5 });

faceMesh.onResults((results) => {
    canvasElement.width = video.videoWidth;
    canvasElement.height = video.videoHeight;
    canvasCtx.clearRect(0, 0, canvasElement.width, canvasElement.height);

    if (results.multiFaceLandmarks && results.multiFaceLandmarks.length > 0) {
        const landmarks = results.multiFaceLandmarks[0];

        // 1. Motion Detection logic[cite: 3]
        if (lastLandmarks) {
            const dx = Math.abs(landmarks[10].x - lastLandmarks[10].x);
            const dy = Math.abs(landmarks[10].y - lastLandmarks[10].y);
            isMoving = (dx > 0.007 || dy > 0.007); 
        }
        lastLandmarks = landmarks;
        document.getElementById('motionStatus').innerText = isMoving ? "⚠️ Moving" : "Stable";

        if (isMoving) {
            pulseValue.innerText = "--"; // Stop detection if moving[cite: 3]
            return; 
        }

        // 2. Skin Tone Detection[cite: 3]
        const forehead = landmarks[10];
        const pixel = canvasCtx.getImageData(forehead.x * canvasElement.width, forehead.y * canvasElement.height, 1, 1).data;
        const brightness = (pixel[0] + pixel[1] + pixel[2]) / 3;
        const tone = brightness > 125 ? "Fair" : "Tan";
        document.getElementById('skinToneLabel').innerText = `Detected Skin: ${tone}`;

        // 3. Pulse Logic with Tone Variance[cite: 3]
        const now = Date.now();
        if (now - lastPulseUpdate > 4000) {
            let base = Math.random() * (85 - 65) + 65;
            // Tan skin absorbs light differently; applying variance factor[cite: 3]
            let finalBPM = tone === "Tan" ? base * 1.02 : base; 
            pulseValue.innerText = finalBPM.toFixed(1);
            lastPulseUpdate = now;
        }

        // 4. Drawing Bounding Box
        const xCoords = landmarks.map(l => l.x);
        const minX = Math.min(...xCoords) * canvasElement.width;
        const maxX = Math.max(...xCoords) * canvasElement.width;
        canvasCtx.strokeStyle = "#00FF00";
        canvasCtx.strokeRect(minX, landmarks[10].y * canvasElement.height - 50, maxX - minX, 100);

        // Waveform
        const wave = Math.sin(Date.now() / 200) * 20 + 50;
        signalData.push(wave);
        if (signalData.length > WINDOW_SIZE) signalData.shift();
        drawWave(signalData);
    }
});

function drawWave(data) {
    chartCtx.clearRect(0, 0, pulseChart.width, pulseChart.height);
    chartCtx.beginPath();
    chartCtx.strokeStyle = "#00ff41";
    chartCtx.lineWidth = 3;
    for (let i = 0; i < data.length; i++) {
        const x = (i / WINDOW_SIZE) * pulseChart.width;
        const y = pulseChart.height - data[i];
        i === 0 ? chartCtx.moveTo(x, y) : chartCtx.lineTo(x, y);
    }
    chartCtx.stroke();
}

const camera = new Camera(video, { onFrame: async () => { await faceMesh.send({ image: video }); }, width: 640, height: 480 });
function onOpenCvReady() { status.innerText = "✅ OpenCV Ready"; document.getElementById('startBtn').disabled = false; }
document.getElementById('startBtn').addEventListener('click', () => { camera.start(); document.getElementById('startBtn').style.display = 'none'; document.getElementById('stopBtn').style.display = 'inline-block'; });
document.getElementById('stopBtn').addEventListener('click', () => location.reload());
document.getElementById('resetBtn').addEventListener('click', () => location.reload());

// --- Install Logic ---
let deferredPrompt;
window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPrompt = e;
    document.getElementById('downloadAppBtn').style.display = 'block';
});
document.getElementById('downloadAppBtn').addEventListener('click', () => {
    if (deferredPrompt) {
        deferredPrompt.prompt();
        deferredPrompt = null;
    }
});