// background.js - Nền đen tuyền + Pháo hoa sợi sáng chuyển màu (Vàng cam -> Xanh lục / Đỏ thắm / Xanh lam)
// bắn theo cụm ở các khoảng tối hai bên cây hoa anh đào

function createBackground(scene) {
    const bgGroup = new THREE.Group();

    // Nền đen thuần túy giữ độ tương phản cao nhất cho cây và pháo hoa
    scene.background = new THREE.Color(0x000000);
    scene.fog = new THREE.FogExp2(0x000000, 0.010);

    let disposed = false;
    const pendingTimers = new Set();
    const MAX_ROCKETS = 14;
    const MAX_FIREWORKS = 12;

    function createSoftDotTexture() {
        const c = document.createElement('canvas');
        c.width = 64;
        c.height = 64;
        const ctx = c.getContext('2d');
        if (ctx) {
            const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 30);
            g.addColorStop(0.0, 'rgba(255, 255, 255, 1)');
            g.addColorStop(0.28, 'rgba(255, 235, 210, 0.92)');
            g.addColorStop(0.65, 'rgba(255, 160, 120, 0.25)');
            g.addColorStop(1.0, 'rgba(0, 0, 0, 0)');
            ctx.fillStyle = g;
            ctx.fillRect(0, 0, 64, 64);
        }
        return new THREE.CanvasTexture(c);
    }
    const dotTex = createSoftDotTexture();

    // =========================================================
    // 1. BỤI ÁNH SÁNG NHẸ TRONG KHÔNG GIAN TỐI
    // =========================================================
    const dustCount = 680;
    const dustPos = new Float32Array(dustCount * 3);
    const dustCol = new Float32Array(dustCount * 3);
    const dustMeta = [];

    const dustPalette = [
        new THREE.Color(0xff9ec7),
        new THREE.Color(0xffd670),
        new THREE.Color(0x6ee7b7),
        new THREE.Color(0x7dd3fc)
    ];

    for (let i = 0; i < dustCount; i++) {
        dustPos[i * 3] = (Math.random() - 0.5) * 36;
        dustPos[i * 3 + 1] = Math.random() * 16;
        dustPos[i * 3 + 2] = (Math.random() - 0.5) * 26;

        const c = dustPalette[Math.floor(Math.random() * dustPalette.length)];
        const b = 0.22 + Math.random() * 0.42;
        dustCol[i * 3] = c.r * b;
        dustCol[i * 3 + 1] = c.g * b;
        dustCol[i * 3 + 2] = c.b * b;

        dustMeta.push({
            vy: 0.003 + Math.random() * 0.007,
            freq: 0.35 + Math.random() * 0.8,
            amp: 0.002 + Math.random() * 0.006,
            phase: Math.random() * Math.PI * 2
        });
    }

    const dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
    dustGeo.setAttribute('color', new THREE.BufferAttribute(dustCol, 3));

    const dustMat = new THREE.PointsMaterial({
        size: 0.11,
        map: dotTex,
        vertexColors: true,
        transparent: true,
        opacity: 0.58,
        blending: THREE.AdditiveBlending,
        depthWrite: false
    });
    bgGroup.add(new THREE.Points(dustGeo, dustMat));

    // =========================================================
    // 2. BẢNG PHỐI MÀU CHUYỂN SẮC TỪ TÂM RA NGỌN GIỐNG ẢNH MẪU
    // =========================================================
    const rockets = [];
    const fireworks = [];

    // Mỗi bộ gồm: [Màu tâm sáng, Màu thân tia lửa, Màu ngọn bên ngoài]
    const BURST_THEMES = [
        {
            // Kiểu 1: Tâm vàng cam rực -> Ngọn xanh lục bảo (đặc trưng nhất trong ảnh)
            inner: new THREE.Color(0xfff3c4),
            mid:   new THREE.Color(0xff9922),
            outer: new THREE.Color(0x10f578)
        },
        {
            // Kiểu 2: Tâm trắng vàng -> Thân cam -> Ngọn đỏ thắm rực rỡ
            inner: new THREE.Color(0xfff6d6),
            mid:   new THREE.Color(0xff6b2b),
            outer: new THREE.Color(0xff1744)
        },
        {
            // Kiểu 3: Tâm vàng sáng -> Ngọn xanh lam điện / cyan
            inner: new THREE.Color(0xfffae0),
            mid:   new THREE.Color(0xffaa33),
            outer: new THREE.Color(0x18b6ff)
        },
        {
            // Kiểu 4: Tâm trắng bạc -> Ngọn vàng kim hổ phách
            inner: new THREE.Color(0xffffff),
            mid:   new THREE.Color(0xffcf48),
            outer: new THREE.Color(0xff7b00)
        },
        {
            // Kiểu 5: Tâm hồng phấn -> Ngọn đỏ ruby & xanh ngọc đan xen
            inner: new THREE.Color(0xffe0ec),
            mid:   new THREE.Color(0xff4d79),
            outer: new THREE.Color(0x00e68a)
        }
    ];

    let sideToggle = 0;

    // Chọn tọa độ ở các khoảng tối hai bên và góc trên để không che cây hoa anh đào
    function pickDarkZoneCluster() {
        const side = sideToggle % 2 === 0 ? -1 : 1; // Luân phiên trái (-1) và phải (+1)
        sideToggle++;

        const isUpper = Math.random() < 0.38;
        if (isUpper) {
            return {
                x: side * (5.6 + Math.random() * 3.2),
                y: 6.8 + Math.random() * 1.5,
                z: -6.8 - Math.random() * 2.0,
                scale: 1.25 + Math.random() * 0.25
            };
        }
        return {
            x: side * (8.0 + Math.random() * 2.8),
            y: 3.3 + Math.random() * 2.7,
            z: -6.5 - Math.random() * 2.2,
            scale: 1.35 + Math.random() * 0.3
        };
    }

    // Tạo chùm pháo hoa hoa cúc sợi dài chuyển màu từ tâm ra ngọn
    function createChrysanthemumBurst(cx, cy, cz, scale = 1.35, isPalm = false) {
        if (disposed) return;
        if (fireworks.length >= MAX_FIREWORKS) {
            const oldest = fireworks.shift();
            bgGroup.remove(oldest.linesMesh);
            bgGroup.remove(oldest.tipsMesh);
            oldest.lineGeo.dispose();
            oldest.lineMat.dispose();
            oldest.tipGeo.dispose();
            oldest.tipMat.dispose();
        }
        const sparkCount = isPalm ? 85 : 175;
        const trailLen = isPalm ? 16 : 13; // Dải sợi dài mượt như ảnh phơi sáng
        const segsPerSpark = trailLen - 1;
        const totalLineVerts = sparkCount * segsPerSpark * 2;

        const linePositions = new Float32Array(totalLineVerts * 3);
        const lineColors = new Float32Array(totalLineVerts * 3);
        const tipPositions = new Float32Array(sparkCount * 3);
        const tipColors = new Float32Array(sparkCount * 3);

        const theme = BURST_THEMES[Math.floor(Math.random() * BURST_THEMES.length)];
        const sparks = [];

        for (let i = 0; i < sparkCount; i++) {
            const u = Math.random();
            const v = Math.random();
            const theta = u * Math.PI * 2;
            const phi = isPalm
                ? Math.acos(0.35 + 0.65 * v) // Pháo chùm cọ hướng quạt lên trên rồi rủ xuống
                : Math.acos(2 * v - 1);      // Pháo hoa cúc tỏa cầu 360°

            const layer = i % 3;
            const speedBase = isPalm
                ? (0.065 + Math.random() * 0.045)
                : (layer === 0 ? 0.038 : layer === 1 ? 0.058 : 0.076) + Math.random() * 0.016;
            const speed = speedBase * scale;

            const trail = [];
            for (let t = 0; t < trailLen; t++) {
                trail.push({ x: cx, y: cy, z: cz });
            }

            tipPositions[i * 3] = cx;
            tipPositions[i * 3 + 1] = cy;
            tipPositions[i * 3 + 2] = cz;

            tipColors[i * 3] = theme.outer.r;
            tipColors[i * 3 + 1] = theme.outer.g;
            tipColors[i * 3 + 2] = theme.outer.b;

            sparks.push({
                vx: Math.sin(phi) * Math.cos(theta) * speed,
                vy: Math.cos(phi) * speed,
                vz: Math.sin(phi) * Math.sin(theta) * speed,
                trail,
                twinklePhase: Math.random() * Math.PI * 2
            });
        }

        // Khởi tạo buffer các đoạn sợi ánh sáng liên tục
        const lineGeo = new THREE.BufferGeometry();
        lineGeo.setAttribute('position', new THREE.BufferAttribute(linePositions, 3));
        lineGeo.setAttribute('color', new THREE.BufferAttribute(lineColors, 3));

        const lineMat = new THREE.LineBasicMaterial({
            vertexColors: true,
            transparent: true,
            opacity: 1.0,
            blending: THREE.AdditiveBlending,
            depthWrite: false
        });
        const linesMesh = new THREE.LineSegments(lineGeo, lineMat);
        linesMesh.frustumCulled = false;
        bgGroup.add(linesMesh);

        // Khởi tạo buffer hạt sáng rực ở đầu mỗi ngọn tia lửa
        const tipGeo = new THREE.BufferGeometry();
        tipGeo.setAttribute('position', new THREE.BufferAttribute(tipPositions, 3));
        tipGeo.setAttribute('color', new THREE.BufferAttribute(tipColors, 3));

        const tipMat = new THREE.PointsMaterial({
            size: 0.21 * scale,
            map: dotTex,
            vertexColors: true,
            transparent: true,
            opacity: 1.0,
            blending: THREE.AdditiveBlending,
            depthWrite: false
        });
        const tipsMesh = new THREE.Points(tipGeo, tipMat);
        tipsMesh.frustumCulled = false;
        bgGroup.add(tipsMesh);

        fireworks.push({
            linesMesh,
            lineGeo,
            lineMat,
            tipsMesh,
            tipGeo,
            tipMat,
            sparks,
            trailLen,
            theme,
            isPalm,
            life: 1.0
        });
    }

    // Phóng vệt pháo bay thẳng từ dưới lên rồi bung nổ
    function launchSingleRocket(target, isPalm = false) {
        if (disposed || rockets.length >= MAX_ROCKETS) return;
        const startX = target.x + (Math.random() - 0.5) * 0.5;
        const startY = 0.2;
        const startZ = target.z;

        const rTrailLen = 10;
        const rSegs = rTrailLen - 1;
        const rPos = new Float32Array(rSegs * 2 * 3);
        const rCol = new Float32Array(rSegs * 2 * 3);
        const rTrail = [];

        for (let t = 0; t < rTrailLen; t++) {
            rTrail.push({ x: startX, y: startY, z: startZ });
        }
        for (let s = 0; s < rSegs; s++) {
            const vIdx = s * 6;
            rPos[vIdx] = startX; rPos[vIdx + 1] = startY; rPos[vIdx + 2] = startZ;
            rPos[vIdx + 3] = startX; rPos[vIdx + 4] = startY; rPos[vIdx + 5] = startZ;
        }

        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(rPos, 3));
        geo.setAttribute('color', new THREE.BufferAttribute(rCol, 3));

        const mat = new THREE.LineBasicMaterial({
            vertexColors: true,
            transparent: true,
            opacity: 0.95,
            blending: THREE.AdditiveBlending,
            depthWrite: false
        });

        const mesh = new THREE.LineSegments(geo, mat);
        mesh.frustumCulled = false;
        bgGroup.add(mesh);

        rockets.push({
            mesh,
            geo,
            mat,
            trail: rTrail,
            x: startX,
            y: startY,
            z: startZ,
            targetX: target.x,
            targetY: target.y,
            targetZ: target.z,
            speed: 0.16 + Math.random() * 0.03,
            scale: target.scale,
            isPalm
        });
    }

    // Bắn theo cụm 2-3 quả chồng lớp nhau giống không khí đại tiệc pháo hoa trong ảnh
    function launchFirework(customX = null, customY = null) {
        const mainTarget = (customX !== null && customY !== null)
            ? { x: customX, y: customY, z: -6.5, scale: 1.35 }
            : pickDarkZoneCluster();

        launchSingleRocket(mainTarget, false);

        // Quả thứ 2 nổ lệch bên cạnh tạo cụm pháo hoa dày đặc
        const sign = mainTarget.x >= 0 ? 1 : -1;
        const timerId = setTimeout(() => {
            pendingTimers.delete(timerId);
            if (disposed || (typeof document !== 'undefined' && document.hidden)) return;
            launchSingleRocket({
                x: mainTarget.x + sign * (1.2 + Math.random() * 1.4),
                y: Math.max(2.4, mainTarget.y - 1.1 + (Math.random() - 0.5) * 1.2),
                z: mainTarget.z - 0.8,
                scale: mainTarget.scale * 0.78
            }, Math.random() < 0.35);
        }, 260);
        pendingTimers.add(timerId);
    }

    scene.add(bgGroup);
    let nextAutoFw = 0.5;
    let lastTime = null;
    const tempColor = new THREE.Color();

    function update(time) {
        if (disposed) return;
        const dt = lastTime === null ? (1 / 60) : Math.min(Math.max(time - lastTime, 0), 0.05);
        lastTime = time;
        const step = dt * 60;

        if (time > nextAutoFw) {
            launchFirework();
            nextAutoFw = time + 2.1 + Math.random() * 1.3;
        }

        // 1. Cập nhật các tia pháo phóng thẳng lên trời
        for (let i = rockets.length - 1; i >= 0; i--) {
            const rk = rockets[i];
            const dx = rk.targetX - rk.x;
            const dy = rk.targetY - rk.y;
            const dz = rk.targetZ - rk.z;
            const dist = Math.hypot(dx, dy, dz);
            const moveDist = rk.speed * step;

            if (dist <= moveDist * 1.5) {
                createChrysanthemumBurst(rk.targetX, rk.targetY, rk.targetZ, rk.scale, rk.isPalm);
                bgGroup.remove(rk.mesh);
                rk.geo.dispose();
                rk.mat.dispose();
                rockets.splice(i, 1);
                continue;
            }

            rk.x += (dx / dist) * moveDist;
            rk.y += (dy / dist) * moveDist;
            rk.z += (dz / dist) * moveDist;

            const rTail = rk.trail.pop();
            rTail.x = rk.x;
            rTail.y = rk.y;
            rTail.z = rk.z;
            rk.trail.unshift(rTail);

            const posArr = rk.geo.attributes.position.array;
            const colArr = rk.geo.attributes.color.array;
            const segs = rk.trail.length - 1;

            for (let s = 0; s < segs; s++) {
                const p0 = rk.trail[s];
                const p1 = rk.trail[s + 1];
                const vIdx = s * 6;

                posArr[vIdx] = p0.x;     posArr[vIdx + 1] = p0.y;     posArr[vIdx + 2] = p0.z;
                posArr[vIdx + 3] = p1.x; posArr[vIdx + 4] = p1.y; posArr[vIdx + 5] = p1.z;

                const f0 = 1 - s / segs;
                const f1 = 1 - (s + 1) / segs;

                colArr[vIdx] = 1.0 * f0;     colArr[vIdx + 1] = 0.78 * f0; colArr[vIdx + 2] = 0.35 * f0;
                colArr[vIdx + 3] = 1.0 * f1; colArr[vIdx + 4] = 0.78 * f1; colArr[vIdx + 5] = 0.35 * f1;
            }
            rk.geo.attributes.position.needsUpdate = true;
            rk.geo.attributes.color.needsUpdate = true;
        }

        // 2. Cập nhật các chùm sợi pháo hoa chuyển sắc từ tâm ra ngọn
        for (let i = fireworks.length - 1; i >= 0; i--) {
            const fw = fireworks[i];
            const linePos = fw.lineGeo.attributes.position.array;
            const lineCol = fw.lineGeo.attributes.color.array;
            const tipPos = fw.tipGeo.attributes.position.array;
            const tipCol = fw.tipGeo.attributes.color.array;

            const segsPerSpark = fw.trailLen - 1;
            const drag = fw.isPalm ? 0.962 : 0.954;
            const dragFactor = Math.pow(drag, step);
            const gravity = fw.isPalm ? 0.0018 : 0.0012;

            for (let j = 0; j < fw.sparks.length; j++) {
                const sp = fw.sparks[j];
                const head = sp.trail[0];

                const nx = head.x + sp.vx * step;
                const ny = head.y + sp.vy * step;
                const nz = head.z + sp.vz * step;

                const sTail = sp.trail.pop();
                sTail.x = nx;
                sTail.y = ny;
                sTail.z = nz;
                sp.trail.unshift(sTail);

                sp.vx *= dragFactor;
                sp.vy = sp.vy * dragFactor - gravity * step;
                sp.vz *= dragFactor;

                const twinkle = fw.life < 0.42
                    ? (0.55 + 0.45 * Math.sin(time * 26 + sp.twinklePhase))
                    : 1.0;

                // Cập nhật hạt sáng ở đầu ngọn tia lửa
                tipPos[j * 3] = nx;
                tipPos[j * 3 + 1] = ny;
                tipPos[j * 3 + 2] = nz;

                tipCol[j * 3] = fw.theme.outer.r * twinkle;
                tipCol[j * 3 + 1] = fw.theme.outer.g * twinkle;
                tipCol[j * 3 + 2] = fw.theme.outer.b * twinkle;

                // Cập nhật dải sợi chuyển màu: Đầu ngọn (outer) -> Thân tia (mid) -> Gốc tâm (inner)
                for (let s = 0; s < segsPerSpark; s++) {
                    const p0 = sp.trail[s];
                    const p1 = sp.trail[s + 1];
                    const vIdx = (j * segsPerSpark + s) * 6;

                    linePos[vIdx] = p0.x;     linePos[vIdx + 1] = p0.y;     linePos[vIdx + 2] = p0.z;
                    linePos[vIdx + 3] = p1.x; linePos[vIdx + 4] = p1.y; linePos[vIdx + 5] = p1.z;

                    const r0 = s / segsPerSpark;
                    const r1 = (s + 1) / segsPerSpark;

                    // Điểm đầu đoạn (gần ngọn hơn)
                    if (r0 < 0.45) tempColor.copy(fw.theme.outer).lerp(fw.theme.mid, r0 / 0.45);
                    else tempColor.copy(fw.theme.mid).lerp(fw.theme.inner, (r0 - 0.45) / 0.55);
                    const fade0 = Math.pow(1 - r0, 0.75) * twinkle;

                    lineCol[vIdx] = tempColor.r * fade0;
                    lineCol[vIdx + 1] = tempColor.g * fade0;
                    lineCol[vIdx + 2] = tempColor.b * fade0;

                    // Điểm cuối đoạn (gần tâm hơn)
                    if (r1 < 0.45) tempColor.copy(fw.theme.outer).lerp(fw.theme.mid, r1 / 0.45);
                    else tempColor.copy(fw.theme.mid).lerp(fw.theme.inner, (r1 - 0.45) / 0.55);
                    const fade1 = Math.pow(1 - r1, 0.75) * twinkle;

                    lineCol[vIdx + 3] = tempColor.r * fade1;
                    lineCol[vIdx + 4] = tempColor.g * fade1;
                    lineCol[vIdx + 5] = tempColor.b * fade1;
                }
            }

            fw.lineGeo.attributes.position.needsUpdate = true;
            fw.lineGeo.attributes.color.needsUpdate = true;
            fw.tipGeo.attributes.position.needsUpdate = true;
            fw.tipGeo.attributes.color.needsUpdate = true;

            fw.life -= 0.0125 * step;
            fw.lineMat.opacity = Math.max(0, fw.life);
            fw.tipMat.opacity = Math.max(0, fw.life);

            if (fw.life <= 0) {
                bgGroup.remove(fw.linesMesh);
                bgGroup.remove(fw.tipsMesh);
                fw.lineGeo.dispose();
                fw.lineMat.dispose();
                fw.tipGeo.dispose();
                fw.tipMat.dispose();
                fireworks.splice(i, 1);
            }
        }

        // 3. Cập nhật bụi ánh sáng lơ lửng
        const dPos = dustGeo.attributes.position.array;
        for (let i = 0; i < dustCount; i++) {
            const m = dustMeta[i];
            dPos[i * 3 + 1] += m.vy * step;
            dPos[i * 3] += Math.sin(time * m.freq + m.phase) * m.amp * step;
            if (dPos[i * 3 + 1] > 15) {
                dPos[i * 3 + 1] = 0.2;
                dPos[i * 3] = (Math.random() - 0.5) * 36;
            }
        }
        dustGeo.attributes.position.needsUpdate = true;
    }

    function dispose() {
        disposed = true;
        pendingTimers.forEach((id) => clearTimeout(id));
        pendingTimers.clear();

        for (let i = rockets.length - 1; i >= 0; i--) {
            const rk = rockets[i];
            bgGroup.remove(rk.mesh);
            rk.geo.dispose();
            rk.mat.dispose();
        }
        rockets.length = 0;

        for (let i = fireworks.length - 1; i >= 0; i--) {
            const fw = fireworks[i];
            bgGroup.remove(fw.linesMesh);
            bgGroup.remove(fw.tipsMesh);
            fw.lineGeo.dispose();
            fw.lineMat.dispose();
            fw.tipGeo.dispose();
            fw.tipMat.dispose();
        }
        fireworks.length = 0;

        dustGeo.dispose();
        dustMat.dispose();
        dotTex.dispose();
        scene.remove(bgGroup);
    }

    return {
        group: bgGroup,
        update,
        spawnShootingStar: () => launchFirework(),
        dispose
    };
}