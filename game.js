import * as THREE from "three";

const byId = (id) => {
    const element = document.getElementById(id);
    if (!element) throw new Error(`Missing required game element: #${id}`);
    return element;
};

const ui = {
    container: byId("gameContainer"),
    hud: byId("gameHud"),
    rightDashboard: byId("rightDashboard"),
    mainMenu: byId("mainMenu"),
    settingsScreen: byId("settingsScreen"),
    pauseScreen: byId("pauseScreen"),
    gameOverScreen: byId("gameOverScreen"),
    touchControls: byId("touchControls"),
    footer: byId("raceFooter"),
    status: byId("gameStatus"),
    speed: byId("speed"),
    speedBar: byId("speedBar"),
    distance: byId("distance"),
    score: byId("score"),
    coins: byId("coins"),
    level: byId("level"),
    healthBar: byId("healthBar"),
    healthPercent: byId("healthPercent"),
    nitroBar: byId("nitroBar"),
    nitroPercent: byId("nitroPercent"),
    speedLines: byId("speedLines"),
    toast: byId("toast"),
    soundToggle: byId("soundToggle"),
    settingsSoundToggle: byId("settingsSoundToggle"),
    pauseButton: byId("pauseBtn"),
    restartButton: byId("restartBtn"),
    selectedCarName: byId("selectedCarName"),
    carSwatch: byId("carSwatch"),
    footerCarName: byId("footerCarName")
};

const clamp = THREE.MathUtils.clamp;
const lerp = THREE.MathUtils.lerp;
const lanePositions = [-5.25, -1.75, 1.75, 5.25];
const carChoices = [
    { name: "Vortex GT", color: 0xf13b32, css: "#f13b32" },
    { name: "Nebula R", color: 0x1678ed, css: "#1678ed" },
    { name: "Solar X", color: 0xffc72b, css: "#ffc72b" },
    { name: "Onyx S", color: 0xd8e4ed, css: "#d8e4ed" }
];

let scene;
let camera;
let renderer;
let playerCar;
let playerPaintMaterials = [];
let playerWheels = [];
let trafficPool = [];
let coins = [];
let obstacles = [];
let laneMarkers = [];
let roadsideLoopItems = [];
let cloudGroups = [];
let particles = [];
let keys = Object.create(null);
let touchInputs = Object.create(null);
let selectedCarIndex = 0;
let mode = "menu";
let soundEnabled = true;
let speed = 0;
let distance = 0;
let score = 0;
let coinCount = 0;
let nitro = 100;
let health = 100;
let maxSpeed = 0;
let playerX = 0;
let difficulty = 1;
let trafficTimer = 0;
let smokeTimer = 0;
let invulnerableTimer = 0;
let crashCameraTimer = 0;
let toastTimer = 0;
let audioContext;
let engineOscillator;
let engineGain;
let musicGain;
let nitroOscillator;
let nitroGain;
let brakeOscillator;
let brakeGain;

const clock = new THREE.Clock();

function createScene() {
    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x9ab8ca);
    scene.fog = new THREE.FogExp2(0x9ab8ca, 0.0025);

    camera = new THREE.PerspectiveCamera(64, 1, 0.1, 650);
    camera.position.set(0, 7.3, 18);
    camera.lookAt(0, 1, -18);

    renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: false,
        powerPreference: "high-performance"
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isTouchDevice() ? 1.25 : 1.6));
    renderer.setSize(ui.container.clientWidth, ui.container.clientHeight);
    renderer.shadowMap.enabled = !isTouchDevice();
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    ui.container.prepend(renderer.domElement);

    const hemisphere = new THREE.HemisphereLight(0xdaf3ff, 0x566144, 2.3);
    scene.add(hemisphere);

    const sun = new THREE.DirectionalLight(0xffedcf, 3.2);
    sun.position.set(-38, 55, 24);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.left = -34;
    sun.shadow.camera.right = 34;
    sun.shadow.camera.top = 40;
    sun.shadow.camera.bottom = -25;
    sun.shadow.bias = -0.00015;
    scene.add(sun);

    createEnvironment();
    createPlayerCar();
    createTrafficPool();
    createPickups();
    createParticlePool();
    resize();
}

function material(color, options = {}) {
    return new THREE.MeshStandardMaterial(Object.assign({
        color,
        roughness: 0.78
    }, options));
}

function createRoadTexture() {
    const canvas = document.createElement("canvas");
    canvas.width = 512;
    canvas.height = 512;
    const context = canvas.getContext("2d");
    context.fillStyle = "#292f36";
    context.fillRect(0, 0, canvas.width, canvas.height);
    for (let i = 0; i < 4200; i += 1) {
        const shade = 32 + Math.floor(Math.random() * 37);
        context.fillStyle = `rgba(${shade},${shade + 3},${shade + 7},${Math.random() * 0.2})`;
        context.fillRect(Math.random() * 512, Math.random() * 512, 1 + Math.random() * 3, 1);
    }
    for (let i = 0; i < 9; i += 1) {
        context.fillStyle = "rgba(255,255,255,0.012)";
        context.fillRect(Math.random() * 512, 0, 1, 512);
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(1, 5);
    texture.anisotropy = Math.min(renderer.capabilities.getMaxAnisotropy(), 4);
    return texture;
}

function makeMesh(geometry, meshMaterial, parent, x = 0, y = 0, z = 0, cast = true) {
    const mesh = new THREE.Mesh(geometry, meshMaterial);
    mesh.position.set(x, y, z);
    mesh.castShadow = cast;
    mesh.receiveShadow = cast;
    parent.add(mesh);
    return mesh;
}

function createEnvironment() {
    const grass = material(0x597044, { roughness: 1 });
    const road = material(0xffffff, { map: createRoadTexture(), roughness: 0.97 });
    const linePaint = material(0xe6e1d2, { roughness: 0.8 });
    const shoulderPaint = material(0xefb44e, { roughness: 0.8 });
    const barrierMaterial = material(0x9ca9ad, { metalness: 0.35, roughness: 0.56 });
    const barrierBaseMaterial = material(0x53616b, { roughness: 0.9 });
    const trunkMaterial = material(0x644833);
    const foliageMaterials = [
        material(0x335d3e),
        material(0x426e45),
        material(0x5c7d4a)
    ];
    const buildingMaterial = material(0xb7a58d, { roughness: 0.94 });
    const windowMaterial = material(0x7897a4, { metalness: 0.2, roughness: 0.35, emissive: 0x172b32 });

    const ground = makeMesh(new THREE.PlaneGeometry(600, 700), grass, scene, 0, -0.24, -155, false);
    ground.rotation.x = -Math.PI / 2;
    const roadMesh = makeMesh(new THREE.PlaneGeometry(16, 390), road, scene, 0, -0.08, -170, false);
    roadMesh.rotation.x = -Math.PI / 2;
    roadMesh.receiveShadow = renderer.shadowMap.enabled;

    const shoulderGeometry = new THREE.BoxGeometry(0.35, 0.045, 390);
    [-8.05, 8.05].forEach((x) => makeMesh(shoulderGeometry, shoulderPaint, scene, x, -0.01, -170, false));

    const markerGeometry = new THREE.BoxGeometry(0.12, 0.04, 5.8);
    const markerPositions = [-3.5, 0, 3.5];
    for (let z = 12; z > -350; z -= 19) {
        markerPositions.forEach((x) => {
            const marker = makeMesh(markerGeometry, linePaint, scene, x, 0.006, z, false);
            laneMarkers.push(marker);
        });
    }

    const barrierGeo = new THREE.BoxGeometry(0.42, 0.72, 15.5);
    const barrierPostGeo = new THREE.BoxGeometry(0.5, 0.17, 0.42);
    for (let z = 13; z > -350; z -= 15.5) {
        [-1, 1].forEach((side) => {
            const group = new THREE.Group();
            makeMesh(barrierGeo, barrierMaterial, group, side * 8.55, 0.63, 0, false);
            makeMesh(barrierPostGeo, barrierBaseMaterial, group, side * 8.55, 0.2, 0, false);
            group.position.z = z;
            scene.add(group);
            roadsideLoopItems.push({ object: group, kind: "barrier", loop: 365 });
        });
    }

    const trunkGeo = new THREE.CylinderGeometry(0.16, 0.25, 2.7, 6);
    const leafGeo = new THREE.ConeGeometry(1.55, 4.2, 6);
    for (let row = 0; row < 12; row += 1) {
        [-1, 1].forEach((side) => {
            const tree = new THREE.Group();
            makeMesh(trunkGeo, trunkMaterial, tree, 0, 1.3, 0, false);
            makeMesh(leafGeo, foliageMaterials[row % foliageMaterials.length], tree, 0, 3.3, 0, false);
            tree.position.set(side * (13 + Math.random() * 5), 0, 14 - row * 30);
            scene.add(tree);
            roadsideLoopItems.push({ object: tree, kind: "tree", loop: 365 });
        });
    }

    createStreetLights(barrierMaterial, roadsideLoopItems);
    createBuildings(buildingMaterial, windowMaterial, roadsideLoopItems);
    createMountains();
    createClouds();
}

function createStreetLights(lampMaterial, loopItems) {
    const postMaterial = material(0x48535c, { metalness: 0.72, roughness: 0.35 });
    const lampGlow = new THREE.MeshStandardMaterial({
        color: 0xfff0c2,
        emissive: 0xffd77d,
        emissiveIntensity: 2
    });
    const postGeo = new THREE.CylinderGeometry(0.075, 0.13, 7.2, 8);
    const armGeo = new THREE.BoxGeometry(1.8, 0.09, 0.11);
    const bulbGeo = new THREE.BoxGeometry(0.42, 0.12, 0.28);
    for (let row = 0; row < 8; row += 1) {
        [-1, 1].forEach((side) => {
            const light = new THREE.Group();
            makeMesh(postGeo, postMaterial, light, 0, 3.6, 0, false);
            makeMesh(armGeo, postMaterial, light, -side * 0.78, 7.1, 0, false);
            makeMesh(bulbGeo, lampGlow, light, -side * 1.55, 7.03, 0, false);
            light.position.set(side * 9.5, 0, 3 - row * 43);
            scene.add(light);
            loopItems.push({ object: light, kind: "light", loop: 390 });
        });
    }
}

function createBuildings(buildingMaterial, windowMaterial, loopItems) {
    const buildingGeo = new THREE.BoxGeometry(1, 1, 1);
    const windowGeo = new THREE.PlaneGeometry(1, 1);
    for (let i = 0; i < 6; i += 1) {
        const side = i % 2 === 0 ? -1 : 1;
        const width = 4 + Math.random() * 4;
        const height = 7 + Math.random() * 12;
        const depth = 5 + Math.random() * 5;
        const building = new THREE.Group();
        const body = makeMesh(buildingGeo, buildingMaterial, building, 0, height / 2, 0, false);
        body.scale.set(width, height, depth);
        const facade = makeMesh(windowGeo, windowMaterial, building, -side * width * 0.51, height * 0.55, 0, false);
        facade.scale.set(width * 0.65, height * 0.7, 1);
        facade.rotation.y = -side * Math.PI / 2;
        building.position.set(side * (23 + Math.random() * 25), 0, -20 - i * 38);
        scene.add(building);
        loopItems.push({ object: building, kind: "building", loop: 420 });
    }
}

function createMountains() {
    const farMaterial = material(0x788c94, { roughness: 1 });
    const nearMaterial = material(0x667866, { roughness: 1 });
    for (let i = 0; i < 13; i += 1) {
        const radius = 15 + Math.random() * 18;
        const height = 22 + Math.random() * 35;
        const mountain = new THREE.Mesh(
            new THREE.ConeGeometry(radius, height, 5 + Math.floor(Math.random() * 3)),
            i % 3 === 0 ? farMaterial : nearMaterial
        );
        const side = i % 2 === 0 ? -1 : 1;
        mountain.position.set(side * (38 + Math.random() * 82), height / 2 - 1, -210 - Math.random() * 170);
        mountain.rotation.y = Math.random() * Math.PI;
        mountain.receiveShadow = false;
        scene.add(mountain);
    }
}

function createClouds() {
    const cloudMaterial = new THREE.MeshLambertMaterial({ color: 0xf0f6f7, transparent: true, opacity: 0.62 });
    const cloudGeo = new THREE.SphereGeometry(1, 9, 7);
    for (let i = 0; i < 6; i += 1) {
        const cloud = new THREE.Group();
        const puffs = 3;
        for (let puff = 0; puff < puffs; puff += 1) {
            const mesh = new THREE.Mesh(cloudGeo, cloudMaterial);
            mesh.position.set(puff * 1.7, Math.random() * 0.55, Math.random() * 0.5);
            mesh.scale.set(2.4 + Math.random(), 1.1 + Math.random() * 0.5, 1.2 + Math.random() * 0.5);
            cloud.add(mesh);
        }
        cloud.position.set(-72 + Math.random() * 145, 29 + Math.random() * 22, -85 - Math.random() * 250);
        scene.add(cloud);
        cloudGroups.push(cloud);
    }
}

function makeSurface(faces, surfaceMaterial, parent) {
    const positions = [];
    faces.forEach((face) => {
        for (let i = 1; i < face.length - 1; i += 1) {
            positions.push(...face[0], ...face[i], ...face[i + 1]);
        }
    });
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geometry.computeVertexNormals();
    const mesh = new THREE.Mesh(geometry, surfaceMaterial);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
}

function createSportsCar(color, isPlayer = false) {
    const car = new THREE.Group();
    const paint = new THREE.MeshPhysicalMaterial({
        color,
        metalness: 0.72,
        roughness: 0.24,
        clearcoat: 1,
        clearcoatRoughness: 0.18
    });
    const trim = material(0x11171b, { metalness: 0.62, roughness: 0.32 });
    const glass = new THREE.MeshPhysicalMaterial({
        color: 0x142a37,
        metalness: 0.54,
        roughness: 0.13,
        clearcoat: 1,
        transparent: true,
        opacity: 0.94,
        side: THREE.DoubleSide
    });
    paint.side = THREE.DoubleSide;
    const alloy = material(0xc8d4dc, { metalness: 0.88, roughness: 0.23 });
    const tireMaterial = material(0x101316, { roughness: 0.9 });
    const headlightMaterial = new THREE.MeshStandardMaterial({
        color: 0xe9fbff,
        emissive: 0x88dfff,
        emissiveIntensity: 2.3
    });
    const tailLightMaterial = new THREE.MeshStandardMaterial({
        color: 0xff3d2c,
        emissive: 0xff1406,
        emissiveIntensity: 1.9
    });
    const body = makeMesh(new THREE.BoxGeometry(2.02, 0.5, 4.35), paint, car, 0, 0.59, 0);
    body.scale.y = 0.95;
    const hood = makeMesh(new THREE.BoxGeometry(1.94, 0.18, 1.42), paint, car, 0, 0.87, -1.42);
    hood.rotation.x = 0.025;
    makeMesh(new THREE.BoxGeometry(1.88, 0.15, 0.65), paint, car, 0, 0.78, -2.02);
    makeMesh(new THREE.BoxGeometry(1.86, 0.2, 0.76), paint, car, 0, 0.79, 1.77);
    if (isPlayer) {
        makeMesh(new THREE.BoxGeometry(1.98, 0.1, 0.28), trim, car, 0, 0.37, -2.19);
        makeMesh(new THREE.BoxGeometry(1.97, 0.07, 0.26), trim, car, 0, 0.38, 2.2);
        makeMesh(new THREE.BoxGeometry(0.055, 0.025, 0.82), trim, car, -0.48, 0.99, -1.45, false);
        makeMesh(new THREE.BoxGeometry(0.055, 0.025, 0.82), trim, car, 0.48, 0.99, -1.45, false);
    }

    const frontLeft = [-0.82, 0.8, -0.75];
    const frontRight = [0.82, 0.8, -0.75];
    const rearRight = [0.84, 0.78, 1.05];
    const rearLeft = [-0.84, 0.78, 1.05];
    const roofFrontLeft = [-0.59, 1.43, -0.22];
    const roofFrontRight = [0.59, 1.43, -0.22];
    const roofRearRight = [0.55, 1.35, 0.52];
    const roofRearLeft = [-0.55, 1.35, 0.52];
    makeSurface([
        [frontLeft, frontRight, roofFrontRight, roofFrontLeft],
        [roofFrontLeft, roofFrontRight, roofRearRight, roofRearLeft],
        [frontRight, rearRight, roofRearRight, roofFrontRight],
        [rearLeft, frontLeft, roofFrontLeft, roofRearLeft],
        [rearRight, rearLeft, roofRearLeft, roofRearRight]
    ], paint, car);

    makeSurface([
        [
            [-0.54, 1.36, -0.3],
            [0.54, 1.36, -0.3],
            [0.72, 0.88, -0.77],
            [-0.72, 0.88, -0.77]
        ],
        [
            [-0.785, 0.91, -0.66],
            [-0.62, 1.34, -0.27],
            [-0.58, 1.28, 0.44],
            [-0.79, 0.89, 0.88]
        ],
        [
            [0.785, 0.91, -0.66],
            [0.62, 1.34, -0.27],
            [0.58, 1.28, 0.44],
            [0.79, 0.89, 0.88]
        ],
        [
            [-0.49, 1.29, 0.48],
            [0.49, 1.29, 0.48],
            [0.78, 0.88, 1.0],
            [-0.78, 0.88, 1.0]
        ]
    ], glass, car);

    const wheelGeo = new THREE.CylinderGeometry(0.39, 0.39, 0.3, 24);
    const rimGeo = new THREE.CylinderGeometry(0.235, 0.235, 0.315, 16);
    const hubGeo = new THREE.CylinderGeometry(0.075, 0.075, 0.33, 12);
    const wheels = [];
    [[-1, -1.35], [1, -1.35], [-1, 1.35], [1, 1.35]].forEach(([side, z]) => {
        const wheel = new THREE.Group();
        const tire = makeMesh(wheelGeo, tireMaterial, wheel, 0, 0, 0);
        tire.rotation.z = Math.PI / 2;
        if (isPlayer) {
            const rim = makeMesh(rimGeo, alloy, wheel, 0, 0, 0);
            rim.rotation.z = Math.PI / 2;
            const hub = makeMesh(hubGeo, trim, wheel, 0, 0, 0);
            hub.rotation.z = Math.PI / 2;
        }
        wheel.position.set(side * 0.97, 0.39, z);
        car.add(wheel);
        wheels.push(wheel);
    });

    const flames = [];
    if (isPlayer) {
        [-0.63, 0.63].forEach((x) => {
            const headlamp = makeMesh(new THREE.BoxGeometry(0.53, 0.075, 0.12), headlightMaterial, car, x, 0.69, -2.18);
            headlamp.rotation.y = x < 0 ? -0.12 : 0.12;
            makeMesh(new THREE.BoxGeometry(0.5, 0.09, 0.1), tailLightMaterial, car, x, 0.68, 2.19);
            makeMesh(new THREE.BoxGeometry(0.15, 0.18, 0.34), trim, car, x * 1.62, 1.05, -0.18);
            const mirror = makeMesh(new THREE.BoxGeometry(0.24, 0.13, 0.25), paint, car, x * 1.62, 1.07, -0.19);
            mirror.rotation.z = x < 0 ? -0.12 : 0.12;
        });

        const spoilerPostGeo = new THREE.BoxGeometry(0.07, 0.38, 0.08);
        [-0.62, 0.62].forEach((x) => makeMesh(spoilerPostGeo, trim, car, x, 1.03, 1.82));
        const spoiler = makeMesh(new THREE.BoxGeometry(2.1, 0.11, 0.42), paint, car, 0, 1.25, 1.83);
        spoiler.rotation.x = -0.08;

        const exhaustGeo = new THREE.CylinderGeometry(0.105, 0.13, 0.26, 12);
        [-0.5, 0.5].forEach((x) => {
            const exhaust = makeMesh(exhaustGeo, alloy, car, x, 0.34, 2.22);
            exhaust.rotation.x = Math.PI / 2;
        });

        const flameMaterial = new THREE.MeshBasicMaterial({
            color: 0x41d8ff,
            transparent: true,
            opacity: 0.85,
            blending: THREE.AdditiveBlending
        });
        const flameGeo = new THREE.ConeGeometry(0.16, 0.9, 8);
        [-0.5, 0.5].forEach((x) => {
            const flame = makeMesh(flameGeo, flameMaterial, car, x, 0.38, 2.67, false);
            flame.rotation.x = Math.PI / 2;
            flame.visible = false;
            flames.push(flame);
        });
    }

    car.traverse((child) => {
        if (!child.isMesh) return;
        child.castShadow = false;
        child.receiveShadow = false;
    });
    if (isPlayer) {
        body.castShadow = renderer.shadowMap.enabled;
        body.receiveShadow = renderer.shadowMap.enabled;
    }
    car.userData.wheels = wheels;
    car.userData.paintMaterials = [paint];
    car.userData.flames = flames;
    car.userData.isPlayer = isPlayer;
    car.position.y = 0;
    return car;
}

function createPlayerCar() {
    playerCar = createSportsCar(carChoices[selectedCarIndex].color, true);
    playerCar.position.set(0, 0, 6);
    scene.add(playerCar);
    playerWheels = playerCar.userData.wheels;
    playerPaintMaterials = playerCar.userData.paintMaterials;
}

function applyCarChoice() {
    const choice = carChoices[selectedCarIndex];
    playerPaintMaterials.forEach((paint) => paint.color.setHex(choice.color));
    ui.selectedCarName.textContent = choice.name;
    ui.carSwatch.style.backgroundColor = choice.css;
    ui.carSwatch.style.color = choice.css;
    ui.footerCarName.textContent = choice.name.toUpperCase();
    byId("art-number").textContent = `0${selectedCarIndex + 1}—04`;
}

function createTrafficPool() {
    const colors = [0x1979ca, 0xe5b63c, 0xe3e6dc, 0x2a9b69, 0x714ac0, 0xd55c3b, 0x495762];
    for (let i = 0; i < 6; i += 1) {
        const car = createSportsCar(colors[i % colors.length]);
        car.visible = false;
        car.userData.active = false;
        car.userData.passed = false;
        car.userData.trafficSpeed = 0;
        scene.add(car);
        trafficPool.push(car);
    }
}

function createPickups() {
    const coinMaterial = new THREE.MeshStandardMaterial({
        color: 0xffcc48,
        metalness: 0.85,
        roughness: 0.2,
        emissive: 0x75450b,
        emissiveIntensity: 0.3
    });
    const coinGeo = new THREE.TorusGeometry(0.48, 0.13, 9, 18);
    for (let i = 0; i < 8; i += 1) {
        const coin = new THREE.Group();
        const ring = makeMesh(coinGeo, coinMaterial, coin, 0, 1.05, 0, false);
        ring.rotation.x = Math.PI / 2;
        coin.visible = false;
        coin.userData.active = false;
        scene.add(coin);
        coins.push(coin);
    }

    const coneMaterial = material(0xf47735, { roughness: 0.62 });
    const stripeMaterial = material(0xf5ebda);
    const coneGeo = new THREE.ConeGeometry(0.42, 1.05, 8);
    const stripeGeo = new THREE.CylinderGeometry(0.3, 0.34, 0.12, 8);
    const baseGeo = new THREE.CylinderGeometry(0.52, 0.52, 0.13, 8);
    for (let i = 0; i < 4; i += 1) {
        const obstacle = new THREE.Group();
        makeMesh(baseGeo, trimMaterial(), obstacle, 0, 0.08, 0, false);
        makeMesh(coneGeo, coneMaterial, obstacle, 0, 0.62, 0, false);
        makeMesh(stripeGeo, stripeMaterial, obstacle, 0, 0.6, 0, false);
        obstacle.visible = false;
        obstacle.userData.active = false;
        scene.add(obstacle);
        obstacles.push(obstacle);
    }
}

function trimMaterial() {
    return material(0x22272b, { roughness: 0.85 });
}

function createParticlePool() {
    const geo = new THREE.SphereGeometry(0.12, 6, 5);
    for (let i = 0; i < 40; i += 1) {
        const particleMaterial = new THREE.MeshBasicMaterial({
            color: i % 2 ? 0x9bdbef : 0xd8e6e9,
            transparent: true,
            opacity: 0.8,
            depthWrite: false
        });
        const mesh = new THREE.Mesh(geo, particleMaterial);
        mesh.visible = false;
        scene.add(mesh);
        particles.push({
            mesh,
            velocity: new THREE.Vector3(),
            life: 0,
            maxLife: 1,
            active: false,
            smoke: false
        });
    }
}

function setTrafficActive(car, active, laneIndex = 0, z = -130) {
    car.userData.active = active;
    car.userData.passed = false;
    car.visible = active;
    if (active) {
        car.position.set(lanePositions[laneIndex], 0, z);
        car.userData.trafficSpeed = 7 + Math.random() * (difficulty * 1.25);
        const hue = 0.45 + Math.random() * 0.3;
        car.userData.paintMaterials.forEach((paint) => {
            paint.color.setHSL(hue, 0.46 + Math.random() * 0.2, 0.45 + Math.random() * 0.18);
        });
    }
}

function resetRace() {
    speed = 0;
    distance = 0;
    score = 0;
    coinCount = 0;
    nitro = 100;
    health = 100;
    maxSpeed = 0;
    playerX = 0;
    difficulty = 1;
    trafficTimer = 0;
    smokeTimer = 0;
    invulnerableTimer = 0;
    crashCameraTimer = 0;
    keys = Object.create(null);
    touchInputs = Object.create(null);
    playerCar.position.set(0, 0, 6);
    playerCar.rotation.set(0, 0, 0);
    camera.position.set(0, 7.3, 18);
    camera.fov = 64;
    camera.updateProjectionMatrix();
    camera.lookAt(0, 1, -18);

    laneMarkers.forEach((marker, index) => {
        const row = Math.floor(index / 3);
        const laneIndex = index % 3;
        marker.position.z = 12 - row * 19;
        marker.position.x = [-3.5, 0, 3.5][laneIndex];
    });
    const itemRows = { barrier: 0, tree: 0, light: 0, building: 0 };
    roadsideLoopItems.forEach((item) => {
        const object = item.object;
        const rowIndex = itemRows[item.kind]++;
        if (item.kind === "barrier") {
            const row = Math.floor(rowIndex / 2);
            object.position.z = 13 - row * 15.5;
        } else if (item.kind === "tree") {
            const row = Math.floor(rowIndex / 2);
            const side = rowIndex % 2 === 0 ? -1 : 1;
            object.position.x = side * (13 + Math.random() * 5);
            object.position.z = 14 - row * 30;
        } else if (item.kind === "light") {
            const row = Math.floor(rowIndex / 2);
            const side = rowIndex % 2 === 0 ? -1 : 1;
            object.position.x = side * 9.5;
            object.position.z = 3 - row * 43;
        } else if (item.kind === "building") {
            object.position.z = -20 - rowIndex * 38;
        }
    });

    trafficPool.forEach((car) => setTrafficActive(car, false));
    for (let i = 0; i < 5; i += 1) {
        const laneIndex = Math.floor(Math.random() * lanePositions.length);
        setTrafficActive(trafficPool[i], true, laneIndex, -65 - i * 49);
    }
    coins.forEach((coin, i) => {
        const laneIndex = (i + Math.floor(Math.random() * 3)) % lanePositions.length;
        coin.position.set(lanePositions[laneIndex], 0, -52 - i * 32);
        coin.visible = true;
        coin.userData.active = true;
    });
    obstacles.forEach((obstacle, i) => {
        obstacle.position.set(lanePositions[(i * 3 + 1) % lanePositions.length], 0, -116 - i * 63);
        obstacle.visible = true;
        obstacle.userData.active = true;
    });
    particles.forEach((particle) => {
        particle.active = false;
        particle.mesh.visible = false;
    });
    playerCar.visible = true;
    playerPaintMaterials.forEach((paint) => paint.emissive.setHex(0x000000));
    playerWheels.forEach((wheel) => { wheel.rotation.set(0, 0, 0); });
    playerCar.userData.flames.forEach((flame) => { flame.visible = false; });
    updateHud();
}

function startRace() {
    if (mode === "playing") return;
    resetRace();
    setMode("playing");
    unlockAudio();
    playTone(440, 0.07, "sine", 0.035);
    showToast("Race started — stay sharp out there.");
}

function restartRace() {
    resetRace();
    setMode("playing");
    unlockAudio();
    playTone(440, 0.07, "sine", 0.035);
    showToast("Race restarted.");
}

function setMode(nextMode) {
    mode = nextMode;
    const screens = [ui.mainMenu, ui.settingsScreen, ui.pauseScreen, ui.gameOverScreen];
    screens.forEach((screen) => screen.classList.add("hidden"));
    if (nextMode === "menu") {
        ui.mainMenu.classList.remove("hidden");
        ui.status.textContent = "GARAGE";
    } else if (nextMode === "settings") {
        ui.settingsScreen.classList.remove("hidden");
        ui.status.textContent = "SETTINGS";
    } else if (nextMode === "paused") {
        ui.pauseScreen.classList.remove("hidden");
        ui.status.textContent = "PAUSED";
    } else if (nextMode === "gameover") {
        ui.gameOverScreen.classList.remove("hidden");
        ui.status.textContent = "RACE OVER";
    } else {
        ui.status.textContent = "RACE LIVE";
    }

    const racing = nextMode === "playing";
    ui.hud.hidden = !racing;
    ui.rightDashboard.hidden = !racing;
    ui.footer.hidden = !racing;
    const showTouchControls = racing && isTouchDevice();
    ui.touchControls.classList.toggle("hidden", !showTouchControls);
    ui.touchControls.classList.toggle("touch-enabled", showTouchControls);
    ui.pauseButton.disabled = !racing && nextMode !== "paused";
    ui.restartButton.disabled = nextMode === "menu" || nextMode === "settings";
    ui.pauseButton.innerHTML = nextMode === "paused" ? "▶ <span>RESUME</span>" : "Ⅱ <span>PAUSE</span>";
    document.body.classList.toggle("racing", racing);
    if (!racing) {
        clearInputs();
        updateAudio();
    }
}

function pauseRace() {
    if (mode === "playing") {
        setMode("paused");
        playTone(260, 0.055, "triangle", 0.025);
    } else if (mode === "paused") {
        setMode("playing");
        clock.getDelta();
        unlockAudio();
    }
}

function finishRace(reason) {
    if (mode !== "playing") return;
    mode = "gameover";
    health = 0;
    clearInputs();
    playerCar.userData.flames.forEach((flame) => { flame.visible = false; });
    updateHud();
    setMode("gameover");
    byId("gameOverMessage").textContent = reason || "Your run is complete. Another lap is waiting.";
    byId("finalScore").textContent = Math.floor(score).toLocaleString("en-IN");
    byId("finalDistance").textContent = distance.toFixed(2);
    byId("maxSpeedResult").textContent = Math.round(maxSpeed);
    byId("finalCoins").textContent = coinCount;
    spawnCrashBurst();
    playCrashSound();
    crashCameraTimer = 0.5;
}

function returnToGarage() {
    speed = 0;
    distance = 0;
    score = 0;
    coinCount = 0;
    nitro = 100;
    health = 100;
    maxSpeed = 0;
    difficulty = 1;
    playerX = 0;
    playerCar.position.set(0, 0, 6);
    playerCar.rotation.set(0, 0, 0);
    camera.position.set(0, 7.3, 18);
    camera.lookAt(0, 1, -18);
    particles.forEach((particle) => {
        particle.active = false;
        particle.mesh.visible = false;
    });
    playerPaintMaterials.forEach((paint) => paint.emissive.setHex(0x000000));
    updateHud();
    setMode("menu");
}

function cycleCar(step) {
    selectedCarIndex = (selectedCarIndex + step + carChoices.length) % carChoices.length;
    applyCarChoice();
    playTone(520 + selectedCarIndex * 55, 0.055, "sine", 0.022);
}

function toggleSound() {
    soundEnabled = !soundEnabled;
    ui.soundToggle.textContent = soundEnabled ? "SOUND ON" : "SOUND OFF";
    ui.soundToggle.setAttribute("aria-pressed", String(soundEnabled));
    ui.settingsSoundToggle.setAttribute("aria-pressed", String(soundEnabled));
    ui.settingsSoundToggle.querySelector("b").textContent = soundEnabled ? "ON" : "OFF";
    if (soundEnabled) unlockAudio();
    updateAudio();
    if (soundEnabled) playTone(640, 0.06, "sine", 0.025);
    showToast(soundEnabled ? "Audio enabled." : "Audio muted.");
}

function isTouchDevice() {
    return navigator.maxTouchPoints > 0 || window.matchMedia("(hover: none) and (pointer: coarse)").matches;
}

function clearInputs() {
    keys = Object.create(null);
    touchInputs = Object.create(null);
    document.querySelectorAll(".touch-controls button").forEach((button) => button.classList.remove("pressed"));
}

function controlPressed(action) {
    return Boolean(touchInputs[action]);
}

function readControls() {
    const left = keys.arrowleft || keys.a || controlPressed("left");
    const right = keys.arrowright || keys.d || controlPressed("right");
    return {
        steering: Number(Boolean(right)) - Number(Boolean(left)),
        accelerate: keys.arrowup || keys.w || controlPressed("accelerate"),
        reverse: keys.arrowdown || keys.s,
        brake: keys[" "] || controlPressed("brake"),
        nitro: keys.shift || controlPressed("nitro")
    };
}

function updatePlayer(delta) {
    const controls = readControls();
    if (controls.accelerate) speed += 94 * delta;
    else if (controls.reverse) speed -= 62 * delta;
    else speed -= Math.sign(speed) * 22 * delta;

    if (controls.brake) speed -= Math.sign(speed || 1) * 145 * delta;
    const nitroActive = controls.nitro && nitro > 0 && speed > 20;
    if (nitroActive) {
        speed += 118 * delta;
        nitro -= 34 * delta;
    } else {
        nitro += (speed < 100 ? 14 : 8) * delta;
    }
    speed = clamp(speed, -42, nitroActive ? 315 : 280);
    nitro = clamp(nitro, 0, 100);

    const steeringSpeed = 3.1 + Math.max(speed, 0) * 0.018;
    playerX += controls.steering * steeringSpeed * delta;
    playerX = clamp(playerX, -5.9, 5.9);
    playerCar.position.x = lerp(playerCar.position.x, playerX, 1 - Math.exp(-delta * 9));
    playerCar.rotation.z = lerp(playerCar.rotation.z, -controls.steering * 0.105, 1 - Math.exp(-delta * 7));
    playerCar.rotation.y = lerp(playerCar.rotation.y, controls.steering * 0.035, 1 - Math.exp(-delta * 5));

    const wheelRotation = speed / 3.6 * delta / 0.39;
    playerWheels.forEach((wheel) => { wheel.rotation.x += wheelRotation; });
    playerCar.userData.flames.forEach((flame, index) => {
        flame.visible = nitroActive;
        flame.scale.setScalar(nitroActive ? 0.75 + Math.random() * 0.8 : 0.001);
        flame.position.z = 2.62 + Math.random() * 0.16;
        flame.material.opacity = 0.62 + Math.random() * 0.34;
        if (index === 0 && nitroActive && Math.random() > 0.74) spawnParticle(playerCar.position.x, 0.42, playerCar.position.z + 2.5, true);
    });

    const cameraBlend = 1 - Math.exp(-delta * 2.4);
    camera.position.x = lerp(camera.position.x, playerCar.position.x * 0.34, cameraBlend);
    camera.position.y = lerp(camera.position.y, 7.1 + Math.max(speed, 0) * 0.0018, cameraBlend);
    camera.position.z = lerp(camera.position.z, 17.5, cameraBlend);
    camera.lookAt(playerCar.position.x * 0.38, 0.85, -17);
    const targetFov = 64 + Math.max(speed, 0) * 0.025;
    camera.fov = lerp(camera.fov, targetFov, cameraBlend);
    camera.updateProjectionMatrix();

    maxSpeed = Math.max(maxSpeed, Math.abs(speed));
    if (controls.brake && Math.abs(speed) > 85) {
        smokeTimer -= delta;
        if (smokeTimer <= 0) {
            spawnParticle(playerCar.position.x - 0.85, 0.24, playerCar.position.z + 1.2, true);
            spawnParticle(playerCar.position.x + 0.85, 0.24, playerCar.position.z + 1.2, true);
            smokeTimer = 0.09;
        }
    }
    ui.speedLines.classList.toggle("active", speed > 185);
}

function moveRoadside(delta) {
    const travel = speed * delta * 0.055;
    laneMarkers.forEach((marker) => {
        marker.position.z += travel;
        if (marker.position.z > 18) marker.position.z -= 361;
        else if (marker.position.z < -350) marker.position.z += 361;
    });
    roadsideLoopItems.forEach((item) => {
        item.object.position.z += travel;
        if (item.object.position.z > 20) item.object.position.z -= item.loop;
        else if (item.object.position.z < -360) item.object.position.z += item.loop;
    });
    cloudGroups.forEach((cloud) => {
        cloud.position.x += delta * (0.25 + difficulty * 0.015);
        if (cloud.position.x > 90) cloud.position.x = -90;
    });
}

function updateTraffic(delta) {
    trafficTimer += delta;
    const activeTraffic = trafficPool.filter((car) => car.userData.active).length;
    const spawnInterval = Math.max(0.9, 2.5 - difficulty * 0.1);
    if (trafficTimer >= spawnInterval && activeTraffic < 6) {
        const available = trafficPool.find((car) => !car.userData.active);
        if (available) {
            let laneIndex = Math.floor(Math.random() * lanePositions.length);
            for (let attempt = 0; attempt < 5; attempt += 1) {
                const crowded = trafficPool.some((car) =>
                    car.userData.active &&
                    Math.abs(car.position.x - lanePositions[laneIndex]) < 0.1 &&
                    car.position.z < -55 &&
                    car.position.z > -115
                );
                if (!crowded) break;
                laneIndex = (laneIndex + 1) % lanePositions.length;
            }
            setTrafficActive(available, true, laneIndex, -130 - Math.random() * 30);
        }
        trafficTimer = 0;
    }

    trafficPool.forEach((car) => {
        if (!car.userData.active) return;
        const relativeSpeed = 13 + Math.max(speed, 0) * 0.082 + car.userData.trafficSpeed + difficulty * 0.8;
        car.position.z += relativeSpeed * delta;
        car.userData.wheels.forEach((wheel) => { wheel.rotation.x += relativeSpeed * delta / 0.39; });
        if (car.position.z > playerCar.position.z + 3 && !car.userData.passed) {
            car.userData.passed = true;
            score += 100 * difficulty;
            showToast("Clean overtake  + " + 100 * difficulty);
        }
        if (car.position.z > 22) setTrafficActive(car, false);
    });
}

function updatePickups(delta) {
    const travel = speed * delta * 0.055;
    coins.forEach((coin) => {
        if (!coin.userData.active) return;
        coin.position.z += travel;
        coin.rotation.y += delta * 2.5;
        coin.children[0].rotation.z += delta * 2;
        if (Math.abs(coin.position.z - playerCar.position.z) < 2.1 && Math.abs(coin.position.x - playerCar.position.x) < 1.45) {
            coinCount += 1;
            score += 250 * difficulty;
            coin.position.z = -260 - Math.random() * 90;
            coin.position.x = lanePositions[Math.floor(Math.random() * lanePositions.length)];
            playTone(870, 0.11, "sine", 0.04);
            showToast("Credit collected  + " + 250 * difficulty);
        } else if (coin.position.z > 20) {
            coin.position.z -= 350;
            coin.position.x = lanePositions[Math.floor(Math.random() * lanePositions.length)];
        } else if (coin.position.z < -360) {
            coin.position.z += 350;
        }
    });

    obstacles.forEach((obstacle) => {
        if (!obstacle.userData.active) return;
        obstacle.position.z += travel;
        if (Math.abs(obstacle.position.z - playerCar.position.z) < 2 && Math.abs(obstacle.position.x - playerCar.position.x) < 1.35 && invulnerableTimer <= 0) {
            obstacle.position.z = -260 - Math.random() * 85;
            obstacle.position.x = lanePositions[Math.floor(Math.random() * lanePositions.length)];
            takeDamage(35, "Obstacle impact — vehicle integrity damaged.");
            return;
        }
        if (obstacle.position.z > 20) {
            obstacle.position.z -= 350;
            obstacle.position.x = lanePositions[Math.floor(Math.random() * lanePositions.length)];
        } else if (obstacle.position.z < -360) {
            obstacle.position.z += 350;
        }
    });
}

function takeDamage(amount, message) {
    health = clamp(health - amount, 0, 100);
    invulnerableTimer = 1.2;
    playerPaintMaterials.forEach((paint) => paint.emissive.setHex(0x6b1710));
    spawnCrashBurst();
    playCrashSound();
    showToast(message);
    if (health <= 0) finishRace("Your car took critical damage. Time to head back to the garage.");
}

function checkTrafficCollisions() {
    if (invulnerableTimer > 0) return;
    for (const car of trafficPool) {
        if (!car.userData.active) continue;
        const nearZ = Math.abs(playerCar.position.z - car.position.z) < 2.65;
        const nearX = Math.abs(playerCar.position.x - car.position.x) < 1.72;
        if (nearZ && nearX) {
            takeDamage(100, "Collision detected — race over.");
            return;
        }
    }
}

function updateProgress(delta) {
    distance += Math.max(speed, 0) * delta / 3600;
    difficulty = Math.min(10, 1 + Math.floor(distance / 0.45));
    ui.level.textContent = String(difficulty).padStart(2, "0");
    ui.distance.textContent = distance.toFixed(2);
}

function updateHud() {
    const displayedSpeed = Math.round(Math.abs(speed));
    ui.speed.textContent = displayedSpeed;
    ui.score.textContent = Math.floor(score).toLocaleString("en-IN");
    ui.coins.textContent = coinCount;
    ui.speedBar.style.width = `${clamp(displayedSpeed / 320 * 100, 0, 100)}%`;
    ui.nitroBar.style.width = `${nitro}%`;
    ui.nitroPercent.textContent = `${Math.round(nitro)}%`;
    ui.healthBar.style.width = `${health}%`;
    ui.healthPercent.textContent = `${Math.round(health)}%`;
    ui.healthBar.style.background = health < 36
        ? "linear-gradient(90deg, #fc4138, #ff8766)"
        : "linear-gradient(90deg, #ff654f, #a4f48e)";
}

function spawnParticle(x, y, z, smoke = false) {
    const particle = particles.find((entry) => !entry.active);
    if (!particle) return;
    particle.active = true;
    particle.smoke = smoke;
    particle.life = smoke ? 0.65 : 0.9 + Math.random() * 0.55;
    particle.maxLife = particle.life;
    particle.mesh.visible = true;
    particle.mesh.position.set(x, y, z);
    particle.mesh.scale.setScalar(smoke ? 0.45 + Math.random() * 0.5 : 0.25 + Math.random() * 0.4);
    particle.mesh.material.color.setHex(smoke ? 0xa9bbc0 : (Math.random() > 0.5 ? 0xffbf6a : 0x75dcff));
    particle.mesh.material.opacity = smoke ? 0.35 : 0.95;
    particle.velocity.set(
        (Math.random() - 0.5) * (smoke ? 0.8 : 6),
        smoke ? 0.8 + Math.random() * 1.1 : 1.2 + Math.random() * 7,
        smoke ? 2 + Math.random() * 2 : (Math.random() - 0.5) * 5
    );
}

function spawnCrashBurst() {
    for (let i = 0; i < 34; i += 1) {
        spawnParticle(playerCar.position.x + (Math.random() - 0.5) * 2.4, 0.4 + Math.random() * 1.1, playerCar.position.z + (Math.random() - 0.5) * 2.5, false);
    }
}

function updateParticles(delta) {
    particles.forEach((particle) => {
        if (!particle.active) return;
        particle.life -= delta;
        if (particle.life <= 0) {
            particle.active = false;
            particle.mesh.visible = false;
            return;
        }
        particle.mesh.position.addScaledVector(particle.velocity, delta);
        if (particle.smoke) {
            particle.mesh.scale.multiplyScalar(1 + delta * 0.8);
            particle.mesh.material.opacity = Math.max(0, particle.life / particle.maxLife * 0.34);
        } else {
            particle.velocity.y -= 9.8 * delta;
            particle.mesh.material.opacity = particle.life / particle.maxLife;
        }
    });
}

function showToast(message) {
    ui.toast.textContent = message;
    ui.toast.classList.add("visible");
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => ui.toast.classList.remove("visible"), 1700);
}

function unlockAudio() {
    if (!soundEnabled || audioContext) {
        if (audioContext && audioContext.state === "suspended") audioContext.resume();
        return;
    }
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) {
        soundEnabled = false;
        ui.soundToggle.textContent = "SOUND OFF";
        ui.settingsSoundToggle.setAttribute("aria-pressed", "false");
        ui.settingsSoundToggle.querySelector("b").textContent = "OFF";
        showToast("Audio is not supported in this browser.");
        return;
    }
    try {
        audioContext = new AudioContextClass();
        engineOscillator = audioContext.createOscillator();
        engineGain = audioContext.createGain();
        const engineFilter = audioContext.createBiquadFilter();
        engineOscillator.type = "sawtooth";
        engineOscillator.frequency.value = 42;
        engineFilter.type = "lowpass";
        engineFilter.frequency.value = 260;
        engineGain.gain.value = 0.0001;
        engineOscillator.connect(engineFilter);
        engineFilter.connect(engineGain);
        engineGain.connect(audioContext.destination);
        engineOscillator.start();

        const musicOscA = audioContext.createOscillator();
        const musicOscB = audioContext.createOscillator();
        musicGain = audioContext.createGain();
        musicOscA.type = "sine";
        musicOscB.type = "triangle";
        musicOscA.frequency.value = 73.42;
        musicOscB.frequency.value = 110;
        musicGain.gain.value = 0.003;
        musicOscA.connect(musicGain);
        musicOscB.connect(musicGain);
        musicGain.connect(audioContext.destination);
        musicOscA.start();
        musicOscB.start();
        nitroOscillator = audioContext.createOscillator();
        nitroGain = audioContext.createGain();
        nitroOscillator.type = "square";
        nitroOscillator.frequency.value = 86;
        nitroGain.gain.value = 0.0001;
        nitroOscillator.connect(nitroGain);
        nitroGain.connect(audioContext.destination);
        nitroOscillator.start();

        brakeOscillator = audioContext.createOscillator();
        brakeGain = audioContext.createGain();
        brakeOscillator.type = "triangle";
        brakeOscillator.frequency.value = 170;
        brakeGain.gain.value = 0.0001;
        brakeOscillator.connect(brakeGain);
        brakeGain.connect(audioContext.destination);
        brakeOscillator.start();
        updateAudio();
    } catch (error) {
        console.error("Could not initialize game audio:", error);
        soundEnabled = false;
        showToast("Audio could not start. The race is still ready.");
    }
}

function updateAudio() {
    if (!audioContext || !engineGain) return;
    const now = audioContext.currentTime;
    const active = soundEnabled && mode === "playing";
    const engineVolume = active ? 0.008 + Math.min(Math.abs(speed) / 300, 1) * 0.035 : (soundEnabled ? 0.001 : 0.0001);
    engineGain.gain.setTargetAtTime(engineVolume, now, 0.08);
    engineOscillator.frequency.setTargetAtTime(38 + Math.abs(speed) * 0.58, now, 0.07);
    if (musicGain) musicGain.gain.setTargetAtTime(soundEnabled ? 0.0025 : 0.0001, now, 0.2);
    if (nitroGain) {
        const nitroOn = active && readControls().nitro && speed > 20 && nitro > 0;
        nitroGain.gain.setTargetAtTime(nitroOn ? 0.009 : 0.0001, now, 0.06);
        nitroOscillator.frequency.setTargetAtTime(nitroOn ? 130 : 70, now, 0.08);
    }
    if (brakeGain) {
        const braking = active && readControls().brake && Math.abs(speed) > 22;
        brakeGain.gain.setTargetAtTime(braking ? 0.008 : 0.0001, now, 0.07);
        brakeOscillator.frequency.setTargetAtTime(130 + Math.abs(speed) * 0.22, now, 0.1);
    }
}

function playTone(frequency, duration, type = "sine", volume = 0.03) {
    if (!soundEnabled || !audioContext) return;
    try {
        const oscillator = audioContext.createOscillator();
        const gain = audioContext.createGain();
        const now = audioContext.currentTime;
        oscillator.type = type;
        oscillator.frequency.setValueAtTime(frequency, now);
        gain.gain.setValueAtTime(volume, now);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
        oscillator.connect(gain);
        gain.connect(audioContext.destination);
        oscillator.start(now);
        oscillator.stop(now + duration);
    } catch (error) {
        console.error("Could not play interface audio:", error);
    }
}

function playCrashSound() {
    if (!soundEnabled || !audioContext) return;
    try {
        const oscillator = audioContext.createOscillator();
        const gain = audioContext.createGain();
        const now = audioContext.currentTime;
        oscillator.type = "sawtooth";
        oscillator.frequency.setValueAtTime(150, now);
        oscillator.frequency.exponentialRampToValueAtTime(42, now + 0.32);
        gain.gain.setValueAtTime(0.06, now);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.34);
        oscillator.connect(gain);
        gain.connect(audioContext.destination);
        oscillator.start(now);
        oscillator.stop(now + 0.35);
    } catch (error) {
        console.error("Could not play collision audio:", error);
    }
}

function resize() {
    if (!renderer) return;
    const width = Math.max(1, ui.container.clientWidth);
    const height = Math.max(1, ui.container.clientHeight);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isTouchDevice() ? 1.25 : 1.6));
    renderer.setSize(width, height, false);
}

function updateFrame(now) {
    window.requestAnimationFrame(updateFrame);
    const delta = Math.min(clock.getDelta(), 0.045);
    if (mode === "playing") {
        updatePlayer(delta);
        moveRoadside(delta);
        updateTraffic(delta);
        updatePickups(delta);
        if (mode === "playing") {
            updateProgress(delta);
            if (invulnerableTimer > 0) {
                invulnerableTimer -= delta;
                if (invulnerableTimer <= 0) {
                    invulnerableTimer = 0;
                    playerPaintMaterials.forEach((paint) => paint.emissive.setHex(0x000000));
                }
            }
            if (invulnerableTimer > 0 && Math.floor(now / 90) % 2 === 0) playerCar.visible = false;
            else playerCar.visible = true;
            updateHud();
            updateAudio();
            if (mode === "playing") checkTrafficCollisions();
        }
    } else {
        playerCar.visible = true;
        if (mode === "menu" || mode === "settings") {
            playerCar.rotation.y = Math.sin(now * 0.0004) * 0.025;
        }
        if (mode === "gameover" && crashCameraTimer > 0) {
            crashCameraTimer -= delta;
            camera.position.x += (Math.random() - 0.5) * 0.08;
        }
    }
    if (mode === "playing" || mode === "gameover") updateParticles(delta);
    renderer.render(scene, camera);
}

function bindEvents() {
    byId("playBtn").addEventListener("click", startRace);
    byId("settingsBtn").addEventListener("click", () => setMode("settings"));
    byId("settingsBackBtn").addEventListener("click", () => setMode("menu"));
    byId("previousCarBtn").addEventListener("click", () => cycleCar(-1));
    byId("nextCarBtn").addEventListener("click", () => cycleCar(1));
    byId("pauseBtn").addEventListener("click", pauseRace);
    byId("restartBtn").addEventListener("click", restartRace);
    byId("resumeBtn").addEventListener("click", pauseRace);
    byId("pauseRestartBtn").addEventListener("click", restartRace);
    byId("pauseMenuBtn").addEventListener("click", returnToGarage);
    byId("gameOverRestartBtn").addEventListener("click", restartRace);
    byId("gameOverMenuBtn").addEventListener("click", returnToGarage);
    ui.soundToggle.addEventListener("click", toggleSound);
    ui.settingsSoundToggle.addEventListener("click", toggleSound);

    document.addEventListener("keydown", (event) => {
        const key = event.key.toLowerCase();
        if (["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(key)) event.preventDefault();
        if (key === "p" || key === "escape") {
            if (mode === "playing" || mode === "paused") pauseRace();
            return;
        }
        if (key === "r" && !["menu", "settings"].includes(mode)) {
            restartRace();
            return;
        }
        if (mode === "playing") {
            keys[key] = true;
            if (key === "shift") updateAudio();
        }
    });
    document.addEventListener("keyup", (event) => {
        keys[event.key.toLowerCase()] = false;
        if (event.key.toLowerCase() === "shift") updateAudio();
    });
    window.addEventListener("blur", clearInputs);
    document.addEventListener("visibilitychange", () => {
        if (document.hidden && mode === "playing") pauseRace();
    });

    ui.touchControls.querySelectorAll("[data-control]").forEach((button) => {
        const action = button.dataset.control;
        const release = (event) => {
            event.preventDefault();
            touchInputs[action] = false;
            button.classList.remove("pressed");
            if (action === "nitro") updateAudio();
        };
        button.addEventListener("pointerdown", (event) => {
            if (mode !== "playing") return;
            event.preventDefault();
            touchInputs[action] = true;
            button.classList.add("pressed");
            if (button.setPointerCapture) button.setPointerCapture(event.pointerId);
            if (action === "nitro") updateAudio();
        });
        button.addEventListener("pointerup", release);
        button.addEventListener("pointercancel", release);
        button.addEventListener("lostpointercapture", release);
        button.addEventListener("contextmenu", (event) => event.preventDefault());
    });
}

function initialize() {
    try {
        createScene();
        applyCarChoice();
        bindEvents();
        setMode("menu");
        updateHud();
        clock.start();
        window.requestAnimationFrame(updateFrame);
    } catch (error) {
        console.error("Velocity Rush could not initialize:", error);
        ui.status.textContent = "GRAPHICS ERROR";
        showToast("3D graphics could not start. Use a current browser with WebGL enabled.");
        throw error;
    }
}

window.addEventListener("resize", resize);
initialize();
