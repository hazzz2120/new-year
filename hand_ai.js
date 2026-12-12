// hand_ai.js - AI theo dõi 21 khớp tay (MediaPipe) điều khiển cử chỉ thuần túy:
// - Tự động thu gọn khung Camera xem trước trên điện thoại
// - Khi đang xem ảnh: Vẩy tay sang phải -> Ảnh tiếp theo | Vẩy tay sang trái -> Ảnh trước đó
// - Khi ở màn hình chính: Xòe tay (Bung hoa), Nắm tay (Thu cây), Giữ dáng OK 👌 (Mở xem ảnh)

function createHandArtAI(options = {}) {
    const { fxCanvas, onGestureMode, onSwipe, onStatusChange } = options;
    const fxCtx = fxCanvas ? fxCanvas.getContext('2d') : null;

    let width = window.innerWidth;
    let height = window.innerHeight;

    function resize() {
        width = window.innerWidth;
        height = window.innerHeight;
        if (fxCanvas) {
            fxCanvas.width = width;
            fxCanvas.height = height;
        }
    }
    resize();
    window.addEventListener('resize', resize);

    let isRunning = false;
    let startSessionId = 0;
    let handLandmarker = null;
    let videoEl = null;
    let previewBox = null;
    let lastVideoTime = -1;
    let lastTimestamp = -1;
    let animId = null;
    let showSkeleton = true;

    // =========================================================
    // 1. KHUNG XEM TRƯỚC CAMERA THU NHỎ (TỐI ƯU CHO CẢ ĐIỆN THOẠI & PC)
    // =========================================================
    function createCameraPreviewUI() {
        if (previewBox) return;

        const isMobile = window.innerWidth <= 768;
        const fullW = isMobile ? '112px' : '196px';
        const fullH = isMobile ? '84px' : '146px';

        previewBox = document.createElement('div');
        previewBox.style.cssText = isMobile
            ? `
                position: fixed;
                top: 84px;
                left: 10px;
                width: ${fullW};
                height: ${fullH};
                border-radius: 12px;
                overflow: hidden;
                border: 1.5px solid rgba(255, 165, 205, 0.75);
                box-shadow: 0 6px 20px rgba(0, 0, 0, 0.65);
                background: #0b0714;
                z-index: 25;
                transition: all 0.25s ease;
            `
            : `
                position: fixed;
                bottom: 20px;
                left: 20px;
                width: ${fullW};
                height: ${fullH};
                border-radius: 14px;
                overflow: hidden;
                border: 1.5px solid rgba(255, 165, 205, 0.75);
                box-shadow: 0 8px 25px rgba(0, 0, 0, 0.65);
                background: #0b0714;
                z-index: 25;
                transition: all 0.25s ease;
            `;

        videoEl = document.createElement('video');
        videoEl.autoplay = true;
        videoEl.muted = true;
        videoEl.playsInline = true;
        videoEl.style.cssText = `
            width: 100%;
            height: 100%;
            object-fit: cover;
            transform: scaleX(-1);
            display: block;
        `;

        const badge = document.createElement('div');
        badge.textContent = isMobile ? 'LIVE CAM' : 'LIVE CAM • 21 KHỚP';
        badge.style.cssText = `
            position: absolute;
            top: 5px;
            left: 6px;
            font-size: 9px;
            font-weight: 700;
            color: #ffb8d9;
            background: rgba(0, 0, 0, 0.65);
            padding: 2px 6px;
            border-radius: 999px;
            pointer-events: none;
        `;

        const hideBtn = document.createElement('button');
        hideBtn.type = 'button';
        hideBtn.textContent = 'Thu nhỏ';
        hideBtn.style.cssText = `
            position: absolute;
            bottom: 5px;
            right: 5px;
            font-size: 9.5px;
            color: #fff;
            background: rgba(20, 12, 32, 0.85);
            border: 1px solid rgba(255, 165, 205, 0.5);
            border-radius: 999px;
            padding: 2px 7px;
            cursor: pointer;
        `;

        let minimized = false;
        hideBtn.addEventListener('click', () => {
            minimized = !minimized;
            if (minimized) {
                previewBox.style.width = '84px';
                previewBox.style.height = '28px';
                videoEl.style.opacity = '0';
                badge.style.display = 'none';
                hideBtn.textContent = '📷 Cam';
            } else {
                previewBox.style.width = fullW;
                previewBox.style.height = fullH;
                videoEl.style.opacity = '1';
                badge.style.display = 'block';
                hideBtn.textContent = 'Thu nhỏ';
            }
        });

        previewBox.appendChild(videoEl);
        previewBox.appendChild(badge);
        previewBox.appendChild(hideBtn);
        document.body.appendChild(previewBox);
    }

    function removeCameraPreviewUI() {
        if (previewBox && previewBox.parentNode) {
            previewBox.parentNode.removeChild(previewBox);
        }
        previewBox = null;
        videoEl = null;
    }

    // =========================================================
    // 2. SƠ ĐỒ 21 KHỚP XƯƠNG & BỘ LỌC LÀM MƯỢT
    // =========================================================
    const HAND_CONNECTIONS = [
        [0, 1], [1, 2], [2, 3], [3, 4],
        [0, 5], [5, 6], [6, 7], [7, 8],
        [5, 9], [9, 10], [10, 11], [11, 12],
        [9, 13], [13, 14], [14, 15], [15, 16],
        [13, 17], [17, 18], [18, 19], [19, 20],
        [0, 17]
    ];
    const FINGERTIP_IDS = [4, 8, 12, 16, 20];
    const smoothedHands = [null, null];

    function smoothLandmarks(handIdx, rawLandmarks) {
        if (!smoothedHands[handIdx]) {
            smoothedHands[handIdx] = rawLandmarks.map(lm => ({
                x: (1 - lm.x) * width,
                y: lm.y * height
            }));
            return smoothedHands[handIdx];
        }

        const prev = smoothedHands[handIdx];
        for (let i = 0; i < 21; i++) {
            const tx = (1 - rawLandmarks[i].x) * width;
            const ty = rawLandmarks[i].y * height;
            const speed = Math.hypot(tx - prev[i].x, ty - prev[i].y);
            const alpha = Math.min(0.62, Math.max(0.22, speed / 40));
            prev[i].x += (tx - prev[i].x) * alpha;
            prev[i].y += (ty - prev[i].y) * alpha;
        }
        return prev;
    }

    function dist2D(a, b) {
        return Math.hypot(a.x - b.x, a.y - b.y);
    }

    // =========================================================
    // 3. NHẬN DIỆN VẨY TAY TRÁI/PHẢI (KHI XEM ẢNH) & CỬ CHỈ CÂY 3D
    // =========================================================
    let pinchFrames = 0;
    let lastPinchTrigger = 0;
    let stableMode = '';
    let stableFrames = 0;

    let swipeHistory = [];
    let lastSwipeTime = 0;

    function detectHandSwipe(joints) {
        const now = performance.now();
        const palmX = (joints[0].x + joints[9].x) * 0.5;

        swipeHistory.push({ x: palmX, t: now });
        while (swipeHistory.length > 0 && now - swipeHistory[0].t > 220) {
            swipeHistory.shift();
        }

        if (now - lastSwipeTime < 650 || swipeHistory.length < 2) return null;

        const oldest = swipeHistory[0];
        const dx = palmX - oldest.x;
        const threshold = Math.max(70, width * 0.10);

        if (dx > threshold) {
            lastSwipeTime = now;
            swipeHistory = [];
            return 'next';
        }
        if (dx < -threshold) {
            lastSwipeTime = now;
            swipeHistory = [];
            return 'prev';
        }
        return null;
    }

    function analyzeGesture(joints) {
        const isInspectOpen = Boolean(document.querySelector('#modalInspect.open'));

        if (isInspectOpen) {
            pinchFrames = 0;
            stableFrames = 0;
            const swipeDir = detectHandSwipe(joints);
            if (swipeDir && onSwipe) {
                onSwipe(swipeDir);
            }
            return {
                state: 'inspecting',
                label: swipeDir === 'next'
                    ? '👉 Vẩy phải: Ảnh tiếp theo'
                    : swipeDir === 'prev'
                        ? '👈 Vẩy trái: Ảnh trước đó'
                        : '👋 Vẩy tay Phải (Tiếp) / Trái (Trước)'
            };
        }

        swipeHistory = [];

        const wrist = joints[0];
        const palmSize = Math.max(20, dist2D(wrist, joints[5]));

        const indexOpen  = dist2D(wrist, joints[8])  > dist2D(wrist, joints[6])  * 1.15;
        const middleOpen = dist2D(wrist, joints[12]) > dist2D(wrist, joints[10]) * 1.15;
        const ringOpen   = dist2D(wrist, joints[16]) > dist2D(wrist, joints[14]) * 1.15;
        const pinkyOpen  = dist2D(wrist, joints[20]) > dist2D(wrist, joints[18]) * 1.15;

        const otherThreeOpen = [middleOpen, ringOpen, pinkyOpen].filter(Boolean).length;
        const thumbIndexDist = dist2D(joints[4], joints[8]);

        const isStrictPinch = (thumbIndexDist < palmSize * 0.30) && (otherThreeOpen >= 2);
        if (isStrictPinch) {
            stableFrames = 0;
            pinchFrames++;
            const now = performance.now();
            if (pinchFrames === 15 && (now - lastPinchTrigger > 2500)) {
                lastPinchTrigger = now;
                if (onGestureMode) onGestureMode('focus');
            }
            return { state: 'focus', label: '👌 Giữ dáng OK để mở xem ảnh...' };
        }
        pinchFrames = 0;

        const openCount = [indexOpen, middleOpen, ringOpen, pinkyOpen].filter(Boolean).length;

        if (openCount >= 4) {
            triggerStableTreeMode('explode');
            return { state: 'explode', label: '🖐 Xòe tay: Bung Hoa & Pháo' };
        }

        if (openCount === 0) {
            triggerStableTreeMode('tree');
            return { state: 'tree', label: '✊ Nắm tay: Thu cây' };
        }

        stableMode = '';
        stableFrames = 0;
        return { state: 'idle', label: '🖐 Xòe • 👌 Xem ảnh • ✊ Thu cây' };
    }

    function triggerStableTreeMode(targetMode) {
        if (stableMode === targetMode) {
            stableFrames++;
            if (stableFrames === 10 && onGestureMode) {
                onGestureMode(targetMode);
            }
        } else {
            stableMode = targetMode;
            stableFrames = 1;
        }
    }

    function renderSkeleton(joints) {
        if (!showSkeleton || !fxCtx) return;
        fxCtx.save();

        fxCtx.strokeStyle = 'rgba(255, 175, 215, 0.58)';
        fxCtx.lineWidth = 2;
        HAND_CONNECTIONS.forEach(([a, b]) => {
            fxCtx.beginPath();
            fxCtx.moveTo(joints[a].x, joints[a].y);
            fxCtx.lineTo(joints[b].x, joints[b].y);
            fxCtx.stroke();
        });

        joints.forEach((pt, idx) => {
            const isTip = FINGERTIP_IDS.includes(idx);
            fxCtx.beginPath();
            fxCtx.arc(pt.x, pt.y, isTip ? 5.2 : 3, 0, Math.PI * 2);
            fxCtx.fillStyle = isTip ? '#ffd466' : '#ffffff';
            fxCtx.fill();
        });

        fxCtx.restore();
    }

    function loop() {
        if (!isRunning) return;
        if (fxCtx) {
            fxCtx.clearRect(0, 0, width, height);
        }

        if (
            handLandmarker &&
            videoEl &&
            videoEl.readyState >= 2 &&
            videoEl.videoWidth > 0 &&
            videoEl.currentTime !== lastVideoTime
        ) {
            const now = performance.now();
            if (now > lastTimestamp) {
                lastTimestamp = now;
                lastVideoTime = videoEl.currentTime;

                let results = null;
                try {
                    results = handLandmarker.detectForVideo(videoEl, now);
                } catch (detectErr) {
                    console.warn('Lỗi nhận diện khung hình:', detectErr);
                }

                if (results && results.landmarks && results.landmarks.length > 0) {
                    if (results.landmarks.length < 2) {
                        smoothedHands[1] = null;
                    }
                    results.landmarks.forEach((rawLm, handIdx) => {
                        if (!rawLm || rawLm.length < 21) return;
                        const joints = smoothLandmarks(handIdx, rawLm);
                        if (handIdx === 0) {
                            const gesture = analyzeGesture(joints);
                            if (onStatusChange) {
                                onStatusChange(gesture.label);
                            }
                        }
                        renderSkeleton(joints);
                    });
                } else {
                    smoothedHands[0] = null;
                    smoothedHands[1] = null;
                    pinchFrames = 0;
                    stableMode = '';
                    stableFrames = 0;
                    swipeHistory = [];
                    if (onStatusChange) onStatusChange('Đưa bàn tay vào khung camera');
                }
            }
        }

        animId = requestAnimationFrame(loop);
    }

    async function requestWebcamStream() {
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
            throw new Error('INSECURE_CONTEXT');
        }
        try {
            return await navigator.mediaDevices.getUserMedia({
                video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: 'user' },
                audio: false
            });
        } catch (firstErr) {
            if (
                firstErr.name === 'NotAllowedError' ||
                firstErr.name === 'PermissionDeniedError' ||
                firstErr.name === 'NotFoundError' ||
                firstErr.name === 'DevicesNotFoundError' ||
                firstErr.name === 'NotReadableError' ||
                firstErr.name === 'TrackStartError' ||
                firstErr.name === 'SecurityError'
            ) {
                throw firstErr;
            }
            return await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
        }
    }

    async function loadHandLandmarker() {
        if (handLandmarker) return handLandmarker;

        try {
            const visionPkg = await import(
                'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/vision_bundle.mjs'
            );
            const vision = await visionPkg.FilesetResolver.forVisionTasks(
                'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm'
            );

            const modelUrl =
                'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';

            try {
                handLandmarker = await visionPkg.HandLandmarker.createFromOptions(vision, {
                    baseOptions: { modelAssetPath: modelUrl, delegate: 'GPU' },
                    runningMode: 'VIDEO',
                    numHands: 2,
                    minHandDetectionConfidence: 0.55,
                    minHandPresenceConfidence: 0.55,
                    minTrackingConfidence: 0.55
                });
            } catch (gpuErr) {
                handLandmarker = await visionPkg.HandLandmarker.createFromOptions(vision, {
                    baseOptions: { modelAssetPath: modelUrl, delegate: 'CPU' },
                    runningMode: 'VIDEO',
                    numHands: 2,
                    minHandDetectionConfidence: 0.55,
                    minHandPresenceConfidence: 0.55,
                    minTrackingConfidence: 0.55
                });
            }
            return handLandmarker;
        } catch (aiErr) {
            const err = new Error('MEDIAPIPE_LOAD_FAILED');
            err.cause = aiErr;
            throw err;
        }
    }

    function stopStreamTracks(stream) {
        if (stream) {
            stream.getTracks().forEach(track => track.stop());
        }
    }

    async function start() {
        if (isRunning) return true;
        if (startSessionId !== 0) return false;

        const sessionId = Date.now();
        startSessionId = sessionId;
        let stream = null;

        try {
            if (onStatusChange) onStatusChange('Đang xin quyền mở Camera...');
            stream = await requestWebcamStream();
            if (startSessionId !== sessionId) {
                stopStreamTracks(stream);
                return false;
            }

            createCameraPreviewUI();
            videoEl.srcObject = stream;

            await new Promise((resolve, reject) => {
                if (videoEl.readyState >= 1) {
                    resolve();
                    return;
                }
                const onLoaded = () => {
                    cleanup();
                    resolve();
                };
                const onError = () => {
                    cleanup();
                    reject(new Error('VIDEO_LOAD_ERROR'));
                };
                const cleanup = () => {
                    if (videoEl) {
                        videoEl.removeEventListener('loadedmetadata', onLoaded);
                        videoEl.removeEventListener('error', onError);
                    }
                };
                videoEl.addEventListener('loadedmetadata', onLoaded);
                videoEl.addEventListener('error', onError);
            });

            if (startSessionId !== sessionId) {
                stopStreamTracks(stream);
                return false;
            }

            await videoEl.play();
            if (startSessionId !== sessionId) {
                stopStreamTracks(stream);
                return false;
            }

            if (onStatusChange) onStatusChange('Đang tải AI 21 khớp tay...');
            await loadHandLandmarker();
            if (startSessionId !== sessionId) {
                stopStreamTracks(stream);
                return false;
            }

            isRunning = true;
            startSessionId = 0;
            lastVideoTime = -1;
            lastTimestamp = -1;
            if (onStatusChange) onStatusChange('AI Sẵn Sàng - Giơ tay lên!');
            loop();
            return true;
        } catch (err) {
            console.error('Lỗi khởi động Camera/AI:', err);
            stopStreamTracks(stream);
            stop(true);

            let msg = 'Không mở được Camera';
            if (err.message === 'MEDIAPIPE_LOAD_FAILED') {
                msg = 'Lỗi tải mô hình AI (kiểm tra kết nối mạng)';
            } else if (err.message === 'INSECURE_CONTEXT' || err.name === 'SecurityError' || window.location.protocol === 'file:') {
                msg = 'Lỗi: Phải mở bằng HTTPS hoặc Live Server (localhost)';
            } else if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
                msg = 'Bạn đã chặn quyền Camera trên trình duyệt';
            } else if (err.name === 'NotFoundError' || err.name === 'DevicesNotFoundError') {
                msg = 'Không tìm thấy Webcam trên máy tính';
            } else if (err.name === 'NotReadableError' || err.name === 'TrackStartError') {
                msg = 'Webcam đang bị ứng dụng khác chiếm';
            } else if (err.name === 'OverconstrainedError') {
                msg = 'Camera không hỗ trợ độ phân giải yêu cầu';
            }
            if (onStatusChange) onStatusChange(msg);
            return false;
        }
    }

    function stop(silentStatus = false) {
        startSessionId = 0;
        isRunning = false;
        if (animId) {
            cancelAnimationFrame(animId);
            animId = null;
        }
        if (fxCtx) {
            fxCtx.clearRect(0, 0, width, height);
        }
        if (videoEl && videoEl.srcObject) {
            stopStreamTracks(videoEl.srcObject);
            videoEl.srcObject = null;
        }
        removeCameraPreviewUI();
        smoothedHands[0] = null;
        smoothedHands[1] = null;
        pinchFrames = 0;
        stableMode = '';
        stableFrames = 0;
        swipeHistory = [];
        lastVideoTime = -1;
        lastTimestamp = -1;
        if (!silentStatus && onStatusChange) {
            onStatusChange('AI Khớp Tay: Đang tắt');
        }
    }

    function toggleSkeleton() {
        showSkeleton = !showSkeleton;
        return showSkeleton;
    }

    return {
        start,
        stop,
        isRunning: () => isRunning,
        toggleSkeleton
    };
}