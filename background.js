// background.js - Nền đen tuyền (#000000), bụi ánh sáng lơ lửng & pháo hoa Năm Mới

function createBackground(scene) {
    const bgGroup = new THREE.Group();

    // Nền đen thuần túy để tôn trọn ánh sáng của cây hoa anh đào
    scene.background = new THREE.Color(0x000000);
    scene.fog = new THREE.FogExp2(0x000000, 0.012);

    function createSoftDotTexture() {
        const c = document.createElement('canvas');
        c.width = 64;
        c.height = 64;
        const ctx = c.getContext('2d');
        const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 30);
        g.addColorStop(0.0, 'rgba(255, 255, 255, 1)');
        g.addColorStop(0.28, 'rgba(255, 215, 185, 0.85)');
        g.addColorStop(0.68, 'rgba(255, 115, 165, 0.22)');
        g.addColorStop(1.0, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, 64, 64);
        return new THREE.CanvasTexture(c);
    }
    const dotTex = createSoftDotTexture();

    // 1. Bụi ánh sáng hồng đào & vàng kim bay nhẹ trong nền đen
    const dustCount = 750;
    const dustPos = new Float32Array(dustCount * 3);
    const dustCol = new Float32Array(dustCount * 3);
    const dustMeta = [];

    const dustPalette = [
        new THREE.Color(0xff9ec7),
        new THREE.Color(0xffd670),
        new THREE.Color(0xffcce5),
        new THREE.Color(0xff6b9d)
    ];

    for (let i = 0; i < dustCount; i++) {
        dustPos[i * 3] = (Math.random() - 0.5) * 34;
        dustPos[i * 3 + 1] = Math.random() * 16;
        dustPos[i * 3 + 2] = (Math.random() - 0.5) * 26;

        const c = dustPalette[Math.floor(Math.random() * dustPalette.length)];
        const b = 0.28 + Math.random() * 0.55;
        dustCol[i * 3] = c.r * b;
        dustCol[i * 3 + 1] = c.g * b;
        dustCol[i * 3 + 2] = c.b * b;

        dustMeta.push({
            vy: 0.003 + Math.random() * 0.008,
            freq: 0.35 + Math.random() * 0.8,
            amp: 0.002 + Math.random() * 0.006,
            phase: Math.random() * Math.PI * 2
        });
    }

    const dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
    dustGeo.setAttribute('color', new THREE.BufferAttribute(dustCol, 3));

    bgGroup.add(new THREE.Points(dustGeo, new THREE.PointsMaterial({
        size: 0.12,
        map: dotTex,
        vertexColors: true,
        transparent: true,
        opacity: 0.68,
        blending: THREE.AdditiveBlending,
        depthWrite: false
    })));

    // 2. Pháo hoa 3D nở trên nền trời đen (tự bắn thưa hoặc khi gửi lời chúc)
    const fireworks = [];
    const fwColors = [0xffd75e, 0xff70b5, 0xffe699, 0xff4d6d, 0xffb3d9];

    function launchFirework(customX = null, customY = null) {
        if (fireworks.length >= 20) {
            const oldest = fireworks.shift();
            bgGroup.remove(oldest.points);
            oldest.geo.dispose();
            oldest.mat.dispose();
        }
        const cx = customX !== null ? customX : (Math.random() - 0.5) * 14;
        const cy = customY !== null ? customY : 6.4 + Math.random() * 3.6;
        const cz = -5.0 - Math.random() * 6.0;

        const count = 85;
        const pos = new Float32Array(count * 3);
        const vel = [];
        const baseCol = new THREE.Color(fwColors[Math.floor(Math.random() * fwColors.length)]);

        for (let i = 0; i < count; i++) {
            pos[i * 3] = cx;
            pos[i * 3 + 1] = cy;
            pos[i * 3 + 2] = cz;

            const u = Math.random();
            const v = Math.random();
            const theta = u * Math.PI * 2;
            const phi = Math.acos(2 * v - 1);
            const speed = 0.05 + Math.random() * 0.075;

            vel.push({
                vx: Math.sin(phi) * Math.cos(theta) * speed,
                vy: Math.cos(phi) * speed,
                vz: Math.sin(phi) * Math.sin(theta) * speed
            });
        }

        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
        const mat = new THREE.PointsMaterial({
            size: 0.22,
            map: dotTex,
            color: baseCol,
            transparent: true,
            opacity: 1.0,
            blending: THREE.AdditiveBlending,
            depthWrite: false
        });

        const points = new THREE.Points(geo, mat);
        bgGroup.add(points);
        fireworks.push({ points, geo, mat, vel, life: 1.0 });
    }

    scene.add(bgGroup);
    let nextAutoFw = 2.5;

    function update(time, dt) {
        const step = Math.min(((dt || (1 / 60)) * 60), 3);

        if (time > nextAutoFw) {
            launchFirework();
            nextAutoFw = time + 3.5 + Math.random() * 2.5;
        }

        const dPos = dustGeo.attributes.position.array;
        for (let i = 0; i < dustCount; i++) {
            const m = dustMeta[i];
            dPos[i * 3 + 1] += m.vy * step;
            dPos[i * 3] += Math.sin(time * m.freq + m.phase) * m.amp * step;
            if (dPos[i * 3 + 1] > 15) {
                dPos[i * 3 + 1] = 0.2;
                dPos[i * 3] = (Math.random() - 0.5) * 34;
            }
        }
        dustGeo.attributes.position.needsUpdate = true;

        const drag = Math.pow(0.965, step);
        for (let i = fireworks.length - 1; i >= 0; i--) {
            const fw = fireworks[i];
            const arr = fw.geo.attributes.position.array;
            for (let j = 0; j < fw.vel.length; j++) {
                const v = fw.vel[j];
                arr[j * 3] += v.vx * step;
                arr[j * 3 + 1] += v.vy * step;
                arr[j * 3 + 2] += v.vz * step;

                v.vx *= drag;
                v.vy = v.vy * drag - 0.0013 * step;
                v.vz *= drag;
            }
            fw.geo.attributes.position.needsUpdate = true;
            fw.life -= 0.015 * step;
            fw.mat.opacity = Math.max(0, fw.life);

            if (fw.life <= 0) {
                bgGroup.remove(fw.points);
                fw.geo.dispose();
                fw.mat.dispose();
                fireworks.splice(i, 1);
            }
        }
    }

    return {
        group: bgGroup,
        update,
        spawnShootingStar: () => launchFirework()
    };
}