// tree.js - Cây Hoa Anh Đào Cổ Thụ 3D:
// 14.000 hạt chấm bi bokeh & hoa 5 cánh GLSL Shader, 8 đèn lồng treo điểm xuyết,
// hỗ trợ thêm ảnh, gỡ từng ảnh/lời chúc và tự động cân đối lại vị trí trên tán cây

function createChristmasTree(scene, camera, rendererDom, callbacks) {
    const rootGroup = new THREE.Group();

    // =========================================================
    // 1. CUSTOM GLSL SHADER CHO HẠT CHẤM BI BOKEH & HOA 5 CÁNH
    // =========================================================
    const particleVertexShader = `
        attribute float aSize;
        attribute float aPhase;
        attribute float aType;
        varying vec3 vColor;
        varying float vAlpha;
        varying float vType;
        uniform float uTime;
        uniform float uPixelRatio;

        void main() {
            vColor = color;
            vType = aType;

            float twinkle = 0.76 + 0.24 * sin(uTime * (2.0 + mod(aPhase, 2.4)) + aPhase);
            vAlpha = twinkle;

            vec3 animatedPos = position;
            float heightFactor = clamp((position.y - 1.5) / 5.0, 0.0, 1.0);
            animatedPos.x += sin(uTime * 1.1 + aPhase * 0.5 + position.y) * 0.035 * heightFactor;
            animatedPos.z += cos(uTime * 0.9 + aPhase * 0.5 + position.x) * 0.025 * heightFactor;

            vec4 mvPosition = modelViewMatrix * vec4(animatedPos, 1.0);
            gl_PointSize = aSize * twinkle * uPixelRatio * (182.0 / max(1.5, -mvPosition.z));
            gl_Position = projectionMatrix * mvPosition;
        }
    `;

    const particleFragmentShader = `
        varying vec3 vColor;
        varying float vAlpha;
        varying float vType;

        void main() {
            vec2 uv = gl_PointCoord - vec2(0.5);
            float dist = length(uv);
            if (dist > 0.5) discard;

            float alpha = 0.0;
            vec3 finalColor = vColor;

            if (vType < 0.5) {
                float core = smoothstep(0.22, 0.0, dist);
                float body = smoothstep(0.48, 0.08, dist) * 0.82;
                alpha = core + body;
                finalColor = mix(vColor, vec3(1.0, 0.97, 0.99), core * 0.55);
            } else if (vType < 1.5) {
                float angle = atan(uv.y, uv.x);
                float petal = 0.26 + 0.16 * cos(5.0 * angle);
                float flower = smoothstep(petal + 0.08, petal - 0.04, dist);
                float stamen = smoothstep(0.14, 0.0, dist);
                alpha = flower * 0.94 + stamen * 0.5;
                finalColor = mix(vColor, vec3(1.0, 0.90, 0.58), stamen * 0.72);
            } else {
                float crossX = smoothstep(0.045, 0.0, abs(uv.y)) * smoothstep(0.48, 0.0, abs(uv.x));
                float crossY = smoothstep(0.045, 0.0, abs(uv.x)) * smoothstep(0.48, 0.0, abs(uv.y));
                float core = smoothstep(0.20, 0.0, dist);
                alpha = clamp(crossX + crossY + core, 0.0, 1.0);
                finalColor = mix(vColor, vec3(1.0, 1.0, 1.0), 0.65);
            }

            gl_FragColor = vec4(finalColor, alpha * vAlpha);
        }
    `;

    // =========================================================
    // 2. DÁNG THÂN & CÀNH CÂY ANH ĐÀO CỔ THỤ
    // =========================================================
    const branchCurves = [
        new THREE.CatmullRomCurve3([
            new THREE.Vector3(0.35, 0.0, 0.08),
            new THREE.Vector3(0.18, 0.95, 0.05),
            new THREE.Vector3(-0.18, 2.05, -0.04),
            new THREE.Vector3(0.05, 3.05, 0.02)
        ]),
        new THREE.CatmullRomCurve3([
            new THREE.Vector3(0.28, 0.45, 0.06),
            new THREE.Vector3(-0.22, 0.14, 0.25),
            new THREE.Vector3(-0.68, 0.02, 0.42)
        ]),
        new THREE.CatmullRomCurve3([
            new THREE.Vector3(0.38, 0.45, 0.06),
            new THREE.Vector3(0.85, 0.15, 0.22),
            new THREE.Vector3(1.28, 0.02, 0.35)
        ]),
        new THREE.CatmullRomCurve3([
            new THREE.Vector3(0.32, 0.42, -0.02),
            new THREE.Vector3(0.12, 0.12, -0.45),
            new THREE.Vector3(-0.08, 0.02, -0.85)
        ]),
        new THREE.CatmullRomCurve3([
            new THREE.Vector3(-0.12, 2.25, 0.02),
            new THREE.Vector3(-1.15, 2.75, 0.28),
            new THREE.Vector3(-2.35, 3.05, 0.45),
            new THREE.Vector3(-3.45, 2.85, 0.55)
        ]),
        new THREE.CatmullRomCurve3([
            new THREE.Vector3(-0.05, 2.75, -0.04),
            new THREE.Vector3(-1.05, 3.65, -0.15),
            new THREE.Vector3(-2.15, 4.35, -0.10),
            new THREE.Vector3(-2.95, 4.55, 0.05)
        ]),
        new THREE.CatmullRomCurve3([
            new THREE.Vector3(0.02, 2.55, 0.04),
            new THREE.Vector3(1.05, 3.05, 0.25),
            new THREE.Vector3(2.15, 3.35, 0.38),
            new THREE.Vector3(3.05, 3.20, 0.45)
        ]),
        new THREE.CatmullRomCurve3([
            new THREE.Vector3(0.05, 2.95, -0.02),
            new THREE.Vector3(0.95, 3.85, -0.12),
            new THREE.Vector3(1.95, 4.55, -0.05),
            new THREE.Vector3(2.65, 4.75, 0.08)
        ]),
        new THREE.CatmullRomCurve3([
            new THREE.Vector3(0.05, 3.02, 0.02),
            new THREE.Vector3(-0.18, 4.15, 0.12),
            new THREE.Vector3(0.12, 5.15, -0.05),
            new THREE.Vector3(-0.05, 5.85, 0.0)
        ]),
        new THREE.CatmullRomCurve3([
            new THREE.Vector3(0.0, 2.85, 0.05),
            new THREE.Vector3(0.25, 3.55, 1.05),
            new THREE.Vector3(0.35, 3.95, 1.95)
        ]),
        new THREE.CatmullRomCurve3([
            new THREE.Vector3(-0.04, 2.88, -0.05),
            new THREE.Vector3(-0.75, 3.75, -1.05),
            new THREE.Vector3(-1.45, 4.35, -1.75)
        ]),
        new THREE.CatmullRomCurve3([
            new THREE.Vector3(0.04, 2.92, -0.05),
            new THREE.Vector3(0.75, 3.85, -1.05),
            new THREE.Vector3(1.45, 4.45, -1.70)
        ])
    ];

    branchCurves.forEach((curve, idx) => {
        const pts = curve.getPoints(40);
        const lineGeo = new THREE.BufferGeometry().setFromPoints(pts);
        const lineMat = new THREE.LineBasicMaterial({
            color: idx <= 3 ? 0xc96b38 : 0x9e4b3b,
            transparent: true,
            opacity: idx === 0 ? 0.62 : 0.42
        });
        rootGroup.add(new THREE.Line(lineGeo, lineMat));
    });

    // =========================================================
    // 3. 14.000 HẠT CHẤM BI & HOA ANH ĐÀO PHÂN TẦNG
    // =========================================================
    const trunkCount = 3400;
    const blossomCount = 10600;
    const totalCount = trunkCount + blossomCount;

    const positions = new Float32Array(totalCount * 3);
    const colors = new Float32Array(totalCount * 3);
    const sizes = new Float32Array(totalCount);
    const phases = new Float32Array(totalCount);
    const types = new Float32Array(totalCount);

    const treeTargets = [];
    const galaxyTargets = [];

    const colShadowRose  = new THREE.Color(0xc42567);
    const colVibrantPink = new THREE.Color(0xff6eb0);
    const colSoftSakura  = new THREE.Color(0xffb5d8);
    const colBlossomGlow = new THREE.Color(0xfff0f7);
    const colGoldStamen  = new THREE.Color(0xffd66b);
    const colWoodDark    = new THREE.Color(0x6e3222);
    const colWoodWarm    = new THREE.Color(0xc26636);

    for (let i = 0; i < trunkCount; i++) {
        let curveIdx;
        if (i < 1350) curveIdx = 0;
        else if (i < 1750) curveIdx = 1 + (i % 3);
        else curveIdx = 4 + (i % (branchCurves.length - 4));

        const curve = branchCurves[curveIdx];
        const u = Math.random();
        const pt = curve.getPoint(u);

        let radius;
        if (curveIdx === 0) {
            radius = 0.42 * (1 - u * 0.48) + 0.14 + Math.pow(1 - u, 4) * 0.14;
        } else if (curveIdx <= 3) {
            radius = 0.22 * (1 - u * 0.85) + 0.02;
        } else {
            radius = 0.21 * (1 - u * 0.82) + 0.022;
        }

        const theta = Math.random() * Math.PI * 2;
        const r = radius * (0.55 + Math.random() * 0.48);

        const tx = pt.x + Math.cos(theta) * r;
        const ty = pt.y + (Math.random() - 0.5) * radius * 0.5;
        const tz = pt.z + Math.sin(theta) * r;
        treeTargets.push(new THREE.Vector3(tx, ty, tz));

        const gA = Math.random() * Math.PI * 2;
        const gR = 2.0 + Math.random() * 5.8;
        galaxyTargets.push(new THREE.Vector3(
            Math.cos(gA) * gR,
            0.5 + Math.random() * 6.8,
            Math.sin(gA) * gR
        ));

        positions[i * 3] = tx;
        positions[i * 3 + 1] = ty;
        positions[i * 3 + 2] = tz;

        const c = Math.random() > 0.35 ? colWoodDark : colWoodWarm;
        colors[i * 3] = c.r;
        colors[i * 3 + 1] = c.g;
        colors[i * 3 + 2] = c.b;

        sizes[i] = 0.12 + Math.random() * 0.12;
        phases[i] = Math.random() * Math.PI * 2;
        types[i] = 0.0;
    }

    const blossomPads = [
        { x: -3.55, y: 2.95, z: 0.55,  rx: 1.05, ry: 0.45, rz: 0.95 },
        { x: -2.65, y: 3.25, z: 0.45,  rx: 1.15, ry: 0.50, rz: 1.05 },
        { x: -1.85, y: 3.15, z: 0.85,  rx: 1.05, ry: 0.46, rz: 0.95 },
        { x: -2.85, y: 3.35, z: -0.45, rx: 1.05, ry: 0.46, rz: 0.95 },
        { x: 3.15,  y: 3.25, z: 0.45,  rx: 1.00, ry: 0.44, rz: 0.90 },
        { x: 2.25,  y: 3.45, z: 0.38,  rx: 1.10, ry: 0.48, rz: 1.00 },
        { x: 1.55,  y: 3.35, z: 0.85,  rx: 1.00, ry: 0.45, rz: 0.92 },
        { x: 2.45,  y: 3.45, z: -0.45, rx: 1.00, ry: 0.45, rz: 0.92 },

        { x: -3.05, y: 4.55, z: 0.10,  rx: 1.10, ry: 0.48, rz: 1.00 },
        { x: -2.15, y: 4.50, z: 0.55,  rx: 1.20, ry: 0.52, rz: 1.10 },
        { x: -1.35, y: 4.25, z: 1.05,  rx: 1.15, ry: 0.50, rz: 1.05 },
        { x: -1.65, y: 4.55, z: -0.85, rx: 1.15, ry: 0.50, rz: 1.05 },
        { x: -0.55, y: 4.15, z: 1.45,  rx: 1.10, ry: 0.48, rz: 1.00 },
        { x: 0.45,  y: 4.10, z: 1.75,  rx: 1.05, ry: 0.46, rz: 0.98 },
        { x: 1.25,  y: 4.25, z: 1.15,  rx: 1.12, ry: 0.48, rz: 1.02 },
        { x: 2.05,  y: 4.65, z: 0.45,  rx: 1.18, ry: 0.52, rz: 1.08 },
        { x: 2.75,  y: 4.75, z: 0.08,  rx: 1.05, ry: 0.46, rz: 0.95 },
        { x: 1.55,  y: 4.55, z: -1.15, rx: 1.15, ry: 0.50, rz: 1.05 },
        { x: -1.45, y: 4.45, z: -1.65, rx: 1.10, ry: 0.48, rz: 1.00 },
        { x: 0.05,  y: 4.45, z: -1.55, rx: 1.15, ry: 0.50, rz: 1.05 },

        { x: -1.35, y: 5.35, z: 0.15,  rx: 1.15, ry: 0.52, rz: 1.05 },
        { x: 1.25,  y: 5.35, z: 0.15,  rx: 1.15, ry: 0.52, rz: 1.05 },
        { x: -0.55, y: 5.65, z: 0.55,  rx: 1.15, ry: 0.52, rz: 1.05 },
        { x: 0.55,  y: 5.65, z: 0.45,  rx: 1.15, ry: 0.52, rz: 1.05 },
        { x: 0.0,   y: 5.55, z: -0.65, rx: 1.15, ry: 0.52, rz: 1.05 },
        { x: -0.05, y: 6.05, z: 0.02,  rx: 1.25, ry: 0.56, rz: 1.15 }
    ];

    for (let i = 0; i < blossomCount; i++) {
        const idx = trunkCount + i;
        const pad = blossomPads[i % blossomPads.length];

        const u = Math.random();
        const v = Math.random();
        const theta = u * Math.PI * 2;
        const phi = Math.acos(2 * v - 1);
        const shell = Math.pow(Math.random(), 0.36);

        const localX = pad.rx * shell * Math.sin(phi) * Math.cos(theta);
        const localY = pad.ry * shell * Math.cos(phi);
        const localZ = pad.rz * shell * Math.sin(phi) * Math.sin(theta);
        const edgeDroop = Math.hypot(localX / pad.rx, localZ / pad.rz) * 0.14;

        const tx = pad.x + localX;
        const ty = pad.y + localY - edgeDroop;
        const tz = pad.z + localZ;
        treeTargets.push(new THREE.Vector3(tx, ty, tz));

        const gAngle = theta + pad.y * 0.75;
        const gR = 2.4 + Math.random() * 6.4;
        galaxyTargets.push(new THREE.Vector3(
            Math.cos(gAngle) * gR,
            0.7 + Math.random() * 6.8,
            Math.sin(gAngle) * gR
        ));

        positions[idx * 3] = tx;
        positions[idx * 3 + 1] = ty;
        positions[idx * 3 + 2] = tz;

        const heightInPad = (localY / pad.ry + 1) * 0.5;
        const noise = Math.random();
        let c;
        if (heightInPad < 0.32 && noise < 0.72) {
            c = colShadowRose;
        } else if (heightInPad < 0.65) {
            c = noise < 0.65 ? colVibrantPink : colSoftSakura;
        } else {
            c = noise < 0.52 ? colSoftSakura : (noise < 0.88 ? colBlossomGlow : colGoldStamen);
        }

        colors[idx * 3] = c.r;
        colors[idx * 3 + 1] = c.g;
        colors[idx * 3 + 2] = c.b;

        const sizeRoll = Math.random();
        if (sizeRoll < 0.56) {
            sizes[idx] = 0.13 + Math.random() * 0.13;
            types[idx] = 0.0;
        } else if (sizeRoll < 0.88) {
            sizes[idx] = 0.24 + Math.random() * 0.17;
            types[idx] = 1.0;
        } else {
            sizes[idx] = 0.28 + Math.random() * 0.20;
            types[idx] = 2.0;
        }

        phases[idx] = Math.random() * Math.PI * 2;
    }

    const particleGeo = new THREE.BufferGeometry();
    particleGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    particleGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    particleGeo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    particleGeo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
    particleGeo.setAttribute('aType', new THREE.BufferAttribute(types, 1));

    const particleUniforms = {
        uTime: { value: 0 },
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) }
    };

    const particleMat = new THREE.ShaderMaterial({
        uniforms: particleUniforms,
        vertexShader: particleVertexShader,
        fragmentShader: particleFragmentShader,
        vertexColors: true,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending
    });

    rootGroup.add(new THREE.Points(particleGeo, particleMat));

    // =========================================================
    // 4. 8 CHIẾC ĐÈN LỒNG NHỎ TREO ĐIỂM XUYẾT DƯỚI TÁN CÂY
    // =========================================================
    const lanterns = [];
    const lanternPositions = [
        new THREE.Vector3(-3.35, 2.55, 0.52),
        new THREE.Vector3(-2.15, 2.75, 0.72),
        new THREE.Vector3(-1.25, 3.65, 1.05),
        new THREE.Vector3(1.25,  3.65, 1.05),
        new THREE.Vector3(2.25,  2.85, 0.45),
        new THREE.Vector3(3.05,  2.80, 0.42),
        new THREE.Vector3(-1.65, 4.10, -0.75),
        new THREE.Vector3(1.65,  4.15, -0.75)
    ];

    const lanternBodyGeo = new THREE.CylinderGeometry(0.085, 0.075, 0.22, 16);
    const cordGeo = new THREE.CylinderGeometry(0.006, 0.006, 0.32, 6);
    const rimGeo = new THREE.CylinderGeometry(0.068, 0.068, 0.025, 14);
    const tasselGeo = new THREE.CylinderGeometry(0.008, 0.022, 0.16, 8);

    const redLanternMat = new THREE.MeshPhysicalMaterial({
        color: 0xd9162a,
        emissive: 0x800916,
        emissiveIntensity: 0.85,
        roughness: 0.2,
        metalness: 0.2
    });
    const goldAccentMat = new THREE.MeshBasicMaterial({ color: 0xffd666 });

    lanternPositions.forEach((tPos, i) => {
        const unit = new THREE.Group();
        const cord = new THREE.Mesh(cordGeo, goldAccentMat);
        cord.position.y = 0.25;
        const body = new THREE.Mesh(lanternBodyGeo, redLanternMat);
        const topRim = new THREE.Mesh(rimGeo, goldAccentMat);
        topRim.position.y = 0.11;
        const botRim = new THREE.Mesh(rimGeo, goldAccentMat);
        botRim.position.y = -0.11;
        const tassel = new THREE.Mesh(tasselGeo, goldAccentMat);
        tassel.position.y = -0.20;

        unit.add(cord, body, topRim, botRim, tassel);
        unit.position.copy(tPos);

        const gAngle = (i / lanternPositions.length) * Math.PI * 2;
        const gPos = new THREE.Vector3(Math.cos(gAngle) * 4.2, 2.2 + (i % 3) * 1.1, Math.sin(gAngle) * 4.2);

        rootGroup.add(unit);
        lanterns.push({ mesh: unit, treePos: tPos.clone(), galaxyPos: gPos, phase: i * 0.9 });
    });

    // =========================================================
    // 5. CÁNH HOA ANH ĐÀO BAY RƠI & THẢM HOA DƯỚI GỐC
    // =========================================================
    function createPetalSpriteTexture() {
        const c = document.createElement('canvas');
        c.width = 64;
        c.height = 64;
        const ctx = c.getContext('2d');
        ctx.translate(32, 32);
        const g = ctx.createRadialGradient(0, -4, 2, 0, 0, 24);
        g.addColorStop(0, '#fff7fb');
        g.addColorStop(0.55, '#ff99c8');
        g.addColorStop(1, 'rgba(255, 95, 160, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(0, 16);
        ctx.bezierCurveTo(-18, 6, -16, -16, -4, -20);
        ctx.lineTo(0, -14);
        ctx.lineTo(4, -20);
        ctx.bezierCurveTo(16, -16, 18, 6, 0, 16);
        ctx.fill();
        return new THREE.CanvasTexture(c);
    }
    const petalTex = createPetalSpriteTexture();

    const fallingCount = 340;
    const fallingPos = new Float32Array(fallingCount * 3);
    const fallingMeta = [];
    for (let i = 0; i < fallingCount; i++) {
        fallingPos[i * 3] = (Math.random() - 0.5) * 7.6;
        fallingPos[i * 3 + 1] = 0.08 + Math.random() * 5.6;
        fallingPos[i * 3 + 2] = (Math.random() - 0.5) * 4.6;
        fallingMeta.push({
            vy: 0.007 + Math.random() * 0.014,
            swayFreq: 0.8 + Math.random() * 1.3,
            swayAmp: 0.007 + Math.random() * 0.011,
            phase: Math.random() * Math.PI * 2
        });
    }
    const fallingGeo = new THREE.BufferGeometry();
    fallingGeo.setAttribute('position', new THREE.BufferAttribute(fallingPos, 3));
    rootGroup.add(new THREE.Points(fallingGeo, new THREE.PointsMaterial({
        size: 0.24,
        map: petalTex,
        transparent: true,
        opacity: 0.88,
        blending: THREE.AdditiveBlending,
        depthWrite: false
    })));

    const carpetCount = 800;
    const carpetPos = new Float32Array(carpetCount * 3);
    const carpetCol = new Float32Array(carpetCount * 3);
    for (let i = 0; i < carpetCount; i++) {
        const a = Math.random() * Math.PI * 2;
        const r = Math.pow(Math.random(), 0.72) * 3.6;
        carpetPos[i * 3] = Math.cos(a) * r;
        carpetPos[i * 3 + 1] = 0.02 + Math.random() * 0.04;
        carpetPos[i * 3 + 2] = Math.sin(a) * r * 0.82;

        const c = Math.random() > 0.25 ? colSoftSakura : colVibrantPink;
        carpetCol[i * 3] = c.r;
        carpetCol[i * 3 + 1] = c.g;
        carpetCol[i * 3 + 2] = c.b;
    }
    const carpetGeo = new THREE.BufferGeometry();
    carpetGeo.setAttribute('position', new THREE.BufferAttribute(carpetPos, 3));
    carpetGeo.setAttribute('color', new THREE.BufferAttribute(carpetCol, 3));
    const carpetPoints = new THREE.Points(carpetGeo, new THREE.PointsMaterial({
        size: 0.18,
        map: petalTex,
        vertexColors: true,
        transparent: true,
        opacity: 0.72,
        blending: THREE.AdditiveBlending,
        depthWrite: false
    }));
    rootGroup.add(carpetPoints);

    // =========================================================
    // 6. KHUNG ẢNH KỶ NIỆM 3D & QUẢ CẦU LỜI CHÚC (THÊM & GỠ ẢNH)
    // =========================================================
    const interactiveGroup = new THREE.Group();
    rootGroup.add(interactiveGroup);

    const interactiveItems = [];
    const attachedObjects = [];

    function computeSlotPositions(index) {
        const pad = blossomPads[(index * 4) % blossomPads.length];
        const angle = index * 2.39996323;
        const treePos = new THREE.Vector3(
            pad.x + Math.cos(angle) * (pad.rx * 0.72),
            pad.y - 0.1,
            pad.z + Math.sin(angle) * (pad.rz * 0.72) + 0.35
        );
        const galaxyPos = new THREE.Vector3(
            Math.cos(angle) * 4.5,
            1.4 + ((index * 0.85) % 4.6),
            Math.sin(angle) * 4.5
        );
        return { treePos, galaxyPos };
    }

    const textureLoader = new THREE.TextureLoader();

    function drawRoundedRect(ctx, x, y, width, height, radius) {
        if (typeof ctx.roundRect === 'function') {
            ctx.roundRect(x, y, width, height, radius);
            return;
        }
        const r = Math.min(radius, width / 2, height / 2);
        ctx.moveTo(x + r, y);
        ctx.lineTo(x + width - r, y);
        ctx.quadraticCurveTo(x + width, y, x + width, y + r);
        ctx.lineTo(x + width, y + height - r);
        ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
        ctx.lineTo(x + r, y + height);
        ctx.quadraticCurveTo(x, y + height, x, y + height - r);
        ctx.lineTo(x, y + r);
        ctx.quadraticCurveTo(x, y, x + r, y);
        ctx.closePath();
    }

    function disposeMaterial(mat) {
        if (!mat) return;
        if (mat.map) mat.map.dispose();
        mat.dispose();
    }

    function disposeObject3D(root) {
        root.traverse((child) => {
            if (child.geometry) {
                child.geometry.dispose();
            }
            if (child.material) {
                if (Array.isArray(child.material)) {
                    child.material.forEach(disposeMaterial);
                } else {
                    disposeMaterial(child.material);
                }
            }
        });
    }

    function addPhotoItem(photoData) {
        const idx = attachedObjects.length;
        const { treePos, galaxyPos } = computeSlotPositions(idx);

        const holder = new THREE.Group();
        holder.position.copy(treePos);

        const frameMesh = new THREE.Mesh(
            new THREE.PlaneGeometry(0.84, 1.0),
            new THREE.MeshBasicMaterial({ color: 0xffcf6b, side: THREE.DoubleSide })
        );
        holder.add(frameMesh);

        const photoMat = new THREE.MeshBasicMaterial({ color: 0x222222, side: THREE.DoubleSide });
        const photoPlane = new THREE.Mesh(new THREE.PlaneGeometry(0.74, 0.74), photoMat);
        photoPlane.position.set(0, 0.06, 0.01);
        holder.add(photoPlane);

        const payload = { type: 'photo', ...photoData, holder, _disposed: false };

        if (photoData && photoData.imageUrl) {
            textureLoader.load(
                photoData.imageUrl,
                (tex) => {
                    if (payload._disposed) {
                        tex.dispose();
                        return;
                    }
                    tex.encoding = THREE.sRGBEncoding;
                    photoMat.map = tex;
                    photoMat.color.setHex(0xffffff);
                    photoMat.needsUpdate = true;
                },
                undefined,
                () => {
                    // Keep fallback dark placeholder material if image fails to load
                }
            );
        }

        const capCanvas = document.createElement('canvas');
        capCanvas.width = 256;
        capCanvas.height = 64;
        const ctx = capCanvas.getContext('2d');
        ctx.fillStyle = '#fff5f8';
        ctx.fillRect(0, 0, 256, 64);
        ctx.fillStyle = '#991b3b';
        ctx.font = 'bold 23px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String((photoData && photoData.caption) || 'Xuân 2027').slice(0, 20), 128, 32);

        const capMesh = new THREE.Mesh(
            new THREE.PlaneGeometry(0.74, 0.17),
            new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(capCanvas), side: THREE.DoubleSide })
        );
        capMesh.position.set(0, -0.37, 0.01);
        holder.add(capMesh);

        frameMesh.userData = payload;
        photoPlane.userData = payload;
        capMesh.userData = payload;
        interactiveItems.push(frameMesh, photoPlane, capMesh);

        interactiveGroup.add(holder);
        attachedObjects.push({ holder, treePos, galaxyPos, data: payload });
        return payload;
    }

    function addWishItem(wishData) {
        const idx = attachedObjects.length;
        const { treePos, galaxyPos } = computeSlotPositions(idx);

        const holder = new THREE.Group();
        holder.position.copy(treePos);

        const orbColor = new THREE.Color((wishData && wishData.color) || '#ff3355');
        const sphere = new THREE.Mesh(
            new THREE.SphereGeometry(0.22, 24, 24),
            new THREE.MeshBasicMaterial({ color: orbColor })
        );
        holder.add(sphere);

        const orbitRing = new THREE.Mesh(
            new THREE.TorusGeometry(0.31, 0.013, 8, 32),
            new THREE.MeshBasicMaterial({ color: 0xffe07d })
        );
        orbitRing.rotation.x = 1.1;
        holder.add(orbitRing);

        const tagCanvas = document.createElement('canvas');
        tagCanvas.width = 256;
        tagCanvas.height = 64;
        const ctx = tagCanvas.getContext('2d');
        ctx.fillStyle = 'rgba(20, 6, 14, 0.88)';
        ctx.beginPath();
        drawRoundedRect(ctx, 14, 10, 228, 44, 22);
        ctx.fill();
        ctx.strokeStyle = '#ffd466';
        ctx.lineWidth = 3;
        ctx.stroke();

        ctx.fillStyle = '#ffe9a6';
        ctx.font = 'bold 22px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('🧧 ' + String((wishData && wishData.sender) || 'Ẩn danh').slice(0, 14), 128, 33);

        const tagSprite = new THREE.Sprite(new THREE.SpriteMaterial({
            map: new THREE.CanvasTexture(tagCanvas),
            transparent: true
        }));
        tagSprite.position.set(0, -0.37, 0);
        tagSprite.scale.set(0.98, 0.24, 1);
        holder.add(tagSprite);

        const payload = { type: 'wish', ...wishData, holder, _disposed: false };
        sphere.userData = payload;
        tagSprite.userData = payload;
        interactiveItems.push(sphere, tagSprite);

        interactiveGroup.add(holder);
        attachedObjects.push({ holder, treePos, galaxyPos, data: payload });
        return payload;
    }

    // Gỡ một ảnh hoặc lời chúc khỏi cây và sắp xếp lại vị trí các khung còn lại
    function removeItem(targetData) {
        const idx = attachedObjects.findIndex(o => o.data === targetData);
        if (idx === -1) return false;

        targetData._disposed = true;
        const [removed] = attachedObjects.splice(idx, 1);
        interactiveGroup.remove(removed.holder);
        disposeObject3D(removed.holder);

        for (let i = interactiveItems.length - 1; i >= 0; i--) {
            if (interactiveItems[i].userData === targetData) {
                interactiveItems.splice(i, 1);
            }
        }

        attachedObjects.forEach((obj, newIdx) => {
            const { treePos, galaxyPos } = computeSlotPositions(newIdx);
            obj.treePos.copy(treePos);
            obj.galaxyPos.copy(galaxyPos);
        });
        return true;
    }

    // =========================================================
    // 7. CHUYỂN CHẾ ĐỘ & CLICK XEM CHI TIẾT
    // =========================================================
    let currentMode = 'tree';
    let focusedIndex = 0;

    function setMode(mode) {
        currentMode = mode;
        if (mode === 'focus' && attachedObjects.length > 0) {
            const item = attachedObjects[focusedIndex % attachedObjects.length].data;
            focusedIndex++;
            if (callbacks && callbacks.onInspect) {
                callbacks.onInspect(item);
            }
        }
    }

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let downX = 0, downY = 0;

    function onPointerDown(e) {
        downX = e.clientX;
        downY = e.clientY;
    }

    function onPointerUp(e) {
        if (Math.hypot(e.clientX - downX, e.clientY - downY) > 6) return;
        const rect = rendererDom.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

        raycaster.setFromCamera(pointer, camera);
        const hits = raycaster.intersectObjects(interactiveItems, false);
        if (hits.length > 0 && hits[0].object.userData) {
            if (callbacks && callbacks.onInspect) {
                callbacks.onInspect(hits[0].object.userData);
            }
        }
    }

    if (rendererDom) {
        rendererDom.addEventListener('pointerdown', onPointerDown);
        rendererDom.addEventListener('pointerup', onPointerUp);
    }

    scene.add(rootGroup);

    // =========================================================
    // 8. VÒNG LẶP CẬP NHẬT CHUYỂN ĐỘNG 60FPS
    // =========================================================
    function update(time) {
        particleUniforms.uTime.value = time;
        const isExploded = (currentMode === 'explode' || currentMode === 'focus');

        if (!isExploded) {
            rootGroup.rotation.y = Math.sin(time * 0.35) * 0.16;
        } else {
            rootGroup.rotation.y += 0.0025;
        }

        const posArr = particleGeo.attributes.position.array;
        for (let i = 0; i < totalCount; i++) {
            const target = isExploded ? galaxyTargets[i] : treeTargets[i];
            const ix = i * 3;
            posArr[ix] += (target.x - posArr[ix]) * 0.055;
            posArr[ix + 1] += (target.y - posArr[ix + 1]) * 0.055;
            posArr[ix + 2] += (target.z - posArr[ix + 2]) * 0.055;
        }
        particleGeo.attributes.position.needsUpdate = true;

        const fArr = fallingGeo.attributes.position.array;
        for (let i = 0; i < fallingCount; i++) {
            const m = fallingMeta[i];
            fArr[i * 3 + 1] -= m.vy;
            fArr[i * 3] += Math.sin(time * m.swayFreq + m.phase) * m.swayAmp;
            if (fArr[i * 3 + 1] < 0.05) {
                fArr[i * 3] = (Math.random() - 0.5) * 7.6;
                fArr[i * 3 + 1] = 3.2 + Math.random() * 2.6;
                fArr[i * 3 + 2] = (Math.random() - 0.5) * 4.6;
            }
        }
        fallingGeo.attributes.position.needsUpdate = true;
        carpetPoints.visible = !isExploded;

        lanterns.forEach(l => {
            const target = isExploded ? l.galaxyPos : l.treePos;
            l.mesh.position.lerp(target, 0.06);
            l.mesh.rotation.z = Math.sin(time * 1.6 + l.phase) * 0.07;
        });

        attachedObjects.forEach((obj, idx) => {
            const target = isExploded ? obj.galaxyPos : obj.treePos;
            obj.holder.position.lerp(target, 0.06);
            obj.holder.position.y += Math.sin(time * 1.8 + idx) * 0.0015;
            obj.holder.lookAt(camera.position);

            const targetScale = isExploded ? 1.25 : 0.88;
            const cur = obj.holder.scale.x;
            obj.holder.scale.setScalar(cur + (targetScale - cur) * 0.08);
        });
    }

    function dispose() {
        if (rendererDom) {
            rendererDom.removeEventListener('pointerdown', onPointerDown);
            rendererDom.removeEventListener('pointerup', onPointerUp);
        }
        attachedObjects.forEach((obj) => {
            obj.data._disposed = true;
        });
        attachedObjects.length = 0;
        interactiveItems.length = 0;
        disposeObject3D(rootGroup);
        scene.remove(rootGroup);
    }

    return {
        group: rootGroup,
        update,
        addPhotoItem,
        addWishItem,
        removeItem,
        setMode,
        getMode: () => currentMode,
        getItems: () => attachedObjects.map(o => o.data),
        dispose
    };
}